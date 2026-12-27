import { apiFetch } from '../lib/api';
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Inbox,
  Lightbulb,
  MessageSquareHeart,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_RESPONSE_MAX,
  FEEDBACK_TEXT_MAX,
  FEEDBACK_TITLE_MAX,
  feedbackCategoryInfo,
  feedbackDisplayTitle,
  feedbackStatusLabel,
  formatFeedbackDate,
  validateFeedbackDraft,
} from '../lib/feedback';
import { initialsOf, pluralize } from '../lib/format';
import type { FeedbackCategory, FeedbackItem, FeedbackStatus } from '../types';

interface FeedbackListResponse {
  ok: boolean;
  items?: FeedbackItem[];
  isChef?: boolean;
  error?: string;
}

interface FeedbackItemResponse {
  ok: boolean;
  item?: FeedbackItem;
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
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'Der Server ist gerade nicht erreichbar. Bitte prüfe deine Verbindung.',
    };
  }
}

type FeedbackFilter = 'all' | FeedbackStatus;

interface FeedbackCardProps {
  item: FeedbackItem;
  isChef: boolean;
  onUpdated: (item: FeedbackItem) => void;
  onDeleted: (id: string) => void;
}

function FeedbackCard({ item, isChef, onUpdated, onDeleted }: FeedbackCardProps) {
  const { toast } = useToast();
  const replyId = useId();
  const info = feedbackCategoryInfo(item.category);
  const [reply, setReply] = useState(item.response);
  const [savingReply, setSavingReply] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setReply(item.response);
  }, [item.response]);

  const patchItem = async (payload: Record<string, unknown>, successMessage: string) => {
    const result = await apiRequest<FeedbackItemResponse>('/api/feedback', {
      method: 'PATCH',
      body: JSON.stringify({ id: item.id, ...payload }),
    });
    if (result.ok && result.data?.item) {
      onUpdated(result.data.item);
      setCardError(null);
      toast(successMessage);
      return true;
    }
    setCardError(result.error || 'Die Änderung konnte nicht gespeichert werden.');
    return false;
  };

  const handleSaveReply = async () => {
    if (savingReply) return;
    setSavingReply(true);
    await patchItem(
      { response: reply },
      reply.trim() ? 'Antwort gespeichert – die Person sieht sie in ihrem Bereich.' : 'Antwort entfernt.',
    );
    setSavingReply(false);
  };

  const handleToggleStatus = async () => {
    if (savingStatus) return;
    setSavingStatus(true);
    const nextStatus: FeedbackStatus = item.status === 'done' ? 'open' : 'done';
    await patchItem({ status: nextStatus }, nextStatus === 'done' ? 'Als umgesetzt markiert.' : 'Wieder geöffnet.');
    setSavingStatus(false);
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    const result = await apiRequest<{ ok: boolean }>(`/api/feedback?id=${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
    });
    if (result.ok) {
      onDeleted(item.id);
      toast('Eintrag gelöscht.', 'info');
      return;
    }
    setDeleting(false);
    setCardError(result.error || 'Der Eintrag konnte nicht gelöscht werden.');
  };

  const replyDirty = reply.trim() !== item.response.trim();
  const roleText = item.authorRole === 'chef' ? 'Studioleitung' : 'Mitarbeiter:in';

  return (
    <article className={`feedback-item ${item.status === 'done' ? 'is-done' : ''}`}>
      <header className="feedback-item__top">
        <span className={`badge ${info.className}`}>{info.short}</span>
        <span className={`badge ${item.status === 'done' ? 'badge--mint' : 'badge--pending'}`}>
          {feedbackStatusLabel(item.status)}
        </span>
        <span className="feedback-item__date">{formatFeedbackDate(item.createdAt)}</span>
      </header>

      <h3 className="feedback-item__title">{feedbackDisplayTitle(item)}</h3>
      <p className="feedback-item__text">{item.text}</p>

      <div className="feedback-item__meta">
        <span className="avatar feedback-item__avatar" style={{ backgroundColor: '#e7e4db', color: '#333' }} aria-hidden="true">
          {initialsOf(item.authorName || '?')}
        </span>
        <span>
          <strong>{isChef ? item.authorName : 'Von dir geteilt'}</strong>
          {isChef ? ` · ${roleText}` : ' · nur für dich und die Studioleitung sichtbar'}
        </span>
      </div>

      {item.response && (
        <div className="feedback-item__response">
          <span className="feedback-item__response-label">
            <MessageSquareHeart size={14} aria-hidden="true" />
            Antwort der Studioleitung
            {item.respondedByName ? ` · ${item.respondedByName}` : ''}
          </span>
          <p>{item.response}</p>
        </div>
      )}

      {isChef && (
        <div className="feedback-item__manage">
          <label className="form-label" htmlFor={replyId}>
            Antwort an {item.authorName.split(/\s+/)[0] || item.authorName} (optional)
          </label>
          <textarea
            id={replyId}
            className="input textarea"
            rows={2}
            maxLength={FEEDBACK_RESPONSE_MAX}
            placeholder="Kurze Rückmeldung, z. B. „Kommt in die nächste Version.“"
            value={reply}
            onChange={(event) => {
              setReply(event.target.value);
              setCardError(null);
            }}
          />
          {cardError && (
            <div className="form-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{cardError}</span>
            </div>
          )}
          <div className="feedback-item__actions">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => void handleSaveReply()}
              disabled={savingReply || !replyDirty}
            >
              <Send size={14} aria-hidden="true" /> {savingReply ? 'Speichert …' : 'Antwort speichern'}
            </button>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => void handleToggleStatus()}
              disabled={savingStatus}
            >
              {item.status === 'done' ? (
                <>
                  <Clock size={14} aria-hidden="true" /> Wieder öffnen
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} aria-hidden="true" /> Als umgesetzt markieren
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm feedback-item__delete"
              onClick={() => setConfirmDelete(true)}
              disabled={deleting}
            >
              <Trash2 size={14} aria-hidden="true" /> Löschen
            </button>
          </div>
        </div>
      )}

      {!isChef && (
        <div className="feedback-item__foot">
          <button
            type="button"
            className="text-link feedback-item__remove"
            onClick={() => setConfirmDelete(true)}
            disabled={deleting}
          >
            <Trash2 size={13} aria-hidden="true" /> Eintrag löschen
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
        title="Eintrag löschen?"
        message="Dein Eintrag wird für dich und die Studioleitung entfernt. Das lässt sich nicht rückgängig machen."
        confirmLabel="Eintrag löschen"
      />
    </article>
  );
}

export function FeedbackScreen() {
  const { user } = useAuth();
  const { toast } = useToast();
  const categoryId = useId();
  const titleId = useId();
  const textId = useId();

  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isChef, setIsChef] = useState(user?.role === 'chef');

  const [category, setCategory] = useState<FeedbackCategory>('idee');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [filter, setFilter] = useState<FeedbackFilter>('all');

  const loadItems = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    const result = await apiRequest<FeedbackListResponse>('/api/feedback', { method: 'GET' });
    if (result.ok && result.data?.ok && Array.isArray(result.data.items)) {
      setItems(result.data.items);
      setIsChef(Boolean(result.data.isChef));
      setLoadError(null);
    } else {
      setLoadError(result.error || 'Eure Einträge konnten nicht geladen werden.');
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void loadItems();
    const timer = window.setInterval(() => void loadItems(), 30000);
    const onFocus = () => void loadItems();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadItems]);

  const counts = useMemo(() => {
    const open = items.filter((item) => item.status === 'open').length;
    return { all: items.length, open, done: items.length - open };
  }, [items]);

  const visibleItems = useMemo(
    () => (filter === 'all' ? items : items.filter((item) => item.status === filter)),
    [items, filter],
  );

  const selectedCategory = feedbackCategoryInfo(category);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const draft = validateFeedbackDraft({ category, title, text });
    if (!draft.ok) {
      setFormError(draft.error);
      return;
    }
    setSending(true);
    setFormError(null);
    const result = await apiRequest<FeedbackItemResponse>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(draft.data),
    });
    setSending(false);
    if (result.ok && result.data?.item) {
      const created = result.data.item;
      setItems((current) => (current.some((item) => item.id === created.id) ? current : [created, ...current]));
      setTitle('');
      setText('');
      setCategory('idee');
      setFilter('all');
      toast('Danke! Dein Eintrag ist bei der Studioleitung.');
      void loadItems();
      return;
    }
    setFormError(result.error || 'Dein Eintrag konnte nicht gesendet werden.');
    if (result.status === 401) toast('Bitte melde dich erneut an.', 'error');
  };

  const handleUpdated = (updated: FeedbackItem) => {
    setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleDeleted = (id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  };

  const firstName = user?.name.trim().split(/\s+/)[0] || '';

  return (
    <div className="page page--feedback">
      <PageHeader
        eyebrow="Ideen & Feedback"
        title={
          <>
            Ideen, die <em>weiterbringen.</em>
          </>
        }
        subtitle={
          isChef
            ? 'Was das Team über Stempel denkt und welche Ideen es gibt, um die App besser zu machen – direkt bei dir gesammelt.'
            : 'Teile deine Erfahrung mit Stempel und schicke der Studioleitung Ideen, wie die App noch besser wird.'
        }
        actions={
          <button
            type="button"
            className="btn btn--soft"
            onClick={() => void loadItems(true)}
            disabled={refreshing}
          >
            <RefreshCw size={16} className={refreshing ? 'spin' : undefined} aria-hidden="true" /> Aktualisieren
          </button>
        }
      />

      <div className="feedback-layout">
        <form className="card feedback-form" onSubmit={handleSubmit} noValidate>
          <header className="feedback-form__head">
            <span className="feedback-form__icon" aria-hidden="true">
              <Lightbulb size={21} />
            </span>
            <div>
              <p className="card-kicker">Neuer Eintrag</p>
              <h2 className="card-title">{firstName ? `${firstName}, was fällt dir auf?` : 'Was fällt dir auf?'}</h2>
              <p className="feedback-form__sub">
                {isChef
                  ? 'Auch die Studioleitung kann Ideen und Erfahrungen festhalten.'
                  : 'Ob große Idee, kleine Verbesserung oder Erfahrung aus dem Alltag – die Studioleitung liest jede Nachricht.'}
              </p>
            </div>
          </header>

          <div className="form-field">
            <label className="form-label" htmlFor={categoryId}>
              Kategorie
            </label>
            <select
              id={categoryId}
              className="input select"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as FeedbackCategory);
                setFormError(null);
              }}
            >
              {FEEDBACK_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <p className="form-hint">{selectedCategory.description}</p>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor={titleId}>
              Titel <span className="form-label__optional">(optional)</span>
            </label>
            <input
              id={titleId}
              className="input"
              type="text"
              maxLength={FEEDBACK_TITLE_MAX}
              placeholder="Kurzfassung, z. B. „Pausen-Erinnerung am Nachmittag“"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setFormError(null);
              }}
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor={textId}>
              Deine Idee oder Erfahrung
            </label>
            <textarea
              id={textId}
              className="input textarea"
              rows={5}
              maxLength={FEEDBACK_TEXT_MAX}
              placeholder="Beschreibe, was du erlebst, was besser klappen könnte oder welche Funktion du dir wünschst …"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setFormError(null);
              }}
            />
            <p className="form-hint feedback-form__counter">
              {text.trim().length} / {FEEDBACK_TEXT_MAX.toLocaleString('de-DE')} Zeichen
            </p>
          </div>

          {formError && (
            <div className="form-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div className="feedback-form__foot">
            <p className="feedback-form__privacy">
              <MessageSquareHeart size={15} aria-hidden="true" />
              {isChef
                ? 'Du siehst alle Einsendungen des Teams und kannst direkt antworten.'
                : 'Dein Eintrag geht nur an die Studioleitung – nicht an Kolleg:innen.'}
            </p>
            <button type="submit" className="btn btn--primary" disabled={sending}>
              <Send size={16} aria-hidden="true" /> {sending ? 'Wird gesendet …' : 'An Studioleitung senden'}
            </button>
          </div>
        </form>

        <section className="card feedback-list" aria-label={isChef ? 'Alle Einsendungen' : 'Deine Einsendungen'}>
          <header className="feedback-list__head">
            <div>
              <p className="card-kicker">{isChef ? 'Team-Feedback' : 'Dein Verlauf'}</p>
              <h2 className="card-title">
                {isChef ? 'Alle Einsendungen' : 'Deine Einsendungen'}{' '}
                <span className="feedback-list__count">{counts.all}</span>
              </h2>
            </div>
            {isChef && items.length > 0 && (
              <div className="segmented segmented--tabs feedback-filter" role="group" aria-label="Einsendungen filtern">
                {(
                  [
                    ['all', `Alle ${counts.all}`],
                    ['open', `Offen ${counts.open}`],
                    ['done', `Umgesetzt ${counts.done}`],
                  ] as Array<[FeedbackFilter, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`segmented__btn ${filter === value ? 'is-active' : ''}`}
                    onClick={() => setFilter(value)}
                    aria-pressed={filter === value}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </header>

          {loadError && (
            <div className="form-error feedback-list__error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          )}

          {loading ? (
            <div className="feedback-state">
              <RefreshCw size={20} className="spin" aria-hidden="true" />
              <p>Einträge werden geladen …</p>
            </div>
          ) : visibleItems.length > 0 ? (
            <div className="feedback-items">
              {visibleItems.map((item) => (
                <FeedbackCard
                  key={item.id}
                  item={item}
                  isChef={isChef}
                  onUpdated={handleUpdated}
                  onDeleted={handleDeleted}
                />
              ))}
            </div>
          ) : items.length > 0 && filter !== 'all' ? (
            <EmptyState
              compact
              icon={<Inbox size={22} />}
              title={filter === 'open' ? 'Nichts Offenes' : 'Noch nichts umgesetzt'}
              description={
                filter === 'open'
                  ? 'Alle Einsendungen sind bereits erledigt oder umgesetzt.'
                  : 'Sobald ein Eintrag als umgesetzt markiert ist, erscheint er hier.'
              }
            />
          ) : (
            <EmptyState
              compact
              icon={<Lightbulb size={22} />}
              title={isChef ? 'Noch keine Einsendungen' : 'Noch keine Ideen geteilt'}
              description={
                isChef
                  ? 'Sobald jemand aus dem Team eine Idee oder Erfahrung teilt, erscheint sie hier.'
                  : 'Teile deine erste Idee oder Erfahrung – dein Eintrag erscheint hier mit dem Bearbeitungsstand.'
              }
            />
          )}

          <p className="feedback-list__foot">
            <span>
              {isChef
                ? `${counts.all} ${pluralize(counts.all, 'Einsendung', 'Einsendungen')} · ${counts.open} offen · ${counts.done} umgesetzt`
                : `${counts.open} ${pluralize(counts.open, 'Eintrag', 'Einträge')} offen · ${counts.done} umgesetzt`}
            </span>
            <span>Nur für dich und die Studioleitung sichtbar</span>
          </p>
        </section>
      </div>
    </div>
  );
}
