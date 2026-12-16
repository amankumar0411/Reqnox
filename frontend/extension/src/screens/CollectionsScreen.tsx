import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { useExtension } from '../shared/state/ExtensionContext';
import type { ApiRequestResponse, CollectionFolderTreeDto } from '../shared/types/api';
import { methodBadgeClass, methodShortLabel } from '../shared/utils/urlRouting';

function filterRequests(requests: ApiRequestResponse[], q: string): ApiRequestResponse[] {
  if (!q) return requests;
  return requests.filter(
    (r) =>
      r.name.toLowerCase().includes(q) ||
      r.method.toLowerCase().includes(q) ||
      r.url.toLowerCase().includes(q)
  );
}

function countFolderRequests(folder: CollectionFolderTreeDto): number {
  return (
    folder.requests.length +
    folder.folders.reduce((sum, child) => sum + countFolderRequests(child), 0)
  );
}

const RequestRow: React.FC<{
  req: ApiRequestResponse;
  onLoad: (req: ApiRequestResponse) => void;
  onRun: (req: ApiRequestResponse) => void;
}> = ({ req, onLoad, onRun }) => (
  <div className="p-2 flex items-center justify-between gap-2">
    <div className="flex items-start gap-2 min-w-0">
      <span
        className={`font-mono text-eyebrow-mono px-1.5 py-0.5 rounded-sm shrink-0 ${methodBadgeClass(
          req.method
        )}`}
      >
        {methodShortLabel(req.method)}
      </span>
      <div className="min-w-0">
        <div className="font-label text-label-md text-on-surface truncate">{req.name}</div>
        <div className="font-mono text-mono-sm text-muted-taupe truncate">{req.url}</div>
      </div>
    </div>
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => onLoad(req)}
        className="rounded-full bg-surface-container-lowest hover:bg-surface border border-outline-pill px-2 py-0.5 font-label text-label-sm text-on-surface transition-colors"
      >
        Load
      </button>
      <button
        type="button"
        onClick={() => onRun(req)}
        className="rounded-full bg-primary hover:bg-crimson-scarlet px-2 py-0.5 font-label text-label-sm text-on-primary transition-colors"
      >
        Run
      </button>
    </div>
  </div>
);

const FolderTreeSection: React.FC<{
  folder: CollectionFolderTreeDto;
  query: string;
  onLoad: (req: ApiRequestResponse) => void;
  onRun: (req: ApiRequestResponse) => void;
}> = ({ folder, query, onLoad, onRun }) => {
  const [open, setOpen] = useState(true);
  const matchingRequests = useMemo(
    () => filterRequests(folder.requests, query),
    [folder.requests, query]
  );
  const folderMatches = folder.name.toLowerCase().includes(query);
  const visibleRequests = folderMatches ? folder.requests : matchingRequests;

  return (
    <div className="pl-2.5 ml-2 border-l border-outline flex flex-col gap-1.5 mt-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 text-muted-taupe hover:text-on-surface text-left"
      >
        <Icon name="subdirectory_arrow_right" className="w-3.5 h-3.5" />
        <span className="font-label text-label-sm text-on-surface truncate">{folder.name}</span>
      </button>

      {open && (
        <>
          {visibleRequests.length > 0 && (
            <div className="flex flex-col divide-y divide-outline border border-outline rounded bg-surface-container-low">
              {visibleRequests.map((req) => (
                <RequestRow key={req.id} req={req} onLoad={onLoad} onRun={onRun} />
              ))}
            </div>
          )}

          {folder.folders.map((sub) => (
            <FolderTreeSection
              key={sub.id}
              folder={sub}
              query={query}
              onLoad={onLoad}
              onRun={onRun}
            />
          ))}
        </>
      )}
    </div>
  );
};

interface CollectionsScreenProps {
  onOpenRunner?: () => void;
}

