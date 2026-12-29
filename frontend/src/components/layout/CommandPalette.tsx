/**
 * Búsqueda global (Ctrl+K o "/"): equipos por serie, modelo, matrícula, IP…;
 * oficinas, insumos y páginas. Enter abre el resultado marcado.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Cable, CornerDownLeft, FileText, MapPin, Monitor, Search } from 'lucide-react';
import { api } from '../../lib/api-client';
import { useLocationTree } from '../../hooks/useLocations';
import { useSupplies } from '../../hooks/useSupplies';
import { useIsAdmin } from '../../lib/auth-context';
import { resolveEstado, STATUS_LABEL } from '../../lib/equipment-status';
import type { OfficeType } from '../../hooks/useLocations';
import styles from './CommandPalette.module.css';

interface EquipoResultado {
  id: number;
  serie: number;
  modelo: string | null;
  estado: string;
  matricula: string | null;
  tipoEquipo: { nombre: string };
  oficina: { nombre: string; tipo: OfficeType };
}

interface Resultado {
  key: string;
  grupo: 'Equipos' | 'Oficinas' | 'Insumos' | 'Páginas';
  titulo: string;
  detalle?: string;
  to: string;
}

const PAGINAS: { to: string; titulo: string; claves: string; adminOnly?: boolean }[] = [
  { to: '/', titulo: 'Dashboard', claves: 'inicio resumen' },
  { to: '/equipos', titulo: 'Equipos', claves: 'listado inventario' },
  { to: '/equipos/nuevo', titulo: 'Nuevo equipo', claves: 'alta crear agregar' },
  { to: '/equipos/lote', titulo: 'Carga masiva de equipos', claves: 'lote varios alta' },
  { to: '/stock', titulo: 'Stock', claves: 'disponibles' },
  { to: '/deposito', titulo: 'Depósito', claves: 'marcados llevar descarte desuso' },
  { to: '/insumos', titulo: 'Insumos', claves: 'cables pilas perifericos' },
  { to: '/ubicaciones', titulo: 'Ubicaciones', claves: 'oficinas ciudades edificios secciones' },
  { to: '/prestamos', titulo: 'Préstamos', claves: 'prestar devolucion' },
  { to: '/licencias', titulo: 'Licencias', claves: 'software' },
  { to: '/historial', titulo: 'Historial', claves: 'movimientos acciones' },
  { to: '/etiquetas', titulo: 'Etiquetas', claves: 'imprimir numeros' },
  { to: '/plantillas', titulo: 'Plantillas', claves: 'modelos', adminOnly: true },
  { to: '/tipos-equipo', titulo: 'Tipos de equipo', claves: 'categorias', adminOnly: true },
  { to: '/usuarios', titulo: 'Usuarios · mi contraseña', claves: 'tecnicos contraseña cambiar clave mi usuario' },
  { to: '/accesos', titulo: 'Accesos', claves: 'seguridad login', adminOnly: true },
];

const ICONO = { Equipos: Monitor, Oficinas: MapPin, Insumos: Cable, Páginas: FileText } as const;

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const enCampo = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"]');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === '/' && !enCampo && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        setOpen(true);
      }
    }
    function onOpen() { setOpen(true); }
    window.addEventListener('keydown', onKey);
    window.addEventListener('proseguit:buscar', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('proseguit:buscar', onOpen);
    };
  }, []);

  if (!open) return null;
  return <Palette onClose={() => setOpen(false)} />;
}

/** Abre la búsqueda global desde cualquier botón. */
export function abrirBusqueda() {
  window.dispatchEvent(new Event('proseguit:buscar'));
}

