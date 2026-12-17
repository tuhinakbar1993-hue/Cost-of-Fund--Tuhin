import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from './client';

export const SUPER_ADMIN_NAME = 'Mohammad Towhidul Akbar Tuhin';

export type UserAccessStatus = 'pending' | 'approved' | 'declined' | 'removed';
export type UserRole = 'super_admin' | 'user';
export type AuthProviderKind = 'google' | 'password' | 'admin_provisioned';

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  designation: string;
  branchName: string;
  requestNote: string;
  role: UserRole;
  status: UserAccessStatus;
  authProvider: AuthProviderKind;
  hasPassword: boolean;
  reviewedBy: string;
  reviewedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  targetUid: string;
  targetEmail: string;
  targetName: string;
  previousStatus: UserAccessStatus;
  newStatus: UserAccessStatus;
  actionByEmail: string;
  note: string;
  createdAt: string;
}

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  isSignedIn: boolean;
  profile: UserProfileRecord | null;
  profileLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  isSuperAdmin: boolean;
  isApproved: boolean;
  canAccessWorkspace: boolean;
  allUsers: UserProfileRecord[];
  auditLogs: AuditLogRecord[];
  adminLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  loginWithPassword: (email: string, password: string) => Promise<UserProfileRecord>;
  registerWithPassword: (input: {
    email: string;
    password: string;
    displayName: string;
    designation: string;
    branchName: string;
    requestNote: string;
  }) => Promise<UserProfileRecord>;
  loginAsAdmin: (email: string, password: string) => Promise<UserProfileRecord>;
  claimAdminCredentials: (email: string, password: string) => Promise<UserProfileRecord>;
  signOutUser: () => Promise<void>;
  submitAccessRequest: (input: {
    displayName: string;
    designation: string;
    branchName: string;
    requestNote: string;
  }) => Promise<void>;
  updateUserStatus: (
    target: UserProfileRecord,
    newStatus: UserAccessStatus,
    note?: string
  ) => Promise<void>;
  addManagedUser: (input: {
    email: string;
    displayName: string;
    designation: string;
    branchName: string;
    password?: string;
    requestNote?: string;
  }) => Promise<void>;
  refreshAdminData: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let inMemoryServerToken: string | null = null;

export async function getActiveAuthToken(): Promise<string | null> {
  if (inMemoryServerToken) return inMemoryServerToken;
  if (auth.currentUser) {
    return await auth.currentUser.getIdToken();
  }
  return null;
}

function formatGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In pop-up was closed before sign-in finished. Please try again or use Email & Password.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in pop-up is already open. Please complete or close it and try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google Sign-In pop-up. Please allow pop-ups for this site or sign in with Email & Password.';
    case 'auth/unauthorized-domain':
      return 'Google Sign-In is not enabled for this host domain. Please sign in with Email & Password.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Google Sign-In. Please check your connection and retry.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled for this project. Please use Email & Password sign-in.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email under another sign-in method.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'Google Sign-In failed. Please try again or use Email & Password.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  // Server-issued HMAC session token kept strictly in JS memory (never localStorage/sessionStorage)
  const [serverToken, setServerTokenState] = useState<string | null>(null);
  const serverTokenRef = useRef<string | null>(null);

  const setServerToken = useCallback((next: string | null) => {
    inMemoryServerToken = next;
    serverTokenRef.current = next;
    setServerTokenState(next);
  }, []);

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const profileRef = useRef<UserProfileRecord | null>(null);
  const updateProfile = useCallback((next: UserProfileRecord | null) => {
    profileRef.current = next;
    setProfile(next);
  }, []);

  const [profileLoading, setProfileLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [allUsers, setAllUsers] = useState<UserProfileRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const isSignedIn = Boolean(serverToken || firebaseUser);
  const isSuperAdmin = Boolean(profile?.role === 'super_admin' && profile?.status === 'approved');
  const isApproved = Boolean(isSuperAdmin || profile?.status === 'approved');
  const canAccessWorkspace = Boolean(authReady && isSignedIn && isApproved);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (serverTokenRef.current) return serverTokenRef.current;
    if (auth.currentUser) {
      return await auth.currentUser.getIdToken();
    }
    return null;
  }, []);

  // Listen to Firebase Auth state once on mount (Google Sign-In)
  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        setFirebaseUser(user);
        setAuthReady(true);
        if (!user && !serverTokenRef.current) {
          updateProfile(null);
          setAllUsers([]);
          setAuditLogs([]);
        }
      },
      () => {
        setAuthReady(true);
      }
    );
    return unsub;
  }, [updateProfile]);

  const syncSession = useCallback(
    async (silent = false) => {
      const token = await getIdToken();
      if (!token) {
        updateProfile(null);
        setProfileLoading(false);
        return;
      }

      if (!silent && !profileRef.current) setProfileLoading(true);
      try {
        const res = await fetch('/api/auth/session', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          if (serverTokenRef.current) {
            setServerToken(null);
            updateProfile(null);
          }
          return;
        }
        const data = (await res.json()) as {
          authenticated: boolean;
          registered?: boolean;
          user: UserProfileRecord | null;
        };
        if (!data.authenticated) {
          if (serverTokenRef.current) setServerToken(null);
          updateProfile(null);
        } else {
          updateProfile(data.user);
        }
      } catch {
        // Keep existing state on transient network glitch
      } finally {
        setProfileLoading(false);
      }
    },
    [getIdToken, setServerToken, updateProfile]
  );

  // Sync profile immediately on auth state changes and periodically to enforce Decline/Remove
  useEffect(() => {
    if (!authReady) return;
    if (!isSignedIn) {
      updateProfile(null);
      setProfileLoading(false);
      return;
    }

    void syncSession(Boolean(profileRef.current));

    const onFocus = () => void syncSession(true);
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => void syncSession(true), 15000);

    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [authReady, isSignedIn, serverToken, firebaseUser, syncSession, updateProfile]);

  const refreshAdminData = useCallback(async () => {
    if (!isSuperAdmin) {
      setAllUsers([]);
      setAuditLogs([]);
      setAdminLoading(false);
      return;
    }

    const token = await getIdToken();
    if (!token) return;

    setAdminLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Failed to load user directory.');
      }
      const data = (await res.json()) as {
        users: UserProfileRecord[];
        auditLogs: AuditLogRecord[];
      };
      setAllUsers(data.users || []);
      setAuditLogs(data.auditLogs || []);
    } finally {
      setAdminLoading(false);
    }
  }, [isSuperAdmin, getIdToken]);

  useEffect(() => {
    if (isSuperAdmin) {
      void refreshAdminData().catch(() => {
        setAdminLoading(false);
      });
    } else {
      setAllUsers([]);
      setAuditLogs([]);
    }
  }, [isSuperAdmin, refreshAdminData]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      setServerToken(null);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatGoogleAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }, [setServerToken]);

  const loginWithPassword = useCallback(
    async (email: string, password: string): Promise<UserProfileRecord> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        if (auth.currentUser) {
          await signOut(auth).catch(() => {});
        }
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          token?: string;
          user?: UserProfileRecord;
          error?: string;
        };
        if (!res.ok || !body.token || !body.user) {
          throw new Error(body.error || 'Sign-in failed.');
        }
        setServerToken(body.token);
        updateProfile(body.user);
        return body.user;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed.';
        setAuthError(msg);
        throw err;
      } finally {
        setAuthBusy(false);
      }
    },
    [setServerToken, updateProfile]
  );

  const registerWithPassword = useCallback(
    async (input: {
      email: string;
      password: string;
      displayName: string;
      designation: string;
      branchName: string;
      requestNote: string;
    }): Promise<UserProfileRecord> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        if (auth.currentUser) {
          await signOut(auth).catch(() => {});
        }
        const res = await fetch('/api/auth/register-credentials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...input,
            email: input.email.trim(),
            displayName: input.displayName.trim(),
            designation: input.designation.trim(),
            branchName: input.branchName.trim(),
            requestNote: input.requestNote.trim(),
          }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          token?: string;
          user?: UserProfileRecord;
          error?: string;
        };
        if (!res.ok || !body.token || !body.user) {
          throw new Error(body.error || 'Registration failed.');
        }
        setServerToken(body.token);
        updateProfile(body.user);
        return body.user;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Registration failed.';
        setAuthError(msg);
        throw err;
      } finally {
        setAuthBusy(false);
      }
    },
    [setServerToken, updateProfile]
  );

  const loginAsAdmin = useCallback(
    async (email: string, password: string): Promise<UserProfileRecord> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        if (auth.currentUser) {
          await signOut(auth).catch(() => {});
        }
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          token?: string;
          user?: UserProfileRecord;
          error?: string;
        };
        if (!res.ok || !body.token || !body.user) {
          throw new Error(body.error || 'Administrator login failed.');
        }
        setServerToken(body.token);
        updateProfile(body.user);
        return body.user;
      } finally {
        setAuthBusy(false);
      }
    },
    [setServerToken, updateProfile]
  );

  const claimAdminCredentials = useCallback(
    async (email: string, password: string): Promise<UserProfileRecord> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        if (auth.currentUser) {
          await signOut(auth).catch(() => {});
        }
        const res = await fetch('/api/admin/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          token?: string;
          user?: UserProfileRecord;
          error?: string;
        };
        if (!res.ok || !body.token || !body.user) {
          throw new Error(body.error || 'Administrator setup failed.');
        }
        setServerToken(body.token);
        updateProfile(body.user);
        return body.user;
      } finally {
        setAuthBusy(false);
      }
    },
    [setServerToken, updateProfile]
  );

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      setServerToken(null);
      updateProfile(null);
      setAllUsers([]);
      setAuditLogs([]);
      if (auth.currentUser) {
        await signOut(auth);
      }
    } finally {
      setAuthBusy(false);
    }
  }, [setServerToken, updateProfile]);

  const submitAccessRequest = useCallback(
    async (input: {
      displayName: string;
      designation: string;
      branchName: string;
      requestNote: string;
    }) => {
      if (!firebaseUser) {
        throw new Error('Please sign in with Google first.');
      }
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(input),
      });
      const body = (await res.json().catch(() => ({}))) as {
        user?: UserProfileRecord;
        error?: string;
      };
      if (!res.ok || !body.user) {
        throw new Error(body.error || 'Failed to submit access request.');
      }
      updateProfile(body.user);
    },
    [firebaseUser, updateProfile]
  );

  const updateUserStatus = useCallback(
    async (target: UserProfileRecord, newStatus: UserAccessStatus, note = '') => {
      const token = await getIdToken();
      if (!token) throw new Error('Administrator session expired.');

      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.uid)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus, note }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Failed to update user status.');
      }
      await refreshAdminData();
    },
    [getIdToken, refreshAdminData]
  );

  const addManagedUser = useCallback(
    async (input: {
      email: string;
      displayName: string;
      designation: string;
      branchName: string;
      password?: string;
      requestNote?: string;
    }) => {
      const token = await getIdToken();
      if (!token) throw new Error('Administrator session expired.');

      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(input),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Failed to add user.');
      }
      await refreshAdminData();
    },
    [getIdToken, refreshAdminData]
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        isSignedIn,
        profile,
        profileLoading,
        authBusy,
        authError,
        clearAuthError,
        isSuperAdmin,
        isApproved,
        canAccessWorkspace,
        allUsers,
        auditLogs,
        adminLoading,
        signInWithGoogle,
        loginWithPassword,
        registerWithPassword,
        loginAsAdmin,
        claimAdminCredentials,
        signOutUser,
        submitAccessRequest,
        updateUserStatus,
        addManagedUser,
        refreshAdminData,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
