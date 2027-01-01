import { useEffect, useState } from 'react';
import { fetchTeamBalances, type TeamMemberBalances, type User } from '../api';

interface Props {
  currentUser: User;
  refreshKey: number;
}

export function TeamBalancesTable({ currentUser, refreshKey }: Props) {
  const [members, setMembers] = useState<TeamMemberBalances[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    // Admins see everyone; managers see their direct reports
    const managerId = currentUser.role === 'manager' ? currentUser.id : undefined;
    fetchTeamBalances(new Date().getFullYear(), managerId)
      .then(setMembers)
      .catch((err) => setError(err.message));
  }, [currentUser, refreshKey]);

  const getBalance = (member: TeamMemberBalances, typeName: string) => {
    const b = member.LeaveBalances?.find((lb) => lb.LeaveType?.name === typeName);
    if (!b) return { available: 0, pending: 0, allocated: 0, used: 0 };
    const allocated = Number(b.allocated_days);
    const used = Number(b.used_days);
    const pending = Number(b.pending_days);
    return {
      allocated,
      used,
      pending,
      available: allocated - used - pending,
    };
  };

  const leaveCols = [
    { key: 'Casual Leave', short: 'CL' },
    { key: 'Sick Leave', short: 'SL' },
    { key: 'Earned Leave', short: 'EL' },
    { key: 'Comp Off', short: 'Comp Off' },
  ];

  return (
    <section className="bg-[#0f1411] p-4 sm:p-6 rounded-xl border border-emerald-900/40 shadow-lg shadow-black/40">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="font-semibold text-white flex items-center gap-2">
          <span className="w-1.5 h-4 bg-emerald-500 rounded-full" />
          Team Pending Leaves &amp; Balances
        </h2>
        <span className="text-xs text-zinc-500">
          {currentUser.role === 'admin' ? 'All employees' : 'Direct reports'} • {new Date().getFullYear()}
        </span>
      </div>

      {error && (
        <div className="mb-4 px-3 py-2 rounded-lg text-xs border bg-rose-500/10 text-rose-300 border-rose-500/30">
          {error}
        </div>
      )}

      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        <table className="w-full text-sm text-left min-w-[680px]">
          <thead className="text-xs text-zinc-500 uppercase border-b border-emerald-900/40">
            <tr>
              <th className="py-2.5 pr-4 whitespace-nowrap">Employee</th>
              <th className="py-2.5 pr-4 whitespace-nowrap">Department</th>
              <th className="py-2.5 pr-4 whitespace-nowrap">Total Pending</th>
              {leaveCols.map((c) => (
                <th key={c.key} className="py-2.5 pr-4 whitespace-nowrap">
                  {c.short} (Rem. / Pend.)
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-emerald-950/60">
            {members.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-500">
                  No employees found.
                </td>
              </tr>
            )}
            {members.map((m) => {
              const totalPending = leaveCols.reduce(
                (sum, c) => sum + getBalance(m, c.key).pending,
                0
              );

              return (
                <tr key={m.id} className="hover:bg-emerald-500/5 transition-colors">
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <div className="font-medium text-zinc-100">{m.name}</div>
                    <div className="text-xs text-zinc-500 capitalize">{m.role}</div>
                  </td>
                  <td className="py-3 pr-4 text-zinc-400 whitespace-nowrap">
                    {m.department || '—'}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        totalPending > 0
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-zinc-800/80 text-zinc-400 border border-zinc-700/60'
                      }`}
                    >
                      {totalPending} day{totalPending === 1 ? '' : 's'}
                    </span>
                  </td>
                  {leaveCols.map((c) => {
                    const b = getBalance(m, c.key);
                    return (
                      <td key={c.key} className="py-3 pr-4 whitespace-nowrap">
                        <span className="text-emerald-300 font-medium">{b.available}</span>
                        <span className="text-zinc-600 mx-1">/</span>
                        <span className={b.pending > 0 ? 'text-amber-300 font-medium' : 'text-zinc-500'}>
                          {b.pending}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
