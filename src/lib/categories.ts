import type { Project, ProjectColorId } from '../types';

export const AZUBISPOT_CATEGORY = 'Azubispot';
/** Azubispot zählt pro Arbeitszeit-Eintrag automatisch 12 Stunden – unabhängig von der gestempelten Dauer. */
export const AZUBISPOT_SECONDS = 12 * 60 * 60;
export const DHBW_CATEGORY = 'DHBW';
/** DHBW (Uni-Phase von Studierenden, z. B. 3-Monats-Wechsel): 8 Stunden pro Tag automatisch angerechnet. */
export const DHBW_SECONDS = 8 * 60 * 60;

/** Normalisiert Kategorie-Namen für Sonderregeln: Groß-/Kleinschreibung, Leerzeichen und Bindestriche zählen nicht. */
export function normalizeCategoryName(name: string): string {
  return name.trim().toLowerCase().replace(/[\s\-_]+/g, '');
}

/**
 * Feste Zeitgutschrift in Sekunden für eine Kategorie – oder null, wenn die
 * Kategorie nach normaler gestempelter Zeit zählt.
 */
export function getCategoryCreditSeconds(name: string | null | undefined): number | null {
  if (!name) return null;
  const key = normalizeCategoryName(name);
  if (key === 'azubispot') return AZUBISPOT_SECONDS;
  if (key === 'dhbw') return DHBW_SECONDS;
  return null;
}

/** Anzeigename der Sonderregel für Hinweistexte. */
export function getCategoryCreditLabel(name: string | null | undefined): string {
  return name && normalizeCategoryName(name) === 'dhbw' ? DHBW_CATEGORY : AZUBISPOT_CATEGORY;
}

export function getProjectCreditSeconds(
  project: Pick<Project, 'name'> | null | undefined,
): number | null {
  return project ? getCategoryCreditSeconds(project.name) : null;
}

export interface DefaultCategory {
  id: string;
  name: string;
  note: string;
  color: ProjectColorId;
}

/** Kategorien, die ab dem ersten Start vorhanden sind. Sie lassen sich umbenennen, archivieren und löschen. */
export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { id: 'default-azubispot', name: AZUBISPOT_CATEGORY, note: '', color: 'coral' },
  { id: 'default-powerpoint', name: 'PowerPoint', note: '', color: 'sun' },
  { id: 'default-schulen', name: 'Schulen', note: '', color: 'sky' },
  { id: 'default-vertrieb', name: 'Vertrieb', note: '', color: 'sage' },
  { id: 'default-studenten', name: 'Studenten', note: '', color: 'lilac' },
];

export function createDefaultProjects(createdAt: string = new Date().toISOString()): Project[] {
  return DEFAULT_CATEGORIES.map((category) => ({
    ...category,
    archived: false,
    createdAt,
  }));
}
