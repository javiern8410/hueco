# Comunicaciones y datos personales en Guardahora

_El producto se llamaba Hueco hasta el 2026-12-29; el nombre visible sale de `src/config/product.ts`. Los correos dicen "Guardahora" en el remitente por defecto y en los asuntos de cuenta y contrato._

_Agente: desarrollo · Creado: 2026-12-21 · Pedido por Javier. Última revisión: 2026-12-21, tras aplicar el dictamen del agente `legal`._
_**Lo ha revisado el agente `legal`, no un abogado.** Dictamen, borradores y lista de pendientes en `cubecompany/docs/legal/hueco/`. Los textos que ven los usuarios están en `src/legal/`._

Aquí está todo junto: qué datos tratamos, qué enviamos y a quién, qué hemos decidido y qué queda pendiente. El porqué de cada decisión sigue en [`decisiones.md`](decisiones.md). Si un cambio toca datos personales o correos, este documento se actualiza en el mismo commit.

## 1. Quién responde de qué

- **Clientes finales** (quien reserva): el negocio es el **responsable**; Expancube es el **encargado** y solo trata los datos para dar el servicio.
- **Cuentas de acceso** del equipo del negocio: el responsable es Expancube.
- **Contrato** (RGPD art. 28): el propietario lo acepta en el alta, con sus datos legales. Sin él no se abre el panel ni la página pública. Se guardan el texto íntegro, la versión, la fecha y quién aceptó; recibe copia por correo y puede descargarlo. Al subir `CONTRACT_VERSION`, el panel vuelve a pedirlo.
- **Proveedores previstos:** Vercel (aplicación), Neon, de Databricks (base de datos, Fráncfort), Resend (correos) y Google (solo si se entra con Google). Todos son de Estados Unidos: hay transferencias internacionales aunque la base de datos esté en la UE.
- **Sector sanitario excluido:** el negocio declara al darse de alta que no es un centro ni un profesional sanitario. Lo decidió Javier el 2026-12-21.

## 2. Qué datos guardamos

| Dato                                                                                                                                        | Dónde                                              | Quién lo ve                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nombre, correo, teléfono, etiquetas y notas del cliente                                                                                     | Ficha                                              | Todo el equipo del negocio                                                                                                                                                                                                                                                                                                                                                                               |
| Nombre, correo, teléfono, servicio y hora (siempre en hora peninsular)                                                                      | Cada cita                                          | Todo el equipo; el cliente, con su enlace                                                                                                                                                                                                                                                                                                                                                                |
| "¿Algo que debamos saber?", nota interna y motivo de cancelación                                                                            | Cita                                               | Todo el equipo; **no van en ningún correo**                                                                                                                                                                                                                                                                                                                                                              |
| Permiso comercial: texto aceptado, correo, fechas de petición, confirmación y baja                                                          | Historial de permisos                              | El equipo ve el estado en la ficha                                                                                                                                                                                                                                                                                                                                                                       |
| Actividad: quién hizo qué y cuándo, sin valores ni textos                                                                                   | Ficha                                              | Todo el equipo                                                                                                                                                                                                                                                                                                                                                                                           |
| Registro del negocio: quién eliminó fichas, exportó todo o cambió el equipo y los puestos (con el nombre del puesto), sin datos de clientes | Negocio                                            | Propietarios y administradores                                                                                                                                                                                                                                                                                                                                                                           |
| Datos bloqueados: lo que se borra o se corrige                                                                                              | Copia cifrada, con clave fuera de la base de datos | **Nadie desde el panel**                                                                                                                                                                                                                                                                                                                                                                                 |
| Días libres de cada puesto o profesional, con una nota opcional ("Vacaciones")                                                              | Puesto                                             | Todo el equipo; se pide no escribir datos de salud en la nota                                                                                                                                                                                                                                                                                                                                            |
| Nombre de cada puesto o profesional ("Lucía", "Sillón 2"); si es una persona, dato del equipo del negocio                                   | Puesto (`resources`)                               | Todo el equipo; lo escriben propietarios y administradores en "Equipo y puestos", donde se pide solo el nombre de pila. Si el negocio deja elegir (por defecto, sí) y tiene más de un puesto, lo ven también los clientes: en la página de reservas, en su cita, en sus correos y en el archivo de calendario. Informar a sus trabajadores de que su nombre sale ahí es cosa del negocio, como empleador |
| Datos legales del negocio                                                                                                                   | Negocio                                            | Públicos en su página de reservas                                                                                                                                                                                                                                                                                                                                                                        |
| Invitación al panel: correo de la persona invitada, rol, quién invitó (su nombre), fechas y el código del enlace (solo su hash SHA-256)     | `tenant_invitations`                               | Propietarios y administradores del negocio que invita. Se borra al aceptarla, al anularla o, como tarde, en la limpieza diaria tras caducar (7 días)                                                                                                                                                                                                                                                     |
| Cuenta: nombre, correo, contraseña (hash) y sesiones con IP y navegador                                                                     | Tablas de acceso                                   | Nadie desde el panel                                                                                                                                                                                                                                                                                                                                                                                     |
| Intentos: códigos HMAC de IP y correo, para frenar abusos (también por cuenta)                                                              | `attempts`                                         | Nadie                                                                                                                                                                                                                                                                                                                                                                                                    |

