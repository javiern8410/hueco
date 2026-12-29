# Varios sillones o profesionales

_Agente: desarrollo · Fecha: 2026-12-25 · Estado: propuesta, pendiente de Javier_

Qué hace falta para que Guardahora sirva a salones con varios sillones o profesionales, y a negocios que atienden más de un servicio al mismo tiempo.

## 1. Cómo está hoy

- **Una sola agenda por negocio.** Postgres impide que dos citas confirmadas del mismo negocio se solapen (`bookings_no_overlap`: `tenant_id` + franja). Un salón con tres sillones solo puede dar una cita a la vez.
- **Un solo horario por negocio** (`schedules`, más días cerrados en `schedule_exceptions`). No hay horario ni vacaciones por persona.
- **El motor de huecos** (`scheduling/domain/slots.ts`) calcula los huecos libres a partir de un horario y una lista de citas ocupadas. Es puro y no cambia: basta con llamarlo una vez por sillón.
- **El equipo ya existe** en el modelo (`memberships`, con roles), pero no se puede invitar a nadie todavía, y "persona con acceso al panel" no es lo mismo que "sillón donde se atiende".

## 2. Alcance

**Una cita es para un solo servicio, con un solo puesto o profesional** (decisión de Javier, 2026-12-25). Si un cliente quiere, por ejemplo, corte de pelo y arreglo de barba, el negocio crea un servicio "Corte y barba" con la duración y el precio de los dos. No hacemos citas con varios servicios ni servicios que ocupen dos puestos a la vez.

Lo que sí hace falta es que el salón tenga **varios puestos en paralelo**: 3 sillones o 3 peluqueras, o 2 camillas en una fisio, cada uno con su agenda. El cliente elige con quién o "me da igual", y Guardahora asigna un puesto libre.

## 3. Qué hay que hacer: varios puestos

### Datos

- **Tabla nueva `resources`** (con `tenant_id`, como toda tabla de negocio). Guarda el nombre que ve el cliente ("Lucía", "Sillón 2"), el tipo (persona o puesto), el orden, si está activo y, opcionalmente, el miembro del equipo al que corresponde. Un sillón no necesita usuario; una peluquera con acceso al panel sí lo tiene.
- **Horario por recurso:** cada recurso tiene su horario semanal y sus días libres (vacaciones de una persona), dentro del horario del negocio. Si no tiene horario propio, usa el del negocio.
- **Qué recurso hace qué servicio:** tabla `event_type_resources`. Por defecto, todos los recursos hacen todos los servicios.
- **`bookings.resource_id`**: toda cita queda asignada a un recurso.
- **La garantía de no solapar pasa del negocio al recurso:** la restricción de exclusión usa `resource_id` en lugar de `tenant_id`. Sigue siendo imposible dar dos veces el mismo hueco, aunque reserven dos personas en el mismo instante.
- **Migración sin cambios para quien ya usa Guardahora:** se crea un recurso por negocio con su horario actual y se le asignan todas las citas. Un negocio con un solo recurso funciona igual que hoy y no ve nada nuevo.

### Motor y reservas

- **Huecos de "me da igual":** la unión de los huecos de cada recurso que puede hacer el servicio. **Huecos de un recurso concreto:** solo los suyos.
- **Al reservar con "me da igual",** Guardahora elige el recurso libre con menos citas ese día, para repartir el trabajo. Si otro cliente lo coge en ese mismo instante, la base de datos lo rechaza y se prueba con el siguiente.
- **Cambiar la hora y crear citas desde el panel** siguen el mismo camino.
- **Tests de contrato:** aislamiento entre negocios en las tablas nuevas, dos reservas simultáneas en el último sillón libre y un recurso de vacaciones.

### Pantallas

- **Panel › Equipo y puestos (nuevo):** alta y baja de recursos, horario y días libres de cada uno, y qué servicios hace.
- **Panel › Citas:** filtro por recurso. Hace falta además la vista de día en columnas (una por sillón), ya prevista en el plan como "panel de calendario semanal".
- **Ficha de la cita:** con quién es y "cambiar a otro sillón".
- **Página de reservas:** "¿Con quién?" con "Me da igual" marcado por defecto. El negocio puede ocultar esta pregunta y asignar siempre solo.
- **Correos:** el del cliente dice con quién es la cita, si el negocio lo muestra. El aviso del negocio puede ir también a la persona asignada.

### Lo que hay que cuidar

- **Datos personales de los empleados:** el nombre de cada profesional en la página pública es un dato personal del que el negocio es responsable. Guardahora solo muestra el nombre que el negocio escriba, sin foto ni apellidos obligatorios. Hay que actualizar `docs/privacidad.md` y el contrato de encargado, con revisión del agente `legal`.
- **Permisos:** un miembro del equipo verá por defecto solo su agenda, y propietarios y administradores lo verán todo. Depende de poder invitar al equipo, que aún no existe (fase 2 del plan). Hasta entonces, quien entra al panel gestiona todos los puestos.
- **Diseño:** el color de cada recurso sale de la tabla de colores de `docs/diseno.md` (en orden). Así no se crean colores nuevos y funciona también en modo oscuro.
- **Precio:** el número de puestos separa los planes (decisión de Javier, 2026-12-25). Los precios concretos los propone `analista-mercado` en `cubecompany/docs/productos/hueco/precios.md`. Hasta que haya cobro (fase 3), no se limita el número de puestos.

