import React, { createContext, useCallback, useContext, useState } from 'react';
import { getDemoSnapshotData } from '@/src/lib/data';
import { useToast } from '@/src/context/ToastContext';
import type { DemoRole, DemoSnapshot, IssueStatus, RegistrationStatus } from '@/src/types/campus';

export const DEMO_RESTRICTED_MESSAGE =
  'This action is unavailable in Demo Mode. Sign in with your institutional account to access this functionality.';

interface DemoContextValue {
  demoRole: DemoRole | null;
  snapshot: DemoSnapshot | null;
  loading: boolean;
  error: string | null;
  loadDemoRole: (role: DemoRole) => Promise<void>;
  exitDemo: () => void;
  notifyRestricted: () => void;
  markDemoNotificationRead: (id: string) => void;
  markAllDemoNotificationsRead: () => void;
  updateDemoIssueStatus: (issueId: string, status: IssueStatus) => void;
  reviewDemoRegistration: (regId: string, status: RegistrationStatus, note?: string) => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const { pushToast } = useToast();
  const [demoRole, setDemoRole] = useState<DemoRole | null>(null);
  const [snapshot, setSnapshot] = useState<DemoSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDemoRole = useCallback(async (role: DemoRole) => {
    setLoading(true);
    setError(null);
    setDemoRole(role);
    try {
      const data = await getDemoSnapshotData(role);
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Demo Mode preview.');
    } finally {
      setLoading(false);
    }
  }, []);

  const exitDemo = useCallback(() => {
    setDemoRole(null);
    setSnapshot(null);
    setError(null);
  }, []);

  const notifyRestricted = useCallback(() => {
    pushToast({
      title: 'Demo Mode',
      description: DEMO_RESTRICTED_MESSAGE,
      variant: 'error',
    });
  }, [pushToast]);

  // Safe strictly in-memory temporary demo interactions (zero DB writes)
  const markDemoNotificationRead = useCallback((id: string) => {
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === id ? { ...n, read_at: new Date().toISOString() } : n,
        ),
      };
    });
  }, []);

  const markAllDemoNotificationsRead = useCallback(() => {
    const now = new Date().toISOString();
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read_at: n.read_at ?? now })),
      };
    });
  }, []);

  const updateDemoIssueStatus = useCallback((issueId: string, status: IssueStatus) => {
    const now = new Date().toISOString();
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        issues: prev.issues.map((i) =>
          i.id === issueId
            ? {
                ...i,
                status,
                updated_at: now,
                resolved_at: status === 'resolved' ? now : i.resolved_at,
              }
            : i,
        ),
      };
    });
  }, []);

  const reviewDemoRegistration = useCallback(
    (regId: string, status: RegistrationStatus, note?: string) => {
      const now = new Date().toISOString();
      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          registrations: prev.registrations.map((r) =>
            r.id === regId
              ? {
                  ...r,
                  status,
                  admin_note: note?.trim() || r.admin_note,
                  reviewed_by_name: 'Estates Admin (Demo)',
                  reviewed_at: now,
                  updated_at: now,
                }
              : r,
          ),
        };
      });
    },
    [],
  );

  return (
    <DemoContext.Provider
      value={{
        demoRole,
        snapshot,
        loading,
        error,
        loadDemoRole,
        exitDemo,
        notifyRestricted,
        markDemoNotificationRead,
        markAllDemoNotificationsRead,
        updateDemoIssueStatus,
        reviewDemoRegistration,
      }}
    >
      {children}
    </DemoContext.Provider>
  );
}

export function useDemo(): DemoContextValue {
  const ctx = useContext(DemoContext);
  if (!ctx) {
    throw new Error('useDemo must be used inside DemoProvider');
  }
  return ctx;
}
