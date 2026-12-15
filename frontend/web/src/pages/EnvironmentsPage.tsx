import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { ToastBanner, type FeedbackState } from '../components/ToastBanner';
import { environmentApi } from '../shared/api/api';
import { ApiClientError } from '../shared/api/httpClient';
import { useAuth } from '../shared/context/AuthContext';
import type { Environment, EnvironmentType, EnvironmentVariable } from '../shared/types/api';

const ENV_TYPES: EnvironmentType[] = ['DEVELOPMENT', 'STAGING', 'PRODUCTION', 'CUSTOM'];

export function EnvironmentsPage() {
  const { activeWorkspaceId, refreshWorkspaceContext, setActiveEnvironmentId } = useAuth();
  const [envs, setEnvs] = useState<Environment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  // Create env modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newEnvName, setNewEnvName] = useState('');
  const [newEnvType, setNewEnvType] = useState<EnvironmentType>('DEVELOPMENT');
  const [newEnvDesc, setNewEnvDesc] = useState('');

  // Add variable form
  const [newVarKey, setNewVarKey] = useState('');
  const [newVarValue, setNewVarValue] = useState('');
  const [newVarSecret, setNewVarSecret] = useState(false);

  // Edit variable inline state
  const [editingVarId, setEditingVarId] = useState<string | null>(null);
  const [editKey, setEditKey] = useState('');
  const [editValue, setEditValue] = useState('');
  const [editSecret, setEditSecret] = useState(false);

  // Live interpolation test strip
  const [sampleTemplate, setSampleTemplate] = useState('{{base_url}}/v1/orders?apiKey={{api_key}}');

  const loadEnvs = useCallback(async () => {
    setLoading(true);
    try {
      const list = await environmentApi.list(activeWorkspaceId);
      setEnvs(list);
      setSelectedId((prev) => {
        if (prev && list.some((e) => e.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to load environments',
      });
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    loadEnvs();
  }, [loadEnvs]);

  const selectedEnv = useMemo(() => envs.find((e) => e.id === selectedId) || null, [envs, selectedId]);

  const handleCreateEnv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEnvName.trim()) return;
    try {
      const created = await environmentApi.create({
        workspaceId: activeWorkspaceId,
        name: newEnvName.trim(),
        envType: newEnvType,
        description: newEnvDesc.trim() || undefined,
      });
      setShowCreateModal(false);
      setNewEnvName('');
      setNewEnvDesc('');
      setSelectedId(created.id);
      setActiveEnvironmentId(created.id);
      await loadEnvs();
      await refreshWorkspaceContext(activeWorkspaceId);
      setFeedback({ tone: 'success', message: `Environment "${created.name}" created.` });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to create environment',
      });
    }
  };

  const handleDuplicateEnv = async (id: string) => {
    try {
      const dup = await environmentApi.duplicate(id);
      setSelectedId(dup.id);
      await loadEnvs();
      await refreshWorkspaceContext(activeWorkspaceId);
      setFeedback({ tone: 'success', message: `Duplicated as "${dup.name}" including encrypted secrets.` });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to duplicate environment',
      });
    }
  };

  const handleDeleteEnv = async (id: string, name: string) => {
    try {
      await environmentApi.delete(id);
      await loadEnvs();
      await refreshWorkspaceContext(activeWorkspaceId);
      setFeedback({ tone: 'info', message: `Deleted environment "${name}".` });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to delete environment',
      });
    }
  };

  const handleAddVariable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnv || !newVarKey.trim()) return;
    try {
      await environmentApi.addVariable(selectedEnv.id, {
        key: newVarKey.trim(),
        value: newVarValue,
        secret: newVarSecret,
        enabled: true,
      });
      setNewVarKey('');
      setNewVarValue('');
      setNewVarSecret(false);
      await loadEnvs();
      setFeedback({ tone: 'success', message: `Added variable {{${newVarKey.trim()}}}.` });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to add variable',
      });
    }
  };

  const handleToggleVarEnabled = async (variable: EnvironmentVariable) => {
    if (!selectedEnv) return;
    try {
      await environmentApi.updateVariable(selectedEnv.id, variable.id, {
        enabled: !variable.enabled,
      });
      await loadEnvs();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to update variable state',
      });
    }
  };

  const startEditVar = (v: EnvironmentVariable) => {
    setEditingVarId(v.id);
    setEditKey(v.key);
    setEditValue(v.secret ? '' : v.value);
    setEditSecret(v.secret);
  };

  const saveEditVar = async (variableId: string) => {
    if (!selectedEnv) return;
    try {
      await environmentApi.updateVariable(selectedEnv.id, variableId, {
        key: editKey.trim() || undefined,
        value: editValue !== '' ? editValue : undefined,
        secret: editSecret,
      });
      setEditingVarId(null);
      await loadEnvs();
      setFeedback({ tone: 'success', message: 'Variable updated.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to save variable',
      });
    }
  };

  const interpolatedPreview = useMemo(() => {
    if (!selectedEnv) return sampleTemplate;
    return sampleTemplate.replace(/\{\{([a-zA-Z0-9_.-]+)\}\}/g, (match, varName: string) => {
      const found = selectedEnv.variables.find((v) => v.enabled && v.key === varName);
      if (!found) return match;
      return found.secret ? '[AES-256-GCM REDACTED]' : found.value;
    });
  }, [selectedEnv, sampleTemplate]);

  return (
    <div className="flex flex-col gap-gutter-lg max-w-[1440px] mx-auto">
      <section className="flex flex-wrap items-end justify-between gap-gutter-md border-b border-outline pb-gutter-lg">
        <div>
          <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">
            04 / ENVIRONMENTS &amp; SECRETS VAULT
          </span>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
            Environments &amp; AES-256-GCM Vault
          </h1>
          <p className="font-body text-body-md text-muted-taupe">
            Manage per-stage runtime variables. Secret values are encrypted at rest and never returned in plaintext.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-gutter-xs rounded-full bg-primary text-on-primary px-gutter-lg py-gutter-sm font-label text-label-lg hover:bg-crimson-scarlet transition-colors duration-pill-invert"
        >
          <Icon name="add" size={16} />
          <span>New Environment</span>
        </button>
      </section>

      {feedback && <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left Environment Selector Rail */}
        <aside className="lg:col-span-4 rounded-md bg-surface-container-low border border-outline p-gutter-md flex flex-col gap-gutter-sm">
          <span className="font-label text-label-sm uppercase text-muted-taupe">
            Workspace Environments ({envs.length})
          </span>

          {loading && envs.length === 0 ? (
            <p className="py-gutter-md font-mono text-mono-sm text-muted-taupe">Loading vault...</p>
          ) : envs.length === 0 ? (
            <p className="py-gutter-md font-body text-body-md text-muted-taupe">
              No environments yet. Create Development, Staging, or Production stages.
            </p>
          ) : (
            envs.map((env) => {
              const active = env.id === selectedId;
              return (
                <div
                  key={env.id}
                  className={`rounded-md border p-gutter-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface-container-lowest border-apricot-conduit shadow-sm'
                      : 'bg-surface/60 border-outline hover:bg-surface-container-lowest'
                  }`}
                  onClick={() => {
                    setSelectedId(env.id);
                    setActiveEnvironmentId(env.id);
                  }}
                >
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <div className="flex items-center gap-gutter-xs">
                        <span className="rounded-full bg-surface-container-low border border-outline-pill px-2 py-0.5 font-mono text-[10px] font-semibold">
                          {env.envType}
                        </span>
                        <span className="font-mono text-[11px] text-muted-taupe">
                          {env.variables.length} vars
                        </span>
                      </div>
                      <h3 className="mt-1 font-title text-title-md text-on-surface">{env.name}</h3>
                      {env.description && (
                        <p className="font-body text-body-md text-muted-taupe line-clamp-1">{env.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        title="Duplicate environment"
                        onClick={() => handleDuplicateEnv(env.id)}
                        className="p-1.5 rounded-sm text-muted-taupe hover:text-on-surface hover:bg-surface-container-low"
                      >
                        <Icon name="content_copy" size={14} />
                      </button>
                      <button
                        type="button"
                        title="Delete environment"
                        onClick={() => handleDeleteEnv(env.id, env.name)}
                        className="p-1.5 rounded-sm text-muted-taupe hover:text-crimson-scarlet hover:bg-crimson-tint/50"
                      >
                        <Icon name="delete" size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </aside>

        {/* Right Variable Matrix Table + Live Preview */}
        <section className="lg:col-span-8 flex flex-col gap-gutter-md">
          <div className="rounded-md bg-surface-container-lowest border border-outline p-gutter-lg flex flex-col gap-gutter-md">
            {selectedEnv ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline pb-gutter-sm">
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">{selectedEnv.name}</h2>
                    <span className="font-mono text-mono-sm text-muted-taupe">
                      Reference variables in requests using {'{{variable_key}}'}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-apricot-tint px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-apricot-conduit">
                    <Icon name="lock" size={13} />
                    <span>AES-256-GCM Active</span>
                  </span>
                </div>

                {/* Add Variable Form */}
                <form onSubmit={handleAddVariable} className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-center bg-surface-container-low p-gutter-sm rounded-sm border border-outline">
                  <input
                    type="text"
                    required
                    value={newVarKey}
                    onChange={(e) => setNewVarKey(e.target.value)}
                    placeholder="VARIABLE_KEY (e.g. base_url)"
                    className="sm:col-span-4 rounded-sm border border-outline bg-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                  <input
                    type={newVarSecret ? 'password' : 'text'}
                    value={newVarValue}
                    onChange={(e) => setNewVarValue(e.target.value)}
                    placeholder={newVarSecret ? 'Encrypted secret value...' : 'Plain value (e.g. https://api.dev)'}
                    className="sm:col-span-4 rounded-sm border border-outline bg-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                  <label className="sm:col-span-2 flex items-center gap-1.5 font-mono text-mono-sm text-on-surface px-1">
                    <input
                      type="checkbox"
                      checked={newVarSecret}
                      onChange={(e) => setNewVarSecret(e.target.checked)}
                      className="rounded text-crimson-scarlet focus:ring-0"
                    />
                    <span>Secret</span>
                  </label>
                  <button
                    type="submit"
                    className="sm:col-span-2 rounded-full bg-primary text-on-primary py-gutter-xs px-gutter-md font-label text-label-sm hover:bg-crimson-scarlet transition-colors"
                  >
                    + Add Var
                  </button>
                </form>

                {/* Variable Matrix Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-outline font-label text-label-sm uppercase text-muted-taupe">
                        <th className="py-gutter-sm pr-gutter-sm">On</th>
                        <th className="py-gutter-sm pr-gutter-sm">Key</th>
                        <th className="py-gutter-sm pr-gutter-sm">Value</th>
                        <th className="py-gutter-sm pr-gutter-sm">Protection</th>
                        <th className="py-gutter-sm text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline">
                      {selectedEnv.variables.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-gutter-lg text-center font-mono text-mono-sm text-muted-taupe">
                            No variables defined in {selectedEnv.name} yet.
                          </td>
                        </tr>
                      ) : (
                        selectedEnv.variables.map((v) => {
                          const isEditing = editingVarId === v.id;
                          return (
                            <tr key={v.id} className={!v.enabled ? 'opacity-55' : ''}>
                              <td className="py-gutter-sm pr-gutter-sm">
                                <input
                                  type="checkbox"
                                  checked={v.enabled}
                                  onChange={() => handleToggleVarEnabled(v)}
                                  aria-label={`Enable ${v.key}`}
                                  className="rounded text-status-up focus:ring-0"
                                />
                              </td>
                              <td className="py-gutter-sm pr-gutter-sm">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    value={editKey}
                                    onChange={(e) => setEditKey(e.target.value)}
                                    className="rounded-sm border border-outline px-2 py-0.5 font-mono text-mono-sm"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(`{{${v.key}}}`);
                                      setFeedback({ tone: 'info', message: `Copied {{${v.key}}}` });
                                    }}
                                    className="inline-flex items-center gap-1 rounded bg-apricot-tint px-2 py-0.5 font-mono text-mono-sm text-on-apricot-conduit hover:bg-apricot-conduit/40"
                                  >
                                    <span>{`{{${v.key}}}`}</span>
                                    <Icon name="content_copy" size={11} />
                                  </button>
                                )}
                              </td>
                              <td className="py-gutter-sm pr-gutter-sm font-mono text-mono-sm text-on-surface">
                                {isEditing ? (
                                  <input
                                    type={editSecret ? 'password' : 'text'}
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    placeholder={v.secret ? 'Enter new secret value to rotate' : 'Value'}
                                    className="w-full rounded-sm border border-outline px-2 py-0.5 font-mono text-mono-sm"
                                  />
                                ) : v.secret ? (
                                  <span className="text-muted-taupe tracking-widest">••••••••••••</span>
                                ) : (
                                  <span className="break-all">{v.value || '—'}</span>
                                )}
                              </td>
                              <td className="py-gutter-sm pr-gutter-sm">
                                {isEditing ? (
                                  <label className="inline-flex items-center gap-1 font-mono text-mono-sm">
                                    <input
                                      type="checkbox"
                                      checked={editSecret}
                                      onChange={(e) => setEditSecret(e.target.checked)}
                                    />
                                    <span>Secret</span>
                                  </label>
                                ) : v.secret ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-crimson-tint text-crimson-scarlet px-2 py-0.5 font-mono text-[11px] font-semibold">
                                    <Icon name="lock" size={11} /> AES-256-GCM Secret
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-surface-container-low border border-outline px-2 py-0.5 font-mono text-[11px] text-muted-taupe">
                                    Plaintext
                                  </span>
                                )}
                              </td>
                              <td className="py-gutter-sm text-right">
                                {isEditing ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => saveEditVar(v.id)}
                                      className="rounded-full bg-primary text-on-primary px-2.5 py-0.5 font-label text-label-sm"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingVarId(null)}
                                      className="rounded-full border border-outline px-2.5 py-0.5 font-label text-label-sm"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => startEditVar(v)}
                                      aria-label={`Edit ${v.key}`}
                                      className="p-1 text-muted-taupe hover:text-on-surface"
                                    >
                                      <Icon name="edit" size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await environmentApi.deleteVariable(selectedEnv.id, v.id);
                                        await loadEnvs();
                                      }}
                                      aria-label={`Delete ${v.key}`}
                                      className="p-1 text-muted-taupe hover:text-crimson-scarlet"
                                    >
                                      <Icon name="delete" size={14} />
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="py-gutter-xl text-center font-body text-body-md text-muted-taupe">
                Select or create an environment to manage variables.
              </p>
            )}
          </div>

          {/* Dark Terminal Interpolation Preview Bar (#181C22) */}
          <div className="rounded-md bg-surface-terminal text-on-surface-terminal p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-mono text-mono-sm text-apricot-conduit uppercase">
                LIVE INTERPOLATION PREVIEW
              </span>
              <input
                type="text"
                value={sampleTemplate}
                onChange={(e) => setSampleTemplate(e.target.value)}
                aria-label="Sample template URL"
                className="flex-1 min-w-[260px] rounded-sm bg-white/5 border border-white/15 px-gutter-sm py-1 font-mono text-mono-sm text-white focus:border-apricot-conduit focus:ring-0"
              />
            </div>
            <div className="rounded-sm bg-black/30 border border-white/10 px-gutter-md py-gutter-sm font-mono text-mono-md text-status-up break-all">
              → {interpolatedPreview}
            </div>
          </div>
        </section>
      </div>

      {/* Create Environment Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/35 backdrop-blur-xs flex items-center justify-center p-gutter-md"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-surface-container-lowest border border-outline p-gutter-lg shadow-xl flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline pb-gutter-sm">
              <h3 className="font-headline text-headline-md">Create Environment</h3>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <Icon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateEnv} className="flex flex-col gap-gutter-md">
              <input
                type="text"
                required
                value={newEnvName}
                onChange={(e) => setNewEnvName(e.target.value)}
                placeholder="Environment name (e.g. Production EU)"
                className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm text-body-md"
              />
              <select
                value={newEnvType}
                onChange={(e) => setNewEnvType(e.target.value as EnvironmentType)}
                className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-sm"
              >
                {ENV_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newEnvDesc}
                onChange={(e) => setNewEnvDesc(e.target.value)}
                placeholder="Optional description"
                className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm text-body-md"
              />
              <button type="submit" className="rounded-full bg-primary text-on-primary py-gutter-sm font-label text-label-lg">
                Create Environment
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
