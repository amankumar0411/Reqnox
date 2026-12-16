import React from 'react';
import type { KeyValueItem } from '../shared/types/api';
import { Icon } from './Icon';

interface KeyValueEditorProps {
  rows: KeyValueItem[];
  onChange: (next: KeyValueItem[]) => void;
  keyPlaceholder: string;
  valuePlaceholder: string;
  activeCount: number;
}

export const KeyValueEditor: React.FC<KeyValueEditorProps> = ({
  rows,
  onChange,
  keyPlaceholder,
  valuePlaceholder,
  activeCount,
}) => {
  const updateRow = (idx: number, patch: Partial<KeyValueItem>) =>
    onChange(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  return (
    <div className="flex flex-col gap-1.5">
      {rows.length > 0 && (
        <div className="border border-outline rounded divide-y divide-outline overflow-hidden">
          {rows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2 px-2.5 py-1.5 bg-surface-container-lowest">
              <input
                type="checkbox"
                checked={row.enabled !== false}
                onChange={(e) => updateRow(idx, { enabled: e.target.checked })}
                className="w-3.5 h-3.5 rounded-xs border-outline-pill text-primary focus:ring-0"
              />
              <input
                type="text"
                value={row.key}
                placeholder={keyPlaceholder}
                onChange={(e) => updateRow(idx, { key: e.target.value })}
                className="w-24 bg-transparent border-0 p-0 font-mono text-mono-sm text-muted-taupe focus:ring-0"
              />
              <span className="text-outline">|</span>
              <input
                type="text"
                value={row.value}
                placeholder={valuePlaceholder}
                onChange={(e) => updateRow(idx, { value: e.target.value })}
                className="flex-1 min-w-0 bg-transparent border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0"
              />
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                className="text-muted-taupe hover:text-crimson-scarlet"
              >
                <Icon name="close" className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between pt-0.5">
        <button
          type="button"
          onClick={() => onChange([...rows, { key: '', value: '', enabled: true }])}
          className="font-label text-label-sm text-crimson-scarlet hover:underline"
        >
          + Add Row
        </button>
        <span className="font-mono text-eyebrow-mono text-muted-taupe tabular-nums">
          {activeCount} ACTIVE
        </span>
      </div>
    </div>
  );
};
