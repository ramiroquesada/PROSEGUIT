# Integración con el sistema de tickets (Redmine)

Desde v2.10.0. Para el programa que conecta Redmine con PROSEGUIT.

## Qué hace PROSEGUIT

Cuando un técnico registra una **ENTRADA** (el equipo entra a Mantenimiento), PROSEGUIT pregunta siempre:

> ¿Hay un ticket relacionado?

- **Sí** → se escribe el número y queda guardado en el historial (`ticket`).
- **No** → la entrada queda **pendiente de ticket** (`ticketPendiente = true`). El sistema de tickets la levanta, crea el ticket en Redmine y devuelve el número a PROSEGUIT, que lo guarda en ese mismo registro y lo saca de pendientes.

En la ficha del equipo, mientras tanto, el historial muestra "Ticket pendiente"; cuando llega el número, muestra "Ticket 1234".

Las demás acciones (SALIDA, pasar a stock, etc.) siguen con el ticket opcional y no generan pendientes.

## Acceso

- Base: `http://<servidor>/api/v1/integration` (mismo servidor y puerto que la app, vía nginx).
- Autenticación: encabezado **`X-Api-Key: <clave>`**. No usa usuarios ni vence a medianoche.
- La clave es `INTEGRATION_API_KEY` en el `.env.production` del servidor (32 caracteres o más; `openssl rand -hex 32`). Para revocarla se cambia y se reinicia el backend.
- Sin clave configurada, todo responde **503**. Clave incorrecta o ausente: **401**.
- Pensado para llamarse desde un servidor (no desde un navegador en otro dominio: no tiene CORS para `X-Api-Key`).

## Endpoints

### `GET /pending-tickets` — entradas sin ticket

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

### `PUT /history/:historialId/ticket` — devolver el número creado

Body: `{ "ticket": "1234" }` (texto, 1 a 50 caracteres).

| Respuesta | Cuándo |
|-----------|--------|
| `200 { historialId, ticket, ticketPendiente: false }` | Guardado. También si se repite el mismo pedido con el mismo número (se puede reintentar sin miedo) |
| `409` | El registro ya tiene **otro** número, o no estaba esperando ticket |
| `404` | No existe ese registro |
| `400` | Falta el ticket o es muy largo |

### `GET /equipment/:serie` — ficha de un equipo por número de serie

Tipo, modelo, matrícula, IP, MAC, estado actual (`ACTIVO`, `EN_REPARACION`, `DISPONIBLE`, `EN_DEPOSITO`, `NUEVO`, `PRESTADO`, `EN_SERVICIO_EXTERNO`), ubicación actual, oficina asignada y los últimos 50 movimientos (con `ticket` y `ticketPendiente`). 404 si no existe.

### `GET /tickets/:ticket` — qué movimientos tienen ese ticket

Búsqueda **exacta** del número (`1234` no trae `12345`). Devuelve `{ data: [...] }` con fecha, acción, motivo, técnico y equipo (`id`, `serie`, `modelo`, `tipoEquipo`).

## Flujo recomendado para el programa

```
cada N minutos:
  GET /pending-tickets
  por cada registro:
    crear el issue en Redmine (con serie, tipo, oficina, motivo, técnico)
    PUT /history/{historialId}/ticket  { "ticket": "<id del issue>" }
```

- Si el programa se cae entre crear el issue y el PUT, al volver va a ver el registro todavía pendiente: conviene guardar de su lado qué `historialId` ya tiene issue (o poner el `historialId` en un campo del issue) para no crearlo dos veces.
- El número de ticket se guarda como texto: mandar sólo el número del issue, sin `#`, para que coincida con lo que escriben los técnicos cuando contestan "Sí".

## Prueba local

1. En `backend/.env`: `INTEGRATION_API_KEY=clave-de-prueba-local` y reiniciar el backend.
2. Hacer una ENTRADA con "No hay ticket" desde la app (http://localhost:5173).
3. `curl -H "X-Api-Key: clave-de-prueba-local" http://localhost:3001/api/v1/integration/pending-tickets`

El test de integración `Paso 4a` (`backend/src/__tests__/equipment.integration.test.ts`) recorre este mismo circuito.
