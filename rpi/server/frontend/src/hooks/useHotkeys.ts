import { useEffect, useRef } from 'preact/hooks';

export type Hotkeys = Record<string, () => void>;

/** Whether a key press belongs to what has the focus rather than to the page. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/**
 * Single keys for the page, by KeyboardEvent.key. Held back while typing,
 * with a modifier held (Shift aside, for ?), and while a dialog is open,
 * which has keys of its own.
 */
export function useHotkeys(keys: Hotkeys): void {
  const keysRef = useRef(keys);
  keysRef.current = keys;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target) || document.querySelector('dialog[open]')) return;
      const action = keysRef.current[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
