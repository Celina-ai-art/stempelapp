import { apiFetch } from '../lib/api';
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coffee,
  History,
  Lock,
  Palmtree,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserRound,
  XCircle,
} from 'lucide-react';
import { ChefVacationInbox } from '../components/ChefVacationInbox';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatClock, formatDateMedium, formatDateTime, formatDateShort, initialsOf } from '../lib/format';
import { getProjectColor } from '../lib/palette';
import { combineDateAndTime, formatDateRange, toDateKey } from '../lib/time';
import type {
  AdminUser,
  AuditEvent,
  EmployerMember,
  ServerTimesheet,
  TimeEntry,
  VacationRequest,
} from '../types';

type Tab = 'urlaub' | 'zeiten' | 'protokoll';

interface MembersResponse {
  ok?: boolean;
  members?: EmployerMember[];
  error?: string;
}

interface DetailResponse {
  ok?: boolean;
  member?: AdminUser;
  timesheet?: ServerTimesheet | null;
  revision?: number;
  isSelf?: boolean;
  error?: string;
  conflict?: boolean;
}

interface AuditResponse {
  ok?: boolean;
  events?: AuditEvent[];
  error?: string;
}

interface HistoryResponse {
  ok?: boolean;
  requests?: VacationRequest[];
  error?: string;
}

interface DetailState {
  member: AdminUser;
  timesheet: ServerTimesheet | null;
  revision: number;
  isSelf: boolean;
}

interface CorrectionState {
  action: 'create' | 'update' | 'delete';
  entry: TimeEntry | null;
}

function parseKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function requestLabel(request: VacationRequest): string {
  if (request.status === 'approved') return 'Genehmigt';
  if (request.status === 'rejected') return 'Abgelehnt';
  if (request.status === 'withdrawn') return 'Zurückgezogen';
  return 'In Bearbeitung';
}

function requestBadgeClass(request: VacationRequest): string {
  if (request.status === 'approved') return 'badge badge--mint';
  if (request.status === 'rejected') return 'badge badge--coral';
  if (request.status === 'withdrawn') return 'badge badge--neutral';
  return 'badge badge--pending';
}

function auditActionLabel(event: AuditEvent): string {
  if (event.kind === 'team') return 'Konto gelöscht';
  if (event.kind === 'vacation') {
    if (event.action === 'approved') return 'Urlaub genehmigt';
    if (event.action === 'rejected') return 'Urlaub abgelehnt';
    return 'Urlaub geändert';
  }
  if (event.action === 'create') return 'Eintrag ergänzt';
  if (event.action === 'delete') return 'Eintrag gelöscht';
  return 'Eintrag korrigiert';
}

