import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { PermissionDeniedState } from '@/src/components/ui/DataStates';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
  requireFaculty?: boolean;
  requireWorker?: boolean;
  requireApproved?: boolean;
}

export function ProtectedRoute({
  children,
  requireAdmin = false,
  requireFaculty = false,
  requireWorker = false,
  requireApproved = false,
}: ProtectedRouteProps) {
  const { user, isAdmin, isFaculty, isWorker, accountStatus, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-300" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    const loginPath = requireAdmin
      ? '/admin/login'
      : requireWorker
        ? '/worker/login'
        : '/login';
    return <Navigate to={loginPath} state={{ from: location.pathname + location.search }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return (
      <PermissionDeniedState
        title="Administrator Access Required"
        message="This console is restricted to authorized campus administrators. Please sign in with a verified admin account."
        ctaTo="/admin/login"
        ctaLabel="Staff Sign In"
      />
    );
  }

  if (requireFaculty && !isFaculty && !isAdmin) {
    return (
      <PermissionDeniedState
        title="Faculty Access Required"
        message="This portal is restricted to verified faculty members and administrators."
        ctaTo="/login"
        ctaLabel="Sign In"
      />
    );
  }

  if (requireWorker && !isWorker) {
    return (
      <PermissionDeniedState
        title="Maintenance Worker Access Required"
        message="This portal is restricted to registered campus maintenance workers."
        ctaTo="/worker/login"
        ctaLabel="Worker Sign In"
      />
    );
  }

  if (requireApproved && accountStatus && accountStatus !== 'active' && !isAdmin) {
    return <Navigate to="/pending-approval" replace />;
  }

  return <>{children}</>;
}
