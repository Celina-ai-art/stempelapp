import { getProjectColor, projectInk, projectTint } from '../lib/palette';
import type { Project } from '../types';

interface ProjectChipProps {
  project?: Project | null;
  label?: string;
  small?: boolean;
}

export function ProjectChip({ project, label, small = false }: ProjectChipProps) {
  if (!project) {
    return (
      <span className={`project-chip project-chip--none ${small ? 'project-chip--sm' : ''}`}>
        <span className="project-chip__dot" aria-hidden="true" />
        {label ?? 'Ohne Projekt'}
      </span>
    );
  }
  const color = getProjectColor(project.color);
  return (
    <span
      className={`project-chip ${small ? 'project-chip--sm' : ''}`}
      style={{
        backgroundColor: projectTint(color.hex, 16),
        color: projectInk(color.hex),
      }}
    >
      <span className="project-chip__dot" style={{ backgroundColor: color.hex }} aria-hidden="true" />
      {label ?? project.name}
    </span>
  );
}
