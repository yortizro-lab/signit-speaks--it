import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Speech from 'expo-speech';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { captureFrames } from '../captureFrames';
import { colors } from '../theme';

const MIN_CONFIDENCE = 0.5;
const MAX_PENDING = 2;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type OutputMode = 'text' | 'speak' | 'both';
const MODES: { value: OutputMode; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'speak', label: 'Speak' },
  { value: 'both', label: 'Both' },
];

export function TranslateScreen() {
  const { token, signOut } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('back');
  const [holding, setHolding] = useState(false);
  const [pending, setPending] = useState(0);
  const [mode, setMode] = useState<OutputMode>('both');
  const speak = mode !== 'text';
  const showText = mode !== 'speak';
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const speakRef = useRef(speak);
  const linesRef = useRef<string[]>([]);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingRef = useRef(0);
  const unmountAbort = useRef(new AbortController());

  speakRef.current = speak;

  // Sends run strictly in order so the transcript stays correct, but capturing never waits for them.
  const enqueue = useCallback(
    (frames: string[]) => {
      if (!token || pendingRef.current >= MAX_PENDING) return;
      pendingRef.current += 1;
      setPending(pendingRef.current);
      chainRef.current = chainRef.current.then(async () => {
        try {
          const previous = linesRef.current.join(' ').slice(-200);
          const result = await api.translate(token, frames, previous, unmountAbort.current.signal);
          setError(null);
          if (result.text && result.confidence >= MIN_CONFIDENCE) {
            linesRef.current = [...linesRef.current, result.text];
            setLines(linesRef.current);
            if (speakRef.current) Speech.speak(result.text, { language: 'en-US' });
          }
        } catch (e) {
          if (unmountAbort.current.signal.aborted) return;
          if (e instanceof ApiError && e.status === 401) signOut();
          else setError((e as Error).message);
        } finally {
          pendingRef.current -= 1;
          setPending(pendingRef.current);
        }
      });
    },
    [token, signOut],
  );

  // Capture continuously for as long as the button is held; requests already sent still finish after release.
  useEffect(() => {
    if (!holding) return;
    let cancelled = false;
    (async () => {
      while (!cancelled) {
        try {
          const camera = cameraRef.current;
          if (!camera) { await sleep(200); continue; }
          const frames = await captureFrames(camera, () => cancelled);
          if (frames.length > 0) enqueue(frames);
        } catch (e) {
          if (cancelled) break;
          setError((e as Error).message);
          await sleep(1000);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [holding, enqueue]);

  useEffect(() => {
    const abort = new AbortController();
    unmountAbort.current = abort;
    return () => {
      abort.abort();
      Speech.stop();
    };
  }, []);

  const changeMode = useCallback((next: OutputMode) => {
    setMode(next);
    if (next === 'text') Speech.stop();
  }, []);

  const clear = () => {
    linesRef.current = [];
    setLines([]);
  };

  if (!permission) return <View style={styles.container} />;
  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Camera access needed</Text>
        <Text style={styles.muted}>SignIt needs the camera to see sign language.</Text>
        <Pressable style={styles.primary} onPress={requestPermission}>
          <Text style={styles.primaryText}>Allow camera</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView ref={cameraRef} style={styles.camera} facing={facing} animateShutter={false}>
        {holding && <View style={styles.liveBadge}><Text style={styles.liveText}>● LIVE</Text></View>}
        <Pressable style={styles.flip} onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}>
          <Text style={styles.flipText}>Flip</Text>
        </Pressable>
      </CameraView>

      <View style={styles.panel}>
        <View style={styles.transcript}>
          {!showText ? (
            <Text style={styles.muted}>{holding ? 'Listening to signs… translation will be spoken.' : 'Speak mode: translations are read aloud.'}</Text>
          ) : lines.length === 0 ? (
            <Text style={styles.muted}>{holding ? 'Watching for signs…' : 'Press and hold the button while the person signs.'}</Text>
          ) : (
            <Text style={styles.transcriptText} numberOfLines={4} ellipsizeMode="head">{lines.join(' ')}</Text>
          )}
        </View>
        {error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.row}>
          <View style={styles.speakRow}>
            {MODES.map((m) => (
              <Pressable
                key={m.value}
                style={[styles.chip, mode === m.value && styles.chipActive]}
                onPress={() => changeMode(m.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: mode === m.value }}
              >
                <Text style={[styles.chipText, mode === m.value && styles.chipTextActive]}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={clear}><Text style={styles.link}>Clear</Text></Pressable>
        </View>

        <Pressable
          style={[styles.primary, holding && styles.stop]}
          onPressIn={() => setHolding(true)}
          onPressOut={() => setHolding(false)}
          accessibilityRole="button"
          accessibilityHint="Press and hold while the person is signing"
        >
          <Text style={styles.primaryText}>
            {holding ? 'Translating… release when done' : pending > 0 ? 'Finishing…' : 'Hold to translate'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24, gap: 14 },
  camera: { flex: 1 },
  panel: { padding: 16, gap: 12, backgroundColor: colors.bg },
  transcript: { minHeight: 60, justifyContent: 'flex-end' },
  transcriptText: { color: colors.text, fontSize: 22, lineHeight: 30 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 15 },
  error: { color: colors.danger },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.muted },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.muted },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  speakRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { color: colors.primary, fontSize: 15 },
  primary: { backgroundColor: colors.primary, borderRadius: 14, padding: 16, alignItems: 'center' },
  stop: { backgroundColor: colors.danger },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  liveBadge: { position: 'absolute', top: 12, left: 12, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  liveText: { color: colors.danger, fontWeight: '800' },
  flip: { position: 'absolute', top: 12, right: 12, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  flipText: { color: '#fff', fontWeight: '600' },
});
