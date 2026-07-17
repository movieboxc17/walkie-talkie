export default function PTTButton({ state, onPress, onRelease, disabled }) {
  const label =
    state === 'transmitting' ? 'TRANSMITTING' : state === 'requesting' ? 'REQUESTING…' : 'HOLD TO TALK';

  const ring =
    state === 'transmitting'
      ? 'shadow-[0_0_40px_rgba(227,90,90,0.6)] border-danger bg-danger/20'
      : state === 'requesting'
      ? 'border-warn bg-warn/10'
      : 'border-accent bg-accent/10';

  function start(e) {
    e.preventDefault();
    if (disabled) return;
    onPress();
  }
  function end(e) {
    e.preventDefault();
    onRelease();
  }

  return (
    <button
      onMouseDown={start}
      onMouseUp={end}
      onMouseLeave={(e) => state !== 'idle' && end(e)}
      onTouchStart={start}
      onTouchEnd={end}
      disabled={disabled}
      className={`select-none w-48 h-48 rounded-full border-4 flex items-center justify-center text-sm font-bold tracking-wide transition-all active:scale-95 disabled:opacity-40 ${ring}`}
    >
      {label}
    </button>
  );
}
