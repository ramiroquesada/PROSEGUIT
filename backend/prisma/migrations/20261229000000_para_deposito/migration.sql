-- Equipos marcados para llevar al Depósito: siguen donde están hasta el traslado
ALTER TABLE "equipo" ADD COLUMN "para_deposito_desde" TIMESTAMP(3);
ALTER TABLE "equipo" ADD COLUMN "para_deposito_motivo" TEXT;
