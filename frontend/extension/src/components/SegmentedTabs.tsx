export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  badgeCount?: number;
}

interface SegmentedTabsProps<T extends string> {
  ariaLabel: string;
  tabs: readonly SegmentedTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  variant?: 'surface' | 'subtle';
}

export function SegmentedTabs<T extends string>({
  ariaLabel,
  tabs,
  activeId,
  onSelect,
  variant = 'surface',
}: SegmentedTabsProps<T>) {
  const containerClass =
    variant === 'surface'
      ? 'bg-surface-container-lowest border border-outline'
      : 'bg-surface-container-low border border-outline';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${containerClass} rounded-full p-1 grid gap-1`}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((tab) => {
        const active = activeId === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(tab.id)}
            className={`rounded-full py-1.5 font-label text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors duration-state-change ${
              active ? 'bg-primary text-on-primary' : 'text-muted-taupe hover:text-on-surface'
            }`}
          >
            <span>{tab.label}</span>
            {tab.badgeCount !== undefined && tab.badgeCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-crimson-scarlet text-on-crimson-scarlet font-mono text-eyebrow-mono tabular-nums">
                {tab.badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
