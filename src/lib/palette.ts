import type { ProjectColorId } from '../types';

export interface ProjectColor {
  id: ProjectColorId;
  label: string;
  hex: string;
}

export const PROJECT_COLORS: ProjectColor[] = [
  { id: 'coral', label: 'Koralle', hex: '#F26A3E' },
  { id: 'sage', label: 'Salbei', hex: '#4F9273' },
  { id: 'sun', label: 'Sonne', hex: '#E8A526' },
  { id: 'sky', label: 'Himmel', hex: '#4B7FC7' },
  { id: 'lilac', label: 'Flieder', hex: '#8A6EC6' },
  { id: 'rose', label: 'Rosé', hex: '#D7627A' },
  { id: 'teal', label: 'Lagune', hex: '#2B9999' },
  { id: 'slate', label: 'Schiefer', hex: '#64717C' },
];

export function getProjectColor(id: ProjectColorId | string | null | undefined): ProjectColor {
  return PROJECT_COLORS.find((color) => color.id === id) ?? PROJECT_COLORS[7];
}

export function projectTint(hex: string, strength = 15): string {
  return `color-mix(in srgb, ${hex} ${strength}%, transparent)`;
}

export function projectInk(hex: string): string {
  return `color-mix(in srgb, ${hex} 72%, var(--ink))`;
}
