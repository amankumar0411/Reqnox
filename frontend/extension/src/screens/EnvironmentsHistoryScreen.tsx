import React, { useState } from 'react';
import { Icon } from '../components/Icon';
import { useExtension } from '../shared/state/ExtensionContext';
import type { EnvironmentType, EnvironmentVariableResponse } from '../shared/types/api';
import { formatClockTime, statusBadgeClass } from '../shared/utils/urlRouting';

const ENV_TYPES: EnvironmentType[] = ['DEV', 'STAGING', 'PROD', 'CUSTOM'];

interface EnvironmentsHistoryScreenProps {
  onOpenRunner?: () => void;
}

export const EnvironmentsHistoryScreen: React.FC<EnvironmentsHistoryScreenProps> = ({
  onOpenRunner,
}) => {
  const {
    isAuthenticated,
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
    setActiveTab,
  } = useExtension();

  const [segTab, setSegTab] = useState<'env' | 'hist'>('env');

  const [showAddVar, setShowAddVar] = useState(false);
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
      setShowAddVar(false);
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

  const handleDeleteVar = async (variableId: string) => {
    if (!activeEnvironment) return;
    setError(null);
    try {
      await deleteEnvVariable(activeEnvironment.id, variableId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete variable');
    }
  };

  return (
    <main className="flex-1 flex flex-col gap-md p-md min-w-0">
      {/* Segmented Switcher */}
      <div>
        <div
          role="tablist"
          aria-label="Environments or History"
          className="grid grid-cols-2 p-xs rounded bg-surface-container-lowest border border-outline-variant gap-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={segTab === 'env'}
            onClick={() => setSegTab('env')}
            className={`flex items-center justify-center gap-xs py-xs px-sm rounded-sm font-label text-label-sm transition-colors duration-state-change ${
              segTab === 'env'
                ? 'bg-surface-container-high text-accent-cyan'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Icon name="tune" className="w-3.5 h-3.5" />
            <span>Environments</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={segTab === 'hist'}
            onClick={() => setSegTab('hist')}
            className={`flex items-center justify-center gap-xs py-xs px-sm rounded-sm font-label text-label-sm transition-colors duration-state-change ${
              segTab === 'hist'
                ? 'bg-surface-container-high text-accent-cyan'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Icon name="history" className="w-3.5 h-3.5" />
            <span>History</span>
          </button>
        </div>

        {error && (
          <div className="mt-sm px-sm py-xs rounded-xs bg-error-container/50 border border-error text-on-error-container font-body text-body-sm">
            {error}
          </div>
        )}

        {/* Environments Panel */}
        {segTab === 'env' && (
          <div className="pt-md flex flex-col gap-md">
            {!isAuthenticated ? (
              <div className="p-md rounded bg-surface-container-low border border-outline-variant flex flex-col items-center gap-sm text-center">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Sign in to manage cloud-synced environments and AES-GCM encrypted variables.
                </p>
                <button
                  type="button"
                  onClick={() => void setActiveTab('auth')}
                  className="px-md py-xs rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-xs">
                  <select
                    aria-label="Active Environment"
                    value={activeEnvironment?.id ?? ''}
                    onChange={(e) =>
                      void setActiveEnvironmentId(e.target.value ? e.target.value : undefined)
                    }
                    className="flex-1 min-w-0 px-sm py-sm rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-lg focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
                  >
                    <option value="">No Environment</option>
                    {environments.map((env) => (
                      <option key={env.id} value={env.id}>
                        {env.name} ({env.envType})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowNewEnv((v) => !v)}
                    title="Create environment"
                    className="shrink-0 inline-flex items-center justify-center px-sm py-sm rounded-sm bg-surface-container-high border border-outline-variant text-on-surface hover:border-accent-cyan font-label text-label-sm"
                  >
                    + Env
                  </button>

                  <button
                    type="button"
                    disabled={!activeEnvironment}
                    onClick={() => setShowAddVar((v) => !v)}
                    className="shrink-0 inline-flex items-center gap-xs px-sm py-sm rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm disabled:opacity-50"
                  >
                    <Icon name="add" className="w-3.5 h-3.5" />
                    <span>Add Var</span>
                  </button>
                </div>

                {showNewEnv && (
                  <form
                    onSubmit={(e) => void handleCreateEnv(e)}
                    className="p-sm rounded bg-surface-container-high border border-accent-cyan flex flex-col gap-xs"
                  >
                    <span className="font-title text-title-sm text-on-surface">New Environment</span>
                    <div className="flex gap-xs">
                      <input
                        type="text"
                        value={newEnvName}
                        onChange={(e) => setNewEnvName(e.target.value)}
                        placeholder="Local Dev"
                        className="flex-1 min-w-0 px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface"
                      />
                      <select
                        value={newEnvType}
                        onChange={(e) => setNewEnvType(e.target.value as EnvironmentType)}
                        className="px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                      >
                        {ENV_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="px-sm py-xs rounded-xs bg-primary-container text-on-primary-container font-label text-label-sm"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                )}

                {showAddVar && activeEnvironment && (
                  <form
                    onSubmit={(e) => void handleAddVar(e)}
                    className="p-sm rounded bg-surface-container-high border border-accent-cyan flex flex-col gap-xs"
                  >
                    <div className="grid grid-cols-2 gap-xs">
                      <input
                        type="text"
                        value={newKey}
                        onChange={(e) => setNewKey(e.target.value)}
                        placeholder="Variable key (e.g. base_url)"
                        className="px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-accent-cyan"
                      />
                      <input
                        type={newSecret ? 'password' : 'text'}
                        value={newValue}
                        onChange={(e) => setNewValue(e.target.value)}
                        placeholder="Value"
                        className="px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-variant">
                        <input
                          type="checkbox"
                          checked={newSecret}
                          onChange={(e) => setNewSecret(e.target.checked)}
                          className="rounded-xs bg-surface-container-lowest border-outline-variant text-accent-cyan"
                        />
                        <span>Encrypt as AES-GCM secret</span>
                      </label>
                      <button
                        type="submit"
                        disabled={savingVar || !newKey.trim()}
                        className="px-md py-xs rounded-xs bg-primary-container text-on-primary-container font-label text-label-sm"
                      >
                        {savingVar ? 'Adding...' : 'Save Variable'}
                      </button>
                    </div>
                  </form>
                )}

                {editingVar && activeEnvironment && (
                  <form
                    onSubmit={(e) => void handleSaveEditVar(e)}
                    className="p-sm rounded bg-surface-container-high border border-accent-cyan flex flex-col gap-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-mono-sm text-accent-cyan">
                        {localOverrideMode
                          ? `Local Browser Override: ${editingVar.key}`
                          : `Edit Variable: ${editingVar.key}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingVar(null)}
                        className="text-on-surface-variant hover:text-on-surface"
                      >
                        <Icon name="close" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {localOverrideMode && (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Backend masks secret values. Set an optional local-only browser override for Localhost Fetch tests.
                      </p>
                    )}
                    <div className="flex gap-xs">
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        placeholder={localOverrideMode ? 'Localhost override token' : 'New value'}
                        className="flex-1 px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                      />
                      <button
                        type="submit"
                        className="px-md py-xs rounded-xs bg-primary-container text-on-primary-container font-label text-label-sm"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                )}

                <div className="rounded bg-surface-container-low border border-outline-variant p-sm flex flex-col gap-xs">
                  <div className="grid grid-cols-12 gap-xs px-xs pb-xs border-b border-outline-variant text-outline font-label text-label-sm">
                    <span className="col-span-5">Variable</span>
                    <span className="col-span-5">Value</span>
                    <span className="col-span-2 text-right">Actions</span>
                  </div>

                  {!activeEnvironment || activeEnvironment.variables.length === 0 ? (
                    <p className="px-xs py-sm font-body text-body-sm text-outline">
                      No variables defined for this environment.
                    </p>
                  ) : (
                    activeEnvironment.variables.map((v) => {
                      const hasLocalOverride = Boolean(localSecretOverrides[v.key]);
                      return (
                        <div
                          key={v.id}
                          className="grid grid-cols-12 gap-xs items-center px-xs py-xs rounded-xs bg-surface-container-lowest border border-outline-variant"
                        >
                          <span className="col-span-5 font-mono text-mono-sm text-accent-cyan truncate">
                            {v.key}
                          </span>
                          <span
                            className={`col-span-5 font-mono text-mono-sm truncate ${
                              v.secret ? 'text-on-surface-variant' : 'text-on-surface'
                            }`}
                          >
                            {v.secret
                              ? hasLocalOverride
                                ? 'local override set'
                                : '••••••••••••'
                              : v.value}
                          </span>
                          <div className="col-span-2 flex items-center justify-end gap-xs">
                            <button
                              type="button"
                              title={v.secret ? 'Set localhost override' : 'Edit value'}
                              onClick={() => startEditVar(v, v.secret)}
                              className="text-outline hover:text-accent-cyan"
                            >
                              <Icon
                                name={v.secret ? 'visibility_off' : 'edit'}
                                className="w-3.5 h-3.5"
                              />
                            </button>
                            <button
                              type="button"
                              title="Delete variable"
                              onClick={() => void handleDeleteVar(v.id)}
                              className="text-outline hover:text-error"
                            >
                              <Icon name="delete" className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* History Panel */}
        {segTab === 'hist' && (
          <div className="pt-md flex flex-col gap-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface-variant">
                Synced Execution Log
              </span>
              <span className="font-mono text-mono-sm text-outline tabular-nums">
                {combinedHistory.length} runs
              </span>
            </div>

            {combinedHistory.length === 0 ? (
              <div className="p-md rounded bg-surface-container-low border border-outline-variant text-center font-body text-body-sm text-outline">
                No execution history yet. Send a request in Runner to record it here.
              </div>
            ) : (
              combinedHistory.slice(0, 30).map((item) => (
                <article
                  key={item.id}
                  className="p-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-xs"
                >
                  <div className="flex items-center justify-between gap-xs">
                    <div className="flex items-center gap-xs">
                      <span
                        className={`px-xs py-xs rounded-xs font-mono text-mono-sm tabular-nums ${statusBadgeClass(
                          item.statusCode
                        )}`}
                      >
                        {item.statusCode ?? item.errorCategory ?? 'ERR'}
                      </span>
                      <span
                        className={`px-xs py-xs rounded-xs bg-surface-container-high font-label text-label-sm ${
                          item.executionType === 'RETRY'
                            ? 'text-warning'
                            : item.executionType === 'SCHEDULED'
                              ? 'text-info'
                              : item.executionType === 'LOCAL'
                                ? 'text-accent-cyan'
                                : 'text-on-surface-variant'
                        }`}
                      >
                        {item.executionType}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-outline tabular-nums">
                      {formatClockTime(item.executedAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-sm">
                    <span className="font-mono text-mono-sm text-on-surface truncate">
                      {item.method} {item.targetUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void replayHistoryItem(item).then(() => onOpenRunner?.());
                      }}
                      className="shrink-0 inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container-high border border-outline-variant text-accent-cyan hover:border-accent-cyan font-label text-label-sm"
                    >
                      <Icon name="replay" className="w-3.5 h-3.5" />
                      <span>Replay</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        )}
      </div>
    </main>
  );
};
