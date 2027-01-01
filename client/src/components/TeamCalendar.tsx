import { useEffect, useState } from 'react';
import { fetchTeamCalendar, type TeamCalendarData, type User } from '../api';

interface Props {
  currentUser: User;
  refreshKey: number;
}

export function TeamCalendar({ currentUser, refreshKey }: Props) {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [data, setData] = useState<TeamCalendarData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    const managerId = currentUser.role === 'manager' ? currentUser.id : undefined;
    fetchTeamCalendar(month, managerId)
      .then(setData)
      .catch((err: any) => setError(err.message));
  }, [month, currentUser, refreshKey]);

  const changeMonth = (delta: number) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  };

  if (error) {
    return (
      <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 p-4 rounded-xl text-sm">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-[#0f1411] border border-emerald-900/40 p-6 rounded-xl text-sm text-zinc-400">
        Loading team calendar...
      </div>
    );
  }

  const days = Array.from({ length: data.daysInMonth }, (_, i) => i + 1);
  const holidayMap = new Map(data.holidays.map((h) => [h.date, h.name]));

  const formatDate = (day: number) => `${data.month}-${String(day).padStart(2, '0')}`;
  const isWeekend = (day: number) => {
    const d = new Date(`${formatDate(day)}T00:00:00Z`).getUTCDay();
    return d === 0 || d === 6;
  };

  // Count how many team members are off on each day to flag overlaps
  const offCountByDay = new Map<number, number>();
  days.forEach((day) => {
    const iso = formatDate(day);
    const count = data.leaves.filter((l) => l.start_date <= iso && l.end_date >= iso).length;
    offCountByDay.set(day, count);
  });

  const getCellLeave = (userId: string, iso: string) =>
    data.leaves.find((l) => l.user_id === userId && l.start_date <= iso && l.end_date >= iso);

  const monthLabel = new Date(`${data.month}-01T00:00:00Z`).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <section className="bg-[#0f1411] p-6 rounded-xl border border-emerald-900/40 shadow-lg shadow-black/40">
      {/* Header & Month Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="font-semibold text-white flex items-center gap-2">
            <span className="w-1.5 h-4 bg-emerald-500 rounded-full" />
            Team Overlap Calendar
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {currentUser.role === 'admin' ? 'All departments' : 'You & your direct reports'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => changeMonth(-1)}
            className="px-2.5 py-1 text-xs rounded-lg border border-emerald-900/60 bg-black/50 text-zinc-300 hover:border-emerald-500 hover:text-white cursor-pointer"
          >
            ← Prev
          </button>
          <span className="text-sm font-medium text-emerald-400 min-w-[130px] text-center">
            {monthLabel}
          </span>
          <button
            onClick={() => changeMonth(1)}
            className="px-2.5 py-1 text-xs rounded-lg border border-emerald-900/60 bg-black/50 text-zinc-300 hover:border-emerald-500 hover:text-white cursor-pointer"
          >
            Next →
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-[11px] text-zinc-400 mb-4">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-emerald-500/80 inline-block" /> Approved
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-amber-400/70 inline-block" /> Pending
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-teal-900/90 border border-teal-500/40 inline-block" /> Holiday
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-zinc-900 border border-zinc-800 inline-block" /> Weekend
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" /> Overlap (2+ off)
        </span>
      </div>

      {/* Scrollable Grid */}
      <div className="overflow-x-auto pb-2">
        <table className="w-full border-collapse text-xs min-w-[900px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-[#0f1411] text-left text-zinc-400 font-medium py-2 pr-3 min-w-[150px] border-b border-emerald-900/40">
                Employee
              </th>
              {days.map((day) => {
                const iso = formatDate(day);
                const holiday = holidayMap.get(iso);
                const overlap = (offCountByDay.get(day) || 0) >= 2;
                const wknd = isWeekend(day);
                return (
                  <th
                    key={day}
                    title={holiday ? `Holiday: ${holiday}` : overlap ? 'Multiple team members off' : iso}
                    className={`py-2 px-0.5 text-center font-medium border-b border-emerald-900/40 min-w-[26px] ${wknd ? 'text-zinc-600' : holiday ? 'text-teal-300' : 'text-zinc-400'
                      }`}
                  >
                    <div className="flex flex-col items-center gap-0.5">
                      <span>{day}</span>
                      {overlap && !wknd && !holiday && (
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {data.team.map((member) => (
              <tr key={member.id} className="border-b border-emerald-950/50">
                <td className="sticky left-0 z-10 bg-[#0f1411] py-2.5 pr-3">
                  <div className="font-medium text-zinc-100 truncate">{member.name}</div>
                  <div className="text-[10px] text-zinc-500 capitalize">{member.role}</div>
                </td>
                {days.map((day) => {
                  const iso = formatDate(day);
                  const wknd = isWeekend(day);
                  const holiday = holidayMap.get(iso);
                  const leave = getCellLeave(member.id, iso);

                  let cellClass = 'bg-black/30';
                  let title = iso;

                  if (wknd) {
                    cellClass = 'bg-zinc-900/60';
                    title = `${iso} (Weekend)`;
                  } else if (holiday) {
                    cellClass = 'bg-teal-900/60 border border-teal-500/30';
                    title = `${iso} (${holiday})`;
                  } else if (leave?.status === 'approved') {
                    cellClass = 'bg-emerald-500/80';
                    title = `${member.name}: ${leave.LeaveType?.name || 'Leave'} (Approved)`;
                  } else if (leave?.status === 'pending') {
                    cellClass = 'bg-amber-400/70';
                    title = `${member.name}: ${leave.LeaveType?.name || 'Leave'} (Pending)`;
                  }

                  return (
                    <td key={day} className="p-0.5">
                      <div
                        title={title}
                        className={`h-6 rounded-sm transition-transform hover:scale-110 ${cellClass}`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
