import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { reqnoxClient, ReqnoxApiError } from '../api/reqnoxClient';
import { executeRequestSmart } from '../api/requestExecutor';
import {
  DEFAULT_API_BASE_URL,
  DEFAULT_DASHBOARD_URL,
  DEFAULT_REQUEST_DRAFT,
  getActiveSidePanelTab,
  getApiBaseUrl,
  getAuthBundle,
  getLocal,
  getLocalSecretOverrides,
  sanitizeLoadedDraft,
  setActiveSidePanelTab,
  setApiBaseUrl as persistApiBaseUrl,
  setLocal,
  setLocalSecretOverride as persistLocalSecretOverride,
  STORAGE_KEYS,
} from '../storage/extensionStorage';
import type {
  ApiRequestResponse,
  CollectionDetailResponse,
  CollectionSummaryResponse,
  CreateMonitorRequest,
  EnvironmentResponse,
  EnvironmentType,
  ExecutionHistoryItem,
  ExecutionResponse,
  IncidentResponse,
  MonitorResponse,
  NotificationResponse,
  RequestDraft,
  SaveApiRequestDto,
  SidePanelTab,
  UserResponse,
  WorkspaceResponse,
} from '../types/api';
import { buildVariableMap, isLocalOrPrivateUrl } from '../utils/urlRouting';

interface ExtensionContextValue {
  booting: boolean;
  syncing: boolean;
  syncError: string | null;
  apiBaseUrl: string;
  dashboardUrl: string;
  user: UserResponse | null;
  lastSyncedAt: string | null;
  isAuthenticated: boolean;
  workspaces: WorkspaceResponse[];
  activeWorkspaceId: string | undefined;
  activeWorkspace: WorkspaceResponse | null;
  environments: EnvironmentResponse[];
  activeEnvironmentId: string | undefined;
  activeEnvironment: EnvironmentResponse | null;
  localSecretOverrides: Record<string, string>;
  collections: CollectionSummaryResponse[];
  collectionDetails: Record<string, CollectionDetailResponse>;
  rootRequests: ApiRequestResponse[];
  monitors: MonitorResponse[];
  openIncidents: IncidentResponse[];
  notifications: NotificationResponse[];
  unreadCount: number;
  serverHistory: ExecutionHistoryItem[];
  localHistory: ExecutionHistoryItem[];
  combinedHistory: ExecutionHistoryItem[];
  activeTab: SidePanelTab;
  draft: RequestDraft;
  lastExecution: ExecutionResponse | null;
  executing: boolean;
  forceCloud: boolean;
  isLocalhostMode: boolean;

