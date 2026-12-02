import React, { useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/auth';
import { AuthScreen } from './src/screens/AuthScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TranslateScreen } from './src/screens/TranslateScreen';
import { colors } from './src/theme';

function Root() {
  const { ready, user } = useAuth();
  const [tab, setTab] = useState<'translate' | 'settings'>('translate');

  if (!ready) {
    return <View style={styles.splash}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (!user) return <AuthScreen />;

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.body}>{tab === 'translate' ? <TranslateScreen /> : <SettingsScreen />}</View>
      <View style={styles.tabs}>
        {(['translate', 'settings'] as const).map((t) => (
          <Pressable key={t} style={styles.tab} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabActive]}>{t === 'translate' ? 'Translate' : 'Settings'}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Root />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' },
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
  tab: { flex: 1, padding: 14, alignItems: 'center' },
  tabText: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  tabActive: { color: colors.primary },
});
