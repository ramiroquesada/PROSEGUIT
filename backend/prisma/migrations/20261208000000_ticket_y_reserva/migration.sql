-- Nº de ticket de la mesa de ayuda en el historial de equipos
ALTER TABLE "historial" ADD COLUMN "ticket" VARCHAR(50);
CREATE INDEX "historial_ticket_idx" ON "historial"("ticket");

-- Reserva de equipos dentro del Stock
ALTER TABLE "equipo" ADD COLUMN "reservado_para_id" INTEGER;
ALTER TABLE "equipo" ADD COLUMN "reservado_nota" VARCHAR(200);
ALTER TABLE "equipo" ADD COLUMN "reservado_desde" TIMESTAMP(3);
ALTER TABLE "equipo" ADD CONSTRAINT "equipo_reservado_para_id_fkey"
  FOREIGN KEY ("reservado_para_id") REFERENCES "oficina"("id") ON DELETE SET NULL ON UPDATE CASCADE;