  setActiveTab: (tab: SidePanelTab) => Promise<void>;
  openSidePanel: (tab?: SidePanelTab, fallbackSwitchInPopup?: boolean) => Promise<boolean>;
  setApiBaseUrl: (url: string) => Promise<void>;
  setDashboardUrl: (url: string) => Promise<void>;
  setActiveWorkspaceId: (id: string) => Promise<void>;
  setActiveEnvironmentId: (id: string | undefined) => Promise<void>;
  setLocalSecretOverride: (key: string, value: string) => Promise<void>;
  setDraft: (updater: RequestDraft | ((prev: RequestDraft) => RequestDraft)) => Promise<void>;
  setForceCloud: (val: boolean) => void;
  setLastExecution: (res: ExecutionResponse | null) => void;

  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  syncAll: (overrideWorkspaceId?: string) => Promise<void>;
  loadCollectionDetail: (collectionId: string, force?: boolean) => Promise<CollectionDetailResponse>;
  createCollection: (name: string, description?: string) => Promise<CollectionSummaryResponse>;
  deleteCollection: (collectionId: string) => Promise<void>;
  importPostmanCollection: (collectionJson: unknown) => Promise<CollectionDetailResponse>;
  exportCollection: (collectionId: string) => Promise<Record<string, unknown>>;
  searchWorkspaceRequests: (query: string) => Promise<ApiRequestResponse[]>;
  openSavedRequestInRunner: (req: ApiRequestResponse, targetTab?: SidePanelTab) => Promise<void>;
  acknowledgeIncident: (incidentId: string) => Promise<void>;
  replayHistoryItem: (item: ExecutionHistoryItem) => Promise<void>;
  executeCurrentDraft: () => Promise<ExecutionResponse | null>;
  saveDraftToCollection: (params: {
    name: string;
    collectionId?: string | null;
    folderId?: string | null;
    saveAsNew?: boolean;
  }) => Promise<ApiRequestResponse>;
  importCurlCommand: (curlCommand: string) => Promise<void>;
  createEnvironment: (name: string, envType: EnvironmentType) => Promise<EnvironmentResponse>;
  addEnvVariable: (
    environmentId: string,
    payload: { key: string; value: string; secret: boolean }
  ) => Promise<void>;
  updateEnvVariable: (
    environmentId: string,
    variableId: string,
    payload: { key?: string; value?: string; secret?: boolean; enabled?: boolean }
  ) => Promise<void>;
  deleteEnvVariable: (environmentId: string, variableId: string) => Promise<void>;
  createMonitor: (payload: CreateMonitorRequest) => Promise<MonitorResponse>;
  runMonitorNow: (monitorId: string) => Promise<ExecutionResponse>;
  toggleMonitorPause: (monitor: MonitorResponse) => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const ExtensionContext = createContext<ExtensionContextValue | null>(null);

export const ExtensionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [booting, setBooting] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [apiBaseUrl, setApiBaseUrlState] = useState(DEFAULT_API_BASE_URL);
  const [dashboardUrl, setDashboardUrlState] = useState(DEFAULT_DASHBOARD_URL);
  const [user, setUser] = useState<UserResponse | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [workspaces, setWorkspaces] = useState<WorkspaceResponse[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | undefined>(undefined);
  const [environments, setEnvironments] = useState<EnvironmentResponse[]>([]);
  const [activeEnvironmentId, setActiveEnvironmentIdState] = useState<string | undefined>(undefined);
  const [localSecretOverrides, setLocalSecretOverridesState] = useState<Record<string, string>>({});

  const [collections, setCollections] = useState<CollectionSummaryResponse[]>([]);
  const [collectionDetails, setCollectionDetails] = useState<
    Record<string, CollectionDetailResponse>
  >({});
  const [rootRequests, setRootRequests] = useState<ApiRequestResponse[]>([]);
  const [monitors, setMonitors] = useState<MonitorResponse[]>([]);
  const [openIncidents, setOpenIncidents] = useState<IncidentResponse[]>([]);
  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [serverHistory, setServerHistory] = useState<ExecutionHistoryItem[]>([]);
  const [localHistory, setLocalHistory] = useState<ExecutionHistoryItem[]>([]);

  const [activeTab, setActiveTabState] = useState<SidePanelTab>('runner');
  const [draft, setDraftState] = useState<RequestDraft>(DEFAULT_REQUEST_DRAFT);
  const [lastExecution, setLastExecution] = useState<ExecutionResponse | null>(null);
  const [executing, setExecuting] = useState(false);
  const [forceCloud, setForceCloud] = useState(false);

  const cachedWindowIdRef = useRef<number | undefined>(undefined);
  const lastDraftJsonRef = useRef<string>(JSON.stringify(DEFAULT_REQUEST_DRAFT));
  const wasAuthenticatedRef = useRef<boolean>(false);

  const isAuthenticated = Boolean(user && hasToken);
  wasAuthenticatedRef.current = isAuthenticated;

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId]
  );

  const activeEnvironment = useMemo(
    () => environments.find((e) => e.id === activeEnvironmentId) ?? null,
    [environments, activeEnvironmentId]
  );

  const combinedHistory = useMemo(() => {
    const merged = [...localHistory, ...serverHistory];
    const seen = new Set<string>();
    return merged
      .filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      })
      .sort((a, b) => new Date(b.executedAt).getTime() - new Date(a.executedAt).getTime());
  }, [localHistory, serverHistory]);

  const isLocalhostMode = useMemo(() => {
    if (forceCloud) return false;
    const vars = buildVariableMap(activeEnvironment, localSecretOverrides);
    return isLocalOrPrivateUrl(draft.url, vars);
  }, [forceCloud, draft.url, activeEnvironment, localSecretOverrides]);

  const clearSyncedState = useCallback(() => {
    setUser(null);
    setHasToken(false);
    setWorkspaces([]);
    setCollections([]);
    setCollectionDetails({});
    setRootRequests([]);
    setEnvironments([]);
    setMonitors([]);
    setOpenIncidents([]);
    setNotifications([]);
    setUnreadCount(0);
    setServerHistory([]);
    setActiveWorkspaceIdState(undefined);
    setActiveEnvironmentIdState(undefined);
    setLocalSecretOverridesState({});
  }, []);

  const loadWorkspaceData = useCallback(async (wsId?: string) => {
    const [colPage, reqPage, envList, monitorPage, execPage, notifInbox, incPage] = await Promise.all([
      reqnoxClient.listCollections(wsId),
      reqnoxClient.listRequests(wsId),
      reqnoxClient.listEnvironments(wsId),
      reqnoxClient.listMonitors(wsId),
      reqnoxClient.listExecutions(wsId, 25),
      reqnoxClient.listNotifications(false),
      reqnoxClient.listOpenIncidents(wsId).catch(() => ({ items: [] as IncidentResponse[] })),
    ]);

    setCollections(colPage.items);
    setRootRequests(reqPage.items.filter((r) => !r.collectionId));
    setEnvironments(envList);
    setMonitors(monitorPage.items);
    setOpenIncidents(incPage.items);
    setServerHistory(execPage.items);
    setNotifications(notifInbox.notifications.items);
    setUnreadCount(notifInbox.unreadCount);
    await setLocal(STORAGE_KEYS.UNREAD_NOTIFICATIONS, notifInbox.unreadCount);

    const savedEnvId = await getLocal<string | undefined>(
      STORAGE_KEYS.ACTIVE_ENVIRONMENT_ID,
      undefined
    );
    const validEnv =
      envList.find((e) => e.id === savedEnvId) ??
      envList.find((e) => e.envType === 'DEV') ??
      envList[0];

    if (validEnv) {
      setActiveEnvironmentIdState(validEnv.id);
      await setLocal(STORAGE_KEYS.ACTIVE_ENVIRONMENT_ID, validEnv.id);
      const overrides = await getLocalSecretOverrides(validEnv.id);
      setLocalSecretOverridesState(overrides);
    } else {
      setActiveEnvironmentIdState(undefined);
      setLocalSecretOverridesState({});
    }
  }, []);

  const syncAll = useCallback(
    async (overrideWorkspaceId?: string) => {
      setSyncing(true);
      setSyncError(null);
      try {
        const [me, wsList] = await Promise.all([
          reqnoxClient.me(),
          reqnoxClient.listWorkspaces(),
        ]);
        setUser(me);
        setHasToken(true);
        await setLocal(STORAGE_KEYS.USER, me);
        setWorkspaces(wsList);

        const storedWsId =
          overrideWorkspaceId ??
          (await getLocal<string | undefined>(STORAGE_KEYS.ACTIVE_WORKSPACE_ID, undefined));
        const selectedWs =
          wsList.find((w) => w.id === storedWsId) ??
          wsList.find((w) => w.personal) ??
          wsList[0];

        if (selectedWs) {
          setActiveWorkspaceIdState(selectedWs.id);
          await setLocal(STORAGE_KEYS.ACTIVE_WORKSPACE_ID, selectedWs.id);
          await loadWorkspaceData(selectedWs.id);
        }

        const now = new Date().toISOString();
        setLastSyncedAt(now);
        await setLocal(STORAGE_KEYS.LAST_SYNCED_AT, now);
      } catch (err) {
        if (err instanceof ReqnoxApiError && err.status === 401) {
          clearSyncedState();
        }
        setSyncError(err instanceof Error ? err.message : 'Unable to sync with Reqnox API');
      } finally {
        setSyncing(false);
      }
    },
    [clearSyncedState, loadWorkspaceData]
  );

  // Cache current Chrome window ID immediately so synchronous sidePanel.open preserves user gesture
  useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.windows?.getCurrent) {
      chrome.windows.getCurrent((win) => {
        if (win?.id !== undefined) {
          cachedWindowIdRef.current = win.id;
        }
      });
    }
  }, []);

  // Initial hydration + chrome.storage cross-surface sync
  useEffect(() => {
    let mounted = true;

    (async () => {
      const [baseUrl, dashUrl, auth, savedTab, savedDraft, savedLocalHist, savedWsId, savedEnvId] =
        await Promise.all([
          getApiBaseUrl(),
          getLocal<string>(STORAGE_KEYS.DASHBOARD_URL, DEFAULT_DASHBOARD_URL),
          getAuthBundle(),
          getActiveSidePanelTab(),
          getLocal<RequestDraft>(STORAGE_KEYS.ACTIVE_DRAFT, DEFAULT_REQUEST_DRAFT),
          getLocal<ExecutionHistoryItem[]>(STORAGE_KEYS.LOCAL_HISTORY, []),
          getLocal<string | undefined>(STORAGE_KEYS.ACTIVE_WORKSPACE_ID, undefined),
          getLocal<string | undefined>(STORAGE_KEYS.ACTIVE_ENVIRONMENT_ID, undefined),
        ]);

      if (!mounted) return;
      const sanitizedDraft = sanitizeLoadedDraft(savedDraft);
      if (sanitizedDraft !== savedDraft) {
        void setLocal(STORAGE_KEYS.ACTIVE_DRAFT, sanitizedDraft);
      }
      setApiBaseUrlState(baseUrl);
      setDashboardUrlState(dashUrl);
      setActiveTabState(savedTab);
      lastDraftJsonRef.current = JSON.stringify(sanitizedDraft);
      setDraftState(sanitizedDraft);
      setLocalHistory(savedLocalHist);
      setActiveWorkspaceIdState(savedWsId);
      setActiveEnvironmentIdState(savedEnvId);
      if (savedEnvId) {
        setLocalSecretOverridesState(await getLocalSecretOverrides(savedEnvId));
      }

      const authenticated = Boolean(auth.user && (auth.accessToken || auth.refreshToken));
      setUser(auth.user);
      setHasToken(authenticated);
      setLastSyncedAt(auth.lastSyncedAt);
      setBooting(false);

      if (authenticated) {
        void syncAll(savedWsId);
      }
    })();

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (
        changes,
        areaName
      ) => {
        if (areaName !== 'local') return;

        if (changes[STORAGE_KEYS.ACTIVE_SIDE_PANEL_TAB]?.newValue) {
          setActiveTabState(changes[STORAGE_KEYS.ACTIVE_SIDE_PANEL_TAB].newValue as SidePanelTab);
        }

        if (changes[STORAGE_KEYS.ACTIVE_DRAFT]?.newValue) {
          const incoming = changes[STORAGE_KEYS.ACTIVE_DRAFT].newValue as RequestDraft;
          const incomingJson = JSON.stringify(incoming);
          if (incomingJson !== lastDraftJsonRef.current) {
            lastDraftJsonRef.current = incomingJson;
            setDraftState(incoming);
          }
        }

        if (changes[STORAGE_KEYS.LOCAL_HISTORY]?.newValue) {
          setLocalHistory(changes[STORAGE_KEYS.LOCAL_HISTORY].newValue as ExecutionHistoryItem[]);
        }

        if (changes[STORAGE_KEYS.USER]) {
          const nextUser =
            (changes[STORAGE_KEYS.USER].newValue as UserResponse | undefined) ?? null;
          if (!nextUser) {
            clearSyncedState();
          } else if (!wasAuthenticatedRef.current) {
            setUser(nextUser);
            setHasToken(true);
            void syncAll();
          } else {
            setUser(nextUser);
          }
        }

        if (changes[STORAGE_KEYS.API_BASE_URL]?.newValue) {
          setApiBaseUrlState(changes[STORAGE_KEYS.API_BASE_URL].newValue as string);
        }

        if (changes[STORAGE_KEYS.DASHBOARD_URL]?.newValue) {
          setDashboardUrlState(changes[STORAGE_KEYS.DASHBOARD_URL].newValue as string);
        }

        if (changes[STORAGE_KEYS.ACTIVE_WORKSPACE_ID]?.newValue) {
          const nextWs = changes[STORAGE_KEYS.ACTIVE_WORKSPACE_ID].newValue as string;
          setActiveWorkspaceIdState((prev) => {
            if (prev !== nextWs && wasAuthenticatedRef.current) {
              setCollectionDetails({});
              void loadWorkspaceData(nextWs);
            }
            return nextWs;
          });
        }

        if (changes[STORAGE_KEYS.ACTIVE_ENVIRONMENT_ID]) {
          const nextEnv = changes[STORAGE_KEYS.ACTIVE_ENVIRONMENT_ID].newValue as
            | string
            | undefined;
          setActiveEnvironmentIdState(nextEnv);
          if (nextEnv) {
            void getLocalSecretOverrides(nextEnv).then(setLocalSecretOverridesState);
          } else {
            setLocalSecretOverridesState({});
          }
        }

        if (changes[STORAGE_KEYS.UNREAD_NOTIFICATIONS]) {
          setUnreadCount(Number(changes[STORAGE_KEYS.UNREAD_NOTIFICATIONS].newValue ?? 0));
        }
      };

      chrome.storage.onChanged.addListener(listener);
      return () => {
        mounted = false;
        chrome.storage.onChanged.removeListener(listener);
      };
    }

    return () => {
      mounted = false;
    };
  }, [clearSyncedState, loadWorkspaceData, syncAll]);

  const setActiveTab = useCallback(async (tab: SidePanelTab) => {
    setActiveTabState(tab);
    await setActiveSidePanelTab(tab);
  }, []);

  /**
   * Opens Chrome's Side Panel synchronously within the user-gesture stack.
   * Never `await` before invoking `chrome.sidePanel.open()`, or Chrome throws a user-gesture error.
   */
  const openSidePanel = useCallback(
    async (tab?: SidePanelTab, fallbackSwitchInPopup = true): Promise<boolean> => {
      let openPromise: Promise<void> | null = null;
      if (
        typeof chrome !== 'undefined' &&
        chrome.sidePanel?.open &&
        cachedWindowIdRef.current !== undefined
      ) {
        try {
          openPromise = chrome.sidePanel.open({ windowId: cachedWindowIdRef.current });
        } catch {
          openPromise = null;
        }
      }

      if (tab) {
        await setActiveTab(tab);
      }

      if (openPromise) {
        try {
          await openPromise;
          return true;
        } catch {
          // Fall through if Chrome rejected opening
        }
      }

      if (fallbackSwitchInPopup && tab) {
        setActiveTabState(tab);
      }
      return false;
    },
    [setActiveTab]
  );

  const setApiBaseUrl = useCallback(async (url: string) => {
    const saved = await persistApiBaseUrl(url);
    setApiBaseUrlState(saved);
  }, []);

  const setDashboardUrl = useCallback(async (url: string) => {
    const normalized = url.trim().replace(/\/+$/, '') || DEFAULT_DASHBOARD_URL;
    setDashboardUrlState(normalized);
    await setLocal(STORAGE_KEYS.DASHBOARD_URL, normalized);
  }, []);

  const setActiveWorkspaceId = useCallback(
    async (id: string) => {
      setActiveWorkspaceIdState(id);
      setCollectionDetails({});
      await setLocal(STORAGE_KEYS.ACTIVE_WORKSPACE_ID, id);
      if (isAuthenticated) {
        await loadWorkspaceData(id);
      }
    },
    [isAuthenticated, loadWorkspaceData]
  );

  const setActiveEnvironmentId = useCallback(async (id: string | undefined) => {
    setActiveEnvironmentIdState(id);
    if (id) {
      await setLocal(STORAGE_KEYS.ACTIVE_ENVIRONMENT_ID, id);
      setLocalSecretOverridesState(await getLocalSecretOverrides(id));
    } else {
      await setLocal(STORAGE_KEYS.ACTIVE_ENVIRONMENT_ID, null);
      setLocalSecretOverridesState({});
    }
  }, []);

  const setLocalSecretOverride = useCallback(
    async (key: string, value: string) => {
      if (!activeEnvironmentId) return;
      await persistLocalSecretOverride(activeEnvironmentId, key, value);
      setLocalSecretOverridesState(await getLocalSecretOverrides(activeEnvironmentId));
    },
    [activeEnvironmentId]
  );

  const setDraft = useCallback(
    async (updater: RequestDraft | ((prev: RequestDraft) => RequestDraft)) => {
      setDraftState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        lastDraftJsonRef.current = JSON.stringify(next);
        void setLocal(STORAGE_KEYS.ACTIVE_DRAFT, next);
        return next;
      });
    },
    []
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await reqnoxClient.login({
        email: email.trim(),
        password,
        clientType: 'EXTENSION',
      });
      setUser(res.user);
      setHasToken(true);
      await syncAll();
    },
    [syncAll]
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string) => {
      const res = await reqnoxClient.register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        clientType: 'EXTENSION',
      });
      setUser(res.user);
      setHasToken(true);
      await syncAll();
    },
    [syncAll]
  );

  const logout = useCallback(async () => {
    await reqnoxClient.logout();
    clearSyncedState();
  }, [clearSyncedState]);

  const logoutAll = useCallback(async () => {
    await reqnoxClient.logoutAll();
    clearSyncedState();
  }, [clearSyncedState]);

  const loadCollectionDetail = useCallback(
    async (collectionId: string, force = false): Promise<CollectionDetailResponse> => {
      if (!force && collectionDetails[collectionId]) {
        return collectionDetails[collectionId];
      }
      const detail = await reqnoxClient.getCollectionDetail(collectionId);
      setCollectionDetails((prev) => ({ ...prev, [collectionId]: detail }));
      return detail;
    },
    [collectionDetails]
  );

  const createCollection = useCallback(
    async (name: string, description?: string) => {
      const created = await reqnoxClient.createCollection({
        workspaceId: activeWorkspaceId,
        name,
        description,
      });
      setCollections((prev) => [created, ...prev]);
      return created;
    },
    [activeWorkspaceId]
  );

  const deleteCollection = useCallback(async (collectionId: string) => {
    await reqnoxClient.deleteCollection(collectionId);
    setCollections((prev) => prev.filter((c) => c.id !== collectionId));
    setCollectionDetails((prev) => {
      const next = { ...prev };
      delete next[collectionId];
      return next;
    });
  }, []);

  const importPostmanCollection = useCallback(
    async (collectionJson: unknown) => {
      const imported = await reqnoxClient.importPostmanCollection({
        workspaceId: activeWorkspaceId,
        collectionJson,
      });
      setCollections((prev) => [
        {
          id: imported.id,
          workspaceId: imported.workspaceId,
          name: imported.name,
          description: imported.description,
          createdAt: imported.createdAt,
          updatedAt: imported.updatedAt,
        },
        ...prev,
      ]);
      setCollectionDetails((prev) => ({ ...prev, [imported.id]: imported }));
      return imported;
    },
    [activeWorkspaceId]
  );

  const exportCollection = useCallback((collectionId: string) => {
    return reqnoxClient.exportCollection(collectionId);
  }, []);

  const acknowledgeIncident = useCallback(async (incidentId: string) => {
    await reqnoxClient.acknowledgeIncident(incidentId);
    setOpenIncidents((prev) => prev.filter((inc) => inc.id !== incidentId));
  }, []);

  const searchWorkspaceRequests = useCallback(
    async (query: string) => {
      const page = await reqnoxClient.listRequests(activeWorkspaceId, query);
      return page.items;
    },
    [activeWorkspaceId]
  );

  const openSavedRequestInRunner = useCallback(
    async (req: ApiRequestResponse, targetTab: SidePanelTab = 'runner') => {
      await setDraft({
        savedRequestId: req.id,
        collectionId: req.collectionId,
        folderId: req.folderId,
        name: req.name,
        method: req.method,
        url: req.url,
        bodyType: req.bodyType,
        rawBody: req.rawBody ?? '',
        authType: req.authType,
        authConfig: req.authConfig ?? {},
        headers: req.headers ?? [],
        parameters: req.parameters ?? [],
        assertions: req.assertions ?? [],
        timeoutMs: req.timeoutMs || 10000,
        followRedirects: req.followRedirects,
      });
      setLastExecution(null);
      await setActiveTab(targetTab);
    },
    [setDraft, setActiveTab]
  );

  const replayHistoryItem = useCallback(
    async (item: ExecutionHistoryItem) => {
      if (item.draftSnapshot) {
        await setDraft(item.draftSnapshot);
        await setActiveTab('runner');
        return;
      }
      if (item.requestId && isAuthenticated) {
        try {
          const fullRequest = await reqnoxClient.getRequest(item.requestId);
          await openSavedRequestInRunner(fullRequest, 'runner');
          return;
        } catch {
          // Fall back to basic URL/method restore if saved request was deleted
        }
      }
      await setDraft((prev) => ({
        ...prev,
        savedRequestId: item.requestId,
        name: item.requestName || `${item.method} ${item.targetUrl}`,
        method: item.method,
        url: item.targetUrl,
      }));
      await setActiveTab('runner');
    },
    [isAuthenticated, openSavedRequestInRunner, setActiveTab, setDraft]
  );

  const executeCurrentDraft = useCallback(async () => {
    setExecuting(true);
    try {
      const res = await executeRequestSmart({
        draft,
        environment: activeEnvironment,
        workspaceId: activeWorkspaceId,
        forceCloud,
      });
      setLastExecution(res);
      setLocalHistory(await getLocal<ExecutionHistoryItem[]>(STORAGE_KEYS.LOCAL_HISTORY, []));
      if (res.routedVia === 'cloud_runner' && isAuthenticated) {
        const execPage = await reqnoxClient.listExecutions(activeWorkspaceId, 25);
        setServerHistory(execPage.items);
      }
      return res;
    } finally {
      setExecuting(false);
    }
  }, [draft, activeEnvironment, activeWorkspaceId, forceCloud, isAuthenticated]);

  const saveDraftToCollection = useCallback(
    async (params: {
      name: string;
      collectionId?: string | null;
      folderId?: string | null;
      saveAsNew?: boolean;
    }) => {
      const targetName = params.name.trim() || draft.name || `${draft.method} Request`;
      const targetCollectionId = params.collectionId ?? null;
      const targetFolderId = params.folderId ?? null;

      const payload: SaveApiRequestDto = {
        workspaceId: activeWorkspaceId,
        collectionId: targetCollectionId,
        folderId: targetFolderId,
        name: targetName,
        method: draft.method,
        url: draft.url,
        bodyType: draft.bodyType,
        rawBody: draft.rawBody,
        authType: draft.authType,
        authConfig: draft.authType !== 'NONE' ? draft.authConfig : undefined,
        timeoutMs: draft.timeoutMs,
        followRedirects: draft.followRedirects,
        headers: draft.headers.filter((h) => h.key.trim()),
        parameters: draft.parameters.filter((p) => p.key.trim()),
        assertions: draft.assertions,
      };

      const saved =
        draft.savedRequestId && !params.saveAsNew
          ? await reqnoxClient.updateRequest(draft.savedRequestId, payload)
          : await reqnoxClient.saveRequest(payload);

      await setDraft((prev) => ({
        ...prev,
        savedRequestId: saved.id,
        collectionId: saved.collectionId,
        folderId: saved.folderId,
        name: saved.name,
      }));

      if (saved.collectionId) {
        await loadCollectionDetail(saved.collectionId, true);
      } else {
        const reqPage = await reqnoxClient.listRequests(activeWorkspaceId);
        setRootRequests(reqPage.items.filter((r) => !r.collectionId));
      }
      return saved;
    },
    [activeWorkspaceId, draft, loadCollectionDetail, setDraft]
  );

  const importCurlCommand = useCallback(
    async (curlCommand: string) => {
      const parsed = (await reqnoxClient.importCurl({
        curlCommand,
        workspaceId: activeWorkspaceId,
        save: false,
      })) as SaveApiRequestDto;

      await setDraft({
        savedRequestId: null,
        collectionId: parsed.collectionId ?? null,
        folderId: parsed.folderId ?? null,
        name: parsed.name || 'Imported cURL Request',
        method: parsed.method,
        url: parsed.url,
        bodyType: parsed.bodyType ?? 'NONE',
        rawBody: parsed.rawBody ?? '',
        authType: parsed.authType ?? 'NONE',
        authConfig: parsed.authConfig ?? {},
        headers: parsed.headers ?? [],
        parameters: parsed.parameters ?? [],
        assertions: parsed.assertions ?? [],
        timeoutMs: parsed.timeoutMs ?? 10000,
        followRedirects: parsed.followRedirects ?? true,
      });
    },
    [activeWorkspaceId, setDraft]
  );

  const createEnvironment = useCallback(
    async (name: string, envType: EnvironmentType) => {
      const created = await reqnoxClient.createEnvironment({
        workspaceId: activeWorkspaceId,
        name,
        envType,
      });
      setEnvironments((prev) => [...prev, created]);
      await setActiveEnvironmentId(created.id);
      return created;
    },
    [activeWorkspaceId, setActiveEnvironmentId]
  );

  const addEnvVariable = useCallback(
    async (
      environmentId: string,
      payload: { key: string; value: string; secret: boolean }
    ) => {
      const created = await reqnoxClient.addEnvironmentVariable(environmentId, {
        ...payload,
        enabled: true,
      });
      setEnvironments((prev) =>
        prev.map((env) =>
          env.id === environmentId
            ? { ...env, variables: [...env.variables, created] }
            : env
        )
      );
      if (payload.secret && payload.value) {
        await persistLocalSecretOverride(environmentId, payload.key, payload.value);
        if (environmentId === activeEnvironmentId) {
          setLocalSecretOverridesState(await getLocalSecretOverrides(environmentId));
        }
      }
    },
    [activeEnvironmentId]
  );

  const updateEnvVariable = useCallback(
    async (
      environmentId: string,
      variableId: string,
      payload: { key?: string; value?: string; secret?: boolean; enabled?: boolean }
    ) => {
      const updated = await reqnoxClient.updateEnvironmentVariable(
        environmentId,
        variableId,
        payload
      );
      setEnvironments((prev) =>
        prev.map((env) =>
          env.id === environmentId
            ? {
                ...env,
                variables: env.variables.map((v) => (v.id === variableId ? updated : v)),
              }
            : env
        )
      );
    },
    []
  );

  const deleteEnvVariable = useCallback(
    async (environmentId: string, variableId: string) => {
      await reqnoxClient.deleteEnvironmentVariable(environmentId, variableId);
      setEnvironments((prev) =>
        prev.map((env) =>
          env.id === environmentId
            ? { ...env, variables: env.variables.filter((v) => v.id !== variableId) }
            : env
        )
      );
    },
    []
  );

  const createMonitor = useCallback(
    async (payload: CreateMonitorRequest) => {
      const created = await reqnoxClient.createMonitor({
        workspaceId: activeWorkspaceId,
        environmentId: activeEnvironmentId,
        ...payload,
      });
      setMonitors((prev) => [created, ...prev]);
      return created;
    },
    [activeWorkspaceId, activeEnvironmentId]
  );

  const runMonitorNow = useCallback(
    async (monitorId: string) => {
      const execution = await reqnoxClient.runMonitorNow(monitorId);
      const updatedPage = await reqnoxClient.listMonitors(activeWorkspaceId);
      setMonitors(updatedPage.items);
      const execPage = await reqnoxClient.listExecutions(activeWorkspaceId, 25);
      setServerHistory(execPage.items);
      return execution;
    },
    [activeWorkspaceId]
  );

  const toggleMonitorPause = useCallback(async (monitor: MonitorResponse) => {
    const updated = monitor.enabled
      ? await reqnoxClient.pauseMonitor(monitor.id)
      : await reqnoxClient.resumeMonitor(monitor.id);
    setMonitors((prev) => prev.map((m) => (m.id === monitor.id ? updated : m)));
  }, []);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    const updated = await reqnoxClient.markNotificationRead(notificationId);
    setNotifications((prev) => prev.map((n) => (n.id === notificationId ? updated : n)));
    setUnreadCount((prev) => {
      const next = Math.max(0, prev - 1);
      void setLocal(STORAGE_KEYS.UNREAD_NOTIFICATIONS, next);
      return next;
    });
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await reqnoxClient.markAllNotificationsRead();
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true, readAt: n.readAt ?? now })));
    setUnreadCount(0);
    await setLocal(STORAGE_KEYS.UNREAD_NOTIFICATIONS, 0);
  }, []);

  const value: ExtensionContextValue = {
    booting,
    syncing,
    syncError,
    apiBaseUrl,
    dashboardUrl,
    user,
    lastSyncedAt,
    isAuthenticated,
    workspaces,
    activeWorkspaceId,
    activeWorkspace,
    environments,
    activeEnvironmentId,
    activeEnvironment,
    localSecretOverrides,
    collections,
    collectionDetails,
    rootRequests,
    monitors,
    openIncidents,
    notifications,
    unreadCount,
    serverHistory,
    localHistory,
    combinedHistory,
    activeTab,
    draft,
    lastExecution,
    executing,
    forceCloud,
    isLocalhostMode,
    setActiveTab,
    openSidePanel,
    setApiBaseUrl,
    setDashboardUrl,
    setActiveWorkspaceId,
    setActiveEnvironmentId,
    setLocalSecretOverride,
    setDraft,
    setForceCloud,
    setLastExecution,
    login,
    register,
    logout,
    logoutAll,
    syncAll,
    loadCollectionDetail,
    createCollection,
    deleteCollection,
    importPostmanCollection,
    exportCollection,
    searchWorkspaceRequests,
    openSavedRequestInRunner,
    acknowledgeIncident,
    replayHistoryItem,
    executeCurrentDraft,
    saveDraftToCollection,
    importCurlCommand,
    createEnvironment,
    addEnvVariable,
    updateEnvVariable,
    deleteEnvVariable,
    createMonitor,
    runMonitorNow,
    toggleMonitorPause,
    markNotificationRead,
    markAllNotificationsRead,
  };

  return <ExtensionContext.Provider value={value}>{children}</ExtensionContext.Provider>;
};

export function useExtension(): ExtensionContextValue {
  const ctx = useContext(ExtensionContext);
  if (!ctx) {
    throw new Error('useExtension must be used inside ExtensionProvider');
  }
  return ctx;
}
