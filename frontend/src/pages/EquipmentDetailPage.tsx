import { useState, useRef, useEffect } from 'react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useConfirm, useToast, errorMessage } from '../lib/feedback';
import { Link, useParams, useNavigate } from 'react-router';
import { useEquipmentDetail, useTransferEquipment, useSendToSupport, useExitEquipment, useSendToService, useReturnFromService, useUploadEquipmentImage, useDeleteEquipmentImage, useUpdateImageDescription, useSetStockStage, useSendToStock, useSendToDeposit, useDepositMark, useStockReservation, useMaintenanceTickets } from '../hooks/useEquipment';
import type { AccionRedmine } from '../hooks/useEquipment';
import type { Condicion } from '../lib/equipment-status';
import { resolveEstado, STATUS_LABEL, STATUS_COLOR, STOCK_ETAPA_LABEL, CONDICION_LABEL, CONDICION_COLOR, CONDICION_OPTIONS, daysSince, getWarrantyStatus, getWarrantyDaysLeft } from '../lib/equipment-status';
import { useEquipmentHistory, useRedmineStatus, useCreateRedmineTicket } from '../hooks/useHistory';
import { useLocationTree } from '../hooks/useLocations';
import { useServiceProviders, useLoans, isLoanOverdue } from '../hooks/useLoans';
import { useEquipmentLicenses, useCreateLicense, useDeleteLicense } from '../hooks/useLicenses';
import { LICENSE_STATUS_LABEL, LICENSE_STATUS_COLOR } from '../lib/license-status';
import { ACCION_LABEL, ACCION_COLOR } from '../lib/action-types';
import { HandHelping, Undo2, ArrowRightLeft, Building2, RotateCcw, Pencil, ChevronLeft, LogOut, LogIn, Monitor, Camera, Trash2, X, Plus, Send, PackageCheck, PackageSearch, Boxes, Bookmark, Ticket, Printer, Archive, Truck } from 'lucide-react';
import { findMaintenanceOffice } from '../lib/find-maintenance-office';
import LocationCascadeSelect from '../components/LocationCascadeSelect';
import TypeBadge from '../components/ui/TypeBadge';
import EditChanges from '../components/EditChanges';
import { officePath } from '../lib/location-path';
import ChangeTicketDialog from '../components/ChangeTicketDialog';
import TicketPicker from '../components/TicketPicker';
import styles from './EquipmentDetailPage.module.css';
import { usePageTitle } from '../hooks/usePageTitle';

// ── Tipos de modal de acción ───────────────────────────────────────────────
type ActionType = 'salida' | 'entrada' | 'transfer' | 'service' | 'returnService' | 'asignar' | 'listo' | 'revisar' | 'stock' | 'reservar' | 'marcarDeposito' | 'deposito';

interface ActionState {
  type: ActionType;
  motivo: string;
  comentario: string;
  ticket: string;
  diagnostico: string;
  // Transfer
  ciudadId: string;
  edificioId: string;
  seccionId: string;
  oficinaId: string;
  // Service
  servicioId: string;
  // Pase a stock / marcar listo
  condicion: string;
  // ENTRADA: ¿hay un ticket relacionado? ('' = sin responder)
  tieneTicket: '' | 'si' | 'no';
  // Redmine: dejar un comentario en el ticket (el de la ENTRADA, si se hereda)
  comentarRedmine: boolean;
  // Asignar desde Stock: equipo de la oficina destino al que reemplaza ('' = ninguno)
  reemplazaA: string;
}

const INITIAL_ACTION: ActionState = {
  type: 'transfer', motivo: '', comentario: '', ticket: '', diagnostico: '',
  ciudadId: '', edificioId: '', seccionId: '', oficinaId: '', servicioId: '', condicion: '', tieneTicket: '',
  comentarRedmine: true, reemplazaA: '',
};

/** Acciones que, con el equipo en Mantenimiento, heredan el ticket de la ENTRADA */
const HEREDAN_TICKET: ActionType[] = ['salida', 'transfer', 'service', 'returnService', 'stock', 'marcarDeposito', 'deposito'];
const esTicketRedmine = (t: string | null | undefined): t is string => !!t && /^\d{1,9}$/.test(t);

// ── Acciones disponibles por estado ───────────────────────────────────────
const ACCIONES_POR_ESTADO: Record<string, { type: ActionType; label: string; desc: string; variant: string }[]> = {
  NUEVO: [
    { type: 'salida', label: 'SALIDA', desc: 'Enviar a su oficina asignada', variant: 'primary' },
    { type: 'transfer', label: 'Cambiar oficina asignada', desc: 'Definir adónde pertenece', variant: 'secondary' },
    { type: 'stock', label: 'Pasar a stock', desc: 'Queda disponible para otra oficina', variant: 'secondary' },
    { type: 'marcarDeposito', label: 'Marcar para depósito', desc: 'En desuso, se lleva en el próximo viaje', variant: 'secondary' },
  ],
  ACTIVO: [
    { type: 'entrada', label: 'ENTRADA', desc: 'Ingreso temporal a Mantenimiento', variant: 'warning' },
    { type: 'stock', label: 'Pasar a stock', desc: 'Queda disponible para otra oficina', variant: 'secondary' },
    { type: 'marcarDeposito', label: 'Marcar para depósito', desc: 'En desuso, se lleva en el próximo viaje', variant: 'secondary' },
  ],
  EN_REPARACION: [
    { type: 'salida', label: 'SALIDA', desc: 'Enviar a su oficina asignada', variant: 'primary' },
    { type: 'transfer', label: 'Cambiar oficina asignada', desc: 'Elegir un nuevo destino', variant: 'secondary' },
    { type: 'stock', label: 'Pasar a stock', desc: 'Queda disponible para otra oficina', variant: 'secondary' },
    { type: 'service', label: 'Servicio Externo', desc: 'Enviar a reparación',   variant: 'warning' },
    { type: 'marcarDeposito', label: 'Marcar para depósito', desc: 'En desuso, se lleva en el próximo viaje', variant: 'secondary' },
  ],
  EN_DEPOSITO: [
    { type: 'entrada', label: 'ENTRADA', desc: 'Ingreso temporal a Mantenimiento', variant: 'warning' },
    { type: 'stock', label: 'Pasar a stock', desc: 'Se recuperó y se puede volver a usar', variant: 'secondary' },
  ],
  EN_SERVICIO_EXTERNO: [
    { type: 'returnService', label: 'Registrar retorno', desc: 'Confirmar regreso del servicio', variant: 'primary' },
  ],
  PRESTADO: [],
};

// ── Acciones para equipos que están físicamente en Stock ─────────────────
type AccionDef = { type: ActionType; label: string; desc: string; variant: string };

function accionesStock(etapa: string | null, reservado: boolean): AccionDef[] {
  return [
    { type: 'asignar', label: 'Asignar', desc: 'Entregar a una oficina', variant: 'primary' },
    { type: 'reservar', label: reservado ? 'Cambiar reserva' : 'Reservar', desc: 'Separarlo para una oficina', variant: 'secondary' },
    etapa === 'A_REVISAR'
      ? { type: 'listo', label: 'Marcar como listo', desc: 'Ya se revisó, se puede entregar', variant: 'secondary' }
      : { type: 'revisar', label: 'Pasar a revisar', desc: 'Necesita revisión antes de entregar', variant: 'secondary' },
    { type: 'entrada', label: 'ENTRADA', desc: 'Ingreso temporal a Mantenimiento', variant: 'warning' },
    { type: 'marcarDeposito', label: 'Marcar para depósito', desc: 'En desuso, se lleva en el próximo viaje', variant: 'secondary' },
  ];
}

// ── Acciones para equipos marcados para depósito ─────────────────────────
function accionesMarcado(enMantenimiento: boolean): AccionDef[] {
  return [
    { type: 'deposito', label: 'Mandar ahora', desc: 'Llevar sólo este a Depósito', variant: 'secondary' },
    ...(enMantenimiento ? [] : [{ type: 'entrada' as const, label: 'ENTRADA', desc: 'Traerlo a Mantenimiento', variant: 'warning' }]),
  ];
}

