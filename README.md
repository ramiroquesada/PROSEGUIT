<div align="center">

# PROSEGUIT v2.14.1

**Sistema de Gestión de Inventario IT**

[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Vitest](https://img.shields.io/badge/Vitest-tests-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)

</div>

---

> PROSEGUIT reemplaza al sistema heredado "seguit v1" (PHP/MySQL). Gestiona los equipos informáticos de la Intendencia distribuidos en ciudades, edificios, secciones y oficinas, con historial completo de movimientos, stock, préstamos, servicio técnico externo, licencias e insumos.
>
> **En producción:** v2.14.0 (desplegada el 29/12/2026): marcar equipos para depósito y llevarlos juntos, cambiar el ticket de una ENTRADA, elegir el ticket entre los últimos de Redmine, la sesión no se cierra al usar varias pestañas, alta de equipos que vinieron a reparar, y tickets en Redmine creados, comentados, reabiertos o resueltos por PROSEGUIT.

---

## Dónde está cada cosa

| Documento | Para qué |
|-----------|----------|
| [README.md](README.md) | Este archivo: qué es, cómo levantarlo, mapa de la API |
| [CLAUDE.md](CLAUDE.md) | Documentación técnica completa: reglas de negocio, convenciones, migraciones, estructura. **Es la referencia principal para desarrollar** (y la que leen los agentes de IA) |
| [AGENTS.md](AGENTS.md) | Instrucciones cortas para agentes de IA (sobre todo para deployar) |
| [CHANGELOG.md](CHANGELOG.md) | Historial de versiones |
| [docs/VERSIONADO_Y_DEPLOY.md](docs/VERSIONADO_Y_DEPLOY.md) | Cómo se arma una versión, se despliega y se vuelve atrás |
| [docs/INTEGRACION_TICKETS.md](docs/INTEGRACION_TICKETS.md) | Tickets en Redmine: cómo PROSEGUIT los crea, configuración y API de consulta |
| [docs/README.md](docs/README.md) | Índice de `docs/`: qué documentos están vigentes y cuáles son históricos |
| `.claude/agents/`, `.claude/skills/` | Agentes y skills de Claude Code para este proyecto (API, CSS, migración, DB, tests) |

---

## Capturas de pantalla

> Las capturas son de versiones anteriores: Ubicaciones hoy tiene cuatro columnas (con Edificio) y la ficha suma Pasar a stock y Mandar a depósito.

<details open>
<summary><strong>Dashboard</strong></summary>

![Dashboard](docs/screenshots/dashboard.png)

*Contadores en tiempo real (incluido el stock), alertas y actividad reciente con acceso directo a cada equipo.*

</details>

<details>
<summary><strong>Listado de equipos</strong></summary>

![Listado de equipos](docs/screenshots/equipment-list.png)

*Búsqueda, filtros en cascada (ciudad → edificio → sección → oficina), columnas ordenables, paginación y exportación a CSV.*

</details>

<details>
<summary><strong>Ficha de equipo</strong></summary>

![Ficha de equipo](docs/screenshots/equipment-detail.png)

*Datos del equipo, estado derivado por ubicación, acciones (ENTRADA, SALIDA, asignar, pasar a stock, mandar a depósito, servicio externo, préstamo), fotos, licencias e historial.*

</details>

<details>
<summary><strong>Ubicaciones</strong></summary>

![Ubicaciones](docs/screenshots/locations.png)

*Columnas Ciudad › Edificio › Sección › Oficina con CRUD, mover y unificar oficinas, y panel con los equipos de la oficina seleccionada.*

</details>

<details>
<summary><strong>Historial global</strong></summary>

![Historial global](docs/screenshots/history.png)

*Registro de auditoría con filtros por acción, fechas y texto (serie, motivo, ticket).*

</details>

<details>
<summary><strong>Préstamos</strong></summary>

![Préstamos](docs/screenshots/loans.png)

*Préstamos por número de serie, devolución prevista, filtro de vencidos y devolución.*

</details>

---

## Características principales

| Módulo | Descripción |
|--------|-------------|
| **Inventario** | Búsqueda, filtros en cascada, ordenamiento, paginación, exportación CSV, búsqueda global con Ctrl+K |
| **Estado por ubicación** | El estado del equipo se deriva del **tipo** de la oficina donde está, no del campo guardado en la base |
| **Oficina actual y asignada** | Cada equipo sabe dónde está físicamente y a qué oficina pertenece |
| **Acciones de equipo** | ENTRADA (a Mantenimiento), SALIDA (vuelve a su asignada), asignar desde Stock, pasar a stock, mandar a depósito (descarte), servicio externo, préstamo. Cada acción acepta un **número de ticket**; en la ENTRADA es obligatorio responder si hay ticket |
| **Alta de equipos** | Un equipo nuevo se crea en Stock. Uno en uso que vino a reparar sin código se da de alta con *Vino a reparar*: queda en Mantenimiento, asignado a su oficina, con su ENTRADA y la pregunta del ticket |
| **Stock de equipos** | Oficina única "Stock disponible": equipos listos para entregar por tipo, etapas *A revisar* / *Listo*, días en stock, condición y reserva para una oficina |
| **Insumos** | Lo que no tiene número de serie (cables, pilas, periféricos…): ingresos, entregas, ajustes por conteo, stock mínimo |
| **Historial de auditoría** | Toda acción registra motivo, técnico, ticket, ubicación origen/destino y fecha; las ediciones guardan el antes → después |
| **Ubicaciones** | Cuatro niveles: Ciudad › Edificio › Sección › Oficina. Mover secciones y oficinas y unificar oficinas, con registro de cada movimiento |
| **Préstamos** | Por número de serie, con funcionario, devolución prevista y vencidos |
| **Licencias de software** | Por equipo, con estado derivado (VIGENTE / POR_VENCER / VENCIDA) y resumen por software |
| **Alertas** | En el dashboard, con contador en el menú: préstamos vencidos, insumos en mínimo, licencias y garantías por vencer, fin de vida |
| **Plantillas y tipos** | Plantillas de modelo con especificaciones; tipos de equipo administrables |
| **Carga masiva y etiquetas** | Alta de N equipos con series correlativas; impresión de etiquetas numeradas en hojas A4 de 33 |
| **Hoja de entrega** | Imprimible desde la ficha, con espacio para firmas |
| **Usuarios y accesos** | Roles ADMIN / TECNICO, registro de accesos, bloqueo tras 5 intentos fallidos, cierre de sesiones |
| **Auth** | JWT access (15 min) + refresh con rotación; **todas las sesiones vencen a las 00:00** (hora de Uruguay) |
| **Tickets en Redmine** | Al registrar una ENTRADA sin ticket, PROSEGUIT crea el ticket en Redmine y guarda el número; si Redmine no responde, queda pendiente y se reintenta. Si ya hay ticket, se elige entre los últimos 10 de Redmine o se escribe el número. Además, una API con clave propia para consultas desde otros sistemas |

---

## Stack tecnológico

| Capa | Tecnología | Versión |
|------|-----------|---------|
| **Monorepo** | npm workspaces | — |
| **Backend** | Express + TypeScript | 5.2 / 5.9 |
| **ORM** | Prisma + adapter pg | 7.5 |
| **Base de datos** | PostgreSQL (Docker) | 17 |
| **Auth** | JWT + bcryptjs | — |
| **Validación** | Zod — compartido front/back via `@proseguit/shared` | 4.3 |
| **Frontend** | React + TypeScript + Vite | 19.2 / 5.9 / 8.0 |
| **Routing** | React Router | 7.13 |
| **Estado servidor** | TanStack Query | 5.94 |
| **UI** | CSS Modules + nesting nativo + custom properties (sin Tailwind) | — |
| **Íconos** | Lucide React | — |
| **Logging** | Pino + request-id | 10.x |
| **Tests** | Vitest (312 unitarios, 73 de integración) | 4.x |
| **Producción** | Docker Compose: PostgreSQL + backend + nginx | — |

**Colores institucionales:** Teal `#00A79D` · Navy `#003366`

---

## Requisitos previos

- [Node.js](https://nodejs.org/) **v22 o superior**
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (para PostgreSQL)
- [Git](https://git-scm.com/)

---

## Desarrollo local

### Opción 1: setup automático

```bash
git clone https://github.com/ramiroquesada/PROSEGUIT.git
cd PROSEGUIT
node setup.js        # crea .env, instala dependencias y levanta la base
```

### Opción 2: paso a paso

```bash
git clone https://github.com/ramiroquesada/PROSEGUIT.git
cd PROSEGUIT

cp .env.example .env
cp .env backend/.env

npm install          # backend + frontend + shared
npm run db:up        # PostgreSQL en Docker, puerto 5433
npm run db:migrate   # aplica migraciones
npm run db:seed      # usuarios iniciales y oficinas del sistema
npm run dev          # backend :3001 + frontend :5173
```

| Servicio | URL |
|----------|-----|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:3001/api/v1 |

**Credenciales de desarrollo** (sólo local, después de `npm run db:seed`):

| Rol | Ficha | Contraseña |
|-----|-------|------------|
| ADMIN | `9999` | `admin123` |
| TECNICO | `7844` | `7844` |

Al crear o resetear un usuario desde la app se genera una contraseña temporal aleatoria que se muestra una sola vez; hay que cambiarla en el primer ingreso.

> La base de desarrollo arranca vacía. Los datos reales sólo están en el servidor de producción; no se copian al repositorio.

---

## Comandos

```bash
# Desarrollo
npm run dev              # Backend (:3001) + Frontend (:5173)
npm run dev:backend      # Solo backend
npm run dev:frontend     # Solo frontend

# Tests
npm test                                # Unitarios del backend (no requieren base)
cd backend && npm run test:integration  # Integración (base temporal; requiere npm run db:up)
npm run release:check                   # Versiones + build + unitarios + integración

# Base de datos
npm run db:up            # Levanta PostgreSQL (puerto 5433)
npm run db:down          # Detiene PostgreSQL
npm run db:migrate       # Aplica migraciones
npm run db:studio        # Prisma Studio
npm run db:seed          # Usuarios admin (9999) y técnico (7844)

# Migración desde seguit v1 (histórico: ya se hizo el corte)
npm run migrate:v1       # Borra los datos existentes e importa db_seguit1.sql
```

> ⚠️ `migrate:v1` borra todo antes de importar. Nunca correrlo contra producción. Detalle completo en [CLAUDE.md](CLAUDE.md#migración-de-datos-desde-seguit-v1).

---

## Deploy en producción

```bash
cp .env.production.example .env.production   # sólo la primera vez: completar secretos
./scripts/deploy.sh                          # backup, pull de main, rebuild, migraciones, health check
```

Las migraciones se aplican solas al arrancar el backend. nginx sirve el frontend en el puerto 80 y hace proxy de `/api` y `/uploads` al backend. El procedimiento completo, el rollback y los pasos por versión están en [docs/VERSIONADO_Y_DEPLOY.md](docs/VERSIONADO_Y_DEPLOY.md) y [AGENTS.md](AGENTS.md).

---

## Estructura del proyecto

```
PROSEGUIT/
├── backend/
│   ├── Dockerfile                  # Compila con tsc, corre node dist/
│   ├── prisma/
│   │   ├── schema.prisma           # 23 modelos, 9 enums
│   │   ├── seed.ts                 # Usuarios iniciales + oficinas del sistema
│   │   ├── migrate-v1.ts           # Importación desde seguit v1
│   │   └── migrations/             # 32 migraciones
│   └── src/
│       ├── app.ts / index.ts       # App Express y arranque
│       ├── config/                 # env, CORS, versión
│       ├── middleware/             # auth, validate, error-handler, request-id
│       ├── utils/                  # prisma, paginación, estado, CSV, fechas Uruguay
│       ├── scripts/                # Scripts a mano (reparar-datos, limpiar-fotos, reorganizar-ubicaciones…)
│       └── modules/                # 14 módulos: routes / controller / service / tests
│           ├── auth/  equipment/  equipment-types/  locations/  history/
│           ├── loans/  licenses/  model-templates/  service-providers/
│           └── users/  access-log/  supplies/  dashboard/  integration/
│
├── frontend/
│   ├── Dockerfile                  # Vite build → nginx
│   ├── nginx.conf                  # Proxy /api y /uploads + SPA
│   └── src/
│       ├── App.tsx                 # Rutas con React.lazy
│       ├── lib/                    # api-client, auth, estado, acciones, rutas de ubicación, feedback…
│       ├── hooks/                  # Un hook por dominio (TanStack Query)
│       ├── components/             # layout, ui, dashboard, locations, supplies, LocationCascadeSelect
│       ├── pages/                  # 19 páginas
│       └── styles/                 # variables.css, reset.css, globals.css
│
├── packages/shared/                # Schemas Zod compartidos front/back
├── scripts/                        # deploy.sh, backup.sh, check-version.mjs
├── docs/                           # Ver docs/README.md
├── docker-compose.yml              # PostgreSQL para desarrollo
└── docker-compose.prod.yml         # Producción: postgres + backend + nginx
```

---

## Modelo de datos

```
Ciudad ──< Edificio ──< Seccion ──< Oficina ──< Equipo (oficina actual y asignada)
                                                  │
                                       TipoEquipo ┤
                                    ModeloTemplate┤
                                                  │
                     Historial (acción + motivo + ticket + origen + destino + técnico)
                     Prestamo · EnvioServicio (ServicioExterno) · Licencia · EquipoImagen

CategoriaInsumo ──< Insumo ──< MovimientoInsumo (INGRESO · ENTREGA · AJUSTE)
Usuario · Funcionario · RefreshToken · RegistroAcceso · MovimientoUbicacion
```

**Tipos de oficina** (determinan el estado): `OFICINA` / `SOPORTE` → Activo · `MANTENIMIENTO` → En reparación · `STOCK` → Disponible · `DEPOSITO` → En depósito (descarte)

**Estados de equipo:** `NUEVO` · `ACTIVO` · `EN_REPARACION` · `EN_DEPOSITO` · `PRESTADO` · `EN_SERVICIO_EXTERNO` · `DISPONIBLE`. `NUEVO`, `PRESTADO` y `EN_SERVICIO_EXTERNO` se leen de la base; el resto se deriva del tipo de oficina.

**Acciones del historial:** `CREACION` · `ASIGNACION` · `EDICION` · `TRANSFERENCIA` · `ENVIO_SOPORTE` · `RETORNO_SOPORTE` · `PRESTAMO` · `DEVOLUCION` · `CAMBIO_ESTADO` · `ENVIO_SERVICIO_EXTERNO` · `RETORNO_SERVICIO_EXTERNO` · `FOTO_AGREGADA` · `FOTO_ELIMINADA`

---

## API REST

Base: `/api/v1` (en desarrollo `http://localhost:3001/api/v1`; en producción `http://<servidor>/api/v1`, vía nginx).

Todo requiere `Authorization: Bearer <accessToken>` salvo `POST /auth/login`, `POST /auth/refresh`, `GET /health` y `/integration/*` (que usa `X-Api-Key`). Las rutas marcadas *(admin)* devuelven 403 a un técnico. La referencia detallada de cada endpoint (bodies, filtros, códigos de error) está en [.claude/agents/api-tester.md](.claude/agents/api-tester.md).

| Módulo | Endpoints |
|--------|-----------|
| **Salud** | `GET /health` → `{status, version, timestamp, uptime, db}` |
| **Auth** | `POST /auth/login` `{ficha, password}` · `POST /auth/refresh` · `POST /auth/logout` |
| **Equipos** | `GET /equipment` (filtros + `search`) · `GET /equipment/:id` · `POST /equipment` · `PUT /equipment/:id` · `GET /equipment/export` |
| **Acciones** | `POST /equipment/:id/` `transfer` · `send-to-support` · `exit` · `send-to-stock` · `send-to-deposit` · `deposit-mark` · `send-to-service` · `return-from-service` |
| **Stock** | `GET /equipment/stock` · `GET /equipment/stock/export` · `PATCH /equipment/:id/stock-stage` · `PATCH /equipment/:id/stock-reservation` |
| **Fotos** | `POST /equipment/:id/images` · `PATCH/DELETE /equipment/:id/images/:imageId` |
| **Auxiliares** | `GET /equipment/types` · `GET /equipment/next-serie` |
| **Tipos de equipo** | `GET /equipment-types` · `POST/PUT/DELETE` *(admin)* |
| **Ubicaciones** | `GET /locations/tree` · `cities` · `buildings` · `sections` · `offices` (POST/PUT/DELETE *(admin)*) · mover sección/oficina · unificar oficinas *(admin)* |
| **Historial** | `GET /history` (`accion`, `desde`, `hasta`, `search`) · `GET /history/equipment/:equipoId` · `GET /history/export` |
| **Préstamos** | `GET /loans` · `GET /loans/export` · `GET /loans/funcionarios/:ficha` · `POST /loans` · `POST /loans/:id/return` |
| **Licencias** | `GET /licenses` · `GET /licenses/summary` · `GET/PUT/DELETE /licenses/:id` · `POST /licenses` |
| **Plantillas** | `GET /model-templates` · `GET /model-templates/:id` · `POST/PUT/DELETE` *(admin)* |
| **Servicios externos** | `GET /service-providers` · `GET /service-providers/:id` · `POST/PUT` *(admin)* |
| **Insumos** | `GET/POST /supplies` · `GET/PUT /supplies/:id` · `POST /supplies/:id/movements` · `GET /supplies/movements` · `GET /supplies/export` · `GET/POST/PUT /supplies/categories` |
| **Usuarios** | `GET /users/me` · `POST /users/change-password` · `GET/POST /users` · `GET/PUT /users/:id` · `POST /users/:id/reset-password` · `POST /users/:id/revoke-sessions` *(admin)* |
| **Accesos** | `GET /access-log` · `GET /access-log/summary` *(admin)* |
| **Integración** (`X-Api-Key`) | `GET /integration/pending-tickets` · `PUT /integration/history/:id/ticket` · `GET /integration/equipment/:serie` · `GET /integration/tickets/:ticket` |
| **Dashboard** | `GET /dashboard/stats` · `/alerts` · `/recent-activity` · `/loans-alerts` · `/repair-alerts` · `/equipment-by-type` |

### Usar la API desde otro sistema

**Los tickets de Redmine los crea PROSEGUIT** al registrar una ENTRADA sin ticket. **Para consultas desde otros sistemas hay una API propia:** `/api/v1/integration`, con clave (`X-Api-Key`) en lugar de usuario, que no vence. Todo lo necesario está en [docs/INTEGRACION_TICKETS.md](docs/INTEGRACION_TICKETS.md).

El resto de la API está pensada para la propia app (usuarios humanos). Si otro sistema la usara:

- **Autenticación:** login con ficha y contraseña de un usuario. Lo que se haga queda en el historial a nombre de ese usuario.
- **Sesiones:** el access token dura 15 minutos y se renueva con `POST /auth/refresh` (cada refresh devuelve un refresh token nuevo e invalida el anterior). **Todo vence a las 00:00 de Uruguay**: al día siguiente hay que volver a hacer login. 5 contraseñas incorrectas en 15 minutos bloquean la ficha (429).
- **Permisos:** no hay rol de sólo lectura. Cualquier usuario logueado puede ejecutar acciones de equipo.
- **CORS:** un programa que llama desde su servidor no tiene restricciones. Un frontend en otro dominio necesita que ese origen se agregue a `CORS_ALLOWED_ORIGINS` en el servidor.
- **Tickets:** cada registro del historial tiene un campo `ticket` (texto, hasta 50 caracteres) que se carga al hacer una acción de equipo. `GET /history?search=<texto>` busca también en ese campo, pero de forma parcial; la búsqueda exacta está en `/integration/tickets/:ticket`.
- **Identificar un equipo:** el número de serie es único (`GET /equipment?search=<serie>`); las rutas usan el `id` interno.
- **Nunca** conectarse directo a la base de producción: se saltean las reglas de negocio (estado derivado, bloqueos por equipo, historial).

---

## Convenciones del proyecto

Resumen; el detalle está en [CLAUDE.md](CLAUDE.md#convenciones-de-código).

- **CSS**: módulos CSS con nesting nativo y custom properties. Sin Tailwind ni styled-components.
- **React 19**: `use(AuthContext)` en lugar de `useContext()`, `<Context value={}>` sin `.Provider`.
- **Estado de equipo**: nunca mostrar el campo `estado` directo; usar `resolveEstado(eq.estado, eq.oficina.tipo)`.
- **Ruta de una oficina**: armarla con `officePath()` (`frontend/src/lib/location-path.ts`).
- **Mutaciones**: toda mutación de equipo invalida `['equipment']`, `['history', 'equipment', id]` y `['dashboard']`.
- **Historial**: la acción la decide el backend; el frontend nunca la fija.
- **Code splitting**: todas las páginas con `React.lazy`.
- **Idioma UI**: español (Uruguay) — "ficha", "técnico", "préstamo", "ubicación".

---

## Roadmap

- [ ] **Tintas** — stock de cartuchos/tóner por modelo de impresora (en stand by)
- [ ] **Alertas por email** y equipos sin mantenimiento (las alertas in-app ya existen)
- [ ] **Gestión de costos** y dashboard analítico ampliado
- [ ] **Automatizaciones** — recordatorios y reglas configurables
- [ ] **Importación desde planilla** de usuarios o licencias (la exportación CSV ya existe)
- [ ] **Mapa de ubicaciones** con contadores por nodo
- [ ] **Reorganizar producción por edificio** — se hace a mano desde Ubicaciones

---

<div align="center">

*PROSEGUIT — Sistema de Gestión de Inventario IT*

</div>
