-- Oficina única de Depósito (descarte / en desuso), del sistema como Mantenimiento y Stock.
-- La usa el botón "Mandar a depósito" de la ficha. En producción ya existe (viene de v1);
-- esto sólo la crea en bases que no la tengan, en la misma sección que Soporte
-- (o Mantenimiento, o la primera sección existente).
INSERT INTO "oficina" ("nombre", "seccion_id", "tipo")
SELECT
  'Depósito',
  COALESCE(
    (SELECT "seccion_id" FROM "oficina" WHERE "tipo" = 'SOPORTE'::"tipo_oficina" ORDER BY "id" LIMIT 1),
    (SELECT "seccion_id" FROM "oficina" WHERE "tipo" = 'MANTENIMIENTO'::"tipo_oficina" ORDER BY "id" LIMIT 1),
    (SELECT "id" FROM "seccion" ORDER BY "id" LIMIT 1)
  ),
  'DEPOSITO'::"tipo_oficina"
WHERE NOT EXISTS (
  SELECT 1 FROM "oficina" WHERE "tipo" = 'DEPOSITO'::"tipo_oficina"
)
AND EXISTS (SELECT 1 FROM "seccion")
-- Evita chocar con @@unique([nombre, seccion_id]) si ya había una con ese nombre.
AND NOT EXISTS (
  SELECT 1 FROM "oficina" WHERE lower(trim("nombre")) IN ('depósito', 'deposito')
);

-- Si alguien ya la había creado a mano con ese nombre, se marca como DEPOSITO.
UPDATE "oficina"
SET "tipo" = 'DEPOSITO'::"tipo_oficina"
WHERE "id" = (
  SELECT "id" FROM "oficina"
  WHERE lower(trim("nombre")) IN ('depósito', 'deposito')
  ORDER BY "id" LIMIT 1
)
AND NOT EXISTS (SELECT 1 FROM "oficina" WHERE "tipo" = 'DEPOSITO'::"tipo_oficina");
