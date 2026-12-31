# Historial de versiones

Todos los cambios relevantes de PROSEGUIT se documentan en este archivo. El proyecto usa versionado semántico (`MAJOR.MINOR.PATCH`).

## [2.14.1] - 2026-12-31

### Cambiado

- Al marcar un equipo para depósito, o mandarlo desde la ficha, la casilla para comentar en el ticket de Redmine arranca desmarcada: a esa altura ya se entregó el reemplazo y el ticket suele estar cerrado. Se puede tildar a mano. En las demás acciones sigue marcada.

## [2.14.0] - 2026-12-29

### Agregado

- **Cambiar el ticket de una ENTRADA**: en el historial de la ficha, "Cambiar ticket" lo corrige después de registrada (por ejemplo, si quedó en un duplicado que se rechazó). Lo que venga después usa el nuevo, y también se corrige lo que ya lo había heredado, incluida la entrega del equipo de reemplazo. En el ticket nuevo se deja un comentario que repite lo registrado desde la ENTRADA; el viejo no se toca. Una ENTRADA con ticket pendiente se puede vincular a uno existente con "Ya tiene ticket".
- **Marcar para depósito**: en la ficha, "Marcar para depósito" reemplaza a "Mandar a depósito". El equipo no se mueve: queda donde está, con la marca a la vista, hasta el día que se llevan todos juntos. Así, en Depósito figura sólo lo que ya está allá.
- **Página Depósito**: lista de los marcados (dónde están, motivo, hace cuánto) y un botón para llevarlos todos de una vez. Se puede destildar alguno si no entró en el viaje.
- Un equipo marcado no se puede asignar, prestar, reservar ni dar SALIDA hasta quitarle la marca, y no cuenta como disponible en Stock. Desde la ficha se puede quitar la marca o mandar sólo ese equipo.
- El comentario en el ticket de Redmine se deja al marcar, no al llevar.

## [2.13.0] - 2026-12-29

### Agregado

- **Elegir el ticket de una lista**: al responder "Sí, tiene ticket" en una ENTRADA o en el alta de un equipo que vino a reparar, aparecen los últimos 10 tickets de Redmine (asunto, número, autor, fecha y estado). Se elige con un clic, sin abrir Redmine en otra pestaña; también se puede escribir el número, como hasta ahora. Si Redmine no responde, se avisa y queda el campo para escribirlo.

## [2.12.1] - 2026-12-28

### Corregido

- La sesión ya no se cierra antes de las 00:00 por usar PROSEGUIT en varias pestañas: cada una toma la última sesión renovada por las otras.
- Un corte de red o un error del servidor al renovar la sesión ya no manda al login: falla ese pedido y se puede reintentar.
- Si en otra pestaña entra otro usuario, la pestaña vieja se recarga en vez de mezclar las dos sesiones.

## [2.12.0] - 2026-12-22

### Agregado

- **Alta de un equipo que vino a reparar**: el formulario de nuevo equipo pregunta "¿Cómo llega el equipo?". *Equipo nuevo* lo crea en Stock, como hasta ahora. *Vino a reparar* es para un equipo que ya estaba en uso y no tenía código: se elige la oficina a la que pertenece, el motivo y si hay ticket, y el equipo queda en Mantenimiento, asignado a esa oficina, con su ENTRADA. Sin ticket, PROSEGUIT lo crea en Redmine. Cuando está pronto, la SALIDA lo devuelve a la oficina.

### Corregido

- Un equipo que vino a reparar ya no tiene que darse de alta en Stock: al asignarle la oficina salía directo a ella, como si ya estuviera reparado.

## [2.11.1] - 2026-12-21

### Cambiado

