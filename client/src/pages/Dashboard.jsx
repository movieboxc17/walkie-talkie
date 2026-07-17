import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { keycloak } from '../auth/keycloak.js';
import ChannelList from '../components/ChannelList.jsx';
import CreateChannelModal from '../components/CreateChannelModal.jsx';

export default function Dashboard() {
  const navigate = useNavigate();
  const [mine, setMine] = useState([]);
  const [open, setOpen] = useState([]);
  const [freqInput, setFreqInput] = useState('');
  const [error, setError] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [mineRes, openRes] = await Promise.all([api.myChannels(), api.openChannels()]);
    setMine(mineRes);
    setOpen(openRes.filter((c) => !mineRes.some((m) => m.id === c.id)));
  }, []);

  useEffect(() => {
    refresh()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [refresh]);

  async function handleCreate(name, isOpen) {
    await api.createChannel(name, isOpen);
    await refresh();
  }

  async function handleJoin(channel) {
    setError(null);
    try {
      await api.joinChannel(channel.id);
      await refresh();
      navigate(`/channels/${channel.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleJoinByFrequency(e) {
    e.preventDefault();
    setError(null);
    try {
      const channel = await api.joinByFrequency(freqInput.trim());
      setFreqInput('');
      await refresh();
      navigate(`/channels/${channel.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="min-h-screen max-w-2xl mx-auto p-4 sm:p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-accent flex items-center gap-2">📻 Walkie</h1>
          <p className="text-xs text-slate-500">
            Signed in as {keycloak?.tokenParsed?.preferred_username || 'you'}
          </p>
        </div>
        <button
          onClick={() => keycloak?.logout()}
          className="text-xs text-slate-400 border border-slate-700 rounded-lg px-3 py-1.5"
        >
          Sign out
        </button>
      </header>

      {error && (
        <div className="bg-danger/10 border border-danger/40 text-danger text-sm rounded-lg px-4 py-2">
          {error}
        </div>
      )}

      <form onSubmit={handleJoinByFrequency} className="flex gap-2">
        <input
          value={freqInput}
          onChange={(e) => setFreqInput(e.target.value)}
          placeholder="Dial a frequency, e.g. 228.38"
          className="flex-1 bg-panelLight border border-accentDim/40 rounded-xl px-4 py-2.5 font-mono outline-none focus:border-accent"
        />
        <button className="bg-accent text-panel font-semibold rounded-xl px-4">Tune</button>
      </form>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm uppercase tracking-wide text-slate-400">Your channels</h2>
          <button
            onClick={() => setShowCreate(true)}
            className="text-sm bg-panelLight border border-accent text-accent rounded-lg px-3 py-1.5"
          >
            + New channel
          </button>
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <ChannelList channels={mine} emptyText="You haven't joined or created any channels yet." />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm uppercase tracking-wide text-slate-400">Scan for open channels</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <ChannelList
            channels={open}
            emptyText="No open channels nearby right now."
            showJoin
            onJoin={handleJoin}
          />
        )}
      </section>

      {showCreate && (
        <CreateChannelModal onClose={() => setShowCreate(false)} onCreate={handleCreate} />
      )}
    </div>
  );
}
