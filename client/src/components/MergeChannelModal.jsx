import { useState } from 'react';

export default function MergeChannelModal({ channels, sourceId, onClose, onMerge }) {
  const options = channels.filter((c) => c.id !== sourceId && !c.merged_into_id);
  const [targetId, setTargetId] = useState(options[0]?.id || '');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (!targetId) return;
    setBusy(true);
    setError(null);
    try {
      await onMerge(targetId, name.trim() || undefined);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
      <form
        onSubmit={submit}
        className="bg-panelLight border border-accentDim/40 rounded-2xl p-6 w-full max-w-sm space-y-4"
      >
        <h2 className="text-lg font-semibold text-accent">Combine into one channel</h2>
        <p className="text-xs text-slate-400">
          Both channels keep their own frequency locked and their existing members stay tuned in
          &mdash; everyone just ends up talking on one shared, newly-assigned frequency.
        </p>
        {options.length === 0 ? (
          <p className="text-sm text-slate-400">
            You need to own at least one other un-merged channel to combine.
          </p>
        ) : (
          <>
            <div>
              <label className="text-xs uppercase tracking-wide text-slate-400">
                Combine with
              </label>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="mt-1 w-full bg-panel border border-accentDim/40 rounded-lg px-3 py-2 text-sm outline-none focus:border-accent"
              >
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.frequency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs uppercase tracking-wide text-slate-400">
                New combined channel name (optional)
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. All Teams"
                className="mt-1 w-full bg-panel border border-accentDim/40 rounded-lg px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </div>
          </>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-slate-300">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || options.length === 0}
            className="px-4 py-2 text-sm bg-accent text-panel font-semibold rounded-lg disabled:opacity-50"
          >
            {busy ? 'Combining…' : 'Combine'}
          </button>
        </div>
      </form>
    </div>
  );
}
