import { useEffect, useState } from 'react';
import { useRowLink } from '../hooks/useRowLink';
import { useIsAdmin } from '../lib/auth-context';
import { useNavigate } from 'react-router';
import {
  useLocationTree, useEquipmentByOficina, useOfficeMovePreview,
  useCreateCity, useCreateBuilding, useCreateSection, useCreateOffice,
  useRenameCity, useRenameBuilding, useRenameSection, useRenameOffice,
  useDeleteCity, useDeleteBuilding, useDeleteSection, useDeleteOffice,
  useMoveOffice, useMoveSection,
} from '../hooks/useLocations';
import type { LocationTree, TreeBuilding, TreeSection, TreeOffice } from '../hooks/useLocations';
import { resolveEstado, STATUS_LABEL, STATUS_COLOR } from '../lib/equipment-status';
import { Pencil, Trash2, GripVertical, Plus, X, Check, ArrowRightLeft, Merge } from 'lucide-react';
import MergeOfficeDialog from '../components/locations/MergeOfficeDialog';
import type { MergeResultPath } from '../components/locations/MergeOfficeDialog';
import { useToast } from '../lib/feedback';
import TypeBadge from '../components/ui/TypeBadge';
import styles from './LocationsPage.module.css';
import { usePageTitle } from '../hooks/usePageTitle';

type Nivel = 'ciudad' | 'edificio' | 'seccion' | 'oficina';
type EditTarget = { type: Nivel; id: number; value: string };
type ConfirmTarget = { type: Nivel; id: number };
type DragItem = { type: 'office' | 'section'; id: number };
type MoveTarget = { id: number; nombre: string };

// ── Orden por cantidad ───────────────────────────────────────────────────────
// Cada columna va de mayor a menor según el número que muestra (edificios, secciones,
// oficinas o equipos); si empatan, la que tiene más equipos, y después por nombre.

/** Equipos de una oficina: los que están en Mantenimiento por ubicación, el resto por asignación. */
function equiposDeOficina(o: TreeOffice) {
  return o.tipo === 'MANTENIMIENTO' ? o._count.equipos : o._count.equiposAsignados;
}
const equiposDeSeccion = (s: TreeSection) => s.oficinas.reduce((t, o) => t + equiposDeOficina(o), 0);
const equiposDeEdificio = (e: TreeBuilding) => e.secciones.reduce((t, s) => t + equiposDeSeccion(s), 0);
const equiposDeCiudad = (c: LocationTree) => c.edificios.reduce((t, e) => t + equiposDeEdificio(e), 0);

function porCantidad<T extends { nombre: string }>(items: T[] | undefined, cantidad: (x: T) => number, equipos: (x: T) => number): T[] {
  return [...(items ?? [])].sort((a, b) =>
    cantidad(b) - cantidad(a) || equipos(b) - equipos(a) || a.nombre.localeCompare(b.nombre, 'es'));
}

