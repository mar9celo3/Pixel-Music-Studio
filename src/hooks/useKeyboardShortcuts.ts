import { useEffect } from 'react';

interface KeyboardShortcutsConfig {
  onTogglePlayPause: () => void;
  onSkipBackward: () => void;
  onSkipForward: () => void;
  onEscape: () => void;
  enabled?: boolean;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName.toLowerCase();
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return false;
}

/**
 * Global studio keyboard shortcuts:
 * - Space: Play / Pause
 * - ArrowLeft: Rewind 5 seconds
 * - ArrowRight: Forward 5 seconds
 * - Escape: Close dialogs or clear secondary selection
 * Safely ignored when typing inside form fields or editable inputs.
 */
export function useKeyboardShortcuts({
  onTogglePlayPause,
  onSkipBackward,
  onSkipForward,
  onEscape,
  enabled = true,
}: KeyboardShortcutsConfig) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onEscape();
        return;
      }

      if (isEditableElement(event.target)) {
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        onTogglePlayPause();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onSkipBackward();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        onSkipForward();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onEscape, onSkipBackward, onSkipForward, onTogglePlayPause]);
}
