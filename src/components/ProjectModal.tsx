import { useId, useLayoutEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Clock, FolderKanban } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { getCategoryCreditLabel, getCategoryCreditSeconds } from '../lib/categories';
import { formatDurationWords } from '../lib/format';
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
  note: string;
  color: ProjectColorId;
}

export function ProjectModal({ open, onClose, project, onSaved }: ProjectModalProps) {
  const { state, addProject, updateProject } = useApp();
  const { toast } = useToast();
  const formId = useId();
  const [form, setForm] = useState<ProjectFormState>({
    name: '',
    note: '',
    color: 'coral',
  });
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    setError(null);
    if (project) {
      setForm({
        name: project.name,
        note: project.note ?? '',
        color: project.color,
      });
    } else {
      const used = new Set(state.projects.map((item) => item.color));
      const nextColor = PROJECT_COLORS.find((color) => !used.has(color.id))?.id ?? 'coral';
      setForm({ name: '', note: '', color: nextColor });
    }
  }, [open, project, state.projects]);

  const update = <K extends keyof ProjectFormState>(key: K, value: ProjectFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const creditSeconds = getCategoryCreditSeconds(form.name);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input: ProjectInput = {
      name: form.name,
      note: form.note,
      color: form.color,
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
          ? 'Kategorie, Notiz und Farbe anpassen – mehr braucht es nicht.'
          : 'Kategorie eintippen, kurz notieren, was du machst – fertig.'
      }
      icon={<FolderKanban size={20} />}
      size="md"
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-name`}>
            Kategorie
          </label>
          <input
            id={`${formId}-name`}
            type="text"
            className="input"
            placeholder="z. B. Social Media, Branding, Website"
            value={form.name}
            maxLength={60}
            onChange={(event) => update('name', event.target.value)}
            data-autofocus
            required
          />
        </div>

        {creditSeconds !== null && (
          <p className="form-hint form-hint--credit" role="note">
            <Clock size={15} aria-hidden="true" />
            <span>
              <strong>{getCategoryCreditLabel(form.name)}:</strong> Jeder Arbeitszeit-Eintrag in dieser Kategorie zählt automatisch{' '}
              {formatDurationWords(creditSeconds)} Arbeitszeit – unabhängig von der gestempelten Dauer.
            </span>
          </p>
        )}

        {creditSeconds === null && (
          <p className="form-hint project-modal__rule-info">
            Tipp: Kategorien <strong>Azubispot</strong> (12 Std.) und <strong>DHBW</strong> (8 Std. für Uni-Phasen von Studierenden)
            rechnen automatisch Zeit gut.
          </p>
        )}

        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-note`}>
            Notiz <span className="form-optional">was machst du?</span>
          </label>
          <textarea
            id={`${formId}-note`}
            className="input textarea"
            rows={3}
            maxLength={300}
            placeholder="z. B. Instagram-Posts, Reels und Community Management"
            value={form.note}
            onChange={(event) => update('note', event.target.value)}
          />
        </div>

        <div className="form-field">
          <span className="form-label">Farbe</span>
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

        <p className="form-hint">
          Keine Stundenangabe, keine Kosten: Kategorie und Notiz reichen, um deine Zeit zu ordnen.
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
