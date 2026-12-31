# PROSEGUIT v2

Sistema de Gestión de Inventario IT.
Reemplaza a "seguit v1" (PHP/MySQL).

---

## Stack

| Capa | Tecnología | Versión |
|------|-----------|---------|
| Monorepo | npm workspaces | — |
| Backend | Express + TypeScript | 5.2 / 5.9 |
| ORM | Prisma + adapter pg | 7.5 |
| Base de datos | PostgreSQL (Docker) | 17 |
| Auth | JWT (access 15m + refresh 7d) + bcryptjs | — |
| Validación | Zod (compartido front/back via `@proseguit/shared`) | 4.3 |
| Logging | Pino (pretty-print en dev, JSON en prod) | 10.x |
| Frontend | React + TypeScript + Vite | 19.2 / 5.9 / 8.0 |
| Routing | React Router | 7.13 |
| Estado servidor | TanStack Query | 5.94 |
| UI | CSS Modules + nesting nativo + custom properties. **NO Tailwind** | — |
| Íconos | Lucide React | — |
| Dev | Docker Compose (PostgreSQL en puerto **5433**) | — |

**Colores institucionales:** Teal `#00A79D` (primario), Navy `#003366` (secundario)

---

## Estado actual del proyecto (diciembre 2026 · v2.14.1)

> En producción: v2.14.1, **desplegada en la oficina el 31/12/2026** (desde v2.14.0, commit `440eb1f`; backup previo en `backups/20261231T130257Z-440eb1f/` del servidor). Sin migraciones ni cambios en `.env.production`; conteos iguales antes y después (110 oficinas, 79 secciones, 1489 equipos, 5079 historial, 49 préstamos).
> v2.14.0 se desplegó el 29/12/2026 (desde v2.13.0, commit `a486001`; backup previo en `backups/20261229T124002Z-a486001/` del servidor). Migración `20261229000000_para_deposito` aplicada, sin cambios en `.env.production`; conteos iguales antes y después (110 oficinas, 79 secciones, 1489 equipos, 5068 historial, 49 préstamos).
> v2.13.0 se desplegó el 29/12/2026 (desde v2.12.1, commit `a92b40e`; backup previo en `backups/20261229T103125Z-a92b40e/` del servidor). Sin migraciones ni cambios en `.env.production`; conteos iguales antes y después (110 oficinas, 79 secciones, 1488 equipos, 5060 historial, 49 préstamos). El contenedor trae los últimos 10 tickets del Redmine real.
> v2.12.1 se desplegó el 28/12/2026 (desde v2.12.0, commit `89ee58b`; backup previo en `backups/20261228T124506Z-89ee58b/` del servidor). Sin migraciones ni cambios en `.env.production`; conteos iguales antes y después (110 oficinas, 79 secciones, 1488 equipos, 5056 historial, 49 préstamos). Redmine sigue activo (200).
> v2.12.0 se desplegó el 22/12/2026 (desde v2.11.1, commit `56c48b3`; backup previo en `backups/20261222T103728Z-56c48b3/` del servidor). Sin migraciones ni cambios en `.env.production`; conteos iguales antes y después (110 oficinas, 79 secciones, 1487 equipos, 5039 historial, 49 préstamos). Redmine sigue activo (200).
> v2.11.1 se desplegó el 21/12/2026 (desde v2.11.0, commit `24df3a6`; backup previo en `backups/20261221T135019Z-24df3a6/` del servidor). Sin migraciones ni cambios en `.env.production`; conteos iguales antes y después, 0 entradas pendientes de ticket. El contenedor lee los estados de Redmine (cerrados: 5 Cerrada y 6 Rechazada).
> v2.11.0 se desplegó el 21/12/2026 (desde v2.10.0, commit `e653481`; backup previo en `backups/20261221T130624Z-e653481/` del servidor). Sin migraciones; conteos iguales antes y después (109 oficinas, 78 secciones, 1486 equipos, 5032 historial, 49 préstamos). Redmine activado (`REDMINE_URL=http://10.20.10.191`, API key del usuario PROSEGUIT de Redmine y `APP_PUBLIC_URL=http://10.20.10.91` en `.env.production`): el contenedor llega a Redmine con 200. Rige desde ese día: la única entrada pendiente anterior (id 9508, serie 2215, "Ingreso de prueba") se sacó de pendientes antes de activar, para no crearle ticket.
> v2.10.0 se desplegó el 18/12/2026 (desde v2.9.0, commit `18be617`; backup previo en `backups/20261218T144338Z-18be617/` del servidor). Migración `20261218000000_ticket_pendiente` aplicada; conteos iguales antes y después (109 oficinas, 78 secciones, 1486 equipos, 5031 historial, 49 préstamos). `INTEGRATION_API_KEY` configurada en `.env.production`: la API de integración responde 200 con clave y 401 sin ella. La clave se le pasa a Julián por canal privado.
> v2.9.0 se desplegó el 15/12/2026 (desde v2.8.1, commit `a956ed5`; backup previo en `backups/20261215T142128Z-a956ed5/` del servidor). Sin migraciones; conteos iguales antes y después (110 oficinas, 78 secciones, 1485 equipos, 5027 historial, 49 préstamos).
> v2.8.1 se desplegó el 15/12/2026 (desde v2.8.0, commit `3488088`; backup previo en `backups/20261215T120019Z-3488088/` del servidor). Sin migraciones; conteos iguales antes y después (110 oficinas, 8 secciones, 1485 equipos, 5027 historial, 49 préstamos).
> v2.8.0 se desplegó el 15/12/2026 (desde v2.7.0, commit `362a6ff`; backup previo en `backups/20261215T113636Z-362a6ff/` del servidor). La migración creó un edificio "General" por ciudad (Agraciada, Cardona, Mercedes) con las 7 secciones; conteos de oficinas (110), equipos (1485), historial (5027) y préstamos (49) idénticos antes y después.
> v2.7.0 (commit `3762dea`, botón "Mandar a depósito") ya estaba en producción, verificada el 15/12/2026.
> v2.6.0 se desplegó el 09/12/2026 (desde v2.5.0, commit `4b2dd4c`; backup previo en `backups/20261209T110402Z-4b2dd4c/` del servidor). El índice `prestamo_equipo_activo_key` quedó creado.
> Pendiente: ubicar las oficinas en su edificio y sección reales. Se hace a mano desde la pantalla de Ubicaciones (decisión de Ramiro); el script `reorganizar-ubicaciones` queda disponible pero no se usa.

### ✅ Completado (diciembre 31) — v2.14.1

- **Depósito sin comentario por defecto** — en la ficha, la casilla `comentarRedmine` arranca desmarcada en `marcarDeposito` y `deposito` (`openAction` en `EquipmentDetailPage`): el reemplazo ya se entregó y el ticket suele estar cerrado. Se puede tildar a mano; el backend no cambia

### ✅ Completado (diciembre 29) — v2.14.0

- **Marcar para depósito** — los equipos se llevan al Depósito de a muchos, así que la ficha ofrece "Marcar para depósito" (`POST /equipment/:id/deposit-mark`, `DELETE` para quitarla) y no mueve nada: guarda `Equipo.paraDepositoDesde` / `paraDepositoMotivo` y registra `CAMBIO_ESTADO` con `metadata.paraDeposito`, **sin oficina destino** (si la tuviera, `ticketDeEntradaActual` la tomaría como llegada). La página `/deposito` (`DepositPage`) lista los marcados (`GET /equipment/deposit-queue`) y los lleva juntos (`POST /equipment/deposit-queue/send` `{ids, comentario?}` → `{enviados, omitidos}`, una transacción por equipo) con el motivo y ticket de la marca
- **Cambiar el ticket de una ENTRADA** — `PATCH /history/:id/ticket` `{ticket, comentario?, comentarRedmine?}` → `changeEntradaTicket` (`history/change-ticket.service.ts`): cambia la ENTRADA, los registros de ese paso por Mantenimiento con el ticket viejo y la ASIGNACION del reemplazo, y deja un registro EDICION con `metadata.cambioTicket` (sin oficina destino). Comenta en el nuevo (`cambioTicket`, repite los movimientos desde la ENTRADA) sólo si el equipo sigue en Mantenimiento por esa ENTRADA; el viejo no se toca en Redmine. Diálogo: `components/ChangeTicketDialog.tsx`
- Marcado: `rechazarSiVaADeposito` bloquea SALIDA, cambio de asignada, asignar, service, pasar a stock, etapa y reserva (y préstamos); la ENTRADA sí se permite y conserva la marca. No cuenta en `/stock` ni en `enStock` del dashboard. En Redmine se comenta al marcar (`marcaDeposito`), no en el traslado, para no tocar tickets ya cerrados

