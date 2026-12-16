import React, { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { useExtension } from '../shared/state/ExtensionContext';
import type { EnvironmentType, EnvironmentVariableResponse } from '../shared/types/api';
import { formatClockTime, methodBadgeClass, statusBadgeClass } from '../shared/utils/urlRouting';

const ENV_TYPES: EnvironmentType[] = ['DEV', 'STAGING', 'PROD', 'CUSTOM'];

interface EnvironmentsHistoryScreenProps {
  onOpenRunner?: () => void;
}

export const EnvironmentsHistoryScreen: React.FC<EnvironmentsHistoryScreenProps> = ({
  onOpenRunner,
}) => {
  const {
    environments,
    activeEnvironment,
    setActiveEnvironmentId,
    localSecretOverrides,
    setLocalSecretOverride,
    createEnvironment,
    addEnvVariable,
    updateEnvVariable,
    deleteEnvVariable,
    combinedHistory,
    replayHistoryItem,
  } = useExtension();

  const [segTab, setSegTab] = useState<'env' | 'hist'>('env');

  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newSecret, setNewSecret] = useState(false);
  const [savingVar, setSavingVar] = useState(false);

  const [showNewEnv, setShowNewEnv] = useState(false);
  const [newEnvName, setNewEnvName] = useState('');
  const [newEnvType, setNewEnvType] = useState<EnvironmentType>('DEV');

  const [editingVar, setEditingVar] = useState<EnvironmentVariableResponse | null>(null);
  const [editValue, setEditValue] = useState('');
  const [localOverrideMode, setLocalOverrideMode] = useState(false);

  const [histFilter, setHistFilter] = useState<'ALL' | 'MANUAL' | 'LOCAL' | 'SCHEDULED'>('ALL');
  const [histSearch, setHistSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleAddVar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEnvironment || !newKey.trim()) return;
    setSavingVar(true);
    setError(null);
    try {
      await addEnvVariable(activeEnvironment.id, {
        key: newKey.trim(),
        value: newValue,
        secret: newSecret,
      });
      setNewKey('');
      setNewValue('');
      setNewSecret(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add variable');
    } finally {
      setSavingVar(false);
    }
  };

  const handleCreateEnv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEnvName.trim()) return;
    setError(null);
    try {
      await createEnvironment(newEnvName.trim(), newEnvType);
      setNewEnvName('');
      setShowNewEnv(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create environment');
    }
  };

  const startEditVar = (variable: EnvironmentVariableResponse, asLocalOverride: boolean) => {
    setEditingVar(variable);
    setLocalOverrideMode(asLocalOverride);
    if (asLocalOverride) {
      setEditValue(localSecretOverrides[variable.key] ?? '');
    } else {
      setEditValue(variable.secret ? '' : variable.value);
    }
  };

  const handleSaveEditVar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEnvironment || !editingVar) return;
    setError(null);
    try {
      if (localOverrideMode) {
        await setLocalSecretOverride(editingVar.key, editValue);
      } else {
        await updateEnvVariable(activeEnvironment.id, editingVar.id, {
          value: editValue,
        });
      }
      setEditingVar(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update variable');
    }
  };

  const previewResolvedBase = useMemo(() => {
    const baseVar = activeEnvironment?.variables.find(
      (v) => v.enabled && v.key.toLowerCase().includes('url') && !v.secret
    );
    return baseVar?.value || 'https://api.staging.reqnox.io';
  }, [activeEnvironment]);

  const filteredHistory = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return combinedHistory.filter((item) => {
      if (histFilter !== 'ALL' && item.executionType !== histFilter) return false;
      if (!q) return true;
      return (
        item.targetUrl.toLowerCase().includes(q) ||
        item.method.toLowerCase().includes(q) ||
        String(item.statusCode ?? '').includes(q)
      );
    });
  }, [combinedHistory, histFilter, histSearch]);

  return (
    <main className="flex-1 p-3 flex flex-col gap-3 min-w-0">
      {/* 1. Top Segmented Mode Switcher Pill */}
      <div
        role="tablist"
        aria-label="Environment and History mode"
        className="bg-surface-container-lowest border border-outline rounded-full p-1 grid grid-cols-2 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={segTab === 'env'}
          onClick={() => setSegTab('env')}
          className={`rounded-full py-1.5 font-label text-label-sm transition-colors duration-state-change ${
            segTab === 'env'
              ? 'bg-primary text-on-primary'
              : 'text-muted-taupe hover:text-on-surface'
          }`}
        >
          Environments Vault
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={segTab === 'hist'}
          onClick={() => setSegTab('hist')}
          className={`rounded-full py-1.5 font-label text-label-sm transition-colors duration-state-change ${
            segTab === 'hist'
              ? 'bg-primary text-on-primary'
              : 'text-muted-taupe hover:text-on-surface'
          }`}
        >
          Execution History
        </button>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-sm bg-crimson-tint border border-crimson-scarlet/35 text-on-crimson-tint font-body text-body-sm">
          {error}
        </div>
      )}

      {/* 2. Environments Vault Section */}
      {segTab === 'env' && (
        <section aria-label="Environments Vault" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-eyebrow-mono uppercase text-crimson-scarlet tabular-nums">
                03
              </span>
              <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
                · ENVIRONMENTS VAULT
              </span>
            </div>
            <span className="font-mono text-eyebrow-mono text-muted-taupe tabular-nums">
              {activeEnvironment?.variables.length ?? 0} VARS
            </span>
          </div>

          {/* Environment Selector Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {environments.map((env) => {
              const active = env.id === activeEnvironment?.id;
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => void setActiveEnvironmentId(env.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest px-2.5 py-1 font-label text-label-sm text-on-surface shrink-0 transition-colors ${
                    active
                      ? 'border-2 border-apricot-conduit'
                      : 'border border-outline-pill hover:bg-surface-container-low'
                  }`}
                >
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-status-up" />}
                  <span>
                    {env.name} ({env.envType})
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowNewEnv((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full bg-surface-container-low hover:bg-surface border border-outline-pill px-2.5 py-1 font-label text-label-sm text-on-surface shrink-0"
            >
              + New Env
            </button>
          </div>

          {showNewEnv && (
            <form
              onSubmit={(e) => void handleCreateEnv(e)}
              className="bg-surface-container-lowest border border-apricot-conduit rounded-md p-2.5 flex flex-col gap-2"
            >
              <span className="font-mono text-eyebrow-mono uppercase text-crimson-scarlet">
                CREATE ENVIRONMENT
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  required
                  value={newEnvName}
                  onChange={(e) => setNewEnvName(e.target.value)}
                  placeholder="Staging EU"
                  className="flex-1 min-w-0 rounded-full bg-surface-container-low border border-outline px-2.5 py-1 text-body-sm"
                />
                <select
                  value={newEnvType}
                  onChange={(e) => setNewEnvType(e.target.value as EnvironmentType)}
                  className="rounded-full bg-surface-container-low border border-outline px-2 py-1 font-mono text-mono-sm"
                >
                  {ENV_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="rounded-full bg-primary text-on-primary px-3 py-1 font-label text-label-sm"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Quick Add Variable Card */}
          {activeEnvironment && (
            <form
              onSubmit={(e) => void handleAddVar(e)}
              className="bg-surface-container-low border border-outline rounded-md p-2.5 flex flex-col gap-2"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  required
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  placeholder="KEY (e.g. base_url)"
                  className="w-32 rounded-full bg-surface-container-lowest border border-outline px-2.5 py-1 font-mono text-mono-sm text-on-surface placeholder:text-muted-taupe focus:outline-none focus:border-apricot-conduit"
                />
                <input
                  type={newSecret ? 'password' : 'text'}
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  placeholder={newSecret ? 'Secret value...' : 'Value...'}
                  className="flex-1 min-w-0 rounded-full bg-surface-container-lowest border border-outline px-2.5 py-1 font-mono text-mono-sm text-on-surface placeholder:text-muted-taupe focus:outline-none focus:border-apricot-conduit"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-body-sm text-muted-taupe cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newSecret}
                    onChange={(e) => setNewSecret(e.target.checked)}
                    className="w-3.5 h-3.5 rounded-xs border-outline-pill text-primary focus:ring-0"
                  />
                  <Icon name="lock" className="w-3.5 h-3.5 text-crimson-scarlet" />
                  <span className="font-label text-label-sm text-on-surface">
                    Secret (AES-256-GCM)
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={savingVar || !newKey.trim()}
                  className="rounded-full bg-primary hover:bg-primary-hover text-on-primary px-3 py-1 font-label text-label-sm disabled:opacity-50"
                >
                  {savingVar ? '...' : '+ Add'}
                </button>
              </div>
            </form>
          )}

          {editingVar && activeEnvironment && (
            <form
              onSubmit={(e) => void handleSaveEditVar(e)}
              className="bg-surface-container-lowest border border-apricot-conduit rounded-md p-2.5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-mono-sm text-on-surface font-semibold">
                  {localOverrideMode
                    ? `Local Override: {{${editingVar.key}}}`
                    : `Edit Variable: {{${editingVar.key}}}`}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingVar(null)}
                  className="text-muted-taupe hover:text-on-surface"
                >
                  <Icon name="close" className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  placeholder={localOverrideMode ? 'Local browser fetch value' : 'New value'}
                  className="flex-1 rounded-full bg-surface-container-low border border-outline px-2.5 py-1 font-mono text-mono-sm"
                />
                <button
                  type="submit"
                  className="rounded-full bg-primary text-on-primary px-3 py-1 font-label text-label-sm"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Variable Matrix Card */}
          <div className="bg-surface-container-lowest border border-outline rounded-md divide-y divide-outline overflow-hidden">
            {!activeEnvironment || activeEnvironment.variables.length === 0 ? (
              <p className="p-3 font-body text-body-sm text-muted-taupe text-center">
                {environments.length === 0
                  ? 'Create your first environment above.'
                  : 'No variables in this environment yet.'}
              </p>
            ) : (
              activeEnvironment.variables.map((v) => {
                const hasLocalOverride = Boolean(localSecretOverrides[v.key]);
                return (
                  <div
                    key={v.id}
                    className={`p-2.5 flex items-center justify-between gap-2 ${
                      !v.enabled ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={v.enabled}
                        onChange={() =>
                          void updateEnvVariable(activeEnvironment.id, v.id, {
                            enabled: !v.enabled,
                          })
                        }
                        aria-label={`Enable ${v.key}`}
                        className="w-3.5 h-3.5 rounded-xs border-outline-pill text-primary focus:ring-0 shrink-0"
                      />
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm bg-apricot-tint text-on-apricot-tint border border-apricot-conduit font-mono text-mono-sm">
                            {`{{${v.key}}}`}
                          </span>
                          {v.secret && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-crimson-tint text-on-crimson-tint font-mono text-eyebrow-mono">
                              <Icon name="lock" className="w-2.5 h-2.5" />
                              <span>AES-256-GCM</span>
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-mono-sm text-muted-taupe truncate">
                          {v.secret
                            ? hasLocalOverride
                              ? 'local override set'
                              : '••••••••••••'
                            : v.value || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditVar(v, v.secret)}
                        title={v.secret ? 'Set localhost override' : 'Edit value'}
                        className="w-7 h-7 rounded-full hover:bg-surface-container-low inline-flex items-center justify-center text-muted-taupe hover:text-on-surface"
                      >
                        <Icon name={v.secret ? 'visibility_off' : 'edit'} className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteEnvVariable(activeEnvironment.id, v.id)}
                        aria-label={`Delete ${v.key}`}
                        className="w-7 h-7 rounded-full hover:bg-crimson-tint inline-flex items-center justify-center text-muted-taupe hover:text-crimson-scarlet"
                      >
                        <Icon name="delete" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Dark Terminal Live Interpolation Preview Strip */}
          {activeEnvironment && (
            <div className="bg-surface-terminal text-on-surface-terminal rounded-md p-2.5 font-mono text-mono-sm flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-eyebrow-mono uppercase text-on-surface-terminal/60">
                  LIVE INTERPOLATION
                </span>
                <span className="font-mono text-eyebrow-mono text-apricot-conduit uppercase">
                  {activeEnvironment.envType}
                </span>
              </div>
              <div className="text-on-surface-terminal/70 truncate">{'{{base_url}}/v2/orders'}</div>
              <div className="text-status-up truncate">{previewResolvedBase}/v2/orders</div>
              <div className="text-on-surface-terminal/70 truncate">
                Authorization: Bearer <span className="text-apricot-conduit">[REDACTED]</span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. Execution History Section */}
      {segTab === 'hist' && (
        <section aria-label="Execution History" className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-eyebrow-mono uppercase text-crimson-scarlet tabular-nums">
                03
              </span>
              <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
                · EXECUTION HISTORY
              </span>
            </div>
            <span className="font-mono text-eyebrow-mono text-muted-taupe tabular-nums">
              {filteredHistory.length} RUNS
            </span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(['ALL', 'MANUAL', 'LOCAL', 'SCHEDULED'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHistFilter(f)}
                className={`rounded-full px-2.5 py-1 font-mono text-eyebrow-mono shrink-0 border ${
                  histFilter === f
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container-lowest border-outline-pill text-muted-taupe hover:text-on-surface'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <label className="relative flex items-center">
            <Icon name="search" className="w-3.5 h-3.5 text-muted-taupe absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={histSearch}
              onChange={(e) => setHistSearch(e.target.value)}
              placeholder="Filter execution logs by URL or status..."
              className="w-full rounded-full bg-surface-container-lowest border border-outline pl-8 pr-3 py-1.5 text-body-sm text-on-surface placeholder:text-muted-taupe focus:outline-none focus:border-apricot-conduit"
            />
          </label>

          <div className="flex flex-col gap-2">
            {filteredHistory.length === 0 ? (
              <div className="p-4 rounded-md bg-surface-container-lowest border border-outline text-center font-body text-body-sm text-muted-taupe">
                No execution records match your filter.
              </div>
            ) : (
              filteredHistory.slice(0, 30).map((item) => (
                <article
                  key={item.id}
                  className="bg-surface-container-lowest border border-outline rounded-md p-2.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-mono text-eyebrow-mono px-1.5 py-0.5 rounded-sm ${methodBadgeClass(
                          item.method
                        )}`}
                      >
                        {item.method}
                      </span>
                      <span
                        className={`font-mono text-eyebrow-mono px-1.5 py-0.5 rounded-full tabular-nums ${statusBadgeClass(
                          item.statusCode
                        )}`}
                      >
                        {item.statusCode ?? item.errorCategory ?? 'ERR'}
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                        {item.responseTimeMs} ms
                      </span>
                    </div>
                    <span className="font-mono text-eyebrow-mono text-muted-taupe tabular-nums">
                      {formatClockTime(item.executedAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-mono-sm text-muted-taupe truncate">
                      {item.targetUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void replayHistoryItem(item).then(() => onOpenRunner?.());
                      }}
                      className="rounded-full bg-surface-container-low hover:bg-primary hover:text-on-primary border border-outline-pill px-2.5 py-0.5 font-label text-label-sm text-on-surface shrink-0 transition-colors"
                    >
                      Replay in Runner
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      )}
    </main>
  );
};
