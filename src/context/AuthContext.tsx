import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch } from '../lib/api';
import type { AppNotification, MessagesOverview, Result, SessionUser } from '../types';

interface AuthResponse {
  ok: boolean;
  user?: SessionUser | null;
  setupRequired?: boolean;
  error?: string;
  storageUnavailable?: boolean;
}

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  setupRequired: boolean;
  apiAvailable: boolean;
  /** Gesetzt, wenn der Server-Speicher gerade nicht lesbar ist (z. B. Blob-Limit). */
  storageError: string | null;
  login: (email: string, password: string) => Promise<Result<SessionUser>>;
  setupStudio: (name: string, email: string, password: string) => Promise<Result<SessionUser>>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<Result<SessionUser>>;
  refreshAuth: () => Promise<void>;
  unreadMessages: number;
  refreshUnread: () => Promise<void>;
  notifyMessagesChanged: () => void;
  notifications: AppNotification[];
  unreadNotifications: number;
  notificationsLoading: boolean;
  notificationPanelOpen: boolean;
  setNotificationPanelOpen: (open: boolean) => void;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function requestJson<T>(path: string, init?: RequestInit): Promise<{ status: number; data: T | null; networkError: boolean }> {
  try {
    const response = await apiFetch(path, {
      ...init,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
    let data: T | null = null;
    try {
      data = (await response.json()) as T;
    } catch {
      data = null;
    }
    return { status: response.status, data, networkError: false };
  } catch {
    return { status: 0, data: null, networkError: true };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [apiAvailable, setApiAvailable] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false);
  const userRef = useRef<SessionUser | null>(null);
  userRef.current = user;
  const authRequestSeqRef = useRef(0);
  const unreadNotifications = notifications.filter((item) => !item.readAt).length;

  const refreshAuth = useCallback(async () => {
    const seq = ++authRequestSeqRef.current;
    const result = await requestJson<AuthResponse>('/api/auth', { method: 'GET' });
    // Nur die Antwort der neuesten Anfrage anwenden (Fokus + Polling + Retry parallel).
    if (seq !== authRequestSeqRef.current) return;
    if (result.data?.storageUnavailable || result.status === 503) {
      // Speicher-Ausfall: API ist grundsätzlich da, aber Konten sind nicht lesbar.
      setApiAvailable(true);
      setSetupRequired(false);
      setStorageError(
        result.data?.error ||
          'Der Datenspeicher ist gerade nicht erreichbar. Bestehende Konten bleiben erhalten – bitte versuche es in Kürze erneut.',
      );
      setLoading(false);
      return;
    }
    if (result.networkError || result.status === 404 || result.status >= 500) {
      setApiAvailable(false);
      setLoading(false);
      return;
    }
    setApiAvailable(true);
    if (result.data?.ok) {
      setStorageError(null);
      setUser(result.data.user ?? null);
      setSetupRequired(Boolean(result.data.setupRequired));
    } else {
      setUser(null);
    }
    setLoading(false);
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!userRef.current) {
      setUnreadMessages(0);
      return;
    }
    const result = await requestJson<{ ok?: boolean } & MessagesOverview>('/api/messages', { method: 'GET' });
    if (result.data?.ok && Array.isArray(result.data.conversations)) {
      setUnreadMessages(result.data.conversations.reduce((sum, item) => sum + (item.unreadCount || 0), 0));
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    const currentUser = userRef.current;
    if (!currentUser) {
      setNotifications([]);
      return;
    }
    const result = await requestJson<{ ok?: boolean; notifications?: AppNotification[] }>('/api/notifications', {
      method: 'GET',
    });
    // Antwort für ein inzwischen abgemeldetes Konto verwerfen.
    if (userRef.current?.id !== currentUser.id) return;
    if (result.data?.ok && Array.isArray(result.data.notifications)) {
      setNotifications(result.data.notifications);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
    // Beim Zurückkehren in den Tab Konto-Daten (Rolle, Mitarbeiter-Typ,
    // Urlaubsanspruch) frisch laden, damit Änderungen der Studioleitung ankommen.
    const onFocus = () => {
      void refreshAuth();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshAuth]);

  useEffect(() => {
    if (!user) {
      setUnreadMessages(0);
      return;
    }
    void refreshUnread();
    const timer = window.setInterval(() => {
      void refreshUnread();
    }, 15000);
    const onFocus = () => {
      void refreshUnread();
    };
    const onMessagesChanged = () => {
      void refreshUnread();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('stempel:messages-updated', onMessagesChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('stempel:messages-updated', onMessagesChanged);
    };
  }, [user, refreshUnread]);

  const notifyMessagesChanged = useCallback(() => {
    window.dispatchEvent(new Event('stempel:messages-updated'));
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setNotificationsLoading(false);
      setNotificationPanelOpen(false);
      return;
    }
    setNotificationsLoading(true);
    void refreshNotifications().finally(() => {
      if (userRef.current?.id === user.id) setNotificationsLoading(false);
    });
    const timer = window.setInterval(() => {
      void refreshNotifications();
    }, 15000);
    const onFocus = () => {
      void refreshNotifications();
    };
    const onNotificationsChanged = () => {
      void refreshNotifications();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('stempel:notifications-updated', onNotificationsChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('stempel:notifications-updated', onNotificationsChanged);
    };
  }, [user, refreshNotifications]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!id) return;
      const nowIso = new Date().toISOString();
      setNotifications((current) =>
        current.map((item) => (item.id === id && !item.readAt ? { ...item, readAt: nowIso } : item)),
      );
      const result = await requestJson<{ ok?: boolean; notification?: AppNotification }>('/api/notifications', {
        method: 'POST',
        body: JSON.stringify({ id }),
      });
      if (result.data?.ok && result.data.notification) {
        const updated = result.data.notification;
        setNotifications((current) => current.map((item) => (item.id === id ? updated : item)));
      } else if (result.networkError || !result.data?.ok) {
        void refreshNotifications();
      }
    },
    [refreshNotifications],
  );

  const markAllNotificationsRead = useCallback(async () => {
    const nowIso = new Date().toISOString();
    setNotifications((current) =>
      current.map((item) => (item.readAt ? item : { ...item, readAt: nowIso })),
    );
    const result = await requestJson<{ ok?: boolean; updated?: number }>('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ all: true }),
    });
    if (result.networkError || !result.data?.ok) {
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  const login = useCallback(async (email: string, password: string): Promise<Result<SessionUser>> => {
    const result = await requestJson<AuthResponse>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'login', email, password }),
    });
    if (result.networkError || result.status === 0) {
      return { ok: false, error: 'Der Server ist gerade nicht erreichbar. Bitte versuche es erneut.' };
    }
    if (result.data?.ok && result.data.user) {
      setUser(result.data.user);
      setSetupRequired(false);
      setApiAvailable(true);
      return { ok: true, data: result.data.user };
    }
    if (result.data?.storageUnavailable || result.status === 503) {
      const msg = result.data?.error || 'Der Datenspeicher ist gerade nicht erreichbar. Bitte versuche es später erneut.';
      setStorageError(msg);
      return { ok: false, error: msg };
    }
    return { ok: false, error: result.data?.error || 'Die Anmeldung ist fehlgeschlagen.' };
  }, []);

  const setupStudio = useCallback(async (name: string, email: string, password: string): Promise<Result<SessionUser>> => {
    const result = await requestJson<AuthResponse>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'register', name, email, password }),
    });
    if (result.networkError || result.status === 0) {
      return { ok: false, error: 'Der Server ist gerade nicht erreichbar. Bitte versuche es erneut.' };
    }
    if (result.data?.ok && result.data.user) {
      setUser(result.data.user);
      setSetupRequired(false);
      setApiAvailable(true);
      return { ok: true, data: result.data.user };
    }
    if (result.data?.storageUnavailable || result.status === 503) {
      const msg = result.data?.error || 'Der Datenspeicher ist gerade nicht erreichbar. Bitte versuche es später erneut.';
      setStorageError(msg);
      return { ok: false, error: msg };
    }
    return { ok: false, error: result.data?.error || 'Das Studio konnte nicht eingerichtet werden.' };
  }, []);

  const logout = useCallback(async () => {
    await requestJson('/api/auth', { method: 'POST', body: JSON.stringify({ action: 'logout' }) });
    setUser(null);
    setUnreadMessages(0);
    setNotifications([]);
    setNotificationPanelOpen(false);
    setSetupRequired(false);
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<Result<SessionUser>> => {
      const result = await requestJson<AuthResponse>('/api/auth', {
        method: 'POST',
        body: JSON.stringify({ action: 'change-password', currentPassword, newPassword }),
      });
      if (result.networkError || result.status === 0) {
        return { ok: false, error: 'Der Server ist gerade nicht erreichbar. Bitte versuche es erneut.' };
      }
      if (result.data?.ok && result.data.user) {
        setUser(result.data.user);
        return { ok: true, data: result.data.user };
      }
      if (result.status === 401) {
        setUser(null);
        return { ok: false, error: 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.' };
      }
      return { ok: false, error: result.data?.error || 'Das Passwort konnte nicht geändert werden.' };
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      setupRequired,
      apiAvailable,
      storageError,
      login,
      setupStudio,
      logout,
      changePassword,
      refreshAuth,
      unreadMessages,
      refreshUnread,
      notifyMessagesChanged,
      notifications,
      unreadNotifications,
      notificationsLoading,
      notificationPanelOpen,
      setNotificationPanelOpen,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      user,
      loading,
      setupRequired,
      apiAvailable,
      storageError,
      login,
      setupStudio,
      logout,
      changePassword,
      refreshAuth,
      unreadMessages,
      refreshUnread,
      notifyMessagesChanged,
      notifications,
      unreadNotifications,
      notificationsLoading,
      notificationPanelOpen,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth muss innerhalb von AuthProvider verwendet werden.');
  return context;
}
