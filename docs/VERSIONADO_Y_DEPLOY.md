# Versionado y despliegue

## Versión actual

La versión preparada es **2.10.0**. Se muestra como `v2.10.0` en la barra lateral y en la pantalla de ingreso. El backend también la informa en `GET /api/v1/health`.

La versión de la aplicación debe coincidir en:

- `package.json`
- `backend/package.json`
- `frontend/package.json`

`packages/shared/package.json` conserva su versión propia porque es una biblioteca interna, no la versión desplegada de la aplicación.

## Criterio para aumentarla

- **PATCH** (`2.1.0` → `2.1.1`): corrección compatible, sin nueva función relevante.
- **MINOR** (`2.1.0` → `2.2.0`): mejora o función nueva compatible.
- **MAJOR** (`2.1.0` → `3.0.0`): cambio incompatible que exige una migración o procedimiento especial.

Para preparar una versión:

1. Actualizar la misma versión en los tres manifiestos indicados.
2. Ejecutar `npm install --package-lock-only --ignore-scripts` para sincronizar el lockfile.
3. Agregar la versión y sus cambios a `CHANGELOG.md`.
4. Ejecutar `npm run release:check`.
5. Crear el commit y, una vez elegido como release, la etiqueta Git `vMAJOR.MINOR.PATCH`.

`npm run version:check` falla si los tres números no coinciden. La compilación del frontend toma el número desde el `package.json` raíz, por lo que no hay textos de versión que modificar a mano.

## Procedimiento para el próximo despliegue

La única rama de despliegue es `main`. El procedimiento reproducible para el servidor con Docker Compose es:

```bash
./scripts/deploy.sh
```

El script exige un árbol de trabajo limpio, actualiza `main` con `git pull --ff-only`, crea y comprueba un backup de PostgreSQL y `uploads/`, reconstruye los servicios, aplica las migraciones mediante el arranque del backend y valida `GET /api/v1/health` contra la versión del release. Los backups quedan fuera de Git en `backups/` (o en la ruta indicada por `BACKUPS_ROOT`).

Solo para una instalación inicial sin servicios ni datos previos se permite:

```bash
./scripts/deploy.sh --first-deploy
```

No se debe ejecutar `npm run migrate:v1` ni `prisma db push` contra la base existente. `npm run release:check` ya fue aprobado antes de publicar el código; no debe repetirse conectado a producción porque la integración crea una base descartable y requiere permisos para crear bases.

Comprobación posterior en el despliegue Docker (cambiar el puerto si `HTTP_PORT` no es 80):

```bash
curl http://localhost/api/v1/health
```

En una instalación nativa con el backend expuesto directamente en su puerto predeterminado se usa `curl http://localhost:3001/api/v1/health`.

La respuesta debe incluir `"status":"ok"` y la versión del release (hoy `"version":"2.10.0"`). La barra lateral también debe mostrar esa versión. Luego conviene probar ingreso, apertura de un equipo, ENTRADA, SALIDA y cambio de oficina con un equipo de prueba controlado.

## Paso único posterior al deploy del control de stock (v2.4.0, ya aplicado)

> Histórico: se corrió en producción el 18/11/2026. Se deja como referencia del script.

La versión que incorpora el Stock no mueve ningún equipo existente: sólo agrega columnas y tipos, y crea la oficina "Stock disponible". Los equipos NUEVO que quedaron en espera en Mantenimiento con el flujo anterior se pasan a Stock **a mano, una sola vez**, después de que `deploy.sh` terminó bien:

```bash
# 1. Vista previa: lista qué equipos se moverían y cuáles quedan para revisar. No cambia nada.
docker compose -f docker-compose.prod.yml --env-file .env.production exec backend node dist/scripts/pasar-nuevos-a-stock.js

# 2. Aplicar, sólo si la lista es correcta.
docker compose -f docker-compose.prod.yml --env-file .env.production exec backend node dist/scripts/pasar-nuevos-a-stock.js --apply
```

- Por defecto toma sólo los NUEVO asignados a oficinas de Soporte; `--todas-las-oficinas` incluye el resto.
- Nunca mueve equipos con uso previo en su historial; esos aparecen como "revisar a mano".
- Todo ocurre en una transacción: si un equipo cambió entre la vista previa y la aplicación, no se mueve ninguno.
- Correrlo de nuevo no hace nada (ya no quedan candidatos). El historial queda a nombre del primer ADMIN activo o del usuario indicado con `--ficha=NNNN`.

## Rollback

Si el servicio no arranca y todavía no se realizaron movimientos con la versión nueva, volver a la imagen o commit anterior y conservar el backup. Si la versión nueva tenía migraciones y ya hubo movimientos con ella, el código anterior puede no entender la base: la vuelta atrás correcta es restaurar el backup que `deploy.sh` tomó antes de actualizar (ver "Restaurar un backup" más abajo), sabiendo que se pierde lo cargado desde entonces. Las migraciones de este proyecto son aditivas, así que si la versión no tenía migraciones alcanza con volver al commit anterior.

## Backups diarios

Además del backup que hace `deploy.sh` antes de cada actualización, `scripts/backup.sh` guarda todos los días la base (`pg_dump -Fc`) y las fotos (`uploads.tar.gz`) en `backups/diario/<AAAAMMDDTHHMMSSZ>/`, y borra los que tienen más de `KEEP_DAYS` días (14 por defecto). Si falla a mitad no deja un backup incompleto.

Programarlo una vez en el servidor con `crontab -e`:

```bash
30 2 * * * cd /ruta/a/proseguit && ./scripts/backup.sh >> backups/diario/backup.log 2>&1
```

Conviene copiar `backups/` a otro equipo o disco de vez en cuando: si se rompe el disco del servidor, los backups se pierden con él.

### Restaurar un backup

```bash
# Base de datos (reemplaza el contenido actual)
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  pg_restore -U proseguit -d proseguit --clean --if-exists --no-owner < backups/diario/<carpeta>/postgres.dump

# Fotos
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T backend \
  sh -c 'tar -C /app/backend/uploads -xzf -' < backups/diario/<carpeta>/uploads.tar.gz
```
