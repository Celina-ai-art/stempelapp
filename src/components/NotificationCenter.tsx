import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  Palmtree,
  RefreshCw,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import { EmptyState } from './EmptyState';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/format';
import type { AppNotification, NotificationType } from '../types';

export function notificationTone(
  type: NotificationType,
): 'approved' | 'rejected' | 'withdrawn' | 'requested' | 'corrected' {
  if (type === 'vacation-approved') return 'approved';
  if (type === 'vacation-rejected') return 'rejected';
  if (type === 'vacation-withdrawn') return 'withdrawn';
  if (type === 'time-corrected') return 'corrected';
  return 'requested';
}

export function NotificationIcon({ type, size = 16 }: { type: NotificationType; size?: number }) {
  if (type === 'vacation-approved') return <CheckCircle2 size={size} aria-hidden="true" />;
  if (type === 'vacation-rejected') return <XCircle size={size} aria-hidden="true" />;
  if (type === 'vacation-withdrawn') return <Undo2 size={size} aria-hidden="true" />;
  if (type === 'time-corrected') return <Clock size={size} aria-hidden="true" />;
  return <Palmtree size={size} aria-hidden="true" />;
}

/** Glocke für Seitenleiste (Desktop) und mobile Topbar. */
export function NotificationBell({ variant = 'topbar' }: { variant?: 'topbar' | 'sidebar' }) {
  const { user, unreadNotifications, notificationPanelOpen, setNotificationPanelOpen } = useAuth();
  if (!user) return null;
  const label =
    unreadNotifications > 0
      ? `${unreadNotifications} ungelesene ${unreadNotifications === 1 ? 'Benachrichtigung' : 'Benachrichtigungen'}`
      : 'Benachrichtigungen';
  const className = variant === 'sidebar' ? 'sidebar__theme sidebar__bell' : 'icon-btn icon-btn--soft notif-bell';
  return (
    <button
      type="button"
      className={className}
      onClick={() => setNotificationPanelOpen(!notificationPanelOpen)}
      aria-label={label}
      aria-expanded={notificationPanelOpen}
      aria-haspopup="dialog"
      title="Benachrichtigungen"
    >
      <Bell size={variant === 'sidebar' ? 17 : 18} aria-hidden="true" />
      {unreadNotifications > 0 && (
        <span className="notif-bell__badge" aria-hidden="true">
          {unreadNotifications > 9 ? '9+' : unreadNotifications}
        </span>
      )}
    </button>
  );
}

/**
 * Einziges Benachrichtigungsfenster der App: Glocken-Panel (fix positioniert,
 * damit es nicht von der scrollbaren Seitenleiste abgeschnitten wird) und ein
 * automatisch aufploppender Hinweis bei neuen Benachrichtigungen.
 */