### ✅ Completado (diciembre 29) — v2.13.0

- **Elegir el ticket de una lista** — con "Sí, tiene ticket" (ENTRADA y alta *Vino a reparar*), `components/TicketPicker.tsx` muestra los últimos 10 tickets del proyecto de Redmine (todos los estados, por id descendente) y al elegir uno completa el número. `GET /history/redmine/recent-tickets` → `listRecentTickets` (503 sin Redmine, 502 si falla: queda sólo el campo). Sin caché: se piden cada vez que se abre

### ✅ Completado (diciembre 28) — v2.12.1

- **Sesión compartida entre pestañas** — cada renovación anula el refresh token anterior, y una pestaña con el token viejo en memoria cerraba la sesión. `api-client.ts` toma de `localStorage` la última sesión guardada antes de renovar (`syncFromStorage`) y, si el servidor la rechaza, espera hasta 1,5 s por si otra pestaña renovó a la vez. Sólo un rechazo (400/401/404) manda al login; red caída o 5xx no. Si en otra pestaña entró otro usuario, recarga. No usa `navigator.locks`: producción va por `http://` y ahí no existe

### ✅ Completado (diciembre 22) — v2.12.0

- **Alta de un equipo que vino a reparar** — el formulario de nuevo equipo pregunta "¿Cómo llega el equipo?": *Equipo nuevo* (a Stock, como siempre) o *Vino a reparar* (ya en uso, sin código). Con la segunda, pide la oficina a la que pertenece, el motivo y la pregunta del ticket de la ENTRADA. `POST /equipment` con `reparacion` (`reparacionAltaSchema` / `createEquipmentRequestSchema` en shared) → `createEquipmentForRepair`: EN_REPARACION en Mantenimiento, asignada = esa oficina, CREACION en la oficina + ENVIO_SOPORTE con `metadata.estadoAnterior = 'ACTIVO'` (la SALIDA registra RETORNO_SOPORTE). Sin ticket, el controller lo crea en Redmine como en cualquier ENTRADA. Antes un equipo así se daba de alta en Stock y al asignarle oficina salía directo, sin pasar por Mantenimiento

### ✅ Completado (diciembre 21) — v2.11.1

- **Tickets cerrados** — `commentOnLatestMovement` lee el estado del ticket (`getIssue` + `getClosedStatusIds`, que se pide una vez). Cerrado + equipo en Mantenimiento (`SIGUE_EN_MANTENIMIENTO`: entrada, service, cambio de asignada) → lo reabre en `REDMINE_REOPEN_STATUS_ID` (2, En curso) y queda abierto. Cerrado + trabajo terminado (salida, stock, depósito, asignación) → comenta y lo pasa a `REDMINE_RESOLVED_STATUS_ID` (3, Resuelta); si el flujo no deja ir directo de cerrado a Resuelta, lo reabre y después lo resuelve. PROSEGUIT nunca cierra tickets: el usuario PROSEGUIT de Redmine puede reabrir, comentar y resolver, pero no cerrar (lo configuró Mathius, admin de Redmine). `redmineComentario.ticketCerrado`: `reabierto` | `resuelto` | `quedoAbierto` | `sinPermiso`

### ✅ Completado (diciembre 21) — v2.11.0

- **Tickets en Redmine desde PROSEGUIT** — cambio de plan: no hay programa de Julián. Al confirmar una ENTRADA con "No hay ticket", el controller llama a `createTicketForLatestEntrada` (`modules/redmine/redmine.service.ts`), que crea el issue con la API REST de Redmine (`redmine.client.ts`, encabezado `X-Redmine-API-Key` del usuario de Redmine propio de PROSEGUIT) y guarda el número con `setTicket(..., 'redmine')` (`metadata.ticketPorRedmine`). La respuesta trae `redmineTicket` (número o null)
- **Nunca bloquea la ENTRADA**: si Redmine falla queda `ticketPendiente`; `startRedmineRetryLoop` (en `index.ts`) reintenta los pendientes cada 10 min (lote de 20, más viejos primero, corta si Redmine no responde) y la ficha tiene el botón "Crear ticket ahora" (`POST /history/:id/redmine-ticket`). Sin duplicados: el asunto lleva `[PROSEGUIT E<historialId>]` y antes de crear se busca esa marca; dos pedidos simultáneos comparten el mismo intento
- **Un ticket por paso por Mantenimiento**: `ticketDeEntradaActual` (equipment.service) busca el registro que trajo al equipo a su ubicación actual (`oficinaDestinoId = oficinaId`); si es la ENTRADA, SALIDA, envío/retorno de service, cambio de asignada y pase a Stock/Depósito heredan su ticket cuando no se escribe otro. En el controller, `conRedmine` verifica que un ticket escrito exista en Redmine (`assertTicketExists`, 400 si no), crea antes el pendiente de la ENTRADA (`ensureTicketForCurrentEntrada`) y, con `comentarRedmine: true`, comenta (`commentOnLatestMovement`; respuesta `redmineComentario: {ticket, ok}`). Sólo tickets numéricos (los "HD-..." viejos no son de Redmine)
- **Reemplazo**: asignar desde Stock acepta `reemplazaEquipoId` (equipo de esa oficina en Mantenimiento) → `metadata.reemplazaA {id, serie}`; la ficha lo ofrece con `GET /equipment/maintenance-tickets?oficinaId=`
- Redmine real: `http://10.20.10.191`, proyecto `soporte-informatico` (id 1), tipo 3 Soporte, estado 1 Nueva, prioridad 2 Normal, sin asignar, sin campos personalizados. Configuración en `REDMINE_*` y `APP_PUBLIC_URL` (`config/env.ts`); sin URL o clave queda apagado. **En desarrollo no poner la URL real**: crea tickets de verdad

### ✅ Completado (diciembre 18) — v2.10.0

- **ENTRADA con ticket** — el diálogo de ENTRADA pregunta "¿Hay un ticket relacionado?" (respuesta obligatoria). "Sí" guarda el número en `historial.ticket`; "No hay ticket" manda `sinTicket: true` y deja `historial.ticketPendiente = true` (badge "Ticket pendiente" en el timeline). El backend valida con `entradaSchema` (shared): ticket **o** `sinTicket`, no ambos ni ninguno → 400
- **API de integración** (`modules/integration/`, `/api/v1/integration`) para el programa de Julián que conecta Redmine. Autenticación con `X-Api-Key` = `INTEGRATION_API_KEY` (`middleware/integration-key.ts`; sin clave → 503, clave mala → 401), no con usuarios ni JWT. `GET pending-tickets`, `PUT history/:id/ticket {ticket}` (idempotente; 409 si ya tiene otro número), `GET equipment/:serie`, `GET tickets/:ticket` (exacto). Guía para Julián: `docs/INTEGRACION_TICKETS.md`

### ✅ Completado (diciembre 15) — v2.9.0

- **Unificar oficinas** — botón "Unificar con…" en cada oficina de Ubicaciones (admin). Pasa a la oficina que queda todo lo que apunta a la otra (equipos ubicados y asignados, reservas, historial, préstamos, funcionarios, usuarios, entregas de insumos), la borra y deja el registro en `movimiento_ubicacion` (entidad OFICINA, motivo "Unificada con «X»"). Una sola transacción; sólo oficinas OFICINA/SOPORTE. `GET /locations/offices/:id/merge-preview` y `POST /locations/offices/:id/merge` `{destinoId, motivo?}`. Diálogo en `components/locations/MergeOfficeDialog.tsx`

### ✅ Completado (diciembre 15) — v2.8.1

- Ubicaciones ordena cada columna por cantidad (ciudades por edificios, edificios por secciones, secciones por oficinas, oficinas por equipos; desempata por equipos y nombre). El árbol (`GET /locations/tree`) trae `_count` de equipos por oficina
- `api-client.ts` acepta respuestas vacías (204): antes los borrados mostraban "Unexpected end of JSON input" aunque se hubieran hecho

### ✅ Completado (diciembre 15) — v2.8.0

