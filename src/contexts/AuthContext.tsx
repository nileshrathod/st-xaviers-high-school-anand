import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AdminUserPublic, AuthSessionState } from '../types/content';

interface AuthContextValue {
  token: string | null;
  session: AuthSessionState;
  loading: boolean;
  refreshSession: () => Promise<void>;
  setupFirstAdmin: (payload: {
    email: string;
    displayName: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const DEFAULT_SESSION: AuthSessionState = {
  authenticated: false,
  user: null,
  setupRequired: false,
  envPasscodeConfigured: false,
  storageMode: 'r2_unconfigured',
  databaseMode: 'cloudflare_d1',
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Holds admin Bearer session token strictly in React memory (never localStorage or sessionStorage).
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSessionState>(DEFAULT_SESSION);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchSessionWithToken = useCallback(async (currentToken: string | null) => {
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (currentToken) {
        headers.Authorization = `Bearer ${currentToken}`;
      }
      const res = await fetch('/api/auth/session', { cache: 'no-store', headers });
      if (!res.ok) throw new Error('Session endpoint unavailable');
      const data = (await res.json()) as AuthSessionState;
      setSession(data);
      if (!data.authenticated && currentToken) {
        setToken(null);
      }
    } catch {
      setSession({
        ...DEFAULT_SESSION,
        authDisabledReason:
          'Unable to reach the administration service. Please verify the deployment API is online.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSessionWithToken(null);
  }, [fetchSessionWithToken]);

  const refreshSession = useCallback(async () => {
    await fetchSessionWithToken(token);
  }, [fetchSessionWithToken, token]);

  const setupFirstAdmin = async (payload: {
    email: string;
    displayName: string;
    password: string;
  }) => {
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { token?: string; user?: AdminUserPublic; error?: string };
      if (!res.ok || !json.token) {
        return { ok: false, error: json.error || 'Setup failed.' };
      }
      setToken(json.token);
      await fetchSessionWithToken(json.token);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not reach server authentication API.' };
    }
  };

  const login = async (email: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { token?: string; user?: AdminUserPublic; error?: string };
      if (!res.ok || !json.token) {
        return { ok: false, error: json.error || 'Invalid credentials.' };
      }
      setToken(json.token);
      await fetchSessionWithToken(json.token);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not reach server authentication API.' };
    }
  };

  const logout = async () => {
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore network errors during sign-out
      }
    }
    setToken(null);
    await fetchSessionWithToken(null);
  };

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return fetch(input, { ...init, headers });
    },
    [token],
  );

  return (
    <AuthContext.Provider
      value={{
        token,
        session,
        loading,
        refreshSession,
        setupFirstAdmin,
        login,
        logout,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
