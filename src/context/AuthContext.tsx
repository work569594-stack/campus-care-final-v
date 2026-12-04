import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  apiFetch,
  getActiveAuthScope,
  setActiveAuthScope,
  setSessionToken,
  type AuthScope,
} from '@/src/lib/api';
import type { Profile, Technician, TechnicianSpecialty } from '@/src/types/campus';

export interface AuthUser {
  id: string;
  email: string;
  full_name: string | null;
  enrollment_no: string | null;
  user_metadata?: {
    full_name?: string | null;
    enrollment_no?: string | null;
  };
}

interface AuthResponsePayload {
  user: {
    id: string;
    email: string;
    full_name: string | null;
    enrollment_no: string | null;
  } | null;
  profile: Profile | null;
  isAdmin: boolean;
  isWorker?: boolean;
  technician?: Technician | null;
  sessionToken?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  profile: Profile | null;
  isAdmin: boolean;
  isWorker: boolean;
  technician: Technician | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  signUp: (params: {
    full_name: string;
    enrollment_no: string;
    email: string;
    password: string;
  }) => Promise<AuthUser>;
  workerSignIn: (email: string, password: string) => Promise<AuthUser>;
  workerRegister: (params: {
    roster_technician_id?: string | null;
    full_name: string;
    specialty: TechnicianSpecialty;
    phone: string;
    email: string;
    password: string;
  }) => Promise<AuthUser>;
  adminSignIn: (email: string, password: string) => Promise<AuthUser>;
  claimAdmin: (params: {
    full_name: string;
    email: string;
    password: string;
  }) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeUser(raw: AuthResponsePayload['user']): AuthUser | null {
  if (!raw) return null;
  return {
    ...raw,
    user_metadata: {
      full_name: raw.full_name,
      enrollment_no: raw.enrollment_no,
    },
  };
}

function getScopeForPathname(pathname: string): AuthScope {
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/worker')) return 'worker';
  if (pathname.startsWith('/track') || pathname.startsWith('/report') || pathname.startsWith('/login')) {
    return 'student';
  }
  return 'default';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const routeScope = getScopeForPathname(location.pathname);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isWorker, setIsWorker] = useState(false);
  const [technician, setTechnician] = useState<Technician | null>(null);
  const [loading, setLoading] = useState(true);

  const applyAuthPayload = useCallback(
    (payload: AuthResponsePayload, scope: AuthScope = getActiveAuthScope()): AuthUser | null => {
      const nextUser = normalizeUser(payload.user);
      if (!nextUser) {
        setSessionToken(null, scope);
      } else if (payload.sessionToken) {
        setSessionToken(payload.sessionToken, scope);
      }
      setUser(nextUser);
      setProfile(payload.profile ?? null);
      setIsAdmin(Boolean(payload.isAdmin));
      setIsWorker(Boolean(payload.isWorker));
      setTechnician(payload.technician ?? null);
      return nextUser;
    },
    [],
  );

  const fetchMeForScope = useCallback(
    async (scope: AuthScope) => {
      setActiveAuthScope(scope);
      const url = scope === 'default' ? '/api/auth/me' : `/api/auth/me?scope=${scope}`;
      const payload = await apiFetch<AuthResponsePayload>(url);
      applyAuthPayload(payload, scope);
    },
    [applyAuthPayload],
  );

  const refreshProfile = useCallback(async () => {
    const scope = getScopeForPathname(location.pathname);
    try {
      await fetchMeForScope(scope);
    } catch {
      setSessionToken(null, scope);
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      setIsWorker(false);
      setTechnician(null);
    }
  }, [fetchMeForScope, location.pathname]);

  useEffect(() => {
    let active = true;
    setActiveAuthScope(routeScope);
    const url = routeScope === 'default' ? '/api/auth/me' : `/api/auth/me?scope=${routeScope}`;

    apiFetch<AuthResponsePayload>(url)
      .then((payload) => {
        if (!active) return;
        applyAuthPayload(payload, routeScope);
      })
      .catch(() => {
        if (!active) return;
        setSessionToken(null, routeScope);
        setUser(null);
        setProfile(null);
        setIsAdmin(false);
        setIsWorker(false);
        setTechnician(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [routeScope, applyAuthPayload]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const nextUser = applyAuthPayload(payload, 'student');
      if (!nextUser) {
        throw new Error('Unable to establish user session.');
      }
      return nextUser;
    },
    [applyAuthPayload],
  );

  const signUp = useCallback(
    async (params: {
      full_name: string;
      enrollment_no: string;
      email: string;
      password: string;
    }): Promise<AuthUser> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      const nextUser = applyAuthPayload(payload, 'student');
      if (!nextUser) {
        throw new Error('Unable to create user session.');
      }
      return nextUser;
    },
    [applyAuthPayload],
  );

  const workerSignIn = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/worker/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const nextUser = applyAuthPayload(payload, 'worker');
      if (!nextUser) {
        throw new Error('Unable to establish worker session.');
      }
      return nextUser;
    },
    [applyAuthPayload],
  );

  const workerRegister = useCallback(
    async (params: {
      roster_technician_id?: string | null;
      full_name: string;
      specialty: TechnicianSpecialty;
      phone: string;
      email: string;
      password: string;
    }): Promise<AuthUser> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/worker/register', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      const nextUser = applyAuthPayload(payload, 'worker');
      if (!nextUser) {
        throw new Error('Unable to create worker session.');
      }
      return nextUser;
    },
    [applyAuthPayload],
  );

  const adminSignIn = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const nextUser = applyAuthPayload(payload, 'admin');
      if (!nextUser) {
        throw new Error('Unable to establish staff session.');
      }
      return nextUser;
    },
    [applyAuthPayload],
  );

  const claimAdmin = useCallback(
    async (params: {
      full_name: string;
      email: string;
      password: string;
    }): Promise<AuthUser> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/admin/claim', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      const nextUser = applyAuthPayload(payload, 'admin');
      if (!nextUser) {
        throw new Error('Unable to establish staff admin session.');
      }
      return nextUser;
    },
    [applyAuthPayload],
  );

  const signOut = useCallback(async () => {
    const scope = getScopeForPathname(location.pathname);
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ scope }),
      });
    } finally {
      setSessionToken(null, scope);
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      setIsWorker(false);
      setTechnician(null);
    }
  }, [location.pathname]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        isWorker,
        technician,
        loading,
        configured: true,
        signIn,
        signUp,
        workerSignIn,
        workerRegister,
        adminSignIn,
        claimAdmin,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
