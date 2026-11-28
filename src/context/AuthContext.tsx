import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUser, PermissionCode } from '../../shared/types.ts';
import { apiRequest, setAuthToken, setUnauthorizedHandler } from '../services/api.ts';

interface BootstrapStatus {
  needsBootstrap: boolean;
  hospitalName: string;
  hospitalLocation: string;
  user?: AuthUser | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  needsBootstrap: boolean;
  hospitalName: string;
  hospitalLocation: string;
  hasPermission: (permission: PermissionCode) => boolean;
  login: (username: string, password: string) => Promise<void>;
  bootstrapAdmin: (payload: {
    full_name: string;
    username: string;
    email?: string;
    phone?: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshBootstrapStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [hospitalName, setHospitalName] = useState('Bekoji Primary Hospital');
  const [hospitalLocation, setHospitalLocation] = useState('Bekoji, Arsi Zone, Oromia, Ethiopia');

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const res = await apiRequest<{ data: BootstrapStatus }>('/api/auth/bootstrap-status');
      setNeedsBootstrap(res.data.needsBootstrap);
      setHospitalName(res.data.hospitalName);
      setHospitalLocation(res.data.hospitalLocation);
      if (res.data.user !== undefined) {
        setUser(res.data.user);
      }
    } catch {
      // Keep default state if status call temporarily unavailable
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setUser(null);
    });
    void refreshBootstrapStatus();
  }, [refreshBootstrapStatus]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await apiRequest<{ data: { token: string; user: AuthUser } }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(res.data.token);
    setUser(res.data.user);
    setNeedsBootstrap(false);
  }, []);

  const bootstrapAdmin = useCallback(
    async (payload: {
      full_name: string;
      username: string;
      email?: string;
      phone?: string;
      password: string;
    }) => {
      const res = await apiRequest<{ data: { token: string; user: AuthUser } }>(
        '/api/auth/bootstrap-admin',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setAuthToken(res.data.token);
      setUser(res.data.user);
      setNeedsBootstrap(false);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    } finally {
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  const hasPermission = useCallback(
    (permission: PermissionCode) => {
      if (!user) return false;
      return user.permissions.includes(permission);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        needsBootstrap,
        hospitalName,
        hospitalLocation,
        hasPermission,
        login,
        bootstrapAdmin,
        logout,
        refreshBootstrapStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
