import { useEffect, useState } from 'react';
import ExportButton from '../components/ui/ExportButton';
import { toQuery } from '../lib/query-string';
import { Link, useSearchParams } from 'react-router';
import { AlertTriangle, Search } from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useLoans, useCreateLoan, useReturnLoan, useFuncionario, isLoanOverdue } from '../hooks/useLoans';
import { api } from '../lib/api-client';
import { useToast } from '../lib/feedback';
import LocationCascadeSelect, { type CascadeValue } from '../components/LocationCascadeSelect';
import styles from './LoansPage.module.css';
import TypeBadge from '../components/ui/TypeBadge';
import { usePageTitle } from '../hooks/usePageTitle';

type Filtro = 'activos' | 'vencidos' | 'devueltos' | 'todos';
const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'activos', label: 'Activos' },
  { value: 'vencidos', label: 'Vencidos' },
  { value: 'devueltos', label: 'Devueltos' },
  { value: 'todos', label: 'Todos' },
];

const VACIO: CascadeValue = { ciudadId: '', edificioId: '', seccionId: '', oficinaId: '' };
const fechaHora = (s: string) => new Date(s).toLocaleString('es-UY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** Las fechas previstas son sólo día (vienen a medianoche UTC): se muestran sin correrse de día. */
const soloFecha = (s: string) => new Date(s).toLocaleDateString('es-UY', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const hoyISO = () => new Date().toLocaleDateString('sv-SE');

export default function LoansPage() {
  usePageTitle('Préstamos');
  const toast = useToast();

  // Filtros en la URL; ?prestar=<serie> abre el alta y ?devolver=<id> la devolución (desde la ficha)
  const [params, setParams] = useSearchParams();
  const filtro = (params.get('estado') as Filtro) || 'activos';
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(q);
  useEffect(() => {
    if (searchInput.trim() === q) return;
    const t = setTimeout(() => setParam('q', searchInput.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const { data, isLoading } = useLoans({
    page,
    limit: 20,
    activo: filtro === 'activos' ? true : filtro === 'devueltos' ? false : undefined,
    vencidos: filtro === 'vencidos' || undefined,
    search: q || undefined,
  });
  const createMutation = useCreateLoan();
  const returnMutation = useReturnLoan();

  function setParam(name: string, value: string) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(name, value); else next.delete(name);
      if (name !== 'page') next.delete('page');
      return next;
    }, { replace: true });
  }

  // ── Modales ──
  const [modal, setModal] = useState<'nuevo' | 'devolucion' | null>(null);
  const [selectedLoanId, setSelectedLoanId] = useState<number | null>(null);
  const [modalError, setModalError] = useState('');
  const [newForm, setNewForm] = useState({ serie: '', ficha: '', nombre: '', fechaPrevista: '', motivo: '' });
  const [destino, setDestino] = useState<CascadeValue>(VACIO);
  const [devueltoPorFicha, setDevueltoPorFicha] = useState('');

  const fichaNum = Number(newForm.ficha) || 0;
  const { data: funcionario, isFetching: buscandoFuncionario, isError: funcionarioNoExiste } = useFuncionario(modal === 'nuevo' ? fichaNum : 0);
  const pideNombre = fichaNum > 0 && !buscandoFuncionario && (funcionarioNoExiste || funcionario?.nombreProvisorio);

  function openNuevo(serie = '') {
    setNewForm({ serie, ficha: '', nombre: '', fechaPrevista: '', motivo: '' });
    setDestino(VACIO);
    setModalError('');
    setModal('nuevo');
  }

  function openDevolucion(id: number) {
    setSelectedLoanId(id);
    setDevueltoPorFicha('');
    setModalError('');
    setModal('devolucion');
  }

  // Atajos desde la ficha del equipo
  useEffect(() => {
    const prestar = params.get('prestar');
    const devolver = Number(params.get('devolver'));
    if (prestar !== null) openNuevo(prestar);
    else if (devolver) openDevolucion(devolver);
    if (prestar !== null || devolver) {
      setParams((prev) => { const n = new URLSearchParams(prev); n.delete('prestar'); n.delete('devolver'); return n; }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEscapeKey(!!modal, closeModal);
  function closeModal() { setModal(null); setModalError(''); setSelectedLoanId(null); }

  function handleNewChange(e: React.ChangeEvent<HTMLInputElement>) {
    setNewForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setModalError('');
  }

  async function handleCreateLoan(e: React.FormEvent) {
    e.preventDefault();
    const serie = Number(newForm.serie);
    const oficina = Number(destino.oficinaId);
    if (!serie) { setModalError('Ingresá el número de serie del equipo'); return; }
    if (!fichaNum) { setModalError('Ingresá la ficha del funcionario'); return; }
    if (!oficina) { setModalError('Seleccioná la oficina de destino'); return; }

    try {
      const result = await api.get<{ data: { id: number; serie: number; estado: string }[] }>(`/equipment?search=${serie}&limit=5`);
      const equipo = result.data?.find((x) => x.serie === serie);
      if (!equipo) { setModalError(`No se encontró ningún equipo con serie ${serie}`); return; }
      if (equipo.estado === 'PRESTADO') { setModalError('El equipo ya está en préstamo'); return; }

      await createMutation.mutateAsync({
        equipoId: equipo.id,
        oficinaDestinoId: oficina,
        solicitanteFicha: fichaNum,
        solicitanteNombre: newForm.nombre.trim() || undefined,
        fechaDevolucionPrevista: newForm.fechaPrevista || undefined,
        motivo: newForm.motivo || undefined,
      });
      toast.success(`Préstamo de la serie ${serie} registrado`);
      closeModal();
    } catch (err: any) {
      setModalError(err?.message || 'Error al crear el préstamo');
    }
  }

  async function handleReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedLoanId) return;
    const ficha = Number(devueltoPorFicha);
    if (!ficha) { setModalError('Ingresá la ficha del funcionario que devuelve'); return; }
    try {
      await returnMutation.mutateAsync({ id: selectedLoanId, devueltoPorFicha: ficha });
      toast.success('Devolución registrada');
      closeModal();
    } catch (err: any) {
      setModalError(err?.message || 'Error al registrar devolución');
    }
  }

  const prestamoADevolver = data?.data.find((p) => p.id === selectedLoanId);

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <h2 className={styles.pageTitle}>Préstamos</h2>
        <div className={styles.toolbarRight}>
          <div className={styles.searchBox}>
            <Search size={14} />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Serie, ficha o funcionario…"
              aria-label="Buscar préstamos"
            />
          </div>
          <div className={styles.filters}>
            {FILTROS.map((f) => (
              <button key={f.value} className={styles.filterBtn} data-active={filtro === f.value}
                onClick={() => setParam('estado', f.value === 'activos' ? '' : f.value)}>
                {f.label}
              </button>
            ))}
          </div>
          <ExportButton
            fileName="prestamos.csv"
            endpoint={`/loans/export${toQuery({
              activo: filtro === 'activos' ? 'true' : filtro === 'devueltos' ? 'false' : undefined,
              vencidos: filtro === 'vencidos',
              search: q,
            })}`}
          />
          <button className={styles.addBtn} onClick={() => openNuevo()}>+ Nuevo Préstamo</button>
        </div>
      </div>

      {isLoading ? (
        <div className={styles.loading}>Cargando préstamos...</div>
      ) : (
        <>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Equipo</th>
                  <th>Solicitante</th>
                  <th>Destino</th>
                  <th>Técnico</th>
                  <th>Fecha</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data?.data.map((p) => {
                  const vencido = isLoanOverdue(p);
                  return (
                    <tr key={p.id} className={styles.row}>
                      <td>
                        <Link to={`/equipos/${p.equipo.id}`} className={styles.serie}>Serie {p.equipo.serie}</Link>
                        {p.equipo.modelo && <span className={styles.modelo}>{p.equipo.modelo}</span>}
                        <TypeBadge label={p.equipo.tipoEquipo.nombre} />
                      </td>
                      <td>
                        {p.solicitante
                          ? <span>{p.solicitante.nombre}<br /><small>Ficha {p.solicitante.ficha}</small></span>
                          : <span className={styles.muted}>—</span>}
                      </td>
                      <td>{p.oficinaDestino?.nombre || '—'}</td>
                      <td>{p.tecnico.nombre}</td>
                      <td className={styles.fecha}>
                        {fechaHora(p.fechaPrestamo)}
                        {p.activo && p.fechaDevolucionPrevista && (
                          <span className={styles.prevista} data-vencido={vencido || undefined}>
                            Vuelve: {soloFecha(p.fechaDevolucionPrevista)}
                          </span>
                        )}
                        {p.fechaDevolucion && <span className={styles.devolucion}>Dev: {fechaHora(p.fechaDevolucion)}</span>}
                      </td>
                      <td>
                        {vencido
                          ? <span className={styles.badge} data-vencido="true"><AlertTriangle size={12} /> Vencido</span>
                          : <span className={styles.badge} data-active={p.activo}>{p.activo ? 'Activo' : 'Devuelto'}</span>}
                      </td>
                      <td>
                        {p.activo && (
                          <button className={styles.returnBtn} onClick={() => openDevolucion(p.id)}>
                            Registrar devolución
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {data?.data.length === 0 && (
                  <tr><td colSpan={7} className={styles.empty}>
                    {filtro === 'vencidos' ? 'No hay préstamos vencidos' : q ? `Sin préstamos para “${q}”` : 'No hay préstamos'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>

          {data && data.pagination.totalPages > 1 && (
            <div className={styles.pagination}>
              <button disabled={page <= 1} onClick={() => setParam('page', String(page - 1))} className={styles.pageBtn}>Anterior</button>
              <span className={styles.pageInfo}>Página {data.pagination.page} de {data.pagination.totalPages} ({data.pagination.total} préstamos)</span>
              <button disabled={page >= data.pagination.totalPages} onClick={() => setParam('page', String(page + 1))} className={styles.pageBtn}>Siguiente</button>
            </div>
          )}
        </>
      )}

      {/* ── Modal nuevo préstamo ─────────────────────────────────── */}
      {modal === 'nuevo' && (
        <div className={styles.overlay} onClick={closeModal}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.modalTitle}>Nuevo Préstamo</h3>
            {modalError && <p className={styles.modalError}>{modalError}</p>}
            <form onSubmit={handleCreateLoan} className={styles.modalForm}>
              <div className={styles.fieldRow}>
                <div className={styles.field}>
                  <label className={styles.label}>N° de serie del equipo *</label>
                  <input type="number" name="serie" value={newForm.serie} onChange={handleNewChange}
                    className={styles.input} placeholder="Ej: 1234" autoFocus={!newForm.serie} />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Ficha del funcionario *</label>
                  <input type="number" name="ficha" value={newForm.ficha} onChange={handleNewChange}
                    className={styles.input} placeholder="Número de ficha" autoFocus={!!newForm.serie} />
                </div>
              </div>

              {fichaNum > 0 && (
                <p className={styles.funcionarioInfo} data-desconocido={pideNombre || undefined}>
                  {buscandoFuncionario
                    ? 'Buscando funcionario…'
                    : funcionario && !funcionario.nombreProvisorio
                      ? <>Funcionario: <strong>{funcionario.nombre}</strong>{funcionario.oficina && ` · ${funcionario.oficina.nombre}`}</>
                      : 'No tenemos el nombre de esta ficha: cargalo así queda registrado.'}
                </p>
              )}
              {pideNombre && (
                <div className={styles.field}>
                  <label className={styles.label}>Nombre del funcionario</label>
                  <input type="text" name="nombre" value={newForm.nombre} onChange={handleNewChange}
                    className={styles.input} placeholder="Nombre y apellido" maxLength={100} />
                </div>
              )}

              <div className={styles.fieldGroup}>
                <p className={styles.fieldGroupLabel}>Destino del préstamo *</p>
                <LocationCascadeSelect
                  required
                  excludeOfficeTypes={['MANTENIMIENTO', 'STOCK', 'DEPOSITO']}
                  value={destino}
                  onChange={setDestino}
                  onError={setModalError}
                />
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.field}>
                  <label className={styles.label}>Devolución prevista</label>
                  <input type="date" name="fechaPrevista" value={newForm.fechaPrevista} min={hoyISO()}
                    onChange={handleNewChange} className={styles.input} />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Motivo (opcional)</label>
                  <input type="text" name="motivo" value={newForm.motivo} onChange={handleNewChange}
                    className={styles.input} placeholder="Motivo del préstamo..." />
                </div>
              </div>

              <div className={styles.modalActions}>
                <button type="button" className={styles.cancelBtn} onClick={closeModal}>Cancelar</button>
                <button type="submit" className={styles.confirmBtn} disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Registrando...' : 'Registrar préstamo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal devolución ─────────────────────────────────────── */}
      {modal === 'devolucion' && (
        <div className={styles.overlay} onClick={closeModal}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.modalTitle}>Registrar Devolución</h3>
            {prestamoADevolver && (
              <p className={styles.funcionarioInfo}>
                Serie <strong>{prestamoADevolver.equipo.serie}</strong>, prestado a{' '}
                <strong>{prestamoADevolver.solicitante?.nombre ?? '—'}</strong> el {fechaHora(prestamoADevolver.fechaPrestamo)}.
              </p>
            )}
            {modalError && <p className={styles.modalError}>{modalError}</p>}
            <form onSubmit={handleReturn} className={styles.modalForm}>
              <div className={styles.field}>
                <label className={styles.label}>Ficha del funcionario que devuelve *</label>
                <input type="number" value={devueltoPorFicha}
                  onChange={(e) => { setDevueltoPorFicha(e.target.value); setModalError(''); }}
                  className={styles.input} placeholder="Ficha..." autoFocus />
                {prestamoADevolver?.solicitante && !devueltoPorFicha && (
                  <button type="button" className={styles.linkBtn}
                    onClick={() => setDevueltoPorFicha(String(prestamoADevolver.solicitante!.ficha))}>
                    Lo devuelve el mismo funcionario ({prestamoADevolver.solicitante.ficha})
                  </button>
                )}
              </div>
              <div className={styles.modalActions}>
                <button type="button" className={styles.cancelBtn} onClick={closeModal}>Cancelar</button>
                <button type="submit" className={styles.confirmBtn} disabled={returnMutation.isPending}>
                  {returnMutation.isPending ? 'Guardando...' : 'Confirmar devolución'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