- **Tickets cerrados en Redmine**: un ticket cerrado no acepta comentarios, así que PROSEGUIT lo reabre según la acción. Si el equipo entra o sigue en Mantenimiento (ENTRADA con un ticket cerrado, service, cambio de oficina asignada), lo reabre en *En curso* y lo deja abierto. Si el trabajo terminó (SALIDA, pase a Stock o Depósito, reemplazo), deja el comentario y lo pasa a *Resuelta*: PROSEGUIT no cierra tickets, eso lo hace una persona en Redmine.
- La ficha dice qué pasó con el ticket (reabierto, comentado y Resuelta, o que Redmine no dejó reabrirlo).
- Variables opcionales `REDMINE_REOPEN_STATUS_ID` (por defecto 2, En curso) y `REDMINE_RESOLVED_STATUS_ID` (por defecto 3, Resuelta). El usuario PROSEGUIT de Redmine necesita poder reabrir un ticket cerrado y pasarlo a Resuelta (flujo de trabajo de su rol); no necesita poder cerrarlo.

## [2.11.0] - 2026-12-21

### Agregado

- **PROSEGUIT crea el ticket en Redmine**: al confirmar una ENTRADA con "No hay ticket", PROSEGUIT crea el issue en Redmine (proyecto Soporte Informático, tipo Soporte, estado Nueva, prioridad Normal, sin asignar) con el usuario de Redmine propio de PROSEGUIT, y guarda el número en el historial. Ya no hace falta un programa aparte.
- Si Redmine no responde, la ENTRADA se registra igual y queda "Ticket pendiente": PROSEGUIT reintenta solo cada 10 minutos, y en la ficha hay un botón **Crear ticket ahora**.
- El asunto del ticket lleva la marca `[PROSEGUIT E<id>]`; antes de crear se busca esa marca en Redmine para no duplicar tickets.
- Rutas `GET /history/redmine` (si está activo) y `POST /history/:id/redmine-ticket` (crear ahora).
- **Todo el paso por Mantenimiento queda en el mismo ticket**: la SALIDA, el envío y el retorno de service externo, el cambio de oficina asignada y el pase a Stock o Depósito heredan el ticket de la ENTRADA si no se escribe otro. Si la ENTRADA todavía espera ticket, se crea antes.
- **Comentario en el ticket de Redmine**: esas acciones (y la ENTRADA con un ticket existente) ofrecen "Agregar un comentario en el ticket N de Redmine", marcado por defecto. La SALIDA avisa que el equipo está listo para retirar (o que quedó en Stock o Depósito); el retorno de service incluye el diagnóstico.
- **Reemplazo desde Stock**: al asignar un equipo de Stock a una oficina que tiene equipos en Mantenimiento, la ficha pregunta "¿Reemplaza a un equipo de esta oficina?" y usa el mismo ticket; el comentario y el historial dicen a qué serie reemplaza (`GET /equipment/maintenance-tickets?oficinaId=`).
- Un número de ticket escrito a mano se verifica en Redmine: si no existe, la acción se rechaza (si Redmine no responde, se acepta).
- Un ticket creado tarde (Redmine caído) avisa en la descripción si el equipo ya salió de Mantenimiento.
- Variables `REDMINE_URL`, `REDMINE_API_KEY` (sin ellas queda apagado), `REDMINE_PROJECT`, `REDMINE_TRACKER_ID`, `REDMINE_STATUS_ID`, `REDMINE_PRIORITY_ID` y `APP_PUBLIC_URL` (link a la ficha en el ticket).

### Cambiado

- La API de integración (`/api/v1/integration`) sigue disponible para consultas, pero ya no es la que crea los tickets. Sin migraciones.
- Los tests (unitarios y de integración) fuerzan Redmine apagado aunque el `.env` local lo tenga configurado, para no crear tickets reales.

## [2.10.0] - 2026-12-18

### Agregado

