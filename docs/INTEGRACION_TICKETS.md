# Tickets en Redmine

Desde v2.11.0 **PROSEGUIT crea los tickets en Redmine directamente**. La API de integración de v2.10.0 (más abajo) sigue disponible para consultas desde otros sistemas, pero ya no hace falta un programa aparte que cree los tickets.

## Qué hace PROSEGUIT

Cuando un técnico registra una **ENTRADA** (el equipo entra a Mantenimiento), PROSEGUIT pregunta siempre:

> ¿Hay un ticket relacionado?

- **Sí** → se escribe el número del issue de Redmine y queda guardado en el historial (`ticket`).
- **No** → al confirmar, PROSEGUIT crea el issue en Redmine y guarda su número en ese mismo registro. El técnico ve "Se creó el ticket 22021 en Redmine".

Si Redmine no responde (caído, sin red, clave mala), **la ENTRADA se registra igual** y el historial muestra "Ticket pendiente" (`ticketPendiente = true`). Después:

- PROSEGUIT reintenta solo cada 10 minutos (de a 20, los más viejos primero).
- En la ficha del equipo, al lado de "Ticket pendiente", está el botón **Crear ticket ahora**.

Las demás acciones (SALIDA, pasar a stock, etc.) siguen con el ticket opcional y no crean tickets.

## El ticket que se crea

- **Dónde:** proyecto *Soporte Informático* (`soporte-informatico`), tipo *Soporte*, estado *Nueva*, prioridad *Normal*, sin asignar. Lo crea el usuario de Redmine **PROSEGUIT**.
- **Asunto:** `Entrada a Mantenimiento: PC - Torre serie 1500 (Dirección de Hacienda) - No enciende [PROSEGUIT E5321]`
- **Descripción:** serie, tipo, modelo, matrícula, IP, oficina (ruta completa), de dónde salió si no era su oficina, motivo, comentario, técnico con ficha, fecha y el link a la ficha en PROSEGUIT.
- **Sin duplicados:** `[PROSEGUIT E5321]` es el número del registro del historial. Antes de crear un issue, PROSEGUIT busca en Redmine uno con esa marca (también entre los cerrados) y, si existe, usa ese. No hay que borrarla del asunto.

## Un ticket por cada paso por Mantenimiento

Todo lo que le pasa al equipo mientras está en Mantenimiento queda bajo el ticket de su ENTRADA:

- **SALIDA, envío y retorno de service externo, cambio de oficina asignada, pasar a Stock, mandar a Depósito**: si el técnico no escribe otro número, heredan el ticket de la ENTRADA. Si la ENTRADA todavía esperaba ticket (Redmine estaba caído), PROSEGUIT lo crea antes.
- **Comentario en Redmine**: el diálogo de esas acciones ofrece *Agregar un comentario en el ticket N de Redmine* (marcado por defecto). Ejemplos:
  - SALIDA → "Se registró la SALIDA en PROSEGUIT: el PC - Torre serie 1500 está listo y puede retirarse." (o "quedó en Stock disponible" / "pasó a Depósito")
  - Service → "se envió al servicio externo X" y "volvió del servicio externo X y sigue en Mantenimiento", con el diagnóstico.
  - ENTRADA con un ticket que ya existía ("Sí, tiene ticket") → "entró a Mantenimiento en PROSEGUIT".
