# Decisiones de Hueco

Registro de decisiones de producto y técnicas: qué elegimos, qué descartamos y por qué. La más reciente arriba.
Las decisiones de empresa (nombre, stack común, publicaciones) siguen en `cubecompany/memoria/decisiones.md`; aquí solo las de Hueco.

Formato: fecha · decisión · motivo · alternativas descartadas · quién decide. "Javier" si la tomó o aprobó él; "desarrollo" o "diseñador" si la tomó un agente dentro de lo que Javier pidió (se puede revisar).

## 2026-12-30

### Datos de demo antiguos, renombrados al sembrar

- **Encargo de Javier:** que no quede rastro de Hueco en la aplicación. El código ya no lo tenía; lo que se veía eran datos guardados en bases locales antes del cambio de nombre (cuentas `@hueco.test`, correo de privacidad y copias del contrato).
- **Decisión:** los dos scripts de demo corrigen esos datos al empezar (`scripts/legacy-demo.ts`): cambian el dominio y el nombre del producto en las copias del contrato, solo en negocios de demo con el dominio antiguo. Si ya existe la cuenta con el correo nuevo, no se fusionan. Descartado: borrar la base y sembrar de nuevo (se pierde lo que Javier haya probado).
- **Se mantiene, sin verse en ningún sitio:** la constante con la que se derivan las claves de los datos bloqueados (`src/lib/sealed.ts`). Cambiarla dejaría ilegibles los datos ya cifrados.

### Invitar al equipo al panel

- **Decisión de Javier:** seguir con invitar al equipo.
- **Por correo, con enlace y cuenta propia:** nada de contraseñas compartidas ni de cuentas creadas por el negocio. La persona crea su cuenta (o entra) y se une. Así cada acción del panel lleva su nombre y quitar el acceso no obliga a cambiar contraseñas. Descartado: crear la cuenta desde el panel con una contraseña temporal (más datos en manos del negocio y una contraseña que viaja).
- **Solo el correo invitado, confirmado:** quien acepta debe tener ese mismo correo y haberlo confirmado; si no, un enlace reenviado le daría el panel a otro. Sin correos configurados (en local) cuenta como confirmado.
- **Una cuenta, un negocio:** se mantiene (índice único de `memberships`). Quien ya tiene negocio no puede aceptar y se le dice. Trabajar en varios negocios con una cuenta queda para más adelante si lo piden.
- **Roles:** se invita como miembro o administrador, nunca propietario. Solo el propietario cambia roles. Un administrador quita miembros, no a otros administradores; nadie se quita a sí mismo ni al propietario. Descartado de momento: transferir la propiedad (toca el contrato).
- **Enlace:** 256 bits aleatorios; solo se guarda su SHA-256 y se compara en tiempo constante. Caduca a los 7 días, sirve una vez y "Reenviar" da un enlace nuevo (el viejo deja de valer). Invitar otra vez al mismo correo sustituye la invitación. La página pide `no-referrer` y no se indexa.
- **Límites:** 20 invitaciones pendientes por negocio y 50 correos de invitación al día por negocio, para que una cuenta robada no sirva para mandar correo masivo con nuestro dominio.
- **Al quitar el acceso** se borra la pertenencia, no la cuenta ni lo hecho: el registro y la actividad conservan el nombre. La persona vuelve a la pantalla de alta.
- Quién decide: Javier (seguir con esto); desarrollo (el diseño).

## 2026-12-29

### Compartir la página y dejar insertarla en otras webs (2026-12-30)

- **Decisión de Javier:** primero compartir la página de reservas (enlace, QR, WhatsApp y web) y rematar el estilo de las páginas de la cita.
- **QR generado en Guardahora** con la librería `qrcode` (MIT, sin dependencias de pago ni servicios externos): un servicio externo de QR vería la dirección de cada negocio y podría caerse. Descargable en PNG de 1200 px (`/panel/compartir/qr`) y como cartel para imprimir (la misma página con estilos de impresión).
- **WhatsApp con `wa.me/?text=`**: abre WhatsApp con el mensaje escrito y el negocio elige el chat. Sin la API de WhatsApp Business (de pago y con alta propia).
- **Para la web, HTML sin script**: un enlace con forma de botón y un `iframe`. Un script nuestro en webs ajenas sería más cómodo (altura automática, ventana emergente) pero es más superficie y más soporte; el `iframe` tiene una altura mínima fija.
- **Qué se puede insertar:** solo las páginas del negocio y la de la cita (`frame-ancestors https:`; en local también `http://localhost`). Todo lo demás sigue con `frame-ancestors 'none'` y `X-Frame-Options: DENY`. La lista sale de las carpetas de `src/app` en `next.config.ts`, así que una ruta nueva nace sin poder insertarse. Se deja cualquier web https porque no sabemos el dominio de cada negocio; el riesgo de que una web engañe a alguien para reservar es bajo y no hay nada que pagar. La página de la cita exige su enlace secreto, así que otra web no puede mostrar la cita de nadie. `e2e/share.spec.ts` lo comprueba.
- **Componentes compartidos:** `TenantBand` (franja) y `partsOfDay` (mañana, tarde, noche) para que las cuatro páginas del cliente no se separen.

### Siempre hora peninsular

- **Decisión de Javier:** se quita la zona horaria; la referencia es siempre la hora peninsular (`Europe/Madrid`, con su cambio de hora de verano e invierno).
- **Cómo queda:** una constante, `PENINSULAR_TIME_ZONE` (`src/modules/tenancy`). El alta pone esa zona a todo negocio; "Marca y ajustes" y el horario ya no la preguntan; la página de reservas no lee `?tz=` ni la zona del navegador, y la reserva guarda esa zona aunque el formulario mande otra. Páginas y correos dicen "hora peninsular" en lugar de "Europe/Madrid (GMT+1)". La migración `0015_peninsular_time_zone` pasa los datos que hubiera.
- **Se mantiene por dentro:** las columnas de zona y el motor de huecos con sus pruebas de cambio de hora. Volver a ofrecer zonas (por ejemplo, Canarias) sería solo cuestión de interfaz.
- **Consecuencia:** un negocio de Canarias vería y daría sus horas en hora peninsular (una hora más que la suya). Hoy no hay ninguno.
- **Privacidad:** de la cita ya no se guarda la zona del cliente (siempre es la peninsular); `docs/privacidad.md` lo dice.

