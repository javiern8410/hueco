# Guardahora

Agenda y reservas online para pequeños negocios, multiempresa y con la marca de cada negocio.
Producto de Expancube. Se publicará en `guardahora.es` cuando tengamos el dominio. Se llamaba Hueco hasta el 2026-12-29; el repositorio conserva ese nombre.

Mismo stack que `expancube-web`: Next.js 16 (Cache Components), React 19, TypeScript, PostgreSQL con Drizzle,
Better Auth, Zod, Tailwind 4, Biome, Vitest y Playwright.

Plan de producto y fases: `cubecompany/docs/productos/hueco/`.

## Qué hace ya (v0.1)

- **Cuentas:** registro e inicio de sesión con correo y contraseña o con Google (Better Auth).
- **Multiempresa:** cada usuario da de alta su negocio con una dirección pública propia (`/{negocio}`).
  Todas las tablas llevan `tenant_id` y cada consulta filtra por él.
- **Marca por negocio:** nombre, color, logo, mensaje de bienvenida, zona horaria y correo de avisos.
  El color del texto sobre la marca se elige solo para cumplir el contraste WCAG.
- **Servicios** (los "event types" de Cal.com): duración, lugar (en persona, teléfono, videollamada u otro),
  antelación mínima, días hacia delante, intervalo entre huecos y márgenes antes y después.
- **Horario semanal** con varios tramos por día (jornada partida) y zona horaria.
- **Página pública de reservas** con calendario mensual, huecos calculados en la zona horaria del visitante
  y formulario sin registro.
- **Gestión de la cita por el cliente:** enlace secreto para verla, añadirla al calendario (.ics), cambiar la hora o cancelarla.
- **Recordatorio por correo** el día antes (se puede apagar por negocio).
- **Cumplimiento legal:** contrato con cada negocio, privacidad, plazos y bloqueo de datos. Ver `docs/privacidad.md`.
- **Panel:** citas próximas, pasadas y canceladas; cancelar con motivo.
- **Clientes (CRM):** cada reserva crea o actualiza la ficha; historial y notas internas.
- **Correos** de confirmación y cancelación (Resend), al cliente y al negocio. Sin clave, solo se registran en el log.
- **Sin dobles reservas:** además de la comprobación en la aplicación, una restricción de exclusión en Postgres
  impide que dos citas confirmadas del mismo negocio se solapen aunque lleguen a la vez.

## Arrancar en local

Requisitos: Node 22 o superior (recomendado 26 LTS) y pnpm. Docker es opcional.

```bash
pnpm install
pnpm db:local                   # Postgres local sin Docker (PGlite) en el puerto 5432; déjalo abierto
cp .env.example .env.local      # y rellena BETTER_AUTH_SECRET (openssl rand -hex 32)
pnpm db:migrate
pnpm db:seed                    # usuario y negocio de demo con servicios, clientes y citas
pnpm db:seed:grooming           # demo de peluquería canina, para enseñarla a negocios
pnpm dev                        # http://localhost:3000
```

Con Docker, en lugar de `pnpm db:local`: `docker compose up -d`.

### Usuario de pruebas

`pnpm db:seed` crea (solo contra una base de datos local) un usuario de demo que es propietario de "Estudio Lúa (demo)", con página pública en `/estudio-lua` (las demos creadas antes conservan su nombre, "Fisio Turia"). El correo y la contraseña están en `scripts/seed-demo.ts` (constante `DEMO`). Si el usuario ya existe, solo añade las novedades que le falten.

`pnpm db:seed:grooming` crea otra demo, para enseñar Guardahora a una peluquería canina: "Pelusa, peluquería canina (demo)" en `/pelusa-canina`, con servicios por tamaño del perro, horario partido de martes a sábado, festivos y vacaciones, clientes con sus perros, reservas, visitas pasadas con notas, una ausencia y una cancelación. Todo es inventado. Credenciales en `scripts/seed-dog-grooming.ts` (constante `DEMO`). Si el usuario ya existe, no hace nada.

Los datos se guardan en `.local-db/` entre reinicios. Para empezar de cero: para `pnpm db:local`, arráncalo con `pnpm db:local --reset` y vuelve a ejecutar `pnpm db:migrate` y `pnpm db:seed`.

`pnpm test:int` crea negocios de prueba en la base de datos a la que apunte `DATABASE_URL`: para no mezclarlos con la demo, apúntalo a otra (por ejemplo `LOCAL_DB_PORT=5433 pnpm db:local` en otra terminal y `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres pnpm test:int`).

Recorrido: entra con el usuario de demo, o `/registro` → alta del negocio → crear un servicio → abrir `/{tu-negocio}` en otra ventana y reservar.

## Entrar con Google