- **El service externo no crea otro ticket**: el equipo va al service desde Mantenimiento y vuelve a Mantenimiento con "Retorno de service"; mientras tanto no se le puede dar otra ENTRADA.
- **Equipo de reemplazo**: al asignar un equipo de Stock a una oficina que tiene equipos en Mantenimiento, la ficha pregunta "¿Reemplaza a un equipo de esta oficina que está en Mantenimiento?". Si se elige uno, la entrega usa su ticket, el comentario dice "como reemplazo del equipo serie N" y el historial lo muestra.
- **Números verificados**: un ticket escrito a mano tiene que existir en Redmine (si no, "El ticket N no existe en Redmine"), para que los comentarios no vayan a otro ticket. Si Redmine no responde, se acepta. Los tickets que no son números (los "HD-..." anteriores) no se verifican ni se comentan.
- **Ticket cerrado** (un ticket cerrado no acepta comentarios):
  - Si el equipo entra o sigue en Mantenimiento (ENTRADA con un ticket que ya estaba cerrado, envío o retorno de service, cambio de oficina asignada), PROSEGUIT lo **reabre en En curso** con el comentario y lo deja abierto: hay trabajo pendiente.
  - Si el trabajo terminó (SALIDA, pasar a Stock, mandar a Depósito, entrega de reemplazo), deja el comentario y lo pasa a **Resuelta**. PROSEGUIT no cierra tickets: eso queda para una persona en Redmine. Si el flujo de Redmine no deja pasar directo de cerrado a Resuelta, primero lo reabre en En curso y después lo resuelve.
  - La ficha dice qué pasó. Si quedó abierto porque no se pudo pasar a Resuelta, avisa "pasalo a Resuelta en Redmine". Si Redmine no deja reabrirlo (falta el permiso), la acción se registra igual y avisa "El ticket N está cerrado y Redmine no dejó reabrirlo".
- Si el comentario falla (Redmine caído), la acción se registra igual y la ficha avisa "No se pudo comentar en el ticket N". Ese comentario no se reintenta.

## Configuración

En el `.env.production` del servidor (sin estas dos variables queda apagado y las entradas quedan como "Ticket pendiente"):

| Variable | Valor |
|----------|-------|
| `REDMINE_URL` | `http://10.20.10.191` |
| `REDMINE_API_KEY` | API key del usuario PROSEGUIT de Redmine (*Mi cuenta › Clave de acceso API*). Nunca va al repo |
| `APP_PUBLIC_URL` | `http://10.20.10.91` (opcional: link a la ficha en el ticket) |
| `REDMINE_PROJECT`, `REDMINE_TRACKER_ID`, `REDMINE_STATUS_ID`, `REDMINE_PRIORITY_ID` | Opcionales; por defecto `soporte-informatico`, 3 (Soporte), 1 (Nueva), 2 (Normal) |
| `REDMINE_REOPEN_STATUS_ID` | Opcional; estado en el que se reabre un ticket cerrado. Por defecto 2 (En curso) |
| `REDMINE_RESOLVED_STATUS_ID` | Opcional; estado en el que queda un ticket cerrado cuando el trabajo terminó. Por defecto 3 (Resuelta) |

En Redmine, el usuario PROSEGUIT tiene que ser miembro de *Soporte Informático* con un rol que pueda crear peticiones y agregar notas (Técnico). Para los tickets cerrados, el flujo de trabajo de ese rol tiene que permitir pasar de *Cerrada* y *Rechazada* a *En curso* (y si se puede, directo a *Resuelta*), y de *En curso* a *Resuelta*, en todos los tipos de petición que usen los técnicos. No necesita poder cerrar tickets. La API REST de Redmine ya está habilitada.

Para ver si está andando: el log del backend dice "Creación de tickets en Redmine activada" al arrancar y "Ticket creado en Redmine" cada vez; los errores salen como "No se pudo crear el ticket en Redmine" con el motivo.

**En desarrollo no pongas la URL del Redmine real**: crearía tickets de verdad. Los tests usan un Redmine simulado (`backend/src/__tests__/redmine.integration.test.ts`).

## API de integración (consultas)

Desde v2.10.0. Sirve para que otro sistema consulte PROSEGUIT. Si algún sistema externo usara `pending-tickets` para crear tickets mientras PROSEGUIT también los crea, podría haber tickets duplicados: con la creación en Redmine activa, usar sólo las consultas.

### Acceso

- Base: `http://<servidor>/api/v1/integration` (mismo servidor y puerto que la app, vía nginx).
- Autenticación: encabezado **`X-Api-Key: <clave>`**. No usa usuarios ni vence a medianoche.
- La clave es `INTEGRATION_API_KEY` en el `.env.production` del servidor (32 caracteres o más; `openssl rand -hex 32`). Para revocarla se cambia y se reinicia el backend.
- Sin clave configurada, todo responde **503**. Clave incorrecta o ausente: **401**.
- Pensado para llamarse desde un servidor (no desde un navegador en otro dominio: no tiene CORS para `X-Api-Key`).