### Páginas de reserva más llamativas

- **Decisión de Javier:** la página de reservas era demasiado plana ("parece un anuncio de Google"); tiene que ser más llamativa y dinámica, cuidando el diseño y pensando en el móvil.
- **Cómo queda:** el color del negocio deja de ser solo una franja de 8 px y pasa a una cabecera a todo lo ancho, con degradado y formas decorativas. Se añaden el próximo hueco de cada servicio, una barra de pasos, horas agrupadas por momento del día y una tarjeta con la hora elegida. Movimiento: solo entradas de una vez y el punto de "Próximo hueco"; nada en bucle más allá de ese punto, y con movimiento reducido todo queda quieto.
- **Se mantiene:** los colores de Guardahora no entran en las páginas del negocio; el texto sobre su color sigue siendo blanco o casi negro según `textOnBrand`, y el degradado va hacia `--tenant-shade` para no bajar el contraste.
- **Coste:** "Próximo hueco" consulta los huecos de 14 días por servicio al abrir la portada del negocio. Llega después del resto de la página, así que no la retrasa.

### Direcciones de reserva sin duplicados

- **Pedido de Javier:** que no se repitan las direcciones de las páginas de reserva, ni dentro de un negocio ni entre negocios.
- **Cómo queda:** la dirección de un negocio (`/{negocio}`) es única en toda la aplicación (restricción `tenants_slug_unique`) y no se puede cambiar después del alta. La de un servicio (`/{negocio}/{servicio}`) es única dentro de su negocio (índice `event_types_tenant_slug_idx`); en negocios distintos se puede repetir porque la URL completa es otra. Los servicios ocultos o archivados siguen ocupando su dirección, para que un enlace viejo no lleve a otro servicio.
- **Rutas de la aplicación:** ningún negocio puede tomar una dirección de la aplicación (`panel`, `entrar`, `legal`...) ni un servicio la de una página del negocio (`privacidad`). Una prueba compara las listas reservadas con las carpetas de `src/app` y falla si se añade una página sin reservarla.
- **Carreras:** si dos peticiones pasan la comprobación a la vez, la base de datos deja pasar solo una y la otra recibe el error del formulario. Probado en el contrato de los repositorios contra PostgreSQL.

### El producto se llama Guardahora

- **Decisión de Javier:** el nombre visible pasa de Hueco a **Guardahora** (`guardahora.es`). El nombre y el dominio viven en un solo sitio, `src/config/product.ts`; los textos legales usan `{{PRODUCT_NAME}}`, que rellena `fillIn`.
- **Sin rastro de Hueco (decisión de Javier, el mismo día):** todo apunta a Guardahora: documentos, comentarios, nombre del paquete, componente del logo (`ProductSymbol`), clave del modo oscuro (`guardahora-theme`), nombres de las descargas (`guardahora-*.txt`, `contrato-guardahora.txt`), formato de la exportación (`guardahora-1`), archivo de calendario (`PRODID` y `UID @guardahora.es`) y cuentas de demo (`@guardahora.test`). Se quedan con el nombre viejo, a propósito: el repositorio de GitHub y su carpeta (cambiarlos es una acción externa que Javier no ha pedido), la carpeta `cubecompany/docs/productos/hueco/`, la constante de derivación de claves de `src/lib/sealed.ts` (no se ve y cambiarla dejaría ilegibles los datos bloqueados) y las entradas antiguas de este registro y del CHANGELOG, que cuentan lo que pasó con el nombre de entonces. Quien tenga elegido el modo oscuro vuelve al del sistema una vez.
- **Contrato:** sigue en la versión 0.2. Solo cambia el nombre comercial del servicio, ningún negocio real lo ha aceptado y las cuentas de prueba no tienen que aceptarlo otra vez.
- **Logo (decisión de Javier):** la G que guarda, opción A de `docs/marca/logo-guardahora.html`: una G con las piezas y los colores de Expancube y la pieza melocotón en el sitio de la barra de la G. Es la inicial, como lo era la H, y aguanta en 16 px. Descartadas: la cuadrícula con la hora apartada (B) y el marcapáginas con reloj (C). El componente se llama `ProductSymbol`.
- **Sin comprobar:** si el dominio está libre y si el nombre choca con una marca registrada (OEPM/EUIPO). Antes de publicar.

### Precio de fundador: 6 meses

- **Decisión de Javier:** el 50 % para los 3 primeros salones dura 6 meses, no 12.

### Modo oscuro en gris carbón

- **Decisión de Javier:** fondos en gris carbón suave (`#16171A`, `#1F2024`) en lugar de azul marino. El azul y el melocotón del logo, solo en los acentos. `brand-900` pasa en oscuro a carbón elevado (`#27282D`) para que los bloques oscuros no vuelvan a ser azul marino. Contrastes en `diseno.md`, apartado 10.

## 2026-12-26

### Nombres del equipo: revisión legal aplicada

- **Decisión de Javier:** "Tus clientes eligen con quién" sigue **activado por defecto**, con aviso. Se aplica lo que `legal` marcó como obligatorio antes del primer cliente (`cubecompany/docs/legal/revision-nombres-equipo-hueco.md`):
  - Contrato de encargado: anexo 1 nuevo (finalidad, publicación de nombres por instrucción del negocio, personas del equipo tengan o no cuenta, sus datos y "si lo eligió el cliente") y un punto en la cláusula 13. Condiciones de uso: informar al equipo de que su nombre se muestra.
  - `CONTRACT_VERSION` pasa a "0.2" (y los dos textos dicen "Versión 0.2"): cambian las categorías de interesados, y así no hay dos textos con el mismo número. Los negocios de prueba tienen que volver a aceptar.
  - Avisos en "Equipo y puestos": en la casilla, en el campo Nombre y al añadir el segundo puesto con la opción activada.
