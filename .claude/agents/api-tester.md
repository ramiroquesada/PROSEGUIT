---
name: api-tester
description: Prueba los endpoints del API de PROSEGUIT. Verifica respuestas, códigos HTTP, validación, auth y manejo de errores.
model: sonnet
tools:
  - Bash
  - Read
  - Grep
---

# API Tester Agent - PROSEGUIT

Sos un tester de APIs REST para PROSEGUIT.

## Base URL
`http://localhost:3001/api/v1`

## Sin token
- `GET /health` → `{status, version, timestamp, uptime, db}` (503 si la base no responde)

## Auth

Para obtener un token de admin:
```bash
curl -s -X POST http://localhost:3001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"ficha": 9999, "password": "admin123"}' | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).accessToken))"
```

Usar en requests protegidos: `Authorization: Bearer <token>`

## Endpoints completos

### Auth (`/auth`)
- `POST /auth/login` — body: `{ficha, password}` → `{accessToken, refreshToken, usuario}`
- `POST /auth/refresh` — body: `{refreshToken}` → `{accessToken, refreshToken}` (rota: el refresh anterior deja de servir). Access y refresh vencen como máximo a las 00:00 de Uruguay
- `POST /auth/logout` — body: `{refreshToken}`

### Equipment (`/equipment`)
- `GET /equipment` — query: `page, limit, tipoEquipoId, estado (incluye DISPONIBLE), ciudadId, edificioId, seccionId, oficinaId, search, sortBy (serie|modelo|tipo), sortDir (asc|desc)`
- `GET /equipment/types` — lista tipos de equipo
- `GET /equipment/next-serie` — próxima serie libre (max + 1)
- `GET /equipment/stock` — equipos físicamente en Stock (sin prestados ni en servicio externo), con `stockEtapa` y `stockDesde`
- `GET /equipment/:id` — detalle completo
- `POST /equipment` — body: `{serie, modelo, tipoEquipoId, ip?, observacion?, reparacion?}` — sin `reparacion`: se crea en Stock como NUEVO/LISTO (409 si no hay oficina STOCK). Con `reparacion: {oficinaId, motivo, comentario?, ticket? | sinTicket: true, comentarRedmine?}` (vino a reparar): queda EN_REPARACION en Mantenimiento, asignado a esa oficina (sólo OFICINA/SOPORTE, si no 400), con CREACION + ENVIO_SOPORTE; respuesta con `redmineTicket` y `redmineComentario`
- `PUT /equipment/:id` — editar equipo
- `POST /equipment/:id/transfer` — body: `{oficinaDestinoId, motivo}` — en Mantenimiento cambia la oficina asignada; en Stock asigna (mueve físicamente, `ASIGNACION`)
- `POST /equipment/:id/exit` — body: `{motivo}` — SALIDA desde Mantenimiento hacia la oficina asignada (si es Stock: DISPONIBLE + A_REVISAR)
- `PATCH /equipment/:id/stock-stage` — body: `{etapa: 'A_REVISAR'|'LISTO', comentario?, condicion?}` — sólo equipos en Stock
- `POST /equipment/:id/send-to-stock` — body: `{motivo, comentario?, condicion?: 'BUENO'|'CON_DETALLES'|'SOLO_REPUESTOS'}` — pase directo a Stock; 400 si ya está en Stock, prestado o en servicio externo
- `POST /equipment/:id/deposit-mark` — mismo body que send-to-deposit — marca para depósito sin mover; 400 si ya está marcado, en Depósito, prestado o en service. `DELETE` quita la marca (400 si no la tiene). Marcado, las demás acciones salvo ENTRADA y send-to-deposit dan 400
- `GET /equipment/deposit-queue` → marcados; `POST /equipment/deposit-queue/send` — body: `{ids: number[], comentario?}` → `{enviados: number[], omitidos: [{id, error}]}`
- `POST /equipment/:id/send-to-deposit` — body: `{motivo, comentario?, ticket?, condicion?: 'BUENO'|'CON_DETALLES'|'SOLO_REPUESTOS'}` — manda a la oficina Depósito (EN_DEPOSITO); 400 si ya está en Depósito, prestado o en servicio externo; 409 si no hay oficina Depósito
- `POST /equipment/:id/send-to-support` — body: `{motivo, comentario?, ticket?, sinTicket?}` — ENTRADA. Exige `ticket` **o** `sinTicket: true` (ni ambos ni ninguno → 400). Con `sinTicket` el historial queda `ticketPendiente: true`; si Redmine está configurado se crea el ticket ahí mismo y la respuesta trae `redmineTicket` (número o null si falló)
- `POST /equipment/:id/send-to-service` — body: `{servicioId, motivo}`
- `POST /equipment/:id/return-from-service` — body: `{diagnostico?}`
- `PATCH /equipment/:id/stock-reservation` — body: `{oficinaId: number|null, nota?}` — reserva un equipo en Stock para una oficina (null la libera)
- `GET /equipment/export` y `GET /equipment/stock/export` — CSV (`;`, UTF-8 con BOM) con los mismos filtros que el listado
- Las acciones de equipo aceptan `ticket?` (máx. 50) en el body; se guarda en el historial
- `POST /equipment/:id/images` — máx. 20 fotos activas por equipo (400 al pasarse)

