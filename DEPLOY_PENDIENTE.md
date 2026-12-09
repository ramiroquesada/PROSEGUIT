# Deploy pendiente: v2.5.0 — auditoría y mejoras

> **Para el agente que actualiza el servidor de producción (opencode u otro).**
> Leé esto completo antes de ejecutar nada. Cuando el deploy y los pasos manuales estén cerrados,
> avisale a Ramiro; él decide si se borra este archivo en un commit posterior (no lo borres vos en el servidor).

## Qué trae esta versión (v2.5.0)

El detalle completo está en `CHANGELOG.md`. En resumen:

- Tipos de equipo administrables, búsqueda global (Ctrl+K), alertas en el dashboard, stock mínimo de insumos.
- Préstamos con fecha de devolución prevista, exportación a CSV y hoja de entrega imprimible.
- Correcciones de seguridad (subida de fotos, sesiones) y de concurrencia en las acciones de equipo.
- Scripts nuevos: `reparar-datos`, `limpiar-fotos` y `scripts/backup.sh`.

## Cambios en la base (se aplican solos)

Tres migraciones **aditivas**, aplicadas por el backend al arrancar (`prisma migrate deploy`):

| Migración | Qué hace |
|-----------|----------|
| `20261208000000_ticket_y_reserva` | Columna nula `historial.ticket` y tres columnas nulas de reserva en `equipo`. |
| `20261208000100_prestamo_devolucion_prevista` | Columna nula `prestamo.fecha_devolucion_prevista`. |
| `20261208000200_insumo_stock_minimo` | Columna nula `insumo.stock_minimo`. |

No modifican ni borran filas existentes.

## Pasos

Trabajar en el directorio del repo en el servidor, en la rama `main`.

0. **Anotar la versión que está corriendo hoy**, antes de tocar nada, y pasársela a Ramiro (debería ser 2.4.0):

   ```bash
   curl http://127.0.0.1:${HTTP_PORT:-80}/api/v1/health
   ```

1. **Deploy normal**, con el script de siempre (exige árbol limpio, hace backup, `git pull --ff-only`, rebuild y health check):

   ```bash
   ./scripts/deploy.sh
   ```

   Si falla, **no sigas**: mostrale la salida a Ramiro. Los backups quedan en `backups/`.

2. **Comprobar** que respondió bien: `"status":"ok"`, `"version":"2.5.0"` y la base conectada.

   ```bash
   curl http://127.0.0.1:${HTTP_PORT:-80}/api/v1/health
   ```

3. **Vista previa de la reparación de datos heredados de v1** (no modifica nada):

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production exec backend node dist/scripts/reparar-datos.js
   ```

   Lista los préstamos activos duplicados que se cerrarían (por equipo queda activo sólo el más reciente) y los textos con doble codificación que se corregirían ("GenÃ©rica" → "Genérica"). **Mostrale a Ramiro la salida completa.**

4. **Aplicar sólo si Ramiro lo confirma explícitamente** después de ver la vista previa. Puede pedir una sola de las dos reparaciones:

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production exec backend node dist/scripts/reparar-datos.js --apply --prestamos --textos
   ```

   Es una sola transacción: se aplica todo o nada.

5. **Backups diarios**: proponerle a Ramiro programar el script en cron (no lo programes sin su OK). Línea sugerida, con la ruta real del repo:

   ```bash
   30 2 * * * cd /ruta/a/proseguit && ./scripts/backup.sh >> backups/diario/backup.log 2>&1
   ```

   Antes, probarlo una vez a mano (`./scripts/backup.sh`) y mostrar la salida: tiene que crear `backups/diario/<fecha>/` con `postgres.dump` y `uploads.tar.gz`.

6. **Opcional — limpieza de fotos**, sólo la vista previa (no modifica nada):

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production exec backend node dist/scripts/limpiar-fotos.js
   ```

   Si Ramiro quiere aplicarla, se agrega `--apply`.

## Si algo sale mal

Las migraciones sólo agregan columnas nulas: volver al commit anterior y reconstruir no rompe la base. El procedimiento de rollback está en `docs/VERSIONADO_Y_DEPLOY.md`.
