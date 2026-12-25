# Varios sillones o profesionales

_Agente: desarrollo · Fecha: 2026-12-25 · Estado: propuesta, pendiente de Javier_

Qué hace falta para que Hueco sirva a salones con varios sillones o profesionales, y a negocios que atienden más de un servicio al mismo tiempo.

## 1. Cómo está hoy

- **Una sola agenda por negocio.** Postgres impide que dos citas confirmadas del mismo negocio se solapen (`bookings_no_overlap`: `tenant_id` + franja). Un salón con tres sillones solo puede dar una cita a la vez.
- **Un solo horario por negocio** (`schedules`, más días cerrados en `schedule_exceptions`). No hay horario ni vacaciones por persona.
- **El motor de huecos** (`scheduling/domain/slots.ts`) calcula los huecos libres a partir de un horario y una lista de citas ocupadas. Es puro y no cambia: basta con llamarlo una vez por sillón.
- **El equipo ya existe** en el modelo (`memberships`, con roles), pero no se puede invitar a nadie todavía, y "persona con acceso al panel" no es lo mismo que "sillón donde se atiende".

## 2. Alcance

**Una cita es para un solo servicio, con un solo puesto o profesional** (decisión de Javier, 2026-12-25). Si un cliente quiere, por ejemplo, corte de pelo y arreglo de barba, el negocio crea un servicio "Corte y barba" con la duración y el precio de los dos. No hacemos citas con varios servicios ni servicios que ocupen dos puestos a la vez.

Lo que sí hace falta es que el salón tenga **varios puestos en paralelo**: 3 sillones o 3 peluqueras, o 2 camillas en una fisio, cada uno con su agenda. El cliente elige con quién o "me da igual", y Hueco asigna un puesto libre.

## 3. Qué hay que hacer: varios puestos

### Datos

- **Tabla nueva `resources`** (con `tenant_id`, como toda tabla de negocio). Guarda el nombre que ve el cliente ("Lucía", "Sillón 2"), el tipo (persona o puesto), el orden, si está activo y, opcionalmente, el miembro del equipo al que corresponde. Un sillón no necesita usuario; una peluquera con acceso al panel sí lo tiene.
- **Horario por recurso:** cada recurso tiene su horario semanal y sus días libres (vacaciones de una persona), dentro del horario del negocio. Si no tiene horario propio, usa el del negocio.
- **Qué recurso hace qué servicio:** tabla `event_type_resources`. Por defecto, todos los recursos hacen todos los servicios.
- **`bookings.resource_id`**: toda cita queda asignada a un recurso.
- **La garantía de no solapar pasa del negocio al recurso:** la restricción de exclusión usa `resource_id` en lugar de `tenant_id`. Sigue siendo imposible dar dos veces el mismo hueco, aunque reserven dos personas en el mismo instante.
- **Migración sin cambios para quien ya usa Hueco:** se crea un recurso por negocio con su horario actual y se le asignan todas las citas. Un negocio con un solo recurso funciona igual que hoy y no ve nada nuevo.

### Motor y reservas

- **Huecos de "me da igual":** la unión de los huecos de cada recurso que puede hacer el servicio. **Huecos de un recurso concreto:** solo los suyos.
- **Al reservar con "me da igual",** Hueco elige el recurso libre con menos citas ese día, para repartir el trabajo. Si otro cliente lo coge en ese mismo instante, la base de datos lo rechaza y se prueba con el siguiente.
- **Cambiar la hora y crear citas desde el panel** siguen el mismo camino.
- **Tests de contrato:** aislamiento entre negocios en las tablas nuevas, dos reservas simultáneas en el último sillón libre y un recurso de vacaciones.

### Pantallas

- **Panel › Equipo y puestos (nuevo):** alta y baja de recursos, horario y días libres de cada uno, y qué servicios hace.
- **Panel › Citas:** filtro por recurso. Hace falta además la vista de día en columnas (una por sillón), ya prevista en el plan como "panel de calendario semanal".
- **Ficha de la cita:** con quién es y "cambiar a otro sillón".
- **Página de reservas:** "¿Con quién?" con "Me da igual" marcado por defecto. El negocio puede ocultar esta pregunta y asignar siempre solo.
- **Correos:** el del cliente dice con quién es la cita, si el negocio lo muestra. El aviso del negocio puede ir también a la persona asignada.

### Lo que hay que cuidar

- **Datos personales de los empleados:** el nombre de cada profesional en la página pública es un dato personal del que el negocio es responsable. Hueco solo muestra el nombre que el negocio escriba, sin foto ni apellidos obligatorios. Hay que actualizar `docs/privacidad.md` y el contrato de encargado, con revisión del agente `legal`.
- **Permisos:** un miembro del equipo ve por defecto solo su agenda. Propietarios y administradores lo ven todo.
- **Diseño:** el color de cada recurso sale de la tabla de colores de `docs/diseno.md` (en orden). Así no se crean colores nuevos y funciona también en modo oscuro.
- **Precio:** el número de puestos es la forma natural de separar planes (por ejemplo, 1 puesto en el básico y varios en el siguiente). Lo decide Javier con el agente `analista-mercado`. No tengo datos comprobados de precios por puesto de la competencia en España.

### Esfuerzo

Unos **8 a 10 días de trabajo**. Es una estimación interna sin medir, comparable a la del CRM. Se puede entregar en tres partes que se suben por separado:

1. Datos, migración y motor por recurso, sin cambios visibles (2-3 días).
2. Pantalla de equipo y puestos, y asignación al reservar (3-4 días).
3. "¿Con quién?" en la página pública, vista de día por columnas y correos (3 días).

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
2. Si el número de puestos marca el plan de precio (lo concretaría `analista-mercado`).
