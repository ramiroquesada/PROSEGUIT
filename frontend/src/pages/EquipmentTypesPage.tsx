import { useEffect, useMemo, useState } from 'react';
import { useConfirm, useToast, errorMessage } from '../lib/feedback';
import { Link } from 'react-router';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import TypeBadge from '../components/ui/TypeBadge';
import {
  useEquipmentTypesAdmin,
  useCreateEquipmentType,
  useUpdateEquipmentType,
  useDeleteEquipmentType,
  type EquipmentTypeWithCounts,
} from '../hooks/useEquipmentTypes';
import { useAuth } from '../lib/auth-context';
import { usePageTitle } from '../hooks/usePageTitle';
import styles from './EquipmentTypesPage.module.css';

type Modal = { mode: 'crear' } | { mode: 'editar'; tipo: EquipmentTypeWithCounts } | null;

export default function EquipmentTypesPage() {
  const confirm = useConfirm();
  const toast = useToast();
  usePageTitle('Tipos de equipo');
  const { user } = useAuth();
  const isAdmin = user?.rol === 'ADMIN';

  const { data: tipos, isLoading, error } = useEquipmentTypesAdmin();
  const createMutation = useCreateEquipmentType();
  const updateMutation = useUpdateEquipmentType();
  const deleteMutation = useDeleteEquipmentType();

  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [nombre, setNombre] = useState('');
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!tipos) return [];
    return q ? tipos.filter((t) => t.nombre.toLowerCase().includes(q)) : tipos;
  }, [tipos, search]);

  useEffect(() => {
    if (!modal) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !createMutation.isPending && !updateMutation.isPending) setModal(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, createMutation.isPending, updateMutation.isPending]);

  const totalEquipos =tipos?.reduce((acc, t) => acc + t._count.equipos, 0) ?? 0;
  const isSaving = createMutation.isPending || updateMutation.isPending;

  function openCreate() {
    setNombre(search.trim());
    setFormError('');
    setModal({ mode: 'crear' });
  }

  function openEdit(tipo: EquipmentTypeWithCounts) {
    setNombre(tipo.nombre);
    setFormError('');
    setModal({ mode: 'editar', tipo });
  }

  function closeModal() {
    if (isSaving) return;
    setModal(null);
    setFormError('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = nombre.trim().replace(/\s+/g, ' ');
    if (!value) {
      setFormError('El nombre es obligatorio');
      return;
    }
    const onError = (err: unknown) =>
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar');

    if (modal?.mode === 'crear') {
      createMutation.mutate({ nombre: value }, {
        onSuccess: () => { setModal(null); setSearch(''); },
        onError,
      });
    } else if (modal?.mode === 'editar') {
      updateMutation.mutate({ id: modal.tipo.id, data: { nombre: value } }, {
        onSuccess: () => setModal(null),
        onError,
      });
    }
  }

  async function handleDelete(tipo: EquipmentTypeWithCounts) {
    if (!(await confirm({ title: `¿Eliminar el tipo "${tipo.nombre}"?`, confirmLabel: 'Eliminar', danger: true }))) return;
    deleteMutation.mutate(tipo.id, {
      onSuccess: () => toast.success(`Tipo "${tipo.nombre}" eliminado`),
      onError: (err) => toast.error(errorMessage(err, 'No se pudo eliminar')),
    });
  }

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <div>
          <h2 className={styles.pageTitle}>Tipos de equipo</h2>
          <p className={styles.pageSubtitle}>
            {tipos ? `${tipos.length} tipos · ${totalEquipos} equipos clasificados` : 'Categorías para clasificar los equipos'}
          </p>
        </div>
        <div className={styles.toolbarRight}>
          <label className={styles.searchBox}>
            <Search size={15} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar tipo…"
              aria-label="Buscar tipo de equipo"
            />
          </label>
          {isAdmin && (
            <button className={styles.addBtn} onClick={openCreate}>
              <Plus size={16} />
              Nuevo tipo
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <p className={styles.notice}>Solo los administradores pueden crear, renombrar o eliminar tipos.</p>
      )}

      {isLoading ? (
        <div className={styles.loading}>Cargando tipos…</div>
      ) : error ? (
        <div className={styles.errorBox}>No se pudieron cargar los tipos de equipo.</div>
      ) : filtered.length === 0 ? (
        <div className={styles.empty}>
          <p>{search ? `No hay tipos que coincidan con "${search}".` : 'No hay tipos cargados.'}</p>
          {isAdmin && (
            <button className={styles.addBtn} onClick={openCreate}>
              <Plus size={16} />
              {search ? `Crear "${search.trim()}"` : 'Crear el primero'}
            </button>
          )}
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Tipo</th>
                <th className={styles.num}>Equipos</th>
                <th className={styles.num}>Plantillas</th>
                {isAdmin && <th className={styles.actionsCol} aria-label="Acciones" />}
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const inUse = t._count.equipos > 0 || t._count.templates > 0;
                return (
                  <tr key={t.id}>
                    <td><TypeBadge label={t.nombre} /></td>
                    <td className={styles.num}>
                      {t._count.equipos > 0
                        ? <Link to={`/equipos?tipo=${t.id}`} className={styles.countLink}>{t._count.equipos}</Link>
                        : <span className={styles.zero}>0</span>}
                    </td>
                    <td className={styles.num}>
                      {t._count.templates > 0 ? t._count.templates : <span className={styles.zero}>0</span>}
                    </td>
                    {isAdmin && (
                      <td className={styles.actionsCol}>
                        <div className={styles.rowActions}>
                          <button
                            className={styles.iconBtn}
                            onClick={() => openEdit(t)}
                            title="Renombrar"
                            aria-label={`Renombrar ${t.nombre}`}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            className={styles.iconBtn}
                            data-variant="danger"
                            onClick={() => handleDelete(t)}
                            disabled={inUse || deleteMutation.isPending}
                            title={inUse ? 'No se puede eliminar: hay equipos o plantillas con este tipo' : 'Eliminar'}
                            aria-label={`Eliminar ${t.nombre}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <div className={styles.overlay} onClick={closeModal}>
          <div className={styles.modal} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.modalTitle}>
              {modal.mode === 'crear' ? 'Nuevo tipo de equipo' : 'Renombrar tipo'}
            </h3>
            {modal.mode === 'editar' && modal.tipo._count.equipos > 0 && (
              <p className={styles.modalHint}>
                El cambio se verá en los {modal.tipo._count.equipos} equipos que tienen este tipo.
              </p>
            )}
            {formError && <p className={styles.modalError}>{formError}</p>}
            <form onSubmit={handleSubmit} className={styles.modalForm}>
              <label className={styles.field}>
                <span className={styles.label}>Nombre *</span>
                <input
                  className={styles.input}
                  value={nombre}
                  onChange={(e) => { setNombre(e.target.value); setFormError(''); }}
                  placeholder="Ej: Proyector"
                  maxLength={50}
                  autoFocus
                />
              </label>
              <div className={styles.modalActions}>
                <button type="button" className={styles.cancelBtn} onClick={closeModal} disabled={isSaving}>
                  Cancelar
                </button>
                <button type="submit" className={styles.confirmBtn} disabled={isSaving}>
                  {isSaving ? 'Guardando…' : modal.mode === 'crear' ? 'Crear tipo' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
