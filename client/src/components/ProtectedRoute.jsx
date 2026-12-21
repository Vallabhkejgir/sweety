import { Navigate } from 'react-router-dom';
import { useCurrentUser } from '../features/auth/useAuth.js';

export function ProtectedRoute({ children, allowedRoles = null }) {
  const { data: user, isLoading } = useCurrentUser();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm text-slate-500">Loading your logbook...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const userRole = user.role || 'PATIENT';
  if (Array.isArray(allowedRoles) && !allowedRoles.includes(userRole)) {
    return <Navigate to={userRole === 'DOCTOR' ? '/doctor' : '/'} replace />;
  }

  return children;
}
