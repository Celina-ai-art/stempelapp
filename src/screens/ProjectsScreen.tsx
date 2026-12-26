import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Briefcase,
  Clock,
  Euro,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { ProjectModal } from '../components/ProjectModal';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import {
  formatCurrency,
  formatDuration,
  formatDurationWords,
} from '../lib/format';
import { getProjectColor, projectInk, projectTint } from '../lib/palette';
import { getActiveEntry, getProjectTotals, type ProjectTotals } from '../lib/time';
import type { Project } from '../types';

export function ProjectsScreen() {
  const { state, updateProject, deleteProject } = useApp();
  const { toast } = useToast();
  const now = useNow(30000);
  const nowMs = now.getTime();

  const [modalOpen, setModalOpen] = useState(false);
  const [editProject, setEditProject] = useState<Project | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get('neu') !== '1') return;
    setEditProject(null);
    setModalOpen(true);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const activeEntry = getActiveEntry(state.entries);
  const totals = useMemo(() => getProjectTotals(state, nowMs), [state, nowMs]);

  const activeProjects = state.projects.filter((project) => !project.archived);
  const archivedProjects = state.projects.filter((project) => project.archived);

  const monthSeconds = state.projects.reduce((sum, project) => sum + (totals[project.id]?.monthSeconds ?? 0), 0);
  const monthRevenue = state.projects.reduce((sum, project) => sum + (totals[project.id]?.monthRevenue ?? 0), 0);

  const openNew = () => {
    setEditProject(null);
    setModalOpen(true);
  };

  const openEdit = (project: Project) => {
    setEditProject(project);
    setModalOpen(true);
  };

  const handleArchiveToggle = (project: Project, archived: boolean) => {
    const result = updateProject(project.id, {
      name: project.name,
      client: project.client,
      color: project.color,
      hourlyRate: project.hourlyRate,
      budgetHours: project.budgetHours,
      archived,
    });
    if (!result.ok) {
      toast(result.error, 'error');
      return;
    }
    toast(archived ? 'Projekt archiviert – die Zeiten bleiben erhalten.' : 'Projekt reaktiviert.');
  };

  const renderCard = (project: Project, archivedView: boolean) => {
    const color = getProjectColor(project.color);
    const projectTotals: ProjectTotals = totals[project.id] ?? {
      totalSeconds: 0,
      monthSeconds: 0,
      weekSeconds: 0,
      totalRevenue: 0,
      monthRevenue: 0,
      entryCount: 0,
    };
    const isRunning = activeEntry?.projectId === project.id;
    const budgetSeconds = project.budgetHours !== null ? project.budgetHours * 3600 : null;
    const budgetUsage = budgetSeconds ? projectTotals.totalSeconds / budgetSeconds : 0;
    const budgetPercent = Math.round(budgetUsage * 100);
    const budgetOver = budgetSeconds !== null && projectTotals.totalSeconds > budgetSeconds;
    const canDelete = projectTotals.entryCount === 0 && !isRunning;

    return (
      <article
        key={project.id}
        className={`card project-card ${isRunning ? 'is-running' : ''} ${archivedView ? 'is-archived' : ''}`}
      >
        <div
          className="project-card__banner"
          style={{
            backgroundColor: projectTint(color.hex, archivedView ? 8 : 16),
            color: projectInk(color.hex),
          }}
        >
          <span className="project-card__mark" style={{ backgroundColor: color.hex }} aria-hidden="true">
            <FolderKanban size={19} />
          </span>
          <div className="project-card__banner-right">
            {isRunning && <span className="badge badge--live">läuft gerade</span>}
            {archivedView && <span className="badge badge--neutral">Archiviert</span>}
            <button
              type="button"
              className="icon-btn icon-btn--on-tint"
              onClick={() => openEdit(project)}
              aria-label={`Projekt ${project.name} bearbeiten`}
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="project-card__body">
          <p className="project-card__client">{project.client || 'Internes Projekt'}</p>
          <h3 className="project-card__name">{project.name}</h3>

          <div className="project-card__metrics">
            <div>
              <span>Dieser Monat</span>
              <strong>{formatDuration(projectTotals.monthSeconds)}</strong>
            </div>
            <div>
              <span>Gesamt</span>
              <strong>{formatDuration(projectTotals.totalSeconds)}</strong>
            </div>
            {project.hourlyRate !== null && project.hourlyRate > 0 ? (
              <div>
                <span>Umsatz (Monat)</span>
                <strong>{formatCurrency(projectTotals.monthRevenue)}</strong>
              </div>
            ) : (
              <div>
                <span>Einträge</span>
                <strong>{projectTotals.entryCount}</strong>
              </div>
            )}
          </div>

          {budgetSeconds !== null ? (
            <div className={`budget ${budgetOver ? 'is-over' : ''}`}>
              <div className="budget__row">
                <span>
                  Budget: {formatDurationWords(projectTotals.totalSeconds)} von {formatDurationWords(budgetSeconds)}
                </span>
                <strong>{budgetPercent}%</strong>
              </div>
              <div
                className="budget__track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, budgetPercent)}
                aria-label="Budgetauslastung"
              >
                <span
                  className="budget__fill"
                  style={{
                    width: `${Math.min(100, Math.max(projectTotals.totalSeconds > 0 ? 3 : 0, budgetUsage * 100))}%`,
                    backgroundColor: budgetOver ? 'var(--danger)' : color.hex,
                  }}
                />
              </div>
              <p className="budget__hint">
                {budgetOver
                  ? `Budget um ${formatDurationWords(projectTotals.totalSeconds - budgetSeconds)} überschritten`
                  : `Noch ${formatDurationWords(budgetSeconds - projectTotals.totalSeconds)} im Budget`}
                {project.hourlyRate && project.hourlyRate > 0
                  ? ` · ${formatCurrency(project.hourlyRate)}/Std.`
                  : ''}
              </p>
            </div>
          ) : project.hourlyRate && project.hourlyRate > 0 ? (
            <div className="project-card__rate-row">
              <span className="project-card__rate">
                <Euro size={14} aria-hidden="true" /> {formatCurrency(project.hourlyRate)} pro Stunde
              </span>
              <span className="project-card__total-revenue">{formatCurrency(projectTotals.totalRevenue)} gesamt</span>
            </div>
          ) : (
            <div className="project-card__rate-row">
              <span className="project-card__rate project-card__rate--muted">Kein Stundensatz hinterlegt</span>
            </div>
          )}
        </div>

        <footer className="project-card__foot">
          <Link to={`/zeiten?projekt=${project.id}`} className="text-link">
            Zeiten ansehen <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <div className="project-card__foot-actions">
            {archivedView ? (
              <button
                type="button"
                className="btn btn--soft btn--xs"
                onClick={() => handleArchiveToggle(project, false)}
              >
                <ArchiveRestore size={14} aria-hidden="true" /> Reaktivieren
              </button>
            ) : (
              <button
                type="button"
                className="icon-btn icon-btn--ghost"
                onClick={() => handleArchiveToggle(project, true)}
                aria-label={`Projekt ${project.name} archivieren`}
                title="Archivieren"
              >
                <Archive size={16} aria-hidden="true" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                className="icon-btn icon-btn--ghost icon-btn--danger"
                onClick={() => setDeleteTarget(project)}
                aria-label={`Projekt ${project.name} löschen`}
                title="Löschen (nur ohne Zeiten möglich)"
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </footer>
      </article>
    );
  };

  return (
    <div className="page page--projects">
      <PageHeader
        eyebrow="Projekte"
        title={
          <>
            Projekte, die <em>zählen.</em>
          </>
        }
        subtitle="Ordne deine Zeit nach Kunden und Vorhaben – mit Stundensatz und Budget im Blick."
        actions={
          <button type="button" className="btn btn--primary" onClick={openNew}>
            <Plus size={17} aria-hidden="true" />
            Neues Projekt
          </button>
        }
      />

      <div className="mini-stats">
        <div className="card mini-stat">
          <span className="mini-stat__icon mini-stat__icon--coral" aria-hidden="true">
            <FolderKanban size={19} />
          </span>
          <div>
            <span className="mini-stat__label">Aktive Projekte</span>
            <strong className="mini-stat__value">{activeProjects.length}</strong>
          </div>
        </div>
        <div className="card mini-stat">
          <span className="mini-stat__icon mini-stat__icon--sage" aria-hidden="true">
            <Clock size={19} />
          </span>
          <div>
            <span className="mini-stat__label">Projektstunden im Monat</span>
            <strong className="mini-stat__value">{formatDuration(monthSeconds)}</strong>
          </div>
        </div>
        <div className="card mini-stat">
          <span className="mini-stat__icon mini-stat__icon--sun" aria-hidden="true">
            <Euro size={19} />
          </span>
          <div>
            <span className="mini-stat__label">Umsatz im Monat</span>
            <strong className="mini-stat__value">{formatCurrency(monthRevenue)}</strong>
          </div>
        </div>
      </div>

      {activeProjects.length > 0 ? (
        <div className="projects-grid">{activeProjects.map((project) => renderCard(project, false))}</div>
      ) : (
        <section className="card projects-empty">
          <EmptyState
            icon={<Briefcase size={26} />}
            title="Noch keine Projekte"
            description="Lege dein erstes Projekt selbst an – mit eigenem Namen, Kunde, Farbe und Konditionen. Vorgefertigte Projekte gibt es nicht."
            action={
              <button type="button" className="btn btn--primary" onClick={openNew}>
                <Plus size={17} aria-hidden="true" /> Erstes Projekt anlegen
              </button>
            }
          />
        </section>
      )}

      {archivedProjects.length > 0 && (
        <section className="archived-section">
          <button
            type="button"
            className="archived-toggle"
            onClick={() => setShowArchived((value) => !value)}
            aria-expanded={showArchived}
          >
            <span>
              Archivierte Projekte <span className="archived-toggle__count">{archivedProjects.length}</span>
            </span>
            <span className="archived-toggle__hint">{showArchived ? 'Ausblenden' : 'Anzeigen'}</span>
          </button>
          {showArchived && (
            <div className="projects-grid projects-grid--archived">
              {archivedProjects.map((project) => renderCard(project, true))}
            </div>
          )}
        </section>
      )}

      <ProjectModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditProject(null);
        }}
        project={editProject}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Projekt löschen?"
        message={
          deleteTarget ? (
            <p>
              Das Projekt <strong>{deleteTarget.name}</strong> wird dauerhaft entfernt. Das geht nur, weil noch keine
              Zeiten darauf erfasst sind.
            </p>
          ) : null
        }
        confirmLabel="Projekt löschen"
        onConfirm={() => {
          if (!deleteTarget) return;
          const result = deleteProject(deleteTarget.id);
          if (!result.ok) toast(result.error, 'error');
          else toast('Projekt gelöscht.');
        }}
      />
    </div>
  );
}