- **Anotado para después** (Javier pidió no perderlo): el resto de recomendaciones, en `privacidad.md`, apartado 7, puntos 10-15.
- **Motivo:** RGPD art. 28.3 (contenido del contrato) y 25.2 (protección de datos por defecto), según la revisión de `legal`. No es la revisión de un abogado.

### Los clientes eligen con quién (entrega 3)

- **Decisión:** ajuste "Tus clientes eligen con quién", activado por defecto, en "Equipo y puestos" (encima de "Añadir", para que se encuentre: Javier preguntó dónde estaba). La pregunta solo sale si más de un puesto activo hace el servicio. Si el cliente elige a alguien, se guarda en la cita (`resource_requested`) y, al cambiar la hora desde su enlace, solo se le ofrecen las horas de esa persona; el equipo sí puede moverla a otra, y entonces se avisa al cliente. Los nombres salen al cliente (página, correos, calendario) solo con el ajuste activado y más de un puesto activo; con el ajuste apagado, Hueco reparte y no dice nombres, aunque el cliente lo hubiera elegido antes. La frase es "con Lucía" para una persona y "en Sillón 2" para un puesto.
- **Agenda:** pestaña "Día por puesto" en Citas, con una columna por puesto (activos en su orden y color; uno de baja solo si tiene citas ese día) y, en el móvil, uno cada vez con botones. Columnas como listas de citas por hora, no como rejilla de horas: se lee bien en cualquier ancho y con citas de duraciones distintas. Filtro por puesto en las otras pestañas.
- **Contrato de encargado:** el anexo 1 añade el puesto o profesional de cada cita y el nombre del equipo como profesionales. No cambio la versión (0.1): nadie real lo ha aceptado y la revisión del abogado está pendiente (decisión de Javier del 2026-12-22). Informar a los trabajadores de que su nombre sale en la página es cosa del negocio, como empleador.
- **Descartado:** el ajuste en "Marca y ajustes" (lejos de los puestos, que es donde tiene sentido); rejilla por horas (más trabajo y peor en móvil; se revisa si los pilotos la piden); permitir al cliente cambiar de persona desde su enlace (que cancele y reserve de nuevo).
- **Quién:** desarrollo y diseño, dentro del plan aprobado por Javier ("sí a las dos", 2026-12-26). Pendiente: que el agente `legal` revise el cambio del contrato y la sección de privacidad.

### Equipo y puestos en el panel (entrega 2)

- **Decisión:** sección propia en el menú, "Equipo y puestos", con el color melocotón (el único acento que no tenía apartado; ahora significa también equipo). La barra de móvil pasa a seis pestañas ("Equipo"), revisada a 375 px. Solo propietarios y administradores cambian puestos, como el horario; el resto del equipo los ve. Dar de baja un puesto con citas lo desactiva (sus citas siguen y se pueden cambiar de puesto); uno sin citas se elimina. El último puesto activo no se puede dar de baja. Los servicios de cada puesto se marcan en la ficha del puesto; con todos marcados se guarda "todos", para que haga también los servicios nuevos. Cambiar de puesto no avisa al cliente: la hora y el lugar no cambian y aún no se le dice con quién es. Las altas, bajas y cambios de puestos van al registro del negocio con su nombre.
- **Motivo:** el plan aprobado (`docs/recursos.md`). Con un solo puesto el panel no enseña nada nuevo salvo la sección.
- **Descartado:** casillas de puestos también en la ficha del servicio (dos sitios para lo mismo, y con "todos" por defecto el cambio desde el servicio es confuso; se revisa si lo piden); meter los puestos dentro de "Horario" (mezcla el horario del negocio con el de cada persona); borrar puestos con citas (se perdería con quién fue cada una).
- **Quién:** desarrollo y diseño, dentro del plan aprobado por Javier.

### Agenda por puesto: cómo se guarda y cómo se elige el puesto (entrega 1)

- **Decisión:** cada cita lleva `resource_id` y la garantía de no solapar pasa del negocio al puesto (`bookings_no_overlap_per_resource`, migración 0013). Las tablas de puestos llevan `tenant_id` y claves foráneas que comprueban el negocio (`(tenant_id, resource_id)`), así que la base de datos no deja usar un puesto de otro negocio. El primer puesto de cada negocio tiene el mismo id que el negocio: la migración lo crea para los que ya existen y la app lo crea al primer uso para los nuevos; si dos peticiones lo crean a la vez, queda uno. "Me da igual" junta los huecos de todos los puestos activos que hacen el servicio; al reservar se prueba primero el que tiene menos citas ese día (empate: el orden de la lista) y, si otro cliente lo coge en ese instante, el siguiente. Al cambiar la hora se mantiene el puesto si está libre. Un puesto sin servicios marcados los hace todos, también los nuevos. El horario propio de un puesto solo recorta el del negocio, y sus días libres son días enteros.
- **Motivo:** la garantía sigue en la base de datos (dos personas nunca se llevan el mismo hueco) y un negocio de un puesto da exactamente los mismos huecos que antes. El id compartido evita una carrera al crear el primer puesto sin tocar el módulo de negocios ni las semillas.
- **Descartado:** crear el primer puesto en el alta del negocio (acopla `tenancy` con `scheduling` y no cubre negocios creados por las semillas); repartir al azar (menos previsible para el equipo); que un servicio sin puestos marcados lo hagan todos (al limitar un puesto, seguiría haciendo los servicios sin marcar); horario especial por puesto (de momento basta con días libres).
- **Quién:** desarrollo, dentro del plan aprobado por Javier (`docs/recursos.md`).