No se guardan los tokens de Google. En los campos libres se pide no escribir datos de salud.

## 3. Comunicaciones

### Avisos de la cita

| Qué pasa                                                  | Al cliente                                                             | Al negocio |
| --------------------------------------------------------- | ---------------------------------------------------------------------- | ---------- |
| Reserva online                                            | Siempre                                                                | Siempre    |
| El equipo crea la cita o cambia la hora                   | Si el equipo marca la casilla y hay correo                             | Siempre    |
| Cancela el cliente o el equipo                            | Siempre, si hay correo                                                 | Siempre    |
| El cliente cambia la hora desde su enlace                 | Siempre                                                                | Siempre    |
| Recordatorio el día antes                                 | Si el negocio no lo ha apagado y hay correo; nunca con el uso limitado | Nunca      |
| El equipo cambia de puesto la cita (misma hora)           | Si el negocio dice nombres a sus clientes y hay correo                 | Nunca      |
| "No vino", notas, fusionar, eliminar, ocultar un servicio | Nunca                                                                  | Nunca      |

- **Al negocio:** servicio, fecha, hora y enlace al panel. Sin nombre ni datos del cliente. Si el negocio dice nombres, también con quién es ("Con Lucía").
- **Con quién:** la confirmación, el cambio de hora, el recordatorio y el archivo de calendario dicen "Con Lucía" o "En Sillón 2" solo si el negocio deja elegir y tiene más de un puesto activo. Si no, no sale ningún nombre del equipo.
- **Al cliente:** el servicio va en el cuerpo, no en el asunto. Sin notas ni motivos. Si reservó online, el saludo no lleva el nombre que escribió: nadie ha confirmado ese correo. Si la cita la creó el equipo, sí. Lleva quién es el negocio y su página de privacidad.
- Son parte del servicio (RGPD art. 6.1.b): no dependen del permiso comercial ni pueden llevar publicidad. El recordatorio tampoco.
- Sin clave de Resend no se envía nada. En la consola solo se anotan el identificador de la cita y el servicio.

### Permiso comercial

- **Hoy Guardahora no envía publicidad.** Solo guarda el permiso.
- Marcar la casilla, o decírselo al equipo, es solo una **petición**. Vale cuando el cliente pulsa el botón de la página que abre el correo de confirmación. Abrir el enlace no basta. La petición caduca a los 7 días.
- Vale para un correo concreto: si cambia el correo, deja de valer.
- La baja se hace desde esa misma página, sin iniciar sesión, o la registra el equipo.
- Los permisos anteriores a la migración `0006` se han retirado: no se podía demostrar qué texto se aceptó.

### Correos de cuenta y contrato

Confirmar el correo, cambiar la contraseña y copia del contrato. Solo a la persona que tiene la cuenta.

### Invitación al panel

Un propietario o administrador la manda a una persona de su equipo, con su correo. Es un correo de servicio, no comercial: dice quién invita, de qué negocio, con qué rol, que verá datos de clientes y que debe usarlos solo para su trabajo, que caduca en 7 días y que, si no conoce al negocio, lo ignore (sin aceptar no se crea nada). No lleva datos de clientes. Como mucho 50 invitaciones al día por negocio, reenvíos incluidos. El negocio decide a quién invita y le quita el acceso cuando deja de trabajar con él; como responsable, informa a su equipo de que el panel anota quién hace qué.

## 4. Plazos

| Qué                                    | Cuánto                                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clientes                               | 12, 24 o 36 meses desde la última cita (o el alta de la ficha), según elija el negocio. No se aplica si hay citas próximas o el uso está limitado |
| Datos bloqueados                       | 3 años; después se destruyen, también la cita que quedaba sin datos                                                                               |
| Registro del negocio                   | 3 años                                                                                                                                            |
| Enlace de la cita                      | 30 días desde la cita                                                                                                                             |
| Sesión                                 | Se cierra con el navegador; 30 días si se marca "Mantener la sesión iniciada"                                                                     |
| Sesiones y códigos caducados, intentos | Limpieza diaria; los intentos, cuando tienen más de un día                                                                                        |
| Invitaciones al panel                  | 7 días; se borran al aceptarlas o anularlas y, caducadas, en la limpieza diaria                                                                   |

