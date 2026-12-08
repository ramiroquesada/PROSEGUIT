import { useEffect, useRef } from 'react';

/**
 * Cierra un modal con Escape mientras `active` sea true.
 * Si hay un diálogo de confirmación abierto encima (<dialog>), Escape lo cierra a él y no al modal.
 */
export function useEscapeKey(active: boolean, onEscape: () => void) {
  const handler = useRef(onEscape);
  handler.current = onEscape;

  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      handler.current();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}