## 2026-12-25

### Los puestos marcan el plan de precio

- **Decisión:** los planes de pago de Hueco se separan por número de puestos (sillones o profesionales con agenda propia). El precio es plano por negocio, en euros y sin comisiones por reserva.
- **Motivo:** es la medida que crece con el negocio y que el cliente entiende; encaja con el plan de varios puestos (`docs/recursos.md`).
- **Precios (aprobados por Javier el 2026-12-25):** Solo, 1 puesto, 15 €/mes; Salón, 2 a 5, 29 €; Salón grande, 6 a 12, 49 €; más IVA. Anual = 10 meses, prueba de 14 días y precio de fundador (50 % durante 6 meses; eran 12 hasta el 2026-12-29) para los 3 primeros salones. Detalle y fuentes en `cubecompany/docs/productos/hueco/precios.md`. No se limita nada hasta que haya cobro (fase 3).
- **Quién:** Javier, 2026-12-25.

### Una cita, un servicio

- **Decisión:** una cita es siempre de un solo servicio y la atiende un solo puesto o profesional. Las combinaciones (corte y barba) las crea el negocio como un servicio propio, con su duración y su precio. Para salones con varios sillones se prepara una agenda por puesto (`docs/recursos.md`).
- **Motivo:** cubre lo que piden los salones sin complicar la reserva ni el motor de huecos. Los servicios con espera, las citas con dos puestos y las plazas quedan fuera.
- **Quién:** Javier, 2026-12-25.

## 2026-12-22

### Modo oscuro

- **Decisión:** modo oscuro con los mismos tokens y otros valores (`[data-theme="dark"]` en `globals.css`), un interruptor de dos posiciones (claro / oscuro) y, mientras no se toque, el modo del sistema. La elección se guarda en `localStorage` (`hueco-theme`) y un script en línea la aplica antes de pintar. Nuevos tokens `surface` (tarjetas y campos) y `primary` (relleno fijo del botón principal). Las páginas de cada negocio también cambian; los correos no.
- **Motivo:** Javier lo pidió. Con tokens, los componentes no llevan colores por modo y lo nuevo sale bien en los dos sin pensarlo. `localStorage` en vez de cookie: no viaja al servidor, no obliga a leer cookies al renderizar (Cache Components) y la elección solo se guarda si el usuario la pide (exenta de consentimiento, art. 22.2 LSSI).
- **Descartado:** un selector de tres opciones (claro, oscuro, sistema): más difícil de entender en un botón pequeño; quien quiera volver al sistema borra los datos del sitio. Guardar la preferencia en la cuenta: no sirve para las páginas públicas y obliga a esperar a la sesión para pintar. Cookie: haría dinámicas páginas que hoy se sirven estáticas.
- **Quién:** Javier pidió el modo oscuro y el interruptor; diseño y desarrollo eligieron la forma (revisable).

### Manual de identidad y diseño

- **Decisión:** la marca de Hueco se explica en un documento visual, `docs/marca/identidad.html` (logo, color, tipos, piezas, movimiento, voz, páginas del negocio, accesibilidad y usos fuera de la app). `docs/diseno.md` sigue siendo la regla para el código; si no coinciden, manda `diseno.md`. Añade una versión del logo a una tinta (todo azul noche, la pieza en blanco con borde) para impresión en blanco y negro, sellos o grabado.
- **Motivo:** Javier pidió un documento de marca como el de las propuestas de logo, que se pueda enseñar sin leer código. La versión a una tinta faltaba para cuando no hay color.
- **Descartado:** un PDF (se queda viejo al cambiar un color) y repetir aquí las reglas de componentes de `diseno.md` con todo detalle (dos fuentes que se desincronizan).
- **Quién:** diseño, a petición de Javier; la versión a una tinta se puede revisar.

### Logo propio de Hueco

- **Decisión:** Hueco deja de usar el símbolo de Expancube y tiene el suyo: una H con las piezas y los colores de Expancube, cuyo hueco superior llena la pieza melocotón. El logotipo dice solo "Hueco"; "de Expancube" queda para el pie y lo legal.
- **Motivo:** Javier quiere Hueco como producto independiente, pero de la misma familia que Expancube. La H es la inicial y se lee en 16 px.
- **Descartado:** una semana de 3 × 3 piezas con un hueco (cuenta mejor el producto, pero se pierde en el favicon) y un bloque con la pieza que encaja (dice menos de citas). Las tres, en `docs/marca/logo-propuestas.html`.
- **Quién:** diseño propuso tres; Javier eligió la A el 2026-12-22.

### Días cerrados y horario especial

- **Decisión:** los días que no siguen la semana se guardan como periodos (`schedule_exceptions`: desde, hasta incluido, tramos y motivo). Sin tramos, cerrado; con tramos, ese horario sustituye al de la semana. Dos periodos de un negocio no pueden compartir un día: lo impide Postgres con una restricción de exclusión (`0011`), como con las citas.
- **Motivo:** un periodo cubre vacaciones y festivos con una sola fila, y prohibir solapes evita decidir qué horario manda.
- **Decisión:** las citas que ya hay esos días no se cancelan; el panel dice cuántas quedan fuera del horario nuevo, como al ocultar un servicio.
- **Decisión:** el panel también los respeta al crear o mover citas. Un festivo vale para todos.
- **Descartado por ahora:** festivos nacionales y autonómicos precargados (fase 2 del plan). Se añaden a mano.
- **Quién:** desarrollo, encargo de Javier ("haz los días cerrados").

### Demo de peluquería canina

- **Decisión:** un script aparte (`pnpm db:seed:grooming`) crea un negocio inventado de peluquería canina, solo contra una base de datos local, con los propios casos de uso de la app.
- **Motivo:** enseñar Hueco con un ejemplo del sector del primer cliente que buscamos, sin tocar la demo general.
- **Quién:** desarrollo, encargo de Javier.

