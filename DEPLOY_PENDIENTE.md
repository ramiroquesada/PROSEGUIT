# Deploy pendiente: v2.6.0 — cierre diario de sesiones e índice de préstamos

> **Para el agente que actualiza el servidor de producción (opencode u otro).**
> Leé esto completo antes de ejecutar nada. Cuando termines, avisale a Ramiro; él decide si se
> borra este archivo en un commit posterior (no lo borres vos en el servidor).

## Qué trae esta versión (v2.6.0)

- **Las sesiones se cierran todos los días a las 00:00** (hora de Uruguay). Es sólo código: no hay
  cron ni nada que programar. Las sesiones abiertas antes del deploy siguen hasta la primera medianoche.
- **Índice único de préstamos activos** (migración `20261209000000_prestamo_activo_unico`): la base
  no acepta dos préstamos activos para el mismo equipo. Se aplica solo al arrancar el backend.
  Requiere que no haya duplicados: se cerraron el 09/12/2026 con `reparar-datos --apply --prestamos`.

## Pasos

Trabajar en el directorio del repo en el servidor, en la rama `main`.

0. **Anotar la versión que está corriendo hoy** (debería ser 2.5.0):

   ```bash
   curl http://127.0.0.1:${HTTP_PORT:-80}/api/v1/health
   ```

1. **Comprobar que no volvió a haber préstamos activos duplicados** (vista previa, no modifica nada):

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production exec backend node dist/scripts/reparar-datos.js
   ```

   Tiene que decir `PRÉSTAMOS A CERRAR: 0`. Si lista alguno, **no sigas**: mostrale la salida a Ramiro
   (con duplicados la migración falla y el backend no arranca).

2. **Deploy normal**:

   ```bash
   ./scripts/deploy.sh
   ```

   Si falla, **no sigas**: mostrale la salida a Ramiro. Los backups quedan en `backups/`.

3. **Comprobar** `"status":"ok"`, `"version":"2.6.0"` y la base conectada:

   ```bash
   curl http://127.0.0.1:${HTTP_PORT:-80}/api/v1/health
   ```

4. **Comprobar que el índice existe**:

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d prestamo"'
   ```

   En "Indexes" tiene que aparecer `"prestamo_equipo_activo_key" UNIQUE, btree (equipo_id) WHERE activo`.

## Si algo sale mal

La migración sólo agrega un índice. Si el backend no arranca por esa migración (duplicados), mostrale
los logs a Ramiro (`docker compose -f docker-compose.prod.yml logs backend`). El rollback está en
`docs/VERSIONADO_Y_DEPLOY.md`.
