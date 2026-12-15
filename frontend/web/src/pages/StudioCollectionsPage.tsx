import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { ToastBanner, type FeedbackState } from '../components/ToastBanner';
import { collectionApi, requestApi } from '../shared/api/api';
import { ApiClientError } from '../shared/api/httpClient';
import { useAuth } from '../shared/context/AuthContext';
import type {
  AssertionRule,
  AssertionType,
  AuthType,
  BodyType,
  CollectionDetail,
  CollectionFolderTree,
  CollectionSummary,
  ExecutionResponse,
  HttpMethod,
  KeyValueItem,
  RequestAuthConfig,
  SaveApiRequestPayload,
  SavedApiRequest,
} from '../shared/types/api';
import {
  formatBytes,
  httpStatusBadgeClass,
  methodBadgeStyle,
  splitInterpolatedTokens,
} from '../shared/utils/formatters';

type ComposerTab = 'params' | 'headers' | 'body' | 'auth' | 'assertions';
type InspectorTab = 'body' | 'headers' | 'assertions';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const BODY_TYPES: BodyType[] = ['NONE', 'JSON', 'TEXT', 'XML', 'FORM_URLENCODED', 'MULTIPART'];
const AUTH_TYPES: AuthType[] = ['NONE', 'BEARER', 'BASIC', 'API_KEY', 'CUSTOM_HEADER'];
const ASSERTION_TYPES: AssertionType[] = [
  'STATUS_CODE',
  'RESPONSE_TIME_MAX_MS',
  'HEADER_EXISTS',
  'HEADER_EQUALS',
  'JSON_PATH_EQUALS',
  'BODY_CONTAINS',
];