- **Edificio (lugar físico)** entre Ciudad y Sección: `Ciudad › Edificio › Sección › Oficina` (ej. `Mercedes › Intendencia › Hacienda › Dirección de Hacienda`). Modelo `Edificio` (`@@unique([nombre, ciudadId])`); `Seccion` cuelga de `edificioId` (ya no tiene `ciudadId`). La migración `20261215000000_add_edificio` crea un edificio "General" por ciudad y le pasa todas las secciones, sin tocar oficinas
- Ubicaciones con 4 columnas (arrastrar sección → edificio la mueve; arrastrar oficina → sección), "Mover oficina" con ciudad/edificio/sección destino, CRUD `/locations/buildings`, filtro `edificioId` en `/equipment` y columna Edificio en el CSV. `movimiento_ubicacion` guarda también el edificio de origen y destino, y ahora registra el movimiento de secciones
- Script `reorganizar-ubicaciones`: exporta una planilla con todas las oficinas, se completa en Excel (nuevo edificio / sección / nombre) y se aplica con vista previa, `--apply` y `--limpiar-vacios`, todo en una transacción
> v2.5.0 se desplegó el mismo día (commit `85cf7fb`, backup `backups/20261209T102901Z-85cf7fb/`). Tras ese deploy se aplicó `reparar-datos --apply --prestamos --textos` (5 préstamos duplicados cerrados, 62 textos corregidos), `limpiar-fotos --apply`, y quedó `scripts/backup.sh` en el cron del servidor (todos los días a las 02:30).

### ✅ Completado (diciembre 9) — v2.7.0

- **Mandar a depósito** — botón en la ficha (desde una oficina, Mantenimiento o Stock) que manda el equipo directo al Depósito (en desuso / descarte), sin ENTRADA → cambiar asignada → SALIDA. `POST /equipment/:id/send-to-deposit`. Depósito pasa a ser oficina única del sistema, como Mantenimiento y Stock

### ✅ Completado (diciembre 9) — v2.6.0

- **Cierre diario de sesiones** — access y refresh token vencen como máximo a la próxima medianoche de Uruguay (`issueTokens` en `auth.service.ts`, `nextMidnightUy` / `startOfTodayUy` en `utils/day-range.ts`), y el refresh rechaza tokens creados antes de la última. Sin cron ni proceso programado. El frontend redirige a `/login?sesion=vencida`, que muestra el aviso
- **Índice único de préstamos activos** — `20261209000000_prestamo_activo_unico`

### ✅ Completado (diciembre 8) — v2.5.0, auditoría en cuatro rondas

- **Ronda 1 — fotos, seguridad, licencias y errores**: `location ^~ /uploads/` en nginx, fotos verificadas por contenido y servidas con nosniff + CSP sandbox, filtro de estado de licencias en la consulta, sesiones cortadas al desactivar o cambiar rol, filtros de fecha en hora de Uruguay, errores de Prisma mapeados a 400/404/409
- **Ronda 2 — concurrencia y datos**: acciones de equipo bajo `pg_advisory_xact_lock` por equipo, edición con diff (antes → después) en el historial, script `reparar-datos`
- **Ronda 3 — velocidad del técnico**: `AdminRoute` y menú por rol (técnicos ven "Mi usuario"), búsqueda global Ctrl+K (`CommandPalette`), diálogos propios (`lib/feedback.tsx`: `useConfirm`, `useNotice`, `useToast`), filas como links (`useRowLink`), ticket en acciones, reserva de equipos en Stock
- **Ronda 4 — préstamos, reportes y alertas**: devolución prevista y filtro Vencidos en préstamos, nombre del funcionario por ficha, exportación CSV (`utils/csv.ts`, `ExportButton`), alertas en el dashboard con contador en el menú (`alerts.service.ts`), stock mínimo de insumos, hoja de entrega `/equipos/:id/hoja`, límite de 20 fotos por equipo, scripts `limpiar-fotos` y `scripts/backup.sh`, cambio de contraseña que cierra las otras sesiones

### ✅ Completado (noviembre 17) — v2.4.0, pedido de stock del director

- **Control de stock de equipos** (fase 1) — oficina única "Stock disponible" (tipo `STOCK`), estado derivado `DISPONIBLE`, etapas *A revisar* / *Listo*, días en stock, página `/stock` agrupada por tipo. Las altas nuevas se crean directo en Stock. `DEPOSITO` pasa a significar descarte
- **Pasar a stock y condición** (fase 2) — botón en la ficha desde una oficina, Mantenimiento o Depósito; campo `condicion` (Bueno / Con detalles / Solo para repuestos) con filtro y columnas Origen/Condición en `/stock`
- **Insumos** (fase 3) — catálogo abierto por categorías para lo que no tiene número de serie (cables, pilas, periféricos…), stock por cantidad con ingresos, entregas (a oficina/persona/equipo) y ajustes por conteo; registro global de movimientos. Páginas `/insumos` y `/insumos/:id`
- **Script `pasar-nuevos-a-stock`** — pasa a Stock los equipos NUEVO que esperaban en Mantenimiento (ver "Ciclo de vida y Stock")

### ✅ Completado (septiembre 21)

- **Registro de accesos** — Tabla `registro_acceso` separada del historial de equipos. Registra login OK, contraseña incorrecta, ficha inexistente, usuario inactivo, bloqueo, logout, cambio y reset de contraseña, y cierre de sesiones, con IP (`X-Real-IP` de nginx) y user-agent. Página `/accesos` (solo admin) con resumen de 24 h y filtros. `recordAccess()` nunca rompe la operación que registra
- **Bloqueo por intentos fallidos** — 5 contraseñas incorrectas en 15 min bloquean la ficha (HTTP 429). Se desbloquea sola al salir de la ventana, o al instante con un reset de contraseña. Constantes en `access-log.service.ts`
- **Último acceso y cerrar sesiones** — `usuario.ultimo_acceso` visible en `UsersPage`; botón admin "Cerrar sesiones" que borra los refresh tokens (el access token sigue vivo hasta 15 min)

### ✅ Completado (abril 17)

- **Impresión de etiquetas de equipos** — Nueva página `/etiquetas` que reemplaza al Excel `Codigos Pre Impresos - 33 Etiquetas.ods`. Imprime el número en Arial grande (opcionalmente entre asteriscos, como venía saliendo del .ods) sobre una grilla A4 uniforme de 3 × 11 = 33 etiquetas de 63,5 × 25,4 mm. Rango correlativo arrancando en `max(serie)+1`, opción de empezar en una etiqueta intermedia para reusar hojas a medio despegar, y calibración de offset X/Y guardada en `localStorage`. **Sin código de barras ni QR**: no hay lector de barras, y los celulares no están en la misma red que el servidor
- **Auto-fill modelo desde plantilla** — Al seleccionar una plantilla en el formulario de equipo (individual o masivo), el campo Modelo se rellena automáticamente con el nombre de la plantilla; el usuario puede editarlo libremente después
- **Carga masiva de equipos** — Nueva página `/equipos/lote` accesible desde botón en EquipmentListPage. Campos compartidos (tipo, plantilla, ubicación, fechas, etc.) + tabla por fila con serie editable, matrícula, MAC e IP. Genera N filas desde max(serie)+1, validación de duplicados client-side, envío secuencial con abort en primer error
- **Fix reset password** — `UsersPage` ahora muestra la contraseña temporal real devuelta por el backend al hacer reset, en lugar del mensaje desactualizado "la nueva contraseña es la ficha"
- **Equipment Templates Integration** — Validación de templateId, selector dropdown en formulario de equipos, reference card con datos de plantilla, invalidación de caché `['equipment']`
- **TemplatesPage Mejorada** — Edit functionality con ícono Pencil, editor dinámico de pares clave-valor para specs, ModalMode pattern (create/editar), validación de claves duplicadas

### ✅ Backend — 14 módulos

