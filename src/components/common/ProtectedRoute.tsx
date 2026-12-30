import { Navigate } from 'react-router-dom';
import { getRoleHomeRoute, useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface">
        <div className="flex items-center gap-3 text-light-on-surface-variant font-label text-label-lg">
          <span className="material-symbols-outlined animate-spin text-light-primary">progress_activity</span>
          <span>Loading ClinicNova...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomeRoute(user.role)} replace />;
  }

  return <>{children}</>;
}
