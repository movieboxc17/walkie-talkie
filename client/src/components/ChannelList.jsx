import { useNavigate } from 'react-router-dom';

export default function ChannelList({ channels, emptyText, showJoin, onJoin }) {
  const navigate = useNavigate();

  if (channels.length === 0) {
    return <p className="text-sm text-slate-500 py-6 text-center">{emptyText}</p>;
  }

  return (
    <ul className="space-y-2">
      {channels.map((c) => (
        <li
          key={c.id}
          className="flex items-center justify-between bg-panelLight border border-accentDim/30 rounded-xl px-4 py-3"
        >
          <div>
            <p className="font-medium text-slate-100 flex items-center gap-2">
              {c.name}
              {c.merged_into_id && (
                <span className="text-xs text-warn border border-warn/40 rounded px-1.5 py-0.5">
                  merged
                </span>
              )}
              {c.is_open && (
                <span className="text-xs text-accent border border-accent/40 rounded px-1.5 py-0.5">
                  open
                </span>
              )}
            </p>
            <p className="frequency-display text-accent text-sm font-mono">
              {c.frequency} MHz &middot; {c.member_count ?? ''} {c.member_count == 1 ? 'member' : 'members'}
            </p>
          </div>
          {showJoin ? (
            <button
              onClick={() => onJoin(c)}
              className="text-sm bg-accent text-panel font-semibold rounded-lg px-3 py-1.5"
            >
              Tune in
            </button>
          ) : (
            <button
              onClick={() => navigate(`/channels/${c.id}`)}
              className="text-sm border border-accent text-accent rounded-lg px-3 py-1.5"
            >
              Open
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
