import { useId, useLayoutEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, FolderKanban } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { parseDecimalInput } from '../lib/format';
import { PROJECT_COLORS } from '../lib/palette';
import type { Project, ProjectColorId, ProjectInput } from '../types';
import { Modal } from './Modal';

interface ProjectModalProps {
  open: boolean;
  onClose: () => void;
  project?: Project | null;
  onSaved?: (project: Project) => void;
}

interface ProjectFormState {
  name: string;
  client: string;
  color: ProjectColorId;
  hourlyRate: string;
  budgetHours: string;
}

export function ProjectModal({ open, onClose, project, onSaved }: ProjectModalProps) {
  const { state, addProject, updateProject } = useApp();
  const { toast } = useToast();
  const formId = useId();
  const [form, setForm] = useState<ProjectFormState>({
    name: '',
    client: '',
    color: 'coral',
    hourlyRate: '',
    budgetHours: '',
  });
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    setError(null);
    if (project) {
      setForm({
        name: project.name,
        client: project.client,
        color: project.color,
        hourlyRate: project.hourlyRate !== null ? String(project.hourlyRate).replace('.', ',') : '',
        budgetHours: project.budgetHours !== null ? String(project.budgetHours).replace('.', ',') : '',
      });
    } else {
      const used = new Set(state.projects.map((item) => item.color));
      const nextColor = PROJECT_COLORS.find((color) => !used.has(color.id))?.id ?? 'coral';
      setForm({ name: '', client: '', color: nextColor, hourlyRate: '', budgetHours: '' });
    }
  }, [open, project, state.projects]);

  const update = <K extends keyof ProjectFormState>(key: K, value: ProjectFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const rate = parseDecimalInput(form.hourlyRate);
    const budget = parseDecimalInput(form.budgetHours);
    if (form.hourlyRate.trim() !== '' && (rate === null || rate < 0)) {
      setError('Bitte gib einen gültigen Stundensatz an – oder lass das Feld leer.');
      return;
    }
    if (form.budgetHours.trim() !== '' && (budget === null || budget <= 0)) {
      setError('Bitte gib ein gültiges Stundenbudget an – oder lass das Feld leer.');
      return;
    }
    const input: ProjectInput = {
      name: form.name,
      client: form.client,
      color: form.color,
      hourlyRate: form.hourlyRate.trim() === '' ? null : rate,
      budgetHours: form.budgetHours.trim() === '' ? null : budget,
      archived: project?.archived ?? false,
    };
    const result = project ? updateProject(project.id, input) : addProject(input);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
    toast(project ? 'Projekt aktualisiert.' : 'Projekt angelegt.');
    onSaved?.(result.data);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? 'Projekt bearbeiten' : 'Neues Projekt'}
      subtitle={
        project
          ? 'Name, Kunde, Farbe und Konditionen anpassen.'
          : 'Ordne deine Zeiten nach Kunden oder Vorhaben – Farbe inklusive.'
      }
      icon={<FolderKanban size={20} />}
      size="md"
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-name`}>
            Projektname
          </label>
          <input
            id={`${formId}-name`}
            type="text"
            className="input"
            placeholder="z. B. Website Relaunch"
            value={form.name}
            maxLength={60}
            onChange={(event) => update('name', event.target.value)}
            data-autofocus
            required
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-client`}>
            Kunde <span className="form-optional">optional</span>
          </label>
          <input
            id={`${formId}-client`}
            type="text"
            className="input"
            placeholder="z. B. Nordlicht Studio"
            value={form.client}
            maxLength={60}
            onChange={(event) => update('client', event.target.value)}
          />
        </div>

        <div className="form-field">
          <span className="form-label">Projektfarbe</span>
          <div className="swatches" role="radiogroup" aria-label="Projektfarbe">
            {PROJECT_COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                role="radio"
                aria-checked={form.color === color.id}
                aria-label={color.label}
                title={color.label}
                className={`swatch ${form.color === color.id ? 'is-active' : ''}`}
                style={{ backgroundColor: color.hex }}
                onClick={() => update('color', color.id)}
              >
                {form.color === color.id && (
                  <span className="swatch__check" aria-hidden="true">
                    <Check size={14} strokeWidth={3.2} />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="form-grid form-grid--two">
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-rate`}>
              Stundensatz <span className="form-optional">optional</span>
            </label>
            <div className="input-affix">
              <input
                id={`${formId}-rate`}
                type="text"
                inputMode="decimal"
                className="input"
                placeholder="z. B. 95"
                value={form.hourlyRate}
                onChange={(event) => update('hourlyRate', event.target.value)}
              />
              <span className="input-affix__suffix">€ / Std.</span>
            </div>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-budget`}>
              Stundenbudget <span className="form-optional">optional</span>
            </label>
            <div className="input-affix">
              <input
                id={`${formId}-budget`}
                type="text"
                inputMode="decimal"
                className="input"
                placeholder="z. B. 40"
                value={form.budgetHours}
                onChange={(event) => update('budgetHours', event.target.value)}
              />
              <span className="input-affix__suffix">Std.</span>
            </div>
          </div>
        </div>

        <p className="form-hint">
          Mit Stundensatz und Budget siehst du in Berichten, wie viel Umsatz du bereits erarbeitet hast – und wie
          viel Budget noch übrig ist.
        </p>

        {error && (
          <div className="form-error" role="alert">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary">
            {project ? 'Änderungen speichern' : 'Projekt anlegen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
