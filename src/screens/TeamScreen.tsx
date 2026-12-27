import { apiFetch } from '../lib/api';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  MessageCircle,
  Palmtree,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  EMPLOYMENT_RULES,
  EMPLOYMENT_TYPES,
  MAX_WEEKLY_HOURS,
  employmentRuleBullets,
  formatVacationEntitlement,
  formatWeeklyHours,
  normalizeDailyHours,
  normalizeEmploymentType,
  normalizeVacationEntitlement,
  vacationDaysHint,
  weeklyPlanHint,
} from '../lib/employment';
import { formatDateMedium, formatNumber, initialsOf, parseDecimalInput } from '../lib/format';
import type { AdminUser, DirectoryUser, EmploymentType, UserRole } from '../types';

const DAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

function roleLabel(role: UserRole): string {
  return role === 'chef' ? 'Studioleitung' : 'Mitarbeiter:in';
}

function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const values = new Uint32Array(12);
  crypto.getRandomValues(values);
  return Array.from(values, (value) => chars[value % chars.length]).join('');
}

async function copyToClipboard(text: string, toast: (message: string, tone?: 'success' | 'info' | 'error') => void, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${label} kopiert.`, 'info');
  } catch {
    toast('Kopieren war nicht möglich – bitte markiere den Text manuell.', 'error');
  }
}

interface TeamApiResponse {
  ok: boolean;
  deletedId?: string;
  directory?: DirectoryUser[];
  members?: AdminUser[];
  user?: AdminUser;
  error?: string;
}

async function teamRequest(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: TeamApiResponse | null }> {
  try {
    const response = await apiFetch(path, {
      ...init,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    let data: TeamApiResponse | null = null;
    try {
      data = (await response.json()) as TeamApiResponse;
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

interface MemberModalProps {
  open: boolean;
  onClose: () => void;
  member: AdminUser | null;
  isSelf: boolean;
  onSaved: (member: AdminUser, credentials?: { email: string; password: string }) => void;
  onRequestDelete?: (member: AdminUser) => void;
}

function MemberModal({ open, onClose, member, isSelf, onSaved, onRequestDelete }: MemberModalProps) {
  const formId = useId();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('mitarbeiter');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('vollzeit');
  const [vacationInput, setVacationInput] = useState('25');
  const [hoursInput, setHoursInput] = useState<string[]>(() => DAY_LABELS.map(() => '0'));
  const [active, setActive] = useState(true);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (member) {
      setName(member.name);
      setEmail(member.email);
      setRole(member.role);
      setEmploymentType(normalizeEmploymentType(member.employmentType));
      setVacationInput(formatVacationEntitlement(member.vacationDays));
      setHoursInput(
        normalizeDailyHours(member.dailyHours).map((hours) => String(hours).replace('.', ',')),
      );
      setActive(member.active !== false);
      setPassword('');
    } else {
      setName('');
      setEmail('');
      setRole('mitarbeiter');
      setEmploymentType('vollzeit');
      setVacationInput('25');
      setHoursInput([...EMPLOYMENT_RULES.vollzeit.presetDailyHours].map((hours) => String(hours)));
      setActive(true);
      setPassword('');
    }
  }, [open, member]);

  const parsedVacation = parseDecimalInput(vacationInput);
  const vacationHint =
    parsedVacation !== null ? vacationDaysHint(employmentType, parsedVacation) : null;
  const parsedHours = hoursInput.map((value) => parseDecimalInput(value));
  const weeklyHours = parsedHours.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const planHint = weeklyPlanHint(employmentType, weeklyHours);

  const handleEmploymentTypeChange = (nextType: EmploymentType) => {
    setEmploymentType(nextType);
    setHoursInput(EMPLOYMENT_RULES[nextType].presetDailyHours.map((hours) => String(hours)));
    const minVacation = EMPLOYMENT_RULES[nextType].minVacationDays;
    if (minVacation !== null) {
      const current = parseDecimalInput(vacationInput);
      if (current === null || current < minVacation) setVacationInput(String(minVacation));
    }
    setError(null);
  };

  const updateHours = (index: number, value: string) => {
    setHoursInput((current) => current.map((item, itemIndex) => (itemIndex === index ? value : item)));
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (name.trim().length < 2) {
      setError('Bitte gib einen Namen mit mindestens 2 Zeichen an.');
      return;
    }
    if (!member && password.length < 8) {
      setError('Das Startpasswort muss mindestens 8 Zeichen lang sein.');
      return;
    }
    if (member && password.length > 0 && password.length < 8) {
      setError('Das neue Passwort muss mindestens 8 Zeichen lang sein.');
      return;
    }
    if (parsedVacation === null || parsedVacation < 0 || parsedVacation > 365) {
      setError('Der Urlaubsanspruch muss zwischen 0 und 365 Tagen liegen.');
      return;
    }
    const invalidDay = parsedHours.findIndex(
      (value) => value === null || !Number.isFinite(value) || value < 0 || value > 24,
    );
    if (invalidDay >= 0) {
      setError(`${DAY_NAMES[invalidDay]}: Bitte gib zwischen 0 und 24 Stunden an.`);
      return;
    }
    if (weeklyHours <= 0) {
      setError('Bitte plane mindestens an einem Tag Arbeitsstunden ein.');
      return;
    }
    if (weeklyHours > MAX_WEEKLY_HOURS) {
      setError(`Die Wochenarbeitszeit darf höchstens ${MAX_WEEKLY_HOURS} Stunden betragen.`);
      return;
    }
    const vacationDays = normalizeVacationEntitlement(parsedVacation);
    const dailyHours = normalizeDailyHours(parsedHours);
    setSaving(true);
    let result;
    if (member) {
      result = await teamRequest('/api/team', {
        method: 'PATCH',
        body: JSON.stringify({
          id: member.id,
          name: name.trim(),
          email: email.trim(),
          role,
          employmentType,
          vacationDays,
          dailyHours,
          active,
          ...(password && !isSelf ? { password } : {}),
        }),
      });
    } else {
      result = await teamRequest('/api/team', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          role,
          employmentType,
          vacationDays,
          dailyHours,
          password,
        }),
      });
    }
    setSaving(false);
    if (result.status === 401) {
      setError('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.');
      return;
    }
    if (!result.ok || !result.data?.user) {
      setError(result.data?.error || 'Das Konto konnte nicht gespeichert werden.');
      return;
    }
    if (member) {
      onSaved(result.data.user);
    } else {
      onSaved(result.data.user, { email: email.trim().toLowerCase(), password });
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={member ? 'Konto bearbeiten' : 'Neue:r Mitarbeiter:in'}
      subtitle={
        member
          ? 'Name, Rolle, Arbeitszeit, Urlaubsanspruch, Status oder Passwort anpassen.'
          : 'Lege einen Zugang an. Die Person kann sich damit anmelden, Urlaub beantragen und private Nachrichten senden.'
      }
      icon={<UserPlus size={20} />}
      size="md"
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="form-grid form-grid--two">
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-name`}>
              Name
            </label>
            <input
              id={`${formId}-name`}
              type="text"
              className="input"
              placeholder="z. B. Maya Schneider"
              autoComplete="off"
              value={name}
              maxLength={80}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              data-autofocus
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-email`}>
              E-Mail-Adresse
            </label>
            <input
              id={`${formId}-email`}
              type="email"
              inputMode="email"
              autoComplete="off"
              className="input"
              placeholder="maya@studio.de"
              value={email}
              maxLength={254}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
              required
            />
          </div>
        </div>

        <div className="form-grid form-grid--two">
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-role`}>
              Rolle
            </label>
            <select
              id={`${formId}-role`}
              className="input select"
              value={role}
              disabled={isSelf}
              onChange={(event) => {
                setRole(event.target.value as UserRole);
                setError(null);
              }}
            >
              <option value="mitarbeiter">Mitarbeiter:in</option>
              <option value="chef">Studioleitung (Chef:in)</option>
            </select>
            {isSelf && <p className="form-hint">Deine eigene Rolle kannst du nicht ändern.</p>}
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-password`}>
              {member ? 'Neues Passwort' : 'Startpasswort'}{' '}
              <span className="form-optional">{member ? 'optional' : 'mindestens 8 Zeichen'}</span>
            </label>
            <div className="team-password-row">
              <input
                id={`${formId}-password`}
                type="text"
                className="input"
                autoComplete="new-password"
                placeholder={isSelf ? 'Eigenes Passwort nur in „Mein Bereich“' : member ? 'Leer lassen zum Beibehalten' : 'Startpasswort'}
                value={password}
                maxLength={200}
                disabled={isSelf}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                }}
              />
              <button
                type="button"
                className="btn btn--soft btn--sm"
                disabled={isSelf}
                onClick={() => {
                  setPassword(generatePassword());
                  setError(null);
                }}
              >
                <RefreshCw size={14} aria-hidden="true" /> Generieren
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--soft"
                onClick={() => void copyToClipboard(password, toast, 'Passwort')}
                disabled={!password || isSelf}
                aria-label="Passwort kopieren"
                title="Passwort kopieren"
              >
                <Copy size={16} aria-hidden="true" />
              </button>
            </div>
            {isSelf ? (
              <p className="form-hint">Dein eigenes Passwort änderst du in „Mein Bereich“ über „Passwort ändern“.</p>
            ) : (
              member && <p className="form-hint">Bei Passwort-Reset werden alle laufenden Sitzungen dieser Person abgemeldet.</p>
            )}
          </div>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-employment`}>
            Mitarbeiter-Typ
          </label>
          <select
            id={`${formId}-employment`}
            className="input select"
            value={employmentType}
            onChange={(event) => handleEmploymentTypeChange(event.target.value as EmploymentType)}
          >
            {EMPLOYMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {EMPLOYMENT_RULES[type].label}
              </option>
            ))}
          </select>
          <p className="form-hint">{EMPLOYMENT_RULES[employmentType].summary}</p>
          <ul className="employment-rules">
            {employmentRuleBullets(employmentType).map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          <p className="form-hint">
            Die Vorgaben gelten für Soll-Stunden, Pausen- und Urlaubshinweise der Person. Ein Wechsel des Mitarbeiter-Typs
            setzt den Wochenplan auf 40 Std. (Mo–Fr 8 Std.) zurück – individuelle Arbeitszeiten stellst du unten ein.
          </p>
        </div>

        <div className="form-field">
          <span className="form-label">
            Arbeitszeit pro Woche <span className="form-optional">Soll-Stunden pro Tag</span>
          </span>
          <div className="team-hours-grid">
            {DAY_LABELS.map((label, index) => (
              <label key={label} className="team-hours-field" title={DAY_NAMES[index]}>
                <span>{label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={hoursInput[index] ?? ''}
                  maxLength={5}
                  aria-label={`Soll-Stunden ${DAY_NAMES[index]}`}
                  onChange={(event) => updateHours(index, event.target.value)}
                />
              </label>
            ))}
          </div>
          <p className="form-hint">
            Summe: <strong>{formatNumber(weeklyHours, Number.isInteger(weeklyHours) ? 0 : 2)} Std./Woche</strong> · 0 Std.
            markiert einen freien Tag. Gilt geräteunabhängig für Wochenplan und Soll-Stunden der Person.
          </p>
          {planHint && (
            <p className="rule-hint" role="note">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{planHint}</span>
            </p>
          )}
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-vacation`}>
            Urlaubsanspruch pro Jahr <span className="form-optional">Arbeitstage</span>
          </label>
          <div className="input-affix team-vacation-input">
            <input
              id={`${formId}-vacation`}
              type="text"
              inputMode="decimal"
              className="input"
              value={vacationInput}
              maxLength={6}
              onChange={(event) => {
                setVacationInput(event.target.value);
                setError(null);
              }}
              required
            />
            <span className="input-affix__suffix">Tage</span>
          </div>
          <p className="form-hint">
            Gilt geräteunabhängig für alle Urlaubsanträge, die Urlaubsstatistik und den Kalender dieser Person. Halbe
            Tage sind möglich (z. B. 27,5).
          </p>
          {vacationHint && (
            <p className="rule-hint" role="note">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{vacationHint}</span>
            </p>
          )}
        </div>

        {member && (
          <div className="form-field">
            <span className="form-label">Kontostatus</span>
            <div className="segmented" role="radiogroup" aria-label="Kontostatus">
              <button
                type="button"
                role="radio"
                aria-checked={active}
                className={`segmented__btn ${active ? 'is-active' : ''}`}
                onClick={() => setActive(true)}
                disabled={isSelf}
              >
                <CheckCircle2 size={16} aria-hidden="true" /> Aktiv
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={!active}
                className={`segmented__btn ${!active ? 'is-active' : ''}`}
                onClick={() => setActive(false)}
                disabled={isSelf}
              >
                <Lock size={16} aria-hidden="true" /> Deaktiviert
              </button>
            </div>
            <p className="form-hint">
              {isSelf
                ? 'Du kannst dein eigenes Konto nicht deaktivieren.'
                : 'Deaktivierte Konten können sich nicht anmelden und keine Nachrichten senden; der Verlauf bleibt erhalten.'}
            </p>
          </div>
        )}

        {error && (
          <div className="form-error" role="alert">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="modal__footer team-modal__footer">
          {member && !isSelf && onRequestDelete && (
            <button
              type="button"
              className="btn btn--soft team-delete-btn"
              onClick={() => onRequestDelete(member)}
              disabled={saving}
            >
              <Trash2 size={15} aria-hidden="true" /> Konto löschen
            </button>
          )}
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={saving}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Wird gespeichert …' : member ? 'Änderungen speichern' : 'Konto anlegen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function TeamScreen() {
  const { user, refreshAuth } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [members, setMembers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editMember, setEditMember] = useState<AdminUser | null>(null);
  const [credentials, setCredentials] = useState<{ name: string; email: string; password: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleteTimes, setDeleteTimes] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    const result = await teamRequest('/api/team', { method: 'GET' });
    if (result.status === 401) {
      await refreshAuth();
      return;
    }
    if (result.ok && result.data?.members) {
      setMembers(result.data.members);
      setLoadError(null);
    } else {
      setLoadError(result.data?.error || 'Das Team konnte nicht geladen werden.');
    }
    setLoading(false);
  }, [refreshAuth]);

  useEffect(() => {
    if (user?.role !== 'chef') {
      setLoading(false);
      return;
    }
    void loadTeam();
  }, [user?.role, loadTeam]);

  useEffect(() => {
    if (user?.role !== 'chef') return;
    if (searchParams.get('neu') === '1') {
      setEditMember(null);
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, user?.role]);

  const openDelete = (member: AdminUser) => {
    setModalOpen(false);
    setEditMember(null);
    setDeleteTimes(true);
    setDeleteError(null);
    setDeleteTarget(member);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    const result = await teamRequest('/api/team', {
      method: 'DELETE',
      body: JSON.stringify({ id: deleteTarget.id, deleteTimes }),
    });
    setDeleting(false);
    if (result.ok && result.data?.ok) {
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      setMembers((current) => current.filter((m) => m.id !== result.data?.deletedId));
      toast(`Konto von ${removedName} gelöscht. Die Person ist sofort abgemeldet.`);
      void loadTeam();
    } else {
      setDeleteError(result.data?.error || 'Das Konto konnte nicht gelöscht werden.');
    }
  };

  if (!user) return null;

  if (user.role !== 'chef') {
    return (
      <div className="page page--team">
        <div className="card team-denied">
          <EmptyState
            icon={<Lock size={26} />}
            title="Nur für die Studioleitung"
            description="Das Team und die Zugänge kann nur die Studioleitung (Chef:in) verwalten. Dein persönlicher Bereich und dein Postfach sind trotzdem für dich da."
            action={
              <div className="team-denied__actions">
                <Link to="/mein-bereich" className="btn btn--primary">
                  Zu meinem Bereich
                </Link>
                <Link to="/nachrichten" className="btn btn--soft">
                  <MessageCircle size={16} aria-hidden="true" /> Nachrichten
                </Link>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  const sortedMembers = [...members].sort((a, b) => {
    if ((a.active !== false) !== (b.active !== false)) return a.active !== false ? -1 : 1;
    if (a.id === user.id) return -1;
    if (b.id === user.id) return 1;
    return a.name.localeCompare(b.name, 'de');
  });
  const activeCount = members.filter((member) => member.active !== false).length;
  const employeeCount = members.filter((member) => member.active !== false && member.role === 'mitarbeiter').length;
  const chefCount = members.filter((member) => member.active !== false && member.role === 'chef').length;

  const openNew = () => {
    setEditMember(null);
    setModalOpen(true);
  };

  const openEdit = (member: AdminUser) => {
    setEditMember(member);
    setModalOpen(true);
  };

  return (
    <div className="page page--team">
      <PageHeader
        eyebrow="Team"
        title={
          <>
            Dein <em>Team.</em>
          </>
        }
        subtitle="Lege Zugänge für Mitarbeiter:innen an und verwalte Rollen, Passwörter und aktive Konten. Jedes Teammitglied hat einen eigenen Bereich und ein privates Postfach."
        actions={
          <button type="button" className="btn btn--primary" onClick={openNew}>
            <UserPlus size={17} aria-hidden="true" /> Mitarbeiter:in anlegen
          </button>
        }
      />

      <div className="mini-stats team-stats">
        <div className="card mini-stat">
          <span className="mini-stat__icon mini-stat__icon--coral" aria-hidden="true">
            <UsersRound size={19} />
          </span>
          <div>
            <span className="mini-stat__label">Aktive Konten</span>
            <strong className="mini-stat__value">{activeCount}</strong>
          </div>
        </div>
        <div className="card mini-stat">
          <span className="mini-stat__icon mini-stat__icon--sage" aria-hidden="true">
            <UserPlus size={19} />
          </span>
          <div>
            <span className="mini-stat__label">Mitarbeiter:innen</span>
            <strong className="mini-stat__value">{employeeCount}</strong>
          </div>
        </div>
        <div className="card mini-stat">
          <span className="mini-stat__icon mini-stat__icon--sun" aria-hidden="true">
            <ShieldCheck size={19} />
          </span>
          <div>
            <span className="mini-stat__label">Studioleitung</span>
            <strong className="mini-stat__value">{chefCount}</strong>
          </div>
        </div>
      </div>

      <section className="card team-card">
        <header className="card-head">
          <div>
            <p className="card-kicker">Zugänge</p>
            <h2 className="card-title">Team &amp; Konten</h2>
          </div>
          <span className="absence-list-card__count">
            {members.length} {members.length === 1 ? 'Konto' : 'Konten'}
          </span>
        </header>

        {loading ? (
          <div className="team-state">
            <RefreshCw size={20} className="spin" aria-hidden="true" />
            <span>Team wird geladen …</span>
          </div>
        ) : loadError ? (
          <div className="team-state team-state--error">
            <AlertCircle size={20} aria-hidden="true" />
            <span>{loadError}</span>
            <button type="button" className="btn btn--soft btn--sm" onClick={() => void loadTeam()}>
              Erneut versuchen
            </button>
          </div>
        ) : sortedMembers.length === 0 ? (
          <EmptyState
            compact
            icon={<UsersRound size={24} />}
            title="Noch keine Konten"
            description="Lege das erste Teammitglied an."
            action={
              <button type="button" className="btn btn--primary btn--sm" onClick={openNew}>
                <UserPlus size={15} aria-hidden="true" /> Mitarbeiter:in anlegen
              </button>
            }
          />
        ) : (
          <div className="team-list">
            {sortedMembers.map((member) => {
              const isSelf = member.id === user.id;
              const active = member.active !== false;
              const memberType = normalizeEmploymentType(member.employmentType);
              const memberRule = EMPLOYMENT_RULES[memberType];
              return (
                <article key={member.id} className={`team-row ${active ? '' : 'is-inactive'}`}>
                  <span className="chat-avatar" style={{ backgroundColor: member.color }} aria-hidden="true">
                    {initialsOf(member.name)}
                  </span>
                  <div className="team-row__main">
                    <div className="team-row__name">
                      <strong>{member.name}</strong>
                      {isSelf && <span className="badge badge--neutral">Du</span>}
                      <span className={`badge ${member.role === 'chef' ? 'badge--sky' : 'badge--neutral'}`}>
                        {roleLabel(member.role)}
                      </span>
                      <span
                        className={`badge ${memberType === 'student' ? 'badge--pending' : 'badge--mint'}`}
                        title={memberRule.summary}
                      >
                        {memberRule.shortLabel}
                      </span>
                      <span className="badge badge--neutral team-row__vacation" title="Urlaubsanspruch pro Jahr">
                        <Palmtree size={12} aria-hidden="true" /> {formatVacationEntitlement(member.vacationDays)}{' '}
                        {normalizeVacationEntitlement(member.vacationDays) === 1 ? 'Tag' : 'Tage'} Urlaub
                      </span>
                      {!active && <span className="badge badge--rose">Deaktiviert</span>}
                    </div>
                    <span className="team-row__email">{member.email}</span>
                    <span className="team-row__meta">
                      Dabei seit {formatDateMedium(new Date(member.createdAt))} ·{' '}
                      {formatWeeklyHours(member.dailyHours)} Std./Woche · {memberRule.summary}
                    </span>
                  </div>
                  <div className="team-row__actions">
                    {!isSelf && active && (
                      <Link
                        to={`/nachrichten?mit=${member.id}`}
                        className="icon-btn icon-btn--ghost"
                        aria-label={`Nachricht an ${member.name}`}
                        title="Private Nachricht schreiben"
                      >
                        <MessageCircle size={17} aria-hidden="true" />
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => openEdit(member)}
                      aria-label={`${member.name} bearbeiten – inkl. Arbeitszeit (${formatWeeklyHours(member.dailyHours)} Std./Woche) und Urlaubsanspruch (${formatVacationEntitlement(member.vacationDays)} Tage)`}
                    >
                      <Pencil size={14} aria-hidden="true" /> Bearbeiten
                    </button>
                    {!isSelf && (
                      <button
                        type="button"
                        className="btn btn--soft team-delete-btn"
                        onClick={() => openDelete(member)}
                        aria-label={`${member.name} löschen`}
                        title="Konto dauerhaft löschen"
                      >
                        <Trash2 size={14} aria-hidden="true" /> Löschen
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <p className="team-footnote">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>
          Passwörter werden nie im Klartext gespeichert. Die Studioleitung kann Konten anlegen, bearbeiten, deaktivieren und löschen sowie
          Passwörter zurücksetzen – <strong>private Nachrichten zwischen anderen Personen kann sie nicht lesen</strong>.
        </span>
      </p>

      <MemberModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditMember(null);
        }}
        member={editMember}
        isSelf={Boolean(editMember && editMember.id === user.id)}
        onSaved={(saved, creds) => {
          setModalOpen(false);
          setEditMember(null);
          if (creds) {
            setCredentials({ name: saved.name, email: creds.email, password: creds.password });
            toast(`Konto für ${saved.name} angelegt.`);
          } else {
            toast('Konto aktualisiert.');
            if (saved.id === user.id) void refreshAuth();
          }
          void loadTeam();
        }}
        onRequestDelete={openDelete}
      />

      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Konto dauerhaft löschen?"
        subtitle={deleteTarget ? `${deleteTarget.name} · ${deleteTarget.email}` : undefined}
        icon={<Trash2 size={20} />}
        size="sm"
      >
        {deleteTarget && (
          <div className="team-delete-modal">
            <p className="team-delete-modal__lead">
              Das Konto von <strong>{deleteTarget.name}</strong> wird endgültig entfernt. Die Person kann sich danach{' '}
              <strong>nicht mehr anmelden</strong>, laufende Sitzungen enden sofort und sie verschwindet aus Team,
              Chat-Verzeichnis und Arbeitgeberbereich.
            </p>
            <p className="team-delete-modal__hint">
              Möchtest du sie stattdessen nur sperren (z. B. bei einer Pause), schließe den Dialog und wähle beim
              Bearbeiten „Deaktiviert“. Das Löschen wird im Arbeitgeber-Protokoll festgehalten.
            </p>
            <label className="team-delete-check">
              <input
                type="checkbox"
                checked={deleteTimes}
                onChange={(event) => setDeleteTimes(event.target.checked)}
                disabled={deleting}
              />
              <span>
                Serverseitig synchronisierte Arbeitszeiten dieses Kontos ebenfalls löschen
              </span>
            </label>
            {deleteTimes ? (
              <p className="form-hint">
                Tipp: Sichere die Arbeitszeitnachweise vorher über die Zeiten-Ansicht (CSV/Druck), falls du sie noch brauchst.
              </p>
            ) : (
              <p className="form-hint">
                Die Arbeitszeiten bleiben auf dem Server liegen, sind aber keinem sichtbaren Konto mehr zugeordnet.
              </p>
            )}
            {deleteError && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{deleteError}</span>
              </div>
            )}
            <div className="modal__footer">
              <button type="button" className="btn btn--ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Abbrechen
              </button>
              <button type="button" className="btn btn--danger" onClick={() => void confirmDelete()} disabled={deleting}>
                {deleting ? 'Wird gelöscht …' : 'Konto endgültig löschen'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={credentials !== null}
        onClose={() => setCredentials(null)}
        title="Zugangsdaten"
        subtitle="Gib diese Daten an deine Mitarbeiter:in weiter. Das Startpasswort kann später geändert werden."
        icon={<KeyRound size={20} />}
        size="sm"
      >
        {credentials && (
          <div className="credentials">
            <div className="credentials__row">
              <span>Name</span>
              <strong>{credentials.name}</strong>
            </div>
            <div className="credentials__row">
              <span>E-Mail</span>
              <strong>{credentials.email}</strong>
              <button
                type="button"
                className="icon-btn icon-btn--soft icon-btn--ghost"
                onClick={() => void copyToClipboard(credentials.email, toast, 'E-Mail')}
                aria-label="E-Mail kopieren"
              >
                <Copy size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="credentials__row credentials__row--secret">
              <span>Startpasswort</span>
              <strong>{credentials.password}</strong>
              <button
                type="button"
                className="icon-btn icon-btn--soft icon-btn--ghost"
                onClick={() => void copyToClipboard(credentials.password, toast, 'Passwort')}
                aria-label="Startpasswort kopieren"
              >
                <Copy size={15} aria-hidden="true" />
              </button>
            </div>
            <p className="form-hint">
              Login-Seite: <strong>/login</strong> · Die Person kann sich anmelden und ihr Passwort unter „Mein
              Bereich“ ändern.
            </p>
            <div className="modal__footer">
              <button type="button" className="btn btn--primary" onClick={() => setCredentials(null)}>
                Fertig
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
