# CRM y backoffice de Hueco: plan

_Agente: desarrollo · Inicio: 2026-12-19 · Pedido por Javier: "comienza a desarrollar la parte del CRM, planifica las tareas y comencemos a implementar features del backoffice"._
_Cambios hechos: `CHANGELOG.md`. Decisiones y su porqué: `docs/decisiones.md`._

## Para quién y qué problema resuelve

El negocio de barrio (fisio, peluquería, academia) tiene hoy a sus clientes repartidos entre el móvil, WhatsApp y una libreta. El CRM de Hueco tiene que ser **la libreta, pero ordenada**: saber quién es cada cliente, cuándo vino, cuándo vuelve, qué hay que recordar de él y poder escribirle. Nada de embudos de ventas ni oportunidades: eso es de otro tipo de CRM (Zeeg, HubSpot) y aquí sobra.

Principios:

1. **Se rellena solo.** Cada reserva crea o actualiza la ficha. Lo manual es la excepción (clientes que llaman por teléfono).
2. **Una pantalla, una tarea.** Buscar un cliente, ver su ficha, apuntar algo. Sin configuraciones previas.
3. **RGPD desde el principio.** El negocio es responsable y Hueco encargado: exportar, rectificar y suprimir datos tienen que ser botones, no peticiones a soporte.
4. **Medible.** Cada iteración deja algo que se puede enseñar a un piloto y preguntar si lo usaría.

## Iteraciones

Estimación en días de trabajo de agente, orientativa. Se revisa el orden con lo que digan los pilotos (agente `analista-mercado`).

### Iteración 1 · Clientes como libreta ordenada (hecha, 2026-12-19)

| #   | Tarea                                                                                                           | Estado |
| --- | --------------------------------------------------------------------------------------------------------------- | ------ |
| 1.1 | Correo opcional en la ficha: un cliente que llama por teléfono puede no dar correo (al menos correo o teléfono) | Hecho  |
| 1.2 | Alta de clientes desde el panel (nombre, correo, teléfono, etiquetas, notas) con aviso si el correo ya existe   | Hecho  |
| 1.3 | Editar los datos del cliente (rectificación RGPD)                                                               | Hecho  |
| 1.4 | Etiquetas por cliente (por ejemplo "Bono 10", "Prefiere tardes") y filtro por etiqueta en la lista              | Hecho  |
| 1.5 | Búsqueda también por teléfono; los caracteres `%` y `_` se buscan tal cual                                      | Hecho  |
| 1.6 | Ficha con resumen: citas realizadas, próximas, canceladas, cliente desde y última visita                        | Hecho  |
| 1.7 | Exportar clientes a CSV (abre bien en Excel en español; portabilidad RGPD)                                      | Hecho  |

### Iteración 2 · Citas desde el backoffice (hecha, 2026-12-19)

| #   | Tarea                                                                                                                   | Estado    |
| --- | ----------------------------------------------------------------------------------------------------------------------- | --------- |
| 2.1 | Crear una cita a mano desde Citas o desde la ficha (`/panel/citas/nueva`): cliente existente o nuevo, solo horas libres | Hecho     |
| 2.2 | Solo servicios visibles y hasta 90 días vista, configurable por negocio en "Marca y ajustes" (petición de Javier)       | Hecho     |
| 2.3 | Aviso opcional al cliente por correo al crearla (si tiene correo); el negocio no recibe aviso de lo que hace él mismo   | Hecho     |
| 2.4 | Página de cada cita (`/panel/citas/[id]`): detalles, origen (online o panel), cambiar hora, cancelar, asistencia y nota | Hecho     |
| 2.5 | Reprogramar desde el panel (`/panel/citas/[id]/cambiar`), con aviso opcional al cliente con la hora nueva y la anterior | Hecho     |
| 2.6 | Marcar una cita pasada como **"No vino"** y deshacerlo; ausencias en la ficha, en la lista de clientes y en el CSV      | Hecho     |
| 2.7 | Nota interna por cita (lo que se hizo en la sesión), en la lista de pasadas y en el historial de la ficha               | Hecho     |
| 2.8 | Que el cliente cambie la hora desde el enlace de su correo                                                              | Pendiente |

La 2.8 se queda para la fase 1 del plan general (página de gestión de la cita del cliente): hoy el cliente cancela y vuelve a reservar.

### Iteración 3 · Protección de datos y limpieza (2-3 días)

- Suprimir un cliente (derecho de supresión): borra la ficha y anonimiza sus citas pasadas, con confirmación escrita.
- Fusionar fichas duplicadas (el mismo cliente con y sin correo).
- Consentimiento para comunicaciones comerciales, separado de los avisos de la cita (LSSI-CE art. 21). Revisión del agente `legal`.
- Registro de actividad de la ficha (quién cambió qué y cuándo), útil cuando haya equipo.

### Iteración 4 · Vista del negocio (2-3 días)

- Panel de inicio con métricas: citas por semana, cancelaciones y ausencias, clientes nuevos y recurrentes, servicios más pedidos.
- Lista de clientes "a recuperar": sin cita desde hace X semanas, con su teléfono a mano.
- Importar clientes desde CSV (migración desde otra herramienta o desde Excel).

### Después (según pilotos)

Recordatorios por correo y WhatsApp, cumpleaños, campañas a una etiqueta, bonos y paquetes de sesiones, campos personalizados en la ficha, adjuntos (consentimientos firmados).

## Cómo se trabaja cada tarea

1. Cambio en el módulo `scheduling` (dominio y caso de uso con tests sin base de datos; contrato del repositorio para memoria y Postgres).
2. Pantalla en `src/app/panel/` siguiendo `docs/diseno.md` (móvil primero, comprobada a 375, 768 y 1280 px).
3. Migración revisada a mano si cambia el esquema.
4. Entrada en `CHANGELOG.md`; si hubo que elegir entre opciones, entrada en `docs/decisiones.md`.
5. Lint, tipos, tests unitarios, de integración y e2e antes de cada commit.