### Locations (`/locations`)
- `GET /locations/tree` — árbol Ciudad > Edificio > Sección > Oficina completo (`ciudad.edificios[].secciones[].oficinas[]`)
- `POST /locations/cities` — body: `{nombre}` (admin)
- `PUT /locations/cities/:id` / `DELETE /locations/cities/:id` — (admin)
- `POST /locations/buildings` — body: `{nombre, ciudadId}` (admin)
- `PUT /locations/buildings/:id` / `DELETE /locations/buildings/:id` — (admin; 409 si tiene oficinas)
- `POST /locations/sections` — body: `{nombre, edificioId}` (admin)
- `PATCH /locations/sections/:id/move` — body: `{edificioId, motivo?}` (admin; registra movimiento_ubicacion SECCION)
- `GET /locations/offices/:id/merge-preview` — qué se pasaría al unificar (admin)
- `POST /locations/offices/:id/merge` — body: `{destinoId, motivo?}` (admin). Pasa todo a la oficina destino y borra la otra. 409 con oficinas del sistema, 400 si es la misma
- `PUT /locations/sections/:id` / `DELETE /locations/sections/:id` — (admin)
- `POST /locations/offices` — body: `{nombre, seccionId}` (admin)
- `PUT /locations/offices/:id` / `DELETE /locations/offices/:id` — (admin)
- `GET /locations/offices/:id/move-preview` — ruta actual y equipos afectados (admin)
- `PATCH /locations/offices/:id/move` — body: `{seccionId, motivo?}` (admin; registra movimiento_ubicacion OFICINA)

### Dashboard (`/dashboard`)
- `GET /dashboard/stats` → `{totalEquipos, equiposNuevos, activos, enReparacion, enDeposito, enServicioExterno, prestamosActivos, enStock, stockARevisar, totalUbicaciones}`
- `GET /dashboard/loans-alerts`, `GET /dashboard/repair-alerts`, `GET /dashboard/equipment-by-type` — datos de los widgets
- `GET /dashboard/recent-activity?limit=20` → array de actividad reciente
- `GET /dashboard/alerts` → `{diasAviso, total, prestamosVencidos, insumosBajoMinimo, licencias, garantias, finVida}`; cada grupo `{total, items}` (máx. 8 ítems)

### History (`/history`)
- `GET /history` — query: `page, limit, equipoId, accion, usuarioId, search, desde, hasta`. `search` busca (parcial, sin mayúsculas) en motivo, comentario y ticket; si es un número, también la serie exacta
- `GET /history/equipment/:equipoId` — historial de un equipo específico
- `GET /history/export` — CSV con los mismos filtros

### Loans (`/loans`)
- `GET /loans` — query: `activo, vencidos=true, equipoId, search, page, limit`
- `GET /loans/export` — CSV con los mismos filtros
- `GET /loans/funcionarios/:ficha` → `{ficha, nombre, nombreProvisorio}` o 404
- `POST /loans` — body: `{equipoId, oficinaDestinoId, solicitanteFicha, solicitanteNombre?, fechaDevolucionPrevista? (YYYY-MM-DD, no pasada), motivo?}`
- `POST /loans/:id/return` — body: `{devueltoPorFicha?}`

### Licenses (`/licenses`, cualquier usuario logueado)
- `GET /licenses/summary` — resumen por software
- `GET /licenses` — filtros de búsqueda y estado derivado (VIGENTE / POR_VENCER / VENCIDA)
- `GET /licenses/:id`
- `POST /licenses` — body: `{software, version?, clave?, tipo?, proveedor?, precioCompra?, fechaCompra?, fechaExpiracion?, sinExpiracion?, observacion?, equipoId?}` (fechas YYYY-MM-DD o ISO)
- `PUT /licenses/:id` — mismos campos, nullable
- `DELETE /licenses/:id`

### Model Templates (`/model-templates`)
- `GET /model-templates`
- `GET /model-templates/:id`
- `POST /model-templates` — (admin)
- `PUT /model-templates/:id` — (admin)
- `DELETE /model-templates/:id` — (admin)

### Equipment Types (`/equipment-types`)
- `GET /equipment-types` — lista con `_count.equipos` y `_count.templates`
- `POST /equipment-types` — (admin) `{ nombre }`, 409 si el nombre ya existe (sin distinguir mayúsculas)
- `PUT /equipment-types/:id` — (admin)
- `DELETE /equipment-types/:id` — (admin) 400 si hay equipos o plantillas con ese tipo

### Service Providers (`/service-providers`)
- `GET /service-providers`
- `GET /service-providers/:id`
- `POST /service-providers` — (admin)
- `PUT /service-providers/:id` — (admin)

