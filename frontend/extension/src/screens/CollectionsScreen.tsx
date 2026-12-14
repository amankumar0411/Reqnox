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

const FolderTreeSection: React.FC<{
  folder: CollectionFolderTreeDto;
  query: string;
  onSelectRequest: (req: ApiRequestResponse) => void;
}> = ({ folder, query, onSelectRequest }) => {
  const [open, setOpen] = useState(true);
  const matchingRequests = useMemo(
    () => filterRequests(folder.requests, query),
    [folder.requests, query]
  );
  const folderMatches = folder.name.toLowerCase().includes(query);
  const visibleRequests = folderMatches ? folder.requests : matchingRequests;

  return (
    <div className="pl-sm border-l border-outline-variant flex flex-col gap-xs mt-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-xs py-xs text-on-surface-variant hover:text-on-surface text-left"
      >
        <Icon name={open ? 'folder_open' : 'folder'} className="w-3.5 h-3.5" />
        <span className="font-label text-label-sm truncate">{folder.name}</span>
      </button>

      {open && (
        <>
          {visibleRequests.map((req) => (
            <button
              key={req.id}
              type="button"
              onClick={() => onSelectRequest(req)}
              className="w-full flex items-center justify-between gap-sm px-sm py-sm rounded-sm bg-surface-container-lowest border border-outline-variant hover:border-accent-cyan transition-colors duration-state-change text-left"
            >
              <div className="flex items-center gap-sm min-w-0">
                <span
                  className={`shrink-0 px-xs py-xs rounded-xs font-mono text-mono-sm ${methodBadgeClass(
                    req.method
                  )}`}
                >
                  {methodShortLabel(req.method)}
                </span>
                <span className="font-body text-body-sm text-on-surface truncate">{req.name}</span>
              </div>
              <Icon name="arrow_forward" className="w-3.5 h-3.5 text-outline shrink-0" />
            </button>
          ))}

          {folder.folders.map((sub) => (
            <FolderTreeSection
              key={sub.id}
              folder={sub}
              query={query}
              onSelectRequest={onSelectRequest}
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
    isAuthenticated,
    collections,
    collectionDetails,
    rootRequests,
    loadCollectionDetail,
    createCollection,
    searchWorkspaceRequests,
    openSavedRequestInRunner,
    setActiveTab,
    syncing,
    syncAll,
  } = useExtension();

  const [search, setSearch] = useState('');
  const [searchHits, setSearchHits] = useState<ApiRequestResponse[] | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loadingCol, setLoadingCol] = useState<Record<string, boolean>>({});
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedQuery = search.trim().toLowerCase();

  useEffect(() => {
    if (!isAuthenticated || !normalizedQuery) {
      setSearchHits(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void searchWorkspaceRequests(normalizedQuery)
        .then(setSearchHits)
        .catch(() => setSearchHits(null));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, normalizedQuery, searchWorkspaceRequests]);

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

  const handleSelectRequest = async (req: ApiRequestResponse) => {
    await openSavedRequestInRunner(req, 'runner');
    onOpenRunner?.();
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

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await createCollection(newName.trim());
      setNewName('');
      setShowNewForm(false);
      setExpanded((prev) => ({ ...prev, [created.id]: true }));
      await loadCollectionDetail(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create collection');
    } finally {
      setCreating(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center gap-md p-lg text-center">
        <Icon name="cloud_off" className="w-9 h-9 text-accent-cyan" />
        <h1 className="font-headline text-headline-md text-on-surface">
          Sign In to Sync Collections
        </h1>
        <p className="font-body text-body-md text-on-surface-variant max-w-xs">
          Connect your Reqnox account to browse workspace collections, nested folders, and saved API requests.
        </p>
        <button
          type="button"
          onClick={() => void setActiveTab('auth')}
          className="px-md py-sm rounded-sm bg-primary-container text-on-primary-container font-label text-label-lg"
        >
          Go to Sign In &amp; Sync
        </button>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col gap-md p-md min-w-0">
      <div className="flex items-center justify-between gap-sm">
        <h1 className="font-headline text-headline-md text-on-surface">Synced Collections</h1>
        <div className="flex items-center gap-sm">
          <button
            type="button"
            onClick={() => void syncAll()}
            disabled={syncing}
            className="font-mono text-mono-sm text-secondary flex items-center gap-xs hover:text-accent-cyan"
          >
            <span className="w-sm h-sm rounded-full bg-secondary" aria-hidden="true" />
            <span>{syncing ? 'Syncing...' : 'Cloud Synced'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex items-center gap-xs px-sm py-xs rounded-xs bg-surface-container border border-outline-variant text-accent-cyan font-label text-label-sm hover:border-accent-cyan"
          >
            <Icon name="add" className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="px-sm py-xs rounded-xs bg-error-container/50 border border-error text-on-error-container font-body text-body-sm">
          {error}
        </div>
      )}

      {showNewForm && (
        <form
          onSubmit={(e) => void handleCreateCollection(e)}
          className="p-sm rounded bg-surface-container-low border border-accent-cyan flex items-center gap-xs"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Collection name (e.g. Payments Core)"
            className="flex-1 min-w-0 px-sm py-xs rounded-xs bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-sm"
          />
          <button
            type="submit"
            disabled={creating || !newName.trim()}
            className="px-sm py-xs rounded-xs bg-primary-container text-on-primary-container font-label text-label-sm"
          >
            {creating ? '...' : 'Create'}
          </button>
        </form>
      )}

      {/* Instant Search Bar */}
      <label className="flex flex-col gap-xs w-full">
        <span className="sr-only font-label text-label-sm">Search collections</span>
        <div className="relative flex items-center w-full">
          <Icon name="search" className="w-4 h-4 text-outline absolute left-sm pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter endpoints, folders, methods..."
            className="w-full pl-xl pr-sm py-sm rounded-sm bg-surface-container-lowest text-on-surface border border-outline-variant font-body text-body-md placeholder:text-outline focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan"
          />
        </div>
      </label>

      {/* Server-matched search results when collections are collapsed */}
      {normalizedQuery && searchHits && searchHits.length > 0 && (
        <section aria-label="Search results" className="flex flex-col gap-xs">
          <span className="font-label text-label-sm text-on-surface-variant">
            Matching Endpoints ({searchHits.length})
          </span>
          {searchHits.slice(0, 8).map((req) => (
            <button
              key={req.id}
              type="button"
              onClick={() => void handleSelectRequest(req)}
              className="w-full flex items-center justify-between gap-sm px-sm py-sm rounded-sm bg-surface-container-lowest border border-outline-variant hover:border-accent-cyan transition-colors duration-state-change text-left"
            >
              <div className="flex items-center gap-sm min-w-0">
                <span
                  className={`shrink-0 px-xs py-xs rounded-xs font-mono text-mono-sm ${methodBadgeClass(
                    req.method
                  )}`}
                >
                  {methodShortLabel(req.method)}
                </span>
                <span className="font-body text-body-sm text-on-surface truncate">{req.name}</span>
              </div>
              <Icon name="arrow_forward" className="w-3.5 h-3.5 text-outline shrink-0" />
            </button>
          ))}
        </section>
      )}

      {/* Collection Tree */}
      <section aria-label="Collection tree" className="flex flex-col gap-sm">
        {filteredCollections.length === 0 && filteredRootRequests.length === 0 ? (
          <div className="p-md rounded bg-surface-container-low border border-outline-variant text-center font-body text-body-sm text-on-surface-variant">
            No collections match your filter. Save a request or create a new collection.
          </div>
        ) : (
          <>
            {filteredCollections.map((col) => {
              const isOpen = Boolean(expanded[col.id]);
              const detail = collectionDetails[col.id];
              const isLoading = Boolean(loadingCol[col.id]);
              const totalRequests = detail
                ? detail.requests.length +
                  detail.folders.reduce((sum, f) => sum + countFolderRequests(f), 0)
                : null;

              return (
                <div
                  key={col.id}
                  className="rounded bg-surface-container-low border border-outline-variant overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => void toggleCollection(col.id)}
                    className="w-full px-md py-sm flex items-center justify-between bg-surface-container hover:bg-surface-container-high transition-colors duration-state-change"
                  >
                    <div className="flex items-center gap-sm min-w-0">
                      <Icon
                        name={isOpen ? 'expand_more' : 'chevron_right'}
                        className={`w-4 h-4 ${
                          isOpen ? 'text-accent-cyan' : 'text-on-surface-variant'
                        }`}
                      />
                      <span className="font-title text-title-sm text-on-surface truncate">
                        {col.name}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-outline tabular-nums">
                      {totalRequests !== null ? totalRequests : '•'}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="p-sm flex flex-col gap-xs">
                      {isLoading && (
                        <div className="px-sm py-xs font-mono text-mono-sm text-outline">
                          Loading endpoints...
                        </div>
                      )}

                      {detail &&
                        filterRequests(detail.requests, normalizedQuery).map((req) => (
                          <button
                            key={req.id}
                            type="button"
                            onClick={() => void handleSelectRequest(req)}
                            className="w-full flex items-center justify-between gap-sm px-sm py-sm rounded-sm bg-surface-container-lowest border border-outline-variant hover:border-accent-cyan transition-colors duration-state-change text-left"
                          >
                            <div className="flex items-center gap-sm min-w-0">
                              <span
                                className={`shrink-0 px-xs py-xs rounded-xs font-mono text-mono-sm ${methodBadgeClass(
                                  req.method
                                )}`}
                              >
                                {methodShortLabel(req.method)}
                              </span>
                              <span className="font-body text-body-sm text-on-surface truncate">
                                {req.name}
                              </span>
                            </div>
                            <Icon name="arrow_forward" className="w-3.5 h-3.5 text-outline shrink-0" />
                          </button>
                        ))}

                      {detail?.folders.map((folder) => (
                        <FolderTreeSection
                          key={folder.id}
                          folder={folder}
                          query={normalizedQuery}
                          onSelectRequest={(req) => void handleSelectRequest(req)}
                        />
                      ))}

                      {detail &&
                        detail.requests.length === 0 &&
                        detail.folders.length === 0 && (
                          <div className="px-sm py-xs font-body text-body-sm text-outline">
                            Empty collection — use &ldquo;Save to Collection&rdquo; in Runner.
                          </div>
                        )}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredRootRequests.length > 0 && (
              <div className="rounded bg-surface-container-low border border-outline-variant p-sm flex flex-col gap-xs">
                <span className="px-xs font-label text-label-sm text-on-surface-variant">
                  Workspace Root Requests ({filteredRootRequests.length})
                </span>
                {filteredRootRequests.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => void handleSelectRequest(req)}
                    className="w-full flex items-center justify-between gap-sm px-sm py-sm rounded-sm bg-surface-container-lowest border border-outline-variant hover:border-accent-cyan transition-colors duration-state-change text-left"
                  >
                    <div className="flex items-center gap-sm min-w-0">
                      <span
                        className={`shrink-0 px-xs py-xs rounded-xs font-mono text-mono-sm ${methodBadgeClass(
                          req.method
                        )}`}
                      >
                        {methodShortLabel(req.method)}
                      </span>
                      <span className="font-body text-body-sm text-on-surface truncate">
                        {req.name}
                      </span>
                    </div>
                    <Icon name="arrow_forward" className="w-3.5 h-3.5 text-outline shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
};
