interface PillSelectorProps<T extends string> {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  formatLabel?: (option: T) => string;
  activeClassName?: string;
}

export function PillSelector<T extends string>({
  options,
  value,
  onChange,
  formatLabel = (v) => v,
  activeClassName = 'bg-primary text-on-primary border-primary',
}: PillSelectorProps<T>) {
  return (
    <div className="flex flex-wrap gap-gutter-xs">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onChange(opt)}
          className={`rounded-full border px-gutter-md py-gutter-xs font-label text-label-sm transition-colors ${
            value === opt
              ? activeClassName
              : 'bg-surface-container-lowest border-outline-pill text-muted-taupe hover:text-on-surface'
          }`}
        >
          {formatLabel(opt)}
        </button>
      ))}
    </div>
  );
}