### Arreglos de la auditoría de seguridad

Informe completo en `docs/seguridad.md`.

- **Decisión:** entrar con Google no une una cuenta que ya tiene contraseña (`disableImplicitLinking`). Quien se registró con correo y contraseña entra con ella.
- **Motivo:** alguien podía registrarse con el correo de otra persona y elegir la contraseña. Si esa persona confirmaba el correo y luego entraba con Google, la contraseña del otro seguía sirviendo.
- **Descartado:** borrar la contraseña al unir con Google. Era más cómodo para quien entra con Google, pero dejaba sin contraseña a quien sí la había elegido, sin avisarle.
- **Quién:** desarrollo, dentro de "arregla los fallos de la auditoría".

- **Decisión:** límite de intentos para entrar por cuenta: 50 por hora, venga de la dirección que venga. Sigue el de 10 cada 15 minutos por correo y dirección del visitante.
- **Motivo:** quien prueba contraseñas desde muchas direcciones tenía 10 intentos nuevos con cada una.
- **Riesgo aceptado:** quien conozca el correo de un negocio puede dejarlo sin entrar con contraseña hasta una hora. Lo puede seguir haciendo con Google o cambiando la contraseña.
- **Quién:** desarrollo.

- **Decisión:** como mucho 3 correos por hora a una dirección para cambiar la contraseña o confirmar el correo, contados al enviar, sea cual sea el camino.
- **Motivo:** la dirección interna de Better Auth solo contaba por visitante.
- **Quién:** desarrollo.

- **Decisión:** los contadores de intentos cuentan también la huella del día anterior, y la limpieza diaria solo borra lo que tiene más de un día.
- **Motivo:** a medianoche (UTC) y a las 03:15 todos los límites volvían a cero.
- **Quién:** desarrollo.

- **Decisión:** el registro se abre solo fuera de Vercel (en local y en las pruebas) o cuando no falta nada para el lanzamiento, también en las versiones de prueba de Vercel.
- **Motivo:** una versión de prueba pública dejaba registrarse sin confirmar el correo.
- **Quién:** desarrollo.

- **Decisión:** si la ficha de un correo tiene el uso limitado (RGPD art. 18), la reserva online se rechaza y se pide contactar con el negocio.
- **Motivo:** el panel ya lo impedía; la reserva online seguía usando la ficha.
- **Descartado:** reservar sin unir la cita a la ficha. Seguía tratando los datos de alguien que había pedido limitarlos.
- **Quién:** desarrollo.

- **Decisión:** un índice único en `memberships(user_id)`: una persona, un negocio. Cambiar esto será parte de "equipos".
- **Motivo:** dos envíos a la vez del alta creaban dos negocios.
- **Quién:** desarrollo.

- **Decisión:** un registro del negocio (`business_activity`), aparte del de cada ficha, con quién elimina una ficha, quién exporta la lista o todo el negocio, y cuántas fichas borra la limpieza automática. Sin nombre ni datos del cliente, porque sobrevive a la ficha. Se guarda 3 años, como los datos bloqueados, y lo ven propietarios y administradores en "Datos legales y privacidad".
- **Motivo:** el registro de la ficha se borra con ella, y exportar todo no dejaba rastro. Aprobado por Javier ("haz los dos pendientes").
- **Descartado:** guardar el nombre del cliente eliminado. Deshacía la supresión.
- **Quién:** desarrollo.

- **Decisión:** en los correos al cliente de una reserva online, el saludo es "Hola:", sin el nombre. Con las citas que crea el equipo, se mantiene el nombre.
- **Motivo:** quien reserva puede poner cualquier correo y cualquier texto en el nombre, y ese texto salía en un correo nuestro.
- **Descartado:** quitar solo las direcciones web del nombre. Siempre queda texto engañoso que no es una dirección.
- **Quién:** desarrollo, aprobado por Javier.

### Límites de intentos de la librería de cuentas, en la base de datos

- **Decisión:** las direcciones internas de Better Auth (/api/auth) cuentan los intentos en nuestra tabla `attempts` (huella con clave que cambia cada día, como los formularios) y por dirección del visitante: entrar, 10 cada 15 minutos; crear cuenta, 30 por hora; pedir el cambio de contraseña o un correo de confirmación, 5 por hora.
- **Motivo:** en Vercel cada petición puede ir a un servidor distinto, y el contador en memoria de la librería no frenaba a quien probara contraseñas sin pasar por nuestros formularios.
- **Descartado:** Redis u otro servicio (coste y otro proveedor con datos).
- **Quién:** Javier aprobó el arreglo; los números, desarrollo.

### Recordatorio el día antes, a una hora fija

- **Decisión:** una tarea diaria a las 16:00 UTC (17:00 en invierno y 18:00 en verano en la España peninsular) envía el recordatorio de las citas del día siguiente, en la zona horaria de cada negocio. Activado por defecto; cada negocio lo apaga en "Marca y ajustes". Se guarda la hora para la que se envió: si la cita cambia, se envía otro.
- **Motivo:** reducir las citas a las que nadie viene. El plan gratuito de Vercel solo permite tareas diarias; "24 horas antes, exactas" necesitaría una tarea cada hora (Vercel Pro).
- **Descartado:** recordatorio por SMS o WhatsApp (coste y otro proveedor con datos), y elegir la antelación (nadie lo ha pedido).
- **Quién:** Javier aprobó hacer los recordatorios; la hora fija la eligió desarrollo.

### El cliente cambia la hora hasta la antelación mínima del servicio

- **Decisión:** desde su enlace, entre las horas que cualquiera podría reservar online, y hasta la antelación mínima del servicio. Después, o si el servicio está oculto, tiene que llamar o escribir al negocio. Hasta 5 cambios al día por cita.
- **Motivo:** las mismas reglas que reservar; el límite evita que alguien vaya bloqueando horas.
- **Quién:** desarrollo (completa la tarea 2.8 del plan del CRM).

