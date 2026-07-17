import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { keycloak } from '../auth/keycloak.js';
import { AudioClient } from '../ws/audioClient.js';
import PTTButton from '../components/PTTButton.jsx';
import MergeChannelModal from '../components/MergeChannelModal.jsx';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:4000/ws';

export default function ChannelView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [channel, setChannel] = useState(null);
  const [roster, setRoster] = useState({ members: [], speaking: null });
  const [pttState, setPttState] = useState('idle');
  const [error, setError] = useState(null);
  const [myChannels, setMyChannels] = useState([]);
  const [showMerge, setShowMerge] = useState(false);
  const clientRef = useRef(null);

  const load = useCallback(async () => {
    const [detail, mine] = await Promise.all([api.getChannel(id), api.myChannels()]);
    setChannel(detail);
    setMyChannels(mine);
  }, [id]);

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  useEffect(() => {
    if (!keycloak?.token) return undefined;
    const client = new AudioClient({
      wsUrl: WS_URL,
      token: keycloak.token,
      channelId: id,
      onEvent: (msg) => {
        if (msg.type === 'roster') setRoster({ members: msg.members, speaking: msg.speaking });
        if (msg.type === 'speaking_started' || msg.type === 'speaking_stopped') {
          setRoster((r) => ({
            ...r,
            speaking:
              msg.type === 'speaking_started'
                ? { userId: msg.userId, username: msg.username, isPriority: msg.isPriority }
                : r.speaking?.userId === msg.userId
                ? null
                : r.speaking,
          }));
        }
        if (msg.type === 'floor_granted') setPttState('transmitting');
        if (msg.type === 'floor_denied') {
          setPttState('idle');
          setError(msg.reason === 'priority_busy' ? 'Another priority speaker has the floor' : 'Channel is busy');
          setTimeout(() => setError(null), 2500);
        }
        if (msg.type === 'force_stop') setPttState('idle');
        if (msg.type === 'error') setError(msg.message);
      },
    });
    clientRef.current = client;
    return () => client.close();
  }, [id, keycloak?.token]);

  function handlePress() {
    setPttState('requesting');
    clientRef.current?.pressToTalk();
  }
  function handleRelease() {
    clientRef.current?.stopTalking();
    setPttState('idle');
  }

  async function handleMerge(targetChannelId, name) {
    const merged = await api.mergeChannels(id, targetChannelId, name);
    navigate(`/channels/${merged.id}`);
  }

  async function togglePriority(member) {
    try {
      await api.setPriority(id, member.id, !member.is_priority);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!channel) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        {error || 'Loading…'}
      </div>
    );
  }

  const me = channel.members?.find(
    (m) => m.username === keycloak?.tokenParsed?.preferred_username
  );
  const isOwner = me?.role === 'owner';
  const otherSpeaking =
    roster.speaking && roster.speaking.username !== keycloak?.tokenParsed?.preferred_username;

  return (
    <div className="min-h-screen max-w-md mx-auto p-4 sm:p-8 flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <Link to="/" className="text-sm text-slate-400">
          ← Channels
        </Link>
        <button
          onClick={() => setShowMerge(true)}
          className="text-xs border border-accent text-accent rounded-lg px-3 py-1.5"
        >
          Combine channels
        </button>
      </header>

      <div className="text-center space-y-1">
        <h1 className="text-lg font-semibold">{channel.name}</h1>
        <p className="frequency-display text-4xl font-mono text-accent">{channel.frequency}</p>
        <p className="text-xs text-slate-500 uppercase tracking-wide">MHz &middot; locked to this channel</p>
      </div>

      {error && (
        <div className="bg-danger/10 border border-danger/40 text-danger text-sm rounded-lg px-4 py-2 text-center">
          {error}
        </div>
      )}

      <div className="flex-1 flex flex-col items-center justify-center gap-3">
        <PTTButton
          state={pttState}
          onPress={handlePress}
          onRelease={handleRelease}
          disabled={otherSpeaking}
        />
        {otherSpeaking && (
          <p className="text-sm text-warn">
            {roster.speaking.username} is talking{roster.speaking.isPriority ? ' (priority)' : ''}…
          </p>
        )}
      </div>

      <section className="space-y-2">
        <h2 className="text-xs uppercase tracking-wide text-slate-400">On this channel</h2>
        <ul className="space-y-1.5">
          {roster.members.map((m) => (
            <li
              key={m.userId}
              className="flex items-center justify-between bg-panelLight border border-accentDim/30 rounded-lg px-3 py-2 text-sm"
            >
              <span className="flex items-center gap-2">
                {roster.speaking?.userId === m.userId && <span className="text-danger">●</span>}
                {m.username}
                {m.isPriority && (
                  <span className="text-xs text-warn border border-warn/40 rounded px-1.5">priority</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {isOwner && (
        <section className="space-y-2">
          <h2 className="text-xs uppercase tracking-wide text-slate-400">
            Priority speakers (owner only)
          </h2>
          <ul className="space-y-1.5">
            {channel.members.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between bg-panelLight border border-accentDim/30 rounded-lg px-3 py-2 text-sm"
              >
                <span>{m.username}</span>
                <button
                  onClick={() => togglePriority(m)}
                  className={`text-xs rounded px-2 py-1 border ${
                    m.is_priority ? 'border-warn text-warn' : 'border-slate-600 text-slate-400'
                  }`}
                >
                  {m.is_priority ? 'Revoke priority' : 'Make priority'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {showMerge && (
        <MergeChannelModal
          channels={myChannels}
          sourceId={id}
          onClose={() => setShowMerge(false)}
          onMerge={handleMerge}
        />
      )}
    </div>
  );
}
