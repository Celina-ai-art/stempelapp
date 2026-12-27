import { apiFetch } from '../lib/api';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Lock,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';
import { formatClock, initialsOf } from '../lib/format';
import { toDateKey } from '../lib/time';
import type { ChatMessage, ConversationSummary, DirectoryUser, MessagesOverview, UserRole } from '../types';

interface ThreadResponse {
  ok: boolean;
  meId: string;
  peer: DirectoryUser;
  messages: ChatMessage[];
}

interface SendResponse {
  ok: boolean;
  message: ChatMessage;
  error?: string;
}

interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const response = await apiFetch(path, {
      ...init,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    let data: T | null = null;
    try {
      data = (await response.json()) as T;
    } catch {
      data = null;
    }
    const error =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : undefined;
    return { ok: response.ok, status: response.status, data, error };
  } catch {
    return { ok: false, status: 0, data: null, error: 'Der Server ist gerade nicht erreichbar. Bitte prüfe deine Verbindung.' };
  }
}

function roleLabel(role: UserRole): string {
  return role === 'chef' ? 'Studioleitung' : 'Mitarbeiter:in';
}

function listTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  if (toDateKey(date) === toDateKey(now)) return format(date, 'HH:mm');
  const diffDays = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) / 86400000);
  if (diffDays === 1) return 'Gestern';
  if (diffDays < 7) return format(date, 'EEE', { locale: de });
  return format(date, 'dd.MM.yy');
}

function dayLabel(date: Date): string {
  const key = toDateKey(date);
  const now = new Date();
  if (key === toDateKey(now)) return 'Heute';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (key === toDateKey(yesterday)) return 'Gestern';
  return format(date, 'EEEE, d. MMMM yyyy', { locale: de });
}

interface PersonEntry {
  peer: DirectoryUser;
  conversation: ConversationSummary | null;
}

