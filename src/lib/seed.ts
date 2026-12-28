import type { AppState, Settings, ThemeMode } from '../types';
import { createDefaultProjects } from './categories';

export const APP_VERSION = 2 as const;
export const APP_RELEASE = '1.12.1';
export const STORAGE_KEY = 'stempelapp.state.v2';

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  role: '',
  email: '',
  approverEmail: '',
  dailyHours: [8, 8, 8, 8, 8, 0, 0],
  vacationDays: 25,
  roundingMinutes: 0,
  theme: 'light',
  employmentType: 'vollzeit',
  federalState: 'ALL',
};

export function cloneDefaultSettings(): Settings {
  return { ...DEFAULT_SETTINGS, dailyHours: [...DEFAULT_SETTINGS.dailyHours] as Settings['dailyHours'] };
}

/**
 * Frischer Zustand: Standard-Kategorien (Azubispot, PowerPoint, Schulen,
 * Vertrieb, Studenten), aber keine Zeiten, keine Beispieldaten und keine Minusstunden.
 */
export function createInitialState(settings: Settings = cloneDefaultSettings()): AppState {
  return {
    version: APP_VERSION,
    settings: { ...settings, dailyHours: [...settings.dailyHours] as Settings['dailyHours'] },
    projects: createDefaultProjects(),
    entries: [],
    absences: [],
    vacationRequests: [],
    trackingStartDate: null,
    defaultCategoriesSeeded: true,
  };
}

export function defaultThemeSettings(theme: ThemeMode = 'light'): Settings {
  return { ...cloneDefaultSettings(), theme };
}