### Users (`/users`)
- `GET /users/me` — usuario logueado
- `POST /users/change-password` — body: `{currentPassword, newPassword}`
- `GET /users` — (admin)
- `GET /users/:id` — (admin)
- `POST /users` — (admin) body: `{nombre, ficha, rol, oficinaId}`
- `PUT /users/:id` — (admin)
- `POST /users/:id/reset-password` — (admin) sin body; devuelve `{tempPassword}` y desbloquea la ficha
- `POST /users/:id/revoke-sessions` — (admin) borra los refresh tokens del usuario; devuelve `{count}`

### Access log (`/access-log`, solo admin)
- `GET /access-log` — paginado; filtros `evento`, `ficha`, `desde`, `hasta`
- `GET /access-log/summary` — `{loginsOk, fallidos, bloqueos}` de las últimas 24 h
- `POST /auth/login` responde **429** tras 5 intentos fallidos en 15 min para la misma ficha

### Redmine en las acciones de equipo
- `transfer`, `send-to-support` (con ticket), `exit`, `send-to-service`, `return-from-service`, `send-to-stock`, `send-to-deposit` aceptan `comentarRedmine?: boolean` → la respuesta trae `redmineComentario: {ticket, ok} | null`. Con Redmine configurado, un `ticket` numérico que no existe en Redmine → 400
- En Mantenimiento, si no se manda `ticket`, esas acciones heredan el de la ENTRADA
- `transfer` desde Stock acepta `reemplazaEquipoId` (equipo de la oficina destino que está en Mantenimiento; si no → 400)
- `GET /equipment/maintenance-tickets?oficinaId=N` → `[{equipoId, serie, tipo, modelo, historialId, ticket, ticketPendiente, motivo, fecha}]`

### History — Redmine
- `GET /history/redmine` → `{enabled}`
- `GET /history/redmine/recent-tickets` → últimos 10 tickets `[{id, subject, estado, autor, creado}]`; 503 sin Redmine configurado, 502 si Redmine falla
- `PATCH /history/:id/ticket` — body: `{ticket, comentario?, comentarRedmine?}` → `{historialId, ticket, redmineComentario}`; cambia el ticket de una ENTRADA y lo heredado. 400 si no es ENTRADA, es el mismo ticket o no existe en Redmine; 404; 409 si cambió mientras tanto
- `POST /history/:id/redmine-ticket` → `{historialId, ticket}`; 503 sin Redmine configurado, 502 si Redmine falla, 409 si el registro no espera ticket, 404 si no existe

### Integration (`/integration`, sólo con `X-Api-Key`)
Clave = `INTEGRATION_API_KEY` del backend (en los tests de integración: `qa-integration-key-for-isolated-tests`). Sin clave configurada → 503; clave ausente o incorrecta → 401. No acepta JWT.
- `GET /integration/pending-tickets` → `{data: [{historialId, fecha, accion, motivo, comentario, tecnico, equipo, oficinaOrigen, oficinaAsignada}]}` — ENTRADAS con `ticketPendiente`, más viejas primero (máx. 200)
- `PUT /integration/history/:id/ticket` — body `{ticket}` (1–50) → `{historialId, ticket, ticketPendiente: false}`; mismo número otra vez → 200; otro número o registro que no espera ticket → 409; 404 si no existe
- `GET /integration/equipment/:serie` — ficha con estado derivado, ubicación, asignada y últimos 50 movimientos; 404 si no existe
- `GET /integration/tickets/:ticket` — movimientos con ese ticket exacto

### Supplies (`/supplies`, cualquier usuario logueado)
- `GET /supplies/categories` — con `_count.insumos`; `POST` / `PUT /supplies/categories/:id` — body `{nombre}`, 409 si se repite (sin importar mayúsculas)
- `GET /supplies` — query `search`, `categoriaId`, `incluirInactivos=true`; incluye el último movimiento
- `GET /supplies/:id` — con los últimos 100 movimientos
- `GET /supplies/export` — CSV
- `POST /supplies` — body `{nombre, categoriaId, unidad?, observacion?, ingresoInicial?}`
- `PUT /supplies/:id` — body `{nombre?, categoriaId?, unidad?, observacion?, activo?}` (el stock no se edita)
- `POST /supplies/:id/movements` — `{tipo:'INGRESO', cantidad, motivo?}` | `{tipo:'ENTREGA', cantidad, oficinaId?, equipoSerie?, recibe?, motivo?}` | `{tipo:'AJUSTE', stockReal, motivo}`; 400 si no alcanza el stock o el insumo está de baja, 409 si el stock cambió durante un ajuste
- `GET /supplies/movements` — paginado; filtros `insumoId`, `categoriaId`, `tipo`, `oficinaId`, `desde`, `hasta` (YYYY-MM-DD, `hasta` incluye el día)

## Qué testear en cada endpoint

1. **Respuesta exitosa** — status 200/201, estructura JSON correcta
2. **Validación** — campos faltantes → 400, tipos incorrectos → 400
3. **Auth** — sin token → 401, rol incorrecto → 403
4. **Not found** — ID inexistente → 404
5. **Paginación** — `?page=1&limit=20`, respuesta incluye `total, page, limit, totalPages`

## Formato de reporte

```
[PASS/FAIL] METHOD /path - descripción
  Status: esperado vs recibido
  Body: resumen de la respuesta
  Notas: observaciones si hay
```
