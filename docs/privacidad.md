# Comunicaciones y datos personales en Hueco

_Agente: desarrollo · Creado: 2026-12-21 · Pedido por Javier. Estado del código: iteración 3 del CRM._
_**Sin revisar por el agente `legal`.** Es el registro de lo que hace el producto y de lo que falta, no un dictamen ni un texto para publicar._

Aquí está todo junto: qué datos tratamos, qué enviamos y a quién, qué hemos decidido y qué queda pendiente. El porqué detallado de cada decisión sigue en [`decisiones.md`](decisiones.md). Si un cambio toca datos personales o correos, este documento se actualiza en el mismo commit.

## 1. Quién responde de qué

- **Clientes finales** (quien reserva): el negocio es el **responsable** del tratamiento; Expancube, con Hueco, es el **encargado** y solo trata los datos para dar el servicio.
- **Personas del equipo del negocio** (cuentas de acceso): previsiblemente responde Expancube. Lo confirma `legal`.
- **Proveedores previstos en producción:** Vercel (aplicación), Neon (base de datos, Frankfurt), Resend (correos) y Google (solo si se entra con Google). Hueco todavía no está publicado ni hay contratos revisados.

## 2. Qué datos guardamos

| Dato                                                                                        | Dónde                                     | Quién lo ve                                        |
| ------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------- |
| Nombre, correo, teléfono y etiquetas del cliente                                            | Ficha                                     | Todo el equipo del negocio                         |
| Notas de la ficha                                                                           | Ficha                                     | Todo el equipo; no van en ningún correo            |
| Nombre, correo, teléfono, zona horaria, servicio y hora                                     | Cada cita (copia del momento de reservar) | Todo el equipo; el cliente, con su enlace          |
| "¿Algo que debamos saber?" (lo escribe el cliente)                                          | Cita                                      | El equipo; **va en el correo de aviso al negocio** |
| Motivo de cancelación                                                                       | Cita                                      | El equipo; **va en los correos de cancelación**    |
| Nota interna de la cita                                                                     | Cita                                      | Todo el equipo; no va en ningún correo             |
| Permiso comercial: sí o no, fecha y origen                                                  | Ficha                                     | Todo el equipo                                     |
| Actividad: quién hizo qué y cuándo                                                          | Ficha                                     | Todo el equipo                                     |
| Cuenta del equipo: nombre, correo, contraseña cifrada (hash), y sesiones con IP y navegador | Tablas de acceso                          | Nadie desde el panel                               |

**Datos de salud.** En un fisio o una clínica, el propio servicio reservado, las notas o el motivo de cancelación pueden revelar datos de salud, que son una categoría especial (RGPD art. 9). Hoy el panel pide no guardarlos si no es imprescindible, pero no lo impide.

## 3. Comunicaciones

### Avisos de la cita

| Qué pasa                                                  | Al cliente                                 | Al negocio |
| --------------------------------------------------------- | ------------------------------------------ | ---------- |
| Reserva online                                            | Siempre                                    | Siempre    |
| El equipo crea la cita                                    | Si el equipo marca la casilla y hay correo | Siempre    |
| El equipo cambia la hora                                  | Si el equipo marca la casilla y hay correo | Siempre    |
| Cancela el cliente o el equipo                            | Siempre, si hay correo                     | Siempre    |
| "No vino", notas, fusionar, eliminar, ocultar un servicio | Nunca                                      | Nunca      |

- El correo del negocio va a la dirección de avisos de "Marca y ajustes" o, si está vacía, a la del propietario. Incluye el nombre del cliente y, en las citas nuevas, su correo, teléfono y lo que haya escrito.
- El aviso es parte del servicio: no depende del permiso comercial ni debe llevar publicidad.
- Sin clave de Resend no se envía nada. En la consola solo se anotan el identificador de la cita y, al crearla, el servicio; ningún dato del cliente.

### Comunicaciones comerciales

