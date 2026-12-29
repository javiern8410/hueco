# Arquitectura por complejidad

> En Guardahora: `src/modules/tenancy/` (negocios, miembros y marca) y `src/modules/scheduling/` (servicios, horario, motor de huecos, citas y clientes) son de **nivel 2 (Hexagonal)**: tienen reglas propias que se prueban sin base de datos (cálculo de huecos con zonas horarias, solapes, cancelaciones) e integraciones que cambiarán (correo, calendarios externos, pagos). `scheduling` es el candidato a subir a **nivel 3** cuando entren los webhooks, la API pública y los recordatorios por cron. En `scheduling`, cada cita es de un puesto (`resources`) y la base de datos impide que dos citas del mismo puesto se solapen; el motor de huecos calcula los de cada puesto con su horario (el del negocio, recortado y sin sus días libres) y la reserva elige uno (`docs/recursos.md`). La identidad (usuarios, sesiones, contraseñas) es de Better Auth y su adaptador vive en `src/auth/`.
>
> Multiempresa: base de datos compartida con `tenant_id` en todas las tablas. Cada método de repositorio recibe el `tenantId` y filtra por él; los contratos (`*.contract.ts`) comprueban que un negocio no ve datos de otro. Más adelante se reforzará con Row Level Security de Postgres (ver el plan de desarrollo).

Elegimos la arquitectura de cada módulo según su complejidad, no por defecto. Se decide al escribir `arquitectura.md` del producto y se puede subir de nivel cuando el módulo crezca.

## Regla común: la base de datos es intercambiable

En todos los niveles, cambiar de motor de base de datos (Postgres, MySQL, SQLite, un servicio externo...) solo puede tocar la capa de infraestructura, nunca la lógica de la aplicación.

- **Solo los adaptadores tocan la BD.** Drizzle, `pg` y `@/db` solo se importan en `src/db/`, en `infrastructure/` de cada módulo y en ficheros `*.repository.ts` del nivel simple. Biome lo hace cumplir.
- **La lógica habla con interfaces.** Casos de uso, Server Actions, páginas y componentes reciben o llaman a un repositorio (puerto); nunca construyen consultas.
- **Tipos propios, no de la BD.** Los tipos de dominio se escriben a mano. Nada de `typeof tabla.$inferSelect` fuera de infraestructura: atarían la lógica al esquema.
- **Sin SQL ni tipos específicos del motor en la lógica.** Errores del motor se traducen en el adaptador a errores de dominio.
- **Test de contrato por repositorio.** Cada puerto tiene un contrato (`*.contract.ts`) que deben pasar todos sus adaptadores: el de memoria en `pnpm test` y el de Postgres en `pnpm test:int`. Un motor nuevo se acepta cuando su adaptador pasa el contrato.
- **Qué cambia al migrar de motor:** `src/db/` (esquema y cliente), los adaptadores de `infrastructure/` y `*.repository.ts`, `drizzle.config.ts`, las migraciones. Nada más.

## Cómo elegir

| Nivel                                | Cuándo                                                                                                                                                    | Estructura                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1. Simple (por funcionalidad)        | CRUD, landing, formularios, poca o ninguna regla de negocio, una sola fuente de datos                                                                     | `src/features/<dominio>/`                                                                               |
| 2. Hexagonal (puertos y adaptadores) | Reglas de negocio que merecen tests sin BD, o integraciones externas que pueden cambiar (pagos, email, OCR, APIs de terceros)                             | `src/modules/<contexto>/` con `domain/`, `application/`, `infrastructure/`                              |
| 3. Clean Architecture                | Núcleo del producto con dominio rico: varios casos de uso encadenados, invariantes complejas, varios puntos de entrada (web, cron, webhooks, API pública) | Hexagonal + `interface/` con controladores y presentadores, DTO de entrada y salida en cada caso de uso |

Regla práctica: empieza en el nivel más bajo que cubra el caso. Si un `features/` empieza a acumular `if` de negocio o a llamar a un servicio externo, pásalo a `modules/`.

## Nivel 1: Simple

```
src/features/<dominio>/
├── <dominio>.repository.ts   único fichero que importa Drizzle; exporta funciones con tipos propios
├── actions.ts                Server Actions: validan con Zod y llaman al repositorio
├── schema.ts                 esquemas Zod y tipos del dominio
└── *.tsx                     componentes
```

Aunque no haya capas, el repositorio es la frontera con la BD: cambiar de motor solo reescribe ese fichero.

## Nivel 2: Hexagonal

```
src/modules/<contexto>/
├── domain/          entidades, value objects y errores. TypeScript puro.
├── application/     casos de uso (make<UseCase>(deps)) y puertos (interfaces)
├── infrastructure/  adaptadores: repositorios Drizzle, clientes de APIs
└── index.ts         raíz de composición y API pública del módulo
```

- Los adaptadores _de entrada_ son Next: Server Actions, Route Handlers y páginas en `src/app/`. Traducen la petición a una llamada al caso de uso.
- Los adaptadores _de salida_ viven en `infrastructure/` e implementan los puertos de `application/ports.ts`.
- Los casos de uso se testean con el adaptador en memoria, sin base de datos (ver `src/modules/scheduling/application/booking.test.ts`).
- `repositories.contract.ts` y `tenant-repository.contract.ts` definen el contrato de los puertos; los pasan los adaptadores en memoria y los de Drizzle.
- Ejemplos completos: `src/modules/tenancy/` y `src/modules/scheduling/`.

## Nivel 3: Clean Architecture

Igual que el nivel 2, más:

```
src/modules/<contexto>/
├── domain/
├── application/
│   ├── <use-case>/
│   │   ├── <use-case>.ts       caso de uso
│   │   ├── input.ts            DTO de entrada validado con Zod
│   │   └── output.ts           DTO de salida (nunca entidades de dominio)
│   └── ports.ts
├── interface/       controladores (adaptan Server Actions, webhooks, cron) y presentadores
├── infrastructure/
└── index.ts
```

- Cada caso de uso tiene su propio DTO de entrada y salida; las entidades no cruzan la frontera de `application/`.
- `interface/` permite que la web, un webhook y un cron llamen al mismo caso de uso con su propio controlador.

## Reglas que comprueba Biome

| Capa                                        | No puede importar                                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `domain/`                                   | Next, React, Drizzle, `pg`, Better Auth, `@/db`, `@/lib`, `@/app`, ni `application/`, `infrastructure/` o `interface/` |
| `application/`                              | Lo mismo, salvo `domain/`; nunca `infrastructure/` ni `interface/`                                                     |
| `src/app`, `src/features`, `src/components` | El interior de un módulo: solo `@/modules/<nombre>`                                                                    |

Están en `biome.json` (`overrides`), así que `pnpm lint` y la CI fallan si se rompe la dirección de las dependencias.
