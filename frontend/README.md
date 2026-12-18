# PROSEGUIT — frontend

React 19 + TypeScript + Vite. Es parte del monorepo: la documentación está en el [README.md](../README.md) y en [CLAUDE.md](../CLAUDE.md) de la raíz.

- Desarrollo: `npm run dev` desde la raíz (frontend en http://localhost:5173, proxy de `/api` al backend en :3001, ver `vite.config.ts`).
- Producción: `Dockerfile` compila con Vite y sirve `dist/` con nginx (`nginx.conf`, que también hace proxy de `/api` y `/uploads`).
- Estilos: CSS Modules con nesting nativo y custom properties (`src/styles/variables.css`). Sin Tailwind.
- Páginas en `src/pages/` (cargadas con `React.lazy` en `App.tsx`), hooks de datos en `src/hooks/` (TanStack Query), utilidades en `src/lib/`.