async function apiGet<T>(path: string): Promise<{ ok: boolean; status: number; data: T | null }> {
  try {
    const response = await apiFetch(path, { headers: { Accept: 'application/json' } });
    let data: T | null = null;
    try {
      data = (await response.json()) as T;
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

const NETWORK_ERROR = 'Der Server ist gerade nicht erreichbar. Bitte versuche es in einem Moment erneut.';

/* ------------------------------------------------------------------ */
/* Korrektur-Dialog                                                    */
/* ------------------------------------------------------------------ */

interface CorrectionModalProps {
  state: CorrectionState | null;
  detail: DetailState | null;
  onClose: () => void;
  onSaved: (timesheet: ServerTimesheet) => void;
  onConflict: () => void;
}

function CorrectionModal({ state, detail, onClose, onSaved, onConflict }: CorrectionModalProps) {
  const formId = useId();
  const [type, setType] = useState<'work' | 'break'>('work');
  const [date, setDate] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('17:00');
  const [projectId, setProjectId] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const open = state !== null;
  const entry = state?.entry ?? null;
  const action = state?.action ?? 'create';

  useEffect(() => {
    if (!state) return;
    setError(null);
    setSaving(false);
    setReason('');
    if (state.entry) {
      const startDate = new Date(state.entry.start);
      setType(state.entry.type);
      setDate(toDateKey(startDate));
      setStart(formatClock(state.entry.start));
      setEnd(state.entry.end ? formatClock(state.entry.end) : '');
      setProjectId(state.entry.projectId ?? '');
      setNote(state.entry.note ?? '');
    } else {
      const now = new Date();
      setType('work');
      setDate(toDateKey(now));
      setStart('09:00');
      setEnd('17:00');
      setProjectId('');
      setNote('');
    }
  }, [state]);

  const projects = detail?.timesheet?.projects ?? [];

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!state || !detail || saving) return;
    setError(null);

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3) {
      setError('Bitte gib einen Grund für die Änderung an (mindestens 3 Zeichen).');
      return;
    }
    if (trimmedReason.length > 280) {
      setError('Der Grund darf höchstens 280 Zeichen lang sein.');
      return;
    }

    let payloadEntry: Record<string, unknown> | null = null;
    if (state.action !== 'delete') {
      if (!date || !start) {
        setError('Bitte gib Datum und Beginn an.');
        return;
      }
      const startDate = combineDateAndTime(date, start);
      if (Number.isNaN(startDate.getTime())) {
        setError('Bitte gib einen gültigen Beginn an.');
        return;
      }
      let endIso: string | null = null;
      if (end) {
        const endDate = combineDateAndTime(date, end);
        if (Number.isNaN(endDate.getTime())) {
          setError('Bitte gib ein gültiges Ende an.');
          return;
        }
        endIso = endDate.toISOString();
      } else if (state.action === 'create') {
        setError('Bitte gib ein Ende an.');
        return;
      }
      payloadEntry = {
        id: state.entry?.id,
        type,
        start: startDate.toISOString(),
        end: endIso,
        projectId: type === 'work' && projectId ? projectId : null,
        note: note.trim(),
      };
    }

    setSaving(true);
    try {
      const response = await apiFetch('/api/employer', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'correct-entry',
          userId: detail.member.id,
          baseRevision: detail.revision,
          correction: {
            action: state.action,
            entryId: state.entry?.id,
            entry: payloadEntry,
            reason: trimmedReason,
          },
        }),
      });
      const data = (await response.json().catch(() => null)) as DetailResponse | null;
      if (response.ok && data?.ok && data.timesheet) {
        onSaved(data.timesheet);
        return;
      }
      if (response.status === 409) {
        setError(data?.error || 'Die Zeiten wurden inzwischen geändert. Der aktuelle Stand wurde neu geladen.');
        onConflict();
        return;
      }
      setError(data?.error || 'Die Korrektur konnte nicht gespeichert werden.');
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  };

  const isDelete = action === 'delete';
  const title = isDelete
    ? 'Eintrag löschen'
    : action === 'update'
      ? 'Eintrag korrigieren'
      : 'Eintrag ergänzen';

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={title}
      subtitle={
        detail && entry
          ? `${detail.member.name} · ${formatDateShort(new Date(entry.start))} · ${formatClock(entry.start)} – ${
              entry.end ? formatClock(entry.end) : 'läuft'
            }`
          : detail
            ? `${detail.member.name} · neuer Eintrag`
            : undefined
      }
      size="md"
      icon={isDelete ? <Trash2 size={20} /> : <Pencil size={20} />}
    >
      <form className="form employer-form" onSubmit={handleSubmit} noValidate>
        {isDelete ? (
          <div className="employer-delete-note">
            <AlertCircle size={18} aria-hidden="true" />
            <p>
              Der Eintrag <strong>{entry ? `${formatClock(entry.start)} – ${entry.end ? formatClock(entry.end) : 'läuft'}` : ''}</strong>{' '}
              vom {entry ? formatDateMedium(new Date(entry.start)) : ''} wird gelöscht. Gehörende verknüpfte Pausen werden
              ebenfalls entfernt. Die Änderung wird protokolliert und der Person in der App gemeldet.
            </p>
          </div>
        ) : (
          <>
            <div className="form-field">
              <span className="form-label" id={`${formId}-type`}>
                Art
              </span>
              <div className="segmented" role="group" aria-labelledby={`${formId}-type`}>
                <button
                  type="button"
                  className={`segmented__btn ${type === 'work' ? 'is-active' : ''}`}
                  onClick={() => setType('work')}
                  aria-pressed={type === 'work'}
                  disabled={saving}
                >
                  <Briefcase size={15} aria-hidden="true" /> Arbeit
                </button>
                <button
                  type="button"
                  className={`segmented__btn ${type === 'break' ? 'is-active' : ''}`}
                  onClick={() => setType('break')}
                  aria-pressed={type === 'break'}
                  disabled={saving}
                >
                  <Coffee size={15} aria-hidden="true" /> Pause
                </button>
              </div>
            </div>

            <div className="employer-form__row">
              <div className="form-field">
                <label className="form-label" htmlFor={`${formId}-date`}>
                  Datum
                </label>
                <input
                  id={`${formId}-date`}
                  type="date"
                  className="input"
                  value={date}
                  max={toDateKey(new Date())}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setError(null);
                  }}
                  disabled={saving}
                  data-autofocus
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor={`${formId}-start`}>
                  Beginn
                </label>
                <input
                  id={`${formId}-start`}
                  type="time"
                  className="input"
                  value={start}
                  onChange={(event) => {
                    setStart(event.target.value);
                    setError(null);
                  }}
                  disabled={saving}
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor={`${formId}-end`}>
                  Ende
                </label>
                <input
                  id={`${formId}-end`}
                  type="time"
                  className="input"
                  value={end}
                  onChange={(event) => {
                    setEnd(event.target.value);
                    setError(null);
                  }}
                  disabled={saving}
                  required={action === 'create'}
                />
              </div>
            </div>

            {type === 'work' && (
              <div className="form-field">
                <label className="form-label" htmlFor={`${formId}-project`}>
                  Kategorie
                </label>
                <select
                  id={`${formId}-project`}
                  className="input"
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  disabled={saving}
                >
                  <option value="">Ohne Kategorie</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                      {project.archived ? ' (archiviert)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-field">
              <label className="form-label" htmlFor={`${formId}-note`}>
                Notiz <span className="form-optional">optional</span>
              </label>
              <input
                id={`${formId}-note`}
                type="text"
                className="input"
                value={note}
                maxLength={280}
                placeholder="z. B. Korrektur nach vergessenem Ausstempeln"
                onChange={(event) => setNote(event.target.value)}
                disabled={saving}
              />
            </div>
          </>
        )}

        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-reason`}>
            Grund der Änderung <span className="form-optional">Pflicht · wird protokolliert</span>
          </label>
          <textarea
            id={`${formId}-reason`}
            className="input textarea"
            rows={3}
            value={reason}
            maxLength={280}
            placeholder="z. B. Ausstempeln vergessen – laut Dienstplan bis 17:00 Uhr im Studio."
            onChange={(event) => {
              setReason(event.target.value);
              setError(null);
            }}
            disabled={saving}
            data-autofocus={isDelete ? true : undefined}
            required
          />
          <p className="form-hint">
            <ShieldCheck size={13} aria-hidden="true" /> Grund, Änderung und dein Name werden im Protokoll gespeichert und
            die Person wird in der App benachrichtigt.
          </p>
        </div>

        {error && (
          <div className="form-error" role="alert">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={saving}>
            Abbrechen
          </button>
          <button type="submit" className={`btn ${isDelete ? 'btn--danger' : 'btn--primary'}`} disabled={saving}>
            {saving ? (
              <RefreshCw size={16} className="spin" aria-hidden="true" />
            ) : isDelete ? (
              <Trash2 size={16} aria-hidden="true" />
            ) : (
              <CheckCircle2 size={16} aria-hidden="true" />
            )}
            {saving ? 'Wird gespeichert …' : isDelete ? 'Eintrag löschen' : action === 'update' ? 'Korrektur speichern' : 'Eintrag anlegen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Hauptbereich                                                        */
/* ------------------------------------------------------------------ */

export function EmployerScreen() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>('urlaub');

  const [members, setMembers] = useState<EmployerMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [membersRefreshing, setMembersRefreshing] = useState(false);

  const [history, setHistory] = useState<VacationRequest[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailRefreshing, setDetailRefreshing] = useState(false);

  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditEmployee, setAuditEmployee] = useState('');
  const [auditKind, setAuditKind] = useState('');

  const [correction, setCorrection] = useState<CorrectionState | null>(null);

  const loadMembers = useCallback(async (manual = false) => {
    if (manual) setMembersRefreshing(true);
    const result = await apiGet<MembersResponse>('/api/employer?view=members');
    if (result.data?.ok && Array.isArray(result.data.members)) {
      setMembers(result.data.members);
      setMembersError(null);
    } else {
      setMembersError(result.data?.error || (result.status === 0 ? NETWORK_ERROR : 'Das Team konnte nicht geladen werden.'));
    }
    setMembersLoading(false);
    setMembersRefreshing(false);
  }, []);

  const loadHistory = useCallback(async () => {
    const result = await apiGet<HistoryResponse>('/api/vacations?scope=all');
    if (result.data?.ok && Array.isArray(result.data.requests)) {
      setHistory(result.data.requests);
      setHistoryError(null);
    } else {
      setHistoryError(
        result.data?.error || (result.status === 0 ? NETWORK_ERROR : 'Die Antragshistorie konnte nicht geladen werden.'),
      );
    }
    setHistoryLoading(false);
  }, []);

  const loadDetail = useCallback(async (userId: string, manual = false) => {
    if (manual) setDetailRefreshing(true);
    else setDetailLoading(true);
    const result = await apiGet<DetailResponse>(`/api/employer?view=timesheet&userId=${encodeURIComponent(userId)}`);
    if (result.data?.ok && result.data.member) {
      setDetail({
        member: result.data.member,
        timesheet: result.data.timesheet ?? null,
        revision: result.data.revision ?? result.data.timesheet?.revision ?? 0,
        isSelf: Boolean(result.data.isSelf),
      });
      setDetailError(null);
    } else {
      setDetailError(
        result.data?.error || (result.status === 0 ? NETWORK_ERROR : 'Die Zeiten konnten nicht geladen werden.'),
      );
    }
    setDetailLoading(false);
    setDetailRefreshing(false);
  }, []);

  const loadAudit = useCallback(async (employeeId: string, kind: string) => {
    setAuditLoading(true);
    const params = new URLSearchParams({ view: 'audit', limit: '100' });
    if (employeeId) params.set('employeeId', employeeId);
    if (kind) params.set('kind', kind);
    const result = await apiGet<AuditResponse>(`/api/employer?${params.toString()}`);
    if (result.data?.ok && Array.isArray(result.data.events)) {
      setAuditEvents(result.data.events);
      setAuditError(null);
    } else {
      setAuditError(
        result.data?.error || (result.status === 0 ? NETWORK_ERROR : 'Das Protokoll konnte nicht geladen werden.'),
      );
    }
    setAuditLoading(false);
  }, []);

  // Team & Antragshistorie laden und regelmäßig aktualisieren.
  useEffect(() => {
    void loadMembers();
    void loadHistory();
    const timer = window.setInterval(() => {
      void loadMembers();
      void loadHistory();
    }, 60000);
    const onFocus = () => {
      void loadMembers();
      void loadHistory();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadMembers, loadHistory]);

  // Mitarbeiterliste: erste Person automatisch auswählen.
  useEffect(() => {
    if (selectedId || members.length === 0) return;
    setSelectedId(members[0].id);
  }, [members, selectedId]);

  // Zeitenstand der ausgewählten Person laden.
  useEffect(() => {
    if (!selectedId) return;
    setDetail(null);
    setDetailError(null);
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  // Protokoll laden, sobald der Reiter geöffnet oder ein Filter geändert wird.
  useEffect(() => {
    if (tab !== 'protokoll') return;
    void loadAudit(auditEmployee, auditKind);
  }, [tab, auditEmployee, auditKind, loadAudit]);

  // Korrekturen/Urlaubsentscheidungen aus anderen Tabs sofort nachladen.
  useEffect(() => {
    const onTimesheet = () => {
      if (selectedId) void loadDetail(selectedId, true);
      void loadMembers(true);
      if (tab === 'protokoll') void loadAudit(auditEmployee, auditKind);
    };
    window.addEventListener('stempel:timesheet-updated', onTimesheet);
    return () => window.removeEventListener('stempel:timesheet-updated', onTimesheet);
  }, [selectedId, tab, auditEmployee, auditKind, loadDetail, loadMembers, loadAudit]);

  const selectedMember = useMemo(
    () => members.find((member) => member.id === selectedId) ?? null,
    [members, selectedId],
  );

  const groups = useMemo(() => {
    const entries = detail?.timesheet?.entries ?? [];
    const map = new Map<string, TimeEntry[]>();
    for (const entry of entries) {
      const key = toDateKey(new Date(entry.start));
      const list = map.get(key);
      if (list) list.push(entry);
      else map.set(key, [entry]);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateKey, items]) => ({
        dateKey,
        items: [...items].sort((a, b) => Date.parse(b.start) - Date.parse(a.start)),
      }));
  }, [detail]);

  const projectsById = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    for (const project of detail?.timesheet?.projects ?? []) {
      map.set(project.id, { name: project.name, color: getProjectColor(project.color).hex });
    }
    return map;
  }, [detail]);

  const pendingCount = members.reduce((sum, member) => sum + (member.pendingVacations || 0), 0);

  const handleCorrectionSaved = (timesheet: ServerTimesheet) => {
    const member = detail?.member;
    setCorrection(null);
    if (member) {
      setDetail((current) =>
        current
          ? { ...current, timesheet, revision: timesheet.revision }
          : { member, timesheet, revision: timesheet.revision, isSelf: false },
      );
    }
    toast('Korrektur gespeichert – protokolliert und der Person gemeldet.', 'success');
    void loadMembers(true);
    if (tab === 'protokoll') void loadAudit(auditEmployee, auditKind);
  };

  const handleConflict = () => {
    if (selectedId) void loadDetail(selectedId, true);
    void loadMembers(true);
    setCorrection(null);
    toast('Die Zeiten wurden inzwischen geändert – der aktuelle Stand wurde neu geladen.', 'info');
  };

  const historyPending = history.filter((request) => request.status === 'pending');
  const historyDecided = history.filter((request) => request.status !== 'pending');

  return (
    <div className="page page--employer">
      <PageHeader
        eyebrow="Arbeitgeberbereich · nur für die Studioleitung"
        title={
          <>
            Alles im <em>Blick.</em>
          </>
        }
        subtitle={`Urlaubsanträge deines Teams entscheiden, falsch gestempelte Zeiten korrigieren und jede Änderung nachvollziehen – eingeloggt als ${user?.name ?? 'Arbeitgeber:in'}.`}
      />

      <div className="employer-tabs">
        <div className="segmented segmented--tabs" role="tablist" aria-label="Arbeitgeberbereich">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'urlaub'}
            className={`segmented__btn ${tab === 'urlaub' ? 'is-active' : ''}`}
            onClick={() => setTab('urlaub')}
          >
            <Palmtree size={16} aria-hidden="true" /> Urlaub
            {pendingCount > 0 && <span className="employer-tab__count">{pendingCount}</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'zeiten'}
            className={`segmented__btn ${tab === 'zeiten' ? 'is-active' : ''}`}
            onClick={() => setTab('zeiten')}
          >
            <Clock size={16} aria-hidden="true" /> Zeiten
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'protokoll'}
            className={`segmented__btn ${tab === 'protokoll' ? 'is-active' : ''}`}
            onClick={() => setTab('protokoll')}
          >
            <History size={16} aria-hidden="true" /> Protokoll
          </button>
        </div>
      </div>

      {/* ----------------------------- Urlaub ----------------------------- */}
      {tab === 'urlaub' && (
        <div className="employer-panel" role="tabpanel" aria-label="Urlaubsanträge">
          <ChefVacationInbox
            onChanged={() => {
              void loadHistory();
              void loadMembers(true);
            }}
          />

          <section className="card employer-history" aria-label="Antragshistorie">
            <header className="card-head">
              <div>
                <p className="card-kicker">Alle Anträge</p>
                <h2 className="card-title">
                  Antragshistorie <span className="employer-count">{history.length}</span>
                </h2>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn--soft"
                onClick={() => void loadHistory()}
                aria-label="Antragshistorie aktualisieren"
                title="Aktualisieren"
              >
                <RefreshCw size={16} aria-hidden="true" />
              </button>
            </header>

            {historyError && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{historyError}</span>
              </div>
            )}

            {historyLoading ? (
              <div className="team-state">
                <RefreshCw size={18} className="spin" aria-hidden="true" />
                <p>Anträge werden geladen …</p>
              </div>
            ) : history.length === 0 ? (
              <EmptyState
                compact
                icon={<CalendarDays size={22} />}
                title="Noch keine Urlaubsanträge"
                description="Sobald jemand aus dem Team Urlaub beantragt, erscheint der Antrag hier – offen oder bereits entschieden."
              />
            ) : (
              <>
                {historyPending.length > 0 && (
                  <p className="employer-history__note">
                    <Clock size={14} aria-hidden="true" />
                    {historyPending.length} offene {historyPending.length === 1 ? 'Antrag' : 'Anträge'} – entscheide sie
                    oben im Posteingang.
                  </p>
                )}
                <div className="employer-history__list">
                  {history.map((request) => (
                    <article key={request.id} className={`employer-history__item is-${request.status}`}>
                      <span className="employer-history__avatar" aria-hidden="true">
                        {initialsOf(request.employeeName || '?')}
                      </span>
                      <div className="employer-history__main">
                        <div className="employer-history__title">
                          <strong>{request.employeeName || 'Unbekannt'}</strong>
                          <span className={requestBadgeClass(request)}>{requestLabel(request)}</span>
                          {request.ownRequest && <span className="badge badge--sky">Dein Antrag</span>}
                        </div>
                        <p className="employer-history__dates">
                          <CalendarDays size={14} aria-hidden="true" />
                          <span>
                            {formatDateRange(parseKey(request.startDate), parseKey(request.endDate))} · {request.workingDays}{' '}
                            {request.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}
                          </span>
                        </p>
                        {request.note && <p className="employer-history__note-text">„{request.note}“</p>}
                        {request.status === 'rejected' && request.rejectionReason && (
                          <p className="employer-history__decision">
                            <XCircle size={14} aria-hidden="true" />
                            <span>Begründung: {request.rejectionReason}</span>
                          </p>
                        )}
                        {(request.status === 'approved' || request.status === 'rejected') && (
                          <p className="employer-history__decision">
                            {request.status === 'approved' ? (
                              <CheckCircle2 size={14} aria-hidden="true" />
                            ) : (
                              <XCircle size={14} aria-hidden="true" />
                            )}
                            <span>
                              {request.decidedAt ? `Entschieden am ${formatDateTime(request.decidedAt)}` : 'Entschieden'}
                              {request.decidedByName ? ` von ${request.decidedByName}` : ''}
                            </span>
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
                <p className="employer-history__foot">
                  {historyDecided.length} entschiedene {historyDecided.length === 1 ? 'Antrag' : 'Anträge'} · Jede
                  Entscheidung steht im Änderungsprotokoll.
                </p>
              </>
            )}
          </section>
        </div>
      )}

      {/* ----------------------------- Zeiten ----------------------------- */}
      {tab === 'zeiten' && (
        <div className="employer-panel employer-times" role="tabpanel" aria-label="Zeiten korrigieren">
          {membersError && (
            <div className="form-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{membersError}</span>
            </div>
          )}

          <div className="employer-times__layout">
            <section className="card employer-members" aria-label="Teammitglieder">
              <header className="card-head">
                <div>
                  <p className="card-kicker">Team</p>
                  <h2 className="card-title">Mitarbeiter:innen</h2>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn--soft"
                  onClick={() => void loadMembers(true)}
                  disabled={membersRefreshing}
                  aria-label="Team aktualisieren"
                  title="Aktualisieren"
                >
                  <RefreshCw size={16} className={membersRefreshing ? 'spin' : undefined} aria-hidden="true" />
                </button>
              </header>

              {membersLoading ? (
                <div className="team-state">
                  <RefreshCw size={18} className="spin" aria-hidden="true" />
                  <p>Team wird geladen …</p>
                </div>
              ) : members.length === 0 ? (
                <EmptyState
                  compact
                  icon={<UserRound size={22} />}
                  title="Noch keine Konten"
                  description="Lege im Team Mitarbeiter:innen an, um deren Zeiten zu sehen."
                />
              ) : (
                <div className="employer-members__list">
                  {members.map((member) => {
                    const active = member.id === selectedId;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        className={`employer-member ${active ? 'is-active' : ''} ${member.active === false ? 'is-inactive' : ''}`}
                        onClick={() => setSelectedId(member.id)}
                        aria-pressed={active}
                      >
                        <span
                          className="avatar employer-member__avatar"
                          style={{ backgroundColor: member.color }}
                          aria-hidden="true"
                        >
                          {initialsOf(member.name)}
                        </span>
                        <span className="employer-member__text">
                          <strong>
                            {member.name}
                            {member.isSelf ? ' (du)' : ''}
                          </strong>
                          <small>
                            {member.role === 'chef' ? 'Arbeitgeber:in' : 'Mitarbeiter:in'}
                            {' · '}
                            {member.timesheet.entryCount}{' '}
                            {member.timesheet.entryCount === 1 ? 'Eintrag' : 'Einträge'}
                          </small>
                        </span>
                        {member.pendingVacations > 0 && (
                          <span className="employer-member__pending" aria-label={`${member.pendingVacations} offene Urlaubsanträge`}>
                            {member.pendingVacations}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card employer-timesheet" aria-label="Zeiten der ausgewählten Person">
              {detailLoading && !detail ? (
                <div className="team-state">
                  <RefreshCw size={18} className="spin" aria-hidden="true" />
                  <p>Zeiten werden geladen …</p>
                </div>
              ) : detailError ? (
                <div className="form-error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{detailError}</span>
                </div>
              ) : !selectedMember || !detail ? (
                <EmptyState
                  compact
                  icon={<Clock size={22} />}
                  title="Person auswählen"
                  description="Wähle links ein Teammitglied aus, um die erfassten Zeiten zu sehen und bei Bedarf zu korrigieren."
                />
              ) : (
                <>
                  <header className="card-head employer-timesheet__head">
                    <div className="employer-timesheet__who">
                      <span
                        className="avatar employer-member__avatar"
                        style={{ backgroundColor: detail.member.color }}
                        aria-hidden="true"
                      >
                        {initialsOf(detail.member.name)}
                      </span>
                      <div>
                        <p className="card-kicker">Zeiten · Revision {detail.revision}</p>
                        <h2 className="card-title">
                          {detail.member.name}
                          {detail.isSelf ? ' (du)' : ''}
                        </h2>
                      </div>
                    </div>
                    <div className="employer-timesheet__actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn--soft"
                        onClick={() => void loadDetail(detail.member.id, true)}
                        disabled={detailRefreshing}
                        aria-label="Zeiten aktualisieren"
                        title="Aktualisieren"
                      >
                        <RefreshCw size={16} className={detailRefreshing ? 'spin' : undefined} aria-hidden="true" />
                      </button>
                      {!detail.isSelf && (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => setCorrection({ action: 'create', entry: null })}
                        >
                          <Plus size={15} aria-hidden="true" /> Eintrag ergänzen
                        </button>
                      )}
                    </div>
                  </header>

                  {detail.isSelf && (
                    <p className="employer-timesheet__self">
                      <ShieldCheck size={15} aria-hidden="true" />
                      Deine eigenen Zeiten bearbeitest du direkt unter „Zeiten“ – hier steht nur die Ansicht zur
                      Verfügung. Über fremde Zeiten entscheidest ausschließlich du.
                    </p>
                  )}

                  {detail.timesheet && detail.timesheet.entries.length > 0 ? (
                    <div className="employer-days">
                      {groups.map((group) => {
                        const dayTotalSeconds = group.items.reduce((sum, entry) => {
                          const startMs = Date.parse(entry.start);
                          const endMs = entry.end ? Date.parse(entry.end) : Date.now();
                          return entry.type === 'work' && Number.isFinite(startMs) && Number.isFinite(endMs)
                            ? sum + Math.max(0, (endMs - startMs) / 1000)
                            : sum;
                        }, 0);
                        return (
                          <div key={group.dateKey} className="employer-day">
                            <div className="employer-day__head">
                              <strong>{formatDateMedium(parseKey(group.dateKey))}</strong>
                              <span>
                                {Math.floor(dayTotalSeconds / 3600)} Std.{' '}
                                {Math.round((dayTotalSeconds % 3600) / 60)} Min. Arbeitszeit
                              </span>
                            </div>
                            <ul className="employer-entries">
                              {group.items.map((entry) => {
                                const project = entry.projectId ? projectsById.get(entry.projectId) : undefined;
                                const isBreak = entry.type === 'break';
                                return (
                                  <li key={entry.id} className={`employer-entry ${isBreak ? 'is-break' : ''}`}>
                                    <span className="employer-entry__icon" aria-hidden="true">
                                      {isBreak ? <Coffee size={16} /> : <Briefcase size={16} />}
                                    </span>
                                    <div className="employer-entry__main">
                                      <div className="employer-entry__title">
                                        <strong>{isBreak ? 'Pause' : project?.name ?? 'Ohne Kategorie'}</strong>
                                        {entry.linkedWorkId && <span className="badge badge--neutral">gehört zum Arbeitsblock</span>}
                                        {entry.end === null && <span className="badge badge--live">läuft</span>}
                                      </div>
                                      <p className="employer-entry__time">
                                        <Clock size={14} aria-hidden="true" />
                                        <span>{formatClock(entry.start)} – {entry.end ? formatClock(entry.end) : 'läuft'}</span>
                                        {project && !isBreak && (
                                          <span className="employer-entry__category">
                                            <span className="employer-entry__dot" style={{ backgroundColor: project.color }} aria-hidden="true" />
                                            {project.name}
                                          </span>
                                        )}
                                      </p>
                                      {entry.note && <p className="employer-entry__note">„{entry.note}“</p>}
                                    </div>
                                    {!detail.isSelf && (
                                      <div className="employer-entry__actions">
                                        <button
                                          type="button"
                                          className="btn btn--soft btn--sm"
                                          onClick={() => setCorrection({ action: 'update', entry })}
                                          aria-label={`Eintrag ${formatClock(entry.start)} bearbeiten`}
                                        >
                                          <Pencil size={14} aria-hidden="true" /> Bearbeiten
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn--ghost btn--sm employer-entry__delete"
                                          onClick={() => setCorrection({ action: 'delete', entry })}
                                          aria-label={`Eintrag ${formatClock(entry.start)} löschen`}
                                        >
                                          <Trash2 size={14} aria-hidden="true" /> Löschen
                                        </button>
                                      </div>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <EmptyState
                      compact
                      icon={<Clock size={22} />}
                      title="Noch keine Zeiten erfasst"
                      description={
                        detail.isSelf
                          ? 'Sobald du eigene Zeiten stempels, erscheinen sie hier.'
                          : 'Sobald diese Person stempelt oder du einen Eintrag ergänzt, erscheinen die Zeiten hier.'
                      }
                      action={
                        !detail.isSelf ? (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => setCorrection({ action: 'create', entry: null })}
                          >
                            <Plus size={15} aria-hidden="true" /> Eintrag ergänzen
                          </button>
                        ) : undefined
                      }
                    />
                  )}

                  <p className="employer-timesheet__hint">
                    <ShieldCheck size={14} aria-hidden="true" />
                    Jede Korrektur braucht einen Grund, wird im Protokoll festgehalten und der Person als
                    Benachrichtigung gemeldet – die Zeiten werden geräteübergreifend synchronisiert.
                  </p>
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ---------------------------- Protokoll ---------------------------- */}
      {tab === 'protokoll' && (
        <div className="employer-panel" role="tabpanel" aria-label="Änderungsprotokoll">
          <section className="card employer-audit">
            <header className="card-head employer-audit__head">
              <div>
                <p className="card-kicker">Alles dokumentiert</p>
                <h2 className="card-title">
                  Änderungsprotokoll <span className="employer-count">{auditEvents.length}</span>
                </h2>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn--soft"
                onClick={() => void loadAudit(auditEmployee, auditKind)}
                disabled={auditLoading}
                aria-label="Protokoll aktualisieren"
                title="Aktualisieren"
              >
                <RefreshCw size={16} className={auditLoading ? 'spin' : undefined} aria-hidden="true" />
              </button>
            </header>

            <div className="employer-audit__filters">
              <div className="form-field">
                <label className="form-label" htmlFor="audit-employee">
                  Mitarbeiter:in
                </label>
                <select
                  id="audit-employee"
                  className="input"
                  value={auditEmployee}
                  onChange={(event) => setAuditEmployee(event.target.value)}
                >
                  <option value="">Alle Personen</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="audit-kind">
                  Art
                </label>
                <select
                  id="audit-kind"
                  className="input"
                  value={auditKind}
                  onChange={(event) => setAuditKind(event.target.value)}
                >
                  <option value="">Alle Änderungen</option>
                  <option value="time">Zeitenkorrekturen</option>
                  <option value="vacation">Urlaubsentscheidungen</option>
                  <option value="team">Konto-Verwaltung</option>
                </select>
              </div>
            </div>

            {auditError && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{auditError}</span>
              </div>
            )}

            {auditLoading ? (
              <div className="team-state">
                <RefreshCw size={18} className="spin" aria-hidden="true" />
                <p>Protokoll wird geladen …</p>
              </div>
            ) : auditEvents.length === 0 ? (
              <EmptyState
                compact
                icon={<History size={22} />}
                title="Noch keine Einträge im Protokoll"
                description="Sobald du Urlaubsanträge entscheidest oder Zeiten korrigierst, erscheint hier jeder Schritt mit Grund, Person und Zeitpunkt."
              />
            ) : (
              <ol className="employer-audit__list">
                {auditEvents.map((event) => (
                  <li key={event.id} className={`employer-audit__item is-${event.kind}`}>
                    <span className="employer-audit__icon" aria-hidden="true">
                      {event.kind === 'team' ? (
                        <UserRound size={17} />
                      ) : event.kind === 'vacation' ? (
                        event.action === 'approved' ? (
                          <CheckCircle2 size={17} />
                        ) : (
                          <XCircle size={17} />
                        )
                      ) : event.action === 'delete' ? (
                        <Trash2 size={17} />
                      ) : event.action === 'create' ? (
                        <Plus size={17} />
                      ) : (
                        <Pencil size={17} />
                      )}
                    </span>
                    <div className="employer-audit__main">
                      <div className="employer-audit__title">
                        <strong>{auditActionLabel(event)}</strong>
                        <span className="employer-audit__time">{formatDateTime(event.createdAt)}</span>
                      </div>
                      <p className="employer-audit__summary">{event.summary}</p>
                      <p className="employer-audit__meta">
                        <UserRound size={13} aria-hidden="true" />
                        <span>Für: {event.employeeName}</span>
                        <span className="employer-audit__sep" aria-hidden="true">·</span>
                        <ShieldCheck size={13} aria-hidden="true" />
                        <span>Von: {event.actorName}</span>
                      </p>
                      {event.reason && <p className="employer-audit__reason">Grund: {event.reason}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <p className="employer-audit__foot">
              <Lock size={14} aria-hidden="true" />
              Das Protokoll ist nur für die Arbeitgeber:in sichtbar. Es werden die letzten 200 Änderungen aufbewahrt.
            </p>
          </section>
        </div>
      )}

      <CorrectionModal
        state={correction}
        detail={detail}
        onClose={() => setCorrection(null)}
        onSaved={handleCorrectionSaved}
        onConflict={handleConflict}
      />
    </div>
  );
}
