import { useEffect, useState } from 'react';
import {
  fetchCompOffRequests,
  submitCompOff,
  actionCompOff,
  type CompOffRequest,
  type User,
} from '../api';

interface Props {
  currentUser: User;
  onBalanceChange: () => void;
}

export function CompOffPanel({ currentUser, onBalanceChange }: Props) {
  const [requests, setRequests] = useState<CompOffRequest[]>([]);
  const [workDate, setWorkDate] = useState(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isApprover = currentUser.role === 'manager' || currentUser.role === 'admin';

  const load = async () => {
    const data = await fetchCompOffRequests(isApprover ? undefined : currentUser.id);
    setRequests(data);
  };

  useEffect(() => {
    load();
  }, [currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await submitCompOff({ user_id: currentUser.id, work_date: workDate, days, reason });
      setReason('');
      setMsg({ type: 'ok', text: 'Comp Off request submitted! Notification sent.' });
      await load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    }
  };

  const handleAction = async (id: string, action: 'approve' | 'reject') => {
    const comment = window.prompt(`Enter comment to ${action} this Comp Off:`);
    if (!comment) return;
    setMsg(null);
    try {
      await actionCompOff(id, action, { approver_id: currentUser.id, approver_comment: comment });
      setMsg({
        type: 'ok',
        text: action === 'approve' ? 'Comp Off approved & credited!' : 'Comp Off rejected.',
      });
      await load();
      onBalanceChange();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    }
  };

  const inputClass =
    'w-full bg-black/60 border border-emerald-950 focus:border-emerald-500 focus:outline-none rounded-lg px-3 py-2 text-sm text-zinc-100';

  return (
    <section className="bg-[#0f1411] p-6 rounded-xl border border-emerald-900/40 shadow-lg shadow-black/40">
      <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
        <span className="w-1.5 h-4 bg-emerald-500 rounded-full" />
        Comp Off Requests
      </h2>

      {msg && (
        <div
          className={`mb-4 px-3 py-2 rounded-lg text-xs border ${
            msg.type === 'ok'
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
          }`}
        >
          {msg.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
        <input
          type="date"
          className={`${inputClass} [color-scheme:dark]`}
          value={workDate}
          onChange={(e) => setWorkDate(e.target.value)}
          required
        />
        <select
          className={inputClass}
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value={1} className="bg-[#0b100d]">Full Day (1.0)</option>
          <option value={0.5} className="bg-[#0b100d]">Half Day (0.5)</option>
        </select>
        <input
          type="text"
          className={inputClass}
          placeholder="Reason (e.g. Weekend release)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
        />
        <button
          type="submit"
          className="bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-sm py-2 px-4 rounded-lg cursor-pointer"
        >
          Request Comp Off
        </button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-zinc-500 uppercase border-b border-emerald-900/40">
            <tr>
              <th className="py-2 pr-4">Employee</th>
              <th className="py-2 pr-4">Work Date</th>
              <th className="py-2 pr-4">Days</th>
              <th className="py-2 pr-4">Reason</th>
              <th className="py-2 pr-4">Status</th>
              {isApprover && <th className="py-2">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-emerald-950/60">
            {requests.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-zinc-500">
                  No comp off requests yet.
                </td>
              </tr>
            )}
            {requests.map((r) => (
              <tr key={r.id} className="hover:bg-emerald-500/5">
                <td className="py-2.5 pr-4 font-medium text-zinc-100">{r.employee?.name || '—'}</td>
                <td className="py-2.5 pr-4 text-zinc-300">{r.work_date}</td>
                <td className="py-2.5 pr-4 text-emerald-300 font-medium">{Number(r.days)}</td>
                <td className="py-2.5 pr-4 text-zinc-400">{r.reason}</td>
                <td className="py-2.5 pr-4 capitalize text-xs text-amber-300">{r.status}</td>
                {isApprover && (
                  <td className="py-2.5 flex gap-2">
                    {r.status === 'pending' && (
                      <>
                        <button
                          onClick={() => handleAction(r.id, 'approve')}
                          className="text-xs bg-emerald-500 text-black font-semibold px-2.5 py-1 rounded hover:bg-emerald-400 cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleAction(r.id, 'reject')}
                          className="text-xs bg-rose-500/20 text-rose-300 border border-rose-500/30 px-2.5 py-1 rounded hover:bg-rose-500/30 cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
