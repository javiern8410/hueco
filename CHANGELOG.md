# Registro de cambios

Todos los cambios que se notan en Hueco, del más reciente al más antiguo. Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones con [SemVer](https://semver.org/lang/es/).
Las decisiones (qué elegimos y por qué) están en [`docs/decisiones.md`](docs/decisiones.md). El plan del CRM, en [`docs/crm.md`](docs/crm.md).

Cómo se escribe: una línea por cambio, en castellano y pensando en quien usa Hueco, no en el código. Cada entrada va en _Sin publicar_ hasta que se despliegue; entonces se le pone número y fecha.

## [Sin publicar]

### Añadido

- **CRM · Eliminar un cliente y sus datos** (derecho de supresión), en "Datos y privacidad" de la ficha: se escribe su nombre para confirmar. Se borran la ficha, las notas y la actividad; sus citas pasadas se quedan sin datos personales para que las cifras cuadren. Si tiene citas pendientes, hay que cancelarlas antes. Solo propietarios y administradores.
- **CRM · Fusionar fichas duplicadas:** la ficha avisa si hay otra parecida (mismo correo, teléfono o nombre). Se ve cómo quedará antes de confirmar; las citas y la actividad pasan a la ficha que se queda.
- **CRM · Permiso para comunicaciones comerciales:** casilla opcional y sin marcar en la reserva online, y botón en la ficha para registrar lo que el cliente diga al equipo. Se guardan la fecha y el origen, y sale en el CSV. Los avisos de las citas no dependen de él.
- **CRM · Actividad en la ficha:** quién creó, cambió, canceló o marcó cada cosa y cuándo (una persona del equipo o el propio cliente).

- **CRM · Alta de clientes desde el panel** (`/panel/clientes/nuevo`): nombre, correo, teléfono, etiquetas y notas. Para quien llama o viene sin reservar online. Basta con el correo o el teléfono.
- **CRM · Editar los datos de un cliente** desde su ficha ("Editar datos"), con aviso si el correo ya está en otra ficha y enlace a ella.
- **CRM · Etiquetas de cliente** ("Bono 10", "VIP"…): se escriben separadas por comas, se ven en la lista y en la ficha, y la lista se filtra por etiqueta con un toque. Hasta 10 por cliente, de 30 caracteres.
- **CRM · Resumen en la ficha:** citas realizadas, próximas y canceladas, cliente desde, próxima cita o última visita.
- **CRM · Exportar clientes a CSV** (botón "Exportar CSV", solo propietarios y administradores). Se abre bien en Excel en español: separado por punto y coma, con tildes y sin fórmulas peligrosas.
- La búsqueda de clientes también encuentra por teléfono.
- **CRM · Crear citas desde el panel** ("Nueva cita" en Citas y en la ficha del cliente): para quien llama o viene en persona. Se elige servicio (solo los visibles), día y una de las horas libres dentro del horario, sin la antelación mínima y hasta 90 días vista, y un cliente de la lista o uno nuevo (con correo o solo teléfono). Opcionalmente le llega la confirmación por correo; al negocio le llega siempre una copia al correo de avisos.
- **Servicios · Aviso al ocultar un servicio con citas pendientes:** dice cuántas tiene, que no se podrán reservar nuevas y que las que hay no se cancelan. También al eliminarlo (si tiene citas, se oculta).
- **Ajustes · Días vista para citas desde el panel** (por defecto, 90): hasta cuándo puede dar cita el equipo. Cada negocio lo cambia en "Marca y ajustes".
- **CRM · Página de cada cita** con sus detalles, de dónde vino (tu página o el panel) y lo que se puede hacer con ella.
- **CRM · Cambiar la hora de una cita** desde el panel, entre las horas libres. Opcionalmente se avisa al cliente por correo con la hora nueva, la anterior y el enlace para cancelar; el negocio recibe siempre una copia.
- **CRM · "No vino":** las citas pasadas se pueden marcar como ausencia (y deshacerlo). Las ausencias se cuentan en la ficha, en la lista de clientes y en el CSV.
- **CRM · Nota interna por cita** (lo que se hizo en la sesión): se ve en las citas pasadas y en el historial de la ficha. Nunca se envía al cliente.
- **Desarrollo · Base de datos local sin Docker** (`pnpm db:local`, PGlite; los datos se guardan en `.local-db/`).
- **Desarrollo · Usuario de pruebas** (`pnpm db:seed`): negocio "Fisio Turia (demo)" con 3 servicios, 7 clientes con etiquetas y notas, citas próximas, pasadas y una cancelada, una cita creada desde el panel, notas por cita y una ausencia. Solo se ejecuta contra una base de datos local. Si la demo ya existe, le añade lo que falte de las novedades.

### Cambiado

- El correo del cliente pasa a ser opcional en la base de datos (migración `0002_contacts_crm`). Las reservas online lo siguen pidiendo.
- Las citas guardan su origen, su nota interna y pueden no tener correo si el cliente solo dio teléfono (migración `0003_bookings_backoffice`). Los negocios guardan sus días vista del panel (migración `0004_tenant_panel_horizon`). Permiso comercial de cada cliente y tabla de actividad (migración `0005_contact_privacy`).
- En el historial de la ficha, "Cancelada" pasa a gris y el rojo queda para "No vino". Cada cita del historial abre su página.
- La exportación CSV añade la columna "Ausencias".
- El estado vacío de Clientes explica cómo añadir uno a mano; si hay más de 200 clientes, avisa de que se muestran los 200 primeros.

### Corregido

- Buscar `%` o `_` en clientes ya no devuelve resultados de más (se buscaban como comodines).
- Cambiar de sección en el panel ya no se queda esperando a que lleguen los datos: aparece al momento un esqueleto de la página (aviso "Insight" de Next.js en desarrollo).
- En la lista de clientes, "Última" mostraba la próxima cita cuando el cliente tenía una futura. Ahora es la última visita que ya ha pasado.

## 2026-12-19 · Diseño y responsive

### Añadido

- Reglas visuales de la aplicación en `docs/diseno.md`: significado fijo de cada color, tipografía, componentes, movimiento, páginas del negocio, accesibilidad y responsive.
- Panel en móvil y tablet: barra de pestañas fija abajo y menú de cuenta tras la inicial del negocio, que se cierra al tocar fuera, con Escape o al navegar.
- Insignias de estado (`badge-success`, `badge-danger`, `badge-muted`).

### Cambiado

- Citas, horario, clientes, servicios, página de reserva y gestión de la cita adaptados a móvil: filas apiladas, lista de tarjetas en lugar de tabla y rejilla de horas libres.
- Colores `sun-700` y `rose-700` algo más oscuros y nuevo color de foco, para cumplir el contraste AA.

### Corregido

- La página de Servicios se salía de la pantalla en móvil.
- El horario se salía de la pantalla en tablet.
- La coma de "solos," quedaba sola al principio de línea en el titular de la landing en móvil.

## [0.1.0] · 2026-12-19 · Base

Primera versión, solo en local: cuentas (correo o Google), alta de negocio con marca propia, servicios, horario semanal, página pública con calendario y zonas horarias, reserva sin registro, gestión de la cita por enlace (.ics y cancelar), panel de citas, fichas de cliente con notas y correos con Resend. Garantía de no solapamiento en Postgres.
