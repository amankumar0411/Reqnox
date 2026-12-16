import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi, environmentApi, notificationApi, userApi, workspaceApi } from '../api/api';
import { httpClient } from '../api/httpClient';
import type { AuthResponse, Environment, UserProfile, Workspace } from '../types/api';

interface AuthContextValue {
  user: UserProfile | null;
  isBootstrapping: boolean;
  isAuthenticated: boolean;
  workspaces: Workspace[];
  activeWorkspaceId: string | undefined;
  setActiveWorkspaceId: (id: string) => void;
  environments: Environment[];
  activeEnvironmentId: string | undefined;
  setActiveEnvironmentId: (id: string | undefined) => void;
  unreadNotifications: number;
  setUnreadNotifications: (count: number) => void;
  refreshWorkspaceContext: (preferredWorkspaceId?: string) => Promise<void>;
  refreshUserProfile: () => Promise<void>;
  clearSession: () => void;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (fullName: string, email: string, password: string) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const ACTIVE_WORKSPACE_KEY = 'reqnox_active_workspace_id';
const ACTIVE_ENV_KEY = 'reqnox_active_env_id';

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | undefined>(() => {
    return localStorage.getItem(ACTIVE_WORKSPACE_KEY) || undefined;
  });
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [activeEnvironmentId, setActiveEnvironmentIdState] = useState<string | undefined>(() => {
    return localStorage.getItem(ACTIVE_ENV_KEY) || undefined;
  });
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const setActiveWorkspaceId = useCallback((id: string) => {
    localStorage.setItem(ACTIVE_WORKSPACE_KEY, id);
    setActiveWorkspaceIdState(id);
  }, []);

  const setActiveEnvironmentId = useCallback((id: string | undefined) => {
    if (id) {
      localStorage.setItem(ACTIVE_ENV_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_ENV_KEY);
    }
    setActiveEnvironmentIdState(id);
  }, []);

  const refreshWorkspaceContext = useCallback(
    async (preferredWorkspaceId?: string) => {
      try {
        const [wsList, inbox] = await Promise.all([
          workspaceApi.list(),
          notificationApi.list({ unreadOnly: false, page: 0, size: 1 }).catch(() => null),
        ]);
        setWorkspaces(wsList);
        if (inbox) {
          setUnreadNotifications(inbox.unreadCount);
        }

        const chosenWs =
          (preferredWorkspaceId && wsList.find((w) => w.id === preferredWorkspaceId)) ||
          (activeWorkspaceId && wsList.find((w) => w.id === activeWorkspaceId)) ||
          wsList.find((w) => w.personal) ||
          wsList[0];

        if (chosenWs) {
          setActiveWorkspaceId(chosenWs.id);
          const envList = await environmentApi.list(chosenWs.id).catch(() => []);
          setEnvironments(envList);
          if (activeEnvironmentId && !envList.some((e) => e.id === activeEnvironmentId)) {
            setActiveEnvironmentId(envList[0]?.id);
          } else if (!activeEnvironmentId && envList.length > 0) {
            setActiveEnvironmentId(envList[0].id);
          }
        } else {
          setEnvironments([]);
        }
      } catch {
        // Ignore transient workspace bootstrap failures
      }
    },
    [activeEnvironmentId, activeWorkspaceId, setActiveEnvironmentId, setActiveWorkspaceId],
  );

  const refreshUserProfile = useCallback(async () => {
    const profile = await userApi.getMe();
    setUser(profile);
  }, []);

  useEffect(() => {
    let mounted = true;
    const unsubscribe = httpClient.onUnauthorized(() => {
      if (mounted) {
        httpClient.setAccessToken(null);
        setUser(null);
      }
    });

    (async () => {
      try {
        const session = await authApi.refresh();
        if (!mounted) return;
        if (session?.accessToken && session.user) {
          httpClient.setAccessToken(session.accessToken);
          setUser(session.user);
          await refreshWorkspaceContext();
        }
      } finally {
        if (mounted) {
          setIsBootstrapping(false);
        }
      }
    })();

    return () => {
      mounted = false;
      unsubscribe();
    };
    // Only bootstrap once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user || !activeWorkspaceId) return;
    let active = true;
    environmentApi
      .list(activeWorkspaceId)
      .then((list) => {
        if (!active) return;
        setEnvironments(list);
        if (activeEnvironmentId && !list.some((e) => e.id === activeEnvironmentId)) {
          setActiveEnvironmentId(list[0]?.id);
        }
      })
      .catch(() => {
        if (active) setEnvironments([]);
      });
    return () => {
      active = false;
    };
  }, [user, activeWorkspaceId, activeEnvironmentId, setActiveEnvironmentId]);

  const applyAuthSession = useCallback(
    async (auth: AuthResponse) => {
      httpClient.setAccessToken(auth.accessToken);
      setUser(auth.user);
      await refreshWorkspaceContext();
      return auth;
    },
    [refreshWorkspaceContext],
  );

  const login = useCallback(
    (email: string, password: string) =>
      authApi.login({ email, password }).then(applyAuthSession),
    [applyAuthSession],
  );

  const register = useCallback(
    (fullName: string, email: string, password: string) =>
      authApi.register({ fullName, email, password }).then(applyAuthSession),
    [applyAuthSession],
  );

  const clearSession = useCallback(() => {
    httpClient.setAccessToken(null);
    setUser(null);
    setWorkspaces([]);
    setEnvironments([]);
    setUnreadNotifications(0);
  }, []);

  const performLogout = useCallback(
    async (request: () => Promise<void>) => {
      try {
        await request();
      } finally {
        clearSession();
      }
    },
    [clearSession],
  );

  const logout = useCallback(() => performLogout(authApi.logout), [performLogout]);
  const logoutAll = useCallback(() => performLogout(authApi.logoutAll), [performLogout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isBootstrapping,
      isAuthenticated: Boolean(user),
      workspaces,
      activeWorkspaceId,
      setActiveWorkspaceId,
      environments,
      activeEnvironmentId,
      setActiveEnvironmentId,
      unreadNotifications,
      setUnreadNotifications,
      refreshWorkspaceContext,
      refreshUserProfile,
      clearSession,
      login,
      register,
      logout,
      logoutAll,
    }),
    [
      user,
      isBootstrapping,
      workspaces,
      activeWorkspaceId,
      setActiveWorkspaceId,
      environments,
      activeEnvironmentId,
      setActiveEnvironmentId,
      unreadNotifications,
      refreshWorkspaceContext,
      refreshUserProfile,
      clearSession,
      login,
      register,
      logout,
      logoutAll,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