Lo aplica cada noche `/api/cron/privacy`, que exige `CRON_SECRET`. El panel avisa de cuántos clientes cumplen el plazo en 30 días.

## 5. Derechos del cliente final

Los atiende el negocio desde la ficha, en "Datos y privacidad". Tiene un mes para responder.

| Derecho                      | Cómo                                                            |
| ---------------------------- | --------------------------------------------------------------- |
| Información                  | Primera capa en la reserva y página `/{negocio}/privacidad`     |
| Acceso y portabilidad        | "Para leer" (texto) y "Para llevárselos (JSON)", de ese cliente |
| Rectificación                | "Editar datos". El valor anterior queda bloqueado               |
| Supresión                    | "Eliminar cliente y sus datos". La copia queda bloqueada        |
| Limitación                   | "Limitar el uso": se guarda, pero no se puede usar ni borrar    |
| Retirar el permiso comercial | Desde su correo o a través del equipo                           |

**Al eliminar un cliente** desaparecen la ficha, las notas, el permiso y la actividad. Las citas pasadas pasan a "Sin datos del cliente". **No son anónimas** mientras exista la copia bloqueada, y así hay que decirlo. No se borran los correos ya enviados ni los archivos descargados.

**Abrir datos bloqueados** (solo para jueces, fiscalía o administraciones competentes, LOPDGDD art. 32): `pnpm blocked:open`. Pide quién y por qué, y queda registrado antes de mostrar nada. Con `--hold` se suspende la destrucción de un registro.

## 6. Cómo cuidamos los datos

- **Separación entre negocios:** cada consulta filtra por negocio y los tests lo comprueban en memoria y en Postgres.
- **Acceso al panel:** cada página y acción comprueba la sesión y el contrato (`e2e/panel-access.spec.ts`, `e2e/legal.spec.ts`).
- **Cuentas:** correo confirmado antes de entrar, recuperación que no revela si el correo existe y que cierra las sesiones abiertas, y límites de intentos por visitante y por cuenta (50 por hora). Como mucho 3 correos de cambio de contraseña o de confirmación por hora a una dirección. Entrar con Google no une una cuenta que ya tiene contraseña.
- **Reservas:** 10 por hora e IP en cada negocio, 5 al día por correo en cada negocio y 10 al día por buzón en todo Guardahora (`ana+x@` o, en Gmail, `a.na@` cuentan como `ana@`). Reservar con el correo de otro no cambia su ficha. Si la ficha de ese correo tiene el uso limitado, no se reserva online: se pide contactar con el negocio.
- **Permisos:** exportar, fusionar, eliminar y limitar, solo propietarios y administradores. El contrato, solo el propietario.
- **Equipo (`/panel/equipo/acceso`):** cada persona entra con su propia cuenta; nadie comparte contraseña. Invitan propietarios y administradores; los roles los cambia solo el propietario. La invitación solo la acepta una cuenta con ese mismo correo, confirmado, y que no esté ya en otro negocio. El enlace lleva un código aleatorio de 256 bits del que solo se guarda el hash, sirve una vez y no se envía a otras webs (`no-referrer`). La página de la invitación no dice nada del negocio si el código no vale, y a quien entra con otro correo le muestra el correo invitado tapado (`l…@dominio`). Quitar el acceso es inmediato. Dar, anular, aceptar, quitar y cambiar rol quedan en el registro del negocio, con el rol o el nombre del miembro, nunca el correo de quien no ha aceptado.
- **Cookies:** solo la de sesión. Las páginas de reserva no usan ninguna. El interruptor de modo oscuro guarda `guardahora-theme` (claro u oscuro) en el almacenamiento local del navegador solo si se toca; no es una cookie, no sale del navegador y no identifica a nadie (exento de consentimiento por art. 22.2 LSSI: lo pide el usuario). Explicado en la política de cookies. Sin analítica ni recursos de terceros: el logo se sube a Guardahora.
- **Compartir la página (`/panel/compartir`):** el código QR se genera en Guardahora (no en un servicio externo) y solo lleva la dirección pública del negocio. El botón de WhatsApp abre `wa.me` con el mensaje escrito; no se manda nada hasta que el negocio lo envía, y Guardahora no ve a quién.
- **Página dentro de la web del negocio:** las páginas de reserva y de la cita se pueden insertar en otra web (`iframe`). No ponen cookies ni cargan nada de terceros, y la web que las inserta no puede leer lo que se escribe dentro (el navegador lo impide entre dominios). El enlace de la cita sigue sin enviarse a otras webs (`no-referrer`).
- **Producción cerrada por defecto:** en Vercel (producción y versiones de prueba) el registro no se abre hasta que estén los datos del titular, el correo, `BLOCKED_DATA_KEY` y `CRON_SECRET` (`missingForLaunch`).
- **Auditoría de seguridad:** resultados y arreglos en `docs/seguridad.md`.

