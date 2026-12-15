import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useIsAdmin } from '../lib/auth-context';
import {
  useLocationTree, useCreateCity, useCreateBuilding, useCreateSection, useCreateOffice,
} from '../hooks/useLocations';
import type { OfficeType } from '../hooks/useLocations';
import styles from './LocationCascadeSelect.module.css';

/** Ciudad › Edificio (lugar físico) › Sección › Oficina */
export interface CascadeValue {
  ciudadId: string;
  edificioId: string;
  seccionId: string;
  oficinaId: string;
}

type Nivel = 'ciudad' | 'edificio' | 'seccion' | 'oficina';

const NIVELES: { nivel: Nivel; campo: keyof CascadeValue; label: string; nuevo: string; placeholder: string }[] = [
  { nivel: 'ciudad',   campo: 'ciudadId',   label: 'Ciudad',   nuevo: '+ Nueva', placeholder: 'Nombre de la ciudad' },
  { nivel: 'edificio', campo: 'edificioId', label: 'Edificio', nuevo: '+ Nuevo', placeholder: 'Ej: Intendencia, Corralón' },
  { nivel: 'seccion',  campo: 'seccionId',  label: 'Sección',  nuevo: '+ Nueva', placeholder: 'Nombre de la sección' },
  { nivel: 'oficina',  campo: 'oficinaId',  label: 'Oficina',  nuevo: '+ Nueva', placeholder: 'Nombre de la oficina' },
];

interface Props {
  value: CascadeValue;
  onChange: (value: CascadeValue) => void;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  onError?: (msg: string) => void;
  excludeOfficeTypes?: OfficeType[];
}

