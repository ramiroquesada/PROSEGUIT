import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEquipmentDetail, useEquipmentTypes, useNextSerie, useTemplates } from '../hooks/useEquipment';
import { api } from '../lib/api-client';
import { CONDICION_OPTIONS } from '../lib/equipment-status';
import { useRedmineStatus } from '../hooks/useHistory';
import { useToast } from '../lib/feedback';
import LocationCascadeSelect, { type CascadeValue } from '../components/LocationCascadeSelect';
import styles from './EquipmentFormPage.module.css';
import { usePageTitle } from '../hooks/usePageTitle';

export default function EquipmentFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isEditing = Boolean(id);
  usePageTitle(isEditing ? 'Editar equipo' : 'Nuevo equipo');
  const equipoId = Number(id);

  const { data: equipo } = useEquipmentDetail(isEditing ? equipoId : 0);
  const { data: tipos } = useEquipmentTypes();
  const { data: nextSerieData } = useNextSerie();

  const [form, setForm] = useState({
    serie: '',
    modelo: '',
    tipoEquipoId: '',
    templateId: '',
    ip: '',
    mac: '',
    matricula: '',
    asignadoA: '',
    proveedor: '',
    fechaAdquisicion: '',
    nroInventario: '',
    garantiaHasta: '',
    fechaFinVida: '',
    precioCompra: '',
    observacion: '',
    condicion: '',
    motivo: '',
  });

  const { data: templates } = useTemplates(form.tipoEquipoId ? Number(form.tipoEquipoId) : undefined);

  const [error, setError] = useState('');

  // Alta: equipo nuevo (va a Stock) o equipo en uso que vino a reparar sin código
  const [llegada, setLlegada] = useState<'nuevo' | 'reparar'>('nuevo');
  const [rep, setRep] = useState({
    ubicacion: { ciudadId: '', edificioId: '', seccionId: '', oficinaId: '' } as CascadeValue,
    motivo: '',
    comentario: '',
    tieneTicket: '' as '' | 'si' | 'no',
    ticket: '',
    comentarRedmine: true,
  });
  const { data: redmine } = useRedmineStatus();
  const toast = useToast();
  const ticketRedmine = rep.tieneTicket === 'si' && /^\d{1,9}$/.test(rep.ticket.trim());

  // Prellenar al editar
  useEffect(() => {
    if (equipo && isEditing) {
      setForm({
        serie: String(equipo.serie),
        modelo: equipo.modelo || '',
        tipoEquipoId: String(equipo.tipoEquipo.id),
        templateId: equipo.template?.id ? String(equipo.template.id) : '',
        ip: equipo.ip || '',
        mac: equipo.mac || '',
        matricula: equipo.matricula || '',
        asignadoA: equipo.asignadoA || '',
        proveedor: equipo.proveedor || '',
        fechaAdquisicion: equipo.fechaAdquisicion ? equipo.fechaAdquisicion.slice(0, 10) : '',
        nroInventario: equipo.nroInventario || '',
        garantiaHasta: equipo.garantiaHasta ? equipo.garantiaHasta.slice(0, 10) : '',
        fechaFinVida: equipo.fechaFinVida ? equipo.fechaFinVida.slice(0, 10) : '',
        precioCompra: equipo.precioCompra ? String(equipo.precioCompra) : '',
        observacion: equipo.observacion || '',
        condicion: equipo.condicion ?? '',
        motivo: '',
      });
    }
  }, [equipo, isEditing]);

  // Pre-rellenar serie con el próximo disponible (solo en creación)
  useEffect(() => {
    if (!isEditing && nextSerieData?.nextSerie) {
      setForm((p) => ({ ...p, serie: String(nextSerieData.nextSerie) }));
    }
  }, [isEditing, nextSerieData]);

  // Preseleccionar tipo "PC - Torre" (solo en creación).
  // La ubicación inicial la fija el backend: siempre Stock.
  useEffect(() => {
    if (isEditing || !tipos) return;

    const tipoPCTorre = tipos.find((t) =>
      t.nombre.toLowerCase().replace(/\s+/g, '').includes('pctorre') ||
      t.nombre.toLowerCase().includes('pc - torre') ||
      t.nombre.toLowerCase().includes('pc-torre')
    );

    setForm((p) => ({
      ...p,
      ...(tipoPCTorre && !p.tipoEquipoId ? { tipoEquipoId: String(tipoPCTorre.id) } : {}),
    }));
  }, [isEditing, tipos]);

  const mutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      isEditing
        ? api.put(`/equipment/${equipoId}`, data)
        : api.post('/equipment', data),
    onSuccess: (result: any) => {
      qc.invalidateQueries({ queryKey: ['equipment'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['history'] });
      if (!isEditing && llegada === 'reparar' && redmine?.enabled) {
        if (rep.tieneTicket === 'no') {
          if (result.redmineTicket) toast.success(`Se creó el ticket ${result.redmineTicket} en Redmine`);
          else toast.info('No se pudo crear el ticket en Redmine: quedó pendiente y se reintenta solo');
        } else if (result.redmineComentario) {
          const { ticket, ok, ticketCerrado } = result.redmineComentario;
          if (ticketCerrado === 'reabierto') toast.success(`El ticket ${ticket} estaba cerrado: se reabrió en Redmine con el comentario`);
          else if (ok) toast.success(`Se agregó un comentario en el ticket ${ticket} de Redmine`);
          else toast.error(`No se pudo comentar en el ticket ${ticket} de Redmine`);
        }
      }
      navigate(`/equipos/${isEditing ? equipoId : result.id}`);
    },
    onError: (err: any) => {
      setError(err?.message || 'Error al guardar el equipo');
    },
  });

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    if (name === 'templateId') {
      const selected = templates?.find((t) => String(t.id) === value);
      setForm((prev) => ({ ...prev, templateId: value, modelo: selected?.nombre ?? prev.modelo }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }
    setError('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.serie || !form.tipoEquipoId) {
      setError('Serie y tipo son obligatorios');
      return;
    }
    if (isEditing && !form.motivo.trim()) {
      setError('Ingresá un motivo para el cambio');
      return;
    }
    if (!isEditing && llegada === 'reparar') {
      if (!rep.ubicacion.oficinaId) { setError('Elegí la oficina a la que pertenece el equipo'); return; }
      if (!rep.motivo.trim()) { setError('Ingresá el motivo de la ENTRADA (qué falla tiene)'); return; }
      if (!rep.tieneTicket) { setError('Indicá si hay un ticket relacionado'); return; }
      if (rep.tieneTicket === 'si' && !rep.ticket.trim()) { setError('Ingresá el número de ticket'); return; }
    }

    // Al editar, un campo vacío se manda como null para que se borre en la base.
    // Al crear, vacío = no mandarlo.
    const vacio = isEditing ? null : undefined;
    const texto = (value: string) => value.trim() || vacio;

    const payload: Record<string, unknown> = {
      tipoEquipoId: Number(form.tipoEquipoId),
      modelo: texto(form.modelo),
      ip: texto(form.ip),
      mac: texto(form.mac),
      matricula: texto(form.matricula),
      asignadoA: texto(form.asignadoA),
      proveedor: texto(form.proveedor),
      fechaAdquisicion: form.fechaAdquisicion || null,
      nroInventario: texto(form.nroInventario),
      garantiaHasta: form.garantiaHasta || null,
      fechaFinVida: form.fechaFinVida || null,
      precioCompra: form.precioCompra ? Number(form.precioCompra) : null,
      observacion: texto(form.observacion),
      templateId: form.templateId ? Number(form.templateId) : vacio,
    };

    if (!isEditing) {
      payload.serie = Number(form.serie);
      if (llegada === 'reparar') {
        payload.reparacion = {
          oficinaId: Number(rep.ubicacion.oficinaId),
          motivo: rep.motivo.trim(),
          comentario: rep.comentario.trim() || undefined,
          ...(rep.tieneTicket === 'si'
            ? { ticket: rep.ticket.trim(), comentarRedmine: redmine?.enabled && ticketRedmine ? rep.comentarRedmine : undefined }
            : { sinTicket: true }),
        };
      }
    }

    if (isEditing) {
      payload.motivo = form.motivo;
      // Sólo se manda si se eligió una: no se puede volver a "sin definir".
      if (form.condicion) payload.condicion = form.condicion;
    }

    mutation.mutate(payload);
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={() => navigate(isEditing ? `/equipos/${id}` : '/equipos')}>
          ← Volver
        </button>
        <h2 className={styles.title}>
          {isEditing ? `Editar equipo #${form.serie}` : 'Nuevo Equipo'}
        </h2>
      </div>

      <form className={styles.form} onSubmit={handleSubmit}>
        {error && <div className={styles.error}>{error}</div>}

        {/* ── Datos del equipo ── */}
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Datos del Equipo</h3>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>N° de Serie *</label>
              <input
                type="number"
                name="serie"
                value={form.serie}
                onChange={handleChange}
                disabled={isEditing}
                className={styles.input}
                placeholder="Ej: 12345"
                required
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Tipo *</label>
              <select name="tipoEquipoId" value={form.tipoEquipoId} onChange={handleChange} className={styles.select} required>
                <option value="">Seleccioná un tipo...</option>
                {tipos?.map((t) => (
                  <option key={t.id} value={t.id}>{t.nombre}</option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Modelo</label>
              <input
                type="text"
                name="modelo"
                value={form.modelo}
                onChange={handleChange}
                className={styles.input}
                placeholder="Ej: HP EliteDesk 800 G5"
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Matrícula (serial fabricante)</label>
              <input
                type="text"
                name="matricula"
                value={form.matricula}
                onChange={handleChange}
                className={styles.input}
                placeholder="Ej: NPN123456"
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Plantilla (opcional)</label>
            <div className={styles.templateSelector}>
              <select
                name="templateId"
                value={form.templateId}
                onChange={handleChange}
                className={styles.templateSelect}
              >
                <option value="">Sin plantilla</option>
                {templates?.map((t) => (
                  <option key={t.id} value={t.id}>{t.nombre}</option>
                ))}
              </select>

              {form.templateId && templates && (
                (() => {
                  const selectedTemplate = templates.find(t => t.id === Number(form.templateId));
                  return selectedTemplate ? (
                    <div className={styles.templateCard}>
                      <div className={styles.templateCardTitle}>
                        {selectedTemplate.nombre}
                      </div>
                      {selectedTemplate.marca && (
                        <div className={styles.templateCardMarca}>
                          <strong>Marca:</strong>
                          <span>{selectedTemplate.marca}</span>
                        </div>
                      )}
                      {selectedTemplate.especificaciones && Object.keys(selectedTemplate.especificaciones).length > 0 && (
                        <div className={styles.templateCardSpecs}>
                          {Object.entries(selectedTemplate.especificaciones).map(([key, value]) => (
                            <div key={key} className={styles.templateCardSpecRow}>
                              <strong>{key}:</strong>
                              <span>{String(value)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null;
                })()
              )}
            </div>
          </div>
        </div>

        {!isEditing && (
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>¿Cómo llega el equipo?</h3>
            <div className={styles.choices}>
              <label className={styles.choice} data-selected={llegada === 'nuevo' || undefined}>
                <input type="radio" name="llegada" checked={llegada === 'nuevo'} onChange={() => { setLlegada('nuevo'); setError(''); }} />
                Equipo nuevo
              </label>
              <label className={styles.choice} data-selected={llegada === 'reparar' || undefined}>
                <input type="radio" name="llegada" checked={llegada === 'reparar'} onChange={() => { setLlegada('reparar'); setError(''); }} />
                Vino a reparar (ya está en uso)
              </label>
            </div>

            {llegada === 'nuevo' ? (
              <p className={styles.hint}>
                El equipo se creará en <strong>Stock</strong> como <strong>Nuevo</strong> y quedará disponible.
                Cuando se decida su destino, se asigna desde la ficha.
              </p>
            ) : (
              <>
                <p className={styles.hint}>
                  El equipo queda asignado a su oficina y en <strong>Mantenimiento</strong>, con su ENTRADA.
                  Cuando esté pronto, se le da <strong>SALIDA</strong> desde la ficha y vuelve a la oficina.
                </p>
                <div className={styles.field}>
                  <label className={styles.label}>Oficina a la que pertenece *</label>
                  <LocationCascadeSelect
                    required
                    excludeOfficeTypes={['MANTENIMIENTO', 'STOCK', 'DEPOSITO']}
                    value={rep.ubicacion}
                    onChange={(v) => { setRep((p) => ({ ...p, ubicacion: v })); setError(''); }}
                    onError={(msg) => setError(msg)}
                  />
                </div>
                <div className={styles.grid2}>
                  <div className={styles.field}>
                    <label className={styles.label}>Motivo de la ENTRADA *</label>
                    <input
                      className={styles.input}
                      value={rep.motivo}
                      onChange={(e) => { setRep((p) => ({ ...p, motivo: e.target.value })); setError(''); }}
                      placeholder="Ej: no enciende"
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Comentario</label>
                    <input
                      className={styles.input}
                      value={rep.comentario}
                      onChange={(e) => setRep((p) => ({ ...p, comentario: e.target.value }))}
                      placeholder="Opcional"
                    />
                  </div>
                </div>
                <fieldset className={styles.ticketQuestion}>
                  <legend className={styles.label}>¿Hay un ticket relacionado? *</legend>
                  <div className={styles.choices}>
                    <label className={styles.choice} data-selected={rep.tieneTicket === 'si' || undefined}>
                      <input type="radio" name="tieneTicket" checked={rep.tieneTicket === 'si'} onChange={() => { setRep((p) => ({ ...p, tieneTicket: 'si' })); setError(''); }} />
                      Sí, tiene ticket
                    </label>
                    <label className={styles.choice} data-selected={rep.tieneTicket === 'no' || undefined}>
                      <input type="radio" name="tieneTicket" checked={rep.tieneTicket === 'no'} onChange={() => { setRep((p) => ({ ...p, tieneTicket: 'no', ticket: '' })); setError(''); }} />
                      No hay ticket
                    </label>
                  </div>
                  {rep.tieneTicket === 'si' && (
                    <input
                      className={styles.input}
                      value={rep.ticket}
                      onChange={(e) => { setRep((p) => ({ ...p, ticket: e.target.value })); setError(''); }}
                      placeholder="Nº de ticket"
                      aria-label="Nº de ticket"
                      maxLength={50}
                    />
                  )}
                  {rep.tieneTicket === 'si' && redmine?.enabled && ticketRedmine && (
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={rep.comentarRedmine}
                        onChange={(e) => setRep((p) => ({ ...p, comentarRedmine: e.target.checked }))}
                      />
                      Agregar un comentario en el ticket {rep.ticket.trim()} de Redmine
                    </label>
                  )}
                  {rep.tieneTicket === 'no' && (
                    <p className={styles.hint}>
                      {redmine?.enabled ? 'PROSEGUIT crea el ticket en Redmine al crear el equipo.' : 'Queda como ticket pendiente.'}
                    </p>
                  )}
                </fieldset>
              </>
            )}
          </div>
        )}

        {/* ── Datos adicionales ── */}
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Datos adicionales</h3>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Dirección IP</label>
              <input
                type="text"
                name="ip"
                value={form.ip}
                onChange={handleChange}
                className={styles.input}
                placeholder="Ej: 192.168.1.100"
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Dirección MAC</label>
              <input
                type="text"
                name="mac"
                value={form.mac}
                onChange={handleChange}
                className={styles.input}
                placeholder="Ej: AA:BB:CC:DD:EE:FF"
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>N° Inventario patrimonial</label>
              <input
                type="text"
                name="nroInventario"
                value={form.nroInventario}
                onChange={handleChange}
                className={styles.input}
                placeholder="Ej: PAT-2024-001"
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Proveedor</label>
              <input
                type="text"
                name="proveedor"
                value={form.proveedor}
                onChange={handleChange}
                className={styles.input}
                placeholder="Ej: CompuShop SRL"
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Fecha de adquisición</label>
              <input
                type="date"
                name="fechaAdquisicion"
                value={form.fechaAdquisicion}
                onChange={handleChange}
                className={styles.input}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Garantía hasta</label>
              <input
                type="date"
                name="garantiaHasta"
                value={form.garantiaHasta}
                onChange={handleChange}
                className={styles.input}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Fin de vida estimado</label>
              <input
                type="date"
                name="fechaFinVida"
                value={form.fechaFinVida}
                onChange={handleChange}
                className={styles.input}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Precio de compra ($)</label>
              <input
                type="number"
                name="precioCompra"
                value={form.precioCompra}
                onChange={handleChange}
                className={styles.input}
                placeholder="Ej: 25000"
                min="0"
                step="0.01"
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Asignado a</label>
            <input
              type="text"
              name="asignadoA"
              value={form.asignadoA}
              onChange={handleChange}
              className={styles.input}
              placeholder="Nombres de las personas que usan el equipo"
            />
          </div>
        </div>

        {isEditing && (
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Condición</h3>
            <div className={styles.field}>
              <select name="condicion" value={form.condicion} onChange={handleChange} className={styles.select}>
                {!form.condicion && <option value="">Sin definir</option>}
                {CONDICION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>
        )}

        {/* ── Observaciones ── */}
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Observaciones</h3>
          <div className={styles.field}>
            <textarea
              name="observacion"
              value={form.observacion}
              onChange={handleChange}
              className={styles.textarea}
              rows={3}
              placeholder="Observaciones adicionales..."
            />
          </div>
        </div>

        {isEditing && (
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Motivo del cambio *</h3>
            <div className={styles.field}>
              <textarea
                name="motivo"
                value={form.motivo}
                onChange={handleChange}
                className={styles.textarea}
                rows={2}
                placeholder="Describí el motivo de la modificación..."
                required
              />
              <span className={styles.hint}>Requerido para auditoría</span>
            </div>
          </div>
        )}

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.cancelBtn}
            onClick={() => navigate(isEditing ? `/equipos/${id}` : '/equipos')}
          >
            Cancelar
          </button>
          <button type="submit" className={styles.submitBtn} disabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear equipo'}
          </button>
        </div>
      </form>
    </div>
  );
}