### Abogado y contrato de Vercel, después del primer cliente

- **Decisión:** la revisión de los textos por un abogado y el paso a Vercel Pro, con su contrato de encargado, se hacen después de conseguir el primer cliente, no antes.
- **Motivo:** no gastar antes de validar que alguien paga por Hueco.
- **Riesgo aceptado:** hasta entonces, los datos de los clientes del primer negocio se tratarían en Vercel sin contrato de encargado (RGPD art. 28; el agente `legal` lo marcaba como obligatorio), en un plan que Vercel limita a uso no comercial, y con textos que dicen "borrador".
- **Sigue antes del primer cliente:** datos del titular y contratos de Neon y Resend.
- **Quién:** Javier.

## 2026-12-21

Encargo de Javier: "Planifica y resuelve los aspectos legales y haz que el sistema funcione según lo que indica la ley estrictamente". Análisis del agente `legal` en `cubecompany/docs/legal/hueco/dictamen.md`; sin revisar por un abogado.

### Con la sesión iniciada, entrar y registro llevan al panel

- **Decisión:** `/entrar` y `/registro` redirigen al panel si la sesión es válida. Se comprueba la sesión, no solo que haya cookie, para no crear un bucle con cookies caducadas.
- **Motivo:** ver el formulario con la sesión abierta hacía pensar que el panel no estaba protegido.
- **Quién:** Javier.

### Sin contrato aceptado no se abre nada

- **Decisión:** datos legales y contrato de encargado en el alta, comprobados en el servidor en cada página y acción. Se guarda el texto íntegro aceptado.
- **Motivo:** RGPD art. 28 y LSSI-CE art. 10. Afecta también a las fichas creadas a mano, no solo a las reservas.
- **Descartado:** avisar y dejar seguir; guardar solo la versión (no prueba qué se leyó).
- **Quién:** `legal` y desarrollo.

### Bloquear antes de borrar

- **Decisión:** lo borrado o corregido se guarda cifrado 3 años, con clave fuera de la base de datos, y solo se abre con un script que lo registra. Sustituye al borrado directo del 2026-12-20. Las citas que quedan dicen "Sin datos del cliente", no "anónimas".
- **Motivo:** LOPDGDD art. 32. Tres años es la prescripción más larga de las infracciones (art. 72); la ley no fija la cifra.
- **Descartado:** un botón para recuperar (el bloqueo no es una papelera).
- **Quién:** `legal` y desarrollo.

### El plazo de conservación lo elige el negocio

- **Decisión:** 12, 24 o 36 meses, con 36 propuesto a la vista. Se aplica solo.
- **Motivo:** el responsable es el negocio; no hay un plazo legal.
- **Quién:** `legal`.

### Permiso comercial con confirmación por correo

- **Decisión:** la casilla o lo que se diga al equipo es una petición; vale al pulsar el botón desde el correo. Retirados los permisos anteriores.
- **Motivo:** hay que poder demostrarlo (RGPD art. 7.1). La ley no obliga a la doble confirmación, pero es la forma más sólida.
- **Descartado:** confirmar al abrir el enlace (los filtros de correo abren enlaces solos).
- **Quién:** `legal` y desarrollo.

### Sin sector sanitario en la primera versión

- **Decisión:** Hueco no admite centros ni profesionales sanitarios. El negocio declara al darse de alta que no lo es.
- **Motivo:** una cita de fisioterapia ya puede ser un dato de salud (RGPD art. 9) y la documentación clínica tiene plazos incompatibles con el borrado automático.
- **Quién:** Javier (2026-12-21), a propuesta de `legal`.

### Producción cerrada hasta que esté todo

- **Decisión:** en producción no se pueden crear cuentas si falta algún dato del titular, el correo o las claves de bloqueo y limpieza.
- **Motivo:** que no dependa de acordarse.
- **Quién:** desarrollo.

### Un solo documento para comunicaciones y datos personales

- **Decisión:** `docs/privacidad.md` reúne qué datos se guardan, qué correos salen y a quién, las decisiones tomadas y lo pendiente. Se actualiza en el mismo commit que cualquier cambio que toque datos personales o correos.
- **Motivo:** Javier pidió registrarlo todo; hasta ahora estaba repartido entre decisiones, plan y arquitectura.
- **Al escribirlo ha salido:** la supresión del 2026-12-20 no contempla el bloqueo de la LOPDGDD (art. 32) ni la conservación de documentación clínica (Ley 41/2002, art. 17). Queda abierta hasta que la revise `legal`.
- **Quién:** Javier (registrarlo); desarrollo (formato).

## 2026-12-20

### Suprimir un cliente: se borra la ficha y las citas pasadas quedan anónimas; las pendientes, antes se cancelan

- **Decisión:** "Eliminar cliente y sus datos" borra la ficha, sus notas y su actividad, y deja sus citas pasadas o canceladas como "Cliente eliminado", sin correo, teléfono, notas, nota interna ni motivo de cancelación. Si tiene citas pendientes, no deja eliminar hasta cancelarlas una a una (el cliente recibe el aviso). Hay que escribir su nombre para confirmar y solo pueden propietarios y administradores.
- **Motivo:** el derecho de supresión (RGPD art. 17) pide borrar los datos personales, pero el negocio necesita sus cifras (citas hechas, ausencias). Cancelar a escondidas las citas futuras iría contra lo que Javier pidió al ocultar servicios: nada se cancela sin que se vea.
- **Descartado:** borrar también las citas (descuadra las cifras); cancelar automáticamente las pendientes al eliminar; conservar un registro de que el cliente existió (sería guardar datos que pidió borrar).
- **Quién:** desarrollo (se puede revisar; falta la revisión de `legal`).

