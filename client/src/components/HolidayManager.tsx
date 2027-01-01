import { useEffect, useState } from 'react';
import {
  fetchHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday,
  bulkSaveHolidays,
  type Holiday,
} from '../api';

interface Props {
  isAdmin: boolean;
  onHolidaysChange: () => void;
}

export function HolidayManager({ isAdmin, onHolidaysChange }: Props) {
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [name, setName] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [region, setRegion] = useState('India');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bulkText, setBulkText] = useState(
    '2027-01-01, New Year Day, India\n2027-01-26, Republic Day, India\n2027-08-15, Independence Day, India'
  );
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadHolidays = async () => {
    const data = await fetchHolidays();
    setHolidays(data);
  };

  useEffect(() => {
    loadHolidays();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      if (editingId) {
        await updateHoliday(editingId, { name, date, region });
        setStatusMsg({ type: 'ok', text: 'Holiday updated.' });
      } else {
        await createHoliday({ name, date, region });
        setStatusMsg({ type: 'ok', text: 'Holiday added.' });
      }
      setName('');
      setEditingId(null);
      await loadHolidays();
      onHolidaysChange();
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  const handleBulkSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      const parsed = bulkText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [d, n, r] = line.split(',').map((s) => s.trim());
          return { date: d, name: n, region: r || 'India' };
        });

      const result = await bulkSaveHolidays(parsed);
      setStatusMsg({ type: 'ok', text: result.message || 'Bulk holidays saved.' });
      await loadHolidays();
      onHolidaysChange();
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  const handleEdit = (h: Holiday) => {
    setMode('single');
    setEditingId(h.id);
    setName(h.name);
    setDate(h.date);
    setRegion(h.region || 'India');
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this holiday?')) return;
    setStatusMsg(null);
    try {
      await deleteHoliday(id);
      setStatusMsg({ type: 'ok', text: 'Holiday deleted.' });
      await loadHolidays();
      onHolidaysChange();
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  const inputClass =
    'w-full bg-black/60 border border-emerald-950 focus:border-emerald-500 focus:outline-none rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500';

  return (
    <section className="bg-[#0f1411] p-6 rounded-xl border border-emerald-900/40 shadow-lg shadow-black/40">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="font-semibold text-white flex items-center gap-2">
          <span className="w-1.5 h-4 bg-emerald-500 rounded-full" />
          Company Holidays
        </h2>

        {isAdmin ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`px-3 py-1 text-xs rounded-lg border cursor-pointer ${mode === 'single'
                  ? 'bg-emerald-500 text-black border-emerald-500 font-semibold'
                  : 'border-emerald-900/60 text-zinc-400 hover:text-white'
                }`}
            >
              Single
            </button>
            <button
              type="button"
              onClick={() => setMode('bulk')}
              className={`px-3 py-1 text-xs rounded-lg border cursor-pointer ${mode === 'bulk'
                  ? 'bg-emerald-500 text-black border-emerald-500 font-semibold'
                  : 'border-emerald-900/60 text-zinc-400 hover:text-white'
                }`}
            >
              Bulk Add / Update
            </button>
          </div>
        ) : (
          <span className="text-xs text-zinc-500">View only • Managed by HR</span>
        )}
      </div>

      {statusMsg && (
        <div
          className={`mb-4 px-3 py-2 rounded-lg text-xs border ${statusMsg.type === 'ok'
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
            }`}
        >
          {statusMsg.text}
        </div>
      )}

      {isAdmin && mode === 'single' && (
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
          <input
            type="text"
            className={inputClass}
            placeholder="Holiday name (e.g. Diwali)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            type="date"
            className={`${inputClass} [color-scheme:dark]`}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
          <input
            type="text"
            className={inputClass}
            placeholder="Region (e.g. India)"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-sm py-2 px-3 rounded-lg transition-colors cursor-pointer"
            >
              {editingId ? 'Update' : 'Add Holiday'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setName('');
                }}
                className="px-3 py-2 text-xs border border-zinc-700 text-zinc-300 rounded-lg hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {isAdmin && mode === 'bulk' && (
        <form onSubmit={handleBulkSave} className="mb-5 space-y-3">
          <p className="text-xs text-zinc-400">
            Enter one holiday per line as{' '}
            <code className="text-emerald-400">YYYY-MM-DD, Holiday Name, Region</code>. Existing
            dates are updated automatically.
          </p>
          <textarea
            rows={5}
            className={`${inputClass} font-mono text-xs`}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            required
          />
          <button
            type="submit"
            className="bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-sm py-2 px-4 rounded-lg transition-colors cursor-pointer"
          >
            Save Bulk Holidays
          </button>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-zinc-500 uppercase border-b border-emerald-900/40">
            <tr>
              <th className="py-2 pr-4">Date</th>
              <th className="py-2 pr-4">Holiday</th>
              <th className="py-2 pr-4">Region</th>
              {isAdmin && <th className="py-2">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-emerald-950/60">
            {holidays.map((h) => (
              <tr key={h.id} className="hover:bg-emerald-500/5">
                <td className="py-2.5 pr-4 text-emerald-300 font-medium">{h.date}</td>
                <td className="py-2.5 pr-4 text-zinc-100">{h.name}</td>
                <td className="py-2.5 pr-4 text-zinc-400">{h.region || '—'}</td>
                {isAdmin && (
                  <td className="py-2.5 flex gap-2">
                    <button
                      onClick={() => handleEdit(h)}
                      className="text-xs border border-emerald-800 text-emerald-300 px-2.5 py-1 rounded hover:bg-emerald-950 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(h.id)}
                      className="text-xs border border-rose-500/30 text-rose-300 px-2.5 py-1 rounded hover:bg-rose-500/20 cursor-pointer"
                    >
                      Delete
                    </button>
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
