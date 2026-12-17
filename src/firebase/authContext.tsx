import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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
  isSuperAdmin: boolean;
  isApproved: boolean;
  canAccessWorkspace: boolean;
  allUsers: UserProfileRecord[];
  auditLogs: AuditLogRecord[];
  adminLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  registerWithPassword: (input: {
    email: string;
    password: string;
    displayName: string;
    designation: string;
    branchName: string;
    requestNote: string;
  }) => Promise<void>;
  loginAsAdmin: (email: string, password: string) => Promise<void>;
  claimAdminCredentials: (email: string, password: string) => Promise<void>;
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  // Server-issued HMAC session token kept strictly in JS memory (never localStorage/sessionStorage)
  const [serverToken, setServerTokenState] = useState<string | null>(null);

  const setServerToken = useCallback((next: string | null) => {
    inMemoryServerToken = next;
    setServerTokenState(next);
  }, []);

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [allUsers, setAllUsers] = useState<UserProfileRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);

  const isSignedIn = Boolean(serverToken || firebaseUser);
  const isSuperAdmin = Boolean(profile?.role === 'super_admin' && profile?.status === 'approved');
  const isApproved = Boolean(isSuperAdmin || profile?.status === 'approved');
  const canAccessWorkspace = Boolean(authReady && isSignedIn && isApproved);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (serverToken) return serverToken;
    if (firebaseUser) {
      return await firebaseUser.getIdToken();
    }
    return null;
  }, [serverToken, firebaseUser]);

  // Listen to Firebase Auth state (Google Sign-In)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user && !serverToken) {
        setProfile(null);
        setAllUsers([]);
        setAuditLogs([]);
      }
    });
    return unsub;
  }, [serverToken]);

  const syncSession = useCallback(
    async (silent = false) => {
      const token = await getIdToken();
      if (!token) {
        setProfile(null);
        setProfileLoading(false);
        return;
      }

      if (!silent) setProfileLoading(true);
      try {
        const res = await fetch('/api/auth/session', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          if (serverToken) {
            setServerToken(null);
            setProfile(null);
          }
          return;
        }
        const data = (await res.json()) as {
          authenticated: boolean;
          registered?: boolean;
          user: UserProfileRecord | null;
        };
        if (!data.authenticated) {
          if (serverToken) setServerToken(null);
          setProfile(null);
        } else {
          setProfile(data.user);
        }
      } catch {
        // Keep existing state on transient network glitch
      } finally {
        if (!silent) setProfileLoading(false);
      }
    },
    [getIdToken, serverToken]
  );

  // Sync profile immediately on auth token changes and periodically to enforce Decline/Remove
  useEffect(() => {
    if (!authReady) return;
    if (!isSignedIn) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }

    void syncSession(false);

    const onFocus = () => void syncSession(true);
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => void syncSession(true), 15000);

    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [authReady, isSignedIn, syncSession]);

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
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const loginWithPassword = useCallback(async (email: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (auth.currentUser) {
        await signOut(auth).catch(() => {});
      }
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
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
      setProfile(body.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(msg);
      throw err;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const registerWithPassword = useCallback(
    async (input: {
      email: string;
      password: string;
      displayName: string;
      designation: string;
      branchName: string;
      requestNote: string;
    }) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        if (auth.currentUser) {
          await signOut(auth).catch(() => {});
        }
        const res = await fetch('/api/auth/register-credentials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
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
        setProfile(body.user);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Registration failed.';
        setAuthError(msg);
        throw err;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const loginAsAdmin = useCallback(async (email: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (auth.currentUser) {
        await signOut(auth).catch(() => {});
      }
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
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
      setProfile(body.user);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const claimAdminCredentials = useCallback(async (email: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (auth.currentUser) {
        await signOut(auth).catch(() => {});
      }
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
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
      setProfile(body.user);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      setServerToken(null);
      setProfile(null);
      setAllUsers([]);
      setAuditLogs([]);
      if (auth.currentUser) {
        await signOut(auth);
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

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
      setProfile(body.user);
    },
    [firebaseUser]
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