// ── Iconos por tipo de acción ─────────────────────────────────────────────
const ACCION_ICON: Record<ActionType, React.ComponentType<{ size?: number }>> = {
  salida:        LogOut,
  entrada:       LogIn,
  transfer:      ArrowRightLeft,
  service:       Building2,
  returnService: RotateCcw,
  asignar:       Send,
  listo:         PackageCheck,
  revisar:       PackageSearch,
  stock:         Boxes,
  reservar:      Bookmark,
  marcarDeposito: Archive,
  deposito:      Truck,
};

// ── Títulos y descripciones de modal ──────────────────────────────────────
const MODAL_CONFIG: Record<ActionType, { title: string; motiLabel: string; placeholder: string; confirmLabel: string; confirmVariant: string; showDiagnostico?: boolean; motivoOptional?: boolean }> = {
  reservar: {
    title: 'Reservar para una oficina',
    motiLabel: 'Nota (opcional)',
    placeholder: 'Ej: Para el puesto nuevo de Tesorería, entregar el lunes',
    confirmLabel: 'Guardar reserva',
    confirmVariant: 'primary',
    motivoOptional: true,
  },
  asignar: {
    title: 'Asignar equipo del Stock',
    motiLabel: 'Motivo de la asignación *',
    placeholder: 'Ej: Puesto nuevo en Tesorería',
    confirmLabel: 'Confirmar asignación',
    confirmVariant: 'primary',
  },
  listo: {
    title: 'Marcar como listo',
    motiLabel: 'Qué se revisó (opcional)',
    placeholder: 'Ej: Formateado, limpieza y prueba de encendido',
    confirmLabel: 'Marcar como listo',
    confirmVariant: 'primary',
    motivoOptional: true,
  },
  revisar: {
    title: 'Pasar a revisar',
    motiLabel: 'Qué hay que revisar (opcional)',
    placeholder: 'Ej: No enciende el monitor',
    confirmLabel: 'Pasar a revisar',
    confirmVariant: 'warning',
    motivoOptional: true,
  },
  marcarDeposito: {
    title: 'Marcar para depósito',
    motiLabel: 'Motivo *',
    placeholder: 'Ej: Placa madre quemada, no conviene repararlo',
    confirmLabel: 'Marcar para depósito',
    confirmVariant: 'primary',
  },
  deposito: {
    title: 'Mandar a depósito',
    motiLabel: 'Motivo *',
    placeholder: 'Ej: Placa madre quemada, no conviene repararlo',
    confirmLabel: 'Mandar a depósito',
    confirmVariant: 'danger',
  },
  stock: {
    title: 'Pasar a stock',
    motiLabel: 'Motivo *',
    placeholder: 'Ej: Se reemplazó por un equipo nuevo',
    confirmLabel: 'Pasar a stock',
    confirmVariant: 'primary',
  },
  salida: {
    title: 'Salida de Equipo',
    motiLabel: 'Motivo de la salida *',
    placeholder: 'Ej: Asignación a oficina de Tesorería',
    confirmLabel: 'Confirmar salida',
    confirmVariant: 'primary',
  },
  entrada: {
    title: 'Entrada de Equipo',
    motiLabel: 'Motivo de la entrada *',
    placeholder: 'Ej: Equipo con falla en fuente de alimentación',
    confirmLabel: 'Confirmar entrada',
    confirmVariant: 'warning',
  },
  transfer: {
    title: 'Cambiar oficina asignada',
    motiLabel: 'Motivo del cambio *',
    placeholder: 'Ej: Reasignación a Tesorería',
    confirmLabel: 'Guardar nueva asignación',
    confirmVariant: 'primary',
  },
  service: {
    title: 'Enviar a Servicio Externo',
    motiLabel: 'Motivo *',
    placeholder: 'Ej: Reparación de fuente de alimentación',
    confirmLabel: 'Confirmar envío',
    confirmVariant: 'warning',
  },
  returnService: {
    title: 'Retorno de Servicio Externo',
    motiLabel: 'Estado al retorno *',
    placeholder: 'Ej: Reparado, listo para uso',
    confirmLabel: 'Confirmar retorno',
    confirmVariant: 'primary',
    showDiagnostico: true,
  },
};

function ImageDescription({ imageId, equipoId, descripcion }: { imageId: number; equipoId: number; descripcion: string | null }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(descripcion ?? '');
  const [saveError, setSaveError] = useState('');
  const updateMutation = useUpdateImageDescription();

  function handleBlur() {
    const trimmed = value.trim();
    if (trimmed === (descripcion ?? '')) { setEditing(false); return; }
    updateMutation.mutate(
      { equipoId, imageId, descripcion: trimmed || null },
      {
        onSuccess: () => setEditing(false),
        onError: (err: any) => {
          setSaveError(err?.message || 'Error al guardar');
          setTimeout(() => setSaveError(''), 3000);
          setEditing(false);
        },
      },
    );
  }

  if (editing) {
    return (
      <textarea
        className={styles.descEdit}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={(e) => { if (e.key === 'Escape') { setValue(descripcion ?? ''); setEditing(false); } }}
        disabled={updateMutation.isPending}
        autoFocus
        rows={2}
      />
    );
  }

  return (
    <>
      <span
        className={`${styles.descText} ${!descripcion ? styles.descPlaceholder : ''}`}
        onClick={() => { setValue(descripcion ?? ''); setEditing(true); }}
        title="Click para editar descripción"
      >
        {descripcion || '+ descripción'}
      </span>
      {saveError && <span className={styles.descError}>{saveError}</span>}
    </>
  );
}