El botón "Continuar con Google" aparece solo si están `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`. Para conseguirlas:

1. En [Google Cloud Console](https://console.cloud.google.com/) crea un proyecto (por ejemplo, "Guardahora").
2. **APIs y servicios > Pantalla de consentimiento de OAuth** (Google Auth Platform): tipo **Externo**, nombre "Guardahora",
   correo de soporte y dominio autorizado (`expancube.es` cuando lo tengamos). Permisos: `openid`, `email` y `profile`
   (no hace falta verificación de Google para estos). Mientras esté en modo **Prueba**, solo entran los correos que añadas
   como usuarios de prueba; para abrirlo a todos, pásala a **En producción**.
3. **Credenciales > Crear credenciales > ID de cliente de OAuth**, tipo **Aplicación web**:
   - Orígenes autorizados: `http://localhost:3000` y `https://guardahora.es`.
   - URI de redirección autorizados: `http://localhost:3000/api/auth/callback/google` y
     `https://guardahora.es/api/auth/callback/google`.
4. Copia el ID y el secreto en `.env.local` (y en Vercel al publicar) y reinicia la app.

Quien entra con Google por primera vez pasa al alta del negocio. Si ya tenía cuenta con el mismo correo, se une a esa cuenta.

## Scripts

| Script                             | Qué hace                                                        |
| ---------------------------------- | --------------------------------------------------------------- |
| `pnpm dev`                         | Servidor de desarrollo                                          |
| `pnpm build` / `pnpm start`        | Build y servidor de producción                                  |
| `pnpm lint` / `pnpm format`        | Biome: comprobar / arreglar lint y formato                      |
| `pnpm typecheck`                   | Genera los tipos de rutas y ejecuta `tsc`                       |
| `pnpm test`                        | Tests unitarios (dominio, casos de uso, adaptadores en memoria) |
| `pnpm test:int`                    | Contratos de los repositorios contra Postgres real              |
| `pnpm e2e`                         | Recorrido completo con Playwright (necesita la app arrancada)   |
| `pnpm db:generate --name <cambio>` | Genera una migración desde `src/db/schema.ts`                   |
| `pnpm db:migrate`                  | Aplica las migraciones pendientes                               |
| `pnpm db:local`                    | Postgres local sin Docker (PGlite), datos en `.local-db/`       |
| `pnpm db:seed`                     | Usuario y negocio de demo (solo en base de datos local)         |
| `pnpm db:seed:grooming`            | Demo de peluquería canina (solo en base de datos local)         |
| `pnpm mail:local`                  | Buzón local para ver los correos sin enviarlos (puerto 3026)    |
| `pnpm blocked:open`                | Abre datos bloqueados, dejando registro de quién y por qué      |

`pnpm e2e` necesita el buzón: arranca `pnpm mail:local` y la app con `RESEND_API_KEY=local` y `RESEND_API_URL=http://127.0.0.1:3026`.

Para usar el Chrome instalado en lugar del de Playwright: `CHROME_PATH=/ruta/a/chrome pnpm e2e`.

## Estructura

```
src/
├── app/
│   ├── (auth)/            registro, entrar, cerrar sesión
│   ├── onboarding/        alta del negocio
│   ├── panel/             zona privada: citas, servicios, horario, clientes, marca
│   ├── [tenant]/          página pública del negocio y reserva de cada servicio
│   ├── reserva/[id]/      gestión de la cita por el cliente (+ .ics)
│   └── api/auth/          endpoints de Better Auth
├── auth/                  adaptador de Better Auth y helpers de sesión
├── modules/
│   ├── tenancy/           negocios, miembros y marca (hexagonal)
│   └── scheduling/        servicios, horario, motor de huecos, citas y clientes (hexagonal)
├── db/                    esquema Drizzle y cliente
└── lib/                   env, formato de fechas, utilidades de formularios
drizzle/                   migraciones (0001 añade la restricción anti-solapes a mano)
```

## Desplegar (pendiente de aprobación de Javier)

No está publicado. Cuando se decida:

1. Repositorio privado en GitHub y proyecto en Vercel (región `fra1`, ver `vercel.json`).
2. Base de datos en Neon (Frankfurt). Las migraciones se aplican solas en el build de producción.
3. Variables: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `NEXT_PUBLIC_APP_URL=https://guardahora.es`,
   `RESEND_API_KEY` y `EMAIL_FROM` con el dominio verificado.
4. Dominio: comprar `guardahora.es` y añadirlo como dominio del proyecto en Vercel. Antes, comprobar que el nombre no choca con marcas registradas (OEPM y EUIPO).
5. Ojo: el plan Hobby de Vercel es solo para uso no comercial. Para cobrar a clientes hace falta Vercel Pro.
