import { useEffect, useState } from 'react';
import ExportButton from '../components/ui/ExportButton';
import { toQuery } from '../lib/query-string';
import { useRowLink } from '../hooks/useRowLink';
import { Link, useSearchParams } from 'react-router';
import { useHistory } from '../hooks/useHistory';
import { ACCION_OPTIONS, ACCION_COLOR } from '../lib/action-types';
import TypeBadge from '../components/ui/TypeBadge';
import styles from './HistoryPage.module.css';
import { usePageTitle } from '../hooks/usePageTitle';

export default function HistoryPage() {
  usePageTitle('Historial');
  const rowLink = useRowLink();
  // Los filtros viven en la URL: sobreviven al volver desde una ficha y se pueden compartir.
  const [params, setParams] = useSearchParams();
  const filters = {
    accion: params.get('accion') ?? '',
    search: params.get('q') ?? '',
    desde: params.get('desde') ?? '',
    hasta: params.get('hasta') ?? '',
  };
  const page = Math.max(1, Number(params.get('page')) || 1);

  // La búsqueda se escribe local y se aplica 300 ms después de dejar de tipear.
  const [searchInput, setSearchInput] = useState(filters.search);
  useEffect(() => { setSearchInput(filters.search); }, [filters.search]);
  useEffect(() => {
    if (searchInput.trim() === filters.search) return;
    const t = setTimeout(() => setFilter('q', searchInput.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const { data, isLoading, isFetching } = useHistory({
    page,
    limit: 30,
    accion: filters.accion || undefined,
    search: filters.search || undefined,
    desde: filters.desde || undefined,
    hasta: filters.hasta || undefined,
  });

  function setFilter(name: string, value: string) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(name, value); else next.delete(name);
      next.delete('page');
      return next;
    }, { replace: true });
  }

  function setPage(p: number) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (p > 1) next.set('page', String(p)); else next.delete('page');
      return next;
    });
    window.scrollTo({ top: 0 });
  }

  function handleFilter(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setFilter(e.target.name, e.target.value);
  }

  function handleClear() {
    setSearchInput('');
    setParams(new URLSearchParams(), { replace: true });
  }

  const hasFilters = filters.accion || filters.search || filters.desde || filters.hasta;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.pageTitle}>Historial Global</h2>
          {data && (
            <p className={styles.subtitle}>
              {data.pagination.total.toLocaleString('es-UY')} {hasFilters ? 'registros con estos filtros' : 'registros en total'}
              {isFetching && ' · actualizando…'}
            </p>
          )}
        </div>
        <ExportButton
          fileName="historial.csv"
          endpoint={`/history/export${toQuery({ accion: filters.accion, search: filters.search, desde: filters.desde, hasta: filters.hasta })}`}
        />
      </div>

      {/* ── Filtros ─────────────────────────────────────────────────── */}
      <div className={styles.filtersBar}>
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Buscar</label>
          <input
            type="text"
            name="q"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Serie, motivo, comentario, ticket..."
            className={styles.searchInput}
          />
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Acción</label>
          <select name="accion" value={filters.accion} onChange={handleFilter} className={styles.select}>
            {ACCION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Desde</label>
          <input type="date" name="desde" value={filters.desde} onChange={handleFilter} className={styles.dateInput} />
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.filterLabel}>Hasta</label>
          <input type="date" name="hasta" value={filters.hasta} onChange={handleFilter} className={styles.dateInput} />
        </div>

        {hasFilters && (
          <button className={styles.clearBtn} onClick={handleClear}>Limpiar filtros</button>
        )}
      </div>

      {/* ── Tabla ───────────────────────────────────────────────────── */}
      {isLoading ? (
        <div className={styles.loading}>Cargando historial...</div>
      ) : (
        <>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Acción</th>
                    <th>Equipo</th>
                    <th>Tipo</th>
                    <th>Motivo / Comentario</th>
                    <th>Ubicación</th>
                    <th>Técnico</th>
                  </tr>
              </thead>
              <tbody>
                {data?.data.map((entry) => (
                  <tr
                    key={entry.id}
                    className={styles.row}
                    {...rowLink(entry.equipo && `/equipos/${entry.equipo.id}`)}
                    data-clickable={Boolean(entry.equipo)}
                  >
                    <td className={styles.fecha}>
                      <span className={styles.fechaDia}>
                        {new Date(entry.fecha).toLocaleDateString('es-UY', {
                          day: '2-digit', month: 'short', year: 'numeric',
                        })}
                      </span>
                      <span className={styles.fechaHora}>
                        {new Date(entry.fecha).toLocaleTimeString('es-UY', {
                          hour: '2-digit', minute: '2-digit',
                        })}
                      </span>
                    </td>
                    <td>
                      <span className={styles.accionBadge} data-color={ACCION_COLOR[entry.accion] || 'neutral'}>
                        {ACCION_OPTIONS.find((o) => o.value === entry.accion)?.label || entry.accion}
                      </span>
                    </td>
                    <td>
                      {entry.equipo ? (
                        <span className={styles.equipoCell}>
                          <Link to={`/equipos/${entry.equipo.id}`} className={styles.serie} onClick={(e) => e.stopPropagation()}>
                            Serie {entry.equipo.serie}
                          </Link>
                          {entry.equipo.modelo && <span className={styles.modelo}>{entry.equipo.modelo}</span>}
                        </span>
                      ) : <span className={styles.muted}>—</span>}
                    </td>
                    <td>
                      {entry.equipo ? (
                        <TypeBadge label={entry.equipo.tipoEquipo.nombre} />
                      ) : <span className={styles.muted}>—</span>}
                    </td>
                    <td className={styles.motivoTd}>
                      <span className={styles.motivo}>{entry.motivo}</span>
                      {entry.comentario && (
                        <span className={styles.comentario}>{entry.comentario}</span>
                      )}
                      {entry.ticket && <span className={styles.ticket}>Ticket {entry.ticket}</span>}
                    </td>
                    <td>
                      <div className={styles.ubicacionCell}>
                        {entry.oficinaOrigen && (
                          <div className={styles.ubicRow}>
                            <span className={styles.ubicLabel}>De</span>
                            <span className={styles.ubicTag}>{entry.oficinaOrigen.nombre}</span>
                          </div>
                        )}
                        {entry.oficinaDestino && (
                          <div className={styles.ubicRow}>
                            <span className={styles.ubicLabel}>A</span>
                            <span className={styles.ubicTag}>{entry.oficinaDestino.nombre}</span>
                          </div>
                        )}
                        {!entry.oficinaOrigen && !entry.oficinaDestino && (
                          <span className={styles.muted}>—</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className={styles.tecnicoCell}>
                        <span className={styles.tecnicoNombre}>{entry.usuario.nombre}</span>
                        <span className={styles.tecnicoFicha}>#{entry.usuario.ficha}</span>
                      </span>
                    </td>
                  </tr>
                ))}
                {data?.data.length === 0 && (
                  <tr><td colSpan={7} className={styles.empty}>No hay registros con los filtros aplicados</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {data && data.pagination.totalPages > 1 && (
            <div className={styles.pagination}>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className={styles.pageBtn}>← Anterior</button>
              <span className={styles.pageInfo}>
                Página {data.pagination.page} de {data.pagination.totalPages}
              </span>
              <button disabled={page >= data.pagination.totalPages} onClick={() => setPage(page + 1)} className={styles.pageBtn}>Siguiente →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
