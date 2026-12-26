import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getRoleHomePath } from '../lib/utils.js';

export function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 rounded-sm border border-slate-200 bg-white px-5 py-3 text-xs font-medium text-slate-600 shadow-xs">
          <Loader2 className="h-4 w-4 animate-spin text-[#ffb7c5]" />
          Checking your session...
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to={getRoleHomePath(user.userType)} replace />;
  }

  return children;
}

export function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 rounded-sm bg-white px-6 py-4 text-sm font-medium text-slate-600 shadow-sm ring-1 ring-slate-200">
          <Loader2 className="h-5 w-5 animate-spin text-rose-600" />
          Checking your session...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.userType)) {
    return <Navigate to={getRoleHomePath(user.userType)} replace />;
  }

  return children;
}