- **Hoy Hueco no envía ninguna.** Solo guarda el permiso.
- El permiso es una casilla aparte, opcional y sin marcar en la reserva online, o lo registra el equipo cuando el cliente se lo dice.
- Reservar otra vez sin marcarla no retira un "sí" anterior. Al fusionar fichas vale la decisión más reciente.
- Darse de baja hoy exige pedírselo al negocio, que lo registra en la ficha.
- Antes del primer envío, cada correo debe llevar una forma sencilla y gratuita de darse de baja, y solo puede ir a quien tenga el permiso en ese momento.

## 4. Cómo cuidamos los datos

**Hecho y en el código:**

- **Separación entre negocios:** cada consulta filtra por negocio, y los tests lo comprueban en memoria y en Postgres.
- **Acceso al panel:** ninguna página ni acción funciona sin iniciar sesión. Se comprueba la sesión en cada una, no solo al entrar, y un test (`e2e/panel-access.spec.ts`) recorre todas las páginas, también las que se añadan. La sesión dura 30 días y se conserva al cerrar el navegador; "Cerrar sesión" la anula.
- **Permisos:** todo el equipo trabaja con clientes y notas. Exportar, fusionar y eliminar, solo propietarios y administradores.
- **Enlace del cliente:** secreto, aleatorio y distinto por cita; la página pide a los buscadores que no la indexen.
- **Página pública:** muestra horas libres, nunca quién ocupa las demás.
- **Actividad sin contenido:** dice que cambió el teléfono o una nota, no el valor. Al fusionar sí guarda el nombre de la otra ficha.
- **CSV:** se genera al momento, sin caché y protegido contra fórmulas de Excel. Lleva todos los datos y las notas; una vez descargado, lo custodia el negocio.
- **Terceros:** sin analítica, y las tipografías se sirven desde nuestro dominio. Excepción: el logo del negocio se carga desde la dirección que ponga.
- **Secretos** fuera del repositorio. Los datos de demo son inventados y solo se crean en una base de datos local.

**Derechos del cliente final** (los atiende el negocio desde el panel):

| Derecho                      | Cómo se atiende hoy                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Acceso y portabilidad        | A mano desde la ficha o el CSV. El CSV es de todos los clientes: **no se puede entregar tal cual**, y no incluye el detalle de las citas |
| Rectificación                | "Editar datos". Las citas ya creadas conservan los datos con los que se hicieron                                                         |
| Supresión                    | "Datos y privacidad" → "Eliminar cliente y sus datos"                                                                                    |
| Retirar el permiso comercial | Botón en la ficha                                                                                                                        |

**Qué pasa al eliminar un cliente.** Se borran la ficha, las notas, el permiso y la actividad. Las citas pasadas y canceladas se quedan sin nombre, correo, teléfono, notas ni motivo; conservan servicio, fecha, estado, zona horaria y el código de su enlace. Falta confirmar con `legal` si eso basta para llamarlas anónimas. **No se borran** los correos ya enviados, los CSV descargados ni las copias de seguridad de los proveedores.

## 5. Decisiones

| Fecha      | Decisión                                                                                              | Quién                               |
| ---------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 2026-12-19 | Exportar clientes, solo propietarios y administradores                                                | desarrollo                          |
| 2026-12-19 | El negocio recibe siempre copia al crear o cambiar una cita; al cliente, opcional                     | Javier                              |
| 2026-12-19 | La nota interna nunca va en los correos                                                               | desarrollo                          |
| 2026-12-20 | Ocultar un servicio avisa de sus citas pendientes y no las cancela                                    | Javier                              |
| 2026-12-20 | Eliminar un cliente quita sus datos de las citas pasadas; las pendientes se cancelan antes, una a una | desarrollo, sin revisar por `legal` |
| 2026-12-20 | Hay que escribir el nombre para eliminar; fusionar y eliminar, solo propietarios y administradores    | desarrollo                          |
| 2026-12-20 | Permiso comercial separado, sin marcar, con fecha y origen                                            | desarrollo, sin revisar por `legal` |
| 2026-12-20 | No usar la excepción para clientes previos (LSSI-CE art. 21.2): siempre permiso expreso               | desarrollo, sin revisar por `legal` |
| 2026-12-20 | La actividad no copia valores ni textos y se borra con la ficha                                       | desarrollo, sin revisar por `legal` |

