import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api, ApiError, User } from './api';

const TOKEN_KEY = 'signit.token';

type AuthState = {
  ready: boolean;
  user: User | null;
  token: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const clear = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    setToken(null);
    setUser(null);
  }, []);

  const adopt = useCallback(async (t: string, u: User) => {
    await SecureStore.setItemAsync(TOKEN_KEY, t);
    setToken(t);
    setUser(u);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const saved = await SecureStore.getItemAsync(TOKEN_KEY);
        if (saved) {
          const { user: u } = await api.me(saved);
          setToken(saved);
          setUser(u);
        }
      } catch (e) {
        // Only drop the session if the server rejected it; stay signed in when merely offline.
        if (e instanceof ApiError && e.status === 401) await clear();
      } finally {
        setReady(true);
      }
    })();
  }, [clear]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      user,
      token,
      signIn: async (email, password) => {
        const r = await api.login(email, password);
        await adopt(r.token, r.user);
      },
      signUp: async (email, password) => {
        const r = await api.register(email, password);
        await adopt(r.token, r.user);
      },
      signOut: clear,
      deleteAccount: async () => {
        if (!token) return;
        await api.deleteAccount(token);
        await clear();
      },
    }),
    [ready, user, token, adopt, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
