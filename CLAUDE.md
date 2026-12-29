# Guardahora

> El producto se llamaba Hueco hasta el 2026-12-29. El repositorio (`javiern8410/hueco`), su carpeta y la carpeta de documentos de la empresa (`cubecompany/docs/productos/hueco/`) conservan ese nombre.

Agenda y reservas online multiempresa de Expancube (`guardahora.es`). Primer producto interno que se venderá
como SaaS a pequeños negocios. Mismo stack que `expancube-web` (aprobado el 2026-12-12, ver `cubecompany/memoria/decisiones.md`).
Plan, alcance y fases: `cubecompany/docs/productos/hueco/`.

@AGENTS.md

## Stack

- Next.js 16 (App Router, Cache Components, Server Actions, `proxy.ts`), React 19, TypeScript strict. Node 26 LTS, pnpm.
- PostgreSQL: Neon (región `aws-eu-central-1`, Frankfurt) en producción; en local `pnpm db:local` (PGlite, sin Docker) o `docker compose up -d`. Usuario de demo: `pnpm db:seed` (credenciales en `scripts/seed-demo.ts`).
- Drizzle ORM con `node-postgres`. Esquema en `src/db/schema.ts`, migraciones en `drizzle/` (se versionan).
- Better Auth (correo y contraseña) en `src/auth/`. Sesión en servidor con `requireUser()` / `requireMembership()`.
- Tailwind CSS 4 con los tokens de Expancube en `src/app/globals.css`. La marca de cada negocio entra por `--tenant` y `--tenant-text` (`TenantTheme`).
- Zod para validar entradas y variables de entorno (`src/lib/env.ts`).
- Biome, Vitest (`src/**/*.test.ts`, `*.int.test.ts`), Playwright (`e2e/`). Vercel, funciones en `fra1`.

## Reglas

- Código, nombres y commits en inglés; textos de la interfaz y documentación en español de España.
- **Diseño:** reglas visuales en `docs/diseno.md` (color con significado fijo, componentes, movimiento, páginas del negocio). Toda pantalla nueva o cambio de estilo las sigue.
- **Datos personales y correos:** todo cambio que los toque sigue y actualiza `docs/privacidad.md` en el mismo commit.
- **Registro:** todo cambio que se note va en `CHANGELOG.md` (sección _Sin publicar_) y toda decisión entre opciones en `docs/decisiones.md`, en el mismo commit. Plan del CRM y backoffice en `docs/crm.md`.
- Arquitectura en `docs/arquitectura.md`. Módulos: `tenancy` y `scheduling`. Fuera de un módulo, importa solo `@/modules/<nombre>`.
- **Multiempresa:** toda tabla nueva de negocio lleva `tenant_id`, y todo método de repositorio recibe `tenantId` y filtra por él. Añade el caso de aislamiento al contrato del repositorio.
- **La BD es intercambiable:** solo `src/db/`, `src/auth/`, `infrastructure/` y `*.repository.ts` importan Drizzle o `@/db`.
- **Fechas:** se guardan en UTC (`timestamptz`). Las horas de apertura son minutos locales en la zona del negocio; el motor de huecos (`scheduling/domain/slots.ts`) es puro y tiene tests de cambio de hora. Nunca uses `Date#getHours()` en el servidor: usa `zonedParts()`.
- **Cache Components:** todo lo que lee sesión, `params`, `searchParams` u hora actual va dentro de `<Suspense>`. Los ids de formulario salen de `useId()` (`Field`), porque la página anterior puede seguir montada oculta.
- Cambios de esquema: editar `schema.ts`, `pnpm db:generate --name <cambio>`, revisar el SQL y commitearlo. Restricciones que Drizzle no expresa, en una migración `--custom` (ver `0001_bookings_no_overlap.sql`). Nunca `drizzle-kit push` contra producción.
- Antes de abrir un PR: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:int && pnpm build` y, con la app arrancada, `pnpm e2e`.
- Secretos solo en `.env.local` y en Vercel. Sin despliegues a producción, borrados de datos ni servicios de pago sin aprobación de Javier.
- Datos personales de clientes finales: el negocio es el responsable y Expancube el encargado del tratamiento. Nada de datos de clientes en logs ni en correos internos más allá de lo necesario.
