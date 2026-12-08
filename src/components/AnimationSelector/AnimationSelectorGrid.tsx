import {
  ALL_ANIMATION_CATEGORIES,
  ANIMATION_LABELS_ES,
  type AnimationCategory,
} from '../../types/animation';
import type { CharacterLibraryItem } from '../../types/spritesheet';

interface AnimationSelectorGridProps {
  libraryItem: CharacterLibraryItem | undefined;
  activeAnimation: AnimationCategory;
  onSelectAnimation: (category: AnimationCategory) => void;
  /** Compact 6-action subset for quick manual triggers in Behavior tab */
  compact?: boolean;
}

const QUICK_MANUAL_CATEGORIES: AnimationCategory[] = [
  'IDLE',
  'SINGING',
  'DANCING',
  'JUMP',
  'CLAP',
  'CELEBRATION',
];

export function AnimationSelectorGrid({
  libraryItem,
  activeAnimation,
  onSelectAnimation,
  compact = false,
}: AnimationSelectorGridProps) {
  const categories = compact ? QUICK_MANUAL_CATEGORIES : ALL_ANIMATION_CATEGORIES;

  return (
    <div className="grid grid-cols-3 gap-1.5">
      {categories.map((cat) => {
        const isAvailable = Boolean(libraryItem?.animations[cat]);
        const isActive = activeAnimation === cat;

        return (
          <button
            key={cat}
            type="button"
            onClick={() => onSelectAnimation(cat)}
            aria-pressed={isActive}
            data-testid={`anim-btn-${cat}`}
            title={
              isAvailable
                ? `Reproducir animación ${ANIMATION_LABELS_ES[cat]}`
                : `${ANIMATION_LABELS_ES[cat]} no está configurada en este spritesheet (usará alternativa IDLE)`
            }
            className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'border-[#22c55e] bg-[#0f2419] text-[#4ade80]'
                : isAvailable
                  ? 'border-[#233048] bg-[#0d1321] text-[#cbd5e1] hover:border-[#324464] hover:text-[#eef3fb]'
                  : 'border-[#1d2638] bg-[#090d16] text-[#55647d] hover:border-[#233048]'
            }`}
          >
            {ANIMATION_LABELS_ES[cat]}
          </button>
        );
      })}
    </div>
  );
}