export default function EquipmentDetailPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const equipoId = Number(id);

  const { data: equipo, isLoading } = useEquipmentDetail(equipoId);
  const { data: historial, isLoading: loadingHistory } = useEquipmentHistory(equipoId);
  const { data: prestamoActivoData } = useLoans({ equipoId, activo: true, limit: 1 });
  usePageTitle(equipo ? `Equipo #${equipo.serie}` : 'Equipo');
  const { data: locations } = useLocationTree();
  const { data: servicios } = useServiceProviders();

  const maintenanceOffice = locations ? findMaintenanceOffice(locations) : null;

  const transferMutation = useTransferEquipment();
  const supportMutation = useSendToSupport();
  const { data: redmine } = useRedmineStatus();
  const redmineTicketMutation = useCreateRedmineTicket();
  const exitMutation = useExitEquipment();
  const serviceMutation = useSendToService();
  const returnServiceMutation = useReturnFromService();
  const stockStageMutation = useSetStockStage();
  const sendToStockMutation = useSendToStock();
  const sendToDepositMutation = useSendToDeposit();
  const depositMarkMutation = useDepositMark();
  const reservationMutation = useStockReservation();
  const uploadImageMutation = useUploadEquipmentImage();
  const deleteImageMutation = useDeleteEquipmentImage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { data: licensesData } = useEquipmentLicenses(equipoId);
  const createLicenseMutation = useCreateLicense();
  const deleteLicenseMutation = useDeleteLicense();

  const [action, setAction] = useState<ActionState | null>(null);
  const [actionError, setActionError] = useState('');
  const [cambioTicketId, setCambioTicketId] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [uploadDesc, setUploadDesc] = useState('');
  const [licenseModal, setLicenseModal] = useState(false);
  const [licenseForm, setLicenseForm] = useState({
    software: '',
    version: '',
    clave: '',
    tipo: '',
    proveedor: '',
    precioCompra: '',
    fechaCompra: '',
    fechaExpiracion: '',
    sinExpiracion: false,
    observacion: '',
  });

  useEffect(() => {
    if (!lightboxUrl) return;
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setLightboxUrl(null); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxUrl]);

  const isPending = transferMutation.isPending || supportMutation.isPending || exitMutation.isPending || serviceMutation.isPending || returnServiceMutation.isPending || stockStageMutation.isPending || sendToStockMutation.isPending || sendToDepositMutation.isPending || reservationMutation.isPending;

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const desc = uploadDesc;
    e.target.value = '';
    uploadImageMutation.mutate(
      { id: equipoId, file, descripcion: desc || undefined },
      { onSuccess: () => setUploadDesc('') },
    );
  }

  // ── Licencias ──────────────────────────────────────────────────────
  async function handleCreateLicense(e: React.FormEvent) {
    e.preventDefault();
    if (!licenseForm.software.trim()) {
      toast.error('El software es requerido');
      return;
    }
    try {
      await createLicenseMutation.mutateAsync({
        software: licenseForm.software.trim(),
        version: licenseForm.version.trim() || undefined,
        clave: licenseForm.clave.trim() || undefined,
        tipo: licenseForm.tipo.trim() || undefined,
        proveedor: licenseForm.proveedor.trim() || undefined,
        precioCompra: licenseForm.precioCompra ? parseFloat(licenseForm.precioCompra) : undefined,
        fechaCompra: licenseForm.fechaCompra || undefined,
        fechaExpiracion: licenseForm.sinExpiracion ? undefined : (licenseForm.fechaExpiracion || undefined),
        sinExpiracion: licenseForm.sinExpiracion,
        observacion: licenseForm.observacion.trim() || undefined,
        equipoId,
      });
      setLicenseModal(false);
      toast.success('Licencia agregada');
      setLicenseForm({
        software: '',
        version: '',
        clave: '',
        tipo: '',
        proveedor: '',
        precioCompra: '',
        fechaCompra: '',
        fechaExpiracion: '',
        sinExpiracion: false,
        observacion: '',
      });
    } catch (err: any) {
      toast.error(errorMessage(err, 'No se pudo crear la licencia'));
    }
  }

  async function handleDeleteLicense(licenseId: number) {
    if (!(await confirm({ title: '¿Eliminar esta licencia?', message: 'Se borra del equipo y no se puede deshacer.', confirmLabel: 'Eliminar', danger: true }))) return;
    try {
      await deleteLicenseMutation.mutateAsync(licenseId);
      toast.success('Licencia eliminada');
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo eliminar la licencia'));
    }
  }

  function openAction(type: ActionType) {
    // Al marcar listo se confirma la condición: se sugiere la actual o Bueno.
    const condicion = type === 'listo'
      ? (equipo?.condicion ?? 'BUENO')
      : type === 'stock' || type === 'deposito' || type === 'marcarDeposito' ? (equipo?.condicion ?? '') : '';
    // Asignar o cambiar la reserva arranca con la oficina reservada, si hay.
    const reserva = (type === 'asignar' || type === 'reservar') && equipo?.reservadoPara
      ? {
        ciudadId: String(equipo.reservadoPara.seccion.edificio.ciudadId),
        edificioId: String(equipo.reservadoPara.seccion.edificioId),
        seccionId: String(equipo.reservadoPara.seccion.id),
        oficinaId: String(equipo.reservadoPara.id),
      }
      : {};
    const motivo = type === 'reservar' ? (equipo?.reservadoNota ?? '')
      : type === 'deposito' ? (equipo?.paraDepositoMotivo ?? '') : '';
    // A depósito se manda después de entregar el reemplazo, con el ticket normalmente
    // ya cerrado: el comentario se deja sólo si se tilda a mano.
    const comentarRedmine = type !== 'marcarDeposito' && type !== 'deposito';
    setAction({ ...INITIAL_ACTION, type, condicion, motivo, comentarRedmine, ...reserva });
    setActionError('');
  }

  async function handleReleaseReservation() {
    if (!equipo?.reservadoPara) return;
    if (!(await confirm({
      title: 'Liberar la reserva',
      message: `El equipo deja de estar reservado para ${equipo.reservadoPara.nombre} y queda libre en Stock.`,
      confirmLabel: 'Liberar',
    }))) return;
    try {
      await reservationMutation.mutateAsync({ id: equipoId, oficinaId: null });
      toast.success('Reserva liberada');
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo liberar la reserva'));
    }
  }

  async function handleUnmarkDeposit() {
    if (!(await confirm({
      title: 'Quitar la marca para depósito',
      message: 'El equipo sigue donde está y sale de la lista del próximo viaje.',
      confirmLabel: 'Quitar marca',
    }))) return;
    try {
      await depositMarkMutation.mutateAsync({ id: equipoId, marcar: false });
      toast.success('Ya no está marcado para depósito');
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo quitar la marca'));
    }
  }

  useEscapeKey(!!action, closeAction);
  useEscapeKey(licenseModal, () => setLicenseModal(false));

  function closeAction() { setAction(null); setActionError(''); }

  function handleActionChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setAction((prev) => prev ? { ...prev, [name]: value } : prev);
    setActionError('');
  }

  async function handleActionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!action || !equipo) return;

    if (!MODAL_CONFIG[action.type].motivoOptional && !action.motivo.trim()) { setActionError('El motivo es obligatorio'); return; }

    const base = {
      id: equipoId,
      motivo: action.motivo,
      comentario: action.comentario || undefined,
      ticket: action.ticket.trim() || undefined,
      comentarRedmine: comentario.visible && action.comentarRedmine,
    };
    let res: AccionRedmine | undefined;

    try {
      switch (action.type) {
        case 'asignar':
          if (!action.oficinaId) { setActionError('Seleccioná la oficina de destino'); return; }
          res = await transferMutation.mutateAsync({
            ...base,
            oficinaDestinoId: Number(action.oficinaId),
            ...(action.reemplazaA ? { reemplazaEquipoId: Number(action.reemplazaA) } : {}),
          });
          break;
        case 'reservar':
          if (!action.oficinaId) { setActionError('Seleccioná la oficina'); return; }
          await reservationMutation.mutateAsync({
            id: equipoId,
            oficinaId: Number(action.oficinaId),
            nota: [action.motivo.trim(), action.comentario.trim()].filter(Boolean).join(' — ') || undefined,
          });
          toast.success('Reserva guardada');
          break;
        case 'listo':
        case 'revisar': {
          const nota = [action.motivo.trim(), action.comentario.trim()].filter(Boolean).join(' — ');
          await stockStageMutation.mutateAsync({
            id: equipoId,
            etapa: action.type === 'listo' ? 'LISTO' : 'A_REVISAR',
            comentario: nota || undefined,
            ticket: base.ticket,
            ...(action.type === 'listo' && action.condicion ? { condicion: action.condicion as Condicion } : {}),
          });
          break;
        }
        case 'stock':
          res = await sendToStockMutation.mutateAsync({
            ...base,
            ...(action.condicion ? { condicion: action.condicion as Condicion } : {}),
          });
          break;
        case 'marcarDeposito':
          res = await depositMarkMutation.mutateAsync({
            ...base,
            marcar: true,
            ...(action.condicion ? { condicion: action.condicion as Condicion } : {}),
          });
          toast.success('Marcado para depósito');
          break;
        case 'deposito':
          res = await sendToDepositMutation.mutateAsync({
            ...base,
            ...(action.condicion ? { condicion: action.condicion as Condicion } : {}),
          });
          toast.success('Equipo enviado al Depósito');
          break;
        case 'salida':
          res = await exitMutation.mutateAsync(base);
          break;
        case 'transfer':
          if (!action.oficinaId) { setActionError('Seleccioná la oficina de destino'); return; }
          if (Number(action.oficinaId) === equipo.oficinaAsignada.id) { setActionError('El equipo ya tiene esa oficina asignada'); return; }
          res = await transferMutation.mutateAsync({ ...base, oficinaDestinoId: Number(action.oficinaId) });
          break;
        case 'entrada':
          if (!maintenanceOffice) { setActionError('No se encontró la oficina de Mantenimiento en el sistema'); return; }
          if (!action.tieneTicket) { setActionError('Indicá si hay un ticket relacionado'); return; }
          if (action.tieneTicket === 'si' && !base.ticket) { setActionError('Ingresá el número de ticket'); return; }
          {
            const entrada = await supportMutation.mutateAsync(
              action.tieneTicket === 'si'
                ? base
                : { ...base, ticket: undefined, sinTicket: true, comentarRedmine: false },
            );
            res = entrada;
            if (action.tieneTicket === 'no' && redmine?.enabled) {
              if (entrada.redmineTicket) toast.success(`Se creó el ticket ${entrada.redmineTicket} en Redmine`);
              else toast.info('No se pudo crear el ticket en Redmine: quedó pendiente y se reintenta solo');
            }
          }
          break;
        case 'service':
          if (!action.servicioId) { setActionError('Seleccioná el servicio externo'); return; }
          res = await serviceMutation.mutateAsync({ ...base, servicioId: Number(action.servicioId) });
          break;
        case 'returnService':
          res = await returnServiceMutation.mutateAsync({
            ...base,
            diagnostico: action.diagnostico || undefined,
          });
          break;
      }
      if (res?.redmineComentario) {
        const { ticket, ok, ticketCerrado } = res.redmineComentario;
        if (ticketCerrado === 'reabierto') toast.success(`El ticket ${ticket} estaba cerrado: se reabrió en Redmine con el comentario`);
        else if (ticketCerrado === 'resuelto') toast.success(`El ticket ${ticket} estaba cerrado: se agregó el comentario y quedó Resuelta`);
        else if (ticketCerrado === 'quedoAbierto') toast.info(`Se comentó en el ticket ${ticket}, pero quedó abierto: pasalo a Resuelta en Redmine`);
        else if (ticketCerrado === 'sinPermiso') toast.error(`El ticket ${ticket} está cerrado y Redmine no dejó reabrirlo para comentar`);
        else if (ok) toast.success(`Se agregó un comentario en el ticket ${ticket} de Redmine`);
        else toast.error(`No se pudo comentar en el ticket ${ticket} de Redmine`);
      }
      closeAction();
    } catch (err: any) {
      setActionError(err?.message || 'Error al ejecutar la acción');
    }
  }

  // ── Acciones disponibles para el estado actual ───────────────────────────
  const estadoReal = equipo ? resolveEstado(equipo.estado, equipo.oficina.tipo) : 'ACTIVO';
  const enStock = equipo?.oficina.tipo === 'STOCK'
    && equipo.estado !== 'PRESTADO' && equipo.estado !== 'EN_SERVICIO_EXTERNO';
  const accionesDisponibles = !equipo
    ? []
    : equipo.paraDepositoDesde
      ? accionesMarcado(equipo.oficina.tipo === 'MANTENIMIENTO')
    : enStock
      ? accionesStock(equipo.stockEtapa, Boolean(equipo.reservadoPara))
      : (ACCIONES_POR_ESTADO[estadoReal] ?? []);
  const diasEnStock = enStock ? daysSince(equipo?.stockDesde ?? null) : null;

  // ── Tickets de Redmine ──────────────────────────────────────────────────
  // ENTRADA que trajo al equipo a Mantenimiento: la SALIDA, el service y los
  // pases a stock o depósito heredan su ticket (el backend hace lo mismo).
  const enMantenimiento = equipo?.oficina.tipo === 'MANTENIMIENTO';
  const llegada = enMantenimiento && historial
    ? [...historial].sort((a, b) => b.id - a.id).find((h) => h.oficinaDestino?.id === equipo.oficina.id)
    : undefined;
  const entradaActual = llegada?.accion === 'ENVIO_SOPORTE'
    ? { ticket: llegada.ticket ?? null, pendiente: !!llegada.ticketPendiente }
    : null;
  const heredaTicket = !!action && enMantenimiento && HEREDAN_TICKET.includes(action.type) && !!entradaActual;
  const ticketEscrito = action?.ticket.trim() ?? '';
  const comentario = (() => {
    if (!action || !redmine?.enabled || action.type === 'reservar') return { visible: false, label: '' };
    if (action.type === 'entrada') {
      return action.tieneTicket === 'si' && esTicketRedmine(ticketEscrito)
        ? { visible: true, label: `Agregar un comentario en el ticket ${ticketEscrito} de Redmine` }
        : { visible: false, label: '' };
    }
    if (ticketEscrito) {
      return esTicketRedmine(ticketEscrito)
        ? { visible: true, label: `Agregar un comentario en el ticket ${ticketEscrito} de Redmine` }
        : { visible: false, label: '' };
    }
    if (heredaTicket && entradaActual) {
      if (esTicketRedmine(entradaActual.ticket)) {
        return { visible: true, label: `Agregar un comentario en el ticket ${entradaActual.ticket} de Redmine (el de la ENTRADA)` };
      }
      if (entradaActual.pendiente) {
        return { visible: true, label: 'Crear ahora el ticket pendiente de la ENTRADA en Redmine y agregarle un comentario' };
      }
    }
    return { visible: false, label: '' };
  })();
  // Asignar desde Stock: equipos de la oficina destino que están en Mantenimiento (reemplazo)
  const { data: reemplazables } = useMaintenanceTickets(
    action?.type === 'asignar' && action.oficinaId ? Number(action.oficinaId) : null,
  );

  // Datos para el bento row
  const lastAction = historial && historial.length > 0
    ? [...historial].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())[0]
    : null;
  const totalPrestamos = historial?.filter(h => h.accion === 'PRESTAMO').length ?? 0;
  const prestamoActivo = prestamoActivoData?.data[0];
  // Se presta lo que está en una oficina o en Stock (el backend valida lo mismo)
  const puedePrestar = !!equipo && equipo.estado !== 'PRESTADO' && equipo.estado !== 'EN_SERVICIO_EXTERNO'
    && !equipo.paraDepositoDesde && ['OFICINA', 'SOPORTE', 'STOCK'].includes(equipo.oficina.tipo);
  const prestamosActivos = totalPrestamos - (historial?.filter(h => h.accion === 'DEVOLUCION').length ?? 0);

  if (isLoading) return <div className={styles.loading}>Cargando equipo...</div>;
  if (!equipo) return (
    <div className={styles.notFound}>
      <h2>Equipo no encontrado</h2>
      <button onClick={() => navigate(-1)} className={styles.backBtn}>← Volver al listado</button>
    </div>
  );

  const cambioTicket = historial?.find((h) => h.id === cambioTicketId);
  const cfg = action ? MODAL_CONFIG[action.type] : null;
  // El modelo cargado a mano manda; si no hay, se usa el nombre de la plantilla
  const modeloMostrado = equipo.modelo?.trim() || equipo.template?.nombre || '';

  return (
    <div className={styles.page}>
      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <div className={styles.hero}>
        <div className={styles.heroNav}>
          <button className={styles.backBtn} onClick={() => navigate(-1)}>
            <ChevronLeft size={14} />
            Volver a equipos
          </button>
        </div>
        <div className={styles.heroBody}>
          <div className={styles.heroIdentity}>
            <div className={styles.heroIcon}>
              <Monitor size={22} />
            </div>
            <div>
              <div className={styles.heroModel} data-empty={!modeloMostrado || undefined}>
                {modeloMostrado || 'Sin modelo cargado'}
              </div>
              <div className={styles.heroTitle}>Serie {equipo.serie}</div>
              <div className={styles.heroSubtitle}>
                <TypeBadge label={equipo.tipoEquipo.nombre} />
                {equipo.template && equipo.template.nombre !== modeloMostrado ? ` · Plantilla: ${equipo.template.nombre}` : ''}
              </div>
              <div className={styles.heroLocation}>
                <div className={styles.heroLocationDot} />
                {officePath(equipo.oficina, ' · ')}
              </div>
            </div>
          </div>
          <div className={styles.heroRight}>
            <span className={styles.heroBadge} data-color={STATUS_COLOR[estadoReal] || 'neutral'}>
              {STATUS_LABEL[estadoReal] || estadoReal}
            </span>
            {equipo.paraDepositoDesde && <span className={styles.heroBadge} data-color="warning">Para depósito</span>}
            <Link to={`/equipos/${id}/hoja`} className={styles.sheetBtn} title="Hoja de entrega imprimible">
              <Printer size={14} />
              Hoja de entrega
            </Link>
            <button className={styles.editBtn} onClick={() => navigate(`/equipos/${id}/editar`)}>
              <Pencil size={14} />
              Editar
            </button>
          </div>
        </div>
        {(accionesDisponibles.length > 0 || puedePrestar || prestamoActivo) && (
          <div className={styles.heroActions}>
            <span className={styles.heroActionsLabel}>Acciones principales</span>
            <div className={styles.heroActionsList}>
              {accionesDisponibles.map((a) => {
                const Icon = ACCION_ICON[a.type];
                return (
                  <button
                    key={a.type}
                    className={styles.heroActionBtn}
                    data-variant={a.variant}
                    onClick={() => openAction(a.type)}
                  >
                    <Icon size={17} />
                    <span>{a.label}</span>
                    <small>{a.desc}</small>
                  </button>
                );
              })}
              {puedePrestar && (
                <Link to={`/prestamos?prestar=${equipo.serie}`} className={styles.heroActionBtn} data-variant="secondary">
                  <HandHelping size={17} />
                  <span>Prestar</span>
                  <small>Préstamo a un funcionario</small>
                </Link>
              )}
              {prestamoActivo && (
                <Link to={`/prestamos?devolver=${prestamoActivo.id}&q=${equipo.serie}`} className={styles.heroActionBtn} data-variant="primary">
                  <Undo2 size={17} />
                  <span>Registrar devolución</span>
                  <small>
                    {prestamoActivo.solicitante?.nombre ?? 'Prestado'}
                    {isLoanOverdue(prestamoActivo) ? ' · vencido' : ''}
                  </small>
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Bento Row ─────────────────────────────────────────────────── */}
      <div className={styles.bentoRow}>
        <div className={`${styles.bentoCell} ${styles.bentoCellHighlight}`}>
          <span className={styles.bentoCellLabel}>📍 Ubicación actual</span>
          <span className={styles.bentoCellValue}>{equipo.oficina.nombre}</span>
          <span className={styles.bentoCellSub}>
            {equipo.oficina.seccion.nombre} · {equipo.oficina.seccion.edificio.nombre} · {equipo.oficina.seccion.edificio.ciudad.nombre}
          </span>
        </div>
        <div className={styles.bentoCell}>
          <span className={styles.bentoCellLabel}>🏢 Oficina asignada</span>
          <span className={styles.bentoCellValue}>{equipo.oficinaAsignada.nombre}</span>
          <span className={styles.bentoCellSub}>
            {equipo.oficinaAsignada.seccion.nombre} · {equipo.oficinaAsignada.seccion.edificio.nombre} · {equipo.oficinaAsignada.seccion.edificio.ciudad.nombre}
          </span>
        </div>
        <div className={styles.bentoCell}>
          <span className={styles.bentoCellLabel}>📋 Última acción</span>
          <span className={styles.bentoCellValue} style={{ color: lastAction ? `var(--color-${ACCION_COLOR[lastAction.accion] === 'primary' ? 'primary' : ACCION_COLOR[lastAction.accion] === 'neutral' ? 'text-secondary' : ACCION_COLOR[lastAction.accion]})` : undefined }}>
            {lastAction ? (ACCION_LABEL[lastAction.accion] || lastAction.accion) : '—'}
          </span>
          <span className={styles.bentoCellSub}>
            {lastAction ? new Date(lastAction.fecha).toLocaleString('es-UY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Sin registros'}
          </span>
        </div>
        <div className={styles.bentoCell}>
          <span className={styles.bentoCellLabel}>🔄 Préstamos</span>
          <span className={styles.bentoCellValue} style={{ color: prestamosActivos > 0 ? 'var(--color-info)' : 'var(--color-text-tertiary)' }}>
            {prestamosActivos} activo{prestamosActivos !== 1 ? 's' : ''}
          </span>
          <span className={styles.bentoCellSub}>{totalPrestamos} histórico{totalPrestamos !== 1 ? 's' : ''}</span>
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────── */}
      <div className={styles.pageBody}>
        {/* Card: Información del equipo */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.cardHeaderBar} style={{ background: 'var(--color-primary)' }} />
            <h3 className={styles.cardTitle}>Información del equipo</h3>
          </div>
          <dl className={styles.details}>
            <div className={styles.detailRow}><dt>Tipo</dt><dd><TypeBadge label={equipo.tipoEquipo.nombre} /></dd></div>
            <div className={styles.detailRow}><dt>Modelo</dt><dd>{modeloMostrado || '—'}</dd></div>
            {equipo.template && equipo.template.nombre !== modeloMostrado && (
              <div className={styles.detailRow}><dt>Plantilla</dt><dd>{equipo.template.nombre}</dd></div>
            )}
            <div className={styles.detailRow}>
              <dt>Ubicación actual</dt>
              <dd>{officePath(equipo.oficina)}</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Oficina asignada</dt>
              <dd>{officePath(equipo.oficinaAsignada)}</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Condición</dt>
              <dd>
                {equipo.condicion
                  ? <span className={styles.condicionBadge} data-color={CONDICION_COLOR[equipo.condicion]}>{CONDICION_LABEL[equipo.condicion]}</span>
                  : <span className={styles.sinDato}>Sin definir</span>}
              </dd>
            </div>
            {equipo.matricula && <div className={styles.detailRow}><dt>Matrícula</dt><dd className={styles.mono}>{equipo.matricula}</dd></div>}
            {equipo.asignadoA && <div className={styles.detailRow}><dt>Asignado a</dt><dd>{equipo.asignadoA}</dd></div>}
            {equipo.ip && <div className={styles.detailRow}><dt>IP</dt><dd className={styles.mono}>{equipo.ip}</dd></div>}
            {equipo.mac && <div className={styles.detailRow}><dt>MAC</dt><dd className={styles.mono}>{equipo.mac}</dd></div>}
            {equipo.nroInventario && <div className={styles.detailRow}><dt>N° Inventario</dt><dd>{equipo.nroInventario}</dd></div>}
            {equipo.proveedor && <div className={styles.detailRow}><dt>Proveedor</dt><dd>{equipo.proveedor}</dd></div>}
            {equipo.fechaAdquisicion && (
              <div className={styles.detailRow}>
                <dt>Adquirido</dt>
                <dd>{new Date(equipo.fechaAdquisicion).toLocaleDateString('es-UY')}</dd>
              </div>
            )}
            {equipo.garantiaHasta && (() => {
              const wStatus = getWarrantyStatus(equipo.garantiaHasta);
              const daysLeft = getWarrantyDaysLeft(equipo.garantiaHasta);
              return (
                <div className={styles.detailRow}>
                  <dt>Garantía hasta</dt>
                  <dd>
                    <span className={wStatus === 'expired' ? styles.garantiaVencida : wStatus === 'expiring-soon' ? styles.garantiaProxima : styles.garantiaVigente}>
                      {new Date(equipo.garantiaHasta).toLocaleDateString('es-UY')}
                    </span>
                    {wStatus === 'expired' && (
                      <span className={`${styles.warrantyBadge} ${styles.warrantyBadgeExpired}`}>Vencida</span>
                    )}
                    {wStatus === 'expiring-soon' && daysLeft !== null && (
                      <span className={`${styles.warrantyBadge} ${styles.warrantyBadgeWarn}`}>
                        Vence en {daysLeft} día{daysLeft !== 1 ? 's' : ''}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })()}
            {equipo.fechaFinVida && (
              <div className={styles.detailRow}>
                <dt>Fin de vida est.</dt>
                <dd>{new Date(equipo.fechaFinVida).toLocaleDateString('es-UY')}</dd>
              </div>
            )}
            {equipo.precioCompra && (
              <div className={styles.detailRow}>
                <dt>Precio de compra</dt>
                <dd>$ {Number(equipo.precioCompra).toLocaleString('es-UY')}</dd>
              </div>
            )}
            {equipo.observacion && <div className={styles.detailRow}><dt>Observación</dt><dd>{equipo.observacion}</dd></div>}
            <div className={styles.detailRow}><dt>Registrado</dt><dd>{new Date(equipo.createdAt).toLocaleString('es-UY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</dd></div>
          </dl>

          {/* Fotos del equipo */}
          <div className={styles.imageSection}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className={styles.imageInput}
              onChange={handleImageChange}
            />
            <div className={styles.uploadRow}>
              <input
                type="text"
                className={styles.descInput}
                value={uploadDesc}
                onChange={(e) => setUploadDesc(e.target.value)}
                placeholder="Descripción (opcional)"
                disabled={uploadImageMutation.isPending}
              />
              <button
                type="button"
                className={styles.uploadBtn}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadImageMutation.isPending}
              >
                <Camera size={14} />
                {uploadImageMutation.isPending ? 'Subiendo...' : 'Agregar foto'}
              </button>
            </div>

            {equipo.imagenes.length > 0 && (
              <div className={styles.imageGallery}>
                {equipo.imagenes.map((img) => (
                  <div key={img.id} className={styles.imageTile}>
                    <div className={styles.imageTileImgWrapper}>
                      <img
                        src={img.url}
                        alt={img.descripcion || `Equipo serie ${equipo.serie}`}
                        className={styles.imageTileImg}
                        onClick={() => setLightboxUrl(img.url)}
                      />
                      <button
                        className={styles.imageDeleteBtn}
                        onClick={() => deleteImageMutation.mutate({ equipoId, imageId: img.id })}
                        disabled={deleteImageMutation.isPending}
                        title="Eliminar foto"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <ImageDescription
                      imageId={img.id}
                      equipoId={equipoId}
                      descripcion={img.descripcion}
                    />
                  </div>
                ))}
              </div>
            )}
            {equipo.imagenes.length === 0 && !uploadImageMutation.isPending && (
              <p className={styles.noImages}>Sin fotos. Usá el campo de arriba para agregar la primera.</p>
            )}
            {uploadImageMutation.isError && (
              <p className={styles.imageError}>{(uploadImageMutation.error as Error).message}</p>
            )}
          </div>
        </div>

        {/* Notices */}
        {enStock && !equipo.paraDepositoDesde && (
          <div className={styles.nuevoNotice}>
            Equipo en <strong>Stock</strong>{' '}
            ({STOCK_ETAPA_LABEL[equipo.stockEtapa ?? 'LISTO']}
            {diasEnStock !== null && ` · ${diasEnStock === 0 ? 'ingresó hoy' : `hace ${diasEnStock} día${diasEnStock === 1 ? '' : 's'}`}`}).
            {' '}Usá <strong>Asignar</strong> para entregarlo a una oficina.
          </div>
        )}
        {equipo.paraDepositoDesde && (
          <div className={styles.reservaNotice}>
            <Archive size={15} />
            <span>
              <strong>Marcado para depósito</strong> desde el {new Date(equipo.paraDepositoDesde).toLocaleDateString('es-UY')}
              {equipo.paraDepositoMotivo && <> · {equipo.paraDepositoMotivo}</>}. Sigue en {equipo.oficina.nombre} hasta que se lleve desde <Link to="/deposito">Depósito</Link>.
            </span>
            <button type="button" className={styles.reservaRelease} onClick={handleUnmarkDeposit} disabled={depositMarkMutation.isPending}>
              Quitar marca
            </button>
          </div>
        )}
        {enStock && equipo.reservadoPara && (
          <div className={styles.reservaNotice}>
            <Bookmark size={15} />
            <span>
              Reservado para <strong>{equipo.reservadoPara.nombre}</strong>
              {equipo.reservadoDesde && ` desde el ${new Date(equipo.reservadoDesde).toLocaleDateString('es-UY')}`}
              {equipo.reservadoNota && <> · {equipo.reservadoNota}</>}
            </span>
            <button type="button" className={styles.reservaRelease} onClick={handleReleaseReservation} disabled={reservationMutation.isPending}>
              Liberar
            </button>
          </div>
        )}
        {estadoReal === 'NUEVO' && !enStock && !equipo.paraDepositoDesde && (
          <div className={styles.nuevoNotice}>
            Equipo nuevo en Mantenimiento. La <strong>SALIDA</strong> lo enviará a su oficina asignada.
          </div>
        )}
        {estadoReal === 'EN_DEPOSITO' && (
          <div className={styles.bajaNotice}>
            Equipo en Depósito (en desuso / descarte). Si se recuperó, usá <strong>Pasar a stock</strong>.
          </div>
        )}
        {estadoReal === 'PRESTADO' && (
          <div className={styles.prestamoNotice}>
            Equipo en préstamo. Gestioná la devolución desde la sección de Préstamos.
          </div>
        )}

        {/* Card: Licencias */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.cardHeaderBar} style={{ background: 'var(--color-primary)' }} />
            <h3 className={styles.cardTitle}>Licencias</h3>
            <button
              className={styles.cardAction}
              onClick={() => setLicenseModal(true)}
              title="Agregar licencia"
            >
              <Plus size={16} />
            </button>
          </div>
          <div className={styles.cardBody}>
            {!licensesData ? (
              <p className={styles.loadingText}>Cargando licencias...</p>
            ) : licensesData.data.length === 0 ? (
              <p className={styles.emptyText}>Sin licencias registradas</p>
            ) : (
              <ul className={styles.licenseList}>
                {licensesData.data.map((lic) => (
                  <li key={lic.id} className={styles.licenseItem}>
                    <div className={styles.licenseInfo}>
                      <div className={styles.licenseName}>
                        {lic.software}
                        {lic.version && <span className={styles.version}>v{lic.version}</span>}
                      </div>
                      {lic.sinExpiracion ? (
                        <div className={styles.licenseDate}>Perpetua</div>
                      ) : lic.fechaExpiracion ? (
                        <div className={styles.licenseDate}>
                          Vence: {new Date(lic.fechaExpiracion).toLocaleDateString('es-ES')}
                        </div>
                      ) : (
                        <div className={styles.licenseDate} style={{ color: 'var(--color-text-secondary)' }}>
                          Sin fecha
                        </div>
                      )}
                    </div>
                    <div className={styles.licenseStatus}>
                      <span
                        className={styles.badge}
                        style={{ backgroundColor: LICENSE_STATUS_COLOR[lic.estado!] }}
                      >
                        {LICENSE_STATUS_LABEL[lic.estado!]}
                      </span>
                      <button
                        className={styles.btnIcon}
                        onClick={() => handleDeleteLicense(lic.id)}
                        title="Eliminar"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Card: Historial */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.cardHeaderBar} style={{ background: 'var(--color-info)' }} />
            <h3 className={styles.cardTitle}>
              Historial de acciones
              {historial && <span className={styles.count}>{historial.length} registros</span>}
            </h3>
          </div>
          <div className={styles.cardBody}>
            {loadingHistory ? (
              <p className={styles.loadingText}>Cargando historial...</p>
            ) : historial && historial.length > 0 ? (
              <div className={styles.timeline}>
                {[...historial].sort((a, b) => {
                  const dateA = new Date(a.fecha).toDateString();
                  const dateB = new Date(b.fecha).toDateString();
                  if (dateA === dateB) {
                    if (a.accion === 'CREACION') return 1;
                    if (b.accion === 'CREACION') return -1;
                  }
                  return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
                }).map((entry, index, arr) => (
                  <div key={entry.id} className={styles.timelineItem}>
                    <div className={styles.timelineLine}>
                      <div className={styles.timelineDot} data-color={ACCION_COLOR[entry.accion] || 'neutral'} />
                      {index < arr.length - 1 && <div className={styles.timelineConnector} />}
                    </div>
                    <div className={styles.timelineContent}>
                      <div className={styles.timelineHeader}>
                        <span className={styles.timelineAccion} data-color={ACCION_COLOR[entry.accion] || 'neutral'}>
                          {ACCION_LABEL[entry.accion] || entry.accion}
                        </span>
                        <span className={styles.timelineFecha}>
                          {new Date(entry.fecha).toLocaleString('es-UY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className={styles.timelineMotivo}>{entry.motivo}</p>
                      {entry.comentario && <p className={styles.timelineComentario}>{entry.comentario}</p>}
                      {entry.ticket && (
                        <span className={styles.timelineTicketRow}>
                          <span className={styles.timelineTicket}><Ticket size={11} /> Ticket {entry.ticket}</span>
                          {entry.accion === 'ENVIO_SOPORTE' && (
                            <button type="button" className={styles.timelineTicketBtn} onClick={() => setCambioTicketId(entry.id)}>
                              Cambiar ticket
                            </button>
                          )}
                        </span>
                      )}
                      {!entry.ticket && entry.ticketPendiente && (
                        <span className={styles.timelineTicketRow}>
                          <span className={styles.timelineTicket} data-pending title="Se registró sin ticket: PROSEGUIT lo crea en Redmine"><Ticket size={11} /> Ticket pendiente</span>
                          {redmine?.enabled && (
                            <button
                              type="button"
                              className={styles.timelineTicketBtn}
                              disabled={redmineTicketMutation.isPending}
                              onClick={() => redmineTicketMutation.mutate(
                                { historialId: entry.id, equipoId },
                                {
                                  onSuccess: ({ ticket }) => toast.success(`Se creó el ticket ${ticket} en Redmine`),
                                  onError: (err) => toast.error(errorMessage(err, 'No se pudo crear el ticket en Redmine')),
                                },
                              )}
                            >
                              {redmineTicketMutation.isPending && redmineTicketMutation.variables?.historialId === entry.id ? 'Creando…' : 'Crear ticket ahora'}
                            </button>
                          )}
                          {entry.accion === 'ENVIO_SOPORTE' && (
                            <button type="button" className={styles.timelineTicketBtn} onClick={() => setCambioTicketId(entry.id)}>
                              Ya tiene ticket
                            </button>
                          )}
                        </span>
                      )}
                      {entry.metadata?.reemplazaA && (
                        <p className={styles.timelineComentario}>
                          Reemplazo del equipo <Link to={`/equipos/${entry.metadata.reemplazaA.id}`}>serie {entry.metadata.reemplazaA.serie}</Link>
                        </p>
                      )}
                      {entry.metadata?.cambios && <EditChanges cambios={entry.metadata.cambios} />}
                      {(entry.oficinaOrigen || entry.oficinaDestino) && (
                        <p className={styles.timelineUbicacion}>
                          {entry.oficinaOrigen && <span>{entry.oficinaOrigen.nombre}</span>}
                          {entry.oficinaOrigen && entry.oficinaDestino && <ArrowRightLeft size={10} />}
                          {entry.oficinaDestino && <span>{entry.oficinaDestino.nombre}</span>}
                        </p>
                      )}
                      <p className={styles.timelineTecnico}>por {entry.usuario.nombre}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.emptyText}>Sin historial registrado</p>
            )}
          </div>
        </div>
      </div>

      {cambioTicket && (
        <ChangeTicketDialog entrada={cambioTicket} enCurso={cambioTicket.id === llegada?.id} onClose={() => setCambioTicketId(null)} />
      )}

      {/* ── Modal de acción ──────────────────────────────────────────────── */}
      {action && cfg && (
        <div className={styles.overlay} onClick={closeAction}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.modalTitle}>{cfg.title}</h3>
            <p className={styles.modalEquipo}>
              Equipo: <strong>Serie {equipo.serie}</strong>
              {equipo.modelo && ` — ${equipo.modelo}`}
            </p>

            {actionError && <div className={styles.modalError}>{actionError}</div>}

            <form onSubmit={handleActionSubmit} className={styles.modalForm}>

              {/* Campos específicos por tipo */}
              {action.type === 'entrada' && maintenanceOffice && (
                <div className={styles.entradaInfo}>
                  El equipo ingresará temporalmente a <strong>{maintenanceOffice.fullPath}</strong>. Su oficina asignada seguirá siendo <strong>{equipo.oficinaAsignada.nombre}</strong>.
                </div>
              )}
              {action.type === 'entrada' && !maintenanceOffice && (
                <div className={styles.modalError}>
                  No se encontró la oficina de Mantenimiento configurada.
                </div>
              )}

              {action.type === 'salida' && (
                <div className={styles.entradaInfo}>
                  El equipo saldrá hacia su oficina asignada: <strong>{officePath(equipo.oficinaAsignada)}</strong>.
                </div>
              )}

              {action.type === 'asignar' && (
                <LocationCascadeSelect
                  required
                  excludeOfficeTypes={['MANTENIMIENTO', 'STOCK']}
                  value={{ ciudadId: action.ciudadId, edificioId: action.edificioId, seccionId: action.seccionId, oficinaId: action.oficinaId }}
                  onChange={(v) => setAction((p) => p ? { ...p, ...v, reemplazaA: '', ticket: p.reemplazaA ? '' : p.ticket } : p)}
                  onError={(msg) => setActionError(msg)}
                />
              )}

              {/* Reemplazo: la oficina destino tiene equipos en Mantenimiento; se entrega con el mismo ticket */}
              {action.type === 'asignar' && reemplazables && reemplazables.length > 0 && (
                <fieldset className={styles.ticketQuestion}>
                  <legend className={styles.label}>¿Reemplaza a un equipo de esta oficina que está en Mantenimiento?</legend>
                  <div className={styles.replacementList}>
                    {reemplazables.map((r) => (
                      <label key={r.equipoId} className={styles.ticketChoice} data-selected={action.reemplazaA === String(r.equipoId) || undefined}>
                        <input
                          type="radio"
                          name="reemplazaA"
                          checked={action.reemplazaA === String(r.equipoId)}
                          onChange={() => setAction((p) => p ? { ...p, reemplazaA: String(r.equipoId), ticket: r.ticket ?? '' } : p)}
                        />
                        <span>
                          {r.tipo} serie {r.serie} — {r.motivo}
                          <span className={styles.replacementTicket}>
                            {r.ticket ? `Ticket ${r.ticket}` : r.ticketPendiente ? 'Ticket pendiente' : 'Sin ticket'}
                          </span>
                        </span>
                      </label>
                    ))}
                    <label className={styles.ticketChoice} data-selected={!action.reemplazaA || undefined}>
                      <input
                        type="radio"
                        name="reemplazaA"
                        checked={!action.reemplazaA}
                        onChange={() => setAction((p) => p ? { ...p, reemplazaA: '', ticket: '' } : p)}
                      />
                      No es un reemplazo
                    </label>
                  </div>
                </fieldset>
              )}

              {action.type === 'reservar' && (
                <div className={styles.entradaInfo}>
                  El equipo sigue en <strong>Stock</strong>, pero queda marcado para esa oficina así nadie lo entrega a otra. La reserva se borra sola cuando se asigna.
                </div>
              )}
              {action.type === 'reservar' && (
                <LocationCascadeSelect
                  required
                  excludeOfficeTypes={['MANTENIMIENTO', 'STOCK', 'DEPOSITO']}
                  value={{ ciudadId: action.ciudadId, edificioId: action.edificioId, seccionId: action.seccionId, oficinaId: action.oficinaId }}
                  onChange={(v) => setAction((p) => p ? { ...p, ...v } : p)}
                  onError={(msg) => setActionError(msg)}
                />
              )}

              {action.type === 'transfer' && (
                <div className={styles.entradaInfo}>
                  Si el equipo sirve pero no vuelve a su oficina, elegí <strong>Stock disponible</strong>: con la SALIDA quedará disponible (a revisar).
                </div>
              )}
              {action.type === 'transfer' && (
                <LocationCascadeSelect
                  required
                  excludeOfficeTypes={['MANTENIMIENTO']}
                  value={{ ciudadId: action.ciudadId, edificioId: action.edificioId, seccionId: action.seccionId, oficinaId: action.oficinaId }}
                  onChange={(v) => setAction((p) => p ? { ...p, ...v } : p)}
                  onError={(msg) => setActionError(msg)}
                />
              )}

              {action.type === 'stock' && (
                <div className={styles.entradaInfo}>
                  El equipo pasará a <strong>Stock disponible</strong> y dejará de pertenecer a <strong>{equipo.oficinaAsignada.nombre}</strong>.
                  {' '}Quedará <strong>Disponible · A revisar</strong> hasta que alguien lo marque como listo (si nunca se asignó, sigue Nuevo y listo).
                </div>
              )}

              {action.type === 'marcarDeposito' && (
                <div className={styles.entradaInfo}>
                  El equipo <strong>no se mueve</strong>: queda en <strong>{equipo.oficina.nombre}</strong>, en la lista del próximo viaje. Pasa a Depósito cuando se llevan todos.
                </div>
              )}

              {action.type === 'deposito' && (
                <div className={styles.entradaInfo}>
                  El equipo pasará al <strong>Depósito</strong> (en desuso / descarte) y dejará de pertenecer a <strong>{equipo.oficinaAsignada.nombre}</strong>.
                  {' '}Si después se recupera, se vuelve con <strong>Pasar a stock</strong>.
                </div>
              )}

              {(action.type === 'stock' || action.type === 'listo' || action.type === 'deposito' || action.type === 'marcarDeposito') && (
                <div className={styles.field}>
                  <label className={styles.label}>Condición{action.type !== 'listo' ? ' (si ya la sabés)' : ''}</label>
                  <select name="condicion" value={action.condicion} onChange={handleActionChange} className={styles.select}>
                    {action.type !== 'listo' && <option value="">Sin definir todavía</option>}
                    {CONDICION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              )}

              {action.type === 'service' && (
                <div className={styles.field}>
                  <label className={styles.label}>Servicio externo *</label>
                  <select name="servicioId" value={action.servicioId} onChange={handleActionChange} className={styles.select}>
                    <option value="">Seleccioná...</option>
                    {servicios?.filter((s) => s.activo).map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                  </select>
                </div>
              )}

              {/* Diagnóstico opcional para retorno de servicio */}
              {cfg.showDiagnostico && (
                <div className={styles.field}>
                  <label className={styles.label}>Diagnóstico del servicio</label>
                  <textarea
                    name="diagnostico"
                    value={action.diagnostico}
                    onChange={handleActionChange}
                    className={styles.textarea}
                    rows={2}
                    placeholder="Qué repararon, qué partes cambiaron..."
                  />
                </div>
              )}

              {/* Motivo (siempre) */}
              <div className={styles.field}>
                <label className={styles.label}>{cfg.motiLabel}</label>
                <textarea
                  name="motivo"
                  value={action.motivo}
                  onChange={handleActionChange}
                  className={styles.textarea}
                  rows={3}
                  placeholder={cfg.placeholder}
                  required
                />
              </div>

              {/* Comentario y ticket opcionales */}
              <div className={styles.fieldRow}>
                <div className={styles.field}>
                  <label className={styles.label}>Comentario adicional</label>
                  <input
                    type="text"
                    name="comentario"
                    value={action.comentario}
                    onChange={handleActionChange}
                    className={styles.input}
                    placeholder="Observaciones opcionales..."
                  />
                </div>
                {action.type !== 'reservar' && action.type !== 'entrada' && (
                  <div className={styles.field}>
                    <label className={styles.label}>Nº de ticket</label>
                    <input
                      type="text"
                      name="ticket"
                      value={action.ticket}
                      onChange={handleActionChange}
                      className={styles.input}
                      placeholder={heredaTicket && entradaActual?.ticket ? `Vacío = ${entradaActual.ticket}` : 'Opcional'}
                      maxLength={50}
                    />
                  </div>
                )}
              </div>

              {/* ENTRADA: siempre se pregunta por el ticket. Sin ticket, lo crea el sistema de tickets */}
              {action.type === 'entrada' && (
                <fieldset className={styles.ticketQuestion}>
                  <legend className={styles.label}>¿Hay un ticket relacionado?</legend>
                  <div className={styles.ticketChoices}>
                    <label className={styles.ticketChoice} data-selected={action.tieneTicket === 'si' || undefined}>
                      <input type="radio" name="tieneTicket" value="si" checked={action.tieneTicket === 'si'} onChange={handleActionChange} />
                      Sí, tiene ticket
                    </label>
                    <label className={styles.ticketChoice} data-selected={action.tieneTicket === 'no' || undefined}>
                      <input type="radio" name="tieneTicket" value="no" checked={action.tieneTicket === 'no'} onChange={handleActionChange} />
                      No hay ticket
                    </label>
                  </div>
                  {action.tieneTicket === 'si' && (
                    <TicketPicker
                      value={action.ticket}
                      onChange={(ticket) => { setAction((p) => p ? { ...p, ticket } : p); setActionError(''); }}
                      autoFocus
                    />
                  )}
                  {action.tieneTicket === 'no' && (
                    <p className={styles.ticketHint}>
                      <Ticket size={13} /> {redmine?.enabled ? 'PROSEGUIT crea el ticket en Redmine al confirmar.' : 'Queda como ticket pendiente.'}
                    </p>
                  )}
                </fieldset>
              )}

              {comentario.visible && (
                <label className={styles.redmineCheck}>
                  <input
                    type="checkbox"
                    checked={action.comentarRedmine}
                    onChange={(e) => setAction((p) => p ? { ...p, comentarRedmine: e.target.checked } : p)}
                  />
                  <Ticket size={13} /> {comentario.label}
                </label>
              )}

              <div className={styles.modalActions}>
                <button type="button" className={styles.cancelBtn} onClick={closeAction}>Cancelar</button>
                <button
                  type="submit"
                  className={styles.confirmBtn}
                  data-variant={cfg.confirmVariant}
                  disabled={isPending}
                >
                  {isPending ? 'Procesando...' : cfg.confirmLabel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Lightbox ─────────────────────────────────────────────────────── */}
      {lightboxUrl && (
        <div className={styles.lightboxOverlay} onClick={() => setLightboxUrl(null)}>
          <button className={styles.lightboxClose} onClick={() => setLightboxUrl(null)} aria-label="Cerrar">
            <X size={20} />
          </button>
          <img
            src={lightboxUrl}
            className={styles.lightboxImg}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* ── Modal de licencia ──────────────────────────────────────────── */}
      {licenseModal && (
        <div className={styles.overlay} onClick={() => setLicenseModal(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.modalTitle}>Agregar licencia</h3>
            <p className={styles.modalEquipo}>
              Equipo: <strong>Serie {equipo.serie}</strong>
              {equipo.modelo && ` — ${equipo.modelo}`}
            </p>

            <form onSubmit={handleCreateLicense} className={styles.modalForm}>
              <div className={styles.field}>
                <label className={styles.label}>Software *</label>
                <input
                  type="text"
                  name="software"
                  value={licenseForm.software}
                  onChange={(e) => setLicenseForm((p) => ({ ...p, software: e.target.value }))}
                  placeholder="Ej: Windows 11, Office 365"
                  className={styles.input}
                  required
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Versión</label>
                <input
                  type="text"
                  name="version"
                  value={licenseForm.version}
                  onChange={(e) => setLicenseForm((p) => ({ ...p, version: e.target.value }))}
                  placeholder="Ej: 22H2, 2024"
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Fecha de expiración</label>
                <input
                  type="date"
                  name="fechaExpiracion"
                  value={licenseForm.fechaExpiracion}
                  onChange={(e) => setLicenseForm((p) => ({ ...p, fechaExpiracion: e.target.value }))}
                  className={styles.input}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => {
                    setLicenseModal(false);
                    setLicenseForm({
                      software: '',
                      version: '',
                      clave: '',
                      tipo: '',
                      proveedor: '',
                      precioCompra: '',
                      fechaCompra: '',
                      fechaExpiracion: '',
                      sinExpiracion: false,
                      observacion: '',
                    });
                  }}
                  className={styles.cancelBtn}
                >
                  Cancelar
                </button>
                <button type="submit" className={styles.confirmBtn} data-variant="primary" disabled={createLicenseMutation.isPending}>
                  Guardar licencia
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
