import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY = 'signit.token';

// SecureStore (Keychain / Keystore) is not available on web, where localStorage is the fallback.
export const tokenStorage = {
  get: async (): Promise<string | null> =>
    Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) ?? null : SecureStore.getItemAsync(KEY),
  set: async (token: string): Promise<void> => {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, token);
    else await SecureStore.setItemAsync(KEY, token);
  },
  clear: async (): Promise<void> => {
    if (Platform.OS === 'web') globalThis.localStorage?.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY);
  },
};
