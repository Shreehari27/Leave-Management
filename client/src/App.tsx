import { useEffect, useMemo, useState } from 'react';
import {
  fetchUsers,
  fetchLeaveTypes,
  fetchBalances,
  fetchLeaveRequests,
  submitLeaveRequest,
  actionLeaveRequest,
  type User,
  type LeaveType,
  type LeaveBalance,
  type LeaveRequest,
} from './api';
import { TeamCalendar } from './components/TeamCalendar';
import { HolidayManager } from './components/HolidayManager';
import { CompOffPanel } from './components/CompOffPanel';
import { TeamBalancesTable } from './components/TeamBalancesTable';
import { LeaveBalancesGrid } from './components/LeaveBalancesGrid';

type Tab = 'overview' | 'requests' | 'team' | 'holidays';
type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected' | 'cancelled';

const getTodayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);

  // Navigation & filter state
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Form state
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(getTodayLocal);
  const [endDate, setEndDate] = useState(getTodayLocal);
  const [durationType, setDurationType] = useState('full_day');
  const [reason, setReason] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');

  // Load reference data once
  useEffect(() => {
    let active = true;
    setInitialLoading(true);

    Promise.all([fetchUsers(), fetchLeaveTypes()])
      .then(([u, lt]) => {
        if (!active) return;
        if (!Array.isArray(u) || !Array.isArray(lt)) {
          throw new Error('Unexpected API response format');
        }
        setUsers(u);
        setLeaveTypes(lt);
        if (lt.length > 0) setLeaveTypeId(lt[0].id);
        const aarav = u.find((x) => x.role === 'employee') || u[0];
        if (aarav) setCurrentUser(aarav);
      })
      .catch((err: any) => {
        if (!active) return;
        setMessage({
          type: 'err',
          text: `Failed to load initial data: ${err?.message || String(err)}`,
        });
      })
      .finally(() => {
        if (active) setInitialLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Reload balances & requests whenever active user changes
  const refreshData = async (user: User) => {
    setDataLoading(true);
    try {
      const isApprover = user.role === 'manager' || user.role === 'admin';
      const [bal, reqs] = await Promise.all([
        fetchBalances(user.id),
        fetchLeaveRequests(isApprover ? undefined : user.id),
      ]);
      setBalances(Array.isArray(bal) ? bal : []);
      setRequests(Array.isArray(reqs) ? reqs : []);
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      setMessage({
        type: 'err',
        text: `Failed to load balances/requests: ${err?.message || String(err)}`,
      });
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      refreshData(currentUser);
      if (currentUser.role === 'employee' && activeTab === 'team') {
        setActiveTab('overview');
      }
    }
  }, [currentUser]);

  const isApprover = currentUser?.role === 'manager' || currentUser?.role === 'admin';

  const summary = useMemo(() => {
    const totalAvailable = balances.reduce(
      (sum, b) =>
        sum + (Number(b.allocated_days) - Number(b.used_days) - Number(b.pending_days)),
      0
    );
    const totalUsed = balances.reduce((sum, b) => sum + Number(b.used_days), 0);
    const pendingCount = requests.filter((r) => r.status === 'pending').length;
    return { totalAvailable, totalUsed, pendingCount };
  }, [balances, requests]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setMessage(null);
    try {
      await submitLeaveRequest({
        user_id: currentUser.id,
        leave_type_id: leaveTypeId,
        start_date: startDate,
        end_date: durationType === 'full_day' ? endDate : startDate,
        duration_type: durationType,
        reason,
        attachment_url: attachmentUrl || undefined,
      });
      setReason('');
      setAttachmentUrl('');
      setMessage({ type: 'ok', text: 'Leave request submitted successfully.' });
      await refreshData(currentUser);
    } catch (err: any) {
      setMessage({ type: 'err', text: err?.message || String(err) });
    }
  };

  const handleAction = async (id: string, action: 'approve' | 'reject' | 'cancel') => {
    if (!currentUser) return;
    setMessage(null);
    try {
      if (action === 'cancel') {
        await actionLeaveRequest(id, 'cancel');
      } else {
        const comment = window.prompt(`Enter comment to ${action} this request:`);
        if (!comment) return;
        await actionLeaveRequest(id, action, {
          approver_id: currentUser.id,
          approver_comment: comment,
        });
      }
      setMessage({ type: 'ok', text: `Request ${action}d successfully.` });
      await refreshData(currentUser);
    } catch (err: any) {
      setMessage({ type: 'err', text: err?.message || String(err) });
    }
  };

  const badgeColor = (status: string) => {
    if (status === 'approved')
      return 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
    if (status === 'rejected')
      return 'bg-rose-500/15 text-rose-400 border border-rose-500/30';
    if (status === 'cancelled')
      return 'bg-zinc-800/80 text-zinc-400 border border-zinc-700';
    return 'bg-amber-500/15 text-amber-300 border border-amber-500/30';
  };

  const roleBadgeColor = (role?: string) => {
    if (role === 'admin') return 'text-emerald-300 border-emerald-500/35';
    if (role === 'manager') return 'text-sky-300 border-sky-500/35';
    return 'text-zinc-300 border-zinc-600/40';
  };

  const inputClass =
    'w-full bg-black/45 border border-emerald-900/50 focus:border-emerald-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 transition-colors';

  const navItems: { id: Tab; label: string; badge?: number }[] = [
    { id: 'overview', label: 'Overview' },
    {
      id: 'requests',
      label: isApprover ? 'Approvals & Requests' : 'My Requests',
      badge: summary.pendingCount || undefined,
    },
    ...(isApprover ? [{ id: 'team' as Tab, label: 'Team & Balances' }] : []),
    { id: 'holidays', label: 'Holidays' },
  ];

  return (
    <div className="min-h-screen w-full text-zinc-100 selection:bg-emerald-500/30 flex flex-col">
      {/* Glass Top Bar */}
      <header className="w-full glass-bar sticky top-0 z-20">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/aliaro-logo.png"
              alt="ALIARO"
              className="h-8 sm:h-9 w-auto object-contain rounded mix-blend-lighten"
            />
            <span className="text-xs text-zinc-400 border-l border-emerald-500/25 pl-3 tracking-wide uppercase">
              Leave Portal
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
            {currentUser && (
              <span
                className={`hidden md:inline-flex items-center glass-pill px-3 py-1 rounded-full text-[11px] font-medium uppercase tracking-wider ${roleBadgeColor(
                  currentUser.role
                )}`}
              >
                {currentUser.role}
              </span>
            )}
            <select
              className="flex-1 sm:flex-initial glass-pill focus:border-emerald-400 focus:outline-none rounded-xl px-3 py-1.5 text-sm text-zinc-100"
              value={currentUser?.id || ''}
              disabled={initialLoading || users.length === 0}
              onChange={(e) => setCurrentUser(users.find((u) => u.id === e.target.value) || null)}
            >
              {users.length === 0 ? (
                <option value="" className="bg-[#0b100d]">
                  {initialLoading ? 'Loading users...' : 'No users loaded'}
                </option>
              ) : (
                users.map((u) => (
                  <option key={u.id} value={u.id} className="bg-[#0b100d]">
                    {u.name} ({u.role})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="w-full px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto border-t border-emerald-500/10">
          {navItems.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer flex items-center gap-2 ${
                  active ? 'text-emerald-300' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
                {tab.badge !== undefined && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {tab.badge}
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-400 rounded-t" />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="w-full flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
        {/* Global Status Toast */}
        {message && (
          <div
            className={`glass-pill px-4 py-3 rounded-2xl text-sm flex items-center justify-between gap-3 ${
              message.type === 'ok'
                ? 'text-emerald-300 border-emerald-500/35'
                : 'text-rose-300 border-rose-500/35'
            }`}
          >
            <span>{message.text}</span>
            <button
              onClick={() => setMessage(null)}
              className="text-xs opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Compact KPI Glass Bubbles */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="glass-card p-4 sm:p-5 hover:-translate-y-0.5 min-h-[96px]">
                <p className="text-xs uppercase tracking-wider text-zinc-400">Available Leave Days</p>
                <p className="text-3xl font-bold text-emerald-400 mt-1">
                  {initialLoading || dataLoading ? '—' : summary.totalAvailable}
                </p>
              </div>
              <div className="glass-card p-4 sm:p-5 hover:-translate-y-0.5 min-h-[96px]">
                <p className="text-xs uppercase tracking-wider text-zinc-400">
                  Days Used ({new Date().getFullYear()})
                </p>
                <p className="text-3xl font-bold text-zinc-100 mt-1">
                  {initialLoading || dataLoading ? '—' : summary.totalUsed}
                </p>
              </div>
              <div className="glass-card p-4 sm:p-5 hover:-translate-y-0.5 flex items-center justify-between min-h-[96px]">
                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-400">
                    {isApprover ? 'Pending Team Approvals' : 'My Pending Requests'}
                  </p>
                  <p className="text-3xl font-bold text-amber-300 mt-1">
                    {initialLoading || dataLoading ? '—' : summary.pendingCount}
                  </p>
                </div>
                {summary.pendingCount > 0 && (
                  <button
                    onClick={() => {
                      setStatusFilter('pending');
                      setActiveTab('requests');
                    }}
                    className="glass-pill text-xs hover:border-amber-400/50 text-amber-300 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                  >
                    Review
                  </button>
                )}
              </div>
            </section>

            {/* Personal Leave Balances (visible to everyone) */}
            <LeaveBalancesGrid userName={currentUser?.name} balances={balances} />

            {/* Two-Column Action Workspace */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
              {/* Apply for Leave Form */}
              <section className="glass-card p-4 sm:p-6">
                <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
                  <span className="w-1.5 h-4 bg-emerald-400 rounded-full" />
                  Apply for Leave
                </h2>
                <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">Leave Type</label>
                    <select
                      className={inputClass}
                      value={leaveTypeId}
                      onChange={(e) => setLeaveTypeId(e.target.value)}
                    >
                      {leaveTypes.map((lt) => (
                        <option key={lt.id} value={lt.id} className="bg-[#0b100d]">
                          {lt.name} {lt.requires_attachment ? '(attachment req.)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">Duration</label>
                    <select
                      className={inputClass}
                      value={durationType}
                      onChange={(e) => setDurationType(e.target.value)}
                    >
                      <option value="full_day" className="bg-[#0b100d]">Full Day(s)</option>
                      <option value="first_half" className="bg-[#0b100d]">First Half (0.5)</option>
                      <option value="second_half" className="bg-[#0b100d]">Second Half (0.5)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">Start Date</label>
                    <input
                      type="date"
                      className={`${inputClass} [color-scheme:dark]`}
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      required
                    />
                  </div>
                  {durationType === 'full_day' && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1">End Date</label>
                      <input
                        type="date"
                        className={`${inputClass} [color-scheme:dark]`}
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        required
                      />
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-400 mb-1">Reason</label>
                    <input
                      type="text"
                      className={inputClass}
                      placeholder="e.g. Family trip or doctor appointment"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-400 mb-1">
                      Attachment URL (optional unless required)
                    </label>
                    <input
                      type="url"
                      className={inputClass}
                      placeholder="https://..."
                      value={attachmentUrl}
                      onChange={(e) => setAttachmentUrl(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2 pt-1">
                    <button
                      type="submit"
                      disabled={!currentUser || !leaveTypeId}
                      className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-semibold text-sm py-2.5 px-4 rounded-xl transition-colors shadow-lg shadow-emerald-950/60 cursor-pointer"
                    >
                      Submit Leave Request
                    </button>
                  </div>
                </form>
              </section>

              {/* Comp Off Panel */}
              {currentUser && (
                <CompOffPanel
                  currentUser={currentUser}
                  onBalanceChange={() => refreshData(currentUser)}
                />
              )}
            </div>
          </div>
        )}

        {/* REQUESTS & APPROVALS TAB */}
        {activeTab === 'requests' && (
          <section className="glass-card p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
              <h2 className="font-semibold text-white flex items-center gap-2">
                <span className="w-1.5 h-4 bg-emerald-400 rounded-full" />
                {isApprover ? 'Team Leave Requests' : 'My Leave Requests'}
              </h2>

              {/* Glass Status Filter Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(['all', 'pending', 'approved', 'rejected', 'cancelled'] as StatusFilter[]).map(
                  (status) => {
                    const active = statusFilter === status;
                    return (
                      <button
                        key={status}
                        onClick={() => setStatusFilter(status)}
                        className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                            : 'glass-pill text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {status}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
              <table className="w-full text-sm text-left min-w-[640px]">
                <thead className="text-xs text-zinc-400 uppercase border-b border-emerald-500/15">
                  <tr>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Employee</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Type</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Dates</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Days</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Status</th>
                    <th className="py-2.5 whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-500/10">
                  {filteredRequests.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-zinc-500">
                        No {statusFilter === 'all' ? '' : statusFilter} leave requests found.
                      </td>
                    </tr>
                  )}
                  {filteredRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-emerald-500/5 transition-colors">
                      <td className="py-3 pr-4 font-medium text-zinc-100 whitespace-nowrap">
                        {r.employee?.name || '—'}
                      </td>
                      <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap">
                        {r.LeaveType?.name || '—'}
                      </td>
                      <td className="py-3 pr-4 text-zinc-400 whitespace-nowrap">
                        {r.start_date} → {r.end_date}
                      </td>
                      <td className="py-3 pr-4 text-emerald-300 font-medium whitespace-nowrap">
                        {Number(r.total_days)}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${badgeColor(
                            r.status
                          )}`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3 whitespace-nowrap">
                        <div className="flex gap-2">
                          {isApprover && r.status === 'pending' && (
                            <>
                              <button
                                onClick={() => handleAction(r.id, 'approve')}
                                className="text-xs bg-emerald-500 hover:bg-emerald-400 text-black font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleAction(r.id, 'reject')}
                                className="text-xs bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {(r.status === 'pending' || r.status === 'approved') &&
                            r.user_id === currentUser?.id && (
                              <button
                                onClick={() => handleAction(r.id, 'cancel')}
                                className="glass-pill text-xs text-zinc-300 px-2.5 py-1 rounded-lg hover:text-white transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TEAM TAB (managers & admins only) */}
        {activeTab === 'team' && isApprover && currentUser && (
          <div className="space-y-6">
            <TeamBalancesTable currentUser={currentUser} refreshKey={refreshKey} />
            <TeamCalendar currentUser={currentUser} refreshKey={refreshKey} />
          </div>
        )}

        {/* HOLIDAYS TAB */}
        {activeTab === 'holidays' && currentUser && (
          <HolidayManager
            isAdmin={currentUser.role === 'admin'}
            onHolidaysChange={() => setRefreshKey((k) => k + 1)}
          />
        )}
      </main>
    </div>
  );
}
