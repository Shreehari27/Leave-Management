import type { LeaveBalance } from '../api';

interface Props {
  userName?: string;
  balances: LeaveBalance[];
}

export function LeaveBalancesGrid({ userName, balances }: Props) {
  return (
    <section className="space-y-3">
      <h2 className="font-semibold text-white flex items-center gap-2 text-sm sm:text-base">
        <span className="w-1.5 h-4 bg-emerald-400 rounded-full" />
        My Leave Balances{userName ? ` (${userName})` : ''}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {balances.map((b) => {
          const allocated = Number(b.allocated_days);
          const used = Number(b.used_days);
          const pending = Number(b.pending_days);
          const available = allocated - used - pending;
          const pctUsed = allocated > 0 ? Math.min(100, ((used + pending) / allocated) * 100) : 0;

          return (
            <div key={b.id} className="glass-card p-4 sm:p-5 hover:-translate-y-0.5">
              <div className="flex justify-between items-start gap-2 mb-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-zinc-100 truncate">{b.LeaveType.name}</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Remaining balance</p>
                </div>
                <span className="text-2xl sm:text-3xl font-bold text-emerald-400 shrink-0">
                  {available}
                </span>
              </div>

              <div className="w-full h-1.5 bg-black/50 rounded-full overflow-hidden mb-3">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-emerald-300 rounded-full transition-all"
                  style={{ width: `${pctUsed}%` }}
                />
              </div>

              <div className="flex gap-x-3 gap-y-1 text-xs text-zinc-400 flex-wrap">
                <span>Allocated: <strong className="text-zinc-200">{allocated}</strong></span>
                <span>Used: <strong className="text-zinc-200">{used}</strong></span>
                <span>Pending: <strong className="text-amber-300">{pending}</strong></span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