| Módulo | Endpoints principales |
|--------|----------------------|
| `auth` | POST login, refresh, logout |
| `equipment` | GET list/detail/stock, GET maintenance-tickets (reemplazos), GET export y stock/export (CSV), POST crear, PUT editar, POST transfer/send-to-support/exit/send-to-stock/send-to-deposit/send-to-service/return-from-service, PATCH stock-stage/stock-reservation, POST/DELETE deposit-mark, GET deposit-queue, POST deposit-queue/send |
| `locations` | GET tree (Ciudad › Edificio › Sección › Oficina), POST/PUT/DELETE cities/buildings/sections/offices, PATCH sections/:id/move (a otro edificio), GET offices/:id/move-preview, PATCH offices/:id/move, GET offices/:id/merge-preview, POST offices/:id/merge (unificar) |
| `dashboard` | GET stats, GET recent-activity, GET alerts |
| `history` | GET list (paginado + filtros), GET by equipoId, GET export (CSV), GET redmine (activo?), GET redmine/recent-tickets (últimos 10), POST :id/redmine-ticket, PATCH :id/ticket |
| `loans` | GET list (filtro vencidos), GET export (CSV), GET funcionarios/:ficha, POST crear (devolución prevista), POST return |
| `licenses` | GET list/summary/detail, POST crear, PUT editar, DELETE (con estado derivado) |
| `model-templates` | CRUD completo (admin only) |
| `equipment-types` | CRUD de tipos de equipo (escritura admin only, no borra tipos en uso) |
| `service-providers` | CRUD completo (admin only) |
| `users` | CRUD + reset-password + change-password + revoke-sessions |
| `access-log` | GET list (paginado + filtros), GET summary (admin only) |
| `integration` | Sólo con `X-Api-Key` (sistema de tickets): GET pending-tickets, PUT history/:id/ticket, GET equipment/:serie, GET tickets/:ticket |
| `supplies` | GET/POST/PUT categories, GET list/detail, POST crear, PUT editar (incl. baja), POST :id/movements (INGRESO/ENTREGA/AJUSTE), GET movements (registro global), GET export (CSV) |

### ✅ Frontend — 22 rutas (20 páginas)

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/login` | LoginPage | Card centrada, gradiente navy, animación de entrada |
| `/cambiar-password` | ChangePasswordPage | Forzado en primer login |
| `/` | DashboardPage | Stats cards + actividad reciente clickeable |
| `/equipos` | EquipmentListPage | Tabla con búsqueda debounced, filtros en cascada, columnas ordenables, paginación con ventana de páginas |
| `/equipos/nuevo` | EquipmentFormPage | Formulario con plantillas de modelos |
| `/equipos/:id` | EquipmentDetailPage | Ficha + acciones + timeline + sección licencias |
| `/equipos/:id/editar` | EquipmentFormPage | Edición |
| `/equipos/:id/hoja` | EquipmentSheetPage | Hoja de entrega imprimible (A4) con datos del equipo y firmas |
| `/equipos/lote` | BulkEquipmentPage | Carga masiva: campos compartidos + tabla por equipo con series correlativas |
| `/stock` | StockPage | Equipos disponibles por tipo, etapas A revisar / Listo, días en stock |
| `/deposito` | DepositPage | Equipos marcados para depósito y botón para llevarlos todos juntos |
| `/insumos` | SuppliesPage | Insumos por categoría (búsqueda, plegables, ingreso/entrega rápida) + pestaña Movimientos |
| `/insumos/:id` | SupplyDetailPage | Stock del insumo, ingreso/entrega/ajuste, editar, baja, movimientos |
| `/prestamos` | LoansPage | Lista + nuevo préstamo por serie |
| `/licencias` | LicensesPage | Resumen por software + tabla filtrable, estado derivado |
| `/ubicaciones` | LocationsPage | Columnas Ciudad›Edificio›Sección›Oficina + panel de equipos |
| `/historial` | HistoryPage | Historial global con filtros y badges |
| `/etiquetas` | LabelsPage | Impresión de etiquetas numeradas en hojas A4 de 33 |
| `/plantillas` | TemplatesPage | CRUD plantillas de modelos (admin) |
| `/tipos-equipo` | EquipmentTypesPage | Tipos de equipo: crear, renombrar, eliminar si no están en uso (admin) |
| `/usuarios` | UsersPage | CRUD usuarios (admin), último acceso, cerrar sesiones |
| `/accesos` | AccessLogPage | Registro de accesos y seguridad (admin) |

### ✅ Características implementadas
- Auth completa con JWT access + refresh tokens con **rotación automática** (cada refresh emite un nuevo refresh token, invalidando el anterior). **Todas las sesiones vencen a las 00:00** (hora de Uruguay): cada día queda un login en el registro de accesos
- Página de cambio de contraseña (`/cambiar-password`) — **redirige forzosamente** si `forcePasswordChange` es true (ProtectedRoute lo intercepta)
- Acciones de equipos: ENTRADA (a Mantenimiento), SALIDA (vuelve a su oficina asignada), cambiar oficina / asignar desde Stock, pasar a stock, mandar a depósito (descarte), enviar y retornar de servicio externo, préstamo. No hay "baja": el descarte es **Marcar para depósito** y llevarlos juntos desde `/deposito`
- Historial completo de cada acción con motivo, ubicación origen/destino, técnico y fecha
- Préstamos: crear por número de serie, registrar devolución
- **Licencias de software**: gestión por equipo con estado derivado (VIGENTE, POR_VENCER, VENCIDA), búsqueda, filtros, resumen por software
- Árbol de ubicaciones de 4 niveles (Ciudad › Edificio › Sección › Oficina) con CRUD. Edificio = lugar físico (Intendencia, Corralón…)
- Panel lateral en ubicaciones que muestra equipos de la oficina seleccionada
- Sidebar con íconos Lucide, gradiente navy, footer fijo con usuario
- Header sticky con nombre del usuario logueado y breadcrumb para subrutas
- Dashboard con saludo personalizado según hora del día
- Script de migración desde seguit v1 (`backend/prisma/migrate-v1.ts`)
- **Estado de equipo derivado del tipo de oficina** — no del campo DB (ver "Regla técnica")
- **EquipmentListPage**: búsqueda debounced, filtros en cascada (ciudad→edificio→sección→oficina), chips de filtros activos, columnas ordenables (serie/tipo/modelo), paginación con ventana ±5, selector de página arriba y abajo, scroll preservado al paginar
- **Estado NUEVO**: equipo recién ingresado. Al crear un equipo queda en NUEVO dentro del Stock (disponible). Al asignarlo a una oficina pasa a ACTIVO. Ver sección "Ciclo de vida y Stock" más abajo.
- **Control de stock** (`/stock`): equipos disponibles agrupados por tipo, etapas "A revisar" / "Listo", días en stock y garantía restante. Marcar como listo desde la tabla o la ficha.
- **Formulario nuevo equipo**: pre-rellena el próximo número de serie (max+1) y pre-selecciona tipo "PC - Torre". No pide ubicación: siempre se crea en Stock.
- **Dashboard en tiempo real**: todas las mutaciones de equipo invalidan `['dashboard']` via TanStack Query prefix matching, actualizando contadores y actividad reciente sin recargar la página
- **Sección de licencias en ficha de equipo**: lista licencias del equipo con botón para agregar nuevas licencias rápidamente
- **Carga masiva de equipos** (`/equipos/lote`): botón desde EquipmentListPage, campos compartidos para todos los equipos del lote, tabla editable con serie/matrícula/MAC/IP por fila, generación automática desde max(serie)+1, validación client-side de duplicados, envío secuencial con abort en primer error, invalidación de `['equipment']` y `['dashboard']`

---

## Comandos

```bash
# Entorno de desarrollo
npm run dev              # Inicia backend (:3001) + frontend (:5173) simultáneamente
npm run db:up            # Levanta PostgreSQL en Docker (puerto 5433)
npm run db:down          # Detiene PostgreSQL
npm run db:migrate       # Prisma migrate dev (aplica cambios al schema)
npm run db:studio        # Abre Prisma Studio (explorador visual de BD)
npm run db:seed          # Seed: crea usuarios admin (9999) y técnico (7844)

# Tests
npm test                 # 312 tests unitarios del backend (no requiere DB)
cd backend && npm run test:integration  # 73 tests de integración (base temporal; requiere npm run db:up)
npm run release:check    # Versiones + build + unitarios + integración (antes de cada release)
cd backend && npm run test:watch  # Modo watch durante desarrollo

# Migración de datos desde seguit v1 (ver sección completa abajo)
npm run migrate:v1   # Un solo comando: extrae JSON + repara DB + aplica migraciones + importa

