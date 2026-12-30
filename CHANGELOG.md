# Registro de cambios

Todos los cambios que se notan en Hueco, del más reciente al más antiguo. Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones con [SemVer](https://semver.org/lang/es/).
Las decisiones (qué elegimos y por qué) están en [`docs/decisiones.md`](docs/decisiones.md). El plan del CRM, en [`docs/crm.md`](docs/crm.md).

Cómo se escribe: una línea por cambio, en castellano y pensando en quien usa Hueco, no en el código. Cada entrada va en _Sin publicar_ hasta que se despliegue; entonces se le pone número y fecha.

## [Sin publicar]

### Añadido

- **Invitar al equipo** (`/panel/equipo/acceso`, desde "Equipo y puestos" y desde "Marca y ajustes"): propietarios y administradores invitan por correo como miembro o administrador. La persona entra o crea su cuenta con ese correo y se une con un botón, desde el enlace o al entrar. Se ven las invitaciones pendientes con "Reenviar" y "Anular", y cada persona del equipo con su rol. El propietario cambia roles y se puede quitar el acceso al momento. Las invitaciones caducan a los 7 días y todo queda en el registro del negocio.

- **Compartir tu página** (`/panel/compartir`, desde la tarjeta del inicio del panel y desde "Marca y ajustes"): el enlace con "Copiar" y "Compartir" (el menú del móvil), dónde ponerlo en Instagram, WhatsApp Business y Google, un mensaje para los clientes con "Enviar por WhatsApp", el código QR para descargar en PNG o imprimir como cartel, y el código para la web del negocio: un botón "Reservar cita" con su color o la página de reservas dentro de su web.
- Las páginas de reserva y de la cita se pueden insertar en otra web. El resto (panel, acceso, legales, portada) sigue sin poder ir dentro de otra web.
- Propuestas de logo para Guardahora en `docs/marca/logo-guardahora.html`.

### Corregido (2026-12-30)

- Las bases de datos locales creadas antes del cambio de nombre seguían mostrando `hueco.test` en las cuentas de demo y en el correo de privacidad, y "Contrato con Hueco" en la copia del contrato. `pnpm db:seed` y `pnpm db:seed:grooming` lo pasan ahora a Guardahora sin borrar nada.

- "Compartir tu página" no tenía su propia pantalla de carga, como el resto de páginas del panel: al abrirla se esperaba a comprobar la sesión y Next.js lo avisaba en desarrollo. Una prueba exige ahora `loading.tsx` en cada página del panel.
- El cartel del QR se imprimía en dos hojas: el resto de la página, aunque oculto, seguía ocupando sitio. Ahora se imprime solo el cartel, en una hoja A4 (`e2e/share.spec.ts` lo comprueba).

### Cambiado (2026-12-30, páginas de la cita)

- La página de la cita y la de cambiar la hora usan el estilo nuevo de las páginas de reserva: franja del color del negocio, la marca de confirmada que aparece una vez, la cita como un billete con la hora en grande, "Añadir a mi calendario" como botón principal, días en fichas que se deslizan y horas por mañana, tarde y noche.

### Cambiado (2026-12-29, hora peninsular)

- **Todo va en hora peninsular.** Desaparece la elección de zona horaria: en el alta, en "Marca y ajustes", en el horario y en la página de reservas (que ya no cambia las horas según el país del visitante). Las páginas y los correos dicen "hora peninsular". Una migración pasa los negocios, horarios y citas que hubiera a `Europe/Madrid`; las horas guardadas no cambian porque van en UTC.

### Cambiado (2026-12-29, páginas de reserva)

- **Páginas de reserva más vivas y pensadas para el móvil.** Cabecera con el color del negocio a todo lo ancho, sus datos en fichas y una entrada suave. Cada servicio dice su próximo hueco ("Próximo hueco: hoy, 18:30"). Al reservar, una barra de pasos, el calendario empieza en la semana actual, las horas van por mañana, tarde y noche en botones grandes, "¿Con quién?" muestra la inicial de cada persona y la hora elegida se ve en una tarjeta del color del negocio. Con colores de marca claros el texto pasa a oscuro y el contraste se mantiene.

### Corregido (2026-12-29)

- Si dos negocios se dan de alta a la vez con la misma dirección, o se guardan a la vez dos servicios con la misma dirección, el segundo ve "Esta dirección ya está en uso" o "Ya tienes otro servicio con esta dirección" en lugar de un error. La base de datos ya impedía el duplicado.

### Cambiado (2026-12-29)

- El producto se llama **Guardahora** (`guardahora.es`) en todo lo visible: cabeceras, pie de las páginas de reserva, correos, textos legales y política de privacidad de cada negocio. El nombre y el dominio están solo en `src/config/product.ts`; los textos legales los toman con `{{PRODUCT_NAME}}`. El repositorio y los nombres internos siguen siendo `hueco`.
- Modo oscuro en gris carbón suave en lugar de azul marino; el azul y el melocotón del logo quedan para los acentos.
- Ya no queda rastro de Hueco: nombres de los archivos que se descargan (textos legales, contrato y exportación), formato de la exportación (`guardahora-1`), archivo de calendario, clave del modo oscuro (`guardahora-theme`; quien lo tenía elegido vuelve una vez al modo del sistema), cuentas de demo (`@guardahora.test`) y documentos.
- Logo nuevo: una G hecha con las piezas de Expancube y la pieza melocotón dentro, en la cabecera y en el icono de la pestaña. Sustituye a la H de Hueco.

- Avisos en "Equipo y puestos" para que el negocio informe a su equipo de que su nombre sale en la página de reservas: en la casilla "Tus clientes eligen con quién", en el campo Nombre y al añadir el segundo puesto.
- Contrato de encargado y condiciones de uso, versión 0.2: recogen los nombres, horarios y días libres del equipo y su publicación si el negocio lo activa. Al entrar, el panel pide aceptarlos otra vez.
- **"¿Con quién?" en la página de reservas:** con más de un puesto que haga el servicio, el cliente elige persona o sillón, o "Me da igual" (marcado de entrada). Solo ve las horas libres de quien elige y, si cambia la hora desde su enlace, se queda con esa persona. Su cita, sus correos (confirmación, cambio y recordatorio) y el archivo de calendario dicen con quién es. Se apaga en "Equipo y puestos" → "Tus clientes eligen con quién"; entonces Hueco reparte las citas y no dice nombres.
- **Día por puesto** en Citas: una columna por persona o sillón (en el móvil, uno cada vez) y filtro por puesto en Próximas, Pasadas y Canceladas, que se aplica al elegirlo. Solo con más de un puesto.
- Si el equipo cambia de puesto una cita y el negocio dice nombres a sus clientes, al cliente le llega un correo con quién le atiende ahora.
- La demo de peluquería canina tiene dos peluqueras, Rocío y Nuria.
- **Equipo y puestos** en el panel: añade a las personas o sillones del negocio, cámbiales el nombre y el orden, y dalos de baja (si nunca tuvieron citas, se eliminan). Cada uno puede tener su propio horario dentro del del negocio, sus días libres y los servicios que hace. Las citas que ya hubiera no se cancelan: el panel avisa de cuántas quedan.
- **Varios puestos en las citas del panel:** la ficha de cada cita dice con quién es y permite cambiarla a otro puesto libre a esa hora (sin correo al cliente). Al crear una cita se elige el puesto o "el que esté libre". Con un solo puesto no cambia nada.
- **Base para salones con varios puestos** (sillones, mesas o profesionales): cada cita queda asignada a un puesto y dos citas solo chocan si son del mismo puesto. La reserva elige el puesto libre con menos citas ese día y, al cambiar la hora, mantiene el mismo si puede. De momento cada negocio tiene un único "Puesto 1" y todo funciona igual que antes; las pantallas para crear más llegan en la siguiente entrega.

- **Modo oscuro** en toda la app (landing, acceso, panel y páginas de reserva de cada negocio). Sigue el modo del dispositivo hasta que tocas el interruptor "Modo oscuro", y entonces recuerda tu elección en ese navegador. Los correos siguen en claro.
- **Manual de identidad y diseño de Hueco** (`docs/marca/identidad.html`): logo y sus versiones, colores, tipos, piezas, movimiento, voz, cómo se ven las páginas de cada negocio y el modo oscuro.
- **Logo propio de Hueco:** una H hecha con las piezas de Expancube, con la pieza melocotón entrando en su hueco. Cambia en la cabecera, el panel, el acceso, las páginas legales y el icono de la pestaña.
- **Días cerrados y horario especial** en "Horario": vacaciones, festivos o un día con otro horario, de un día o de un periodo. Mandan sobre el horario de la semana en la página de reservas, al cambiar la hora y en las citas del panel. Las citas que ya hubiera esos días no se cancelan: el panel avisa de cuántas quedan fuera del horario.
- **Demo de peluquería canina** (`pnpm db:seed:grooming`), con datos inventados, para enseñar Hueco a negocios del sector.
- **Registro del negocio** en "Datos legales y privacidad" (propietarios y administradores): quién elimina fichas o descarga los datos de todos los clientes, y cuántas fichas borra la limpieza automática. Sin datos de los clientes; se guarda 3 años.
- **Recordatorios por correo:** el día antes, por la tarde, cada cliente recibe un recordatorio con la hora, el lugar y el enlace para cambiarla o cancelarla. Se puede apagar en "Marca y ajustes". No se envía a clientes con el uso de sus datos limitado.
- **El cliente cambia la hora** desde el enlace de su cita, entre las horas libres del servicio y hasta su antelación mínima. A él y al negocio les llega un correo con la hora nueva y la anterior.
- **Legal · Datos legales y contrato:** al dar de alta el negocio se piden sus datos legales y se acepta el contrato de encargado. Hasta entonces no se abren el panel ni la página de reservas. Llega copia por correo y se descarga desde "Datos legales y privacidad".
- **Legal · Páginas públicas:** aviso legal, privacidad, cookies, condiciones y contrato de Hueco (borradores), y página de privacidad de cada negocio. Las páginas de reserva dicen quién es el negocio.
- **Legal · Plazo de conservación:** cada negocio elige 12, 24 o 36 meses desde la última cita; después, los datos se borran solos.
- **Legal · Bloqueo:** lo que se borra o se corrige se guarda cifrado 3 años, fuera del panel, y luego se destruye.
- **Legal · Permiso comercial confirmado:** el cliente lo confirma desde su correo y se da de baja desde la misma página, sin iniciar sesión.
- **CRM · Copia de los datos de un cliente** (para leer o en JSON) y **limitar su uso**, en "Datos y privacidad" de la ficha.
- **Ajustes · Copia de todo el negocio** en un archivo JSON.
- **Servicios · Precio** total con impuestos, obligatorio y visible antes de reservar.
- **Cuentas · Confirmar el correo y recuperar la contraseña.** La sesión se cierra con el navegador, salvo que se marque "Mantener la sesión iniciada".
- **Reservas · Límite** de reservas por dirección IP y por correo.
- **Ajustes · Subir el logo** a Hueco, en lugar de enlazarlo desde otra web.
- **Desarrollo · Buzón local** (`pnpm mail:local`) y apertura registrada de datos bloqueados (`pnpm blocked:open`).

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
- **Desarrollo · Usuario de pruebas** (`pnpm db:seed`): negocio de demo con 3 servicios, 7 clientes con etiquetas y notas, citas próximas, pasadas y una cancelada, una cita creada desde el panel, notas por cita y una ausencia. Solo se ejecuta contra una base de datos local. Si la demo ya existe, le añade lo que falte de las novedades.

### Cambiado

- Si ya tienes la sesión iniciada, "Entrar" y "Crear cuenta" te llevan directamente al panel.
- Los correos al negocio ya no llevan el nombre ni los datos del cliente, solo servicio, fecha y enlace al panel. Los del cliente no llevan notas ni motivos.
- Los permisos comerciales anteriores se retiran (migración `0006_legal_compliance`): no se guardó qué texto se aceptó. Hay que volver a pedirlos.
- Los servicios sin precio no se pueden reservar online hasta que se les ponga.
- Reservar con un correo que ya está en una ficha no cambia el nombre ni el teléfono de esa ficha.
- El enlace de una cita deja de funcionar 30 días después de la cita.
- Hueco no admite, de momento, centros ni profesionales sanitarios. La demo nueva es un estudio de peluquería ("Estudio Lúa").
- El correo del cliente pasa a ser opcional en la base de datos (migración `0002_contacts_crm`). Las reservas online lo siguen pidiendo.
- Las citas guardan su origen, su nota interna y pueden no tener correo si el cliente solo dio teléfono (migración `0003_bookings_backoffice`). Los negocios guardan sus días vista del panel (migración `0004_tenant_panel_horizon`). Permiso comercial de cada cliente y tabla de actividad (migración `0005_contact_privacy`).
- En el historial de la ficha, "Cancelada" pasa a gris y el rojo queda para "No vino". Cada cita del historial abre su página.
- La exportación CSV añade la columna "Ausencias".
- El estado vacío de Clientes explica cómo añadir uno a mano; si hay más de 200 clientes, avisa de que se muestran los 200 primeros.

### Corregido

- **Seguridad (auditoría del 22 de diciembre, ver `docs/seguridad.md`):**
  - Entrar con Google ya no une una cuenta que ya tiene contraseña. Quien la tenga entra con ella; la página lo explica.
  - Límite de intentos para entrar también por cuenta (50 por hora), venga de donde venga.
  - Como mucho 3 correos por hora a una misma dirección para cambiar la contraseña o confirmar el correo, también por la dirección interna.
  - Los límites ya no vuelven a cero a medianoche ni con la limpieza diaria.
  - El enlace de "volver a donde estabas" tras entrar ya no puede llevar a otra web.
  - Las versiones de prueba en Vercel tienen el registro cerrado, como producción, hasta que esté todo lo necesario.
  - No se reserva online con el correo de una ficha que tiene el uso limitado.
  - Como mucho 10 reservas al día con un mismo correo en todo Hueco.
  - Un administrador que cambia la marca o el logo ya no puede deshacer el plazo de conservación que eligió el propietario.
  - Una persona solo puede crear un negocio, aunque envíe el formulario dos veces a la vez.
  - Una cita cancelada no vuelve a quedar confirmada si el cliente la cambiaba justo a la vez.
  - El archivo de calendario (.ics) ya no deja colar líneas nuevas.
  - En los correos de una reserva online, el saludo ya no lleva el nombre que escribió quien reservó.
- **Seguridad:** el límite de intentos para entrar, crear cuenta y recuperar la contraseña también se aplica si alguien llama directamente a la dirección interna de inicio de sesión, y se cuenta en la base de datos (antes, en la memoria de cada servidor).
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
