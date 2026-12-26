import type { AppState, Settings, ThemeMode } from '../types';

export const APP_VERSION = 2 as const;
export const APP_RELEASE = '1.6.0';
export const STORAGE_KEY = 'stempelapp.state.v2';

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  role: '',
  email: '',
  approverEmail: '',
  dailyHours: [8, 8, 8, 8, 8, 0, 0],
  vacationDays: 28,
  roundingMinutes: 0,
  theme: 'light',
};

export function cloneDefaultSettings(): Settings {
  return { ...DEFAULT_SETTINGS, dailyHours: [...DEFAULT_SETTINGS.dailyHours] as Settings['dailyHours'] };
}

/** Frischer, leerer Zustand: keine vorgefertigten Projekte, keine Beispieldaten, keine Minusstunden. */
export function createInitialState(settings: Settings = cloneDefaultSettings()): AppState {
  return {
    version: APP_VERSION,
    settings: { ...settings, dailyHours: [...settings.dailyHours] as Settings['dailyHours'] },
    projects: [],
    entries: [],
    absences: [],
    vacationRequests: [],
    trackingStartDate: null,
  };
}

export function defaultThemeSettings(theme: ThemeMode = 'light'): Settings {
  return { ...cloneDefaultSettings(), theme };
}
