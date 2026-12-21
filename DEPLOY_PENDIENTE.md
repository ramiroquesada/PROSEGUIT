# Deploy pendiente — v2.11.0

Pasos propios de esta versión, además del procedimiento normal (`./scripts/deploy.sh`, ver docs/VERSIONADO_Y_DEPLOY.md). Borrar este archivo una vez desplegada.

## Qué cambia

- Al confirmar una ENTRADA con "No hay ticket", **PROSEGUIT crea el ticket en Redmine** (http://10.20.10.191, proyecto Soporte Informático, tipo Soporte, estado Nueva, prioridad Normal, sin asignar) y guarda el número. Si Redmine falla, la entrada queda "Ticket pendiente" y se reintenta cada 10 minutos.
- Todo el paso por Mantenimiento (SALIDA, service, pase a stock o depósito) hereda el ticket de la ENTRADA y puede dejar un comentario en él; el equipo de reemplazo desde Stock puede usar el ticket del equipo que reemplaza.
- Sin migraciones ni scripts de datos.
- Variables nuevas en `.env.production`: `REDMINE_URL`, `REDMINE_API_KEY`, `APP_PUBLIC_URL` (y opcionales `REDMINE_PROJECT`, `REDMINE_TRACKER_ID`, `REDMINE_STATUS_ID`, `REDMINE_PRIORITY_ID`). Sin URL o sin clave queda apagado y todo funciona como en v2.10.0.
- Detalle en `docs/INTEGRACION_TICKETS.md`.

## Antes (lo hace Ramiro en Redmine)

- Crear el usuario **PROSEGUIT** en Redmine, sumarlo al proyecto Soporte Informático con el rol **Técnico**, entrar con él y copiar su API key (*Mi cuenta › Clave de acceso API*).
- La clave se pasa al agente del servidor por un medio privado; nunca va al repositorio.

## Pasos

1. Deploy normal con `./scripts/deploy.sh`. Si todavía no está la API key, se puede desplegar igual: queda apagado.
2. Contar las entradas que esperan ticket (todas las ENTRADAS "sin ticket" desde el 18/12), porque **al activar Redmine se crean tickets para todas ellas en el primer minuto**:
   ```bash
   docker compose -f docker-compose.prod.yml exec -T postgres sh -c \
     'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select count(*) from historial where ticket_pendiente"'
   ```
   Si hay alguna, avisarle a Ramiro con la cantidad y **esperar su confirmación** antes del paso 3.
3. Agregar en `.env.production` y recrear el backend:
   ```bash
   # REDMINE_URL=http://10.20.10.191
   # REDMINE_API_KEY=<la clave del usuario PROSEGUIT>
   # APP_PUBLIC_URL=http://10.20.10.91
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d backend
   ```
4. Verificar:
   ```bash
   curl http://localhost/api/v1/health      # "version":"2.11.0"
   # El contenedor llega a Redmine y la clave es válida (200 = bien, 401 = clave mala, sin respuesta = red):
   docker compose -f docker-compose.prod.yml exec -T backend node -e \
     "fetch(process.env.REDMINE_URL+'/issues.json?limit=1',{headers:{'X-Redmine-API-Key':process.env.REDMINE_API_KEY}}).then(r=>console.log(r.status)).catch(e=>console.log('ERROR',e.message))"
   docker compose -f docker-compose.prod.yml logs backend | grep -i redmine   # "Creación de tickets en Redmine activada"
   ```
   **No crear tickets de prueba**: el Redmine es el real. La primera ENTRADA sin ticket que haga un técnico sirve de prueba (Ramiro la mira en Redmine).
5. Informar: commit desplegado, carpeta del backup, conteos de antes y después, cantidad de pendientes y resultado de las verificaciones. **No** incluir la API key de Redmine en el informe.