## 6. Pendiente

### Antes de que lo use un negocio con clientes reales

1. **Información de privacidad en la reserva online.** Hoy solo hay una frase; faltan quién es el responsable, los derechos, los plazos y el enlace a la política (RGPD art. 13).
2. **Bloqueo al suprimir.** La LOPDGDD (art. 32) obliga al responsable a bloquear los datos suprimidos, no solo a borrarlos, durante el plazo de prescripción. Hoy se borran directamente. Puede cambiar la decisión del 2026-12-20.
3. **Documentación clínica.** Los centros sanitarios deben conservarla al menos cinco años desde el alta de cada proceso (Ley 41/2002, art. 17). Decidir si Hueco admite clínicas y fisios y, si es así, qué se puede guardar y eliminar. El ejemplo de las notas dice "alergias" justo donde pedimos no guardar datos de salud: cambiarlo.
4. **Contratos de encargado** con cada negocio y con los proveedores (RGPD art. 28), y comprobar desde qué región envía Resend y si hay transferencias fuera de la UE (art. 44 y siguientes).
5. **Plazos de conservación** de citas, fichas, sesiones y negocios dados de baja. Hoy no caduca nada.
6. **Acceso a cuentas:** verificar el correo al registrarse y recuperar la contraseña. Sin verificación, alguien podría registrar antes un correo ajeno, y entrar con Google se une a la cuenta que ya exista.
7. **Límite de reservas** por IP y por correo. Cualquiera puede reservar con el correo de otra persona, cambiar así el nombre de su ficha y marcar su permiso comercial.
8. **Brechas de seguridad:** procedimiento escrito. El responsable tiene 72 horas para notificar, y nosotros debemos avisar al negocio sin demora (RGPD art. 33).
9. **Auditoría de seguridad** con la skill `security-audit`.

### Antes del primer correo comercial

10. Enlace de baja en cada correo, que retire el permiso sin iniciar sesión (LSSI-CE arts. 21 y 22).
11. Guardar qué texto aceptó cada persona y confirmar el correo antes de dar el permiso por bueno: hoy no se podría demostrar bien (RGPD art. 7).

### Mejoras

12. Decidir si lo que escribe el cliente debe ir en el correo al negocio o basta con el enlace al panel.
13. Exportar los datos de un solo cliente, con sus citas.
14. Caducidad del enlace de la cita.
15. Menores: la edad para consentir por sí mismos es de más de 14 años (LOPDGDD art. 7). Hoy no se pregunta.
16. Corregir el texto de la ficha "Los avisos de sus citas le llegan siempre": al crear o cambiar una cita, el equipo decide si se envía.
17. Subir el logo a Hueco, para no cargarlo desde otra web.

## 7. Reglas al programar

- Tabla nueva con datos de clientes: con `tenant_id`, en el test de aislamiento, y contemplada en `erase`, `merge` y la exportación.
- Correo nuevo: decidir si es aviso o comercial. Si es comercial, comprobar el permiso al enviar e incluir la baja.
- Nada de nombres, correos, teléfonos ni notas en registros de consola, direcciones web o herramientas de terceros.
- Pedir solo los datos que hagan falta y no animar a escribir datos de salud.
- Antes de contratar un proveedor que vea datos: región, contrato de encargado y aprobación de Javier.

## Fuentes

Consultadas el 2026-12-21 en el BOE: [LSSI-CE, arts. 21 y 22](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758), [LOPDGDD, arts. 7 y 32](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673), [Ley 41/2002, art. 17](https://www.boe.es/buscar/act.php?id=BOE-A-2002-22188) y [RGPD, arts. 17, 33 y 44](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807). Los arts. 7, 9, 13 y 28 del RGPD se citan sin haber releído el texto; los confirma `legal`.
