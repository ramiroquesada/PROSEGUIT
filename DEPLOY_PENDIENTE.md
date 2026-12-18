# Deploy pendiente — v2.10.0

Pasos propios de esta versión, además del procedimiento normal (`./scripts/deploy.sh`, ver docs/VERSIONADO_Y_DEPLOY.md). Borrar este archivo una vez desplegada.

## Qué cambia

- La ENTRADA pregunta por el ticket; sin ticket queda pendiente para el sistema de tickets.
- API de integración `/api/v1/integration` con clave propia (`X-Api-Key`).
- Migración aditiva `20261218000000_ticket_pendiente` (columna con default `false`). Se aplica sola al arrancar el backend; no toca datos.

## Pasos

1. Deploy normal con `./scripts/deploy.sh`. No requiere scripts de datos.
2. **La integración queda apagada** hasta configurar la clave: es lo esperado si el programa de Julián todavía no está listo. La app funciona igual (la pregunta del ticket aparece y las entradas "sin ticket" se acumulan como pendientes).
3. Cuando Ramiro lo confirme, habilitarla:
   ```bash
   openssl rand -hex 32          # generar la clave
   # agregar en .env.production:  INTEGRATION_API_KEY=<la clave>
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d backend
   ```
   La clave se le pasa a Julián por un canal privado; nunca va al repositorio.
4. Verificar:
   ```bash
   curl http://localhost/api/v1/health                      # "version":"2.10.0"
   curl -H "X-Api-Key: <la clave>" http://localhost/api/v1/integration/pending-tickets   # 200 {"data":[...]}
   curl http://localhost/api/v1/integration/pending-tickets                              # 401 (o 503 si no hay clave)
   ```
5. En la app: abrir un equipo de prueba, ENTRADA, comprobar que pregunta por el ticket.
