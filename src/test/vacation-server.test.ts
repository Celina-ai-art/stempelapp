import { describe, expect, it } from 'vitest';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import { ApiError, canDecideRequest, normalizeVacationInput, sanitizeRequest } from '../../api/_lib/vacations.js';

const base = {
  id: '11111111-1111-4111-8111-111111111111',
  startDate: '2026-12-28',
  endDate: '2026-12-30',
  note: 'Winterurlaub',
  employeeName: 'Mia Mitarbeit',
  employeeEmail: 'mia@example.com',
  approverEmail: 'chef@example.com',
  workingDays: 3,
  status: 'pending',
  createdAt: '2026-12-20T09:00:00.000Z',
  updatedAt: '2026-12-20T09:00:00.000Z',
  manageToken: 'geheimer-manage-token',
  approvalToken: 'geheimer-approval-token',
  rejectionToken: 'geheimer-rejection-token',
  emailStatus: {},
};

describe('Urlaubsanträge – Serverlogik', () => {
  it('markiert kontogebundene Anträge als ownerBound und entfernt alle Tokens', () => {
    const sanitized = sanitizeRequest({ ...base, ownerId: 'emp-1', ownerRole: 'mitarbeiter' });
    expect(sanitized.ownerBound).toBe(true);
    expect(sanitized.decidedByName).toBe('');
    const serialized = JSON.stringify(sanitized);
    expect(serialized).not.toContain('geheimer-manage-token');
    expect(serialized).not.toContain('geheimer-approval-token');
    expect(serialized).not.toContain('geheimer-rejection-token');
    expect(serialized).not.toContain('ownerId');
    expect(serialized).not.toContain('ownerRole');
    expect(serialized).not.toContain('emp-1');
  });

  it('kennzeichnet Gast-Anträge ohne Konto nicht als ownerBound', () => {
    const sanitized = sanitizeRequest({ ...base });
    expect(sanitized.ownerBound).toBe(false);
    expect(sanitized.approvalUrl).toBeUndefined();
  });

  it('übernimmt Entscheidungsdaten und die Begründung', () => {
    const sanitized = sanitizeRequest({
      ...base,
      status: 'rejected',
      decidedAt: '2026-12-21T10:00:00.000Z',
      decidedByName: 'Alex Studio',
      rejectionReason: 'Zu viele im Urlaub.',
      ownerId: 'emp-1',
    });
    expect(sanitized.status).toBe('rejected');
    expect(sanitized.decidedAt).toBe('2026-12-21T10:00:00.000Z');
    expect(sanitized.decidedByName).toBe('Alex Studio');
    expect(sanitized.rejectionReason).toBe('Zu viele im Urlaub.');
    expect(sanitized.ownerBound).toBe(true);
  });

  it('validiert und normalisiert Eingaben für neue Anträge', () => {
    const normalized = normalizeVacationInput({
      startDate: '2026-12-28',
      endDate: '2026-12-30',
      note: '  Winterurlaub  ',
      employeeName: '  Mia Mitarbeit ',
      employeeEmail: ' mia@example.com ',
      approverEmail: ' chef@example.com ',
      workingDays: 3,
    });
    expect(normalized).toEqual({
      startDate: '2026-12-28',
      endDate: '2026-12-30',
      note: 'Winterurlaub',
      employeeName: 'Mia Mitarbeit',
      employeeEmail: 'mia@example.com',
      approverEmail: 'chef@example.com',
      workingDays: 3,
    });
  });

  it('lehnt ungültige Zeiträume und fehlende Arbeitstage ab', () => {
    const valid = {
      startDate: '2026-12-28',
      endDate: '2026-12-30',
      employeeName: 'Mia Mitarbeit',
      employeeEmail: 'mia@example.com',
      approverEmail: 'chef@example.com',
      workingDays: 3,
    };
    expect(() => normalizeVacationInput({ ...valid, endDate: '2026-12-27' })).toThrow(ApiError);
    expect(() => normalizeVacationInput({ ...valid, endDate: '2028-01-05' })).toThrow(/höchstens ein Jahr/);
    expect(() => normalizeVacationInput({ ...valid, workingDays: 0 })).toThrow(/Arbeitstage/);
    expect(() => normalizeVacationInput({ ...valid, employeeEmail: 'kaputt' })).toThrow(/E-Mail-Adresse/);
  });

  it('erlaubt keine Selbst-Genehmigung – auch nicht für die Studioleitung', () => {
    const ownerBound = { ...base, ownerId: 'chef-1', ownerRole: 'chef' };
    expect(canDecideRequest({ id: 'chef-1', role: 'chef' }, ownerBound)).toBe(false);
    expect(canDecideRequest({ id: 'chef-2', role: 'chef' }, ownerBound)).toBe(true);
    expect(canDecideRequest({ id: 'emp-1', role: 'mitarbeiter' }, ownerBound)).toBe(false);
    expect(canDecideRequest(null, ownerBound)).toBe(false);
    expect(canDecideRequest({ id: 'emp-1', role: 'mitarbeiter' }, base)).toBe(true);
  });
});