### Endpoints

#### `GET /pending-tickets` — entradas sin ticket

De la más vieja a la más nueva, hasta 200.

```json
{
  "data": [
    {
      "historialId": 5321,
      "fecha": "2026-12-18T14:01:22.000Z",
      "accion": "ENVIO_SOPORTE",
      "motivo": "No enciende",
      "comentario": null,
      "tecnico": { "nombre": "Ramiro Quesada", "ficha": 7844 },
      "equipo": { "id": 812, "serie": 1500, "tipo": "PC - Torre", "modelo": "HP ProDesk 400", "matricula": null, "ip": "10.0.0.25" },
      "oficinaOrigen":   { "id": 45, "nombre": "Dirección de Hacienda", "ruta": "Mercedes › Intendencia › Hacienda › Dirección de Hacienda" },
      "oficinaAsignada": { "id": 45, "nombre": "Dirección de Hacienda", "ruta": "Mercedes › Intendencia › Hacienda › Dirección de Hacienda" }
    }
  ]
}
```

- `oficinaOrigen`: de dónde salió el equipo. `oficinaAsignada`: a qué oficina pertenece.
- La ficha del equipo en la app es `http://<servidor>/equipos/<equipo.id>`.

#### `PUT /history/:historialId/ticket` — devolver el número creado

Body: `{ "ticket": "1234" }` (texto, 1 a 50 caracteres).

| Respuesta | Cuándo |
|-----------|--------|
| `200 { historialId, ticket, ticketPendiente: false }` | Guardado. También si se repite el mismo pedido con el mismo número (se puede reintentar sin miedo) |
| `409` | El registro ya tiene **otro** número, o no estaba esperando ticket |
| `404` | No existe ese registro |
| `400` | Falta el ticket o es muy largo |

#### `GET /equipment/:serie` — ficha de un equipo por número de serie

Tipo, modelo, matrícula, IP, MAC, estado actual (`ACTIVO`, `EN_REPARACION`, `DISPONIBLE`, `EN_DEPOSITO`, `NUEVO`, `PRESTADO`, `EN_SERVICIO_EXTERNO`), ubicación actual, oficina asignada y los últimos 50 movimientos (con `ticket` y `ticketPendiente`). 404 si no existe.

#### `GET /tickets/:ticket` — qué movimientos tienen ese ticket

Búsqueda **exacta** del número (`1234` no trae `12345`). Devuelve `{ data: [...] }` con fecha, acción, motivo, técnico y equipo (`id`, `serie`, `modelo`, `tipoEquipo`).

### Flujo para un programa externo (el plan de v2.10.0, hoy no se usa)

```
cada N minutos:
  GET /pending-tickets
  por cada registro:
    crear el issue en Redmine (con serie, tipo, oficina, motivo, técnico)
    PUT /history/{historialId}/ticket  { "ticket": "<id del issue>" }
```

- Si el programa se cae entre crear el issue y el PUT, al volver va a ver el registro todavía pendiente: conviene guardar de su lado qué `historialId` ya tiene issue (o poner el `historialId` en un campo del issue) para no crearlo dos veces.
- El número de ticket se guarda como texto: mandar sólo el número del issue, sin `#`, para que coincida con lo que escriben los técnicos cuando contestan "Sí".

### Prueba local

1. En `backend/.env`: `INTEGRATION_API_KEY=clave-de-prueba-local` y reiniciar el backend.
2. Hacer una ENTRADA con "No hay ticket" desde la app (http://localhost:5173).
3. `curl -H "X-Api-Key: clave-de-prueba-local" http://localhost:3001/api/v1/integration/pending-tickets`

El test de integración `Paso 4a` (`backend/src/__tests__/equipment.integration.test.ts`) recorre este mismo circuito.