export default function LocationCascadeSelect({ value, onChange, disabled, required, className, onError, excludeOfficeTypes = [] }: Props) {
  const { data: locations } = useLocationTree();
  const createCity = useCreateCity();
  const createBuilding = useCreateBuilding();
  const createSection = useCreateSection();
  const createOffice = useCreateOffice();
  const canCreate = useIsAdmin();

  const [busqueda, setBusqueda] = useState('');
  const [verResultados, setVerResultados] = useState(false);
  const [creating, setCreating] = useState<null | Nivel>(null);
  const [newNombre, setNewNombre] = useState('');

  const ciudadSel = locations?.find((c) => c.id === Number(value.ciudadId));
  const edificioSel = ciudadSel?.edificios.find((e) => e.id === Number(value.edificioId));
  const seccionSel = edificioSel?.secciones.find((s) => s.id === Number(value.seccionId));

  const opciones: Record<Nivel, { id: number; nombre: string }[] | undefined> = {
    ciudad: locations,
    edificio: ciudadSel?.edificios,
    seccion: edificioSel?.secciones,
    oficina: seccionSel?.oficinas.filter((o) => !excludeOfficeTypes.includes(o.tipo)),
  };

  /** Todas las oficinas elegibles, para buscarlas por nombre sin recorrer la cascada. */
  const todas = useMemo(() => (locations ?? []).flatMap((c) =>
    c.edificios.flatMap((e) => e.secciones.flatMap((s) => s.oficinas
      .filter((o) => !excludeOfficeTypes.includes(o.tipo))
      .map((o) => ({
        ciudadId: c.id, edificioId: e.id, seccionId: s.id, oficinaId: o.id,
        nombre: o.nombre, ruta: `${c.nombre} › ${e.nombre} › ${s.nombre}`,
      }))))),
  [locations, excludeOfficeTypes]);

  const resultados = useMemo(() => {
    const q = normalizar(busqueda);
    if (!q) return [];
    return todas.filter((o) => normalizar(`${o.nombre} ${o.ruta}`).includes(q)).slice(0, 8);
  }, [busqueda, todas]);

  function elegir(o: (typeof todas)[number]) {
    onChange({
      ciudadId: String(o.ciudadId), edificioId: String(o.edificioId),
      seccionId: String(o.seccionId), oficinaId: String(o.oficinaId),
    });
    setBusqueda('');
    setVerResultados(false);
  }

  /** Cambia un nivel y limpia los que dependen de él. */
  function conNivel(campo: keyof CascadeValue, v: string): CascadeValue {
    const idx = NIVELES.findIndex((n) => n.campo === campo);
    const next = { ...value, [campo]: v };
    for (const n of NIVELES.slice(idx + 1)) next[n.campo] = '';
    return next;
  }

  async function handleCreate(nivel: Nivel) {
    const nombre = newNombre.trim();
    if (!nombre) return;
    try {
      if (nivel === 'ciudad') {
        const city = await createCity.mutateAsync(nombre);
        onChange(conNivel('ciudadId', String(city.id)));
      } else if (nivel === 'edificio') {
        const ed = await createBuilding.mutateAsync({ nombre, ciudadId: Number(value.ciudadId) });
        onChange(conNivel('edificioId', String(ed.id)));
      } else if (nivel === 'seccion') {
        const sec = await createSection.mutateAsync({ nombre, edificioId: Number(value.edificioId) });
        onChange(conNivel('seccionId', String(sec.id)));
      } else {
        const off = await createOffice.mutateAsync({ nombre, seccionId: Number(value.seccionId) });
        onChange(conNivel('oficinaId', String(off.id)));
      }
      setCreating(null);
      setNewNombre('');
    } catch (err: any) {
      onError?.(err?.message || `Error al crear ${nivel}`);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent, nivel: Nivel) {
    if (e.key === 'Enter') { e.preventDefault(); handleCreate(nivel); }
    if (e.key === 'Escape') { e.preventDefault(); setCreating(null); }
  }

  const isPendingCreate = createCity.isPending || createBuilding.isPending || createSection.isPending || createOffice.isPending;

  return (
    <div className={styles.wrapper}>
    {!disabled && (
      <div className={styles.search}>
        <Search size={14} className={styles.searchIcon} />
        <input
          className={styles.searchInput}
          value={busqueda}
          placeholder="Buscar oficina por nombre…"
          onChange={(e) => { setBusqueda(e.target.value); setVerResultados(true); }}
          onFocus={() => setVerResultados(true)}
          onBlur={() => setTimeout(() => setVerResultados(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); if (resultados[0]) elegir(resultados[0]); }
            if (e.key === 'Escape') { setBusqueda(''); setVerResultados(false); }
          }}
          aria-label="Buscar oficina"
        />
        {verResultados && busqueda.trim() && (
          <ul className={styles.results} role="listbox">
            {resultados.length === 0 && <li className={styles.noResults}>Sin coincidencias</li>}
            {resultados.map((o) => (
              <li key={o.oficinaId}>
                <button type="button" className={styles.result} onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(o)}>
                  <span className={styles.resultName}>{o.nombre}</span>
                  <span className={styles.resultPath}>{o.ruta}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    )}
    <div className={`${styles.cascade}${className ? ` ${className}` : ''}`}>
      {NIVELES.map((n, i) => {
        // Cada nivel se habilita cuando el anterior está elegido
        const padreElegido = i === 0 || Boolean(value[NIVELES[i - 1].campo]);
        return (
          <div className={styles.field} key={n.nivel}>
            <div className={styles.labelRow}>
              <label className={styles.label}>{n.label} {required && '*'}</label>
              {creating !== n.nivel && padreElegido && !disabled && canCreate && (
                <button type="button" className={styles.newBtn} onClick={() => { setCreating(n.nivel); setNewNombre(''); }}>{n.nuevo}</button>
              )}
            </div>
            {creating === n.nivel ? (
              <div className={styles.inlineCreate}>
                <input autoFocus className={styles.input} value={newNombre} onChange={(e) => setNewNombre(e.target.value)} placeholder={n.placeholder} onKeyDown={(e) => handleKeyDown(e, n.nivel)} />
                <button type="button" className={styles.inlineConfirm} onClick={() => handleCreate(n.nivel)} disabled={isPendingCreate}>✓</button>
                <button type="button" className={styles.inlineCancel} onClick={() => setCreating(null)}>✕</button>
              </div>
            ) : (
              <select
                name={n.campo}
                value={value[n.campo]}
                onChange={(e) => onChange(conNivel(n.campo, e.target.value))}
                className={styles.select}
                disabled={disabled || !padreElegido}
                required={required}
              >
                <option value="">{n.label}...</option>
                {opciones[n.nivel]?.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
              </select>
            )}
          </div>
        );
      })}
    </div>
    </div>
  );
}

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