export function MessagesScreen() {
  const { user, refreshAuth, refreshUnread, notifyMessagesChanged } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [overview, setOverview] = useState<MessagesOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [activePeerId, setActivePeerId] = useState<string | null>(() => searchParams.get('mit'));
  const [peer, setPeer] = useState<DirectoryUser | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastCountRef = useRef(0);
  const activePeerRef = useRef<string | null>(activePeerId);
  activePeerRef.current = activePeerId;

  const loadOverview = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    const result = await apiRequest<{ ok: boolean } & MessagesOverview>('/api/messages', { method: 'GET' });
    if (result.status === 401) {
      await refreshAuth();
      return;
    }
    if (result.ok && result.data?.ok) {
      setOverview({ conversations: result.data.conversations ?? [], directory: result.data.directory ?? [] });
      setOverviewError(null);
    } else if (!showSpinner) {
      setOverviewError(result.error || 'Nachrichten konnten nicht geladen werden.');
    }
    setLoadingOverview(false);
    if (showSpinner) setRefreshing(false);
  }, [refreshAuth]);

  useEffect(() => {
    void loadOverview();
    const timer = window.setInterval(() => void loadOverview(), 6000);
    const onFocus = () => void loadOverview();
    const onChanged = () => void loadOverview();
    window.addEventListener('focus', onFocus);
    window.addEventListener('stempel:messages-updated', onChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('stempel:messages-updated', onChanged);
    };
  }, [loadOverview]);

  // Aktiven Chat laden und regelmäßig auf neue Nachrichten prüfen
  useEffect(() => {
    if (!activePeerId) {
      setPeer(null);
      setMessages([]);
      setThreadLoading(false);
      setThreadError(null);
      setSendError(null);
      lastCountRef.current = 0;
      return;
    }

    let cancelled = false;
    const peerId = activePeerId;
    setThreadLoading(true);
    setThreadError(null);
    setSendError(null);
    lastCountRef.current = 0;

    const run = async (silent: boolean) => {
      const result = await apiRequest<ThreadResponse>(`/api/messages?with=${encodeURIComponent(peerId)}`, { method: 'GET' });
      if (cancelled) return;
      if (result.status === 401) {
        await refreshAuth();
        return;
      }
      if (result.ok && result.data?.ok) {
        setPeer(result.data.peer);
        setMessages(result.data.messages ?? []);
        setThreadError(null);
        // Der Server hat eingehende Nachrichten als gelesen markiert – Zähler und Liste direkt nachziehen.
        void refreshUnread();
        void loadOverview();
        if (!silent) notifyMessagesChanged();
      } else if (!silent) {
        setThreadError(result.error || 'Der Chat konnte nicht geladen werden.');
      }
      setThreadLoading(false);
    };

    void run(false);
    const timer = window.setInterval(() => void run(true), 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activePeerId, loadOverview, refreshAuth, refreshUnread, notifyMessagesChanged]);

  // Automatisch ans Ende scrollen, wenn neue Nachrichten hinzukommen oder der Chat gewechselt wird
  useEffect(() => {
    if (messages.length > lastCountRef.current || (messages.length > 0 && lastCountRef.current === 0)) {
      bottomRef.current?.scrollIntoView({ block: 'end', behavior: lastCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    lastCountRef.current = messages.length;
  }, [messages]);

  const people = useMemo<PersonEntry[]>(() => {
    if (!overview) return [];
    const convMap = new Map(overview.conversations.map((item) => [item.peer.id, item]));
    const map = new Map<string, PersonEntry>();
    for (const directoryUser of overview.directory) {
      map.set(directoryUser.id, { peer: directoryUser, conversation: convMap.get(directoryUser.id) ?? null });
    }
    for (const conversation of overview.conversations) {
      if (!map.has(conversation.peer.id)) {
        map.set(conversation.peer.id, { peer: conversation.peer, conversation });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const aLast = a.conversation?.lastMessage?.createdAt;
      const bLast = b.conversation?.lastMessage?.createdAt;
      if (aLast && bLast) return Date.parse(bLast) - Date.parse(aLast);
      if (aLast) return -1;
      if (bLast) return 1;
      return a.peer.name.localeCompare(b.peer.name, 'de');
    });
  }, [overview]);

  const filteredPeople = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return people;
    return people.filter((item) => {
      const haystack = [
        item.peer.name,
        roleLabel(item.peer.role),
        item.conversation?.lastMessage?.text ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [people, search]);

  if (!user) return null;

  const selectPeer = (peerId: string | null) => {
    setActivePeerId(peerId);
    setDraft('');
    setSendError(null);
    if (peerId) setSearchParams({ mit: peerId }, { replace: true });
    else setSearchParams({}, { replace: true });
  };

  const handleSend = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const targetPeerId = activePeerId;
    const text = draft.trim();
    if (!targetPeerId || !text || sending) return;
    if (peer && peer.active === false) return;
    if (text.length > 2000) {
      setSendError('Eine Nachricht darf höchstens 2.000 Zeichen lang sein.');
      return;
    }
    setSending(true);
    setSendError(null);
    const result = await apiRequest<SendResponse>('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ to: targetPeerId, text }),
    });
    if (activePeerRef.current !== targetPeerId) {
      setSending(false);
      return;
    }
    setSending(false);
    if (result.status === 401) {
      await refreshAuth();
      return;
    }
    if (!result.ok || !result.data?.message) {
      setSendError(result.error || 'Die Nachricht konnte nicht gesendet werden.');
      return;
    }
    const sent = result.data.message;
    setMessages((current) => (current.some((item) => item.id === sent.id) ? current : [...current, sent]));
    setDraft('');
    void loadOverview();
    void refreshUnread();
    notifyMessagesChanged();
    textareaRef.current?.focus();
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  };

  const noPeople = people.length === 0;

  return (
    <div className="page page--messages">
      <PageHeader
        eyebrow="Privatnachrichten"
        title={
          <>
            Dein <em>Postfach.</em>
          </>
        }
        subtitle="Private 1:1-Nachrichten mit Kolleg:innen und der Studioleitung – nur du und die Person, mit der du schreibst, können den Verlauf lesen."
        actions={
          <button
            type="button"
            className="btn btn--soft"
            onClick={() => void loadOverview(true)}
            disabled={refreshing}
          >
            <RefreshCw size={16} className={refreshing ? 'spin' : undefined} aria-hidden="true" /> Aktualisieren
          </button>
        }
      />

      <div className={`chat-layout ${activePeerId ? 'has-thread' : ''}`}>
        <aside className="chat-side" aria-label="Unterhaltungen">
          <div className="chat-side__head">
            <div className="chat-side__title-row">
              <h2>Nachrichten</h2>
              <span className="chat-side__count">{people.length}</span>
            </div>
            <div className="input-wrap">
              <Search size={16} className="input-wrap__icon" aria-hidden="true" />
              <input
                type="search"
                className="input input--with-icon chat-search"
                placeholder="Person oder Nachricht suchen …"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Unterhaltungen durchsuchen"
              />
            </div>
          </div>

          <div className="chat-side__list">
            {loadingOverview ? (
              <div className="chat-side__state">
                <RefreshCw size={18} className="spin" aria-hidden="true" /> Wird geladen …
              </div>
            ) : overviewError && !overview ? (
              <div className="chat-side__state chat-side__state--error">
                <AlertCircle size={18} aria-hidden="true" /> {overviewError}
              </div>
            ) : noPeople ? (
              <div className="chat-side__state chat-side__state--empty">
                <UsersRound size={22} aria-hidden="true" />
                <strong>Noch niemand da</strong>
                <span>
                  {user.role === 'chef'
                    ? 'Lege im Team-Bereich Mitarbeiter:innen an.'
                    : 'Deine Studioleitung kann weitere Zugänge anlegen.'}
                </span>
                {user.role === 'chef' && (
                  <Link to="/team?neu=1" className="btn btn--primary btn--xs">
                    <UserPlus size={14} aria-hidden="true" /> Mitarbeiter:in anlegen
                  </Link>
                )}
              </div>
            ) : filteredPeople.length === 0 ? (
              <div className="chat-side__state">
                <Search size={18} aria-hidden="true" /> Keine Person gefunden.
              </div>
            ) : (
              filteredPeople.map(({ peer: person, conversation }) => {
                const last = conversation?.lastMessage ?? null;
                const unread = conversation?.unreadCount ?? 0;
                const isActive = activePeerId === person.id;
                return (
                  <button
                    key={person.id}
                    type="button"
                    className={`chat-item ${isActive ? 'is-active' : ''} ${unread > 0 ? 'has-unread' : ''}`}
                    onClick={() => selectPeer(person.id)}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    <span className="chat-avatar" style={{ backgroundColor: person.color }} aria-hidden="true">
                      {initialsOf(person.name)}
                    </span>
                    <span className="chat-item__body">
                      <span className="chat-item__top">
                        <strong>{person.name}</strong>
                        <span className="chat-item__time">{last ? listTime(last.createdAt) : ''}</span>
                      </span>
                      <span className="chat-item__bottom">
                        <span className="chat-item__preview">
                          {last
                            ? `${last.from === user.id ? 'Du: ' : ''}${last.text}`
                            : `${roleLabel(person.role)} · Noch keine Nachrichten`}
                        </span>
                        {unread > 0 && <span className="chat-item__unread">{unread > 99 ? '99+' : unread}</span>}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <div className="chat-side__foot">
            <Lock size={13} aria-hidden="true" /> Privat · nur für die Beteiligten sichtbar
          </div>
        </aside>

        <section className="chat-main" aria-label="Chatverlauf">
          {!activePeerId ? (
            <div className="chat-placeholder">
              {noPeople && !loadingOverview ? (
                <EmptyState
                  icon={<UsersRound size={26} />}
                  title="Dein Postfach wartet auf das Team"
                  description={
                    user.role === 'chef'
                      ? 'Sobald du Mitarbeiter:innen im Team-Bereich anlegst, kannst du ihnen hier privat schreiben.'
                      : 'Sobald weitere Personen im Studio angelegt sind, kannst du ihnen hier privat schreiben.'
                  }
                  action={
                    user.role === 'chef' ? (
                      <Link to="/team?neu=1" className="btn btn--primary">
                        <UserPlus size={17} aria-hidden="true" /> Team einrichten
                      </Link>
                    ) : undefined
                  }
                />
              ) : (
                <>
                  <span className="chat-placeholder__icon" aria-hidden="true">
                    <MessageCircle size={28} />
                  </span>
                  <h2>Wähle eine Person aus</h2>
                  <p>
                    Wähle links eine Kollegin, einen Kollegen oder die Studioleitung aus – oder starte eine neue
                    private Unterhaltung.
                  </p>
                  <div className="chat-placeholder__privacy">
                    <Lock size={14} aria-hidden="true" /> Nur du und dein Gegenüber können mitlesen.
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              <header className="chat-head">
                <button
                  type="button"
                  className="icon-btn icon-btn--ghost chat-back"
                  onClick={() => selectPeer(null)}
                  aria-label="Zurück zur Nachrichtenübersicht"
                >
                  <ArrowLeft size={19} aria-hidden="true" />
                </button>
                {peer ? (
                  <>
                    <span className="chat-avatar chat-avatar--sm" style={{ backgroundColor: peer.color }} aria-hidden="true">
                      {initialsOf(peer.name)}
                    </span>
                    <div className="chat-head__text">
                      <div className="chat-head__name-row">
                        <strong>{peer.name}</strong>
                        <span className="chat-privacy">
                          <Lock size={11} aria-hidden="true" /> Privat
                        </span>
                      </div>
                      <span className="chat-head__sub">
                        {roleLabel(peer.role)}
                        {peer.active === false ? ' · Konto deaktiviert' : ` · Nur du und ${peer.name.split(/\s+/)[0]} sehen diesen Chat`}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="chat-head__text">
                    <strong>Chat wird geladen …</strong>
                  </div>
                )}
              </header>

              <div className="chat-messages" role="log" aria-live="polite" aria-label="Nachrichtenverlauf">
                {threadLoading && messages.length === 0 ? (
                  <div className="chat-thread-state">
                    <RefreshCw size={20} className="spin" aria-hidden="true" />
                    <span>Nachrichten werden geladen …</span>
                  </div>
                ) : threadError && messages.length === 0 ? (
                  <div className="chat-thread-state chat-thread-state--error">
                    <AlertCircle size={20} aria-hidden="true" />
                    <span>{threadError}</span>
                    <button type="button" className="btn btn--soft btn--sm" onClick={() => selectPeer(null)}>
                      Zur Übersicht
                    </button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="chat-thread-state chat-thread-state--empty">
                    <span className="chat-placeholder__icon" aria-hidden="true">
                      <Lock size={22} />
                    </span>
                    <strong>Noch keine Nachrichten</strong>
                    <span>
                      Schreibe {peer ? peer.name.split(/\s+/)[0] : 'die erste Person'} die erste private Nachricht. Nur
                      ihr beide könnt diesen Verlauf sehen.
                    </span>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const own = message.from === user.id;
                    const previous = messages[index - 1];
                    const showDay = !previous || toDateKey(new Date(previous.createdAt)) !== toDateKey(new Date(message.createdAt));
                    const date = new Date(message.createdAt);
                    return (
                      <Fragment key={message.id}>
                        {showDay && (
                          <div className="chat-day">
                            <span>{dayLabel(date)}</span>
                          </div>
                        )}
                        <div className={`msg-row ${own ? 'is-own' : 'is-peer'}`}>
                          {!own && (
                            <span
                              className="msg-avatar"
                              style={{ backgroundColor: peer?.color ?? '#5b6475' }}
                              aria-hidden="true"
                            >
                              {initialsOf(peer?.name ?? '')}
                            </span>
                          )}
                          <div className="msg-bubble">
                            <p>{message.text}</p>
                            <span className="msg-meta">
                              <span>{formatClock(message.createdAt)}</span>
                              {own &&
                                (message.readAt ? (
                                  <span className="msg-status msg-status--read">
                                    <CheckCheck size={14} aria-hidden="true" /> Gelesen
                                  </span>
                                ) : (
                                  <span className="msg-status">
                                    <Check size={13} aria-hidden="true" /> Gesendet
                                  </span>
                                ))}
                            </span>
                          </div>
                        </div>
                      </Fragment>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {peer?.active === false ? (
                <div className="chat-composer chat-composer--disabled">
                  <Lock size={16} aria-hidden="true" />
                  <span>Dieses Konto ist deaktiviert. Der Verlauf bleibt lesbar, neue Nachrichten sind nicht möglich.</span>
                </div>
              ) : (
                <form className="chat-composer" onSubmit={(event) => void handleSend(event)}>
                  {sendError && (
                    <div className="form-error chat-composer__error" role="alert">
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>{sendError}</span>
                    </div>
                  )}
                  <div className="chat-composer__row">
                    <textarea
                      ref={textareaRef}
                      className="input textarea chat-composer__input"
                      rows={1}
                      placeholder={peer ? `Private Nachricht an ${peer.name.split(/\s+/)[0]} …` : 'Nachricht schreiben …'}
                      value={draft}
                      maxLength={2000}
                      onChange={(event) => {
                        setDraft(event.target.value);
                        setSendError(null);
                        const element = event.currentTarget;
                        element.style.height = 'auto';
                        element.style.height = `${Math.min(element.scrollHeight, 132)}px`;
                      }}
                      onKeyDown={handleComposerKeyDown}
                      aria-label="Nachricht schreiben"
                      disabled={sending}
                    />
                    <button
                      type="submit"
                      className="btn btn--primary chat-send"
                      disabled={sending || draft.trim().length === 0 || !peer}
                      aria-label="Nachricht senden"
                    >
                      {sending ? <RefreshCw size={18} className="spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
                      <span>Senden</span>
                    </button>
                  </div>
                  <div className="chat-composer__hint">
                    <span>
                      <Lock size={12} aria-hidden="true" /> Privat – nur du und {peer ? peer.name.split(/\s+/)[0] : 'dein Gegenüber'}
                    </span>
                    <span className="chat-composer__keys">Enter senden · Shift + Enter neue Zeile</span>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
