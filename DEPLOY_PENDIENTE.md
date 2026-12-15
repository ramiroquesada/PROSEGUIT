# Deploy pendiente — v2.8.0 (Edificios)

Agrega el nivel **Edificio** (lugar físico) entre Ciudad y Sección:
`Ciudad › Edificio › Sección › Oficina` (ej. `Mercedes › Intendencia › Informática › Soporte`).

## 1. Deploy

```bash
./scripts/deploy.sh
```

La migración `20261215000000_add_edificio` se aplica sola al arrancar el backend. No borra nada:
crea un edificio **General** en cada ciudad y cuelga de él todas las secciones actuales.
En producción todo queda como `Mercedes › General › General › (oficinas)` y la app funciona igual que antes.
Las oficinas no cambian de id: equipos, historial, préstamos, usuarios e insumos no se tocan.

### Verificación

```bash
curl http://localhost/api/v1/health          # "version":"2.8.0"
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  psql -U proseguit -d proseguit -c \
  "SELECT e.nombre AS edificio, count(s.id) AS secciones FROM edificio e LEFT JOIN seccion s ON s.edificio_id = e.id GROUP BY e.nombre;"
```

Debe listar el edificio General con todas las secciones. En la app, **Ubicaciones** muestra cuatro columnas
(Ciudad, Edificio, Sección, Oficina) y la ficha de un equipo muestra la ruta con el edificio.

## 2. Exportar la planilla para reorganizar (no cambia nada)

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T backend \
  node dist/scripts/reorganizar-ubicaciones.js --exportar > planilla-ubicaciones.csv
```

Entregarle `planilla-ubicaciones.csv` a Ramiro. Él completa "Nuevo edificio", "Nueva sección" y "Nuevo nombre"
en Excel. **Hasta acá llega el deploy**: la reorganización se hace cuando la planilla esté lista.

## 3. Aplicar la planilla (sólo con la planilla completa y confirmación de Ramiro)

```bash
# Vista previa: muestra cada movimiento y los edificios/secciones a crear; no cambia nada
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T backend \
  node dist/scripts/reorganizar-ubicaciones.js --planilla=- < planilla-ubicaciones.csv

# Aplicar (una sola transacción) y borrar las secciones/edificios que quedaron vacíos
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T backend \
  node dist/scripts/reorganizar-ubicaciones.js --planilla=- --apply --limpiar-vacios < planilla-ubicaciones.csv
```

Si la vista previa muestra errores (id inexistente, dos oficinas con el mismo nombre en la misma sección), no se aplica
nada: corregir la planilla y repetir. Se puede aplicar de a partes: las filas vacías no cambian.

Una vez desplegada la versión (paso 1) y entregada la planilla (paso 2), borrar este archivo.