export function NotificationCenter() {
  const {
    user,
    notifications,
    unreadNotifications,
    notificationsLoading,
    notificationPanelOpen,
    setNotificationPanelOpen,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAuth();
  const navigate = useNavigate();
  const [popup, setPopup] = useState<AppNotification | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedForRef = useRef<string | null>(null);

  // Neue ungelesene Benachrichtigungen einmal pro Browser-Sitzung aufploppen lassen.
  useEffect(() => {
    if (!user) {
      initializedForRef.current = null;
      seenIdsRef.current = new Set();
      setPopup(null);
      return;
    }
    if (notificationsLoading) return;
    const storageKey = `stempel.notif.seen.${user.id}`;
    if (initializedForRef.current !== user.id) {
      initializedForRef.current = user.id;
      let saved: string[] = [];
      try {
        const raw = window.sessionStorage.getItem(storageKey);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        saved = Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
      } catch {
        saved = [];
      }
      seenIdsRef.current = new Set(saved);
    }
    const unseen = notifications.filter((item) => !item.readAt && !seenIdsRef.current.has(item.id));
    if (unseen.length === 0) return;
    for (const item of unseen) seenIdsRef.current.add(item.id);
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(Array.from(seenIdsRef.current).slice(-120)));
    } catch {
      // sessionStorage ist optional (z. B. privater Modus).
    }
    setPopup(unseen[0]);
  }, [notifications, notificationsLoading, user]);

  useEffect(() => {
    if (!popup) return;
    const timer = window.setTimeout(() => setPopup(null), 12000);
    return () => window.clearTimeout(timer);
  }, [popup?.id]);

  useEffect(() => {
    if (!notificationPanelOpen) return;
    void refreshNotifications();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotificationPanelOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notificationPanelOpen, refreshNotifications, setNotificationPanelOpen]);

  const openNotification = (item: AppNotification) => {
    void markNotificationRead(item.id);
    setPopup(null);
    setNotificationPanelOpen(false);
    if (item.requestId) window.dispatchEvent(new Event('stempel:vacations-updated'));
    if (item.type === 'time-corrected') window.dispatchEvent(new Event('stempel:timesheet-updated'));
    navigate(item.link.startsWith('/') ? item.link : '/abwesenheiten');
  };

  if (!user) return null;

  return (
    <>
      {popup && !notificationPanelOpen && (
        <div className="notif-pop" role="status" aria-live="polite">
          <span className={`notif-icon notif-icon--${notificationTone(popup.type)}`} aria-hidden="true">
            <NotificationIcon type={popup.type} size={18} />
          </span>
          <div className="notif-pop__body">
            <span className="notif-pop__kicker">Neue Benachrichtigung</span>
            <strong>{popup.title}</strong>
            <p>{popup.message}</p>
          </div>
          <div className="notif-pop__actions">
            <button type="button" className="btn btn--primary btn--sm" onClick={() => openNotification(popup)}>
              Ansehen <ArrowRight size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--soft notif-pop__close"
              onClick={() => setPopup(null)}
              aria-label="Benachrichtigung schließen"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {notificationPanelOpen && (
        <>
          <div
            className="notif-backdrop"
            aria-hidden="true"
            onClick={() => setNotificationPanelOpen(false)}
          />
          <section className="notif-panel" role="dialog" aria-modal="false" aria-label="Benachrichtigungen">
            <header className="notif-panel__head">
              <div className="notif-panel__title">
                <span className="notif-panel__icon" aria-hidden="true">
                  <Bell size={17} />
                </span>
                <div>
                  <strong>Benachrichtigungen</strong>
                  <small>
                    {unreadNotifications > 0
                      ? `${unreadNotifications} ungelesen`
                      : 'Alles gelesen'}
                  </small>
                </div>
              </div>
              <div className="notif-panel__actions">
                <button
                  type="button"
                  className="icon-btn icon-btn--soft"
                  onClick={() => void refreshNotifications()}
                  aria-label="Benachrichtigungen aktualisieren"
                  title="Aktualisieren"
                >
                  <RefreshCw size={15} className={notificationsLoading ? 'spin' : undefined} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => void markAllNotificationsRead()}
                  disabled={unreadNotifications === 0}
                >
                  <CheckCheck size={15} aria-hidden="true" /> Alle gelesen
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--soft"
                  onClick={() => setNotificationPanelOpen(false)}
                  aria-label="Benachrichtigungen schließen"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="notif-panel__list">
              {notificationsLoading && notifications.length === 0 ? (
                <div className="notif-panel__state">
                  <RefreshCw size={18} className="spin" aria-hidden="true" />
                  <p>Benachrichtigungen werden geladen …</p>
                </div>
              ) : notifications.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Bell size={22} />}
                  title="Keine Benachrichtigungen"
                  description="Sobald ein Urlaubsantrag eingereicht, genehmigt oder abgelehnt wird, erscheint die Nachricht hier."
                />
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`notif-item ${item.readAt ? '' : 'is-unread'}`}
                    onClick={() => openNotification(item)}
                  >
                    <span className={`notif-icon notif-icon--${notificationTone(item.type)}`} aria-hidden="true">
                      <NotificationIcon type={item.type} size={17} />
                    </span>
                    <span className="notif-item__body">
                      <span className="notif-item__top">
                        <strong>{item.title}</strong>
                        {!item.readAt && <span className="notif-item__dot" aria-label="Ungelesen" />}
                      </span>
                      <span className="notif-item__message">{item.message}</span>
                      <span className="notif-item__time">{formatDateTime(item.createdAt)}</span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>
        </>
      )}
    </>
  );
}