- **ENTRADA con ticket obligatorio**: al dar entrada a un equipo, la app pregunta "¿Hay un ticket relacionado?". Con "Sí" se escribe el número; con "No hay ticket" la entrada queda pendiente y el sistema de tickets la crea automáticamente. En el historial se ve "Ticket pendiente" hasta que llega el número.
- **API de integración** para el sistema de tickets (Redmine), con clave propia (`X-Api-Key`, variable `INTEGRATION_API_KEY`) en lugar de usuario y contraseña: lista de entradas sin ticket, devolución del número creado, ficha de un equipo por serie y búsqueda exacta por ticket. Detalle en `docs/INTEGRACION_TICKETS.md`. Sin la clave configurada, la integración queda apagada.

### Cambiado

- La API rechaza una ENTRADA (`POST /equipment/:id/send-to-support`) que no traiga ticket ni `sinTicket: true`.
- Migración `20261218000000_ticket_pendiente`: columna `historial.ticket_pendiente` (falso para todo lo existente). Se aplica sola al arrancar el backend.
- Documentación puesta al día: README, CLAUDE.md, AGENTS.md, agentes de Claude e índice de `docs/` con los documentos históricos marcados.

## [2.9.0] - 2026-12-15

### Agregado

- **Unificar oficinas**: botón "Unificar con…" en cada oficina de Ubicaciones (sólo admin). Muestra cuántos equipos, registros de historial, préstamos, funcionarios, usuarios y entregas de insumos pasan a la oficina que queda; al confirmar pasa todo, borra la otra y lo deja registrado con su nombre. No aplica a Mantenimiento, Stock ni Depósito.

## [2.8.1] - 2026-12-15

### Cambiado

- **Ubicaciones** ordena cada columna de mayor a menor por lo que contiene (ciudades por edificios, edificios por secciones, secciones por oficinas, oficinas por equipos); si empatan, va primero la que tiene más equipos y después por nombre. Cada oficina muestra su cantidad de equipos.

### Corregido

- Al borrar una ciudad, edificio, sección u oficina aparecía "Failed to execute 'json' on 'Response'" aunque el borrado había salido bien. El cliente de la API ahora acepta respuestas sin contenido (204).

## [2.8.0] - 2026-12-15

### Agregado

- **Edificio** (lugar físico) entre Ciudad y Sección: las ubicaciones pasan a ser `Ciudad › Edificio › Sección › Oficina` (por ejemplo `Mercedes › Intendencia › Informática › Soporte` o `Mercedes › Corralón › Arquitectura › Oficina Arquitectura Corralón`). Se ve en Ubicaciones (cuatro columnas), en el selector de oficina, en los filtros y la exportación de Equipos, en la ficha, la hoja de entrega y la búsqueda Ctrl+K.
- Mover una sección a otro edificio (arrastrándola) queda registrado, igual que mover una oficina.
- Script `reorganizar-ubicaciones` para ordenar las oficinas por planilla: se exporta, se completa en Excel y se aplica con vista previa.

### Cambiado

- La migración `20261215000000_add_edificio` crea un edificio "General" en cada ciudad y le cuelga las secciones existentes. No cambia oficinas, equipos ni historial.

## [2.7.0] - 2026-12-09

### Agregado

- Botón **Mandar a depósito** en la ficha del equipo: lo pasa directo al Depósito (en desuso / descarte) desde una oficina, Mantenimiento o Stock, con motivo, condición y ticket opcionales. Ya no hace falta ENTRADA → cambiar asignada → SALIDA. Se recupera con Pasar a stock.
- La oficina Depósito pasa a ser una oficina del sistema (como Mantenimiento y Stock): la migración `20261209000100_ensure_deposito_office` la crea sólo si no existe.

## [2.6.0] - 2026-12-09

### Cambiado

- **Las sesiones se cierran todos los días a las 00:00** (hora de Uruguay). Al día siguiente hay que volver a ingresar, así cada jornada de trabajo queda registrada en Accesos. Al cerrarse, la pantalla de ingreso avisa el motivo. Las sesiones abiertas antes de esta versión se cortan en la primera medianoche.
- La base no admite dos préstamos activos para un mismo equipo (índice único parcial, migración `20261209000000_prestamo_activo_unico`). Se aplica sola al arrancar el backend; los duplicados heredados de v1 ya se cerraron en producción con `reparar-datos`.

