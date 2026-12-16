import React, { useMemo } from 'react';

interface JsonCodeBlockProps {
  raw: string | null | undefined;
  emptyText?: string;
  className?: string;
}

function renderJsonValue(value: unknown, indent = 0): React.ReactNode {
  const pad = '  '.repeat(indent);
  const childPad = '  '.repeat(indent + 1);

  if (value === null) {
    return <span className="text-apricot-conduit">null</span>;
  }
  if (typeof value === 'boolean') {
    return <span className="text-apricot-conduit">{String(value)}</span>;
  }
  if (typeof value === 'number') {
    return <span className="text-apricot-conduit">{String(value)}</span>;
  }
  if (typeof value === 'string') {
    return <span className="text-status-up">{JSON.stringify(value)}</span>;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-on-surface-terminal">[]</span>;
    return (
      <>
        {'[\n'}
        {value.map((item, idx) => (
          <React.Fragment key={idx}>
            {childPad}
            {renderJsonValue(item, indent + 1)}
            {idx < value.length - 1 ? ',\n' : '\n'}
          </React.Fragment>
        ))}
        {pad}
        {']'}
      </>
    );
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return <span className="text-on-surface-terminal">{'{}'}</span>;
    return (
      <>
        {'{\n'}
        {entries.map(([k, v], idx) => (
          <React.Fragment key={k}>
            {childPad}
            <span className="text-apricot-conduit">{JSON.stringify(k)}</span>
            {': '}
            {renderJsonValue(v, indent + 1)}
            {idx < entries.length - 1 ? ',\n' : '\n'}
          </React.Fragment>
        ))}
        {pad}
        {'}'}
      </>
    );
  }
  return <span className="text-on-surface-terminal">{String(value)}</span>;
}

export const JsonCodeBlock: React.FC<JsonCodeBlockProps> = ({
  raw,
  emptyText = '// Hit Send to execute via Localhost Fetch or Cloud Runner',
  className = '',
}) => {
  const parsed = useMemo(() => {
    if (!raw || !raw.trim()) return { isJson: false, data: null as unknown };
    try {
      return { isJson: true, data: JSON.parse(raw) as unknown };
    } catch {
      return { isJson: false, data: null as unknown };
    }
  }, [raw]);

  if (!raw || !raw.trim()) {
    return (
      <pre
        className={`p-3 font-mono text-mono-sm text-on-surface-terminal/65 overflow-x-auto terminal-scrollbar leading-relaxed ${className}`}
      >
        <code>{emptyText}</code>
      </pre>
    );
  }

  return (
    <pre
      className={`p-3 font-mono text-mono-sm text-on-surface-terminal overflow-x-auto terminal-scrollbar leading-relaxed tabular-nums ${className}`}
    >
      <code>{parsed.isJson ? renderJsonValue(parsed.data) : raw}</code>
    </pre>
  );
};
