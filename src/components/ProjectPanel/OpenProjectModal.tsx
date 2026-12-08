import { Copy, FolderOpen, Info, Trash2, X } from 'lucide-react';
import type { SavedProjectSummary } from '../../types/project';

interface OpenProjectModalProps {
  open: boolean;
  currentProjectId: string;
  projects: SavedProjectSummary[];
  onClose: () => void;
  onSelectProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (project: SavedProjectSummary) => void;
}

function formatSavedDate(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export function OpenProjectModal({
  open,
  currentProjectId,
  projects,
  onClose,
  onSelectProject,
  onDuplicateProject,
  onDeleteProject,
}: OpenProjectModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-project-modal-title"
    >
      <div className="flex max-h-[82vh] w-full max-w-lg flex-col rounded-lg border border-[#324464] bg-[#111827] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#233048] px-5 py-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-[#8b5cf6]" aria-hidden="true" />
            <h2 id="open-project-modal-title" className="text-base font-semibold text-[#eef3fb]">
              Abrir proyecto guardado
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de proyectos"
            className="rounded p-1.5 text-[#9fb0cb] transition-colors hover:bg-[#1e293b] hover:text-white focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Notice about local MP3 re-selection */}
        <div className="border-b border-[#233048] bg-[#0d1321] px-5 py-3">
          <div className="flex items-start gap-2 text-xs leading-relaxed text-[#9fb0cb]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38bdf8]" aria-hidden="true" />
            <p>
              Los proyectos guardan pistas, clips, keyframes, transiciones, escenarios, personajes y
              subtítulos en tu navegador. Los archivos MP3 pesados no se almacenan en localStorage:
              vuelve a seleccionar el MP3 original al reabrir.
            </p>
          </div>
        </div>

        {/* Saved Projects List */}
        <div className="studio-scroll flex-1 overflow-y-auto p-5">
          {projects.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#eef3fb]">No hay proyectos guardados</p>
              <p className="mt-1 text-xs text-[#9fb0cb]">
                Usa el botón «Guardar» en la barra superior para conservar tu trabajo.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {projects.map((proj) => {
                const isCurrent = proj.id === currentProjectId;
                return (
                  <li
                    key={proj.id}
                    className={`flex items-center justify-between gap-3 rounded-md border p-3 ${
                      isCurrent
                        ? 'border-[#38bdf8]/60 bg-[#132138]'
                        : 'border-[#233048] bg-[#0d1321]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[#eef3fb]">{proj.name}</p>
                        {isCurrent && (
                          <span className="shrink-0 text-[11px] font-medium text-[#38bdf8]">
                            Abierto
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9fb0cb]">
                        <span>
                          {proj.subtitleCount}{' '}
                          {proj.subtitleCount === 1 ? 'subtítulo' : 'subtítulos'}
                        </span>
                        <span aria-hidden="true" className="text-[#324464]">
                          ·
                        </span>
                        <span className="truncate max-w-[160px]">
                          {proj.audioFileName ?? 'Sin MP3 asociado'}
                        </span>
                        <span aria-hidden="true" className="text-[#324464]">
                          ·
                        </span>
                        <span>{formatSavedDate(proj.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectProject(proj.id)}
                        className="rounded-md bg-[#22c55e] px-3 py-1.5 text-xs font-semibold text-[#06130b] transition-colors hover:bg-[#4ade80] whitespace-nowrap"
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(proj.id)}
                        aria-label={`Duplicar proyecto ${proj.name}`}
                        title={`Duplicar proyecto ${proj.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#233048] bg-[#111827] text-[#9fb0cb] transition-colors hover:border-[#38bdf8]/60 hover:text-[#7dd3fc]"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj)}
                        aria-label={`Eliminar proyecto ${proj.name}`}
                        title={`Eliminar proyecto ${proj.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#233048] bg-[#111827] text-[#9fb0cb] transition-colors hover:border-red-500/45 hover:bg-red-500/10 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
