import { apiFetch } from '../lib/api';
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
import type {
  Absence,
  AbsenceInput,
  AppState,
  EntryDraft,
  EntryType,
  PauseInterval,
  Project,
  ProjectInput,
  Result,
  Settings,
  ThemeMode,
  TimeEntry,
  VacationRequest,
  VacationRequestInput,
} from '../types';
import { useAuth } from './AuthContext';
import { parseBackup } from '../lib/backup';
import { createDefaultProjects } from '../lib/categories';
import {
  applyEmploymentPreset,
  normalizeDailyHours,
  normalizeEmploymentType,
  normalizeVacationEntitlement,
  sameDailyHours,
} from '../lib/employment';
import { newId } from '../lib/id';
import { createInitialState, STORAGE_KEY } from '../lib/seed';
import { earliestEntryDate, getActiveEntry, sortEntriesDesc } from '../lib/time';
import {
  validateAbsenceInput,
  validateEntryDraft,
  validatePauseInterval,
  validateProjectInput,
  validateVacationRequest,
} from '../lib/validation';

interface CreateVacationResponse {
  ok: true;
  request: VacationRequest;
  approvalUrl?: string;
  manageToken?: string;
}

interface ListVacationResponse {
  ok: true;
  requests: VacationRequest[];
}

interface WithdrawVacationResponse {
  ok: true;
  request: VacationRequest;
}

interface DecideVacationResponse {
  ok: true;
  request: VacationRequest;
}

interface AppContextValue {
  state: AppState;
  clockIn: (projectId: string | null) => Result;
  startBreak: () => Result;
  resumeWork: (projectId?: string | null) => Result;
  clockOut: () => Result;
  updateActiveProject: (projectId: string | null) => Result;
  addEntry: (draft: EntryDraft) => Result<TimeEntry>;
  updateEntry: (id: string, draft: EntryDraft) => Result<TimeEntry>;
  addWorkEntry: (draft: EntryDraft, pause: PauseInterval | null) => Result<TimeEntry>;
  updateWorkEntry: (id: string, draft: EntryDraft, pause: PauseInterval | null) => Result<TimeEntry>;
  deleteEntry: (id: string) => void;
  addProject: (input: ProjectInput) => Result<Project>;
  updateProject: (id: string, input: ProjectInput) => Result<Project>;
  deleteProject: (id: string) => Result;
  addAbsence: (input: AbsenceInput) => Result<Absence>;
  updateAbsence: (id: string, input: AbsenceInput) => Result<Absence>;
  deleteAbsence: (id: string) => void;
  updateSettings: (settings: Settings) => void;
  setTheme: (theme: ThemeMode) => void;
  clearAllData: () => void;
  importBackup: (raw: string) => Result;
  submitVacationRequest: (input: VacationRequestInput) => Promise<Result<VacationRequest>>;
  syncVacationRequests: () => Promise<Result<{ changed: number }>>;
  withdrawVacationRequest: (id: string) => Promise<Result<VacationRequest>>;
  decideVacationRequest: (id: string, decision: 'approved' | 'rejected', reason?: string) => Promise<Result<VacationRequest>>;
  forgetVacationRequest: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readInitialState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = parseBackup(raw);
      // Frühere Versionen sind mit leerer Projektliste gestartet. Wer noch
      // nichts erfasst hat, bekommt die Standard-Kategorien einmalig dazu.
      const untouched =
        parsed.projects.length === 0 &&
        parsed.entries.length === 0 &&
        parsed.absences.length === 0 &&
        parsed.vacationRequests.length === 0 &&
        !parsed.trackingStartDate;
      if (!parsed.defaultCategoriesSeeded && untouched) {
        return {
          ...parsed,
          projects: createDefaultProjects(),
          defaultCategoriesSeeded: true,
        };
      }
      return parsed;
    }
  } catch (error) {
    console.warn('Gespeicherte Daten konnten nicht gelesen werden.', error);
  }
  return createInitialState();
}

