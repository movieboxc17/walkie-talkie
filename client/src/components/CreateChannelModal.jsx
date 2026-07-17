import { useState } from 'react';

export default function CreateChannelModal({ onClose, onCreate }) {
  const [name, setName] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onCreate(name.trim(), isOpen);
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
        <h2 className="text-lg font-semibold text-accent">Create a channel</h2>
        <div>
          <label className="text-xs uppercase tracking-wide text-slate-400">Channel name</label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Family Road Trip"
            className="mt-1 w-full bg-panel border border-accentDim/40 rounded-lg px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={isOpen} onChange={(e) => setIsOpen(e.target.checked)} />
          Open channel (anyone can scan and join)
        </label>
        <p className="text-xs text-slate-500">
          A frequency will be assigned automatically and locked to this channel.
        </p>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-slate-300">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm bg-accent text-panel font-semibold rounded-lg disabled:opacity-50"
          >
            {busy ? 'Creating…' : 'Create'}
          </button>
        </div>
      </form>
    </div>
  );
}
