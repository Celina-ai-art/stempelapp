import type { SessionUser } from '../types';

type RoleCarrier = Pick<SessionUser, 'role'> | null | undefined;

/**
 * Angemeldete Mitarbeiter:innen ohne Studioleitung. Sie stempeln, tragen Zeiten
 * nach, beantragen Urlaub, melden sich krank, schreiben Nachrichten, sehen ihre
 * Berichte und teilen Ideen mit der Studioleitung – Projekte, Einstellungen und
 * Team bleiben der Studioleitung vorbehalten. Ohne Anmeldung (lokaler Modus)
 * bleibt der bisherige Funktionsumfang erhalten.
 */
export function isRestrictedEmployee(user: RoleCarrier): boolean {
  return user?.role === 'mitarbeiter';
}

/** Projekte und Einstellungen: Studioleitung und lokaler Gast-Modus. */
export function canManageStudio(user: RoleCarrier): boolean {
  return !isRestrictedEmployee(user);
}

/** Teamverwaltung: ausschließlich die Studioleitung. */
export function canManageTeam(user: RoleCarrier): boolean {
  return user?.role === 'chef';
}
