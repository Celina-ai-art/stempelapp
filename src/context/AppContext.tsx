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
  Project,
  ProjectInput,
  Result,
  Settings,
  ThemeMode,
  TimeEntry,
} from '../types';
import { parseBackup } from '../lib/backup';
import { newId } from '../lib/id';
import { createDefaultProject, createDemoState, STORAGE_KEY } from '../lib/seed';
import { getActiveEntry, sortEntriesDesc } from '../lib/time';
import { validateAbsenceInput, validateEntryDraft, validateProjectInput } from '../lib/validation';

interface AppContextValue {
  state: AppState;
  clockIn: (projectId: string | null) => Result;
  startBreak: () => Result;
  resumeWork: (projectId?: string | null) => Result;
  clockOut: () => Result;
  updateActiveProject: (projectId: string | null) => Result;
  addEntry: (draft: EntryDraft) => Result<TimeEntry>;
  updateEntry: (id: string, draft: EntryDraft) => Result<TimeEntry>;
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
  loadDemo: () => void;
  importBackup: (raw: string) => Result;
}

const AppContext = createContext<AppContextValue | null>(null);

function readInitialState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return parseBackup(raw);
  } catch (error) {
    console.warn('Gespeicherte Daten konnten nicht gelesen werden.', error);
  }
  return createDemoState(new Date());
}

function createEntry(
  type: EntryType,
  start: Date,
  end: Date | null,
  projectId: string | null,
  note: string,
  nowIso: string,
): TimeEntry {
  return {
    id: newId(),
    type,
    start: start.toISOString(),
    end: end ? end.toISOString() : null,
    projectId: type === 'work' ? projectId : null,
    note: note.trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Beim ersten echten Stempeln oder Nachtragen werden die Beispieldaten
 * verworfen. Ein ausgewähltes Projekt bleibt erhalten, damit der Stempelvorgang
 * nahtlos weiterläuft.
 */
function leaveDemo(prev: AppState, keepProjectId: string | null): AppState {
  if (!prev.isDemo) return prev;
  const kept = keepProjectId ? prev.projects.find((project) => project.id === keepProjectId) : undefined;
  const project: Project = kept
    ? { ...kept, archived: false }
    : createDefaultProject(new Date());
  return {
    ...prev,
    isDemo: false,
    entries: [],
    absences: [],
    projects: [project],
  };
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
    name: input.name.trim().slice(0, 80) || 'Du',
    role: input.role.trim().slice(0, 80),
    dailyHours,
    vacationDays,
    roundingMinutes: input.roundingMinutes,
    theme: input.theme,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(readInitialState);
  const stateRef = useRef(state);

  const commit = useCallback((updater: (prev: AppState) => AppState) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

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
        const base = leaveDemo(current, projectId);
        const entry = createEntry('work', now, null, projectId, '', nowIso);
        return { ...base, entries: [...base.entries, entry] };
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
      const pause = createEntry('break', now, null, null, '', nowIso);
      return {
        ...current,
        entries: [...current.entries.map((entry) => (entry.id === activeNow.id ? closed : entry)), pause],
      };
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
        return {
          ...current,
          entries: [...current.entries.map((entry) => (entry.id === activeNow.id ? closed : entry)), work],
        };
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
      return {
        ...current,
        entries: current.entries.map((entry) => (entry.id === activeNow.id ? closed : entry)),
      };
    });
    return { ok: true, data: undefined };
  }, [commit]);

  const updateActiveProject = useCallback(
    (projectId: string | null): Result => {
      const prev = stateRef.current;
      const active = getActiveEntry(prev.entries);
      if (!active) return { ok: false, error: 'Es läuft gerade kein Eintrag.' };
      if (active.type !== 'work') return { ok: false, error: 'Während der Pause kann das Projekt nicht gewechselt werden.' };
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
      const base = leaveDemo(prev, draft.projectId);
      const error = validateEntryDraft(
        { entries: base.entries, projects: base.projects },
        draft,
        nowMs,
      );
      if (error) return { ok: false, error };
      const nowIso = new Date(nowMs).toISOString();
      const entry = createEntry(
        draft.type,
        draft.start,
        draft.end,
        draft.projectId,
        draft.note,
        nowIso,
      );
      commit((current) => {
        const currentBase = leaveDemo(current, draft.projectId);
        return { ...currentBase, entries: [...currentBase.entries, entry] };
      });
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
      const effectiveDraft: EntryDraft =
        existing.end === null ? { ...draft, end: null } : draft;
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
      commit((current) => ({
        ...current,
        entries: current.entries.map((entry) => (entry.id === id ? updated : entry)),
      }));
      return { ok: true, data: updated };
    },
    [commit],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      commit((current) => ({
        ...current,
        entries: current.entries.filter((entry) => entry.id !== id),
      }));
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
        client: input.client.trim(),
        color: input.color,
        hourlyRate: input.hourlyRate,
        budgetHours: input.budgetHours,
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
        client: input.client.trim(),
        color: input.color,
        hourlyRate: input.hourlyRate,
        budgetHours: input.budgetHours,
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
        return { ok: false, error: 'Für dieses Projekt gibt es bereits Zeiten. Archiviere es, statt es zu löschen.' };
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
        absences: current.absences.filter((absence) => absence.id !== id),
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
      isDemo: false,
      entries: [],
      absences: [],
      projects: [createDefaultProject()],
    }));
  }, [commit]);

  const loadDemo = useCallback(() => {
    commit((current) => createDemoState(new Date(), current.settings.theme));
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
      loadDemo,
      importBackup,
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
      loadDemo,
      importBackup,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp muss innerhalb von AppProvider verwendet werden.');
  return context;
}
