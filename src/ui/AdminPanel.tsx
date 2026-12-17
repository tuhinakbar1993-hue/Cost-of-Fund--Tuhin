import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  History,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import {
  SUPER_ADMIN_NAME,
  useAuth,
  UserAccessStatus,
  UserProfileRecord,
} from '../firebase/authContext';

type FilterTab = 'all' | UserAccessStatus;

function formatTimestamp(ts: string | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? ts : d.toLocaleString();
}

export function AdminPanel() {
  const {
    isSuperAdmin,
    profile,
    allUsers,
    auditLogs,
    adminLoading,
    updateUserStatus,
    addManagedUser,
    refreshAdminData,
  } = useAuth();

  const [filter, setFilter] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [noteTarget, setNoteTarget] = useState<{
    user: UserProfileRecord;
    nextStatus: UserAccessStatus;
  } | null>(null);
  const [noteText, setNoteText] = useState('');

  // Add User modal state
  const [showAddUser, setShowAddUser] = useState(false);
  const [addDisplayName, setAddDisplayName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addDesignation, setAddDesignation] = useState('');
  const [addBranchName, setAddBranchName] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [addNote, setAddNote] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const summary = {
      total: 0,
      pending: 0,
      approved: 0,
      declined: 0,
      removed: 0,
    };
    for (const u of allUsers) {
      if (u.role === 'super_admin') continue;
      summary.total += 1;
      if (u.status === 'pending') summary.pending += 1;
      else if (u.status === 'approved') summary.approved += 1;
      else if (u.status === 'declined') summary.declined += 1;
      else if (u.status === 'removed') summary.removed += 1;
    }
    return summary;
  }, [allUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (filter !== 'all' && u.status !== filter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.designation.toLowerCase().includes(q) ||
        u.branchName.toLowerCase().includes(q)
      );
    });
  }, [allUsers, filter, searchQuery]);

  if (!isSuperAdmin) {
    return (
      <div className="glass-panel-strong border border-red-200 rounded-2xl p-8 text-center space-y-3">
        <Lock className="w-8 h-8 text-red-700 mx-auto" />
        <h2 className="text-lg font-bold text-blue-950">Restricted Super Administrator Area</h2>
        <p className="text-sm text-blue-900/75 max-w-md mx-auto">
          Only exclusive Super Administrator {SUPER_ADMIN_NAME} can access user management and
          approval controls.
        </p>
      </div>
    );
  }

  const handleConfirmAction = async (
    target: UserProfileRecord,
    nextStatus: UserAccessStatus,
    note: string
  ) => {
    setBusyUid(target.uid);
    setActionError(null);
    setActionFeedback(null);
    try {
      await updateUserStatus(target, nextStatus, note);
      const verb =
        nextStatus === 'approved'
          ? 'approved'
          : nextStatus === 'declined'
            ? 'declined'
            : nextStatus === 'removed'
              ? 'removed'
              : 'updated';
      setActionFeedback(`${target.displayName} (${target.email}) has been ${verb}.`);
      setNoteTarget(null);
      setNoteText('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update user access.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleAddUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setActionError(null);
    setActionFeedback(null);

    if (addPassword && addPassword.length < 8) {
      setAddError('Initial password must be at least 8 characters, or leave blank for Google Sign-In.');
      return;
    }

    setAddBusy(true);
    try {
      await addManagedUser({
        displayName: addDisplayName,
        email: addEmail,
        designation: addDesignation,
        branchName: addBranchName,
        password: addPassword || undefined,
        requestNote: addNote || undefined,
      });
      setActionFeedback(
        `User ${addDisplayName.trim()} (${addEmail.trim().toLowerCase()}) has been created and authorized.`
      );
      setShowAddUser(false);
      setAddDisplayName('');
      setAddEmail('');
      setAddDesignation('');
      setAddBranchName('');
      setAddPassword('');
      setAddNote('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add user.');
    } finally {
      setAddBusy(false);
    }
  };

  const statusPresentation = (status: UserAccessStatus, isSelfAdmin: boolean) => {
    if (isSelfAdmin) {
      return {
        label: 'Super Admin (Active)',
        classes: 'bg-purple-100 text-purple-900 border-purple-300',
      };
    }
    switch (status) {
      case 'approved':
        return {
          label: 'Approved',
          classes: 'bg-blue-100 text-blue-900 border-blue-300',
        };
      case 'pending':
        return {
          label: 'Pending',
          classes: 'bg-purple-50 text-purple-800 border-purple-200',
        };
      case 'declined':
        return {
          label: 'Declined',
          classes: 'bg-red-50 text-red-800 border-red-200',
        };
      case 'removed':
        return {
          label: 'Removed',
          classes: 'bg-red-100 text-red-900 border-red-300',
        };
    }
  };

  const providerLabel = (u: UserProfileRecord) => {
    if (u.authProvider === 'admin_provisioned') {
      return u.hasPassword ? 'Admin Created · Password + Email' : 'Admin Created · Google Sign-In';
    }
    if (u.authProvider === 'password') return 'Email & Password';
    return 'Google Sign-In';
  };

  return (
    <div className="space-y-6 animate-fade-slide-up">
      {/* Super Admin Exclusive Authority Banner */}
      <div className="glass-panel-strong border border-purple-200 rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-purple-800">
            <ShieldCheck className="w-4 h-4 text-purple-700" />
            <span>Exclusive Super Administrator Console</span>
          </div>
          <h2 className="text-2xl font-bold text-blue-950 tracking-tight">
            User Access &amp; Authorization Management
          </h2>
          <p className="text-sm text-blue-900/75">
            Signed in as <strong className="text-blue-950">{SUPER_ADMIN_NAME}</strong>
            {profile?.email ? (
              <>
                {' '}
                (<span className="font-mono text-xs">{profile.email}</span>)
              </>
            ) : null}
            . Super Administrator authority is exclusively locked to your account and enforced by
            backend authorization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void refreshAdminData()}
            disabled={adminLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-blue-200 text-blue-900 hover:bg-blue-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setAddError(null);
              setShowAddUser(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-purple-800 hover:from-blue-900 hover:to-purple-900 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add User
          </button>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel border border-purple-200 rounded-xl p-4">
          <p className="text-xs font-medium text-purple-800">Pending Requests</p>
          <p className="text-2xl font-bold text-purple-950 font-mono tabular-nums mt-1">
            {counts.pending}
          </p>
          <p className="text-xs text-blue-900/65 mt-0.5">Awaiting your decision</p>
        </div>
        <div className="glass-panel border border-blue-200 rounded-xl p-4">
          <p className="text-xs font-medium text-blue-800">Approved Users</p>
          <p className="text-2xl font-bold text-blue-950 font-mono tabular-nums mt-1">
            {counts.approved}
          </p>
          <p className="text-xs text-blue-900/65 mt-0.5">Active workspace access</p>
        </div>
        <div className="glass-panel border border-red-200 rounded-xl p-4">
          <p className="text-xs font-medium text-red-700">Declined Users</p>
          <p className="text-2xl font-bold text-red-900 font-mono tabular-nums mt-1">
            {counts.declined}
          </p>
          <p className="text-xs text-blue-900/65 mt-0.5">Requests rejected</p>
        </div>
        <div className="glass-panel border border-red-200 rounded-xl p-4">
          <p className="text-xs font-medium text-red-800">Removed Users</p>
          <p className="text-2xl font-bold text-red-950 font-mono tabular-nums mt-1">
            {counts.removed}
          </p>
          <p className="text-xs text-blue-900/65 mt-0.5">Access revoked</p>
        </div>
      </div>

      {actionFeedback && (
        <div className="flex items-center gap-2.5 bg-blue-50 border border-blue-200 text-blue-950 rounded-xl px-4 py-3 text-sm font-medium">
          <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {actionError && (
        <div className="flex items-center gap-2.5 bg-red-50 border border-red-200 text-red-900 rounded-xl px-4 py-3 text-sm font-medium">
          <XCircle className="w-4 h-4 text-red-700 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="glass-panel-strong border border-blue-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-blue-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-blue-50/90 border border-blue-100 rounded-xl">
            {(
              [
                { id: 'all', label: `All (${allUsers.length})` },
                { id: 'pending', label: `Pending (${counts.pending})` },
                { id: 'approved', label: `Approved (${counts.approved})` },
                { id: 'declined', label: `Declined (${counts.declined})` },
                { id: 'removed', label: `Removed (${counts.removed})` },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-gradient-to-r from-blue-700 to-purple-700 text-white shadow-sm'
                    : 'text-blue-900/75 hover:text-blue-950 hover:bg-white/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, branch..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-blue-200 rounded-xl bg-white text-blue-950 placeholder:text-blue-400 focus:outline-none focus:border-purple-600"
            />
          </div>
        </div>

        {/* Users Table */}
        {adminLoading ? (
          <div className="p-10 text-center text-sm text-blue-900/70">Loading user directory...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Clock className="w-7 h-7 text-purple-600 mx-auto" />
            <p className="text-sm font-semibold text-blue-950">No matching users in this view</p>
            <p className="text-xs text-blue-900/70">
              Click <strong>Add User</strong> to authorize a user directly, or review incoming
              registration requests here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-blue-50/90 text-blue-950 border-b border-blue-200">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">User Details</th>
                  <th className="px-4 py-3 text-left font-semibold">Designation &amp; Branch</th>
                  <th className="px-4 py-3 text-left font-semibold">Notes &amp; Auth</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="px-4 py-3 text-left font-semibold">Updated</th>
                  <th className="px-4 py-3 text-right font-semibold">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100">
                {filteredUsers.map((u) => {
                  const isSelfAdmin = u.role === 'super_admin';
                  const badge = statusPresentation(u.status, isSelfAdmin);
                  const isBusy = busyUid === u.uid;

                  return (
                    <tr key={u.uid} className="hover:bg-blue-50/40 transition-colors">
                      <td className="px-4 py-3 align-top">
                        <p className="font-bold text-blue-950 text-sm">{u.displayName}</p>
                        <p className="font-mono text-[11px] text-blue-800/80">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-blue-950">{u.designation || '—'}</p>
                        <p className="text-blue-900/70">{u.branchName || '—'}</p>
                      </td>
                      <td className="px-4 py-3 align-top max-w-xs space-y-1">
                        <p className="text-blue-900/80 whitespace-normal">
                          {u.requestNote || 'No note provided'}
                        </p>
                        <p className="text-[10px] font-semibold text-purple-800">
                          {providerLabel(u)}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top text-blue-900/70 tabular-nums whitespace-nowrap">
                        {formatTimestamp(u.reviewedAt || u.updatedAt || u.createdAt)}
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        {isSelfAdmin ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-800">
                            <Lock className="w-3.5 h-3.5" />
                            Protected Account
                          </span>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-2">
                            {(u.status === 'pending' ||
                              u.status === 'declined' ||
                              u.status === 'removed') && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setNoteTarget({ user: u, nextStatus: 'approved' })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Approve User
                              </button>
                            )}

                            {u.status === 'pending' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setNoteTarget({ user: u, nextStatus: 'declined' })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                Decline User
                              </button>
                            )}

                            {u.status === 'approved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setNoteTarget({ user: u, nextStatus: 'removed' })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                Remove User
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Log Trail */}
      <div className="glass-panel-strong border border-purple-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-purple-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-purple-700" />
            <h3 className="text-sm font-bold text-blue-950">Super Administrator Audit Trail</h3>
          </div>
          <span className="text-xs text-blue-900/70 tabular-nums">
            {auditLogs.length} recent decision(s)
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-6 text-xs text-blue-900/70">
            No access-control decisions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-purple-50/80 text-blue-950 border-b border-purple-100 sticky top-0">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Target User</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Status Change</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Note</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-100/70">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-purple-50/30">
                    <td className="px-4 py-2.5">
                      <span className="font-semibold text-blue-950">{log.targetName}</span>
                      <span className="text-blue-800/75 ml-1.5 font-mono text-[11px]">
                        ({log.targetEmail})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-purple-900">
                      {log.previousStatus} → <strong>{log.newStatus}</strong>
                    </td>
                    <td className="px-4 py-2.5 text-blue-900/80">{log.note}</td>
                    <td className="px-4 py-2.5 text-blue-900/70 tabular-nums whitespace-nowrap">
                      {formatTimestamp(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add User Modal */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 bg-blue-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-blue-200 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden animate-fade-scale">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-900 to-purple-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4" />
                <h3 className="text-base font-bold">Add &amp; Authorize New User</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                aria-label="Close"
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddUserSubmit} className="p-6 space-y-4">
              <p className="text-xs text-blue-900/80 leading-relaxed">
                Manually create an authorized account. The user is immediately approved and does
                not need to submit a registration request. Set a password for Email &amp; Password
                login, or leave password blank if the user will sign in with Google.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-blue-950">Full Name *</span>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={addDisplayName}
                    onChange={(e) => setAddDisplayName(e.target.value)}
                    placeholder="Officer name"
                    className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-blue-950">Email Address *</span>
                  <input
                    type="email"
                    required
                    maxLength={200}
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-blue-950">Designation</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={addDesignation}
                    onChange={(e) => setAddDesignation(e.target.value)}
                    placeholder="e.g. Principal Officer"
                    className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-blue-950">Branch / Division</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={addBranchName}
                    onChange={(e) => setAddBranchName(e.target.value)}
                    placeholder="e.g. SAMD Head Office"
                    className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-blue-950">
                  Initial Password (optional for Google Sign-In, min 8 characters if set)
                </span>
                <div className="relative">
                  <input
                    type={showAddPassword ? 'text' : 'password'}
                    maxLength={128}
                    value={addPassword}
                    onChange={(e) => setAddPassword(e.target.value)}
                    placeholder="Leave blank for Google Sign-In, or set password"
                    className="w-full pl-3 pr-9 py-2 text-xs bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddPassword((p) => !p)}
                    aria-label={showAddPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-700 hover:text-purple-800 cursor-pointer"
                  >
                    {showAddPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-blue-950">Authorization Note</span>
                <input
                  type="text"
                  maxLength={400}
                  value={addNote}
                  onChange={(e) => setAddNote(e.target.value)}
                  placeholder="Optional note for audit trail"
                  className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg text-blue-950 focus:outline-none focus:border-purple-600"
                />
              </label>

              {addError && (
                <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {addError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="px-4 py-2 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-800 to-purple-800 hover:from-blue-900 hover:to-purple-900 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {addBusy ? 'Creating...' : 'Create & Authorize User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal with Optional Reason */}
      {noteTarget && (
        <div className="fixed inset-0 z-50 bg-blue-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-blue-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-blue-950">
              {noteTarget.nextStatus === 'approved'
                ? 'Approve User Access'
                : noteTarget.nextStatus === 'declined'
                  ? 'Decline Access Request'
                  : 'Revoke User Access'}
            </h3>
            <p className="text-xs text-blue-900/80 leading-relaxed">
              Target user: <strong>{noteTarget.user.displayName}</strong> ({noteTarget.user.email}
              ).{' '}
              {noteTarget.nextStatus === 'removed'
                ? 'Removing this user will immediately block all workspace features and backend API calls.'
                : noteTarget.nextStatus === 'declined'
                  ? 'Declining this request prevents the user from entering the workspace.'
                  : 'Approving grants full access to upload documents, run calculations, and generate reports.'}
            </p>

            <div>
              <label className="block text-xs font-semibold text-blue-950 mb-1">
                Decision Note (recorded in audit log, optional)
              </label>
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="e.g. Verified SAMD officer credentials"
                maxLength={280}
                className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setNoteTarget(null);
                  setNoteText('');
                }}
                className="px-4 py-2 text-xs font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyUid === noteTarget.user.uid}
                onClick={() => handleConfirmAction(noteTarget.user, noteTarget.nextStatus, noteText)}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-50 ${
                  noteTarget.nextStatus === 'approved'
                    ? 'bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {busyUid === noteTarget.user.uid
                  ? 'Updating...'
                  : noteTarget.nextStatus === 'approved'
                    ? 'Confirm Approval'
                    : noteTarget.nextStatus === 'declined'
                      ? 'Confirm Decline'
                      : 'Confirm Removal'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