### Fusionar fichas: se queda la ficha abierta y se completan sus huecos

- **Decisión:** al fusionar, se queda el nombre, el correo y el teléfono de la ficha desde la que se fusiona, y lo que le falte se toma de la otra; las etiquetas y las notas se suman, y el permiso comercial es la decisión más reciente de las dos. Las citas y la actividad pasan a esa ficha y la otra se borra, todo en una transacción. Se proponen como parecidas las fichas con el mismo correo, los mismos 9 últimos dígitos de teléfono o el mismo nombre sin tildes ni mayúsculas.
- **Motivo:** es el caso típico (una ficha de cuando llamó y otra de cuando reservó online), y decidir campo a campo sería lento en el móvil. La vista previa enseña el resultado antes de confirmar.
- **Descartado:** elegir campo a campo; fusionar automáticamente sin preguntar.
- **Quién:** desarrollo (se puede revisar).

### Permiso comercial separado de los avisos de la cita

- **Decisión:** el permiso para novedades y ofertas es una casilla opcional y sin marcar en la reserva online y un botón en la ficha para registrar lo que el cliente diga al equipo; se guardan sí/no, fecha y origen (online o equipo). No marcar la casilla al reservar otra vez no retira un "sí" anterior. Los avisos de las citas no dependen de este permiso, porque son parte del servicio (al crear o cambiar una cita desde el panel, el equipo elige si se avisa al cliente).
- **Motivo:** LSSI-CE art. 21 pide consentimiento expreso para comunicaciones comerciales por correo, y el RGPD (art. 7) que sea libre y demostrable; una casilla premarcada no vale.
- **Descartado:** la excepción del art. 21.2 (clientes con relación previa y productos similares): depende de cada negocio y es más fácil equivocarse; dar de baja desde el panel con un simple desmarcar sin fecha.
- **Quién:** desarrollo (se puede revisar; falta la revisión de `legal`).

### Registro de actividad: quién y qué, nunca el contenido

- **Decisión:** cada ficha guarda quién (persona del equipo, con su nombre de entonces, o el cliente) creó, cambió, canceló o marcó algo y cuándo, con un detalle corto ("nombre, teléfono", "Sesión · lun 4 ene, 09:00"). No copia valores antiguos ni el texto de las notas. Se borra con la ficha.
- **Motivo:** cuando haya equipo, sirve para saber quién hizo qué sin duplicar datos personales en otro sitio (minimización, RGPD art. 5).
- **Quién:** desarrollo (se puede revisar).

## 2026-12-19

### Citas desde el panel: horario, servicios visibles y 90 días vista configurables

- **Decisión:** el equipo solo puede dar horas libres dentro del horario de apertura y sin solapes (la misma regla y la misma restricción en la base de datos que las reservas online) y solo de servicios visibles. No se aplica la antelación mínima. El horizonte es de 90 días por defecto y cada negocio lo cambia en "Marca y ajustes" (entre 1 y 730 días; campo `tenants.panel_max_days_ahead`, migración `0004_tenant_panel_horizon`). Ocultar un servicio con citas pendientes está permitido: al desmarcar "Visible en mi página" (y al eliminarlo, que entonces lo oculta) se avisa de cuántas tiene, de que no se podrán reservar nuevas y de que las existentes no se cancelan; se pueden seguir cambiando de hora o cancelando una a una (Javier, 2026-12-20). Las horas siguen la rejilla del servicio.
- **Motivo:** quien coge el teléfono necesita poder dar una cita para dentro de una hora, pero si se salta el horario o pisa otra cita, la agenda deja de ser fiable. Javier pidió (2026-12-19) un límite de 90 días configurable por negocio y que se respeten los servicios ocultos.
- **Descartado:** la primera versión de esta iteración (366 días fijos y servicios ocultos permitidos), cambiada a petición de Javier; permitir horas fuera de horario con un "forzar" (lo pediremos si los pilotos lo necesitan); hora libre a mano en un campo de texto (más errores y peor en móvil que tocar una hora libre).
- **Quién:** Javier (límite y servicios ocultos); desarrollo (el resto).

### Avisos de las citas creadas o cambiadas desde el panel

- **Decisión:** al crear o cambiar una cita desde el panel, el aviso al cliente es opcional (marcado por defecto si tiene correo) y el negocio recibe siempre una copia en su correo de avisos: qué se creó o cambió, la hora anterior si se cambió, si se avisó o no al cliente y el enlace a la cita. La nota interna nunca va en los correos. Cancelar desde el panel sigue avisando como antes.
- **Motivo:** Javier pidió (2026-12-19) que el cambio llegue al correo también cuando lo hace el propio negocio: en un negocio con varias personas o con el correo de avisos en otro buzón, así todos se enteran. La primera versión no enviaba copia al negocio.
- **Quién:** Javier.

### "No vino" como estado de la cita, nota interna aparte de la del cliente

- **Decisión:** "No vino" es un tercer estado de la cita (`no_show`), solo para citas confirmadas que ya han empezado, y se puede deshacer. La nota interna es un campo nuevo, distinto de la nota que escribe el cliente al reservar. Las citas guardan su origen (`online` o `panel`) y, si el cliente solo dio teléfono, no llevan correo (migración `0003_bookings_backoffice`).
- **Motivo:** una ausencia no es ni una visita realizada ni una cancelación: así no cuenta como "Última visita" y se puede sumar por cliente (base de los avisos de la iteración 4). Mezclar la nota del cliente con la del equipo acabaría enviando o mostrando al cliente algo que no debía ver.
- **Descartado:** marcar ausencias con una etiqueta del cliente (se pierde en qué cita fue); un campo booleano aparte del estado (permitiría combinaciones sin sentido, como cancelada y ausente).
- **Quién:** desarrollo.

### Colores de estado de la cita