# Individual (si concurrently falla)
npm run dev:backend      # Solo backend
npm run dev:frontend     # Solo frontend
```

---

## Migración de datos desde seguit v1

**Cuándo hacer esto:** cuando se trae un dump SQL actualizado de seguit v1 con nuevos equipos.

### Prerrequisitos
- Docker Desktop corriendo
- `db_seguit1.sql` colocado en la **raíz del proyecto** (`PROSEGUIT/`)

### Un solo comando

```bash
npm run db:up      # Solo si la DB no está corriendo
npm run migrate:v1 # Hace todo: extrae JSON + repara DB + aplica migraciones + importa datos
```

### Qué hace `npm run migrate:v1`

1. **`node extract_data.js`** — lee `db_seguit1.sql` y genera `export_datos_v1.json`
2. **Pre-flight checks** (dentro de `migrate-v1.ts`):
   - Verifica que `export_datos_v1.json` existe — falla con mensaje claro si no
   - Verifica conexión a la DB — falla con `npm run db:up` si no responde
   - Detecta y repara migración incompleta `estado_equipo_old` automáticamente si existe
   - Corre `prisma migrate deploy` para aplicar migraciones pendientes
   - Regenera el Prisma Client
3. **Importación de datos:**
   - Limpia datos existentes (historial, préstamos, equipos, tipos, servicios, oficinas v1)
   - Migra ubicaciones → Oficinas bajo `Mercedes > General`
   - Migra 35 tipos de equipo
   - Migra usuarios (password temporal = ficha, forcePasswordChange = true, excepto admin 9999)
   - Migra funcionarios, servicios externos
   - Migra equipos con estado ACTIVO
   - Migra historial mapeando texto libre a acciones: "propietario" → `ASIGNACION`, "se cambio la ubicacion" → `TRANSFERENCIA`, "se ingreso" → `RETORNO_SOPORTE`, "se envio a service" → `ENVIO_SERVICIO_EXTERNO`, "se creo" → `CREACION`
   - Migra préstamos (`fec_dev = '1900-01-01'` = préstamo activo)

### Advertencias importantes
- ⚠️ El script **borra datos existentes** antes de migrar — no correr sobre datos de producción con cambios nuevos
- Los equipos con `serie` duplicada se omiten (skipped) sin error fatal
- Se puede volver a correr el script sin problema si falla a mitad (la limpieza inicial lo resetea)
- Los warns que aparecen en consola son normales — son registros de historial con datos incompletos

### Si el script tira errores
- `ERROR: export_datos_v1.json no encontrado` → `db_seguit1.sql` no está en la raíz del proyecto
- `ERROR: No se puede conectar a la base de datos` → correr `npm run db:up` primero
- `ERROR: prisma migrate deploy falló` → revisar `cd backend && npx prisma migrate status`
- `P2002 Unique constraint` en tipos/ubicaciones → normal, son upserts, no es un error real

---

## Convenciones de código

- **CSS**: Módulos CSS con nesting nativo y custom properties. NO Tailwind, NO styled-components
- **Ancho de páginas**: páginas de listado (tabla) = sin `max-width`, ocupan todo el ancho del `.content`. Páginas de formulario/detalle = `max-width` centrado (ej: 800px form, 1200px detail). Nunca poner `max-width` en páginas de listado.
- **Estado de equipo**: nunca leer el campo `estado` de DB para mostrar en UI (puede estar desactualizado). Siempre usar `resolveEstado(eq.estado, eq.oficina.tipo)` de `frontend/src/lib/equipment-status.ts`. Backend y frontend derivan el estado del campo `tipo` de la oficina (nunca del nombre).
- **Ordenamiento en listado**: el backend acepta `sortBy` (`serie`|`modelo`|`tipo`) y `sortDir` (`asc`|`desc`) como query params. Al cambiar filtros se resetea el orden.
- **Íconos**: Lucide React (`import { Monitor, MapPin, ... } from 'lucide-react'`)
- **React 19**: usar `use(AuthContext)` en vez de `useContext()`, `<Context value={}>` sin `.Provider`
- **Prisma 7**: requiere adapter (`@prisma/adapter-pg`), config en `backend/prisma.config.ts`
- **Express 5**: async error handling nativo sin try/catch en controllers, nuevo path matching
- **API**: prefijo `/api/v1/`
- **Idioma UI**: Español (Uruguay) — "ficha", "técnico", "préstamo", "ubicación"
- **Mutaciones**: TanStack Query `useMutation` + `queryClient.invalidateQueries` al completar. Las mutaciones de equipos deben invalidar `['equipment']`, `['history', 'equipment', id]` **y** `['dashboard']`. Los hooks de dashboard usan claves `['dashboard', 'stats']` y `['dashboard', 'recent-activity', limit]` — el prefijo `['dashboard']` es suficiente para invalidar ambos.
- **staleTime**: todos los hooks tienen staleTime configurado (30s equipos/préstamos, 60s historial/usuarios). No modificar sin razón — evita refetch innecesario en cada cambio de ruta.
- **LocationCascadeSelect**: componente reutilizable en `frontend/src/components/LocationCascadeSelect.tsx`. Usarlo siempre que se necesite el cascade Ciudad→Edificio→Sección→Oficina con creación inline. Props: `value: CascadeValue` (`{ciudadId, edificioId, seccionId, oficinaId}`), `onChange`, `onError`, `disabled`, `required`.
- **Ruta de una oficina**: el backend la incluye con `seccion: { include: { edificio: { include: { ciudad: true } } } }` (`RUTA_OFICINA` en `locations.service.ts`); el frontend la arma con `officePath()` de `frontend/src/lib/location-path.ts`. No armar "ciudad › sección" a mano.
- **Constantes de acciones**: labels, colores y opciones de acciones de historial centralizados en `frontend/src/lib/action-types.ts` (`ACCION_LABEL`, `ACCION_COLOR`, `ACCION_OPTIONS`). No redefinir localmente en pages.
- **Code splitting**: todas las páginas se cargan con `React.lazy` en `App.tsx`. Si agregás una nueva página, importarla con `lazy(() => import(...))`.
- **Contraseñas de usuario**: al crear o resetear usuario, el backend genera una contraseña temporal aleatoria (8 chars hex) y la retorna una única vez en la respuesta. El frontend la muestra con `useNotice` (campo `secret`, para copiarla). La ficha ya NO se usa como contraseña por defecto.
- **Oficina actual vs asignada**: cada equipo tiene `oficinaId` (dónde está físicamente) y `oficinaAsignadaId` (a qué oficina pertenece). Mantenimiento es sólo ubicación temporal y nunca puede ser la asignada.
- **SALIDA vs ENTRADA** (equipos):
  - ENTRADA = `POST /equipment/:id/send-to-support` → mueve físicamente a Mantenimiento y registra `ENVIO_SOPORTE`. La oficina asignada no cambia. Exige `ticket` o `sinTicket: true`; sin ticket el registro queda `ticketPendiente` y PROSEGUIT crea el ticket en Redmine (en el momento o en un reintento).
  - SALIDA = `POST /equipment/:id/exit` → desde Mantenimiento vuelve a su oficina asignada: `ASIGNACION` si era NUEVO, si no `RETORNO_SOPORTE`. Si la asignada es Stock queda DISPONIBLE (a revisar).
  - `POST /equipment/:id/transfer` → en Mantenimiento cambia sólo la oficina asignada (`TRANSFERENCIA`); en Stock **asigna**: mueve físicamente a la oficina destino y registra `ASIGNACION`.
  - El backend decide la acción del historial; nunca hardcodearla en el frontend.

---

## Ciclo de vida y Stock

> Contexto: los equipos se compran y llegan físicamente a la sala de Soporte. Pedido del director (nov 2026): ver de un vistazo qué hay disponible para trabajar.

### Tipos de oficina

| Tipo | Significado | Estado derivado |
|------|-------------|-----------------|
| `OFICINA` / `SOPORTE` | Oficinas normales (Soporte = uso del propio personal de IT) | `ACTIVO` |
| `MANTENIMIENTO` | Ubicación temporal tras una ENTRADA | `EN_REPARACION` |
| `STOCK` | **Disponible**: sano y listo para usarse. Oficina única "Stock disponible" | `DISPONIBLE` |
| `DEPOSITO` | **Descarte / en desuso**: carcasas, irrecuperables, a destruir. Oficina única "Depósito". Nunca cuenta como stock | `EN_DEPOSITO` |

### Ciclo de vida

```
Alta ──► STOCK (Nuevo, Listo) ──asignar──► Oficina (Activo) ◄──── SALIDA ────┐
               ▲                              │ ENTRADA                       │
               │                              ▼                               │
               └── asignada=Stock + SALIDA ── Mantenimiento ──────────────────┘
                   (Disponible, A revisar)    └── asignada=Depósito + SALIDA ──► Depósito (descarte)
