-- Nivel "Edificio" (lugar físico) entre Ciudad y Sección: Ciudad › Edificio › Sección › Oficina.
-- Sin pérdida de datos: cada ciudad con secciones recibe un edificio "General" y todas sus
-- secciones pasan a colgar de él. Las oficinas no cambian de id, así que equipos, historial,
-- préstamos, usuarios e insumos quedan intactos. La reorganización real se hace después con
-- el script reorganizar-ubicaciones o desde la pantalla de Ubicaciones.

CREATE TABLE "edificio" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "ciudad_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "edificio_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "edificio_nombre_ciudad_id_key" ON "edificio"("nombre", "ciudad_id");

ALTER TABLE "edificio" ADD CONSTRAINT "edificio_ciudad_id_fkey"
  FOREIGN KEY ("ciudad_id") REFERENCES "ciudad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "edificio" ("nombre", "ciudad_id")
SELECT 'General', c."id"
FROM "ciudad" c
WHERE EXISTS (SELECT 1 FROM "seccion" s WHERE s."ciudad_id" = c."id");

ALTER TABLE "seccion" ADD COLUMN "edificio_id" INTEGER;

UPDATE "seccion" s
SET "edificio_id" = e."id"
FROM "edificio" e
WHERE e."ciudad_id" = s."ciudad_id" AND e."nombre" = 'General';

ALTER TABLE "seccion" ALTER COLUMN "edificio_id" SET NOT NULL;

ALTER TABLE "seccion" ADD CONSTRAINT "seccion_edificio_id_fkey"
  FOREIGN KEY ("edificio_id") REFERENCES "edificio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP INDEX "seccion_nombre_ciudad_id_key";
ALTER TABLE "seccion" DROP CONSTRAINT "seccion_ciudad_id_fkey";
ALTER TABLE "seccion" DROP COLUMN "ciudad_id";

CREATE UNIQUE INDEX "seccion_nombre_edificio_id_key" ON "seccion"("nombre", "edificio_id");

-- Registro de movimientos de ubicación: foto del edificio de origen y destino.
ALTER TABLE "movimiento_ubicacion"
  ADD COLUMN "origen_edificio_id" INTEGER,
  ADD COLUMN "origen_edificio_nombre" VARCHAR(100),
  ADD COLUMN "destino_edificio_id" INTEGER,
  ADD COLUMN "destino_edificio_nombre" VARCHAR(100);
