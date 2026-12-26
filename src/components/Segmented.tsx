type Props<T extends string | number> = { label: string; value: T; options: readonly { value: T; label: string }[]; className?: string; onChange: (value: T) => void };

export function Segmented<T extends string | number>({ label, value, options, className = "seg", onChange }: Props<T>) {
  return (
    <div className={className} role="group" aria-label={label} data-clear>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  );
}

export const TOKEN_OPTIONS = [{ value: "USDT", label: "USDT" }, { value: "USDC", label: "USDC" }] as const;
