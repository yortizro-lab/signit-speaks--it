import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Speech from 'expo-speech';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { captureFrames } from '../captureFrames';
import { colors } from '../theme';

const MIN_CONFIDENCE = 0.5;
const ERROR_BACKOFF_MS = 3000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function TranslateScreen() {
  const { token, signOut } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('back');
  const [live, setLive] = useState(false);
  const [speak, setSpeak] = useState(true);
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const speakRef = useRef(speak);
  const linesRef = useRef<string[]>([]);

  speakRef.current = speak;

  useEffect(() => {
    if (!live || !token) return;
    let cancelled = false;
    const abort = new AbortController();

    (async () => {
      while (!cancelled) {
        try {
          const camera = cameraRef.current;
          if (!camera) { await sleep(300); continue; }
          const frames = await captureFrames(camera, () => cancelled);
          if (cancelled || frames.length === 0) continue;

          const previous = linesRef.current.join(' ').slice(-200);
          const result = await api.translate(token, frames, previous, abort.signal);
          if (cancelled) break;
          setError(null);
          if (result.text && result.confidence >= MIN_CONFIDENCE) {
            linesRef.current = [...linesRef.current, result.text];
            setLines(linesRef.current);
            if (speakRef.current) Speech.speak(result.text, { language: 'en-US' });
          }
        } catch (e) {
          if (cancelled) break;
          if (e instanceof ApiError && e.status === 401) { signOut(); break; }
          setError((e as Error).message);
          await sleep(ERROR_BACKOFF_MS);
        }
      }
    })();

    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [live, token, signOut]);

  useEffect(() => () => { Speech.stop(); }, []);

  const toggleSpeak = useCallback((on: boolean) => {
    setSpeak(on);
    if (!on) Speech.stop();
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
        {live && <View style={styles.liveBadge}><Text style={styles.liveText}>● LIVE</Text></View>}
        <Pressable style={styles.flip} onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}>
          <Text style={styles.flipText}>Flip</Text>
        </Pressable>
      </CameraView>

      <View style={styles.panel}>
        <View style={styles.transcript}>
          {lines.length === 0 ? (
            <Text style={styles.muted}>{live ? 'Watching for signs…' : 'Press Start and point the camera at someone signing.'}</Text>
          ) : (
            <Text style={styles.transcriptText} numberOfLines={4} ellipsizeMode="head">{lines.join(' ')}</Text>
          )}
        </View>
        {error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.row}>
          <View style={styles.speakRow}>
            <Text style={styles.muted}>Voice</Text>
            <Switch value={speak} onValueChange={toggleSpeak} />
          </View>
          <Pressable onPress={clear}><Text style={styles.link}>Clear</Text></Pressable>
        </View>

        <Pressable style={[styles.primary, live && styles.stop]} onPress={() => setLive((v) => !v)}>
          <Text style={styles.primaryText}>{live ? 'Stop' : 'Start translating'}</Text>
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