export const CollectionsScreen: React.FC<CollectionsScreenProps> = ({ onOpenRunner }) => {
  const {
    collections,
    collectionDetails,
    rootRequests,
    loadCollectionDetail,
    createCollection,
    deleteCollection,
    importPostmanCollection,
    exportCollection,
    searchWorkspaceRequests,
    openSavedRequestInRunner,
    executeCurrentDraft,
    syncing,
    syncAll,
  } = useExtension();

  const [search, setSearch] = useState('');
  const [searchHits, setSearchHits] = useState<ApiRequestResponse[] | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loadingCol, setLoadingCol] = useState<Record<string, boolean>>({});
  const [sheetMode, setSheetMode] = useState<'none' | 'new' | 'import'>('none');
  const [newName, setNewName] = useState('');
  const [importJsonText, setImportJsonText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedQuery = search.trim().toLowerCase();

  useEffect(() => {
    if (!normalizedQuery) {
      setSearchHits(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void searchWorkspaceRequests(normalizedQuery)
        .then(setSearchHits)
        .catch(() => setSearchHits(null));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [normalizedQuery, searchWorkspaceRequests]);

  const filteredCollections = useMemo(() => {
    if (!normalizedQuery) return collections;
    return collections.filter((c) => {
      if (c.name.toLowerCase().includes(normalizedQuery)) return true;
      const detail = collectionDetails[c.id];
      if (detail) {
        const hasReq = detail.requests.some(
          (r) =>
            r.name.toLowerCase().includes(normalizedQuery) ||
            r.url.toLowerCase().includes(normalizedQuery) ||
            r.method.toLowerCase().includes(normalizedQuery)
        );
        if (hasReq || detail.folders.some((f) => f.name.toLowerCase().includes(normalizedQuery))) {
          return true;
        }
      }
      return Boolean(searchHits?.some((hit) => hit.collectionId === c.id));
    });
  }, [collections, collectionDetails, normalizedQuery, searchHits]);

  const filteredRootRequests = useMemo(
    () => filterRequests(rootRequests, normalizedQuery),
    [rootRequests, normalizedQuery]
  );

  const handleLoadRequest = async (req: ApiRequestResponse) => {
    await openSavedRequestInRunner(req, 'runner');
    onOpenRunner?.();
  };

  const handleRunRequest = async (req: ApiRequestResponse) => {
    await openSavedRequestInRunner(req, 'runner');
    onOpenRunner?.();
    await executeCurrentDraft();
  };

  const toggleCollection = async (collectionId: string) => {
    const nextOpen = !expanded[collectionId];
    setExpanded((prev) => ({ ...prev, [collectionId]: nextOpen }));
    if (nextOpen && !collectionDetails[collectionId]) {
      setLoadingCol((prev) => ({ ...prev, [collectionId]: true }));
      setError(null);
      try {
        await loadCollectionDetail(collectionId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load collection endpoints');
      } finally {
        setLoadingCol((prev) => ({ ...prev, [collectionId]: false }));
      }
    }
  };

  const handleCreateOrImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (sheetMode === 'new') {
        if (!newName.trim()) return;
        const created = await createCollection(newName.trim());
        setNewName('');
        setSheetMode('none');
        setExpanded((prev) => ({ ...prev, [created.id]: true }));
        await loadCollectionDetail(created.id);
      } else if (sheetMode === 'import') {
        const parsed = JSON.parse(importJsonText);
        const imported = await importPostmanCollection(parsed);
        setImportJsonText('');
        setSheetMode('none');
        setExpanded((prev) => ({ ...prev, [imported.id]: true }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (id: string, name: string) => {
    try {
      const json = await exportCollection(id);
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name.toLowerCase().replace(/\s+/g, '-')}.postman_collection.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    }
  };

  return (
    <main className="flex-1 p-3 flex flex-col gap-3 min-w-0">
      {/* 1. Editorial Header Row */}
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="font-mono text-eyebrow-mono uppercase text-crimson-scarlet tabular-nums">
              02
            </span>
            <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
              · COLLECTIONS VAULT
            </span>
          </div>
          <h1 className="font-headline text-headline-md text-on-surface">
            Collections &amp; Requests
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSheetMode((m) => (m === 'new' ? 'none' : 'new'))}
            className="inline-flex items-center justify-center rounded-full bg-primary hover:bg-primary-hover text-on-primary px-3 py-1.5 font-label text-label-sm transition-colors"
          >
            + New
          </button>
          <button
            type="button"
            onClick={() => setSheetMode((m) => (m === 'import' ? 'none' : 'import'))}
            className="inline-flex items-center justify-center rounded-full bg-surface-container-lowest hover:bg-surface-container-low text-on-surface border border-outline-pill px-2.5 py-1.5 font-label text-label-sm transition-colors"
          >
            Import v2.1
          </button>
        </div>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-sm bg-crimson-tint border border-crimson-scarlet/35 text-on-crimson-tint font-body text-body-sm">
          {error}
        </div>
      )}

      {/* 2. Search Pill Bar */}
      <div className="flex items-center gap-1.5">
        <label className="relative flex-1 min-w-0 flex items-center">
          <Icon name="search" className="w-4 h-4 text-muted-taupe absolute left-3 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter collections, folders, or URLs..."
            className="w-full rounded-full bg-surface-container-lowest border border-outline pl-9 pr-3 py-1.5 text-body-sm text-on-surface placeholder:text-muted-taupe focus:outline-none focus:border-apricot-conduit"
          />
        </label>
        <button
          type="button"
          onClick={() => void syncAll()}
          disabled={syncing}
          className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest hover:bg-surface-container-low border border-outline-pill px-2.5 py-1.5 font-label text-label-sm text-on-surface shrink-0"
        >
          <Icon name="sync" className="w-3.5 h-3.5 text-status-up" />
          <span>{syncing ? '...' : 'Sync'}</span>
        </button>
      </div>

      {/* Inline New Collection / Postman v2.1 Import Sheet */}
      {sheetMode !== 'none' && (
        <form
          onSubmit={(e) => void handleCreateOrImport(e)}
          className="bg-surface-container-lowest border border-outline border-t-2 border-t-apricot-conduit rounded-md p-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-eyebrow-mono uppercase text-crimson-scarlet">
              {sheetMode === 'new' ? 'NEW COLLECTION' : 'IMPORT POSTMAN v2.1'}
            </span>
            <button
              type="button"
              onClick={() => setSheetMode('none')}
              className="text-muted-taupe hover:text-on-surface"
            >
              <Icon name="close" className="w-4 h-4" />
            </button>
          </div>
          {sheetMode === 'new' ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Collection name (e.g. Core Billing API)"
                className="flex-1 min-w-0 rounded-full bg-surface-container-low border border-outline px-3 py-1.5 text-body-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-primary text-on-primary px-3 py-1.5 font-label text-label-sm"
              >
                {busy ? '...' : 'Create'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <textarea
                rows={4}
                required
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder='{"info": {"name": "..."}, "item": [...]}'
                className="w-full rounded-sm bg-surface-container-low border border-outline p-2 font-mono text-mono-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="self-end rounded-full bg-primary text-on-primary px-3 py-1.5 font-label text-label-sm"
              >
                {busy ? 'Importing...' : 'Import JSON'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* Search Hits Across Collapsed Collections */}
      {normalizedQuery && searchHits && searchHits.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
            MATCHING ENDPOINTS ({searchHits.length})
          </span>
          <div className="flex flex-col divide-y divide-outline border border-outline rounded-md bg-surface-container-lowest overflow-hidden">
            {searchHits.slice(0, 8).map((req) => (
              <RequestRow
                key={req.id}
                req={req}
                onLoad={(r) => void handleLoadRequest(r)}
                onRun={(r) => void handleRunRequest(r)}
              />
            ))}
          </div>
        </section>
      )}

      {/* 3. Collapsible Collection Tree Cards */}
      <div className="flex flex-col gap-2.5">
        {filteredCollections.length === 0 && filteredRootRequests.length === 0 ? (
          <div className="p-4 rounded-md bg-surface-container-lowest border border-outline text-center font-body text-body-sm text-muted-taupe">
            No collections match your filter. Create a collection or save a request from Runner.
          </div>
        ) : (
          filteredCollections.map((col) => {
            const isOpen = Boolean(expanded[col.id]);
            const detail = collectionDetails[col.id];
            const isLoading = Boolean(loadingCol[col.id]);
            const totalRequests = detail
              ? detail.requests.length +
                detail.folders.reduce((sum, f) => sum + countFolderRequests(f), 0)
              : null;

            return (
              <section
                key={col.id}
                className={`bg-surface-container-lowest border rounded-md p-3 flex flex-col gap-2.5 transition-colors ${
                  isOpen ? 'border-apricot-conduit' : 'border-outline'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleCollection(col.id)}
                    aria-expanded={isOpen}
                    className="flex items-center gap-2 min-w-0 text-left flex-1"
                  >
                    <Icon
                      name={isOpen ? 'folder_open' : 'folder'}
                      className={`w-4 h-4 shrink-0 ${
                        isOpen ? 'text-apricot-conduit' : 'text-muted-taupe'
                      }`}
                    />
                    <span className="font-title text-title-sm text-on-surface truncate">{col.name}</span>
                    <span className="font-mono text-eyebrow-mono px-1.5 py-0.5 rounded-full bg-surface-container-low border border-outline text-muted-taupe tabular-nums shrink-0">
                      {totalRequests !== null ? totalRequests : '•'}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleExport(col.id, col.name)}
                      aria-label={`Export ${col.name} JSON`}
                      className="w-7 h-7 rounded-full hover:bg-surface-container-low inline-flex items-center justify-center text-muted-taupe hover:text-on-surface"
                    >
                      <Icon name="download" className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCollection(col.id)}
                      aria-label={`Delete ${col.name}`}
                      className="w-7 h-7 rounded-full hover:bg-crimson-tint inline-flex items-center justify-center text-muted-taupe hover:text-crimson-scarlet"
                    >
                      <Icon name="delete" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="pl-2.5 ml-2 border-l border-outline flex flex-col gap-2">
                    {isLoading && (
                      <span className="font-mono text-mono-sm text-muted-taupe">Loading tree...</span>
                    )}

                    {detail && filterRequests(detail.requests, normalizedQuery).length > 0 && (
                      <div className="flex flex-col divide-y divide-outline border border-outline rounded bg-surface-container-low">
                        {filterRequests(detail.requests, normalizedQuery).map((req) => (
                          <RequestRow
                            key={req.id}
                            req={req}
                            onLoad={(r) => void handleLoadRequest(r)}
                            onRun={(r) => void handleRunRequest(r)}
                          />
                        ))}
                      </div>
                    )}

                    {detail?.folders.map((folder) => (
                      <FolderTreeSection
                        key={folder.id}
                        folder={folder}
                        query={normalizedQuery}
                        onLoad={(r) => void handleLoadRequest(r)}
                        onRun={(r) => void handleRunRequest(r)}
                      />
                    ))}

                    {detail && detail.requests.length === 0 && detail.folders.length === 0 && (
                      <span className="font-body text-body-sm text-muted-taupe">
                        Empty collection — save requests here from Runner.
                      </span>
                    )}
                  </div>
                )}
              </section>
            );
          })
        )}

        {filteredRootRequests.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
                STANDALONE SAVED
              </span>
              <span className="font-mono text-eyebrow-mono text-muted-taupe tabular-nums">
                {filteredRootRequests.length}
              </span>
            </div>
            <div className="bg-surface-container-lowest border border-outline rounded-md divide-y divide-outline overflow-hidden">
              {filteredRootRequests.map((req) => (
                <RequestRow
                  key={req.id}
                  req={req}
                  onLoad={(r) => void handleLoadRequest(r)}
                  onRun={(r) => void handleRunRequest(r)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
};