## [2.5.0] - 2026-12-08

### Agregado

- **Tipos de equipo** administrables (`/tipos-equipo`, solo admin): crear, renombrar y borrar los que no están en uso. El modelo del equipo se ve arriba de todo en la ficha.
- **Búsqueda global** con Ctrl+K o "/": equipos, oficinas, insumos y páginas. El selector de oficina también busca por nombre.
- **Alertas** en el dashboard, con contador en el menú: préstamos vencidos, insumos en su stock mínimo, licencias y garantías que vencen en 30 días y equipos con fin de vida útil.
- **Stock mínimo** por insumo (opcional), resaltado en la lista y en la ficha del insumo.
- **Préstamos**: fecha de devolución prevista y filtro "Vencidos", nombre del funcionario al prestar (se busca por ficha), botones Prestar y Registrar devolución en la ficha del equipo, y filtros en la URL.
- **Exportar a CSV** (abre en Excel) desde Equipos, Stock, Historial, Préstamos e Insumos, con los filtros aplicados.
- **Hoja de entrega** imprimible desde la ficha del equipo (`/equipos/:id/hoja`), con datos del equipo y espacio para las firmas.
- **Reserva** de un equipo en Stock para una oficina, y número de **ticket** opcional en las acciones de equipo (también se busca en el historial).
- Dashboard: tarjetas En Stock (con los "a revisar") y Servicio externo.
- Filas de las tablas como links (Ctrl+clic o botón del medio abre otra pestaña). Diálogos y avisos propios en lugar de los del navegador.
- Script `backup.sh` para backups diarios de la base y las fotos, con rotación (ver `docs/VERSIONADO_Y_DEPLOY.md`).
- Script `limpiar-fotos`: borra las fotos eliminadas hace más de 30 días y los archivos huérfanos. Límite de 20 fotos activas por equipo.
- Script `reparar-datos`: cierra préstamos activos duplicados y corrige textos con doble codificación heredados de v1.

### Cambiado

- Los técnicos no ven las páginas ni los controles de administración (plantillas, tipos, accesos, crear o borrar ubicaciones). "Usuarios" pasa a llamarse "Mi usuario" para ellos.
- Al editar un equipo, los campos vaciados se guardan vacíos y el historial muestra cada cambio (antes → después).
- Cambiar la contraseña cierra las demás sesiones del usuario, y la nueva no puede ser igual a la actual.

### Corregido

- Las fotos `.jpg` daban 404 detrás de nginx.
- Subida de fotos más segura: la extensión sale del contenido real del archivo, y `/uploads` se sirve sin permitir ejecutar HTML.
- Acciones simultáneas sobre un mismo equipo ya no se pisan (bloqueo por equipo).
- Licencias: el filtro de estado paginaba mal y el total no era real.
- Los filtros por fecha usan la hora de Uruguay.
- Errores de la base que respondían 500 ahora devuelven un mensaje claro (400, 404 o 409).
- Un usuario desactivado pierde sus sesiones al instante. Nadie puede desactivarse a sí mismo ni dejar el sistema sin administradores.
- "Ver todos" en Ubicaciones no filtraba el listado de equipos.

### Notas de actualización

- Tres migraciones aditivas (columnas nuevas, todas opcionales): `20261208000000_ticket_y_reserva`, `20261208000100_prestamo_devolucion_prevista` y `20261208000200_insumo_stock_minimo`. Se aplican solas al arrancar el backend.
- Después del deploy se corrió `reparar-datos` y se programó `backup.sh` en cron (desplegada el 09/12/2026).

## [2.4.0] - 2026-11-17

### Agregado