```

1. **Alta** — sin preguntar ubicación: el backend crea el equipo en Stock (actual y asignada), estado `NUEVO`, etapa `LISTO`. La serie se pre-rellena con `max(serie) + 1`. Excepción: un equipo en uso que vino a reparar sin código se da de alta con *Vino a reparar* y nace en Mantenimiento con su ENTRADA, asignado a su oficina (no pasa por Stock).
2. **Asignar** — desde la ficha (equipo en Stock) se elige la oficina destino; queda `ACTIVO`.
3. **Volver a stock** — botón **Pasar a stock** en la ficha (`POST /equipment/:id/send-to-stock`, body `{motivo, comentario?, condicion?}`), desde una oficina, Mantenimiento o Depósito. Mueve actual y asignada a Stock y registra `TRANSFERENCIA` con `metadata.paseAStock`. Queda `DISPONIBLE` y `A_REVISAR` hasta que se marque como listo (un equipo que nunca se asignó sigue `NUEVO` y `LISTO`). El camino ENTRADA → asignada "Stock disponible" → SALIDA sigue funcionando.
4. **Etapas de stock** — `Equipo.stockEtapa` (`A_REVISAR` | `LISTO`) y `Equipo.stockDesde` (para "días en stock"). Se limpian al salir del Stock. Cambio con `PATCH /equipment/:id/stock-stage` (acepta `condicion?` al marcar listo).
4b. **Condición** — `Equipo.condicion` (`BUENO` | `CON_DETALLES` | `SOLO_REPUESTOS`, nula = sin definir): estado físico de la unidad, independiente de la ubicación. Las altas nuevas quedan en `BUENO`. Se carga al pasar a stock, al marcar listo o desde Editar; se conserva al asignar. Labels y colores en `CONDICION_LABEL` / `CONDICION_COLOR` de `frontend/src/lib/equipment-status.ts`.
4c. **Descartar** — **Marcar para depósito** en la ficha y, el día del viaje, **Llevar a depósito** desde `/deposito` (ver v2.14.0). Para uno solo, ya marcado, **Mandar ahora** (`POST /equipment/:id/send-to-deposit`, body `{motivo, comentario?, ticket?, condicion?}`), desde una oficina, Mantenimiento o Stock (no si está prestado o en servicio externo). Mueve actual y asignada a la oficina Depósito, deja el estado `EN_DEPOSITO` (también si era `NUEVO`), limpia etapa y reserva de stock y registra `TRANSFERENCIA` con `metadata.paseADeposito`. Se recupera con **Pasar a stock**. El camino ENTRADA → asignada Depósito → SALIDA sigue funcionando.
5. **"Nuevo" = nunca asignado a una oficina.** Un NUEVO que va de Stock a Mantenimiento (ENTRADA) y vuelve sigue siendo NUEVO: la ENTRADA guarda `metadata.estadoAnterior` en el historial y la SALIDA lo consulta. Si en cambio sale a una oficina, se registra `ASIGNACION`.
6. **Equipos NUEVO previos al Stock** (en Mantenimiento, asignados a Soporte): se pasan con el script de una sola vez `backend/src/scripts/pasar-nuevos-a-stock.ts`. Vista previa por defecto, `--apply` para aplicar, `--todas-las-oficinas` para incluir otras oficinas asignadas. Excluye los que tienen uso previo en el historial (ASIGNACION, RETORNO_SOPORTE, PRESTAMO, DEVOLUCION). Transaccional e idempotente. En prod: `node dist/scripts/pasar-nuevos-a-stock.js` dentro del contenedor backend. Se corrió tras el deploy del 18/11/2026: la vista previa listó 11 equipos para Stock (asignados a Soporte) y dejó afuera 5 NUEVO ya asignados a otras oficinas (series 1366, 1389, 2157, 2177, 2178), que se resuelven a mano desde la ficha con SALIDA o Pasar a stock.

### Insumos (sin número de serie)

- **Catálogo abierto**: `Insumo` (nombre único sin importar mayúsculas, `categoriaId`, `unidad`, `stock`, `activo`). Un ítem por variante ("Cable HDMI 1,5 m" ≠ "Cable HDMI 3 m"). Cualquier usuario logueado crea insumos y categorías; no hay borrado, sólo baja (`activo=false`), que bloquea movimientos.
- **`Insumo.stock` sólo cambia por `MovimientoInsumo`** (`cantidad` con signo + `stockResultante`). `PUT /supplies/:id` ignora `stock`.
  - INGRESO suma; ENTREGA resta con la condición `stock >= cantidad` en el mismo UPDATE (nunca queda negativo, ni con entregas simultáneas) y puede llevar `oficinaId`, `recibe` y `equipoSerie` (se guarda `equipoId`); AJUSTE recibe `stockReal` (conteo) y motivo obligatorio, con bloqueo optimista sobre el stock leído (409 si cambió).
- Categorías iniciales las crea la migración `20261118000100_add_insumos`; se agregan y renombran desde la app (`CategoriesModal`).
- Frontend: hooks en `hooks/useSupplies.ts` (todas las claves bajo `['supplies']`), componentes en `components/supplies/` con CSS compartido `supplies.module.css`, labels en `lib/supply-movements.ts`.

### Regla técnica (`resolveEstado`)

- `NUEVO`, `PRESTADO`, `EN_SERVICIO_EXTERNO` → se leen **directo de DB**
- El resto se deriva del **tipo** de la oficina actual (tabla de arriba), igual en backend (`estadoPorOficina`) y frontend (`resolveEstado(eq.estado, eq.oficina.tipo)`)
- La oficina Stock la crea la migración `20261117000100_ensure_stock_office` en bases existentes y `seed.ts` en bases nuevas; la de Depósito, `20261209000100_ensure_deposito_office` y `seed.ts`

### Observabilidad

- **Logger**: Pino con pretty-print en dev, JSON en prod. Cada request loguea método, ruta, status y duración.
- **Request ID**: cada request recibe un UUID (`X-Request-Id` header). Los errores 500 incluyen el `requestId` en la respuesta (no en prod).
- **Connection pooling**: pg Pool con `max: 10`, `idleTimeout: 30s`, `connectionTimeout: 5s`.
- **Health check**: `GET /api/v1/health` (público) devuelve `{ status, version, timestamp, uptime, db }`; 503 si la base no responde.
- **Performance**: índice compuesto `(equipo_id, fecha DESC)` en Historial para consultas de timeline.

### Migración DB

- `20260328173932_add_estado_nuevo` — agrega `NUEVO` al enum `estado_equipo`
- `20260328200000_add_asignacion_accion` — agrega `ASIGNACION` al enum `accion_tipo`
- Si se carga una nueva DB con datos de v1, **hay que aplicar ambas migraciones antes** de importar los datos
- v2.4.0 (todas aditivas, se aplican solas con `prisma migrate deploy` al arrancar el backend):
  - `20261117000000_add_stock_types` — `STOCK` en `tipo_oficina`, `DISPONIBLE` en `estado_equipo`, enum `etapa_stock` y columnas `stock_etapa` / `stock_desde`
  - `20261117000100_ensure_stock_office` — crea la oficina "Stock disponible" si no existe
  - `20261118000000_add_condicion_equipo` — enum `condicion_equipo` y columna `condicion`
  - `20261118000100_add_insumos` — tablas de insumos, categorías y movimientos + categorías iniciales
- v2.5.0 (aditivas, columnas nulas):
  - `20261208000000_ticket_y_reserva` — `historial.ticket` (con índice) y reserva en `equipo` (`reservado_para_id`, `reservado_nota`, `reservado_desde`)
  - `20261208000100_prestamo_devolucion_prevista` — `prestamo.fecha_devolucion_prevista`
  - `20261208000200_insumo_stock_minimo` — `insumo.stock_minimo`
- v2.6.0:
  - `20261209000000_prestamo_activo_unico` — índice único parcial `prestamo(equipo_id) WHERE activo`: un solo préstamo activo por equipo. Prisma no puede declararlo, así que vive sólo en la migración (no está en `schema.prisma`). Requería cerrar antes los duplicados de v1 con `reparar-datos --apply --prestamos`, que se corrió en producción el 09/12/2026
- v2.8.0:
  - `20261215000000_add_edificio` — tabla `edificio`, `seccion.edificio_id` (reemplaza a `ciudad_id`), columnas de edificio en `movimiento_ubicacion`. Crea un edificio "General" por ciudad con secciones y les pasa todas; no toca oficinas
- v2.7.0:
  - `20261209000100_ensure_deposito_office` — crea la oficina "Depósito" (tipo `DEPOSITO`) sólo si no existe ninguna; si hay una llamada "Depósito"/"Deposito" con otro tipo, la marca. En producción no hace nada
- v2.14.0:
  - `20261229000000_para_deposito` — `equipo.para_deposito_desde` y `para_deposito_motivo`. Aditiva
- v2.10.0:
  - `20261218000000_ticket_pendiente` — `historial.ticket_pendiente` (boolean, default false, con índice). Aditiva
- Nota: estas migraciones usan `prisma db push` + resolve manual (no `migrate dev`) porque PostgreSQL no permite usar valores de enum nuevo en la misma transacción que los agrega

---

## Estructura clave

```
PROSEGUIT/
├── CLAUDE.md                          # ← este archivo
├── README.md                          # Documentación pública
├── docker-compose.yml                 # PostgreSQL en puerto 5433
├── db_seguit1.sql                     # Dump SQL de seguit v1 (reemplazar con el nuevo)
├── export_datos_v1.json               # JSON generado por extract_data.js
├── extract_data.js                    # Parsea el .sql y genera el .json
│
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma              # ← Modelo de datos completo (23 modelos, 9 enums)
│   │   ├── seed.ts                    # Usuarios iniciales (admin 9999, técnico 7844)
│   │   ├── migrate-v1.ts              # Script migración datos de seguit v1
│   │   └── migrations/20260322153214_init/  # Migración inicial (schema base)
│   │   └── migrations/20260328173932_add_estado_nuevo/  # Agrega NUEVO al enum estado_equipo
│   │   └── migrations/20260328200000_add_asignacion_accion/  # Agrega ASIGNACION al enum accion_tipo
│   │   └── migrations/…                # 32 en total (ver "Migración DB")
│   ├── prisma.config.ts               # Config Prisma 7 con adapter pg
│   └── src/
│       ├── index.ts                   # Punto de entrada Express
│       ├── config/                    # env.ts (JWT_SECRET, DB URL, PORT)
│       ├── middleware/                # auth.ts, integration-key.ts, validate.ts, error-handler.ts, request-id.ts
│       ├── utils/                     # prisma.ts (pooling), pagination.ts, equipment-status.ts, logger.ts
│       ├── scripts/                   # Scripts a mano (pasar-nuevos-a-stock, audit-data, reparar-datos, limpiar-fotos, reorganizar-ubicaciones); en prod: node dist/scripts/…
│       └── modules/                   # Un directorio por dominio (ver tabla arriba)
│           └── {dominio}/
│               ├── {dominio}.routes.ts
│               ├── {dominio}.controller.ts
│               ├── {dominio}.service.ts
│               └── {dominio}.service.test.ts
│
├── frontend/
│   ├── vite.config.ts                 # Proxy /api → :3001
│   └── src/
│       ├── App.tsx                    # Router con ProtectedRoute + GuestRoute
│       ├── lib/
│       │   ├── api-client.ts          # Singleton con JWT auto-refresh
│       │   ├── auth-context.tsx       # AuthContext (React 19 use())
│       │   ├── equipment-status.ts    # resolveEstado(), STATUS_LABEL, STATUS_COLOR, CONDICION_* — estado derivado del tipo de oficina
│       │   ├── action-types.ts        # Labels, colores y opciones de acciones centralizados
│       │   ├── license-status.ts      # resolveLicenseStatus() para estado derivado de licencias
│       │   ├── dashboard-helpers.ts   # Utilidades compartidas de widgets (urgencyColor)
│       │   ├── find-maintenance-office.ts # Busca la oficina de Mantenimiento en el árbol de ubicaciones
│       │   ├── location-path.ts       # officePath(): "Ciudad › Edificio › Sección › Oficina"
│       │   ├── supply-movements.ts    # Labels de movimientos de insumos, pluralUnidad, formatFecha
│       │   └── label-sheet.ts         # Geometría de las hojas A4 de 33 etiquetas (mm, grilla, slots)
│       ├── hooks/                     # Uno por dominio (useEquipment, useLocations, useSupplies, useEquipmentTypes…) + useRowLink, useEscapeKey, usePageTitle
│       ├── components/layout/         # Sidebar.tsx, Header.tsx, MainLayout.tsx, CommandPalette.tsx (Ctrl+K)
│       ├── components/                # LocationCascadeSelect.tsx, TicketPicker.tsx, EditChanges.tsx, dashboard/ (widgets), locations/ (MergeOfficeDialog), supplies/ (modales + tabla de movimientos)
│       ├── components/ui/             # DataTable.tsx (tabla + paginación reutilizable), StatusBadge.tsx, TypeBadge.tsx, ExportButton.tsx
│       ├── pages/                     # 20 páginas (ver tabla arriba)
│       └── styles/                    # variables.css, reset.css, globals.css
│
└── packages/shared/src/
    └── schemas/                       # Schemas Zod compartidos (equipment.ts, user.ts, supplies.ts, …) — tras editarlos: npm run build:shared
