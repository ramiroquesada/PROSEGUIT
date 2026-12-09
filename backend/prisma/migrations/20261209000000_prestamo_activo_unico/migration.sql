-- Un solo préstamo activo por equipo.
-- Índice único parcial: Prisma no puede declararlo en schema.prisma, por eso vive sólo acá.
-- Requiere que no haya préstamos activos duplicados: en producción se cerraron con
-- `reparar-datos --apply --prestamos` el 09/12/2026. Si esta migración falla por duplicados,
-- correr ese script (vista previa primero) y volver a arrancar el backend.
CREATE UNIQUE INDEX "prestamo_equipo_activo_key" ON "prestamo" ("equipo_id") WHERE "activo";
