# Instrucciones para agentes

La documentación completa del proyecto está en [CLAUDE.md](CLAUDE.md): reglas de negocio, convenciones, estructura y migraciones. Leela antes de tocar código. El [README.md](README.md) tiene el resumen, cómo levantar el entorno y el mapa de la API; [docs/README.md](docs/README.md) dice qué documentos de `docs/` están vigentes y cuáles son históricos.

Idioma: la UI, los commits y la documentación van en español (Uruguay).

## Si vas a desarrollar o integrar

- Entorno local: `npm install`, `npm run db:up`, `npm run db:migrate`, `npm run db:seed`, `npm run dev`. La base local arranca vacía; los datos reales sólo están en producción.
- Antes de proponer un cambio: `npm test` (unitarios) y, si tocás base o rutas, `cd backend && npm run test:integration`.
- Tickets: PROSEGUIT crea los tickets en Redmine por su cuenta; la API de integración (clave `X-Api-Key`, sin usuarios) queda para consultas. Todo en [docs/INTEGRACION_TICKETS.md](docs/INTEGRACION_TICKETS.md). Para cualquier otro uso de la API, leé "Usar la API desde otro sistema" en el [README.md](README.md#usar-la-api-desde-otro-sistema).
- Nunca conectarse directo a la base de producción.

## Si te piden actualizar / deployar producción

1. Si existe [DEPLOY_PENDIENTE.md](DEPLOY_PENDIENTE.md) en la raíz, **leelo primero y seguilo**: tiene los pasos específicos de la versión nueva, incluidos los pasos manuales que requieren confirmación de Ramiro.
2. El procedimiento general está en [docs/VERSIONADO_Y_DEPLOY.md](docs/VERSIONADO_Y_DEPLOY.md): se deploya con `./scripts/deploy.sh` desde `main`.
3. Nunca correr `npm run migrate:v1`, `prisma db push` ni el seed contra la base de producción, ni modificar archivos versionados en el servidor.
