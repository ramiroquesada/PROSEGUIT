-- ENTRADA sin ticket: queda pendiente hasta que el sistema de tickets (Redmine)
-- lo cree y devuelva el número por la API de integración.
ALTER TABLE "historial" ADD COLUMN "ticket_pendiente" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "historial_ticket_pendiente_idx" ON "historial"("ticket_pendiente");
