import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  apiFetch,
  getActiveAuthScope,
  setActiveAuthScope,
  setSessionToken,
  type AuthScope,
} from '@/src/lib/api';
import type {
  AccountStatus,
  AppRole,
  AuthIdentitySummary,
  Profile,
  RegistrationRequest,
  Technician,
  TechnicianSpecialty,
} from '@/src/types/campus';

export interface AuthUser {
  id: string;
  email: string;
  full_name: string | null;
  enrollment_no: string | null;
  institute_id?: string | null;
  account_status?: AccountStatus;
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
    institute_id?: string | null;
    account_status?: AccountStatus;
  } | null;
  profile: Profile | null;
  roles?: AppRole[];
  primaryRole?: AppRole | null;
  isAdmin: boolean;
  isFaculty?: boolean;
  isWorker?: boolean;
  accountStatus?: AccountStatus | null;
  linkedIdentities?: AuthIdentitySummary[];
  pendingRegistration?: RegistrationRequest | null;
  technician?: Technician | null;
  sessionToken?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  profile: Profile | null;
  roles: AppRole[];
  primaryRole: AppRole | null;
  isAdmin: boolean;
  isFaculty: boolean;
  isWorker: boolean;
  accountStatus: AccountStatus | null;
  linkedIdentities: AuthIdentitySummary[];
  pendingRegistration: RegistrationRequest | null;
  technician: Technician | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  signInWithInstituteId: (instituteId: string, password: string) => Promise<AuthResponsePayload>;
  signInWithGoogleToken: (idToken: string) => Promise<AuthResponsePayload>;
  signUp: (params: {
    full_name: string;
    enrollment_no: string;
    email: string;
    password: string;
  }) => Promise<AuthUser>;
  submitRegistrationRequest: (params: {
    full_name: string;
    institute_id: string;
    email: string;
    department_id: string;
    password?: string;
  }) => Promise<{ request: RegistrationRequest; sessionToken?: string | null }>;
  linkInstituteCredentials: (instituteId: string, password: string) => Promise<void>;
  updateProfile: (params: {
    full_name: string;
    phone?: string | null;
    department_id?: string | null;
    designation?: string | null;
  }) => Promise<void>;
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
  if (pathname.startsWith('/faculty')) return 'faculty';
  if (pathname.startsWith('/worker')) return 'worker';
  if (
    pathname.startsWith('/student') ||
    pathname.startsWith('/track') ||
    pathname.startsWith('/report') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/pending-approval')
  ) {
    return 'student';
  }
  return 'default';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const routeScope = getScopeForPathname(location.pathname);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [primaryRole, setPrimaryRole] = useState<AppRole | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isFaculty, setIsFaculty] = useState(false);
  const [isWorker, setIsWorker] = useState(false);
  const [accountStatus, setAccountStatus] = useState<AccountStatus | null>(null);
  const [linkedIdentities, setLinkedIdentities] = useState<AuthIdentitySummary[]>([]);
  const [pendingRegistration, setPendingRegistration] = useState<RegistrationRequest | null>(null);
  const [technician, setTechnician] = useState<Technician | null>(null);
  const [loading, setLoading] = useState(true);

  const clearState = useCallback(() => {
    setUser(null);
    setProfile(null);
    setRoles([]);
    setPrimaryRole(null);
    setIsAdmin(false);
    setIsFaculty(false);
    setIsWorker(false);
    setAccountStatus(null);
    setLinkedIdentities([]);
    setPendingRegistration(null);
    setTechnician(null);
  }, []);

  const applyAuthPayload = useCallback(
    (payload: AuthResponsePayload, scope: AuthScope = getActiveAuthScope()): AuthUser | null => {
      const nextUser = normalizeUser(payload.user);
      if (!nextUser) {
        setSessionToken(null, scope);
        clearState();
        return null;
      }
      if (payload.sessionToken) {
        const resolvedScope: AuthScope = payload.isAdmin
          ? 'admin'
          : payload.isFaculty
            ? 'faculty'
            : payload.isWorker
              ? 'worker'
              : scope;
        setSessionToken(payload.sessionToken, resolvedScope);
        setSessionToken(payload.sessionToken, scope);
      }
      setUser(nextUser);
      setProfile(payload.profile ?? null);
      setRoles(payload.roles ?? []);
      setPrimaryRole(payload.primaryRole ?? (payload.isAdmin ? 'admin' : payload.isFaculty ? 'faculty' : payload.isWorker ? 'worker' : 'student'));
      setIsAdmin(Boolean(payload.isAdmin));
      setIsFaculty(Boolean(payload.isFaculty));
      setIsWorker(Boolean(payload.isWorker));
      setAccountStatus(payload.accountStatus ?? payload.user?.account_status ?? 'active');
      setLinkedIdentities(payload.linkedIdentities ?? []);
      setPendingRegistration(payload.pendingRegistration ?? null);
      setTechnician(payload.technician ?? null);
      return nextUser;
    },
    [clearState],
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
      clearState();
    }
  }, [fetchMeForScope, clearState, location.pathname]);

  const isDemoRoute = location.pathname.startsWith('/demo');

  useEffect(() => {
    let active = true;
    // Do not attempt real auth override on /demo routes
    if (isDemoRoute) {
      setLoading(false);
      return;
    }

    setActiveAuthScope(routeScope);
    const url = routeScope === 'default' ? '/api/auth/me' : `/api/auth/me?scope=${routeScope}`;

    apiFetch<AuthResponsePayload>(url)
      .then((payload) => {
        if (!active) return;
        // Preserve current authenticated user if a different portal scope simply has no separate session
        if (payload.user) {
          applyAuthPayload(payload, routeScope);
        } else if (routeScope !== 'admin' && routeScope !== 'worker') {
          applyAuthPayload(payload, routeScope);
        } else {
          // On dedicated admin/worker portals, reflect unauthenticated state strictly for that guard
          clearState();
        }
      })
      .catch(() => {
        if (!active) return;
        setSessionToken(null, routeScope);
        clearState();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [routeScope, isDemoRoute, applyAuthPayload, clearState]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const nextUser = applyAuthPayload(payload, 'student');
      if (!nextUser) throw new Error('Unable to establish user session.');
      return nextUser;
    },
    [applyAuthPayload],
  );

  const signInWithInstituteId = useCallback(
    async (institute_id: string, password: string): Promise<AuthResponsePayload> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/login/institute', {
        method: 'POST',
        body: JSON.stringify({ institute_id, password }),
      });
      applyAuthPayload(payload, payload.isAdmin ? 'admin' : payload.isFaculty ? 'faculty' : 'student');
      return payload;
    },
    [applyAuthPayload],
  );

  const signInWithGoogleToken = useCallback(
    async (idToken: string): Promise<AuthResponsePayload> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/google/verify', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      applyAuthPayload(payload, payload.isAdmin ? 'admin' : payload.isFaculty ? 'faculty' : 'student');
      return payload;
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
      if (!nextUser) throw new Error('Unable to create user session.');
      return nextUser;
    },
    [applyAuthPayload],
  );

  const submitRegistrationRequest = useCallback(
    async (params: {
      full_name: string;
      institute_id: string;
      email: string;
      department_id: string;
      password?: string;
    }) => {
      const res = await apiFetch<{
        request: RegistrationRequest;
        identity?: AuthResponsePayload;
        sessionToken?: string | null;
      }>('/api/auth/register/request', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      if (res.sessionToken) {
        setSessionToken(res.sessionToken, 'student');
      }
      if (res.identity) {
        applyAuthPayload(res.identity, 'student');
      } else {
        await fetchMeForScope('student').catch(() => {});
      }
      return { request: res.request, sessionToken: res.sessionToken };
    },
    [applyAuthPayload, fetchMeForScope],
  );

  const linkInstituteCredentials = useCallback(
    async (institute_id: string, password: string) => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/account/link-institute', {
        method: 'POST',
        body: JSON.stringify({ institute_id, password }),
      });
      applyAuthPayload(payload, getActiveAuthScope());
    },
    [applyAuthPayload],
  );

  const updateProfile = useCallback(
    async (params: {
      full_name: string;
      phone?: string | null;
      department_id?: string | null;
      designation?: string | null;
    }) => {
      const payload = await apiFetch<AuthResponsePayload>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(params),
      });
      applyAuthPayload(payload, getActiveAuthScope());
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
      if (!nextUser) throw new Error('Unable to establish worker session.');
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
      if (!nextUser) throw new Error('Unable to create worker session.');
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
      if (!nextUser) throw new Error('Unable to establish staff session.');
      return nextUser;
    },
    [applyAuthPayload],
  );

  const claimAdmin = useCallback(
    async (params: { full_name: string; email: string; password: string }): Promise<AuthUser> => {
      const payload = await apiFetch<AuthResponsePayload>('/api/auth/admin/claim', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      const nextUser = applyAuthPayload(payload, 'admin');
      if (!nextUser) throw new Error('Unable to establish staff admin session.');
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
      clearState();
    }
  }, [clearState, location.pathname]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        roles,
        primaryRole,
        isAdmin,
        isFaculty,
        isWorker,
        accountStatus,
        linkedIdentities,
        pendingRegistration,
        technician,
        loading,
        configured: true,
        signIn,
        signInWithInstituteId,
        signInWithGoogleToken,
        signUp,
        submitRegistrationRequest,
        linkInstituteCredentials,
        updateProfile,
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
