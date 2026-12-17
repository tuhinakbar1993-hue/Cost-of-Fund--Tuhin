import React, { useEffect, useState } from 'react';
import {
  Ban,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { SUPER_ADMIN_NAME, useAuth } from '../firebase/authContext';

interface AccessGateViewProps {
  compact?: boolean;
}

type UnauthedTab = 'signin' | 'register';

export function AccessGateView({ compact = false }: AccessGateViewProps) {
  const {
    authReady,
    firebaseUser,
    isSignedIn,
    profile,
    profileLoading,
    authBusy,
    authError,
    clearAuthError,
    signInWithGoogle,
    loginWithPassword,
    registerWithPassword,
    signOutUser,
    submitAccessRequest,
  } = useAuth();

  const [tab, setTab] = useState<UnauthedTab>('signin');
  const [credEmail, setCredEmail] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [showCredPw, setShowCredPw] = useState(false);
  const [credErr, setCredErr] = useState<string | null>(null);
  const [googleAttempted, setGoogleAttempted] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [designation, setDesignation] = useState('');
  const [branchName, setBranchName] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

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

  const handleGoogleSignIn = async () => {
    setCredErr(null);
    setGoogleAttempted(true);
    await signInWithGoogle();
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredErr(null);
    setGoogleAttempted(false);
    clearAuthError();
    if (!credEmail.trim() || !credPassword) {
      setCredErr('Please enter both your email address and password.');
      return;
    }
    try {
      await loginWithPassword(credEmail.trim(), credPassword);
    } catch (err) {
      setCredErr(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  const handlePasswordRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredErr(null);
    setGoogleAttempted(false);
    clearAuthError();
    if (!displayName.trim()) {
      setCredErr('Full name is required.');
      return;
    }
    if (!credEmail.trim()) {
      setCredErr('Email address is required.');
      return;
    }
    if (credPassword.length < 8) {
      setCredErr('Password must be at least 8 characters long.');
      return;
    }
    try {
      await registerWithPassword({
        email: credEmail.trim(),
        password: credPassword,
        displayName: displayName.trim(),
        designation: designation.trim(),
        branchName: branchName.trim(),
        requestNote: requestNote.trim(),
      });
    } catch (err) {
      setCredErr(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  const handleGoogleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitErr(null);
    setSubmitMsg(null);
    try {
      await submitAccessRequest({
        displayName: displayName.trim(),
        designation: designation.trim(),
        branchName: branchName.trim(),
        requestNote: requestNote.trim(),
      });
      setSubmitMsg(
        profile
          ? 'Your profile details have been updated while awaiting Super Administrator approval.'
          : `Your access request has been submitted to Super Administrator ${SUPER_ADMIN_NAME}.`
      );
    } catch (err) {
      setSubmitErr(err instanceof Error ? err.message : 'Failed to submit access request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady || profileLoading) {
    return (
      <div className="glass-panel-strong border border-blue-200 rounded-2xl p-6 text-center text-sm text-blue-900">
        Verifying your access credentials...
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div
        className={`glass-panel-strong border border-blue-200 rounded-2xl shadow-sm ${
          compact ? 'p-6' : 'p-8 max-w-xl mx-auto'
        } space-y-5`}
      >
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-700 to-purple-700 text-white shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-blue-950">
              Authorized Banking Access Required
            </h3>
            <p className="text-xs text-blue-900/75 leading-relaxed">
              Sign in with an authorized account or submit an access request for approval by Super
              Administrator <strong>{SUPER_ADMIN_NAME}</strong>.
            </p>
          </div>
        </div>

        {/* Google Sign-In */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={authBusy}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 via-purple-700 to-blue-800 hover:from-blue-800 hover:to-purple-800 rounded-xl shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            {authBusy && googleAttempted ? 'Signing in...' : 'Continue with Google Sign-In'}
          </button>

          {googleAttempted && authError && (
            <p role="alert" className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {authError}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-blue-900/60">
          <div className="h-px flex-1 bg-blue-200" />
          <span>or use Email &amp; Password</span>
          <div className="h-px flex-1 bg-blue-200" />
        </div>

        {/* Tabs for Email+Password Sign-In vs Registration Request */}
        <div className="flex items-center gap-1 p-1 bg-blue-50 border border-blue-100 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setCredErr(null);
              setGoogleAttempted(false);
              clearAuthError();
            }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
              tab === 'signin'
                ? 'bg-gradient-to-r from-blue-700 to-purple-700 text-white shadow-xs'
                : 'text-blue-900/75 hover:text-blue-950'
            }`}
          >
            User Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setCredErr(null);
              setGoogleAttempted(false);
              clearAuthError();
            }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
              tab === 'register'
                ? 'bg-gradient-to-r from-blue-700 to-purple-700 text-white shadow-xs'
                : 'text-blue-900/75 hover:text-blue-950'
            }`}
          >
            Request New Account
          </button>
        </div>

        {tab === 'signin' ? (
          <form onSubmit={handlePasswordSignIn} className="space-y-3" noValidate>
            <input
              type="email"
              required
              autoComplete="email"
              value={credEmail}
              onChange={(e) => setCredEmail(e.target.value)}
              placeholder="Email address"
              className="w-full px-3.5 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
            />
            <div className="relative">
              <input
                type={showCredPw ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={credPassword}
                onChange={(e) => setCredPassword(e.target.value)}
                placeholder="Password"
                className="w-full pl-3.5 pr-9 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
              />
              <button
                type="button"
                onClick={() => setShowCredPw((p) => !p)}
                aria-label={showCredPw ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-700 hover:text-purple-800 cursor-pointer"
              >
                {showCredPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>

            {(credErr || (!googleAttempted && authError)) && (
              <p role="alert" className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {credErr || authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl cursor-pointer disabled:opacity-60"
            >
              <KeyRound className="w-3.5 h-3.5 text-purple-700" />
              {authBusy ? 'Signing in...' : 'Sign in with Email & Password'}
            </button>
          </form>
        ) : (
          <form onSubmit={handlePasswordRegister} className="space-y-3" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Full Name *"
                className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
              />
              <input
                type="email"
                required
                maxLength={200}
                value={credEmail}
                onChange={(e) => setCredEmail(e.target.value)}
                placeholder="Email Address *"
                className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
              />
              <input
                type="text"
                maxLength={120}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Designation"
                className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
              />
              <input
                type="text"
                maxLength={120}
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Branch / Division"
                className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="relative">
              <input
                type={showCredPw ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={credPassword}
                onChange={(e) => setCredPassword(e.target.value)}
                placeholder="Create Password (min 8 characters) *"
                className="w-full pl-3 pr-9 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
              />
              <button
                type="button"
                onClick={() => setShowCredPw((p) => !p)}
                aria-label={showCredPw ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-700 hover:text-purple-800 cursor-pointer"
              >
                {showCredPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>

            <input
              type="text"
              maxLength={400}
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value)}
              placeholder="Purpose / note for Super Administrator"
              className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
            />

            {(credErr || (!googleAttempted && authError)) && (
              <p role="alert" className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {credErr || authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-purple-700 to-blue-800 hover:from-purple-800 hover:to-blue-900 rounded-xl cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {authBusy ? 'Submitting...' : 'Submit Access Request'}
            </button>
          </form>
        )}
      </div>
    );
  }

  const activeEmail = profile?.email || firebaseUser?.email || '';

  if (profile?.status === 'declined' || profile?.status === 'removed') {
    const isRemoved = profile.status === 'removed';
    return (
      <div
        className={`glass-panel-strong border border-red-300 rounded-2xl shadow-sm ${
          compact ? 'p-6' : 'p-8 max-w-xl mx-auto'
        } space-y-4`}
      >
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-red-600 text-white shrink-0">
            {isRemoved ? <Ban className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-red-950">
              {isRemoved ? 'Application Access Revoked' : 'Access Request Declined'}
            </h3>
            <p className="text-xs text-red-900/85 leading-relaxed">
              Account <span className="font-mono">{activeEmail}</span> is currently marked as{' '}
              <strong className="uppercase">{profile.status}</strong> by the Super Administrator.
              Document upload, financial calculation, and report generation are locked.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={signOutUser}
          disabled={authBusy}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    );
  }

  const isPending = profile?.status === 'pending';

  // Password-registered user waiting for approval (no Google form edits needed, just status + sign out)
  if (isPending && !firebaseUser) {
    return (
      <div
        className={`glass-panel-strong border border-purple-200 rounded-2xl shadow-sm ${
          compact ? 'p-6' : 'p-8 max-w-xl mx-auto'
        } space-y-4`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-purple-700 to-blue-700 text-white shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-blue-950">
                Access Request Pending Super Admin Approval
              </h3>
              <p className="text-xs text-blue-900/75 leading-relaxed">
                Signed in as <span className="font-mono text-blue-950">{activeEmail}</span>. Your
                account is awaiting explicit approval from {SUPER_ADMIN_NAME}. Workspace features
                unlock automatically once approved.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`glass-panel-strong border border-purple-200 rounded-2xl shadow-sm ${
        compact ? 'p-6' : 'p-8 max-w-xl mx-auto'
      } space-y-4`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-purple-700 to-blue-700 text-white shrink-0">
            {isPending ? <Clock className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-blue-950">
              {isPending
                ? 'Access Request Pending Super Admin Approval'
                : 'Request Access to Cost of Fund by Tuhin'}
            </h3>
            <p className="text-xs text-blue-900/75 leading-relaxed">
              Signed in as <span className="font-mono text-blue-950">{activeEmail}</span>.{' '}
              {isPending
                ? `Your request is awaiting explicit approval from ${SUPER_ADMIN_NAME}. Features unlock automatically once approved.`
                : `Submit your banking details below to request access from ${SUPER_ADMIN_NAME}.`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={signOutUser}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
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
              className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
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
              className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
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
            className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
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
            className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
          />
        </div>

        {submitMsg && (
          <p className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
            {submitMsg}
          </p>
        )}
        {submitErr && (
          <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {submitErr}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
        >
          <Send className="w-3.5 h-3.5" />
          {submitting
            ? 'Saving request...'
            : isPending
              ? 'Update Pending Request'
              : 'Submit Access Request'}
        </button>
      </form>
    </div>
  );
}
