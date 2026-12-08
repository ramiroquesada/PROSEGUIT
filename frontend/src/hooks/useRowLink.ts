import { useNavigate } from 'react-router';

/**
 * Props para que una fila de tabla (o cualquier bloque) se comporte como un link:
 * clic abre, Ctrl/⌘+clic o botón del medio abre en otra pestaña, Enter abre con teclado.
 * Ignora clics en botones, links o campos de la fila y cuando se está seleccionando texto.
 *
 *   const rowLink = useRowLink();
 *   <tr {...rowLink(`/equipos/${eq.id}`)}>
 */
export function useRowLink() {
  const navigate = useNavigate();

  return (to: string | null | undefined) => {
    if (!to) return {};

    function interactivo(e: React.MouseEvent | React.KeyboardEvent) {
      const target = e.target as HTMLElement;
      const inner = target.closest('a, button, input, select, textarea, label');
      return Boolean(inner && inner !== e.currentTarget);
    }

    return {
      role: 'link' as const,
      tabIndex: 0,
      'data-link': 'true',
      onClick: (e: React.MouseEvent) => {
        if (interactivo(e)) return;
        if (window.getSelection()?.toString()) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) { window.open(to, '_blank'); return; }
        navigate(to);
      },
      onAuxClick: (e: React.MouseEvent) => {
        if (e.button === 1 && !interactivo(e)) { e.preventDefault(); window.open(to, '_blank'); }
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) navigate(to);
      },
    };
  };
}
