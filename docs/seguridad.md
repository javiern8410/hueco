# Seguridad de Guardahora

Auditoría del código y lo que se ha hecho con cada hallazgo. La más reciente arriba.

## Cambio del 30 de diciembre de 2026: páginas que se pueden insertar

Las páginas de reserva de cada negocio y la de la cita admiten ir dentro de otra web https (`Content-Security-Policy: frame-ancestors https:`), para que el negocio las ponga en la suya. Las del panel, el acceso, los textos legales, la portada y cualquier ruta nueva siguen con `frame-ancestors 'none'` y `X-Frame-Options: DENY` (lista sacada de `src/app` en `next.config.ts`). Lo comprueba `e2e/share.spec.ts`. Motivo y riesgos en `docs/decisiones.md`.

## Auditoría del 22 de diciembre de 2026

Encargo de Javier: auditoría completa con la skill `security-audit` antes de publicar. Código revisado: el commit `c849872` (todo `src/`, `scripts/`, `drizzle/`, `e2e/` y la configuración), unos 200 ficheros.

### Cómo se ha hecho

1. **Revisión por bloques:** el código se dividió en 21 bloques de unos 12 ficheros. Un agente leyó cada bloque entero buscando fallos que crucen un límite de confianza: entre negocios, entre un visitante y un negocio, o entre un miembro y el propietario.
2. **Segunda comprobación:** otro agente volvió a leer el código de cada hallazgo para confirmarlo o descartarlo.
3. **Repaso de conjunto:** las dudas que dejaba cada bloque y que dependían de otro.
4. **Sesiones, enlaces y permisos:** 13 repasos, uno por cada cosa guardada que da acceso: sesiones, contraseñas y su cambio, unión con Google, pertenencia a un negocio, contrato, enlace de la cita, enlace de consentimiento, limitación de una ficha, contadores de intentos, secreto de las tareas diarias, datos bloqueados, registro de actividad y ajustes del negocio. Para cada una se comprobó cómo nace, cómo se usa, cómo acaba y si hay otro camino que se salte una comprobación.
5. **Búsqueda de variantes:** para cada hallazgo de gravedad media, otros sitios del código con la misma causa.
6. **Librerías:** se consultó OSV (base pública de fallos conocidos) con los nombres y versiones del `pnpm-lock.yaml`. Javier aprobó enviar esos datos. Para el único aviso encontrado se comprobó si el código lo alcanza.

En total, unos 60 agentes. Ninguno ejecutó el código de Guardahora: todo es lectura del código fuente.

### Límites de esta auditoría

- Cada hallazgo y cada comprobación los hace un modelo. Los arreglos de abajo se han probado; lo descartado no queda demostrado que sea seguro.
- Los agentes tenían permiso para usar todas las herramientas. Solo las instrucciones les pedían leer y no tocar nada. No se hizo la autocomprobación de la skill.
- Una sola pasada, con esfuerzo medio. Una segunda auditoría encontraría cosas distintas.
- No se hicieron estos pasos opcionales: la segunda ronda del repaso de conjunto (solo había dudas sobre ajustes de Vercel, que no están en el código), el repaso por rutas, el historial de arreglos y los analizadores de las librerías.
- Lo que depende de la configuración de Vercel no se puede ver desde el código: ver "Lo que hay que comprobar fuera del código".

### Resultado

18 hallazgos confirmados: ninguno crítico ni alto, 4 medios y 14 bajos. Están todos arreglados: 15 el 22 de diciembre y los 3 últimos ese mismo día, tras la decisión de Javier.

| #   | Hallazgo                                                                                                                                                              | Gravedad | Estado                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------- |
| 1   | Alguien se registra con el correo de otra persona y elige la contraseña. Si esa persona confirma el correo y entra con Google, la contraseña del otro sigue sirviendo | Media    | Arreglado: Google ya no se une a una cuenta con contraseña          |
| 2   | El límite de intentos para entrar era por correo y dirección del visitante: con muchas direcciones, intentos sin fin contra una cuenta                                | Media    | Arreglado: 50 por hora por cuenta, también por la dirección interna |
| 3   | El enlace "volver a donde estabas" (`?next=`) dejaba ir a otra web con un tabulador tras la primera barra                                                             | Media    | Arreglado en `safeNext`, que usan el formulario y Google            |
| 4   | Lo mismo que el 3 al entrar con Google: la vuelta de Google redirigía a otra web                                                                                      | Baja     | Arreglado con el 3                                                  |
| 5   | La dirección interna de inicio de sesión solo contaba por visitante (variante del 2)                                                                                  | Baja     | Arreglado con el 2                                                  |
| 6   | La dirección interna para cambiar la contraseña no tenía el límite de 3 correos por hora a una dirección                                                              | Baja     | Arreglado: el límite se cuenta al enviar                            |
| 7   | Los límites volvían a cero a medianoche (UTC) y con la limpieza de las 03:15                                                                                          | Baja     | Arreglado                                                           |
| 8   | Los límites de reservas eran por negocio: se podía llenar un buzón reservando en muchos negocios                                                                      | Baja     | Arreglado: 10 al día por buzón en todo Guardahora                   |
| 9   | La reserva online seguía usando una ficha con el uso limitado (RGPD art. 18)                                                                                          | Baja     | Arreglado: se pide contactar con el negocio                         |
| 10  | Un administrador que guardaba la marca o el logo podía deshacer el plazo de conservación que eligió el propietario                                                    | Baja     | Arreglado                                                           |
| 11  | Dos envíos a la vez del alta creaban dos negocios para una persona                                                                                                    | Baja     | Arreglado con un índice único (migración `0008`)                    |
| 12  | Las versiones de prueba en Vercel abrían el registro sin confirmar el correo                                                                                          | Baja     | Arreglado: cerradas como producción                                 |
| 13  | El archivo de calendario (.ics) dejaba colar una línea nueva con un retorno de carro suelto                                                                           | Baja     | Arreglado                                                           |
| 14  | Si el cliente cambiaba la hora justo cuando el negocio cancelaba la cita, la cita volvía a quedar confirmada                                                          | Baja     | Arreglado: una cancelación ya no se deshace                         |
| 15  | Lo mismo que el 1, encontrado por otro camino                                                                                                                         | Media    | Arreglado con el 1                                                  |
| 16  | Cualquiera puede reservar con un correo ajeno y poner hasta 100 caracteres suyos (el nombre) en el correo de confirmación                                             | Baja     | Arreglado: el saludo no lleva el nombre en las reservas online      |
| 17  | Eliminar una ficha no deja constancia de quién lo hizo y borra su registro de actividad                                                                               | Baja     | Arreglado: registro del negocio aparte (migración `0009`)           |
| 18  | Exportar todos los datos del negocio no queda en el registro de actividad                                                                                             | Baja     | Arreglado: registro del negocio aparte (migración `0009`)           |