## 7. Pendiente

### Solo puede hacerlo o decidirlo Javier

1. Datos del titular (nombre o razón social, NIF, domicilio, correo) y alta fiscal antes de cobrar.
2. Aceptar y archivar los contratos de Neon y Resend.

**Después del primer cliente** (decisión de Javier, 2026-12-22, con el riesgo anotado en `decisiones.md`):

3. Vercel Pro (su contrato de encargado no cubre el plan gratuito) y aceptar y archivar el contrato de Vercel.
4. Revisión de los textos por un abogado. Después, quitar "borrador" y subir la versión.

### Código y operación

5. La baja de un negocio (30 días para descargar y 30 para eliminar) se hace a mano al recibir su correo.
6. Los textos libres duran lo mismo que la ficha. `legal` recomienda 12 meses desde la cita.
7. Al enviar el primer correo comercial: identificarlo como publicidad y llevar la baja y la cabecera `List-Unsubscribe`.
8. Auditoría de seguridad, ensayo de brechas y prueba de recuperación de copias en Neon.
9. El aviso de 30 días antes de cambiar un proveedor se envía a mano.

**Nombres del equipo: recomendaciones que pueden esperar** (revisión de `legal` del 2026-12-26, `cubecompany/docs/legal/revision-nombres-equipo-hueco.md`, con los textos listos para pegar; Javier pidió anotarlas el 2026-12-26):

10. En este documento, fila "Nombre de cada puesto o profesional": informar a esas personas es cosa del negocio **como responsable** de esos datos, no "como empleador" (puede haber autónomos que alquilan un sillón). Añadir la base orientativa (interés legítimo, o el contrato si atender al público con su nombre es parte del puesto; nunca el consentimiento), que quien no quiera salir use un alias o "Puesto 2", y que tras su baja su nombre sigue en las citas pasadas y en los correos y calendarios ya enviados.
11. En este documento, fila "Días libres…": decir que los clientes no ven la nota (en la página de reservas solo no hay hueco ese día) y pedir no poner motivos personales.
12. En este documento, viñeta bajo "Avisos de la cita": el correo de cambio de puesto no dice quién atendía antes ni por qué; el motivo de cancelación sí llega al cliente.
13. Campo "Motivo (se envía al cliente)" al cancelar, en `panel/page.tsx` y `panel/citas/[id]/page.tsx`: ayuda "No pongas datos de salud ni motivos personales de tu equipo." (evita un "Lucía está de baja médica", dato de salud de una trabajadora).
14. Política de privacidad de cada negocio (`src/app/[tenant]/privacidad/page.tsx`): en el párrafo "El nombre y el correo son obligatorios…", decir que elegir con quién es opcional y que, si eligen a alguien, se guarda con la cita para respetarlo.
15. Para el abogado: si la base para publicar el nombre de pila es el interés legítimo o el contrato de trabajo; si Guardahora debe dar al negocio un texto modelo para informar a su equipo; y el anexo 1 entero al fijar la versión 1.0. No hay resolución de la AEPD que lo resuelva expresamente.

### Sin comprobar

Contrato completo de Neon/Databricks, plazos de prescripción civil y si la AEPD ha validado expresamente la confirmación por correo.

## 8. Reglas al programar

- Tabla nueva con datos de clientes: con `tenant_id`, en el test de aislamiento, y contemplada en borrado, bloqueo, fusión, descarga y exportación.
- Lo que se borra o corrige pasa antes por `makeBlocker`.
- Correo nuevo: decidir si es aviso o comercial. Si es comercial, comprobar el permiso al enviar e incluir la baja.
- Nada de datos de clientes en registros de consola, direcciones web o herramientas de terceros.
- Cambio importante en `src/legal/condiciones.md` o `contrato-encargado.md`: subir `CONTRACT_VERSION`.
- Antes de contratar un proveedor que vea datos: región, contrato de encargado y aprobación de Javier.

## Fuentes

Están en el dictamen, con fecha de consulta. Comprobados en el BOE el 2026-12-21: RGPD, arts. 7, 13 y 28; LOPDGDD, arts. 7, 11, 15, 32, 33, 72 y 73; LSSI-CE, arts. 10, 21 y 22.
