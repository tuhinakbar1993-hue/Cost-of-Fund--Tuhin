import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { NextFunction, Request, Response } from 'express';
import type { Auth, DecodedIdToken } from 'firebase-admin/auth';

export const SUPER_ADMIN_EMAIL = 'tuhinakbar1993@gmail.com';
export const SUPER_ADMIN_NAME = 'Mohammad Towhidul Akbar Tuhin';

export type UserAccessStatus = 'pending' | 'approved' | 'declined' | 'removed';
export type UserRole = 'super_admin' | 'user';
export type AuthProviderKind = 'google' | 'password' | 'admin_provisioned';

export interface StoredUserRecord {
  uid: string;
  email: string;
  displayName: string;
  designation: string;
  branchName: string;
  requestNote: string;
  role: 'user';
  status: UserAccessStatus;
  authProvider: AuthProviderKind;
  passwordHash: string | null;
  reviewedBy: string;
  reviewedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUserProfile {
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

interface AuthStoreData {
  adminPasswordHash: string | null;
  users: Record<string, StoredUserRecord>;
  auditLogs: AuditLogRecord[];
}

interface SessionTokenPayload {
  uid: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

export interface AuthenticatedCaller {
  uid: string;
  email: string;
  role: UserRole;
  status: UserAccessStatus;
  isSuperAdmin: boolean;
  profile: PublicUserProfile;
  decodedFirebase?: DecodedIdToken;
}

export interface AuthedRequest extends Request {
  caller?: AuthenticatedCaller;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'auth-store.json');

// Session signing key from environment or cryptographically random fallback per server process
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Simple sliding-window brute-force limiter for auth routes
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 12;
const authAttempts = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (authAttempts.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  authAttempts.set(ip, recent);
  return recent.length >= RATE_MAX_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const recent = (authAttempts.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  recent.push(now);
  authAttempts.set(ip, recent);
}

function clearAttempts(ip: string): void {
  authAttempts.delete(ip);
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string | null): boolean {
  if (!storedHash || !password) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, saltHex, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyEnvSecret(candidate: string, configuredSecret: string): boolean {
  if (!candidate || !configuredSecret) return false;
  const d1 = crypto.createHmac('sha256', SESSION_SECRET).update(candidate).digest();
  const d2 = crypto.createHmac('sha256', SESSION_SECRET).update(configuredSecret).digest();
  return crypto.timingSafeEqual(d1, d2);
}

function issueSessionToken(payload: Omit<SessionTokenPayload, 'iat' | 'exp'>): string {
  const now = Date.now();
  const fullPayload: SessionTokenPayload = {
    ...payload,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
    const b1 = Buffer.from(sig, 'utf-8');
    const b2 = Buffer.from(expectedSig, 'utf-8');
    if (b1.length !== b2.length || !crypto.timingSafeEqual(b1, b2)) return null;
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as SessionTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    if (!parsed.uid || !parsed.email || (parsed.role !== 'super_admin' && parsed.role !== 'user')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function loadStore(): AuthStoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { adminPasswordHash: null, users: {}, auditLogs: [] };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
    return {
      adminPasswordHash: typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : null,
      users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return { adminPasswordHash: null, users: {}, auditLogs: [] };
  }
}

function saveStore(data: AuthStoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  const tmpPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o600, encoding: 'utf-8' });
  fs.renameSync(tmpPath, STORE_PATH);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function buildSuperAdminProfile(): PublicUserProfile {
  const now = new Date().toISOString();
  return {
    uid: 'super-admin-tuhin',
    email: SUPER_ADMIN_EMAIL,
    displayName: SUPER_ADMIN_NAME,
    designation: 'Officer (Super Administrator)',
    branchName: 'Sammilito Islami Bank PLC',
    requestNote: 'Exclusive Super Administrator account',
    role: 'super_admin',
    status: 'approved',
    authProvider: 'password',
    hasPassword: true,
    reviewedBy: SUPER_ADMIN_EMAIL,
    reviewedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function toPublicProfile(record: StoredUserRecord): PublicUserProfile {
  return {
    uid: record.uid,
    email: record.email,
    displayName: record.displayName,
    designation: record.designation,
    branchName: record.branchName,
    requestNote: record.requestNote,
    role: 'user',
    status: record.status,
    authProvider: record.authProvider,
    hasPassword: Boolean(record.passwordHash),
    reviewedBy: record.reviewedBy,
    reviewedAt: record.reviewedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function findUserByEmail(store: AuthStoreData, email: string): StoredUserRecord | null {
  const target = normalizeEmail(email);
  for (const record of Object.values(store.users)) {
    if (record.email.toLowerCase() === target) {
      return record;
    }
  }
  return null;
}

function appendAuditLog(
  store: AuthStoreData,
  entry: Omit<AuditLogRecord, 'id' | 'createdAt'>
): void {
  const log: AuditLogRecord = {
    ...entry,
    id: `log_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
  store.auditLogs.unshift(log);
  if (store.auditLogs.length > 500) {
    store.auditLogs.length = 500;
  }
}

export async function resolveCallerFromRequest(
  req: Request,
  adminAuth: Auth | null
): Promise<AuthenticatedCaller | null> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const token = match[1].trim();
  if (!token) return null;

  // 1. Check server-signed HMAC session token (Email/Password Admin & Users)
  const serverSession = verifySessionToken(token);
  if (serverSession) {
    if (
      serverSession.role === 'super_admin' &&
      serverSession.email.toLowerCase() === SUPER_ADMIN_EMAIL
    ) {
      const profile = buildSuperAdminProfile();
      return {
        uid: profile.uid,
        email: profile.email,
        role: 'super_admin',
        status: 'approved',
        isSuperAdmin: true,
        profile,
      };
    }

    const store = loadStore();
    const record =
      store.users[serverSession.uid] || findUserByEmail(store, serverSession.email);
    if (!record) return null;
    return {
      uid: record.uid,
      email: record.email,
      role: 'user',
      status: record.status,
      isSuperAdmin: false,
      profile: toPublicProfile(record),
    };
  }

  // 2. Otherwise verify Firebase ID Token (Google Sign-In)
  if (!adminAuth) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified || !decoded.email) return null;

    const email = normalizeEmail(decoded.email);
    if (email === SUPER_ADMIN_EMAIL) {
      const profile = buildSuperAdminProfile();
      return {
        uid: decoded.uid,
        email: SUPER_ADMIN_EMAIL,
        role: 'super_admin',
        status: 'approved',
        isSuperAdmin: true,
        profile: { ...profile, uid: decoded.uid, authProvider: 'google' },
        decodedFirebase: decoded,
      };
    }

    const store = loadStore();
    const record = store.users[decoded.uid] || findUserByEmail(store, email);
    if (!record) {
      return {
        uid: decoded.uid,
        email,
        role: 'user',
        status: 'pending',
        isSuperAdmin: false,
        profile: {
          uid: decoded.uid,
          email,
          displayName: decoded.name || email.split('@')[0] || 'User',
          designation: '',
          branchName: '',
          requestNote: '',
          role: 'user',
          status: 'pending',
          authProvider: 'google',
          hasPassword: false,
          reviewedBy: '',
          reviewedAt: '',
          createdAt: '',
          updatedAt: '',
        },
        decodedFirebase: decoded,
      };
    }

    return {
      uid: record.uid,
      email: record.email,
      role: 'user',
      status: record.status,
      isSuperAdmin: false,
      profile: toPublicProfile(record),
      decodedFirebase: decoded,
    };
  } catch {
    return null;
  }
}

export function createAuthMiddlewares(adminAuth: Auth | null) {
  const requireApprovedUser = async (
    req: AuthedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const caller = await resolveCallerFromRequest(req, adminAuth);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required. Please sign in first.' });
      return;
    }

    if (caller.isSuperAdmin) {
      req.caller = caller;
      next();
      return;
    }

    // Check that a Google-signed-in user actually has a persisted approved record
    const store = loadStore();
    const persisted = store.users[caller.uid] || findUserByEmail(store, caller.email);
    if (!persisted || persisted.status !== 'approved') {
      const currentStatus = persisted?.status || 'unregistered';
      res.status(403).json({
        error: `Access denied. Your account status is "${currentStatus}". Super Administrator approval is required.`,
      });
      return;
    }

    req.caller = caller;
    next();
  };

  const requireSuperAdmin = async (
    req: AuthedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const caller = await resolveCallerFromRequest(req, adminAuth);
    if (!caller) {
      res.status(401).json({ error: 'Administrator authentication required.' });
      return;
    }
    if (!caller.isSuperAdmin || caller.email.toLowerCase() !== SUPER_ADMIN_EMAIL) {
      res.status(403).json({
        error: 'Forbidden. Exclusive Super Administrator privileges are required.',
      });
      return;
    }
    req.caller = caller;
    next();
  };

  return { requireApprovedUser, requireSuperAdmin };
}

export function registerAuthAndAdminRoutes(
  app: import('express').Express,
  adminAuth: Auth | null
): void {
  const { requireApprovedUser, requireSuperAdmin } = createAuthMiddlewares(adminAuth);

  // Public bootstrap check — reveals ONLY whether env secret or initial claim is set (never emails/secrets)
  app.get('/api/admin/bootstrap-status', (_req, res) => {
    const envConfigured = Boolean(process.env.SUPER_ADMIN_PASSWORD?.trim());
    const store = loadStore();
    res.json({
      envConfigured,
      claimed: Boolean(store.adminPasswordHash),
      ready: envConfigured || Boolean(store.adminPasswordHash),
    });
  });

  // One-time first-run claim when SUPER_ADMIN_PASSWORD env var is not configured
  app.post('/api/admin/claim', (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Too many attempts. Please try again later.' });
      return;
    }

    const envPassword = process.env.SUPER_ADMIN_PASSWORD?.trim();
    const store = loadStore();
    if (envPassword || store.adminPasswordHash) {
      res.status(409).json({ error: 'Administrator credentials are already configured.' });
      return;
    }

    const email = normalizeEmail(String(req.body?.email ?? ''));
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (email !== SUPER_ADMIN_EMAIL) {
      recordFailedAttempt(ip);
      res.status(403).json({ error: 'Designated Super Administrator email does not match.' });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    store.adminPasswordHash = hashPassword(password);
    saveStore(store);
    clearAttempts(ip);

    const profile = buildSuperAdminProfile();
    const token = issueSessionToken({
      uid: profile.uid,
      email: profile.email,
      role: 'super_admin',
    });

    res.json({ token, user: profile });
  });

  // Private Super Administrator email + password login
  app.post('/api/admin/login', (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
      return;
    }

    const email = normalizeEmail(String(req.body?.email ?? ''));
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const envPassword = process.env.SUPER_ADMIN_PASSWORD?.trim();
    const store = loadStore();

    if (!envPassword && !store.adminPasswordHash) {
      res.status(412).json({
        error: 'Administrator password has not been configured yet. Complete initial setup first.',
      });
      return;
    }

    const emailMatches = email === SUPER_ADMIN_EMAIL;
    const passwordMatches = envPassword
      ? verifyEnvSecret(password, envPassword)
      : verifyPasswordHash(password, store.adminPasswordHash);

    if (!emailMatches || !passwordMatches) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    clearAttempts(ip);
    const profile = buildSuperAdminProfile();
    const token = issueSessionToken({
      uid: profile.uid,
      email: profile.email,
      role: 'super_admin',
    });

    res.json({ token, user: profile });
  });

  // Ordinary / Admin-Added User (and configured Super Admin) Email + Password Login
  app.post('/api/auth/login', (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
      return;
    }

    const email = normalizeEmail(String(req.body?.email ?? ''));
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    if (!isValidEmailFormat(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const store = loadStore();

    // Super Administrator authentication check
    if (email === SUPER_ADMIN_EMAIL) {
      const envPassword = process.env.SUPER_ADMIN_PASSWORD?.trim();
      if (!envPassword && !store.adminPasswordHash) {
        res.status(412).json({
          error:
            'Administrator password has not been configured yet. Switch to the Administrator tab to complete initial setup.',
          code: 'ADMIN_SETUP_REQUIRED',
        });
        return;
      }

      const passwordMatches = envPassword
        ? verifyEnvSecret(password, envPassword)
        : verifyPasswordHash(password, store.adminPasswordHash);

      if (!passwordMatches) {
        recordFailedAttempt(ip);
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      clearAttempts(ip);
      const profile = buildSuperAdminProfile();
      const token = issueSessionToken({
        uid: profile.uid,
        email: profile.email,
        role: 'super_admin',
      });
      res.json({ token, user: profile });
      return;
    }

    const record = findUserByEmail(store, email);
    if (!record) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!record.passwordHash) {
      recordFailedAttempt(ip);
      res.status(401).json({
        error:
          'This account uses Google Sign-In. Please click "Continue with Google Sign-In" instead.',
      });
      return;
    }

    if (!verifyPasswordHash(password, record.passwordHash)) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    clearAttempts(ip);

    if (record.status === 'declined') {
      res.status(403).json({
        error:
          'Your access request was declined by the Super Administrator. Application access is restricted.',
        code: 'ACCOUNT_DECLINED',
      });
      return;
    }

    if (record.status === 'removed') {
      res.status(403).json({
        error:
          'Your application access has been revoked by the Super Administrator. Please contact the administrator.',
        code: 'ACCOUNT_REMOVED',
      });
      return;
    }

    const token = issueSessionToken({
      uid: record.uid,
      email: record.email,
      role: 'user',
    });

    res.json({ token, user: toPublicProfile(record) });
  });

  // Ordinary User Self-Registration with Email + Password (always enters 'pending')
  app.post('/api/auth/register-credentials', (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Too many requests. Please try again later.' });
      return;
    }

    const email = normalizeEmail(String(req.body?.email ?? ''));
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayName = sanitizeText(req.body?.displayName, 120);
    const designation = sanitizeText(req.body?.designation, 120);
    const branchName = sanitizeText(req.body?.branchName, 120);
    const requestNote = sanitizeText(req.body?.requestNote, 400);

    if (!isValidEmailFormat(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (email === SUPER_ADMIN_EMAIL) {
      recordFailedAttempt(ip);
      res.status(403).json({ error: 'This email address cannot be registered publicly.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    if (!displayName) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }

    const store = loadStore();
    if (findUserByEmail(store, email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const now = new Date().toISOString();
    const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const record: StoredUserRecord = {
      uid,
      email,
      displayName,
      designation,
      branchName,
      requestNote,
      role: 'user',
      status: 'pending',
      authProvider: 'password',
      passwordHash: hashPassword(password),
      reviewedBy: '',
      reviewedAt: '',
      createdAt: now,
      updatedAt: now,
    };

    store.users[uid] = record;
    saveStore(store);

    const token = issueSessionToken({
      uid: record.uid,
      email: record.email,
      role: 'user',
    });

    res.status(201).json({ token, user: toPublicProfile(record) });
  });

  // Google Sign-In User Access Request Submission / Profile Update
  app.post('/api/auth/register', async (req, res) => {
    const caller = await resolveCallerFromRequest(req, adminAuth);
    if (!caller || !caller.decodedFirebase) {
      res.status(401).json({ error: 'Verified Google Sign-In is required.' });
      return;
    }

    if (caller.isSuperAdmin || caller.email === SUPER_ADMIN_EMAIL) {
      res.json({ user: buildSuperAdminProfile() });
      return;
    }

    const displayName =
      sanitizeText(req.body?.displayName, 120) ||
      caller.decodedFirebase.name ||
      caller.email.split('@')[0] ||
      'User';
    const designation = sanitizeText(req.body?.designation, 120);
    const branchName = sanitizeText(req.body?.branchName, 120);
    const requestNote = sanitizeText(req.body?.requestNote, 400);

    const store = loadStore();
    const existing = store.users[caller.uid] || findUserByEmail(store, caller.email);
    const now = new Date().toISOString();

    if (existing) {
      // Never permit self-promotion or resetting declined/removed status back to pending
      existing.displayName = displayName;
      existing.designation = designation;
      existing.branchName = branchName;
      existing.requestNote = requestNote;
      existing.updatedAt = now;
      store.users[existing.uid] = existing;
      saveStore(store);
      res.json({ user: toPublicProfile(existing) });
      return;
    }

    const record: StoredUserRecord = {
      uid: caller.uid,
      email: caller.email,
      displayName,
      designation,
      branchName,
      requestNote,
      role: 'user',
      status: 'pending',
      authProvider: 'google',
      passwordHash: null,
      reviewedBy: '',
      reviewedAt: '',
      createdAt: now,
      updatedAt: now,
    };

    store.users[caller.uid] = record;
    saveStore(store);
    res.status(201).json({ user: toPublicProfile(record) });
  });

  // Live session check (used by frontend to synchronize approvals & revocations immediately)
  app.get('/api/auth/session', async (req, res) => {
    const caller = await resolveCallerFromRequest(req, adminAuth);
    if (!caller) {
      res.json({ authenticated: false, user: null, registered: false });
      return;
    }

    if (caller.isSuperAdmin) {
      res.json({ authenticated: true, user: caller.profile, registered: true });
      return;
    }

    const store = loadStore();
    const existing = store.users[caller.uid] || findUserByEmail(store, caller.email);
    res.json({
      authenticated: true,
      registered: Boolean(existing),
      user: existing ? toPublicProfile(existing) : null,
    });
  });

  // Verification endpoint for approved workspace users
  app.get('/api/auth/verify', requireApprovedUser, (req: AuthedRequest, res) => {
    res.json({
      authorized: true,
      email: req.caller?.email ?? null,
      isSuperAdmin: Boolean(req.caller?.isSuperAdmin),
      status: req.caller?.status ?? 'approved',
    });
  });

  // Super Admin: List all ordinary users + audit trail
  app.get('/api/admin/users', requireSuperAdmin, (_req, res) => {
    const store = loadStore();
    const users = Object.values(store.users)
      .filter((u) => u.email.toLowerCase() !== SUPER_ADMIN_EMAIL)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map(toPublicProfile);

    res.json({
      users,
      auditLogs: store.auditLogs.slice(0, 100),
    });
  });

  // Super Admin: Manually Add & Authorize a new user without requiring a registration request
  app.post('/api/admin/users', requireSuperAdmin, (req, res) => {
    const email = normalizeEmail(String(req.body?.email ?? ''));
    const displayName = sanitizeText(req.body?.displayName, 120);
    const designation = sanitizeText(req.body?.designation, 120);
    const branchName = sanitizeText(req.body?.branchName, 120);
    const requestNote =
      sanitizeText(req.body?.requestNote, 400) || 'Created and authorized by Super Administrator';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmailFormat(email)) {
      res.status(400).json({ error: 'Please enter a valid user email address.' });
      return;
    }
    if (email === SUPER_ADMIN_EMAIL) {
      res.status(400).json({ error: 'Cannot create an ordinary user with the administrator email.' });
      return;
    }
    if (!displayName) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (password && (password.length < 8 || password.length > 128)) {
      res.status(400).json({ error: 'Initial password must be between 8 and 128 characters.' });
      return;
    }

    const store = loadStore();
    if (findUserByEmail(store, email)) {
      res.status(409).json({
        error: 'A user with this email already exists. Use the controls below to manage their access.',
      });
      return;
    }

    const now = new Date().toISOString();
    const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const record: StoredUserRecord = {
      uid,
      email,
      displayName,
      designation,
      branchName,
      requestNote,
      role: 'user',
      status: 'approved',
      authProvider: 'admin_provisioned',
      passwordHash: password ? hashPassword(password) : null,
      reviewedBy: SUPER_ADMIN_EMAIL,
      reviewedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    store.users[uid] = record;
    appendAuditLog(store, {
      targetUid: record.uid,
      targetEmail: record.email,
      targetName: record.displayName,
      previousStatus: 'pending',
      newStatus: 'approved',
      actionByEmail: SUPER_ADMIN_EMAIL,
      note: password
        ? 'Manually created with password & immediately approved'
        : 'Manually created for Google Sign-In & immediately approved',
    });
    saveStore(store);

    res.status(201).json({ user: toPublicProfile(record) });
  });

  // Super Admin: Approve, Decline, or Remove a user immediately
  app.patch('/api/admin/users/:uid/status', requireSuperAdmin, (req, res) => {
    const uid = sanitizeText(req.params.uid, 128);
    const nextStatus = req.body?.status as UserAccessStatus | undefined;
    const note = sanitizeText(req.body?.note, 300);

    if (!uid || !['approved', 'declined', 'removed'].includes(String(nextStatus))) {
      res.status(400).json({ error: 'Valid user ID and status (approved, declined, removed) required.' });
      return;
    }

    const store = loadStore();
    const target = store.users[uid];
    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    if (target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Super Administrator privileges cannot be altered.' });
      return;
    }

    const prevStatus = target.status;
    const now = new Date().toISOString();
    target.status = nextStatus as UserAccessStatus;
    target.reviewedBy = SUPER_ADMIN_EMAIL;
    target.reviewedAt = now;
    target.updatedAt = now;

    store.users[uid] = target;
    appendAuditLog(store, {
      targetUid: target.uid,
      targetEmail: target.email,
      targetName: target.displayName || target.email,
      previousStatus: prevStatus,
      newStatus: target.status,
      actionByEmail: SUPER_ADMIN_EMAIL,
      note: note || `Status changed from ${prevStatus} to ${target.status}`,
    });
    saveStore(store);

    res.json({ user: toPublicProfile(target) });
  });
}