```

---

## Modelos de datos (Prisma)

**Ubicaciones (4 niveles):** `Ciudad` → `Edificio` (lugar físico) → `Seccion` → `Oficina` (tipo: OFICINA | SOPORTE | MANTENIMIENTO | STOCK | DEPOSITO)

**Equipos:** `TipoEquipo` → `ModeloTemplate` → `Equipo` (estado: NUEVO | ACTIVO | EN_REPARACION | EN_DEPOSITO | PRESTADO | EN_SERVICIO_EXTERNO | DISPONIBLE; `stockEtapa`: A_REVISAR | LISTO; `condicion`: BUENO | CON_DETALLES | SOLO_REPUESTOS)

**Acciones:** `Historial` (accion: CREACION | ASIGNACION | EDICION | TRANSFERENCIA | ENVIO_SOPORTE | RETORNO_SOPORTE | PRESTAMO | DEVOLUCION | CAMBIO_ESTADO | ENVIO_SERVICIO_EXTERNO | RETORNO_SERVICIO_EXTERNO | FOTO_AGREGADA | FOTO_ELIMINADA)

**Otros:** `Prestamo`, `EnvioServicio`, `ServicioExterno`, `Usuario` (rol: ADMIN | TECNICO), `Funcionario`, `RefreshToken`, `RegistroAcceso`, `EquipoImagen`, `MovimientoUbicacion`, `Licencia`, `CategoriaInsumo` → `Insumo` → `MovimientoInsumo` (tipo: INGRESO | ENTREGA | AJUSTE)

---

## Usuarios

| Ficha | Contraseña | Rol | Notas |
|-------|-----------|-----|-------|
| `9999` | `admin123` | ADMIN | Usuario administrador |
| `7844` | `7844` | TECNICO | Ramiro Quesada |


---

## Problemas conocidos (Windows)

### Proceso Node no muere al detener
Los procesos de Node iniciados desde bash en VSCode quedan corriendo como procesos huérfanos incluso al cerrar la terminal, VSCode o la PC.

**Solución — matar por puerto (PowerShell):**
```powershell
# Mata todo lo que esté escuchando en los puertos del proyecto
powershell -Command "Stop-Process -Id (Get-NetTCPConnection -LocalPort 3001, 5173 -State Listen).OwningProcess -Force"
```

**O matar todos los procesos Node del sistema:**
```powershell
powershell -Command "Stop-Process -Name node -Force"
```

**Ver qué hay en un puerto específico:**
```bash
netstat -ano | findstr :3001
# El PID aparece al final de cada línea
```

> **Nota:** `taskkill /F /PID` no funciona desde bash en VSCode (el sandbox interpreta `/F` como ruta). Usar siempre `powershell -Command "Stop-Process ..."`.

**Solución definitiva si nada funciona:** reiniciar VSCode o la PC.

### Git push falla con "behind remote"
El hook `.githooks/pre-push` verifica que el repo local esté actualizado antes de pushear.
Si falla: `git pull origin main` primero.

### CORS: "error del servidor" al iniciar sesión tras un deploy

Si después de desplegar el login falla con un error 500 pero la navegación anda, mirá `backend/src/config/cors.ts`.

El navegador manda la cabecera `Origin` en **todo** pedido que no sea GET/HEAD, incluso cuando es del mismo origen. Por eso un POST como el login llega con `Origin` y un GET no: si la política de CORS rechaza ese origen, falla el login y parece que anda todo lo demás.

Dos reglas que hay que mantener:

1. **Nunca devolver un `Error` desde el callback de CORS.** El paquete `cors` lo deriva a `next()`, el manejador de errores lo toma como fallo del servidor y responde 500. Hay que devolver `origin: false`: así no se agregan las cabeceras y el bloqueo lo hace el navegador, que es como CORS funciona.
2. **El mismo origen se detecta solo**, comparando `Origin` contra `Host` (`isSameOrigin`). Depende de que nginx reenvíe el Host original con `proxy_set_header Host $http_host` — con `$host` se pierde el puerto y se rompe si `HTTP_PORT` no es 80.

Para un frontend servido desde otro dominio está `CORS_ALLOWED_ORIGINS` (separada por comas). Con el despliegue Docker habitual va vacía.

Cubierto por `backend/src/config/cors.test.ts`, que incluye dos pruebas contra la app real: contra el código anterior devuelven 500.

---

### Migraciones de Prisma con cambios de Enums

**Problema técnico:** PostgreSQL no permite usar valores nuevos de enums en la misma transacción que se agregan.

```sql
-- ❌ Esto falla en PostgreSQL (no permitido en la misma transacción)
ALTER TYPE "estado_equipo" ADD VALUE 'NUEVO';
ALTER TABLE "equipo" ALTER COLUMN "estado" SET DEFAULT 'NUEVO';
```

**Solución implementada:** El script `npm run db:migrate` usa `prisma db push` en lugar de `prisma migrate dev`, que ejecuta las migraciones correctamente dividiendo los pasos.

**Para agregar nuevos valores de enum en el futuro:**

1. **Crear la migración normalmente** (Prisma lo hará)
2. **Si usa el nuevo valor inmediatamente** (ej: SET DEFAULT, CHECK constraint), dividir en dos migraciones:
   - Primera: solo `ALTER TYPE ... ADD VALUE`
   - Segunda: usar el nuevo valor
3. **Ejemplo:**
   ```sql
   -- Migration A (20260401120000_add_new_status/migration.sql)
   ALTER TYPE "estado_equipo" ADD VALUE 'PENDIENTE';
   
   -- Migration B (20260401120001_set_pendiente_default/migration.sql)
   ALTER TABLE "equipo" ALTER COLUMN "estado" SET DEFAULT 'PENDIENTE';
   ```

El script `backend/prisma/migrate-with-enums.ts` maneja esto automáticamente sin que tengas que hacer nada especial.

---

## Mantener sincronizados los agentes y skills

Cuando hagas cambios en estas áreas, actualizá también el archivo correspondiente:

| Si cambiás... | Actualizá... |
|---------------|-------------|
| CSS variables (`frontend/src/styles/variables.css`) | `.claude/agents/css-designer.md` |
| Endpoints del backend (rutas nuevas o eliminadas) | `.claude/agents/api-tester.md` |
| Proceso de migración de datos | `.claude/agents/migration-helper.md` |
| Comandos de desarrollo o puertos | `.claude/skills/dev-setup/SKILL.md` |
| Stack o dependencias principales | Este CLAUDE.md |

---

## Configuración de producción (Docker)

Los tres servicios se levantan con un solo comando usando `docker-compose.prod.yml`:

| Servicio | Imagen | Puerto interno | Descripción |
|----------|--------|----------------|-------------|
| `postgres` | postgres:17-alpine | 5432 | Base de datos (volumen persistido) |
| `backend` | build local | 3001 | API Express (no expuesto al host) |
| `frontend` | build local → nginx | 80 | React SPA + proxy `/api` → backend |

### Primer deploy en un servidor nuevo

```bash
# 1. Clonar el repo en el servidor
git clone <url-del-repo> proseguit && cd proseguit