- **Decisión:** "Próxima" en verde (`badge-success`), "Realizada" y "Cancelada" en gris (`badge-muted`) y "No vino" en rojo (`badge-danger`). Antes "Cancelada" era roja.
- **Motivo:** el rojo llama la atención y debe ir a lo que pide hacer algo (un cliente que falta). Una cancelación ya está resuelta: el hueco se liberó.
- **Quién:** diseño y desarrollo.

### Carga instantánea en el panel: un `loading.tsx` por página

- **Decisión:** cada carpeta de página del panel tiene su `loading.tsx`, que reexporta un esqueleto común (`PanelSkeleton`). Se quita el `<Suspense>` que envolvía `children` en el layout del panel.
- **Motivo:** las páginas del panel leen la sesión y la base de datos en cada petición. Al navegar, Next.js solo vuelve a pintar por debajo del segmento compartido más profundo, así que un `<Suspense>` en el layout no cubre la navegación y la pantalla se quedaba esperando. Lo avisaba la validación de navegación instantánea en desarrollo; con un límite por página desaparece en todas.
- **Descartado:** `export const instant = false` (oculta el aviso, pero la navegación sigue bloqueándose); cachear con `"use cache"` (son datos por usuario que deben estar al día).
- **Quién:** desarrollo, a raíz del aviso que vio Javier.

### Base de datos local con PGlite y usuario de demo

- **Decisión:** `pnpm db:local` arranca Postgres en local con PGlite (Postgres compilado a WebAssembly, como dependencia de desarrollo), con los datos en `.local-db/`. `pnpm db:seed` crea un usuario de demo usando los propios casos de uso de la app; se niega a ejecutarse si `DATABASE_URL` no es local.
- **Motivo:** Javier pidió un usuario para probar cada novedad y en su PC no hay Docker ni Postgres. PGlite es Postgres de verdad (incluida la restricción anti-solapes con `btree_gist`), así que lo que funciona en local funciona en Neon.
- **Descartado:** instalar Postgres en Windows (más pasos y un servicio siempre encendido); usar Neon para desarrollo (mezcla datos de prueba con un servicio externo).
- **Credenciales de demo:** de prueba y solo locales; viven en `scripts/seed-demo.ts`, no en el chat ni en `.env`.
- **Quién:** desarrollo, a petición de Javier.

### CRM: la libreta ordenada, no un CRM de ventas

- **Decisión:** el CRM de Hueco gestiona clientes de negocios de barrio (ficha, historial, notas, etiquetas, exportar). Nada de embudos, oportunidades ni previsiones.
- **Motivo:** es lo que usa una peluquería o un fisio. La spec ya lo planteaba ("CRM sencillo de verdad, como Zeeg, pero para negocios de barrio").
- **Descartado:** pipeline de ventas al estilo HubSpot o Zeeg.
- **Quién:** desarrollo, a partir del encargo de Javier ("comienza a desarrollar la parte del CRM"). Plan en `docs/crm.md`.

### Correo opcional en la ficha del cliente

- **Decisión:** un cliente puede tener solo teléfono. Basta con el correo o el teléfono. Las reservas online siguen pidiendo correo.
- **Motivo:** muchos clientes de estos negocios llaman por teléfono y no dan correo; obligar a inventarlo ensucia los datos.
- **Cómo:** la columna `email` admite nulos y el índice único `(tenant_id, email)` se mantiene: Postgres trata los nulos como distintos, así que puede haber muchos clientes sin correo, pero no dos con el mismo.
- **Consecuencia:** si un cliente dado de alta sin correo reserva luego online, se crea otra ficha. Se resolverá con "fusionar fichas" (iteración 3).
- **Quién:** desarrollo.

### Etiquetas como lista de texto en la ficha

- **Decisión:** las etiquetas son una columna `text[]` en `contacts`, sin tabla aparte. Sin distinguir mayúsculas al filtrar; se guardan como se escribieron. Máximo 10 por cliente, de 30 caracteres.
- **Motivo:** cubre el uso real (marcar y filtrar) sin otra tabla, sin pantallas de gestión de etiquetas y sin consultas con joins.
- **Descartado:** tabla `tags` + tabla intermedia (renombrar una etiqueta en todos los clientes a la vez sería más fácil, pero hoy nadie lo ha pedido). Si se pide, se migra.
- **Pendiente:** índice GIN sobre `tags` cuando haya negocios con miles de clientes; hoy no hace falta.
- **Quién:** desarrollo.

### Quién puede hacer qué en el CRM

- **Decisión:** cualquier miembro del equipo puede crear y editar clientes y notas. **Exportar** la lista completa solo pueden propietarios y administradores.
- **Motivo:** el trabajo diario lo hace todo el equipo; una exportación es una copia masiva de datos personales (RGPD: minimizar quién puede sacarlos).
- **Quién:** desarrollo.

### Formato del CSV exportado

- **Decisión:** separado por punto y coma, UTF-8 con BOM, saltos CRLF, fechas `AAAA-MM-DD HH:MM` en la zona del negocio. Las celdas que empiezan por `= + - @` llevan un apóstrofo delante.
- **Motivo:** así se abre bien con doble clic en Excel en español (que usa la coma para decimales) y se evita la inyección de fórmulas (OWASP, "CSV Injection").
- **Descartado:** CSV con comas (Excel en español lo mete todo en una columna); Excel `.xlsx` (otra dependencia para lo mismo).
- **Quién:** desarrollo.

### Diseño: reglas visuales y responsive

- **Decisión:** las reglas de `docs/diseno.md` son obligatorias para toda pantalla. En móvil y tablet (< 1024 px), el panel usa barra de pestañas abajo; en portátil y escritorio, menú lateral.
- **Motivo:** el diseño colorido gustó (Javier, 2026-12-19) y hacía falta que el resto de pantallas lo siguiera. En tablet el menú lateral dejaba unos 470 px al contenido.
- **Quién:** Javier pidió las reglas, el repaso y los cambios; diseñador y desarrollo los concretaron.