El 4 y el 15 tienen la misma causa que el 3 y el 1: el mismo arreglo cubre los dos.

**Los tres últimos:**

- 16: en las reservas online el saludo es "Hola:", sin el nombre que escribió quien reservó.
- 17 y 18: un registro del negocio (`business_activity`), aparte del de cada ficha, anota quién elimina una ficha o exporta la lista o todo el negocio, y cuántas borra la limpieza automática. No guarda datos del cliente, dura 3 años y se ve en "Datos legales y privacidad".

### Lo que hay que comprobar fuera del código

1. **Vercel, versiones de prueba:** que no tengan el `DATABASE_URL`, `BETTER_AUTH_SECRET` ni `BLOCKED_DATA_KEY` de producción, y que la protección de despliegues (Deployment Protection) cubra las direcciones de prueba y de rama. El arreglo 12 cierra el registro, pero una versión de prueba con la base de datos de producción seguiría siendo una puerta a los datos.
2. **Direcciones IPv6:** los límites por visitante usan la dirección completa. Quien tenga un bloque IPv6 /64 tiene muchas direcciones. Comprobar si Vercel pasa la dirección IPv6 completa en `x-real-ip`. Los límites por cuenta y por buzón no dependen de esto.

### Descartado tras comprobarlo

Entre otros: los enlaces de la cita y del consentimiento (192 bits aleatorios, comparados en tiempo constante), la separación entre negocios en cada consulta, la cabecera `x-real-ip` (Vercel la sobrescribe), los tokens de Google (no se guardan), el logo (solo PNG, JPEG y WebP, con `nosniff`), las tareas diarias (secreto comparado en tiempo constante) y la librería con fallo conocido (esbuild 0.18.20, solo en desarrollo, no se alcanza).

### Cosas que no son de seguridad pero conviene mirar

- Si se cambia la versión del contrato (`CONTRACT_VERSION`), la reserva online sigue funcionando para los negocios que aún no han aceptado la nueva, mientras que el panel les pide aceptarla. Tiene que ver con el cumplimiento, no con un ataque.
- Si un cliente reserva justo cuando se borra su ficha, por la tarea de conservación o a mano, la cita nueva puede quedar sin sus datos.
- `docs/privacidad.md` dice que una ficha con el uso limitado no se puede eliminar, pero el panel lo permite a propietarios y administradores.

### Pruebas de los arreglos

- `src/lib/form.test.ts`: `safeNext` con tabuladores, saltos de línea, barras invertidas y direcciones de otra web.
- `src/lib/env.test.ts`: registro cerrado en todas las versiones de Vercel hasta que no falte nada.
- `src/auth/limits.int.test.ts`: los límites siguen contando a medianoche y tras la limpieza.
- `src/modules/scheduling/application/booking.test.ts`: no se reserva online con una ficha limitada, y su ficha no cambia.
- `src/modules/scheduling/domain/domain.test.ts`: el .ics no deja colar propiedades.
- Contrato de repositorios (en memoria y en Postgres): una persona, un negocio, aunque lleguen dos altas a la vez; guardar la marca no cambia la conservación; una cita cancelada no vuelve.
- `email-booking-notifier.test.ts`: ningún correo al cliente de una reserva online lleva el texto del nombre.
- `contacts.test.ts` y el contrato de repositorios: el registro del negocio anota eliminaciones, exportaciones y la limpieza, sin datos del cliente, separado por negocio, y se borra a los 3 años.
- `e2e/legal.spec.ts`: 50 intentos contra una cuenta desde 50 direcciones distintas, y el siguiente se rechaza.

Los datos de trabajo de la auditoría (respuestas de cada agente e informe en inglés) están fuera del repositorio, en `~/security-audit-skill/hueco/run-1/` del PC de Javier.
