# Documentación de `docs/`

La referencia técnica vigente es [CLAUDE.md](../CLAUDE.md) en la raíz. Si algo de esta carpeta la contradice, vale CLAUDE.md (y, en última instancia, el código).

## Vigentes

| Documento | Contenido |
|-----------|-----------|
| [INTEGRACION_TICKETS.md](INTEGRACION_TICKETS.md) | API para el sistema de tickets (Redmine): clave, endpoints, flujo de las ENTRADAS sin ticket |
| [VERSIONADO_Y_DEPLOY.md](VERSIONADO_Y_DEPLOY.md) | Cómo se numera una versión, `release:check`, `scripts/deploy.sh`, backups y vuelta atrás |
| [MOVIMIENTO_INDIVIDUAL_OFICINAS.md](MOVIMIENTO_INDIVIDUAL_OFICINAS.md) | "Mover oficina" desde Ubicaciones y sus garantías (transacción, auditoría) |
| [REGISTRO_ANOMALIAS_MIGRACION.md](REGISTRO_ANOMALIAS_MIGRACION.md) | Tablas `ejecucion_migracion` / `anomalia_migracion` que deja la importación desde seguit v1 |
| `screenshots/` | Capturas usadas en el README (de versiones anteriores) |

## Históricos

Se conservan como registro de decisiones. Describen el proyecto **en la fecha que indican** y pueden no coincidir con el estado actual (por ejemplo, antes de existir Stock, Depósito como descarte o el nivel Edificio).

| Documento | Fecha | Qué fue |
|-----------|-------|---------|
| [PLAN_PUESTA_EN_PRODUCCION.md](PLAN_PUESTA_EN_PRODUCCION.md) | 06/09/2026 | Plan de estabilización previo a producción |
| [BACKLOG_ESTABILIZACION.md](BACKLOG_ESTABILIZACION.md) | sep 2026 | Tickets de ese plan |
| [BASELINE_ESTABILIZACION_2026-09-06.md](BASELINE_ESTABILIZACION_2026-09-06.md) | 06/09/2026 | Línea base antes de estabilizar |
| [AUDITORIA_DATOS_2026-09-06.md](AUDITORIA_DATOS_2026-09-06.md) | 06/09/2026 | Auditoría de datos de un ensayo de migración |
| [AUDITORIA_DEPENDENCIAS_2026-09-06.md](AUDITORIA_DEPENDENCIAS_2026-09-06.md) | 06/09/2026 | Auditoría de dependencias npm |
| [QA_INTEGRACION_2026-09-07.md](QA_INTEGRACION_2026-09-07.md) | 07/09/2026 | Primera batería de tests de integración |
| [FLUJO_EQUIPOS_Y_PROXIMO_DEPLOY.md](FLUJO_EQUIPOS_Y_PROXIMO_DEPLOY.md) | 08/09/2026 | Oficina actual vs asignada y plan del corte desde v1 (el corte ya se hizo) |
| `superpowers/specs/`, `superpowers/plans/` | mar–abr 2026 | Diseños y planes de implementación de funciones ya terminadas (ficha, dashboard, ciclo de vida, fotos, licencias, plantillas, carga masiva) |
