import React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import type { PermissionCode } from '../../../shared/types.ts';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../ui/Button.tsx';

export function ProtectedRoute({
  permission,
  children,
}: {
  permission?: PermissionCode;
  children: React.ReactNode;
}) {
  const { user, isLoading, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F6]">
        <p className="text-sm font-medium text-slate-600">Loading Bekoji Primary Hospital workspace…</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center mt-12">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <h2 className="mt-3 text-base font-semibold text-slate-900">Access Restricted</h2>
        <p className="mt-1 text-sm text-slate-600">
          Your role ({user.role_name}) does not have permission to view this section.
        </p>
        <div className="mt-5">
          <Button variant="outline" onClick={() => navigate('/dashboard')}>
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
