const DOTS = [[8, 12], [8, 32], [8, 52], [20, 22], [32, 32], [44, 22], [56, 12], [56, 32], [56, 52]] as const;

export function Mark() {
  return (
    <svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true">
      {DOTS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="6.6" fill={x === 56 && y === 32 ? "#c9200f" : "#16181b"} />)}
    </svg>
  );
}