# 2. Crear el archivo de variables de entorno
cp .env.production.example .env.production
# Editar .env.production y completar: POSTGRES_PASSWORD, JWT_SECRET, JWT_REFRESH_SECRET

# 3. Construir y levantar todo
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build

# 4. Cargar datos iniciales (admin 9999, técnico 7844)
docker compose -f docker-compose.prod.yml exec backend npx tsx prisma/seed.ts
```

Las migraciones de DB se aplican automáticamente al iniciar el backend (`prisma migrate deploy`).

`INTEGRATION_API_KEY` es opcional: vacía, la API de integración responde 503; para habilitarla, una clave aleatoria de 32+ caracteres (`openssl rand -hex 32`) que se le pasa al sistema de tickets. Ver `docs/INTEGRACION_TICKETS.md`.

`REDMINE_URL` + `REDMINE_API_KEY` activan la creación de tickets en Redmine (API key del usuario de Redmine propio de PROSEGUIT); `APP_PUBLIC_URL` pone en el ticket el link a la ficha. Vacías = apagado.

`CORS_ALLOWED_ORIGINS` es opcional y normalmente va vacía: nginx sirve la SPA y hace proxy de `/api` en el mismo origen, y el backend lo reconoce comparando `Origin` contra `Host`. Solo se completa si el frontend pasa a servirse desde otro dominio.

### Actualizar a una versión nueva

```bash
./scripts/deploy.sh   # exige árbol limpio, hace pull --ff-only, backup (pg_dump + uploads), rebuild y health check
```

Si una versión necesita pasos propios (scripts de datos, verificaciones), se dejan en `DEPLOY_PENDIENTE.md` en la raíz, que `AGENTS.md` le indica leer al agente del servidor; se borra una vez desplegada. Hoy no hay ninguno pendiente. El procedimiento general y el rollback, en `docs/VERSIONADO_Y_DEPLOY.md`.

### Ver logs

```bash
docker compose -f docker-compose.prod.yml logs -f backend    # logs del API
docker compose -f docker-compose.prod.yml logs -f frontend   # logs de nginx
```

### Notas técnicas
- El backend se compila con `tsc` en el Docker build (`npm run build:shared` + `npm run build --workspace=backend`) y corre `npx prisma migrate deploy && node dist/index.js`. Los scripts de `src/scripts/` quedan en `dist/scripts/`
- El frontend se compila con Vite en el Docker build y nginx sirve el `dist/` estático
- nginx también hace proxy de `/api` al servicio `backend:3001` — el frontend no necesita saber la IP del backend
- Los secrets **nunca** van al repo; `.env.production` está en `.gitignore`

---

## Pendiente / TODO

### Stock (pedido del director)
- [x] Fase 1 — control de stock de equipos
- [x] Fase 2 — pasar a stock desde la ficha + condición
- [x] Fase 3 — insumos
- [ ] **Fase 4 — tintas** (en stand by desde el 17/11/2026): stock de cartuchos/tóner por modelo de impresora
- [ ] **Fase 5** — ~~stock mínimo por insumo~~ (hecho en v2.5.0, con aviso en las alertas), lista de compras y aviso de consumo de tintas

### General

- [ ] **Sistema de alertas** — in-app hecho en v2.5.0 (widget + contador: préstamos vencidos, insumos en mínimo, licencias, garantías, fin de vida). Falta: email y equipos sin mantenimiento
- [ ] **Gestión de costos** — precio de compra, depreciación opcional, costo total por área/ciudad/sección. Visible en dashboard analítico
- [ ] **Dashboard analítico ampliado** — widgets configurables: equipos por tipo/área, costos acumulados, comparativas por período, gráficos de estado general



- [ ] **Automatizaciones** — reglas simples configurables: recordatorios automáticos, cambio de estado al cumplir condición, notificación al técnico asignado
- [x] **Carga masiva de equipos** — `/equipos/lote` con campos compartidos y series correlativas editables por fila
- [ ] **CSV/Excel** — export hecho en v2.5.0 (equipos, stock, historial, préstamos, insumos). Falta: carga masiva de usuarios o licencias desde planilla
- [ ] **Mapa lógico de ubicaciones** — visualización de árbol ciudad/edificio/sección/oficina con contadores de equipos por nodo
- [ ] **Reorganizar producción por edificio** — hoy todo está en `Mercedes › General › General` (y General en Agraciada y Cardona). Ramiro lo acomoda desde Ubicaciones: crear edificios y secciones, "Mover oficina" en cada una y borrar los General que queden vacíos. Alternativa masiva: script `reorganizar-ubicaciones` (planilla)
- [x] **Integración con Redmine** — PROSEGUIT crea los tickets directamente y comenta en ellos (v2.11.0, en producción desde el 21/12/2026; el programa de Julián se descartó). Falta sólo confirmar con la primera ENTRADA real sin ticket que el issue aparezca bien en Redmine
