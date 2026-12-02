import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../auth';
import { colors } from '../theme';

export function SettingsScreen() {
  const { user, signOut, deleteAccount } = useAuth();
  const [deleting, setDeleting] = useState(false);

  function confirmDelete() {
    Alert.alert(
      'Delete account?',
      'Your account will be permanently deleted. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount();
            } catch (e) {
              setDeleting(false);
              Alert.alert('Could not delete account', (e as Error).message);
            }
          },
        },
      ],
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Signed in as</Text>
      <Text style={styles.email}>{user?.email}</Text>

      <Pressable style={styles.button} onPress={signOut}>
        <Text style={styles.buttonText}>Log out</Text>
      </Pressable>

      <View style={styles.danger}>
        <Text style={styles.dangerTitle}>Delete account</Text>
        <Text style={styles.muted}>Permanently removes your account. Camera frames are never stored, so there is nothing else to clean up.</Text>
        <Pressable style={[styles.button, styles.deleteButton]} onPress={confirmDelete} disabled={deleting}>
          {deleting ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Delete my account</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 24, gap: 14 },
  label: { color: colors.muted, fontSize: 13 },
  email: { color: colors.text, fontSize: 20, fontWeight: '600', marginBottom: 12 },
  button: { backgroundColor: colors.card, borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  buttonText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  danger: { marginTop: 32, gap: 10, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.danger },
  dangerTitle: { color: colors.danger, fontSize: 17, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14 },
  deleteButton: { backgroundColor: colors.danger, borderColor: colors.danger },
});
