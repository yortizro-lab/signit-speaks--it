import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../auth';
import { colors } from '../theme';

export function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === 'register';
  const canSubmit = email.includes('@') && password.length >= 8 && !busy;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await (isRegister ? signUp : signIn)(email.trim(), password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text style={styles.title}>SignIt</Text>
      <Text style={styles.subtitle}>Sign language to text and voice, live.</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Password (8+ characters)"
        placeholderTextColor={colors.muted}
        secureTextEntry
        autoComplete={isRegister ? 'new-password' : 'current-password'}
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={canSubmit ? submit : undefined}
      />

      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable style={[styles.button, !canSubmit && styles.disabled]} disabled={!canSubmit} onPress={submit}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{isRegister ? 'Create account' : 'Log in'}</Text>}
      </Pressable>

      <Pressable onPress={() => { setMode(isRegister ? 'login' : 'register'); setError(null); }}>
        <Text style={styles.link}>{isRegister ? 'Already have an account? Log in' : 'New here? Create an account'}</Text>
      </Pressable>
      {isRegister && <Text style={styles.note}>You can delete your account and data at any time from Settings.</Text>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24, gap: 14 },
  title: { color: colors.text, fontSize: 40, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: colors.muted, fontSize: 16, textAlign: 'center', marginBottom: 20 },
  input: { backgroundColor: colors.card, color: colors.text, borderRadius: 12, padding: 16, fontSize: 16, borderWidth: 1, borderColor: colors.border },
  button: { backgroundColor: colors.primary, borderRadius: 12, padding: 16, alignItems: 'center' },
  disabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  link: { color: colors.primary, textAlign: 'center', marginTop: 8, fontSize: 15 },
  note: { color: colors.muted, textAlign: 'center', fontSize: 13 },
  error: { color: colors.danger, textAlign: 'center' },
});
