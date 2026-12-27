import type { Project, ProjectColorId } from '../types';

export const AZUBISPOT_CATEGORY = 'Azubispot';
/** Azubispot zählt pro Arbeitszeit-Eintrag automatisch 12 Stunden – unabhängig von der gestempelten Dauer. */
export const AZUBISPOT_SECONDS = 12 * 60 * 60;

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
  return normalizeCategoryName(name) === 'azubispot' ? AZUBISPOT_SECONDS : null;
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
