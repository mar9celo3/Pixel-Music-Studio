import { Film, FolderOpen, FilePlus2, Save, Sliders } from 'lucide-react';
import type { ProjectSaveStatus } from '../../types/project';

export type WorkspaceMode = 'studio' | 'timeline';

interface HeaderProps {
  projectName: string;
  saveStatus: ProjectSaveStatus;
  workspaceMode: WorkspaceMode;
  onChangeWorkspaceMode: (mode: WorkspaceMode) => void;
  onProjectNameChange: (name: string) => void;
  onNewProject: () => void;
  onOpenProject: () => void;
  onSaveProject: () => void;
}

const STATUS_META: Record<ProjectSaveStatus, { label: string; colorClass: string }> = {
  unsaved: { label: 'Sin guardar', colorClass: 'text-[#9fb0cb]' },
  modified: { label: 'Cambios sin guardar', colorClass: 'text-amber-400' },
  saving: { label: 'Guardando...', colorClass: 'text-[#38bdf8]' },
  saved: { label: 'Guardado', colorClass: 'text-emerald-400' },
};

export function Header({
  projectName,
  saveStatus,
  workspaceMode,
  onChangeWorkspaceMode,
  onProjectNameChange,
  onNewProject,
  onOpenProject,
  onSaveProject,
}: HeaderProps) {
  const statusInfo = STATUS_META[saveStatus];

  return (
    <header className="sticky top-0 z-30 border-b border-[#233048] bg-[#0d1321]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1720px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 lg:px-5">
        {/* Zone 1: Brand Logo + Main Navigation Mode Switcher */}
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          {/* 16-bit Pixel Art Equalizer & Note Emblem */}
          <div className="flex items-center gap-2">
            <svg
              width="26"
              height="26"
              viewBox="0 0 16 16"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0 sm:h-7 sm:w-7"
              shapeRendering="crispEdges"
            >
              <rect width="16" height="16" rx="2" fill="#172033" />
              <rect x="0.5" y="0.5" width="15" height="15" rx="1.5" stroke="#324464" />
              <rect x="3" y="9" width="2" height="4" fill="#22c55e" />
              <rect x="6" y="6" width="2" height="7" fill="#38bdf8" />
              <rect x="9" y="4" width="2" height="9" fill="#8b5cf6" />
              <rect x="12" y="7" width="1.5" height="6" fill="#4ade80" />
              <rect x="3" y="6" width="2" height="2" fill="#4ade80" />
              <rect x="6" y="3" width="2" height="2" fill="#7dd3fc" />
            </svg>
            <span className="font-pixel text-[11px] tracking-normal text-[#eef3fb] whitespace-nowrap sm:text-xs sm:tracking-wide lg:text-sm">
              PIXEL MUSIC STUDIO
            </span>
          </div>

          {/* Primary Workspace Navigation (Desktop) */}
          <nav
            aria-label="Navegación principal del estudio"
            className="hidden items-center gap-1 rounded-md border border-[#233048] bg-[#0a0f1c] p-0.5 md:flex"
          >
            <button
              type="button"
              onClick={() => onChangeWorkspaceMode('studio')}
              aria-pressed={workspaceMode === 'studio'}
              data-testid="nav-mode-studio"
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                workspaceMode === 'studio'
                  ? 'bg-[#1e2c45] text-[#eef3fb]'
                  : 'text-[#8ea1be] hover:text-[#eef3fb]'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
              <span>Estudio</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeWorkspaceMode('timeline')}
              aria-pressed={workspaceMode === 'timeline'}
              data-testid="nav-mode-timeline"
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                workspaceMode === 'timeline'
                  ? 'bg-[#2a1752] text-[#e9d5ff]'
                  : 'text-[#8ea1be] hover:text-[#eef3fb]'
              }`}
            >
              <Film className="h-3.5 w-3.5 text-[#a78bfa]" aria-hidden="true" />
              <span>STUDIO TIMELINE</span>
            </button>
          </nav>
        </div>

        {/* Zone 2: Editable Project Title + Unboxed Status */}
        <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 lg:flex">
          <div className="flex min-w-0 max-w-sm flex-1 items-center gap-2">
            <label htmlFor="project-name-input" className="sr-only">
              Nombre del proyecto actual
            </label>
            <input
              id="project-name-input"
              type="text"
              value={projectName}
              onChange={(e) => onProjectNameChange(e.target.value)}
              placeholder="Nombre del proyecto"
              maxLength={80}
              title="Editar el nombre del proyecto actual"
              className="w-full min-w-[120px] rounded border border-transparent bg-[#111827] px-2.5 py-1 text-sm font-medium text-[#eef3fb] transition-colors hover:border-[#233048] focus:border-[#38bdf8] focus:outline-none"
            />
            <span aria-hidden="true" className="text-[#324464]">
              ·
            </span>
            <span
              data-testid="project-save-status"
              className={`shrink-0 text-xs font-medium whitespace-nowrap ${statusInfo.colorClass}`}
            >
              {statusInfo.label}
            </span>
          </div>
        </div>

        {/* Zone 3: Project Actions */}
        <nav aria-label="Acciones del proyecto" className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onNewProject}
            title="Crear un nuevo proyecto vacío"
            aria-label="Nuevo proyecto"
            className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-md border border-[#233048] bg-[#111827] text-xs font-medium text-[#e6edf7] transition-colors hover:border-[#324464] hover:bg-[#172033] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap xl:w-auto xl:px-3"
          >
            <FilePlus2 className="h-4 w-4 text-[#38bdf8] xl:h-3.5 xl:w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Nuevo proyecto</span>
          </button>

          <button
            type="button"
            onClick={onOpenProject}
            title="Abrir un proyecto guardado localmente"
            aria-label="Abrir proyecto"
            className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-md border border-[#233048] bg-[#111827] text-xs font-medium text-[#e6edf7] transition-colors hover:border-[#324464] hover:bg-[#172033] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap xl:w-auto xl:px-3"
          >
            <FolderOpen className="h-4 w-4 text-[#8b5cf6] xl:h-3.5 xl:w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Abrir proyecto</span>
          </button>

          <button
            type="button"
            onClick={onSaveProject}
            title="Guardar proyecto en almacenamiento local"
            aria-label="Guardar proyecto"
            data-testid="header-save-project-btn"
            className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-md bg-[#22c55e] text-xs font-semibold text-[#06130b] transition-colors hover:bg-[#4ade80] focus-visible:outline-2 focus-visible:outline-[#38bdf8] whitespace-nowrap sm:w-auto sm:px-3"
          >
            <Save className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Guardar</span>
          </button>
        </nav>
      </div>

      {/* Compact mobile / tablet bar: mode switcher + project title */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1b263b] px-3 py-1.5 lg:hidden">
        <div className="flex items-center gap-1 rounded border border-[#233048] bg-[#0a0f1c] p-0.5 md:hidden">
          <button
            type="button"
            onClick={() => onChangeWorkspaceMode('studio')}
            data-testid="nav-mode-studio-mobile"
            className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
              workspaceMode === 'studio' ? 'bg-[#1e2c45] text-[#eef3fb]' : 'text-[#8ea1be]'
            }`}
          >
            Estudio
          </button>
          <button
            type="button"
            onClick={() => onChangeWorkspaceMode('timeline')}
            data-testid="nav-mode-timeline-mobile"
            className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
              workspaceMode === 'timeline' ? 'bg-[#2a1752] text-[#e9d5ff]' : 'text-[#8ea1be]'
            }`}
          >
            Studio Timeline
          </button>
        </div>

        <label htmlFor="project-name-input-mobile" className="sr-only">
          Nombre del proyecto actual
        </label>
        <input
          id="project-name-input-mobile"
          type="text"
          value={projectName}
          onChange={(e) => onProjectNameChange(e.target.value)}
          placeholder="Nombre del proyecto"
          maxLength={80}
          className="min-w-0 flex-1 rounded border border-[#233048] bg-[#111827] px-2 py-1 text-xs font-medium text-[#eef3fb] focus:border-[#38bdf8] focus:outline-none"
        />
        <span className={`shrink-0 text-[11px] font-medium whitespace-nowrap ${statusInfo.colorClass}`}>
          {statusInfo.label}
        </span>
      </div>
    </header>
  );
}
