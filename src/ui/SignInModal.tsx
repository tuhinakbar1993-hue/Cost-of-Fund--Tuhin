import React, { useEffect, useState } from 'react';
import {
  Ban,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { SUPER_ADMIN_NAME, useAuth } from '../firebase/authContext';

export type SignInModalTab = 'signin' | 'register' | 'admin';

interface SignInModalProps {
  initialTab?: SignInModalTab;
  onClose: () => void;
  onAuthorized: (role: 'super_admin' | 'user') => void;
}

export function SignInModal({
  initialTab = 'signin',
  onClose,
  onAuthorized,
}: SignInModalProps) {
  const {
    authReady,
    firebaseUser,
    isSignedIn,
    profile,
    profileLoading,
    authBusy,
    authError,
    clearAuthError,
    isSuperAdmin,
    canAccessWorkspace,
    signInWithGoogle,
    loginWithPassword,
    registerWithPassword,
    loginAsAdmin,
    claimAdminCredentials,
    signOutUser,
    submitAccessRequest,
  } = useAuth();

  const [tab, setTab] = useState<SignInModalTab>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [googleAttempted, setGoogleAttempted] = useState(false);

  // Registration & Google access-request fields
  const [displayName, setDisplayName] = useState('');
  const [designation, setDesignation] = useState('');
  const [branchName, setBranchName] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestMsg, setRequestMsg] = useState<string | null>(null);
  const [requestErr, setRequestErr] = useState<string | null>(null);

  // Administrator bootstrap check
  const [checkingAdminStatus, setCheckingAdminStatus] = useState(false);
  const [adminSetupRequired, setAdminSetupRequired] = useState(false);

  // Auto-redirect as soon as workspace access is authorized
  useEffect(() => {
    if (canAccessWorkspace) {
      onAuthorized(isSuperAdmin ? 'super_admin' : 'user');
    }
  }, [canAccessWorkspace, isSuperAdmin, onAuthorized]);

  // Populate Google user details when signed in and awaiting access request
  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setDesignation(profile.designation || '');
      setBranchName(profile.branchName || '');
      setRequestNote(profile.requestNote || '');
    } else if (firebaseUser) {
      setDisplayName(firebaseUser.displayName || '');
    }
  }, [profile, firebaseUser]);

  // Close on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearAuthError();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearAuthError, onClose]);

  // Check administrator setup status when Admin tab is opened
  useEffect(() => {
    if (tab !== 'admin') return;
    let active = true;
    setCheckingAdminStatus(true);
    fetch('/api/admin/bootstrap-status')
      .then((res) => res.json())
      .then((data: { ready?: boolean }) => {
        if (active) setAdminSetupRequired(!data.ready);
      })
      .catch(() => {
        if (active) setAdminSetupRequired(false);
      })
      .finally(() => {
        if (active) setCheckingAdminStatus(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  const handleClose = () => {
    clearAuthError();
    onClose();
  };

  const switchTab = (next: SignInModalTab) => {
    setTab(next);
    setFormError(null);
    setGoogleAttempted(false);
    clearAuthError();
  };

  const handleGoogleClick = async () => {
    setFormError(null);
    setGoogleAttempted(true);
    await signInWithGoogle();
  };

  const handleUserSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setGoogleAttempted(false);
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setFormError('Please enter both your email address and password.');
      return;
    }

    try {
      await loginWithPassword(trimmedEmail, password);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setGoogleAttempted(false);
    clearAuthError();

    if (!displayName.trim()) {
      setFormError('Full name is required.');
      return;
    }
    if (!email.trim()) {
      setFormError('Email address is required.');
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }

    try {
      await registerWithPassword({
        email: email.trim(),
        password,
        displayName: displayName.trim(),
        designation: designation.trim(),
        branchName: branchName.trim(),
        requestNote: requestNote.trim(),
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setGoogleAttempted(false);
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setFormError('Administrator email and password are required.');
      return;
    }

    if (adminSetupRequired) {
      if (password.length < 8) {
        setFormError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }
    }

    try {
      if (adminSetupRequired) {
        await claimAdminCredentials(trimmedEmail, password);
      } else {
        await loginAsAdmin(trimmedEmail, password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Administrator authentication failed.';
      if (adminSetupRequired && msg.toLowerCase().includes('already configured')) {
        setAdminSetupRequired(false);
        setFormError('Administrator password is already configured. Please sign in.');
      } else {
        setFormError(msg);
      }
    }
  };

  const handleGoogleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingRequest(true);
    setRequestErr(null);
    setRequestMsg(null);
    try {
      await submitAccessRequest({
        displayName: displayName.trim(),
        designation: designation.trim(),
        branchName: branchName.trim(),
        requestNote: requestNote.trim(),
      });
      setRequestMsg(
        profile
          ? 'Your profile details have been updated while awaiting Super Administrator approval.'
          : `Your access request has been submitted to Super Administrator ${SUPER_ADMIN_NAME}.`
      );
    } catch (err) {
      setRequestErr(err instanceof Error ? err.message : 'Failed to submit access request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const activeEmail = profile?.email || firebaseUser?.email || '';
  const isPending = profile?.status === 'pending';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-50 bg-blue-950/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-4 flex items-center justify-center"
    >
      <div className="bg-white border border-blue-200 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl animate-fade-scale my-auto">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-blue-900 via-purple-900 to-blue-950 text-white flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-white shrink-0" />
            <h2 id="signin-modal-title" className="text-sm sm:text-base font-bold tracking-tight truncate">
              {tab === 'admin' && !isSignedIn
                ? adminSetupRequired
                  ? 'Administrator Initial Setup'
                  : 'Administrator Sign In'
                : isSignedIn
                  ? 'Account Access Status'
                  : 'Sign In to Cost of Fund by Tuhin'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sign-in dialog"
            className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {!authReady || profileLoading ? (
            <div className="py-8 text-center text-sm text-blue-900/75">
              Verifying your authentication status...
            </div>
          ) : !isSignedIn ? (
            <>
              <p className="text-xs text-blue-900/80 leading-relaxed">
                Sign in with an approved account, or request access from Super Administrator{' '}
                <strong>{SUPER_ADMIN_NAME}</strong>.
              </p>

              {/* Google Sign-In */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleGoogleClick}
                  disabled={authBusy}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 via-purple-700 to-blue-800 hover:from-blue-800 hover:to-purple-800 rounded-xl shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  {authBusy && googleAttempted ? 'Connecting to Google...' : 'Continue with Google Sign-In'}
                </button>

                {googleAttempted && authError && (
                  <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 text-[11px] text-blue-900/60">
                <div className="h-px flex-1 bg-blue-200" />
                <span>or use Email &amp; Password</span>
                <div className="h-px flex-1 bg-blue-200" />
              </div>

              {/* Auth Mode Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-blue-50 border border-blue-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => switchTab('signin')}
                  className={`py-2 px-2 text-xs font-semibold rounded-lg cursor-pointer transition-all truncate ${
                    tab === 'signin'
                      ? 'bg-gradient-to-r from-blue-700 to-purple-700 text-white shadow-xs'
                      : 'text-blue-900/75 hover:text-blue-950'
                  }`}
                >
                  User Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className={`py-2 px-2 text-xs font-semibold rounded-lg cursor-pointer transition-all truncate ${
                    tab === 'register'
                      ? 'bg-gradient-to-r from-blue-700 to-purple-700 text-white shadow-xs'
                      : 'text-blue-900/75 hover:text-blue-950'
                  }`}
                >
                  Request Access
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('admin')}
                  className={`py-2 px-2 text-xs font-semibold rounded-lg cursor-pointer transition-all truncate ${
                    tab === 'admin'
                      ? 'bg-gradient-to-r from-blue-900 to-purple-900 text-white shadow-xs'
                      : 'text-blue-900/75 hover:text-blue-950'
                  }`}
                >
                  Administrator
                </button>
              </div>

              {tab === 'signin' && (
                <form onSubmit={handleUserSignIn} className="space-y-3" noValidate>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-blue-950">Email Address</span>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-blue-950">Password</span>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-700 hover:text-purple-800 p-1 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  {(formError || (!googleAttempted && authError)) && (
                    <p
                      role="alert"
                      className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
                    >
                      {formError || authError}
                    </p>
                  )}

                  <div className="pt-1 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="px-4 py-2.5 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-800 to-purple-800 hover:from-blue-900 hover:to-purple-900 rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {authBusy ? 'Signing in...' : 'Sign In'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3" noValidate>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Full Name *"
                      className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                    <input
                      type="email"
                      required
                      maxLength={200}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email Address *"
                      className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                    <input
                      type="text"
                      maxLength={120}
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="Designation"
                      className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                    <input
                      type="text"
                      maxLength={120}
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="Branch / Division"
                      className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                  </div>

                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create Password (min 8 characters) *"
                      className="w-full pl-3 pr-10 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-700 hover:text-purple-800 p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={400}
                    value={requestNote}
                    onChange={(e) => setRequestNote(e.target.value)}
                    placeholder="Purpose / note for Super Administrator"
                    className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                  />

                  {(formError || (!googleAttempted && authError)) && (
                    <p
                      role="alert"
                      className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
                    >
                      {formError || authError}
                    </p>
                  )}

                  <div className="pt-1 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="px-4 py-2.5 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-purple-700 to-blue-800 hover:from-purple-800 hover:to-blue-900 rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {authBusy ? 'Submitting...' : 'Submit Access Request'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'admin' && (
                <form onSubmit={handleAdminSubmit} className="space-y-3" noValidate>
                  {checkingAdminStatus ? (
                    <div className="py-6 text-center text-xs text-blue-900/75">
                      Checking administrator configuration...
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-blue-900/80 leading-relaxed">
                        {adminSetupRequired
                          ? 'Set the initial password for the designated Super Administrator account. Once configured, this setup locks permanently.'
                          : 'Sign in with the designated Super Administrator email address and password.'}
                      </p>

                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-blue-950">
                          Administrator Email
                        </span>
                        <input
                          type="email"
                          required
                          autoComplete="username"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Enter administrator email"
                          className="w-full px-3.5 py-2.5 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-blue-950">
                          {adminSetupRequired ? 'Create Administrator Password' : 'Password'}
                        </span>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={adminSetupRequired ? 8 : 1}
                            autoComplete={adminSetupRequired ? 'new-password' : 'current-password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((p) => !p)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-700 hover:text-purple-800 p-1 cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </label>

                      {adminSetupRequired && (
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-blue-950">
                            Confirm Password
                          </span>
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Confirm password"
                            className="w-full px-3.5 py-2.5 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                          />
                        </label>
                      )}

                      {formError && (
                        <p
                          role="alert"
                          className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
                        >
                          {formError}
                        </p>
                      )}

                      <div className="pt-1 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleClose}
                          className="px-4 py-2.5 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-xl cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-900 to-purple-900 hover:from-blue-950 hover:to-purple-950 rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
                        >
                          {adminSetupRequired ? (
                            <KeyRound className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          {authBusy
                            ? 'Verifying...'
                            : adminSetupRequired
                              ? 'Configure & Sign In'
                              : 'Sign In as Admin'}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              )}
            </>
          ) : profile?.status === 'declined' || profile?.status === 'removed' ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-red-600 text-white shrink-0">
                  {profile.status === 'removed' ? (
                    <Ban className="w-5 h-5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-red-950">
                    {profile.status === 'removed'
                      ? 'Application Access Revoked'
                      : 'Access Request Declined'}
                  </h3>
                  <p className="text-xs text-red-900/85 leading-relaxed">
                    Account <span className="font-mono">{activeEmail}</span> is currently marked as{' '}
                    <strong className="uppercase">{profile.status}</strong> by the Super
                    Administrator. Document upload, financial calculation, and report generation are
                    locked.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  disabled={authBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            </div>
          ) : isPending && !firebaseUser ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-purple-700 to-blue-700 text-white shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-blue-950">
                    Access Request Pending Super Admin Approval
                  </h3>
                  <p className="text-xs text-blue-900/75 leading-relaxed">
                    Signed in as <span className="font-mono text-blue-950">{activeEmail}</span>.
                    Your account is awaiting explicit approval from {SUPER_ADMIN_NAME}. Workspace
                    features unlock automatically once approved.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-purple-700 to-blue-700 text-white shrink-0">
                  {isPending ? <Clock className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-blue-950">
                    {isPending
                      ? 'Access Request Pending Super Admin Approval'
                      : 'Complete Your Access Request'}
                  </h3>
                  <p className="text-xs text-blue-900/75 leading-relaxed">
                    Signed in as <span className="font-mono text-blue-950">{activeEmail}</span>.{' '}
                    {isPending
                      ? `Your request is awaiting explicit approval from ${SUPER_ADMIN_NAME}.`
                      : `Submit your banking details below to request access from ${SUPER_ADMIN_NAME}.`}
                  </p>
                </div>
              </div>

              <form onSubmit={handleGoogleRequestSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-blue-950 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-blue-950 mb-1">
                      Designation
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Officer / Senior Officer"
                      className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-blue-950 mb-1">
                    Branch / Division
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="e.g. SAMD, Head Office / Patiya Branch"
                    className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-blue-950 mb-1">
                    Purpose / Note for Super Administrator
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={requestNote}
                    onChange={(e) => setRequestNote(e.target.value)}
                    placeholder="Briefly state your division or purpose for access..."
                    className="w-full px-3 py-2 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                </div>

                {requestMsg && (
                  <p className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                    {requestMsg}
                  </p>
                )}
                {requestErr && (
                  <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {requestErr}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="px-4 py-2 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={submittingRequest}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {submittingRequest
                        ? 'Saving...'
                        : isPending
                          ? 'Update Request'
                          : 'Submit Access Request'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
