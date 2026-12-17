import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../firebase/authContext';

interface AdminLoginModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function AdminLoginModal({ onClose, onSuccess }: AdminLoginModalProps) {
  const { loginAsAdmin, claimAdminCredentials } = useAuth();

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/bootstrap-status')
      .then((res) => res.json())
      .then((data: { ready?: boolean }) => {
        if (!active) return;
        setSetupRequired(!data.ready);
      })
      .catch(() => {
        if (!active) return;
        setSetupRequired(false);
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Administrator email and password are required.');
      return;
    }

    if (setupRequired) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (setupRequired) {
        await claimAdminCredentials(trimmedEmail, password);
      } else {
        await loginAsAdmin(trimmedEmail, password);
      }
      onSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (setupRequired && msg.toLowerCase().includes('already configured')) {
        setSetupRequired(false);
        setError('Administrator password is already configured. Please sign in.');
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-blue-950/60 backdrop-blur-xs overflow-y-auto flex items-center justify-center p-3 sm:p-4"
    >
      <div className="bg-white border border-blue-200 rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl animate-fade-scale my-auto">
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-purple-900 to-blue-950 text-white flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-white" />
            <h2 id="admin-modal-title" className="text-base font-bold tracking-tight">
              {setupRequired ? 'Administrator Initial Setup' : 'Private Administrator Access'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 text-white/80 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          {checkingStatus ? (
            <div className="py-8 text-center text-sm text-blue-900/75">
              Checking administrator security configuration...
            </div>
          ) : (
            <>
              <p className="text-xs text-blue-900/80 leading-relaxed">
                {setupRequired
                  ? 'Set the initial password for the designated Super Administrator account. Once configured, this setup locks permanently.'
                  : 'Sign in with the designated Super Administrator email address and password.'}
              </p>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-blue-950">Email Address</span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter email address"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-blue-950">
                  {setupRequired ? 'Create Administrator Password' : 'Password'}
                </span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={setupRequired ? 8 : 1}
                    autoComplete={setupRequired ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-700 hover:text-purple-800 p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              {setupRequired && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-blue-950">Confirm Password</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                </label>
              )}

              {error && (
                <p role="alert" className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-800 to-purple-800 hover:from-blue-900 hover:to-purple-900 rounded-lg shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {setupRequired ? <KeyRound className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {submitting
                    ? 'Verifying...'
                    : setupRequired
                      ? 'Configure & Sign In'
                      : 'Sign In'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