- Sección **Stock** (`/stock`): equipos disponibles por tipo, etapas *A revisar* / *Listo*, días en stock y garantía restante.
- Oficina de tipo `STOCK` ("Stock disponible") y estado derivado `DISPONIBLE`.
- Los equipos nuevos (individual y carga masiva) se crean siempre en Stock como Nuevo; ya no se pide ubicación.
- Asignación a una oficina directamente desde la ficha de un equipo en Stock.
- Un equipo usado que vuelve a Stock queda Disponible y *A revisar*; uno Nuevo que pasa por Mantenimiento sigue siendo Nuevo.
- Script de una sola vez `pasar-nuevos-a-stock` (vista previa y `--apply`) para los equipos Nuevo del flujo anterior.
- Botón **Pasar a stock** en la ficha: lleva el equipo a Stock en un paso desde una oficina, Mantenimiento o Depósito, sin ENTRADA/SALIDA.
- **Condición** del equipo (Bueno / Con detalles / Solo para repuestos): se carga al pasar a stock, al marcar listo o desde Editar, se ve en la ficha y en Stock, y se puede filtrar.
- Sección **Insumos** (`/insumos`) para lo que no tiene número de serie (cables, pilas, discos, periféricos...): catálogo abierto agrupado por categoría, con búsqueda, categorías editables, ingresos, entregas (a oficina, persona o equipo), ajustes por conteo, bajas y registro de movimientos.

### Corregido

- El estado mostrado se deriva del tipo de la oficina actual en lugar de su nombre.
- El dashboard ya no cuenta como activos a los equipos usados que están en Stock.

### Notas de actualización

- Cuatro migraciones aditivas (tipos, columnas nulas, la oficina Stock y las tablas de insumos con seis categorías iniciales); no mueven equipos existentes. Los equipos existentes quedan con condición "Sin definir".
- Después del deploy, correr la vista previa del script y aplicarlo sólo tras revisarla. Detalle en CLAUDE.md, "Ciclo de vida y Stock", punto 6.

## [2.3.0] - 2026-09-21

### Agregado

- Registro de accesos, en una tabla aparte del historial de equipos. Guarda inicios de sesión, contraseñas incorrectas, fichas inexistentes, intentos de usuarios inactivos o bloqueados, cierres de sesión, cambios y resets de contraseña, y cierres de sesión forzados. Cada registro lleva fecha, ficha, IP y navegador, y en los resets y cierres forzados también el administrador que lo hizo.
- Página `/accesos`, solo para administradores, con el resumen de las últimas 24 horas (inicios de sesión, intentos fallidos e intentos con la cuenta bloqueada) y la tabla filtrable por ficha, evento y fechas. Los intentos fallidos aparecen resaltados.
- Bloqueo por intentos fallidos: con 5 contraseñas incorrectas en 15 minutos la ficha queda bloqueada y el login lo avisa con los minutos que faltan. Se desbloquea sola al pasar ese tiempo, o al instante cuando un administrador resetea la contraseña.
- Columna "Último acceso" en Usuarios.
- Botón "Cerrar sesiones" en Usuarios, para sacar a un usuario de todos sus dispositivos. Queda afuera en 15 minutos como máximo, que es lo que dura el token de acceso.

### Notas de actualización

- La migración nueva es aditiva: crea la tabla `registro_acceso` y la columna `usuario.ultimo_acceso`, y se aplica al iniciar el backend en el despliegue Docker.
- La IP se toma de la cabecera `X-Real-IP` que ya envía nginx. En desarrollo, sin proxy, se ve la del equipo local.
- El registro empieza vacío: no hay accesos anteriores a esta versión, y "Último acceso" dice "Nunca" hasta el próximo login de cada usuario.

## [2.2.1] - 2026-09-16

### Corregido