function createEntry(
  type: EntryType,
  start: Date,
  end: Date | null,
  projectId: string | null,
  note: string,
  nowIso: string,
  linkedWorkId: string | null = null,
): TimeEntry {
  return {
    id: newId(),
    type,
    start: start.toISOString(),
    end: end ? end.toISOString() : null,
    projectId: type === 'work' ? projectId : null,
    note: note.trim(),
    linkedWorkId: type === 'break' ? linkedWorkId : null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/** Setzt Einträge und berechnet den Beginn der Zeiterfassung neu. */
function withEntries(state: AppState, entries: TimeEntry[]): AppState {
  return { ...state, entries, trackingStartDate: earliestEntryDate(entries) };
}

function sanitizeSettings(input: Settings, previous: Settings): Settings {
  const dailyHours = input.dailyHours.map((hour) => {
    if (!Number.isFinite(hour)) return 0;
    return Math.min(24, Math.max(0, Math.round(hour * 100) / 100));
  }) as Settings['dailyHours'];
  const vacationDays = Number.isFinite(input.vacationDays)
    ? Math.min(365, Math.max(0, Math.round(input.vacationDays * 2) / 2))
    : previous.vacationDays;
  return {
    name: input.name.trim().slice(0, 80),
    role: input.role.trim().slice(0, 80),
    email: input.email.trim().slice(0, 254),
    approverEmail: input.approverEmail.trim().slice(0, 254),
    dailyHours,
    vacationDays,
    roundingMinutes: input.roundingMinutes,
    theme: input.theme,
    employmentType: normalizeEmploymentType(input.employmentType ?? previous.employmentType),
  };
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const response = await apiFetch(path, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const message =
        payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : `Der Server hat mit Status ${response.status} geantwortet. Bitte versuche es erneut.`;
      return { ok: false, error: message };
    }
    return { ok: true, data: payload as T };
  } catch {
    return {
      ok: false,
      error: 'Der Server ist gerade nicht erreichbar. Bitte prüfe deine Verbindung und versuche es erneut.',
    };
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<AppState>(readInitialState);
  const stateRef = useRef(state);
  const syncInFlight = useRef<Promise<Result<{ changed: number }>> | null>(null);

  const commit = useCallback((updater: (prev: AppState) => AppState) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  // Der Mitarbeiter-Typ wird von der Studioleitung im Team gepflegt. Ändert er
  // sich, übernimmt der lokale Wochenplan einmalig die passende Vorgabe
  // (Student: 40 Std./Woche, Vollzeit: 40 Std./Woche + mind. 20 Urlaubstage).
  const authEmploymentType = user?.employmentType ?? null;
  useEffect(() => {
    if (!authEmploymentType) return;
    if (stateRef.current.settings.employmentType === authEmploymentType) return;
    commit((prev) => ({
      ...prev,
      settings: applyEmploymentPreset(prev.settings, authEmploymentType),
    }));
  }, [authEmploymentType, commit]);

  // Der Urlaubsanspruch wird von der Studioleitung im Team pro Konto gepflegt
  // und gilt geräteunabhängig. Der lokale Wert spiegelt ihn für Statistiken,
  // Anträge und den Kalender.
  const authVacationDays = user?.vacationDays ?? null;
  useEffect(() => {
    if (authVacationDays === null) return;
    const entitlement = normalizeVacationEntitlement(authVacationDays);
    if (stateRef.current.settings.vacationDays === entitlement) return;
    commit((prev) => ({
      ...prev,
      settings: { ...prev.settings, vacationDays: entitlement },
    }));
  }, [authVacationDays, commit]);

  // Auch der Wochenplan (Soll-Stunden) wird von der Studioleitung im Team pro
  // Konto gepflegt und geräteunabhängig übernommen.
  const authDailyHours = user?.dailyHours ?? null;
  useEffect(() => {
    if (!authDailyHours) return;
    const hours = normalizeDailyHours(authDailyHours, stateRef.current.settings.dailyHours);
    if (sameDailyHours(stateRef.current.settings.dailyHours, hours)) return;
    commit((prev) => ({
      ...prev,
      settings: { ...prev.settings, dailyHours: hours },
    }));
  }, [authDailyHours, commit]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn('Daten konnten nicht gespeichert werden.', error);
    }
  }, [state]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        const incoming = parseBackup(event.newValue);
        stateRef.current = incoming;
        setState(incoming);
      } catch {
        // Ungültige Fremdänderungen ignorieren.
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const clockIn = useCallback(
    (projectId: string | null): Result => {
      const prev = stateRef.current;
      const active = getActiveEntry(prev.entries);
      if (active) {
        return {
          ok: false,
          error:
            active.type === 'work'
              ? 'Es läuft bereits ein Arbeitseintrag. Beende ihn zuerst.'
              : 'Du bist gerade in der Pause. Setze die Arbeit zuerst fort.',
        };
      }
      if (projectId) {
        const project = prev.projects.find((item) => item.id === projectId);
        if (!project) return { ok: false, error: 'Das gewählte Projekt existiert nicht mehr.' };
        if (project.archived) return { ok: false, error: 'Das gewählte Projekt ist archiviert.' };
      }
      const now = new Date();
      const nowIso = now.toISOString();
      commit((current) => {
        const entry = createEntry('work', now, null, projectId, '', nowIso);
        return withEntries(current, [...current.entries, entry]);
      });
      return { ok: true, data: undefined };
    },
    [commit],
  );

  const startBreak = useCallback((): Result => {
    const prev = stateRef.current;
    const active = getActiveEntry(prev.entries);
    if (!active) return { ok: false, error: 'Es läuft gerade keine Arbeit, die pausiert werden könnte.' };
    if (active.type === 'break') return { ok: false, error: 'Die Pause läuft bereits.' };
    const now = new Date();
    const nowIso = now.toISOString();
    commit((current) => {
      const activeNow = getActiveEntry(current.entries);
      if (!activeNow) return current;
      const closed: TimeEntry = { ...activeNow, end: nowIso, updatedAt: nowIso };
      // Eine Pause über die Stempeluhr ist ein eigenständiger Eintrag zwischen
      // zwei Arbeitsblöcken. Verknüpft werden nur Pausen, die in derselben
      // Maske innerhalb eines Arbeitsblocks erfasst wurden.
      const pause = createEntry('break', now, null, null, '', nowIso);
      return withEntries(
        current,
        [...current.entries.map((entry) => (entry.id === activeNow.id ? closed : entry)), pause],
      );
    });
    return { ok: true, data: undefined };
  }, [commit]);

  const resumeWork = useCallback(
    (projectId?: string | null): Result => {
      const prev = stateRef.current;
      const active = getActiveEntry(prev.entries);
      if (!active) return { ok: false, error: 'Es läuft gerade keine Pause.' };
      if (active.type === 'work') return { ok: false, error: 'Die Arbeit läuft bereits.' };

      let chosenId: string | null;
      if (projectId === undefined) {
        const lastWork = sortEntriesDesc(
          prev.entries.filter((entry) => entry.type === 'work' && entry.end !== null),
        ).find(
          (entry) =>
            entry.projectId &&
            prev.projects.some((project) => project.id === entry.projectId && !project.archived),
        );
        chosenId = lastWork?.projectId ?? null;
      } else {
        chosenId = projectId;
      }

      if (chosenId) {
        const project = prev.projects.find((item) => item.id === chosenId);
        if (!project) return { ok: false, error: 'Das gewählte Projekt existiert nicht mehr.' };
        if (project.archived) return { ok: false, error: 'Das gewählte Projekt ist archiviert.' };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      commit((current) => {
        const activeNow = getActiveEntry(current.entries);
        if (!activeNow) return current;
        const closed: TimeEntry = { ...activeNow, end: nowIso, updatedAt: nowIso };
        const work = createEntry('work', now, null, chosenId, '', nowIso);
        return withEntries(
          current,
          [...current.entries.map((entry) => (entry.id === activeNow.id ? closed : entry)), work],
        );
      });
      return { ok: true, data: undefined };
    },
    [commit],
  );

  const clockOut = useCallback((): Result => {
    const prev = stateRef.current;
    const active = getActiveEntry(prev.entries);
    if (!active) return { ok: false, error: 'Es läuft gerade kein Eintrag.' };
    const now = new Date();
    const nowIso = now.toISOString();
    commit((current) => {
      const activeNow = getActiveEntry(current.entries);
      if (!activeNow) return current;
      const closed: TimeEntry = { ...activeNow, end: nowIso, updatedAt: nowIso };
      return withEntries(
        current,
        current.entries.map((entry) => (entry.id === activeNow.id ? closed : entry)),
      );
    });
    return { ok: true, data: undefined };
  }, [commit]);

  const updateActiveProject = useCallback(
    (projectId: string | null): Result => {
      const prev = stateRef.current;
      const active = getActiveEntry(prev.entries);
      if (!active) return { ok: false, error: 'Es läuft gerade kein Eintrag.' };
      if (active.type !== 'work') {
        return { ok: false, error: 'Während der Pause kann das Projekt nicht gewechselt werden.' };
      }
      if (projectId) {
        const project = prev.projects.find((item) => item.id === projectId);
        if (!project) return { ok: false, error: 'Das gewählte Projekt existiert nicht mehr.' };
        if (project.archived) return { ok: false, error: 'Das gewählte Projekt ist archiviert.' };
      }
      const nowIso = new Date().toISOString();
      commit((current) => ({
        ...current,
        entries: current.entries.map((entry) =>
          entry.id === active.id ? { ...entry, projectId, updatedAt: nowIso } : entry,
        ),
      }));
      return { ok: true, data: undefined };
    },
    [commit],
  );

  const addEntry = useCallback(
    (draft: EntryDraft): Result<TimeEntry> => {
      const prev = stateRef.current;
      const nowMs = Date.now();
      const error = validateEntryDraft(prev, draft, nowMs);
      if (error) return { ok: false, error };
      const nowIso = new Date(nowMs).toISOString();
      const entry = createEntry(draft.type, draft.start, draft.end, draft.projectId, draft.note, nowIso);
      commit((current) => withEntries(current, [...current.entries, entry]));
      return { ok: true, data: entry };
    },
    [commit],
  );

  const updateEntry = useCallback(
    (id: string, draft: EntryDraft): Result<TimeEntry> => {
      const prev = stateRef.current;
      const existing = prev.entries.find((entry) => entry.id === id);
      if (!existing) return { ok: false, error: 'Der Eintrag wurde nicht gefunden.' };
      if (existing.end !== null && draft.end === null) {
        return { ok: false, error: 'Bitte gib ein Ende an.' };
      }
      const effectiveDraft: EntryDraft = existing.end === null ? { ...draft, end: null } : draft;
      const nowMs = Date.now();
      const error = validateEntryDraft(prev, effectiveDraft, nowMs, id);
      if (error) return { ok: false, error };
      const nowIso = new Date(nowMs).toISOString();
      const updated: TimeEntry = {
        ...existing,
        type: effectiveDraft.type,
        start: effectiveDraft.start.toISOString(),
        end: existing.end === null ? null : effectiveDraft.end?.toISOString() ?? existing.end,
        projectId: effectiveDraft.type === 'work' ? effectiveDraft.projectId : null,
        note: effectiveDraft.note.trim(),
        updatedAt: nowIso,
      };
      commit((current) =>
        withEntries(
          current,
          current.entries.map((entry) => (entry.id === id ? updated : entry)),
        ),
      );
      return { ok: true, data: updated };
    },
    [commit],
  );

  const addWorkEntry = useCallback(
    (draft: EntryDraft, pause: PauseInterval | null): Result<TimeEntry> => {
      const prev = stateRef.current;
      if (draft.type !== 'work') return { ok: false, error: 'Ungültiger Eintragstyp.' };
      const nowMs = Date.now();
      const workError = validateEntryDraft(prev, draft, nowMs);
      if (workError) return { ok: false, error: workError };
      const pauseError = validatePauseInterval(prev, draft, pause, nowMs);
      if (pauseError) return { ok: false, error: pauseError };

      const nowIso = new Date(nowMs).toISOString();
      const work = createEntry('work', draft.start, draft.end, draft.projectId, draft.note, nowIso);
      const pauseEntry = pause
        ? createEntry('break', pause.start, pause.end, null, '', nowIso, work.id)
        : null;
      commit((current) =>
        withEntries(current, [...current.entries, work, ...(pauseEntry ? [pauseEntry] : [])]),
      );
      return { ok: true, data: work };
    },
    [commit],
  );

  const updateWorkEntry = useCallback(
    (id: string, draft: EntryDraft, pause: PauseInterval | null): Result<TimeEntry> => {
      const prev = stateRef.current;
      const existing = prev.entries.find((entry) => entry.id === id);
      if (!existing || existing.type !== 'work') {
        return { ok: false, error: 'Der Arbeitseintrag wurde nicht gefunden.' };
      }
      if (existing.end !== null && draft.end === null) {
        return { ok: false, error: 'Bitte gib ein Ende an.' };
      }
      if (existing.end === null && pause) {
        return { ok: false, error: 'Bei einem laufenden Eintrag kann keine Pause angegeben werden.' };
      }
      // Nur abgeschlossene, verknüpfte Pausen werden gemeinsam mit dem Arbeitsblock bearbeitet.
      const linkedBreak =
        prev.entries.find(
          (entry) => entry.type === 'break' && entry.linkedWorkId === id && entry.end !== null,
        ) ?? null;
      const ignoreIds = [id, linkedBreak?.id].filter((value): value is string => Boolean(value));
      const effectiveDraft: EntryDraft = existing.end === null ? { ...draft, end: null } : draft;
      const nowMs = Date.now();
      const workError = validateEntryDraft(prev, effectiveDraft, nowMs, ignoreIds);
      if (workError) return { ok: false, error: workError };
      const pauseError = pause
        ? validatePauseInterval(prev, effectiveDraft, pause, nowMs, ignoreIds)
        : null;
      if (pauseError) return { ok: false, error: pauseError };

      const nowIso = new Date(nowMs).toISOString();
      const updated: TimeEntry = {
        ...existing,
        type: 'work',
        start: effectiveDraft.start.toISOString(),
        end: existing.end === null ? null : effectiveDraft.end?.toISOString() ?? existing.end,
        projectId: effectiveDraft.projectId,
        note: effectiveDraft.note.trim(),
        linkedWorkId: null,
        updatedAt: nowIso,
      };
      commit((current) => {
        const rest = current.entries.filter((entry) => entry.id !== id && entry.id !== linkedBreak?.id);
        const result: TimeEntry[] = [...rest, updated];
        if (existing.end !== null && pause) {
          const base = linkedBreak ?? createEntry('break', pause.start, pause.end, null, '', nowIso, id);
          result.push({
            ...base,
            type: 'break',
            start: pause.start.toISOString(),
            end: pause.end.toISOString(),
            projectId: null,
            linkedWorkId: id,
            updatedAt: nowIso,
          });
        }
        return withEntries(current, result);
      });
      return { ok: true, data: updated };
    },
    [commit],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      commit((current) => {
        const target = current.entries.find((entry) => entry.id === id);
        if (!target) return current;
        const remaining = current.entries.filter((entry) => {
          if (entry.id === id) return false;
          // Wird ein Arbeitsblock gelöscht, verschwindet seine verknüpfte Pause mit.
          if (target.type === 'work' && entry.linkedWorkId === id) return false;
          return true;
        });
        return withEntries(current, remaining);
      });
    },
    [commit],
  );

  const addProject = useCallback(
    (input: ProjectInput): Result<Project> => {
      const prev = stateRef.current;
      const error = validateProjectInput(prev, input);
      if (error) return { ok: false, error };
      const project: Project = {
        id: newId(),
        name: input.name.trim(),
        note: input.note.trim(),
        color: input.color,
        archived: input.archived,
        createdAt: new Date().toISOString(),
      };
      commit((current) => ({ ...current, projects: [...current.projects, project] }));
      return { ok: true, data: project };
    },
    [commit],
  );

  const updateProject = useCallback(
    (id: string, input: ProjectInput): Result<Project> => {
      const prev = stateRef.current;
      const existing = prev.projects.find((project) => project.id === id);
      if (!existing) return { ok: false, error: 'Das Projekt wurde nicht gefunden.' };
      const error = validateProjectInput(prev, input, id);
      if (error) return { ok: false, error };
      if (input.archived && !existing.archived) {
        const active = getActiveEntry(prev.entries);
        if (active?.projectId === id) {
          return { ok: false, error: 'Ein laufendes Projekt kann nicht archiviert werden.' };
        }
      }
      const updated: Project = {
        ...existing,
        name: input.name.trim(),
        note: input.note.trim(),
        color: input.color,
        archived: input.archived,
      };
      commit((current) => ({
        ...current,
        projects: current.projects.map((project) => (project.id === id ? updated : project)),
      }));
      return { ok: true, data: updated };
    },
    [commit],
  );

  const deleteProject = useCallback(
    (id: string): Result => {
      const prev = stateRef.current;
      const active = getActiveEntry(prev.entries);
      if (active?.projectId === id) {
        return { ok: false, error: 'Ein laufendes Projekt kann nicht gelöscht werden.' };
      }
      if (prev.entries.some((entry) => entry.projectId === id)) {
        return {
          ok: false,
          error: 'Für dieses Projekt gibt es bereits Zeiten. Archiviere es, statt es zu löschen.',
        };
      }
      commit((current) => ({
        ...current,
        projects: current.projects.filter((project) => project.id !== id),
      }));
      return { ok: true, data: undefined };
    },
    [commit],
  );

  const addAbsence = useCallback(
    (input: AbsenceInput): Result<Absence> => {
      const prev = stateRef.current;
      const error = validateAbsenceInput(prev, input);
      if (error) return { ok: false, error };
      const nowIso = new Date().toISOString();
      const absence: Absence = {
        id: newId(),
        type: input.type,
        startDate: input.startDate,
        endDate: input.endDate,
        note: input.note.trim(),
        requestId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commit((current) => ({ ...current, absences: [...current.absences, absence] }));
      return { ok: true, data: absence };
    },
    [commit],
  );

  const updateAbsence = useCallback(
    (id: string, input: AbsenceInput): Result<Absence> => {
      const prev = stateRef.current;
      const existing = prev.absences.find((absence) => absence.id === id);
      if (!existing) return { ok: false, error: 'Die Abwesenheit wurde nicht gefunden.' };
      if (existing.requestId) {
        return {
          ok: false,
          error: 'Genehmigte Urlaubsanträge werden über den Urlaubsantrag verwaltet.',
        };
      }
      const error = validateAbsenceInput(prev, input, id);
      if (error) return { ok: false, error };
      const updated: Absence = {
        ...existing,
        type: input.type,
        startDate: input.startDate,
        endDate: input.endDate,
        note: input.note.trim(),
        updatedAt: new Date().toISOString(),
      };
      commit((current) => ({
        ...current,
        absences: current.absences.map((absence) => (absence.id === id ? updated : absence)),
      }));
      return { ok: true, data: updated };
    },
    [commit],
  );

  const deleteAbsence = useCallback(
    (id: string) => {
      commit((current) => ({
        ...current,
        absences: current.absences.filter((absence) => absence.id !== id || Boolean(absence.requestId)),
      }));
    },
    [commit],
  );

  const updateSettings = useCallback(
    (settings: Settings) => {
      commit((current) => ({
        ...current,
        settings: sanitizeSettings(settings, current.settings),
      }));
    },
    [commit],
  );

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      commit((current) => ({ ...current, settings: { ...current.settings, theme } }));
    },
    [commit],
  );

  const clearAllData = useCallback(() => {
    commit((current) => ({
      ...current,
      projects: createDefaultProjects(),
      entries: [],
      absences: [],
      vacationRequests: [],
      trackingStartDate: null,
      defaultCategoriesSeeded: true,
    }));
  }, [commit]);

  const importBackup = useCallback(
    (raw: string): Result => {
      try {
        const imported = parseBackup(raw);
        commit(() => imported);
        return { ok: true, data: undefined };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Die Datei konnte nicht importiert werden.',
        };
      }
    },
    [commit],
  );

  const submitVacationRequest = useCallback(
    async (input: VacationRequestInput): Promise<Result<VacationRequest>> => {
      const prev = stateRef.current;
      const localError = validateVacationRequest(prev, input);
      if (localError) return { ok: false, error: localError };

      const payload: VacationRequestInput = {
        startDate: input.startDate,
        endDate: input.endDate,
        note: input.note.trim(),
        employeeName: input.employeeName.trim(),
        employeeEmail: input.employeeEmail.trim(),
        approverEmail: input.approverEmail.trim(),
        workingDays: input.workingDays,
      };
      const result = await apiRequest<CreateVacationResponse>('/api/vacations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!result.ok) return result;

      const { request, approvalUrl, manageToken } = result.data;
      if (!request || typeof request.id !== 'string') {
        return { ok: false, error: 'Der Server hat eine unerwartete Antwort geliefert.' };
      }
      const localRequest: VacationRequest = {
        ...request,
        approvalUrl: approvalUrl ?? request.approvalUrl,
        manageToken: manageToken ?? request.manageToken,
      };
      commit((current) => {
        const exists = current.vacationRequests.some((item) => item.id === localRequest.id);
        return {
          ...current,
          vacationRequests: exists
            ? current.vacationRequests.map((item) => (item.id === localRequest.id ? { ...item, ...localRequest } : item))
            : [...current.vacationRequests, localRequest],
        };
      });
      window.dispatchEvent(new Event('stempel:notifications-updated'));
      return { ok: true, data: localRequest };
    },
    [commit],
  );

  const syncVacationRequests = useCallback((): Promise<Result<{ changed: number }>> => {
    if (syncInFlight.current) return syncInFlight.current;
    const currentUserId = user?.id ?? null;

    const run = async (): Promise<Result<{ changed: number }>> => {
      const prev = stateRef.current;
      const localIds = prev.vacationRequests.map((request) => request.id);
      if (!currentUserId && localIds.length === 0) return { ok: true, data: { changed: 0 } };

      const remoteRequests: VacationRequest[] = [];
      // Angemeldet: eigene Anträge geräteunabhängig laden (inkl. Entscheidungen).
      if (currentUserId) {
        const mine = await apiRequest<ListVacationResponse>('/api/vacations?scope=mine', { method: 'GET' });
        if (!mine.ok) return mine;
        if (Array.isArray(mine.data.requests)) remoteRequests.push(...mine.data.requests);
      }
      // Zusätzlich lokal bekannte Anträge (z. B. Gast-Anträge) abgleichen.
      if (localIds.length > 0) {
        const byIds = await apiRequest<ListVacationResponse>(
          `/api/vacations?ids=${encodeURIComponent(localIds.join(','))}`,
          { method: 'GET' },
        );
        if (!byIds.ok) return byIds;
        if (Array.isArray(byIds.data.requests)) remoteRequests.push(...byIds.data.requests);
      }

      const remoteMap = new Map(remoteRequests.map((request) => [request.id, request]));
      let changed = 0;

      commit((current) => {
        const localMap = new Map(current.vacationRequests.map((request) => [request.id, request]));
        const mergedList: VacationRequest[] = current.vacationRequests.map((local) => {
          const remote = remoteMap.get(local.id);
          if (!remote) return local;
          const merged: VacationRequest = {
            ...local,
            ...remote,
            approvalUrl: local.approvalUrl,
            manageToken: local.manageToken,
          };
          if (
            merged.status !== local.status ||
            merged.decidedAt !== local.decidedAt ||
            merged.emailStatus?.decision !== local.emailStatus?.decision
          ) {
            changed += 1;
          }
          return merged;
        });
        for (const remote of remoteRequests) {
          if (localMap.has(remote.id)) continue;
          mergedList.push(remote);
          changed += 1;
        }
        const nextRequests = mergedList.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

        const approvedIds = new Set(
          nextRequests.filter((request) => request.status === 'approved').map((request) => request.id),
        );
        let nextAbsences = current.absences.filter(
          (absence) => !absence.requestId || approvedIds.has(absence.requestId),
        );

        for (const request of nextRequests) {
          if (request.status !== 'approved') continue;
          const existing = nextAbsences.find(
            (absence) => absence.requestId === request.id || absence.id === `vacation-${request.id}`,
          );
          const updatedAt = request.decidedAt || request.updatedAt;
          const absence: Absence = existing
            ? {
                ...existing,
                type: 'urlaub',
                startDate: request.startDate,
                endDate: request.endDate,
                note: request.note,
                requestId: request.id,
                updatedAt,
              }
            : {
                id: `vacation-${request.id}`,
                type: 'urlaub',
                startDate: request.startDate,
                endDate: request.endDate,
                note: request.note,
                requestId: request.id,
                createdAt: request.createdAt,
                updatedAt,
              };
          nextAbsences = existing
            ? nextAbsences.map((item) => (item.id === existing.id ? absence : item))
            : [...nextAbsences, absence];
        }

        return { ...current, vacationRequests: nextRequests, absences: nextAbsences };
      });
      return { ok: true, data: { changed } };
    };

    syncInFlight.current = run().finally(() => {
      syncInFlight.current = null;
    });
    return syncInFlight.current;
  }, [commit, user?.id]);

  const withdrawVacationRequest = useCallback(
    async (id: string): Promise<Result<VacationRequest>> => {
      const local = stateRef.current.vacationRequests.find((request) => request.id === id);
      if (!local) return { ok: false, error: 'Der Urlaubsantrag wurde nicht gefunden.' };
      if (local.status !== 'pending') {
        return { ok: false, error: 'Nur offene Urlaubsanträge können zurückgezogen werden.' };
      }
      // Kontogebundene Anträge kann das Konto auch auf einem anderen Gerät
      // zurückziehen (der Server prüft die Sitzung); Gast-Anträge brauchen das
      // Management-Token aus dem ursprünglichen Browser.
      if (!local.manageToken && !(user?.id && local.ownerBound)) {
        return {
          ok: false,
          error: 'Dieser Antrag kann nur in dem Browser zurückgezogen werden, in dem er eingereicht wurde.',
        };
      }
      const result = await apiRequest<WithdrawVacationResponse>('/api/vacation-withdraw', {
        method: 'POST',
        body: JSON.stringify({ id, ...(local.manageToken ? { manageToken: local.manageToken } : {}) }),
      });
      if (!result.ok) return result;
      const updated: VacationRequest = {
        ...local,
        ...result.data.request,
        approvalUrl: local.approvalUrl,
        manageToken: local.manageToken,
      };
      commit((current) => ({
        ...current,
        vacationRequests: current.vacationRequests.map((request) =>
          request.id === id ? updated : request,
        ),
        absences: current.absences.filter((absence) => absence.requestId !== id),
      }));
      return { ok: true, data: updated };
    },
    [commit, user?.id],
  );

  // Entscheidung der Studioleitung – der Server prüft die Rolle. Ist der Antrag
  // auch lokal vorhanden (z. B. eigener Antrag der Studioleitung), wird der
  // Status anschließend über den normalen Sync inkl. Abwesenheit übernommen.
  const decideVacationRequest = useCallback(
    async (id: string, decision: 'approved' | 'rejected', reason?: string): Promise<Result<VacationRequest>> => {
      const result = await apiRequest<DecideVacationResponse>('/api/vacation-decision', {
        method: 'POST',
        body: JSON.stringify({
          id,
          decision,
          reason: decision === 'rejected' ? reason?.trim() || undefined : undefined,
        }),
      });
      if (!result.ok) return result;
      const updated = result.data.request;
      window.dispatchEvent(new Event('stempel:notifications-updated'));
      if (stateRef.current.vacationRequests.some((request) => request.id === id)) {
        await syncVacationRequests();
      }
      return { ok: true, data: updated };
    },
    [syncVacationRequests],
  );

  const forgetVacationRequest = useCallback(
    (id: string) => {
      commit((current) => {
        const request = current.vacationRequests.find((item) => item.id === id);
        if (!request || (request.status !== 'rejected' && request.status !== 'withdrawn')) return current;
        return {
          ...current,
          vacationRequests: current.vacationRequests.filter((item) => item.id !== id),
          absences: current.absences.filter((absence) => absence.requestId !== id),
        };
      });
    },
    [commit],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      clockIn,
      startBreak,
      resumeWork,
      clockOut,
      updateActiveProject,
      addEntry,
      updateEntry,
      addWorkEntry,
      updateWorkEntry,
      deleteEntry,
      addProject,
      updateProject,
      deleteProject,
      addAbsence,
      updateAbsence,
      deleteAbsence,
      updateSettings,
      setTheme,
      clearAllData,
      importBackup,
      submitVacationRequest,
      syncVacationRequests,
      withdrawVacationRequest,
      decideVacationRequest,
      forgetVacationRequest,
    }),
    [
      state,
      clockIn,
      startBreak,
      resumeWork,
      clockOut,
      updateActiveProject,
      addEntry,
      updateEntry,
      addWorkEntry,
      updateWorkEntry,
      deleteEntry,
      addProject,
      updateProject,
      deleteProject,
      addAbsence,
      updateAbsence,
      deleteAbsence,
      updateSettings,
      setTheme,
      clearAllData,
      importBackup,
      submitVacationRequest,
      syncVacationRequests,
      withdrawVacationRequest,
      forgetVacationRequest,
      decideVacationRequest,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp muss innerhalb von AppProvider verwendet werden.');
  return context;
}