export default function LocationsPage() {
  const isAdmin = useIsAdmin();
  usePageTitle('Ubicaciones');
  const navigate = useNavigate();
  const rowLink = useRowLink();
  const { data: tree, isLoading } = useLocationTree();

  // Selection (drives column filter cascade)
  const [selCiudadId, setSelCiudadId] = useState<number | null>(null);
  const [selEdificioId, setSelEdificioId] = useState<number | null>(null);
  const [selSeccionId, setSelSeccionId] = useState<number | null>(null);
  const [selOficinaId, setSelOficinaId] = useState<number | null>(null);

  // Inline editing (one at a time across all columns)
  const [editing, setEditing] = useState<EditTarget | null>(null);

  // Delete confirm + error
  const [confirming, setConfirming] = useState<ConfirmTarget | null>(null);
  const [deleteError, setDeleteError] = useState('');

  // Add row state
  const [adding, setAdding] = useState<Nivel | null>(null);
  const [addName, setAddName] = useState('');
  const [addError, setAddError] = useState('');

  // Drag and drop
  const [dragItem, setDragItem] = useState<DragItem | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  // Explicit office movement (works across cities and on keyboard/mobile)
  const [moveTarget, setMoveTarget] = useState<MoveTarget | null>(null);
  const [moveCityId, setMoveCityId] = useState<number | null>(null);
  const [moveBuildingId, setMoveBuildingId] = useState<number | null>(null);
  const [moveSectionId, setMoveSectionId] = useState<number | null>(null);
  const [moveReason, setMoveReason] = useState('');
  const [moveError, setMoveError] = useState('');
  const [creatingMoveSection, setCreatingMoveSection] = useState(false);
  const [moveSectionName, setMoveSectionName] = useState('');

  // Unificar una oficina con otra
  const [mergeTarget, setMergeTarget] = useState<MoveTarget | null>(null);
  const toast = useToast();

  // Equipment panel
  const { data: equiposData, isLoading: loadingEquipos } = useEquipmentByOficina(selOficinaId);
  const { data: movePreview, isLoading: loadingMovePreview } = useOfficeMovePreview(moveTarget?.id ?? null);

  // Derived data
  const selectedCiudad = tree?.find((c) => c.id === selCiudadId) ?? null;
  const selectedEdificio = selectedCiudad?.edificios.find((e) => e.id === selEdificioId) ?? null;
  const selectedSeccion = selectedEdificio?.secciones.find((s) => s.id === selSeccionId) ?? null;
  const selectedOficina = selectedSeccion?.oficinas.find((o) => o.id === selOficinaId) ?? null;
  const moveDestinationCity = tree?.find((city) => city.id === moveCityId) ?? null;
  const moveDestinationBuilding = moveDestinationCity?.edificios.find((building) => building.id === moveBuildingId) ?? null;
  const moveDestinationSection = moveDestinationBuilding?.secciones.find((section) => section.id === moveSectionId) ?? null;

  // Mutations
  const createCity = useCreateCity();
  const createBuilding = useCreateBuilding();
  const createSection = useCreateSection();
  const createOffice = useCreateOffice();
  const renameCity = useRenameCity();
  const renameBuilding = useRenameBuilding();
  const renameSection = useRenameSection();
  const renameOffice = useRenameOffice();
  const deleteCity = useDeleteCity();
  const deleteBuilding = useDeleteBuilding();
  const deleteSection = useDeleteSection();
  const deleteOffice = useDeleteOffice();
  const moveOffice = useMoveOffice();
  const moveSection = useMoveSection();

  useEffect(() => {
    if (!moveTarget) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || moveOffice.isPending || createSection.isPending) return;
      setMoveTarget(null);
      setMoveError('');
      setCreatingMoveSection(false);
    }

    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [moveTarget, moveOffice.isPending, createSection.isPending]);

  const ciudadesOrdenadas = porCantidad(tree, (c) => c.edificios.length, equiposDeCiudad);
  const edificiosOrdenados = porCantidad(selectedCiudad?.edificios, (e) => e.secciones.length, equiposDeEdificio);
  const seccionesOrdenadas = porCantidad(selectedEdificio?.secciones, (s) => s.oficinas.length, equiposDeSeccion);
  const oficinasOrdenadas = porCantidad(selectedSeccion?.oficinas, equiposDeOficina, equiposDeOficina);

  const edificios = tree?.flatMap((c) => c.edificios) ?? [];
  const totalEdificios = edificios.length;
  const totalSecciones = edificios.reduce((a, e) => a + e.secciones.length, 0);
  const totalOficinas = edificios.reduce((a, e) => a + e.secciones.reduce((b, s) => b + s.oficinas.length, 0), 0);

  // ── Helpers ────────────────────────────────────────────────────────────────

  function startAdding(type: Nivel) {
    setAdding(type);
    setAddName('');
    setAddError('');
    setEditing(null);
    setConfirming(null);
    setDeleteError('');
  }

  function startEditing(type: Nivel, id: number, value: string) {
    setEditing({ type, id, value });
    setConfirming(null);
    setDeleteError('');
  }

  function startConfirm(type: Nivel, id: number) {
    setConfirming({ type, id });
    setDeleteError('');
    setEditing(null);
  }

  function startMoveOffice(id: number, nombre: string) {
    setMoveTarget({ id, nombre });
    setMoveCityId(null);
    setMoveBuildingId(null);
    setMoveSectionId(null);
    setMoveReason('');
    setMoveError('');
    setCreatingMoveSection(false);
    setMoveSectionName('');
    setEditing(null);
    setConfirming(null);
  }

  function startMergeOffice(id: number, nombre: string) {
    setMergeTarget({ id, nombre });
    setEditing(null);
    setConfirming(null);
  }

  function handleMerged(destino: MergeResultPath) {
    const origen = mergeTarget?.nombre;
    setMergeTarget(null);
    setSelCiudadId(destino.ciudadId);
    setSelEdificioId(destino.edificioId);
    setSelSeccionId(destino.seccionId);
    setSelOficinaId(destino.oficinaId);
    toast.success(`«${origen}» quedó unificada en «${destino.nombre}»`);
  }

  function closeMoveOffice() {
    if (moveOffice.isPending || createSection.isPending) return;
    setMoveTarget(null);
    setMoveError('');
    setCreatingMoveSection(false);
  }

  // ── Handlers ───────────────────────────────────────────────────────────────

  async function handleAdd() {
    const nombre = addName.trim();
    if (!nombre) { setAddError('Ingresá un nombre'); return; }
    try {
      if (adding === 'ciudad') {
        const city = await createCity.mutateAsync(nombre);
        setSelCiudadId(city.id); setSelEdificioId(null); setSelSeccionId(null); setSelOficinaId(null);
      } else if (adding === 'edificio' && selCiudadId) {
        const ed = await createBuilding.mutateAsync({ nombre, ciudadId: selCiudadId });
        setSelEdificioId(ed.id); setSelSeccionId(null); setSelOficinaId(null);
      } else if (adding === 'seccion' && selEdificioId) {
        const sec = await createSection.mutateAsync({ nombre, edificioId: selEdificioId });
        setSelSeccionId(sec.id); setSelOficinaId(null);
      } else if (adding === 'oficina' && selSeccionId) {
        const off = await createOffice.mutateAsync({ nombre, seccionId: selSeccionId });
        setSelOficinaId(off.id);
      }
      setAdding(null);
    } catch (err: any) {
      setAddError(err?.message || 'Error al crear');
    }
  }

  async function handleRename() {
    if (!editing) return;
    const nombre = editing.value.trim();
    if (!nombre) { setEditing(null); return; }
    try {
      if (editing.type === 'ciudad') await renameCity.mutateAsync({ id: editing.id, nombre });
      else if (editing.type === 'edificio') await renameBuilding.mutateAsync({ id: editing.id, nombre });
      else if (editing.type === 'seccion') await renameSection.mutateAsync({ id: editing.id, nombre });
      else await renameOffice.mutateAsync({ id: editing.id, nombre });
    } catch { /* silent — tree refetches to original */ }
    setEditing(null);
  }

  async function handleDelete() {
    if (!confirming) return;
    setDeleteError('');
    try {
      if (confirming.type === 'ciudad') {
        await deleteCity.mutateAsync(confirming.id);
        if (selCiudadId === confirming.id) { setSelCiudadId(null); setSelEdificioId(null); setSelSeccionId(null); setSelOficinaId(null); }
      } else if (confirming.type === 'edificio') {
        await deleteBuilding.mutateAsync(confirming.id);
        if (selEdificioId === confirming.id) { setSelEdificioId(null); setSelSeccionId(null); setSelOficinaId(null); }
      } else if (confirming.type === 'seccion') {
        await deleteSection.mutateAsync(confirming.id);
        if (selSeccionId === confirming.id) { setSelSeccionId(null); setSelOficinaId(null); }
      } else {
        await deleteOffice.mutateAsync(confirming.id);
        if (selOficinaId === confirming.id) setSelOficinaId(null);
      }
      setConfirming(null);
    } catch (err: any) {
      setDeleteError(err?.message || 'No se pudo eliminar');
    }
  }

  async function handleDrop(targetType: 'section' | 'building', targetId: number) {
    if (!dragItem) return;
    try {
      if (dragItem.type === 'office' && targetType === 'section' && targetId !== selSeccionId) {
        await moveOffice.mutateAsync({ id: dragItem.id, seccionId: targetId });
        if (selOficinaId === dragItem.id) setSelOficinaId(null);
      } else if (dragItem.type === 'section' && targetType === 'building' && targetId !== selEdificioId) {
        await moveSection.mutateAsync({ id: dragItem.id, edificioId: targetId });
        if (selSeccionId === dragItem.id) { setSelSeccionId(null); setSelOficinaId(null); }
      }
    } catch { /* tree refetches to original */ }
  }

  async function handleCreateMoveSection() {
    const nombre = moveSectionName.trim();
    if (!moveBuildingId) { setMoveError('Seleccioná primero el edificio destino'); return; }
    if (!nombre) { setMoveError('Ingresá el nombre de la nueva sección'); return; }

    try {
      const section = await createSection.mutateAsync({ nombre, edificioId: moveBuildingId });
      setMoveSectionId(section.id);
      setMoveSectionName('');
      setCreatingMoveSection(false);
      setMoveError('');
    } catch (error: any) {
      setMoveError(error?.message || 'No se pudo crear la sección');
    }
  }

  async function handleMoveOffice() {
    if (!moveTarget || !moveSectionId) {
      setMoveError('Seleccioná la ciudad, el edificio y la sección destino');
      return;
    }
    if (movePreview?.ubicacionActual.seccionId === moveSectionId) {
      setMoveError('Elegí una sección diferente de la actual');
      return;
    }

    try {
      await moveOffice.mutateAsync({
        id: moveTarget.id,
        seccionId: moveSectionId,
        motivo: moveReason.trim() || undefined,
      });
      setSelCiudadId(moveCityId);
      setSelEdificioId(moveBuildingId);
      setSelSeccionId(moveSectionId);
      setSelOficinaId(moveTarget.id);
      setMoveTarget(null);
      setMoveError('');
    } catch (error: any) {
      setMoveError(error?.message || 'No se pudo mover la oficina');
    }
  }

  function handleDragEnd() {
    setDragItem(null);
    setDragOverId(null);
  }

  // ── Render helpers ─────────────────────────────────────────────────────────

  function renderEditInput(target: EditTarget) {
    return (
      <input
        autoFocus
        className={styles.inlineInput}
        value={target.value}
        onChange={(e) => setEditing({ ...target, value: e.target.value })}
        onBlur={handleRename}
        onKeyDown={(e) => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setEditing(null); }}
        onClick={(e) => e.stopPropagation()}
      />
    );
  }

  function renderActions(type: Nivel, id: number, nombre: string) {
    if (!isAdmin) return null;
    return (
      <div className={styles.itemActions}>
        {type === 'oficina' && (
          <button
            className={styles.iconBtn}
            title="Mover oficina"
            aria-label={`Mover oficina ${nombre}`}
            onClick={(e) => { e.stopPropagation(); startMoveOffice(id, nombre); }}
          >
            <ArrowRightLeft size={13} />
          </button>
        )}
        {type === 'oficina' && (
          <button
            className={styles.iconBtn}
            title="Unificar con otra oficina"
            aria-label={`Unificar oficina ${nombre}`}
            onClick={(e) => { e.stopPropagation(); startMergeOffice(id, nombre); }}
          >
            <Merge size={13} />
          </button>
        )}
        <button
          className={styles.iconBtn}
          title="Renombrar"
          onClick={(e) => { e.stopPropagation(); startEditing(type, id, nombre); }}
        >
          <Pencil size={13} />
        </button>
        <button
          className={`${styles.iconBtn} ${styles.danger}`}
          title="Eliminar"
          onClick={(e) => { e.stopPropagation(); startConfirm(type, id); }}
        >
          <Trash2 size={13} />
        </button>
      </div>
    );
  }

  function renderConfirm() {
    return (
      <div className={styles.confirmRow} onClick={(e) => e.stopPropagation()}>
        <span className={styles.confirmText}>¿Eliminar?</span>
        <button className={styles.confirmYes} onClick={handleDelete}>Sí</button>
        <button className={styles.confirmNo} onClick={() => { setConfirming(null); setDeleteError(''); }}>No</button>
      </div>
    );
  }

  function renderAddRow(type: Nivel) {
    const placeholder = {
      ciudad: 'Nombre de la ciudad',
      edificio: 'Edificio o local (ej: Intendencia)',
      seccion: 'Nombre de la sección',
      oficina: 'Nombre de la oficina',
    }[type];
    const isPending = {
      ciudad: createCity.isPending,
      edificio: createBuilding.isPending,
      seccion: createSection.isPending,
      oficina: createOffice.isPending,
    }[type];
    return (
      <div className={styles.addRow}>
        <input
          autoFocus
          className={styles.addInput}
          value={addName}
          placeholder={placeholder}
          onChange={(e) => { setAddName(e.target.value); setAddError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); if (e.key === 'Escape') setAdding(null); }}
        />
        <button className={styles.iconBtn} onClick={handleAdd} disabled={isPending}><Check size={14} /></button>
        <button className={styles.iconBtn} onClick={() => setAdding(null)}><X size={14} /></button>
        {addError && <span className={styles.addError}>{addError}</span>}
      </div>
    );
  }

  if (isLoading) return <div className={styles.loading}>Cargando ubicaciones...</div>;

  return (
    <div className={styles.page}>
      {/* ── Toolbar ───────────────────────────────────────────────────────── */}
      <div className={styles.toolbar}>
        <div>
          <h2 className={styles.pageTitle}>Ubicaciones</h2>
          <p className={styles.subtitle}>
            {tree?.length ?? 0} ciudades · {totalEdificios} edificios · {totalSecciones} secciones · {totalOficinas} oficinas
          </p>
        </div>
      </div>

      {/* ── Columns ───────────────────────────────────────────────────────── */}
      <div className={styles.columns} data-panel-open={selOficinaId !== null}>

        {/* ── Col 1: Ciudades ─────────────────────────────────────────────── */}
        <div className={styles.column}>
          <div className={styles.colHeader}>
            <span className={styles.colTitle}>Ciudad</span>
            <span className={styles.colCount}>{tree?.length ?? 0}</span>
            {isAdmin && (
              <button className={styles.addColBtn} title="Nueva ciudad" onClick={() => startAdding('ciudad')}>
                <Plus size={14} />
              </button>
            )}
          </div>
          <div className={styles.colBody}>
            {!tree?.length && <p className={styles.emptyState}>Sin ciudades</p>}

            {ciudadesOrdenadas.map((ciudad) => {
              const isSel = selCiudadId === ciudad.id;
              const isEdit = editing?.type === 'ciudad' && editing.id === ciudad.id;
              const isConf = confirming?.type === 'ciudad' && confirming.id === ciudad.id;

              return (
                <div key={ciudad.id}>
                  <div
                    className={styles.itemRow}
                    data-selected={isSel}
                    onClick={isEdit || isConf ? undefined : () => {
                      setSelCiudadId(ciudad.id); setSelEdificioId(null); setSelSeccionId(null); setSelOficinaId(null);
                      setEditing(null); setConfirming(null); setDeleteError('');
                    }}
                  >
                    {/* Cities are not draggable — hidden handle for alignment */}
                    <span className={styles.dragHandle} style={{ visibility: 'hidden' }}><GripVertical size={14} /></span>

                    {isEdit ? renderEditInput(editing!) : (
                      <span className={styles.itemName}>{ciudad.nombre}</span>
                    )}

                    <span className={styles.itemCount}>{ciudad.edificios.length}</span>

                    {!isEdit && !isConf && renderActions('ciudad', ciudad.id, ciudad.nombre)}
                    {isConf && renderConfirm()}
                  </div>
                  {isConf && deleteError && <div className={styles.deleteError}>{deleteError}</div>}
                </div>
              );
            })}

            {adding === 'ciudad' && renderAddRow('ciudad')}
          </div>
        </div>

        {/* ── Col 2: Edificios (lugar físico) ─────────────────────────────── */}
        <div className={styles.column}>
          <div className={styles.colHeader}>
            <span className={styles.colTitle}>Edificio</span>
            <span className={styles.colCount}>{selectedCiudad?.edificios.length ?? 0}</span>
            {selCiudadId && isAdmin && (
              <button className={styles.addColBtn} title="Nuevo edificio" onClick={() => startAdding('edificio')}>
                <Plus size={14} />
              </button>
            )}
          </div>
          <div
            className={styles.colBody}
            data-drag-accept={dragItem?.type === 'section' ? 'true' : undefined}
          >
            {!selCiudadId ? (
              <p className={styles.emptyState}>Seleccioná una ciudad</p>
            ) : selectedCiudad?.edificios.length === 0 ? (
              <p className={styles.emptyState}>Sin edificios</p>
            ) : edificiosOrdenados.map((edificio) => {
              const isSel = selEdificioId === edificio.id;
              const isEdit = editing?.type === 'edificio' && editing.id === edificio.id;
              const isConf = confirming?.type === 'edificio' && confirming.id === edificio.id;
              const isDropOver = dragItem?.type === 'section' && dragOverId === edificio.id;

              return (
                <div key={edificio.id}>
                  <div
                    className={styles.itemRow}
                    data-selected={isSel}
                    data-drop-over={isDropOver}
                    onClick={isEdit || isConf ? undefined : () => {
                      setSelEdificioId(edificio.id); setSelSeccionId(null); setSelOficinaId(null);
                      setEditing(null); setConfirming(null); setDeleteError('');
                    }}
                    onDragOver={dragItem?.type === 'section' ? (e) => { e.preventDefault(); setDragOverId(edificio.id); } : undefined}
                    onDragLeave={dragItem?.type === 'section' ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverId(null); } : undefined}
                    onDrop={dragItem?.type === 'section' ? (e) => { e.preventDefault(); handleDrop('building', edificio.id); } : undefined}
                  >
                    {/* Los edificios no se arrastran — handle oculto para alinear */}
                    <span className={styles.dragHandle} style={{ visibility: 'hidden' }}><GripVertical size={14} /></span>

                    {isEdit ? renderEditInput(editing!) : (
                      <span className={styles.itemName}>{edificio.nombre}</span>
                    )}

                    <span className={styles.itemCount}>{edificio.secciones.length}</span>

                    {!isEdit && !isConf && renderActions('edificio', edificio.id, edificio.nombre)}
                    {isConf && renderConfirm()}
                  </div>
                  {isConf && deleteError && <div className={styles.deleteError}>{deleteError}</div>}
                </div>
              );
            })}

            {adding === 'edificio' && selCiudadId && renderAddRow('edificio')}
          </div>
        </div>

        {/* ── Col 3: Secciones ────────────────────────────────────────────── */}
        <div className={styles.column}>
          <div className={styles.colHeader}>
            <span className={styles.colTitle}>Sección</span>
            <span className={styles.colCount}>{selectedEdificio?.secciones.length ?? 0}</span>
            {selEdificioId && isAdmin && (
              <button className={styles.addColBtn} title="Nueva sección" onClick={() => startAdding('seccion')}>
                <Plus size={14} />
              </button>
            )}
          </div>
          <div
            className={styles.colBody}
            data-drag-accept={dragItem?.type === 'office' ? 'true' : undefined}
          >
            {!selEdificioId ? (
              <p className={styles.emptyState}>Seleccioná un edificio</p>
            ) : selectedEdificio?.secciones.length === 0 ? (
              <p className={styles.emptyState}>Sin secciones</p>
            ) : seccionesOrdenadas.map((seccion) => {
              const isSel = selSeccionId === seccion.id;
              const isEdit = editing?.type === 'seccion' && editing.id === seccion.id;
              const isConf = confirming?.type === 'seccion' && confirming.id === seccion.id;
              const isDragging = dragItem?.type === 'section' && dragItem.id === seccion.id;
              const isDropOver = dragItem?.type === 'office' && dragOverId === seccion.id;

              return (
                <div key={seccion.id}>
                  <div
                    className={styles.itemRow}
                    data-selected={isSel}
                    data-dragging={isDragging}
                    data-drop-over={isDropOver}
                    draggable={!isEdit && !isConf}
                    onDragStart={() => setDragItem({ type: 'section', id: seccion.id })}
                    onDragEnd={handleDragEnd}
                    onDragOver={dragItem?.type === 'office' ? (e) => { e.preventDefault(); setDragOverId(seccion.id); } : undefined}
                    onDragLeave={dragItem?.type === 'office' ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverId(null); } : undefined}
                    onDrop={dragItem?.type === 'office' ? (e) => { e.preventDefault(); handleDrop('section', seccion.id); } : undefined}
                    onClick={isEdit || isConf ? undefined : () => {
                      setSelSeccionId(seccion.id); setSelOficinaId(null);
                      setEditing(null); setConfirming(null); setDeleteError('');
                    }}
                  >
                    <span className={styles.dragHandle}><GripVertical size={14} /></span>

                    {isEdit ? renderEditInput(editing!) : (
                      <span className={styles.itemName}>{seccion.nombre}</span>
                    )}

                    <span className={styles.itemCount}>{seccion.oficinas.length}</span>

                    {!isEdit && !isConf && renderActions('seccion', seccion.id, seccion.nombre)}
                    {isConf && renderConfirm()}
                  </div>
                  {isConf && deleteError && <div className={styles.deleteError}>{deleteError}</div>}
                </div>
              );
            })}

            {adding === 'seccion' && selEdificioId && renderAddRow('seccion')}
          </div>
        </div>

        {/* ── Col 4: Oficinas ─────────────────────────────────────────────── */}
        <div className={styles.column}>
          <div className={styles.colHeader}>
            <span className={styles.colTitle}>Oficina</span>
            <span className={styles.colCount}>{selectedSeccion?.oficinas.length ?? 0}</span>
            {selSeccionId && isAdmin && (
              <button className={styles.addColBtn} title="Nueva oficina" onClick={() => startAdding('oficina')}>
                <Plus size={14} />
              </button>
            )}
          </div>
          <div className={styles.colBody}>
            {!selSeccionId ? (
              <p className={styles.emptyState}>Seleccioná una sección</p>
            ) : selectedSeccion?.oficinas.length === 0 ? (
              <p className={styles.emptyState}>Sin oficinas</p>
            ) : oficinasOrdenadas.map((oficina) => {
              const isSel = selOficinaId === oficina.id;
              const isEdit = editing?.type === 'oficina' && editing.id === oficina.id;
              const isConf = confirming?.type === 'oficina' && confirming.id === oficina.id;
              const isDragging = dragItem?.type === 'office' && dragItem.id === oficina.id;

              return (
                <div key={oficina.id}>
                  <div
                    className={styles.itemRow}
                    data-selected={isSel}
                    data-dragging={isDragging}
                    draggable={!isEdit && !isConf}
                    onDragStart={() => setDragItem({ type: 'office', id: oficina.id })}
                    onDragEnd={handleDragEnd}
                    onClick={isEdit || isConf ? undefined : () => {
                      setSelOficinaId(oficina.id === selOficinaId ? null : oficina.id);
                      setEditing(null); setConfirming(null); setDeleteError('');
                    }}
                  >
                    <span className={styles.dragHandle}><GripVertical size={14} /></span>

                    {isEdit ? renderEditInput(editing!) : (
                      <span className={styles.itemName}>{oficina.nombre}</span>
                    )}

                    <span className={styles.itemCount} title="Equipos">{equiposDeOficina(oficina)}</span>

                    {!isEdit && !isConf && renderActions('oficina', oficina.id, oficina.nombre)}
                    {isConf && renderConfirm()}
                  </div>
                  {isConf && deleteError && <div className={styles.deleteError}>{deleteError}</div>}
                </div>
              );
            })}

            {adding === 'oficina' && selSeccionId && renderAddRow('oficina')}
          </div>
        </div>

        {/* ── Panel: Equipos de la oficina ─────────────────────────────────── */}
        {selOficinaId && selectedOficina && (
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <p className={styles.panelBreadcrumb}>{selectedCiudad?.nombre} › {selectedEdificio?.nombre} › {selectedSeccion?.nombre}</p>
                <h3 className={styles.panelTitle}>{selectedOficina.nombre}</h3>
              </div>
              <button className={styles.panelClose} onClick={() => setSelOficinaId(null)}>
                <X size={16} />
              </button>
            </div>

            {loadingEquipos ? (
              <p className={styles.panelLoading}>Cargando...</p>
            ) : equiposData && equiposData.data.length > 0 ? (
              <>
                <p className={styles.panelCount}>{equiposData.pagination.total} equipos</p>
                <div className={styles.equipoList}>
                  {equiposData.data.map((eq) => {
                    const est = resolveEstado(eq.estado, eq.oficina.tipo);
                    const estaEnOtraUbicacion = eq.oficina.id !== selectedOficina.id;
                    return (
                      <div key={eq.id} className={styles.equipoItem} {...rowLink(`/equipos/${eq.id}`)}>
                        <div className={styles.equipoInfo}>
                          <span className={styles.equipoSerie}>Serie {eq.serie}</span>
                          {eq.modelo && <span className={styles.equipoModelo}>{eq.modelo}</span>}
                          <TypeBadge label={eq.tipoEquipo.nombre} />
                          {eq.ip && <span className={styles.equipoIp}>{eq.ip}</span>}
                          {estaEnOtraUbicacion && (
                            <span className={styles.equipoModelo}>Ahora: {eq.oficina.nombre}</span>
                          )}
                        </div>
                        <span className={styles.statusBadge} data-color={STATUS_COLOR[est] || 'neutral'}>
                          {STATUS_LABEL[est] || est}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <button className={styles.verTodosBtn} onClick={() => navigate(`/equipos?ciudad=${selCiudadId}&edificio=${selEdificioId}&seccion=${selSeccionId}&oficina=${selOficinaId}`)}>
                  Ver todos en listado →
                </button>
              </>
            ) : (
              <div className={styles.panelEmpty}>
                <p>Sin equipos en esta oficina.</p>
                <button className={styles.addEquipoBtn} onClick={() => navigate('/equipos/nuevo')}>
                  + Registrar equipo
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {mergeTarget && tree && (
        <MergeOfficeDialog
          oficina={mergeTarget}
          tree={tree}
          onClose={() => setMergeTarget(null)}
          onMerged={handleMerged}
        />
      )}

      {moveTarget && (
        <div
          className={styles.modalBackdrop}
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeMoveOffice(); }}
          onKeyDown={(event) => { if (event.key === 'Escape') closeMoveOffice(); }}
        >
          <section
            className={styles.moveDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-office-title"
          >
            <header className={styles.moveHeader}>
              <div>
                <h3 id="move-office-title">Mover oficina</h3>
                <p>Elegí la ubicación definitiva sin crear estructuras momentáneas.</p>
              </div>
              <button
                className={styles.panelClose}
                onClick={closeMoveOffice}
                aria-label="Cerrar"
                disabled={moveOffice.isPending || createSection.isPending}
              >
                <X size={18} />
              </button>
            </header>

            {loadingMovePreview ? (
              <p className={styles.moveLoading}>Calculando el impacto...</p>
            ) : movePreview ? (
              <div className={styles.moveBody}>
                <div className={styles.routeComparison}>
                  <div className={styles.routeBlock}>
                    <span>Ruta actual</span>
                    <strong>{movePreview.ubicacionActual.ciudadNombre} › {movePreview.ubicacionActual.edificioNombre}</strong>
                    <p>{movePreview.ubicacionActual.seccionNombre} › {movePreview.nombre}</p>
                  </div>
                  <ArrowRightLeft className={styles.routeArrow} size={20} aria-hidden="true" />
                  <div className={styles.routeBlock} data-destination="true">
                    <span>Ruta destino</span>
                    <strong>
                      {moveDestinationCity
                        ? `${moveDestinationCity.nombre} › ${moveDestinationBuilding?.nombre ?? '…'}`
                        : 'Sin elegir'}
                    </strong>
                    <p>{moveDestinationSection ? `${moveDestinationSection.nombre} › ${movePreview.nombre}` : 'Seleccioná una sección'}</p>
                  </div>
                </div>

                <div className={styles.moveFields}>
                  <label>
                    <span>Ciudad destino</span>
                    <select
                      autoFocus
                      value={moveCityId ?? ''}
                      onChange={(event) => {
                        setMoveCityId(event.target.value ? Number(event.target.value) : null);
                        setMoveBuildingId(null);
                        setMoveSectionId(null);
                        setCreatingMoveSection(false);
                        setMoveError('');
                      }}
                    >
                      <option value="">Seleccionar ciudad</option>
                      {tree?.map((city) => <option key={city.id} value={city.id}>{city.nombre}</option>)}
                    </select>
                  </label>

                  <label>
                    <span>Edificio destino</span>
                    <select
                      value={moveBuildingId ?? ''}
                      disabled={!moveCityId || creatingMoveSection}
                      onChange={(event) => {
                        setMoveBuildingId(event.target.value ? Number(event.target.value) : null);
                        setMoveSectionId(null);
                        setCreatingMoveSection(false);
                        setMoveError('');
                      }}
                    >
                      <option value="">Seleccionar edificio</option>
                      {moveDestinationCity?.edificios.map((building) => (
                        <option key={building.id} value={building.id}>{building.nombre}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    <span>Sección destino</span>
                    <select
                      value={moveSectionId ?? ''}
                      disabled={!moveBuildingId || creatingMoveSection}
                      onChange={(event) => {
                        setMoveSectionId(event.target.value ? Number(event.target.value) : null);
                        setMoveError('');
                      }}
                    >
                      <option value="">Seleccionar sección</option>
                      {moveDestinationBuilding?.secciones.map((section) => (
                        <option key={section.id} value={section.id}>{section.nombre}</option>
                      ))}
                    </select>
                  </label>
                </div>

                {moveBuildingId && !creatingMoveSection && (
                  <button
                    type="button"
                    className={styles.createSectionLink}
                    onClick={() => { setCreatingMoveSection(true); setMoveSectionName(''); setMoveError(''); }}
                  >
                    <Plus size={14} /> Crear una sección real en {moveDestinationBuilding?.nombre}
                  </button>
                )}

                {creatingMoveSection && (
                  <div className={styles.createSectionRow}>
                    <label>
                      <span>Nueva sección en {moveDestinationBuilding?.nombre}</span>
                      <input
                        value={moveSectionName}
                        onChange={(event) => { setMoveSectionName(event.target.value); setMoveError(''); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') handleCreateMoveSection(); }}
                        placeholder="Nombre definitivo de la sección"
                      />
                    </label>
                    <button onClick={handleCreateMoveSection} disabled={createSection.isPending}>
                      {createSection.isPending ? 'Creando...' : 'Crear y seleccionar'}
                    </button>
                    <button
                      className={styles.secondaryButton}
                      onClick={() => { setCreatingMoveSection(false); setMoveSectionName(''); setMoveError(''); }}
                      disabled={createSection.isPending}
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                <label className={styles.reasonField}>
                  <span>Motivo o referencia <small>(opcional)</small></span>
                  <textarea
                    value={moveReason}
                    maxLength={500}
                    onChange={(event) => setMoveReason(event.target.value)}
                    placeholder="Ej.: reorganización inicial de la jerarquía"
                  />
                </label>

                <div className={styles.impactNotice}>
                  <strong>{movePreview.cantidadEquipos} equipo{movePreview.cantidadEquipos === 1 ? '' : 's'} afectado{movePreview.cantidadEquipos === 1 ? '' : 's'}</strong>
                  <p>Seguirán asignados a {movePreview.nombre}; solo cambiará la ruta jerárquica de la oficina.</p>
                </div>

                {moveError && <p className={styles.moveError} role="alert">{moveError}</p>}

                <footer className={styles.moveFooter}>
                  <button className={styles.secondaryButton} onClick={closeMoveOffice} disabled={moveOffice.isPending}>
                    Cancelar
                  </button>
                  <button
                    className={styles.primaryButton}
                    onClick={handleMoveOffice}
                    disabled={
                      moveOffice.isPending ||
                      !moveSectionId ||
                      movePreview.ubicacionActual.seccionId === moveSectionId
                    }
                  >
                    {moveOffice.isPending ? 'Moviendo...' : 'Mover oficina'}
                  </button>
                </footer>
              </div>
            ) : (
              <p className={styles.moveError} role="alert">No se pudo calcular el impacto del movimiento.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