function Palette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const isAdmin = useIsAdmin();
  const ref = useRef<HTMLDialogElement>(null);
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  const [activo, setActivo] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQ(texto.trim()), 200);
    return () => clearTimeout(t);
  }, [texto]);

  const { data: equipos, isFetching } = useQuery({
    queryKey: ['equipment', 'busqueda-global', q],
    queryFn: () => api.get<{ data: EquipoResultado[] }>(`/equipment?page=1&limit=8&search=${encodeURIComponent(q)}`),
    enabled: q.length > 0,
    staleTime: 30_000,
  });
  const { data: tree } = useLocationTree();
  const { data: insumos } = useSupplies();

  const resultados = useMemo<Resultado[]>(() => {
    const n = normalizar(q);
    if (!n) {
      return PAGINAS.filter((p) => !p.adminOnly || isAdmin).slice(0, 8)
        .map((p) => ({ key: `p${p.to}`, grupo: 'Páginas', titulo: p.titulo, to: p.to }));
    }
    const out: Resultado[] = [];

    // Si es un número de serie exacto, primero.
    const lista = [...(equipos?.data ?? [])].sort((a, b) =>
      Number(String(b.serie) === q) - Number(String(a.serie) === q));
    for (const eq of lista) {
      const estado = STATUS_LABEL[resolveEstado(eq.estado, eq.oficina.tipo)] ?? '';
      out.push({
        key: `e${eq.id}`,
        grupo: 'Equipos',
        titulo: `Serie ${eq.serie} · ${eq.tipoEquipo.nombre}${eq.modelo ? ` · ${eq.modelo}` : ''}`,
        detalle: [eq.oficina.nombre, estado, eq.matricula ? `Mat. ${eq.matricula}` : ''].filter(Boolean).join(' · '),
        to: `/equipos/${eq.id}`,
      });
    }

    const oficinas = (tree ?? []).flatMap((c) => c.edificios.flatMap((e) =>
      e.secciones.flatMap((s) => s.oficinas.map((o) => ({ o, s, e, c })))))
      .filter(({ o }) => normalizar(o.nombre).includes(n)).slice(0, 5);
    for (const { o, s, e, c } of oficinas) {
      out.push({
        key: `o${o.id}`,
        grupo: 'Oficinas',
        titulo: o.nombre,
        detalle: `${c.nombre} › ${e.nombre} › ${s.nombre} · ver sus equipos`,
        to: `/equipos?ciudad=${c.id}&edificio=${e.id}&seccion=${s.id}&oficina=${o.id}`,
      });
    }

    for (const i of (insumos ?? []).filter((x) => normalizar(x.nombre).includes(n)).slice(0, 5)) {
      out.push({ key: `i${i.id}`, grupo: 'Insumos', titulo: i.nombre, detalle: `${i.categoria.nombre} · stock ${i.stock}`, to: `/insumos/${i.id}` });
    }

    for (const p of PAGINAS.filter((p) => (!p.adminOnly || isAdmin) && normalizar(`${p.titulo} ${p.claves}`).includes(n)).slice(0, 4)) {
      out.push({ key: `p${p.to}`, grupo: 'Páginas', titulo: p.titulo, to: p.to });
    }
    return out;
  }, [q, equipos, tree, insumos, isAdmin]);

  useEffect(() => { setActivo(0); }, [resultados]);

  function ir(r: Resultado | undefined) {
    if (!r) return;
    onClose();
    navigate(r.to);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivo((i) => Math.min(i + 1, resultados.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); ir(resultados[activo]); }
  }

  useEffect(() => {
    ref.current?.querySelector(`[data-index="${activo}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activo]);

  const pendiente = texto.trim() !== q || isFetching;

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-label="Búsqueda global"
    >
      <div className={styles.searchRow}>
        <Search size={18} className={styles.searchIcon} />
        <input
          autoFocus
          className={styles.input}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Buscar serie, modelo, matrícula, IP, oficina, insumo…"
          aria-label="Buscar"
        />
        <kbd className={styles.kbd}>Esc</kbd>
      </div>

      <ul className={styles.results} role="listbox">
        {resultados.map((r, i) => {
          const Icon = ICONO[r.grupo];
          const nuevoGrupo = i === 0 || resultados[i - 1].grupo !== r.grupo;
          return (
            <li key={r.key}>
              {nuevoGrupo && <div className={styles.group}>{r.grupo}</div>}
              <button
                type="button"
                data-index={i}
                className={styles.result}
                data-active={i === activo || undefined}
                onMouseMove={() => setActivo(i)}
                onClick={() => ir(r)}
                role="option"
                aria-selected={i === activo}
              >
                <Icon size={16} className={styles.resultIcon} />
                <span className={styles.resultText}>
                  <span className={styles.resultTitle}>{r.titulo}</span>
                  {r.detalle && <span className={styles.resultDetail}>{r.detalle}</span>}
                </span>
                {i === activo && <CornerDownLeft size={14} className={styles.enter} />}
              </button>
            </li>
          );
        })}
        {q && !pendiente && resultados.length === 0 && (
          <li className={styles.empty}>Sin resultados para “{q}”</li>
        )}
        {q && pendiente && resultados.length === 0 && <li className={styles.empty}>Buscando…</li>}
      </ul>

      <div className={styles.footer}>
        <span><kbd className={styles.kbd}>↑</kbd><kbd className={styles.kbd}>↓</kbd> moverse</span>
        <span><kbd className={styles.kbd}>Enter</kbd> abrir</span>
        <span><kbd className={styles.kbd}>Ctrl</kbd><kbd className={styles.kbd}>K</kbd> abrir/cerrar</span>
      </div>
    </dialog>
  );
}