### Plan de ejecución

Unos **8 a 10 días de trabajo**, una estimación interna sin medir. Son tres entregas. Cada una deja la app funcionando, pasa todas las comprobaciones (lint, tipos, tests unitarios y de integración, build y pruebas de punta a punta) y se sube a GitHub solo con el sí de Javier. Nada se publica en producción.

**Entrega 1 · Base de datos y motor por puesto (2-3 días). El negocio no nota nada.** _Hecha y subida el 2026-12-26 (migraciones 0012 y 0013)._

1. Esquema: tablas `resources` (con `tenant_id`), `resource_schedules` y `event_type_resources`, y la columna `bookings.resource_id`. Migración generada y revisada.
2. Migración de datos: un puesto por negocio, con el horario y los días cerrados actuales; todas las citas, a ese puesto. Después, `resource_id` pasa a ser obligatorio.
3. Cambiar la restricción `bookings_no_overlap` de negocio a puesto, en una migración `--custom` como la `0001`.
4. Dominio: tipo `Resource` y horario efectivo de un puesto (el suyo, recortado al del negocio y sin sus días libres). Tests puros, con cambio de hora.
5. Repositorios: `ResourceRepository` en Drizzle y en memoria. Contrato con el caso de aislamiento entre negocios.
6. Disponibilidad: huecos por puesto y unión para "me da igual". La reserva elige el puesto libre con menos citas ese día y, si choca, prueba con el siguiente. Lo mismo al cambiar la hora y al crear citas desde el panel.
7. Tests: dos reservas a la vez en el último puesto libre, un puesto de vacaciones, y que un negocio de un puesto da los mismos huecos que hoy.
8. Documentación: `arquitectura.md`, `decisiones.md` y `CHANGELOG.md`. **Punto de control con Javier: subir la entrega 1.**

**Entrega 2 · Equipo y puestos en el panel (3-4 días).** _Hecha y subida el 2026-12-26 (702de9b). Las casillas de puestos en la ficha del servicio se dejaron fuera (ver `decisiones.md`)._

1. Nueva sección "Equipo y puestos" en el menú, con un color de la tabla de `diseno.md`: lista, alta, cambio de nombre, orden y baja. Un puesto con citas futuras no se borra; se desactiva, con aviso.
2. Horario propio y días libres por puesto, con los mismos componentes que "Horario".
3. Qué servicios hace cada puesto: casillas en la ficha del puesto y en la del servicio.
4. Ficha de la cita: con qué puesto es y "Cambiar de puesto" (solo a uno libre a esa hora).
5. Crear cita desde el panel: elegir puesto o "el que esté libre".
6. Registro de actividad: alta, baja y cambios de puesto en el registro del negocio.
7. Prueba de punta a punta: un salón con 2 puestos recibe dos reservas a la misma hora, y una tercera ya no cabe. Revisión a 375, 768 y 1280 px en claro y oscuro. **Punto de control con Javier.**

**Entrega 3 · Página de reservas, agenda por columnas y correos (3 días).** _Hecha el 2026-12-26, sin subir (migración 0014). La revisión del agente `legal` queda pendiente._

1. Página de reservas: "¿Con quién?", con "Me da igual" marcado por defecto, solo si el negocio tiene más de un puesto. Ajuste "Dejar elegir profesional", activado por defecto.
2. Panel › Citas: vista de día con una columna por puesto (en móvil, un puesto cada vez) y filtro por puesto en la lista.
3. Correos y archivo de calendario: "Con Lucía" en la confirmación, el cambio y el recordatorio, si el negocio deja elegir.
4. Privacidad: los nombres de los profesionales son datos del negocio. Actualizar `docs/privacidad.md`, la página de privacidad de cada negocio y el contrato de encargado (borrador), con revisión del agente `legal`.
5. Demo: la peluquería canina pasa a tener 2 puestos (`pnpm db:seed:grooming`).
6. Manual de marca y `diseno.md`: el color por puesto y la agenda por columnas. **Punto de control con Javier: subir.**

**Después, aparte:** invitar al equipo (cada profesional con su acceso y viendo su agenda) y el límite de puestos por plan cuando haya cobro.

## 4. Fuera de alcance

- **Varios servicios en una cita:** se resuelve con un servicio combinado que crea el negocio.
- **Servicios con espera** (atender a otro cliente durante el reposo de un tinte) y **citas que ocupan dos puestos** (masajista y cabina): no se hacen.
- **Plazas** (una clase de 8): es otro tipo de negocio. Se valorará si llega a pedirlo un piloto.

Por eso basta con guardar `resource_id` en la cita. Hacía falta una tabla de ocupación aparte solo si se hacían los servicios con espera o las citas con dos puestos.

## 5. Antes de construir

Según nuestra regla de validar antes de construir, conviene preguntar a los 2-3 primeros salones con los que hablemos:

- ¿Cuántos puestos o profesionales tienen?
- ¿Sus clientes eligen profesional o les da igual?
- ¿Sus profesionales tienen horarios distintos?
- ¿Venden combinaciones (corte y barba, lavar y peinar) que encajen como un solo servicio?

Con eso confirmamos el diseño antes de construirlo.

## Decisiones que necesito de Javier

1. Si empezamos ahora con los varios puestos.
2. ~~Si el número de puestos marca el plan de precio~~: sí (Javier, 2026-12-25). Precios en `cubecompany/docs/productos/hueco/precios.md`.