function prettyFormatJson(raw: string | null): string {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function StudioCollectionsPage({ collectionsFocus = false }: { collectionsFocus?: boolean }) {
  const { activeWorkspaceId, activeEnvironmentId, setActiveEnvironmentId, environments } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(
    () => searchParams.get('collectionId'),
  );
  const [collectionDetail, setCollectionDetail] = useState<CollectionDetail | null>(null);
  const [uncollectedRequests, setUncollectedRequests] = useState<SavedApiRequest[]>([]);
  const [drawerFilter, setDrawerFilter] = useState('');

  // Composer state
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [requestName, setRequestName] = useState('Untitled API Probe');
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [url, setUrl] = useState('https://httpbin.org/get');
  const [bodyType, setBodyType] = useState<BodyType>('NONE');
  const [rawBody, setRawBody] = useState('{\n  "service": "reqnox"\n}');
  const [authType, setAuthType] = useState<AuthType>('NONE');
  const [authConfig, setAuthConfig] = useState<RequestAuthConfig>({});
  const [timeoutMs, setTimeoutMs] = useState(10000);
  const [followRedirects, setFollowRedirects] = useState(true);
  const [paramsList, setParamsList] = useState<KeyValueItem[]>([]);
  const [headersList, setHeadersList] = useState<KeyValueItem[]>([
    { key: 'Accept', value: 'application/json', enabled: true },
  ]);
  const [assertions, setAssertions] = useState<AssertionRule[]>([
    { assertionType: 'STATUS_CODE', expectedValue: '200', enabled: true },
  ]);

  const [composerTab, setComposerTab] = useState<ComposerTab>('params');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('body');

  const [executing, setExecuting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [executionResult, setExecutionResult] = useState<ExecutionResponse | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  // Modals
  const [showNewColModal, setShowNewColModal] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [showImportPostman, setShowImportPostman] = useState(false);
  const [postmanJsonText, setPostmanJsonText] = useState('');
  const [showCurlModal, setShowCurlModal] = useState(false);
  const [curlCommandText, setCurlCommandText] = useState('');
  const [newFolderName, setNewFolderName] = useState('');

  const loadCollections = useCallback(async () => {
    try {
      const [colPage, reqPage] = await Promise.all([
        collectionApi.list({ workspaceId: activeWorkspaceId, search: drawerFilter || undefined, page: 0, size: 50 }),
        requestApi.list({ workspaceId: activeWorkspaceId, search: drawerFilter || undefined, page: 0, size: 50 }),
      ]);
      setCollections(colPage.items);
      setUncollectedRequests(reqPage.items.filter((r) => !r.collectionId));

      if (!selectedCollectionId && colPage.items.length > 0) {
        setSelectedCollectionId(colPage.items[0].id);
      } else if (selectedCollectionId && !colPage.items.some((c) => c.id === selectedCollectionId)) {
        setSelectedCollectionId(colPage.items[0]?.id ?? null);
      }
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to load collections',
      });
    }
  }, [activeWorkspaceId, drawerFilter, selectedCollectionId]);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  const loadCollectionTree = useCallback(async () => {
    if (!selectedCollectionId) {
      setCollectionDetail(null);
      return;
    }
    try {
      const detail = await collectionApi.getDetail(selectedCollectionId);
      setCollectionDetail(detail);
    } catch {
      setCollectionDetail(null);
    }
  }, [selectedCollectionId]);

  useEffect(() => {
    loadCollectionTree();
  }, [loadCollectionTree]);

  // Preload replay from query params (?requestId=... or ?replayMethod=...&replayUrl=...)
  useEffect(() => {
    const reqId = searchParams.get('requestId');
    if (reqId) {
      requestApi
        .get(reqId)
        .then((saved) => loadSavedRequestIntoComposer(saved))
        .catch(() => null);
      return;
    }
    const replayUrl = searchParams.get('replayUrl');
    const replayMethod = searchParams.get('replayMethod') as HttpMethod | null;
    if (replayUrl) {
      setActiveRequestId(null);
      setUrl(replayUrl);
      if (replayMethod && HTTP_METHODS.includes(replayMethod)) {
        setMethod(replayMethod);
      }
    }
  }, [searchParams]);

  const loadSavedRequestIntoComposer = (req: SavedApiRequest) => {
    setActiveRequestId(req.id);
    setRequestName(req.name);
    setMethod(req.method);
    setUrl(req.url);
    setBodyType(req.bodyType || 'NONE');
    setRawBody(req.rawBody || '');
    setAuthType(req.authType || 'NONE');
    setAuthConfig(req.authConfig || {});
    setTimeoutMs(req.timeoutMs || 10000);
    setFollowRedirects(req.followRedirects ?? true);
    setParamsList(req.parameters || []);
    setHeadersList(req.headers || []);
    setAssertions(req.assertions || []);
    setFeedback({ tone: 'info', message: `Loaded "${req.name}" into composer.` });
  };

  const resetToNewRequest = () => {
    setActiveRequestId(null);
    setRequestName('New API Request');
    setMethod('GET');
    setUrl('https://httpbin.org/get');
    setBodyType('NONE');
    setRawBody('');
    setAuthType('NONE');
    setAuthConfig({});
    setParamsList([]);
    setHeadersList([{ key: 'Accept', value: 'application/json', enabled: true }]);
    setAssertions([{ assertionType: 'STATUS_CODE', expectedValue: '200', enabled: true }]);
    setExecutionResult(null);
  };

  const buildPayload = (): SaveApiRequestPayload => ({
    workspaceId: activeWorkspaceId,
    collectionId: selectedCollectionId || undefined,
    name: requestName.trim() || 'Untitled Request',
    method,
    url: url.trim(),
    bodyType,
    rawBody: bodyType === 'NONE' ? undefined : rawBody,
    authType,
    authConfig: authType === 'NONE' ? undefined : authConfig,
    timeoutMs,
    followRedirects,
    headers: headersList.filter((h) => h.key.trim().length > 0),
    parameters: paramsList.filter((p) => p.key.trim().length > 0),
    assertions: assertions.filter((a) => a.assertionType),
  });

  const handleSaveRequest = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const payload = buildPayload();
      const saved = activeRequestId
        ? await requestApi.update(activeRequestId, payload)
        : await requestApi.create(payload);
      setActiveRequestId(saved.id);
      setFeedback({ tone: 'success', message: `Saved "${saved.name}".` });
      loadCollections();
      loadCollectionTree();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to save request',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExecute = async () => {
    setExecuting(true);
    setFeedback(null);
    try {
      const result = await requestApi.executeAdHoc({
        workspaceId: activeWorkspaceId,
        environmentId: activeEnvironmentId,
        requestName: requestName.trim() || undefined,
        method,
        url: url.trim(),
        bodyType,
        rawBody: bodyType === 'NONE' ? undefined : rawBody,
        authType,
        authConfig: authType === 'NONE' ? undefined : (authConfig as Record<string, unknown>),
        timeoutMs,
        followRedirects,
        captureResponseBody: true,
        headers: headersList.filter((h) => h.key.trim().length > 0),
        parameters: paramsList.filter((p) => p.key.trim().length > 0),
        assertions: assertions.filter((a) => a.enabled !== false),
      });
      setExecutionResult(result);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Request execution failed',
      });
    } finally {
      setExecuting(false);
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    try {
      const created = await collectionApi.create({
        workspaceId: activeWorkspaceId,
        name: newColName.trim(),
        description: newColDesc.trim() || undefined,
      });
      setNewColName('');
      setNewColDesc('');
      setShowNewColModal(false);
      setSelectedCollectionId(created.id);
      setFeedback({ tone: 'success', message: `Collection "${created.name}" created.` });
      loadCollections();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Failed to create collection',
      });
    }
  };

  const handleImportPostman = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(postmanJsonText);
      const imported = await collectionApi.importPostman({
        workspaceId: activeWorkspaceId,
        collectionJson: parsed,
      });
      setShowImportPostman(false);
      setPostmanJsonText('');
      setSelectedCollectionId(imported.id);
      setFeedback({ tone: 'success', message: `Imported Postman collection "${imported.name}".` });
      loadCollections();
      loadCollectionTree();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Invalid Postman Collection v2.1 JSON',
      });
    }
  };

  const handleExportCollection = async (id: string, name: string) => {
    try {
      const data = await collectionApi.exportJson(id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `${name.toLowerCase().replace(/\s+/g, '-')}.postman_collection.json`;
      a.click();
      URL.revokeObjectURL(href);
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Export failed',
      });
    }
  };

  const handleImportCurl = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = (await requestApi.importCurl({
        curlCommand: curlCommandText,
        workspaceId: activeWorkspaceId,
        save: false,
      })) as SaveApiRequestPayload;
      setMethod(parsed.method);
      setUrl(parsed.url);
      setRequestName(parsed.name || 'Imported cURL Request');
      setBodyType(parsed.bodyType || 'NONE');
      setRawBody(parsed.rawBody || '');
      setHeadersList(parsed.headers || []);
      setParamsList(parsed.parameters || []);
      setAuthType(parsed.authType || 'NONE');
      setAuthConfig(parsed.authConfig || {});
      setShowCurlModal(false);
      setCurlCommandText('');
      setFeedback({ tone: 'success', message: 'Parsed cURL command safely into composer.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Could not parse cURL command',
      });
    }
  };

  const handleCreateFolder = async () => {
    if (!selectedCollectionId || !newFolderName.trim()) return;
    try {
      await collectionApi.createFolder(selectedCollectionId, { name: newFolderName.trim() });
      setNewFolderName('');
      loadCollectionTree();
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof ApiClientError ? err.message : 'Could not create folder',
      });
    }
  };

  const urlTokens = useMemo(() => splitInterpolatedTokens(url), [url]);

  const renderFolderNode = (folder: CollectionFolderTree, depth = 0) => (
    <div key={folder.id} className="pl-gutter-sm border-l border-outline ml-gutter-xs flex flex-col gap-gutter-xs">
      <div className="flex items-center justify-between py-0.5 text-body-md font-medium text-on-surface">
        <span className="flex items-center gap-gutter-xs truncate">
          <Icon name="folder_open" size={14} className="text-apricot-conduit" />
          <span className="truncate">{folder.name}</span>
        </span>
        <span className="font-mono text-[11px] text-muted-taupe">{folder.requests.length}</span>
      </div>
      {folder.requests.map((req) => (
        <button
          key={req.id}
          type="button"
          onClick={() => loadSavedRequestIntoComposer(req)}
          className={`flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-sm text-left text-body-md ${
            activeRequestId === req.id
              ? 'bg-apricot-tint/60 text-on-surface font-semibold'
              : 'hover:bg-surface-container-lowest text-on-surface'
          }`}
          style={{ marginLeft: depth * 4 }}
        >
          <span className={`rounded px-1 py-0.5 font-mono text-[10px] border ${methodBadgeStyle(req.method)}`}>
            {req.method}
          </span>
          <span className="truncate">{req.name}</span>
        </button>
      ))}
      {folder.folders.map((sub) => renderFolderNode(sub, depth + 1))}
    </div>
  );

  return (
    <div className="flex flex-col gap-gutter-md max-w-[1520px] mx-auto">
      {/* Page Index Bar */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline pb-gutter-md">
        <div>
          <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">
            {collectionsFocus ? '03 / COLLECTIONS VAULT' : '02 / API STUDIO & COLLECTIONS'}
          </span>
          <h1 className="font-headline text-headline-lg text-on-surface">
            {collectionsFocus ? 'API Collections & Request Tree' : 'API Studio & Request Workbench'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <select
            aria-label="Execution environment"
            value={activeEnvironmentId || ''}
            onChange={(e) => setActiveEnvironmentId(e.target.value || undefined)}
            className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
          >
            <option value="">No Environment</option>
            {environments.map((env) => (
              <option key={env.id} value={env.id}>
                Env: {env.name} ({env.envType})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={resetToNewRequest}
            className="inline-flex items-center gap-gutter-xs rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-lg hover:border-primary"
          >
            <Icon name="add" size={15} />
            <span>New Request</span>
          </button>
        </div>
      </div>

      {feedback && <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start">
        {/* Left 280px Collections Drawer */}
        <aside className="lg:col-span-3 rounded-md bg-surface-container-low border border-outline p-gutter-md flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-xs">
            <span className="font-label text-label-sm uppercase text-muted-taupe">Collections</span>
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => setShowNewColModal(true)}
                className="rounded-full bg-primary text-on-primary px-gutter-sm py-0.5 font-label text-label-sm hover:bg-primary-hover"
              >
                + New
              </button>
              <button
                type="button"
                onClick={() => setShowImportPostman(true)}
                className="rounded-full border border-outline-pill bg-surface-container-lowest px-gutter-sm py-0.5 font-label text-label-sm hover:border-primary"
              >
                Import v2.1
              </button>
            </div>
          </div>

          <input
            type="text"
            value={drawerFilter}
            onChange={(e) => setDrawerFilter(e.target.value)}
            placeholder="Filter collections & requests..."
            className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs text-body-md focus:border-primary focus:ring-0"
          />

          <div className="flex flex-col gap-gutter-sm max-h-[540px] overflow-y-auto editorial-scrollbar">
            {collections.map((col) => {
              const isSelected = col.id === selectedCollectionId;
              return (
                <div
                  key={col.id}
                  className={`rounded-sm border p-gutter-sm transition-colors ${
                    isSelected ? 'bg-surface-container-lowest border-apricot-conduit' : 'border-outline bg-surface/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedCollectionId(col.id)}
                      className="flex items-center gap-gutter-xs font-title text-title-sm text-on-surface text-left truncate flex-1"
                    >
                      <Icon name="folder_open" size={15} className={isSelected ? 'text-crimson-scarlet' : 'text-muted-taupe'} />
                      <span className="truncate">{col.name}</span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Export Postman v2.1 JSON"
                        onClick={() => handleExportCollection(col.id, col.name)}
                        className="p-1 text-muted-taupe hover:text-on-surface"
                      >
                        <Icon name="download" size={13} />
                      </button>
                      <button
                        type="button"
                        title="Duplicate collection"
                        onClick={async () => {
                          await collectionApi.duplicate(col.id);
                          loadCollections();
                        }}
                        className="p-1 text-muted-taupe hover:text-on-surface"
                      >
                        <Icon name="content_copy" size={13} />
                      </button>
                      <button
                        type="button"
                        title="Delete collection"
                        onClick={async () => {
                          await collectionApi.delete(col.id);
                          loadCollections();
                        }}
                        className="p-1 text-muted-taupe hover:text-crimson-scarlet"
                      >
                        <Icon name="delete" size={13} />
                      </button>
                    </div>
                  </div>

                  {isSelected && collectionDetail && (
                    <div className="mt-gutter-sm pt-gutter-sm border-t border-outline flex flex-col gap-gutter-xs">
                      <div className="flex items-center gap-gutter-xs mb-1">
                        <input
                          type="text"
                          value={newFolderName}
                          onChange={(e) => setNewFolderName(e.target.value)}
                          placeholder="New folder name..."
                          className="flex-1 rounded-sm border border-outline bg-surface-container-low px-2 py-0.5 text-[12px]"
                        />
                        <button
                          type="button"
                          onClick={handleCreateFolder}
                          className="rounded-sm bg-primary text-on-primary px-2 py-0.5 font-mono text-[11px]"
                        >
                          +Dir
                        </button>
                      </div>

                      {collectionDetail.folders.map((folder) => renderFolderNode(folder))}

                      {collectionDetail.requests.map((req) => (
                        <button
                          key={req.id}
                          type="button"
                          onClick={() => loadSavedRequestIntoComposer(req)}
                          className={`flex items-center justify-between gap-gutter-xs px-gutter-sm py-1 rounded-sm text-left text-body-md ${
                            activeRequestId === req.id
                              ? 'bg-apricot-tint/60 text-on-surface font-semibold'
                              : 'hover:bg-surface-container-low text-on-surface'
                          }`}
                        >
                          <span className="flex items-center gap-gutter-xs min-w-0">
                            <span className={`rounded px-1 py-0.5 font-mono text-[10px] border ${methodBadgeStyle(req.method)}`}>
                              {req.method}
                            </span>
                            <span className="truncate">{req.name}</span>
                          </span>
                        </button>
                      ))}

                      {collectionDetail.folders.length === 0 && collectionDetail.requests.length === 0 && (
                        <span className="font-mono text-mono-sm text-muted-taupe">Empty collection. Save a request here.</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {uncollectedRequests.length > 0 && (
              <div className="pt-gutter-sm border-t border-outline flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm uppercase text-muted-taupe">Saved Standalone</span>
                {uncollectedRequests.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => loadSavedRequestIntoComposer(req)}
                    className={`flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-sm text-left text-body-md ${
                      activeRequestId === req.id
                        ? 'bg-apricot-tint/60 font-semibold'
                        : 'hover:bg-surface-container-lowest'
                    }`}
                  >
                    <span className={`rounded px-1 py-0.5 font-mono text-[10px] border ${methodBadgeStyle(req.method)}`}>
                      {req.method}
                    </span>
                    <span className="truncate">{req.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right Main Studio Workbench */}
        <section className="lg:col-span-9 flex flex-col gap-gutter-md min-w-0">
          {/* Request Title & Composer URL Bar */}
          <div className="rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <input
                type="text"
                aria-label="Request name"
                value={requestName}
                onChange={(e) => setRequestName(e.target.value)}
                className="flex-1 min-w-[200px] border-none bg-transparent font-title text-title-md text-on-surface p-0 focus:ring-0"
              />
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setShowCurlModal(true)}
                  className="inline-flex items-center gap-gutter-xs rounded-full border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-sm hover:border-primary"
                >
                  <Icon name="terminal" size={14} />
                  <span>Import cURL</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveRequest}
                  className="inline-flex items-center gap-gutter-xs rounded-full border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-sm hover:bg-surface-container-low"
                >
                  <span>{saving ? 'Saving...' : activeRequestId ? 'Update Saved' : 'Save Request'}</span>
                </button>
                {activeRequestId && (
                  <button
                    type="button"
                    onClick={async () => {
                      await requestApi.delete(activeRequestId);
                      resetToNewRequest();
                      loadCollections();
                      loadCollectionTree();
                      setFeedback({ tone: 'info', message: 'Saved request deleted.' });
                    }}
                    className="inline-flex items-center gap-gutter-xs rounded-full border border-crimson-scarlet/30 bg-crimson-tint px-gutter-md py-gutter-xs font-label text-label-sm text-crimson-scarlet hover:bg-crimson-scarlet hover:text-on-crimson-scarlet"
                  >
                    <Icon name="delete" size={14} />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch gap-gutter-sm">
              <select
                aria-label="HTTP Method"
                value={method}
                onChange={(e) => setMethod(e.target.value as HttpMethod)}
                className="sm:w-32 rounded-full bg-surface-container-low border border-outline-pill px-gutter-md py-gutter-sm font-mono text-mono-md font-semibold text-on-surface focus:border-primary focus:ring-0"
              >
                {HTTP_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <input
                type="text"
                aria-label="Target request URL"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://api.example.com/v1/health or {{base_url}}/users"
                className="flex-1 rounded-full bg-surface-container-low border border-outline-pill px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface focus:border-primary focus:ring-0"
              />

              <button
                type="button"
                disabled={executing || !url.trim()}
                onClick={handleExecute}
                className="inline-flex items-center justify-center gap-gutter-xs rounded-full bg-primary text-on-primary px-gutter-lg py-gutter-sm font-label text-label-lg hover:bg-crimson-scarlet transition-colors duration-pill-invert disabled:opacity-60"
              >
                <Icon name="send" size={15} />
                <span>{executing ? 'Executing...' : 'Execute'}</span>
              </button>
            </div>

            {/* Interpolated variable highlight strip */}
            {urlTokens.some((t) => t.isVar) && (
              <div className="flex flex-wrap items-center gap-1 font-mono text-mono-sm bg-surface-container-low rounded-sm px-gutter-sm py-gutter-xs border border-outline">
                <span className="text-muted-taupe mr-1">URL TOKENS:</span>
                {urlTokens.map((tok, i) =>
                  tok.isVar ? (
                    <span key={i} className="rounded bg-apricot-tint px-1.5 py-0.5 text-on-apricot-conduit font-semibold">
                      {tok.text}
                    </span>
                  ) : (
                    <span key={i} className="text-on-surface">
                      {tok.text}
                    </span>
                  ),
                )}
              </div>
            )}
          </div>

          {/* Warm Apricot Conduit Trace */}
          <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-apricot-conduit to-transparent opacity-80" />

          {/* 50/50 Request Builder + Dark Terminal Response Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-md">
            {/* Request Configuration Card */}
            <article className="rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-xs border-b border-outline pb-gutter-sm">
                {(
                  [
                    { id: 'params', label: `Params (${paramsList.length})` },
                    { id: 'headers', label: `Headers (${headersList.length})` },
                    { id: 'body', label: 'Body' },
                    { id: 'auth', label: 'Auth' },
                    { id: 'assertions', label: `Assertions (${assertions.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setComposerTab(t.id)}
                    className={`rounded-full px-gutter-md py-1 font-label text-label-sm transition-colors ${
                      composerTab === t.id
                        ? 'bg-primary text-on-primary'
                        : 'text-muted-taupe hover:text-on-surface'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {composerTab === 'params' && (
                <KeyValueEditor
                  rows={paramsList}
                  onChange={setParamsList}
                  keyPlaceholder="query_param"
                  valuePlaceholder="value or {{env_var}}"
                  addLabel="+ Add Query Param"
                />
              )}

              {composerTab === 'headers' && (
                <KeyValueEditor
                  rows={headersList}
                  onChange={setHeadersList}
                  keyPlaceholder="Header-Name"
                  valuePlaceholder="Header Value"
                  addLabel="+ Add Header"
                />
              )}

              {composerTab === 'body' && (
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap gap-gutter-xs">
                    {BODY_TYPES.map((bt) => (
                      <button
                        key={bt}
                        type="button"
                        onClick={() => setBodyType(bt)}
                        className={`rounded-full border px-gutter-sm py-0.5 font-mono text-[11px] ${
                          bodyType === bt
                            ? 'bg-primary text-on-primary border-primary'
                            : 'border-outline-pill text-muted-taupe'
                        }`}
                      >
                        {bt}
                      </button>
                    ))}
                  </div>
                  {bodyType !== 'NONE' ? (
                    <textarea
                      rows={10}
                      value={rawBody}
                      onChange={(e) => setRawBody(e.target.value)}
                      className="rounded-sm bg-surface-container-low border border-outline p-gutter-sm font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                    />
                  ) : (
                    <p className="py-gutter-lg text-center font-mono text-mono-sm text-muted-taupe">
                      No request payload attached for {method}.
                    </p>
                  )}
                </div>
              )}

              {composerTab === 'auth' && (
                <div className="flex flex-col gap-gutter-sm">
                  <select
                    value={authType}
                    onChange={(e) => setAuthType(e.target.value as AuthType)}
                    className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  >
                    {AUTH_TYPES.map((at) => (
                      <option key={at} value={at}>
                        Auth Type: {at}
                      </option>
                    ))}
                  </select>

                  {authType === 'BEARER' && (
                    <input
                      type="text"
                      value={authConfig.token || ''}
                      onChange={(e) => setAuthConfig({ ...authConfig, token: e.target.value })}
                      placeholder="Bearer token or {{access_token}}"
                      className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                    />
                  )}

                  {authType === 'BASIC' && (
                    <div className="grid grid-cols-2 gap-gutter-sm">
                      <input
                        type="text"
                        value={authConfig.username || ''}
                        onChange={(e) => setAuthConfig({ ...authConfig, username: e.target.value })}
                        placeholder="Username"
                        className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                      />
                      <input
                        type="password"
                        value={authConfig.password || ''}
                        onChange={(e) => setAuthConfig({ ...authConfig, password: e.target.value })}
                        placeholder="Password"
                        className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                      />
                    </div>
                  )}

                  {authType === 'API_KEY' && (
                    <div className="grid grid-cols-3 gap-gutter-xs">
                      <input
                        type="text"
                        value={authConfig.keyName || ''}
                        onChange={(e) => setAuthConfig({ ...authConfig, keyName: e.target.value })}
                        placeholder="X-API-Key"
                        className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                      />
                      <input
                        type="text"
                        value={authConfig.keyValue || ''}
                        onChange={(e) => setAuthConfig({ ...authConfig, keyValue: e.target.value })}
                        placeholder="{{api_key}}"
                        className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                      />
                      <select
                        value={authConfig.addTo || 'HEADER'}
                        onChange={(e) => setAuthConfig({ ...authConfig, addTo: e.target.value })}
                        className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                      >
                        <option value="HEADER">HEADER</option>
                        <option value="QUERY">QUERY</option>
                      </select>
                    </div>
                  )}

                  {authType === 'CUSTOM_HEADER' && (
                    <div className="grid grid-cols-2 gap-gutter-sm">
                      <input
                        type="text"
                        value={authConfig.headerName || ''}
                        onChange={(e) => setAuthConfig({ ...authConfig, headerName: e.target.value })}
                        placeholder="Header Name"
                        className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                      />
                      <input
                        type="text"
                        value={authConfig.headerValue || ''}
                        onChange={(e) => setAuthConfig({ ...authConfig, headerValue: e.target.value })}
                        placeholder="Header Value"
                        className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-outline">
                    <label className="flex flex-col gap-1 font-mono text-mono-sm text-muted-taupe">
                      <span>TIMEOUT (MS)</span>
                      <input
                        type="number"
                        min={500}
                        max={30000}
                        value={timeoutMs}
                        onChange={(e) => setTimeoutMs(Number(e.target.value))}
                        className="rounded-sm border border-outline bg-surface-container-low px-gutter-sm py-1 text-on-surface"
                      />
                    </label>
                    <label className="flex items-center gap-gutter-sm font-body text-body-md text-on-surface mt-4">
                      <input
                        type="checkbox"
                        checked={followRedirects}
                        onChange={(e) => setFollowRedirects(e.target.checked)}
                        className="rounded text-primary focus:ring-0"
                      />
                      <span>Follow redirects safely</span>
                    </label>
                  </div>
                </div>
              )}

              {composerTab === 'assertions' && (
                <div className="flex flex-col gap-gutter-sm">
                  {assertions.map((rule, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-gutter-xs items-center">
                      <select
                        value={rule.assertionType}
                        onChange={(e) => {
                          const next = [...assertions];
                          next[idx] = { ...rule, assertionType: e.target.value as AssertionType };
                          setAssertions(next);
                        }}
                        className="col-span-5 rounded-sm border border-outline bg-surface-container-low px-2 py-1 font-mono text-[11px]"
                      >
                        {ASSERTION_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={rule.target || ''}
                        onChange={(e) => {
                          const next = [...assertions];
                          next[idx] = { ...rule, target: e.target.value };
                          setAssertions(next);
                        }}
                        placeholder="target / $.path"
                        className="col-span-3 rounded-sm border border-outline bg-surface-container-low px-2 py-1 font-mono text-[11px]"
                      />
                      <input
                        type="text"
                        value={rule.expectedValue || ''}
                        onChange={(e) => {
                          const next = [...assertions];
                          next[idx] = { ...rule, expectedValue: e.target.value };
                          setAssertions(next);
                        }}
                        placeholder="expected"
                        className="col-span-3 rounded-sm border border-outline bg-surface-container-low px-2 py-1 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => setAssertions(assertions.filter((_, i) => i !== idx))}
                        className="col-span-1 text-muted-taupe hover:text-crimson-scarlet flex justify-center"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setAssertions([
                        ...assertions,
                        { assertionType: 'STATUS_CODE', expectedValue: '200', enabled: true },
                      ])
                    }
                    className="self-start font-label text-label-sm text-crimson-scarlet hover:underline"
                  >
                    + Add Assertion Rule
                  </button>
                </div>
              )}
            </article>

            {/* Dark Terminal Response Inspector (#181C22) */}
            <article className="rounded-md bg-surface-terminal text-on-surface-terminal p-gutter-md flex flex-col gap-gutter-md min-h-[380px]">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-white/10 pb-gutter-sm">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  {executionResult ? (
                    <>
                      <span
                        className={`rounded-full px-gutter-sm py-0.5 font-mono text-mono-sm font-semibold ${httpStatusBadgeClass(
                          executionResult.statusCode,
                        )}`}
                      >
                        {executionResult.statusCode ?? executionResult.errorCategory ?? 'ERROR'}
                      </span>
                      <span className="font-mono text-mono-sm text-apricot-conduit tabular-nums">
                        {executionResult.responseTimeMs} ms
                      </span>
                      <span className="font-mono text-mono-sm text-white/60 tabular-nums">
                        {formatBytes(executionResult.responseSizeBytes)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
                          executionResult.assertionsFailed === 0
                            ? 'bg-status-up/20 text-status-up'
                            : 'bg-crimson-scarlet/20 text-crimson-scarlet'
                        }`}
                      >
                        {executionResult.assertionsPassed}/
                        {executionResult.assertionsPassed + executionResult.assertionsFailed} Assertions
                      </span>
                    </>
                  ) : (
                    <span className="font-mono text-mono-sm text-white/60">RESPONSE TELEMETRY TERMINAL</span>
                  )}
                </div>

                {executionResult && (
                  <div className="flex items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(executionResult.responseBody || '');
                        setFeedback({ tone: 'info', message: 'Response body copied to clipboard.' });
                      }}
                      className="rounded-full border border-white/15 px-gutter-sm py-0.5 font-mono text-[11px] text-white/80 hover:border-apricot-conduit"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/monitors?create=1&name=${encodeURIComponent(requestName)}&method=${method}&url=${encodeURIComponent(url)}`,
                        )
                      }
                      className="rounded-full bg-apricot-conduit text-on-apricot-conduit px-gutter-sm py-0.5 font-label text-label-sm hover:opacity-90"
                    >
                      Create Monitor
                    </button>
                  </div>
                )}
              </div>

              {executionResult ? (
                <>
                  <div className="flex items-center gap-gutter-xs">
                    {(['body', 'headers', 'assertions'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setInspectorTab(tab)}
                        className={`rounded-full px-gutter-md py-0.5 font-mono text-[11px] uppercase ${
                          inspectorTab === tab
                            ? 'bg-white text-on-surface font-semibold'
                            : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>

                  {executionResult.errorMessage && (
                    <div className="rounded-sm bg-crimson-scarlet/20 border border-crimson-scarlet/40 px-gutter-sm py-gutter-xs font-mono text-mono-sm text-crimson-tint">
                      {executionResult.errorCategory}: {executionResult.errorMessage}
                    </div>
                  )}

                  {inspectorTab === 'body' && (
                    <pre className="flex-1 max-h-[340px] overflow-auto terminal-scrollbar font-mono text-mono-sm text-on-surface-terminal whitespace-pre-wrap break-all">
                      {prettyFormatJson(executionResult.responseBody) || '(No response body captured)'}
                    </pre>
                  )}

                  {inspectorTab === 'headers' && (
                    <div className="flex-1 max-h-[340px] overflow-auto terminal-scrollbar flex flex-col gap-1 font-mono text-mono-sm">
                      {Object.entries(executionResult.responseHeaders || {}).map(([k, v]) => (
                        <div key={k} className="grid grid-cols-12 gap-2 border-b border-white/10 py-1">
                          <span className="col-span-4 text-apricot-conduit truncate">{k}</span>
                          <span className="col-span-8 text-white/85 break-all">{v}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'assertions' && (
                    <div className="flex-1 max-h-[340px] overflow-auto terminal-scrollbar flex flex-col gap-gutter-xs">
                      {executionResult.assertions.length === 0 ? (
                        <p className="font-mono text-mono-sm text-white/60">No assertions configured.</p>
                      ) : (
                        executionResult.assertions.map((a, idx) => (
                          <div
                            key={idx}
                            className={`rounded-sm border p-gutter-sm font-mono text-mono-sm ${
                              a.passed
                                ? 'border-status-up/40 bg-status-up/10'
                                : 'border-crimson-scarlet/40 bg-crimson-scarlet/10'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold">
                                {a.assertionType} {a.target ? `(${a.target})` : ''}
                              </span>
                              <span className={a.passed ? 'text-status-up' : 'text-crimson-scarlet'}>
                                {a.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </div>
                            <p className="text-white/75 mt-1">
                              Expected: {a.expectedValue ?? '—'} · Actual: {a.actualValue ?? '—'}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-gutter-sm text-white/55">
                  <Icon name="terminal" size={28} />
                  <p className="font-mono text-mono-sm max-w-xs">
                    Click Execute to route your request through Reqnox&apos;s SSRF-protected HTTP probe engine.
                  </p>
                </div>
              )}
            </article>
          </div>
        </section>
      </div>

      {/* Create Collection Modal */}
      {showNewColModal && (
        <ModalDialog title="New API Collection" onClose={() => setShowNewColModal(false)}>
          <form onSubmit={handleCreateCollection} className="flex flex-col gap-gutter-md">
            <input
              type="text"
              required
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="Collection name (e.g. Core Billing API)"
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm text-body-md"
            />
            <textarea
              rows={3}
              value={newColDesc}
              onChange={(e) => setNewColDesc(e.target.value)}
              placeholder="Optional description"
              className="rounded-sm border border-outline bg-surface-container-low px-gutter-md py-gutter-sm text-body-md"
            />
            <button type="submit" className="rounded-full bg-primary text-on-primary py-gutter-sm font-label text-label-lg">
              Create Collection
            </button>
          </form>
        </ModalDialog>
      )}

      {/* Postman v2.1 Import Modal */}
      {showImportPostman && (
        <ModalDialog title="Import Postman Collection v2.1 JSON" onClose={() => setShowImportPostman(false)}>
          <form onSubmit={handleImportPostman} className="flex flex-col gap-gutter-md">
            <textarea
              rows={8}
              required
              value={postmanJsonText}
              onChange={(e) => setPostmanJsonText(e.target.value)}
              placeholder='Paste Postman Collection v2.1 JSON {"info": {...}, "item": [...] }'
              className="rounded-sm border border-outline bg-surface-container-low p-gutter-sm font-mono text-mono-sm"
            />
            <button type="submit" className="rounded-full bg-primary text-on-primary py-gutter-sm font-label text-label-lg">
              Import Collection
            </button>
          </form>
        </ModalDialog>
      )}

      {/* cURL Import Modal */}
      {showCurlModal && (
        <ModalDialog title="Import cURL Command Safely" onClose={() => setShowCurlModal(false)}>
          <form onSubmit={handleImportCurl} className="flex flex-col gap-gutter-md">
            <textarea
              rows={5}
              required
              value={curlCommandText}
              onChange={(e) => setCurlCommandText(e.target.value)}
              placeholder={`curl -X POST https://httpbin.org/post -H "Content-Type: application/json" -d '{"hello":"world"}'`}
              className="rounded-sm border border-outline bg-surface-container-low p-gutter-sm font-mono text-mono-sm"
            />
            <button type="submit" className="rounded-full bg-primary text-on-primary py-gutter-sm font-label text-label-lg">
              Parse into Composer
            </button>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}

function KeyValueEditor({
  rows,
  onChange,
  keyPlaceholder,
  valuePlaceholder,
  addLabel,
}: {
  rows: KeyValueItem[];
  onChange: (next: KeyValueItem[]) => void;
  keyPlaceholder: string;
  valuePlaceholder: string;
  addLabel: string;
}) {
  return (
    <div className="flex flex-col gap-gutter-xs">
      {rows.map((row, idx) => (
        <div key={idx} className="grid grid-cols-12 gap-gutter-xs items-center">
          <input
            type="checkbox"
            checked={row.enabled !== false}
            onChange={(e) => {
              const next = [...rows];
              next[idx] = { ...row, enabled: e.target.checked };
              onChange(next);
            }}
            className="col-span-1 rounded text-primary focus:ring-0"
          />
          <input
            type="text"
            value={row.key}
            onChange={(e) => {
              const next = [...rows];
              next[idx] = { ...row, key: e.target.value };
              onChange(next);
            }}
            placeholder={keyPlaceholder}
            className="col-span-5 rounded-sm border border-outline bg-surface-container-low px-2 py-1 font-mono text-mono-sm"
          />
          <input
            type="text"
            value={row.value}
            onChange={(e) => {
              const next = [...rows];
              next[idx] = { ...row, value: e.target.value };
              onChange(next);
            }}
            placeholder={valuePlaceholder}
            className="col-span-5 rounded-sm border border-outline bg-surface-container-low px-2 py-1 font-mono text-mono-sm"
          />
          <button
            type="button"
            onClick={() => onChange(rows.filter((_, i) => i !== idx))}
            className="col-span-1 text-muted-taupe hover:text-crimson-scarlet flex justify-center"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...rows, { key: '', value: '', enabled: true }])}
        className="self-start mt-1 font-label text-label-sm text-crimson-scarlet hover:underline"
      >
        {addLabel}
      </button>
    </div>
  );
}

function ModalDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/35 backdrop-blur-xs flex items-center justify-center p-gutter-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg bg-surface-container-lowest border border-outline p-gutter-lg shadow-xl flex flex-col gap-gutter-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-outline pb-gutter-sm">
          <h3 className="font-headline text-headline-md text-on-surface">{title}</h3>
          <button type="button" onClick={onClose} className="text-muted-taupe hover:text-on-surface">
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
