import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Cross, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { ApiError } from '../services/api.ts';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/FormField.tsx';

export function LoginPage() {
  const { user, isLoading, needsBootstrap, hospitalName, hospitalLocation, login, bootstrapAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Initial administrator bootstrap fields
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isLoading && user) {
    return <Navigate to={redirectTarget} replace />;
  }

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await login(username, password);
      showToast('success', 'Signed in successfully');
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await bootstrapAdmin({
        full_name: adminFullName,
        username,
        email: adminEmail || undefined,
        phone: adminPhone || undefined,
        password,
      });
      showToast('success', 'Hospital Administrator account created');
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Failed to initialize administrator account.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F6] flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F5E59] text-white shrink-0">
            <Cross className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">{hospitalName}</h1>
            <p className="text-xs text-slate-600">{hospitalLocation}</p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-7">
          {needsBootstrap ? (
            <>
              <div className="mb-5">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5E59]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>First-Time System Setup</span>
                </div>
                <h2 className="mt-1.5 text-lg font-semibold text-slate-900">
                  Create Hospital Administrator
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  No staff accounts exist yet. Create the initial Hospital Administrator to unlock registration, scheduling, and staff management.
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                <Input
                  label="Administrator Full Name"
                  required
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  placeholder="e.g. Dr. Abebe Tadesse"
                />
                <Input
                  label="Username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin"
                  hint="3–40 characters (letters, numbers, _, ., -)"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Email"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@bekoji.et"
                  />
                  <Input
                    label="Phone"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="0911223344"
                  />
                </div>
                <div className="relative">
                  <Input
                    label="Password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    hint="Use at least 8 characters with letters and numbers."
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-[34px] rounded p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <Button type="submit" loading={submitting} className="w-full">
                  Create Administrator & Sign In
                </Button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-900">Staff Sign In</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Digital Patient Registration & Appointment System
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <Input
                  label="Username or Email"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your staff username"
                />

                <div className="relative">
                  <Input
                    label="Password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-[34px] rounded p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <Button type="submit" loading={submitting} className="w-full">
                  Sign In
                </Button>
              </form>
            </>
          )}
        </div>

        <div className="mt-4 flex flex-col items-center gap-2 text-xs text-slate-500">
          <p>Authorized hospital staff only · Patient records are protected and audited.</p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-medium text-[#0F5E59] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Bekoji Primary Hospital Homepage</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