- No se podía iniciar sesión en el despliegue: el backend rechazaba por CORS el origen del propio servidor y devolvía un 500. En producción no había forma de declarar un origen permitido, así que cualquier pedido con cabecera `Origin` quedaba rechazado. Afectaba solo a POST, PUT, PATCH y DELETE, porque el navegador manda `Origin` en esos métodos aunque el pedido sea del mismo origen; por eso fallaba el login y no la navegación.
- Un origen rechazado ya no se convierte en error 500. Antes se entregaba un `Error` al paquete de CORS, que lo derivaba al manejador de errores. Ahora simplemente no se agregan las cabeceras CORS y el bloqueo queda a cargo del navegador, que es a quien le corresponde.
- El backend reconoce por sí solo los pedidos del mismo origen comparando `Origin` contra `Host`, así que cambiar la IP o el dominio del servidor no requiere configurar nada.
- nginx reenvía el `Host` original con `$http_host` en lugar de `$host`, que descarta el puerto. Con un `HTTP_PORT` distinto de 80 el pedido del mismo origen no se reconocía.

### Agregado

- Variable opcional `CORS_ALLOWED_ORIGINS`, separada por comas, para el caso en que el frontend se sirva desde otro dominio. Con el despliegue Docker habitual se deja vacía.
- Pruebas de CORS, incluidas dos contra la aplicación real que reproducen el fallo del despliegue: contra el código anterior devuelven 500.

## [2.2.0] - 2026-09-16

### Agregado

- Página `/etiquetas` para imprimir las etiquetas numeradas que se pegan en los equipos, en hojas A4 de 33 (3 × 11, de 63,5 × 25,4 mm). Reemplaza a la planilla `Codigos Pre Impresos - 33 Etiquetas.ods`, que había que editar a mano en cada tirada.
- El rango arranca en el próximo número libre y avisa si pisa números ya existentes.
- Opción de empezar en una etiqueta intermedia, para terminar hojas a medio despegar.
- Calibración de corrimiento X/Y en milímetros y borde de etiqueta dibujable, para ajustar el desvío de la impresora. Queda guardada en el navegador.

### Corregido

- La página de licencias mostraba `PROSEGUIT` en la barra superior en lugar de su título, porque faltaba en el mapa de títulos.
- Faltaba en la cadena de migraciones el agregado de `FOTO_AGREGADA` y `FOTO_ELIMINADA` al enum `accion_tipo`, que ya estaban en el esquema y en el módulo de imágenes. Una base creada desde cero quedaba sin esos valores.

### Notas de actualización

- La migración nueva es aditiva e idempotente, y se aplica al iniciar el backend en el despliegue Docker.
- La impresión requiere papel A4 vertical, escala 100 % y márgenes en "ninguno". La primera vez conviene imprimir una hoja de prueba en papel común y compararla contra la hoja de etiquetas antes de gastar una.

## [2.1.0] - 2026-09-08

### Agregado

- Separación entre la oficina a la que pertenece un equipo y su ubicación actual.
- Flujo de ENTRADA a Mantenimiento y SALIDA hacia la oficina asignada.
- Cambio directo de oficina, sección o ciudad sin crear ubicaciones temporales.
- Registro repetible de ejecuciones y anomalías al importar datos de SEGUIT v1.
- Versión instalada visible en la barra lateral, en el ingreso y en `/api/v1/health`.
- Validación automática para impedir releases con versiones diferentes entre los componentes.

### Corregido

- Operaciones de préstamo y devolución atómicas ante concurrencia.
- Conteos y fechas del dashboard cuando existían préstamos duplicados.
- Cadena de migraciones desde cero para los metadatos de imágenes de equipos.
- Creación segura de la oficina lógica Mantenimiento sin mover datos existentes.

### Notas de actualización

- Las migraciones de esquema son aditivas y se aplican al iniciar el backend en el despliegue Docker actual.
- Antes del corte definitivo se debe respaldar producción y repetir la importación desde un dump final de SEGUIT v1.
- La base de desarrollo no es la fuente definitiva para producción.
