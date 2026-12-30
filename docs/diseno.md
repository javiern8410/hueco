# Reglas visuales de Guardahora

_Agente: diseñador · Fecha: 2026-12-19 · Base: el rediseño de la landing, el acceso y el panel que aprobó Javier el 2026-12-19._
_Tokens en `src/app/globals.css`. Si una regla y el código no coinciden, manda esta guía: se corrige el código._

## 1. La idea

**Una agenda que se llena sola.** Guardahora enseña citas llegando: bloques de color que aparecen en una semana, un aviso que entra, un número que sube. El color sirve para ordenar (cada tipo de cosa tiene el suyo) y el movimiento cuenta lo que hace el producto.

Tres principios:

1. **Colorido con orden.** Muchos colores, pero cada uno con un significado fijo (sección 3.3). Nunca un color "porque queda bonito".
2. **Sobre fondo tranquilo.** El color va en piezas pequeñas (iconos, chips, bloques de cita) sobre fondo claro y tarjetas blancas. Las superficies grandes son neutras o azul noche.
3. **La marca del negocio manda en sus páginas.** En la página pública de cada negocio desaparecen los colores de Guardahora y solo queda el color del negocio (sección 9).

## 2. Dos territorios

| Territorio     | Pantallas                                                                                         | Carácter                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Guardahora** | Landing (`/`), registro, entrada, onboarding, panel (`/panel/*`)                                  | Colorido, con la escena animada y los acentos de categoría                                             |
| **Negocio**    | Página pública (`/[tenant]`), reserva (`/[tenant]/[event]`), gestión de la cita (`/reserva/[id]`) | Sobrio: neutros de Guardahora + `--tenant`. Sin acentos de categoría, sin manchas de color, sin escena |

Dentro de Guardahora, la intensidad baja según se trabaja: **la landing es la más viva, el acceso la sigue y el panel es el más calmado** (color en iconos y cifras, sin manchas difuminadas ni animaciones en bucle).

## 3. Color

### 3.1 Base (marca Expancube)

| Token                | Hex                   | Uso                                                                                                        |
| -------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `canvas`             | `#F7F8FC`             | Fondo de toda la app                                                                                       |
| blanco               | `#FFFFFF`             | Tarjetas, campos, cabeceras fijas                                                                          |
| `line`               | `#E3E7F3`             | Bordes de tarjetas, campos y separadores                                                                   |
| `ink` (`brand-900`)  | `#17224F`             | Texto principal, titulares, logotipo, fondos oscuros                                                       |
| `ink-soft`           | `#3D4770`             | Texto secundario, ayudas, metadatos                                                                        |
| `brand-700`          | `#3450B0`             | Botón principal, enlaces, pestaña activa, bloque destacado                                                 |
| `brand-50…500`       |                       | Fondos de chips, hover de bordes (`brand-300`), texto claro sobre oscuro (`brand-100/200`)                 |
| `peach-300/400`      | `#FFBB97` / `#FFA078` | Énfasis: subrayado de la palabra clave del titular, palabra destacada sobre oscuro, botón del bloque final |
| `focus`              | `#C2592B`             | Anillo de foco (único uso)                                                                                 |
| `danger` / `success` | `#B42318` / `#127A4B` | Errores y confirmaciones                                                                                   |

### 3.2 Acentos

Cinco familias, cada una con tres tonos y una regla de uso fija:

| Familia | 100 (fondo) | 400/500 (relleno) | 700 (texto)     |
| ------- | ----------- | ----------------- | --------------- |
| mint    | `#D5F5EE`   | `#14B8A6`         | `#0F766E`       |
| sun     | `#FFF1C7`   | `#F7C948`         | `#8A5F00`       |
| grape   | `#ECE7FF`   | `#7C5CFF`         | `#5B3FD6`       |
| rose    | `#FFE1E7`   | `#F0607A`         | `#B42A45`       |
| peach   | `#FFE8DB`   | `#FFA078`         | `#8C3D18` (800) |

- **Par de texto:** siempre `bg-X-100 text-X-700`. Todos cumplen 4,5:1 (el más justo, mint, 4,7:1).
- **Los tonos 400/500 nunca llevan texto blanco ni van como texto sobre claro.** Son para rellenos: puntos de estado, borde izquierdo de un bloque de cita, números de paso, burbujas. Si llevan texto, que sea `brand-900`.
- Los acentos no se mezclan entre sí en una misma pieza (nada de degradados de acento a acento).

### 3.3 Qué significa cada color

Es fijo en toda la app; el mismo icono lleva siempre el mismo color, en la landing, el menú y las cifras.

| Color | Significa                                         | Dónde aparece                                                        |
| ----- | ------------------------------------------------- | -------------------------------------------------------------------- |
| brand | Citas y calendario                                | Menú "Citas", página de reservas, enlaces                            |
| sun   | Servicios / hoy                                   | Menú "Servicios", cifra "Hoy"                                        |
| mint  | Horario, disponibilidad, "en directo", confirmado | Menú "Horario", punto que late, marcas de ✓, cifra "Próximos 7 días" |
| grape | Clientes                                          | Menú "Clientes", cifra "Clientes"                                    |
| rose  | Marca y personalización                           | Menú "Marca y ajustes"                                               |
| peach | Equipo y puestos; datos, privacidad, énfasis      | Menú "Equipo y puestos", tarjeta "Datos en Europa", subrayados       |

Las listas sin significado propio (chips de tipos de negocio, bloques de ejemplo en la escena) alternan los colores en el orden mint, rose, grape, sun, brand, peach, sin repetir dos seguidos.

**Cada puesto o profesional** lleva el color de su lugar en la lista de "Equipo y puestos", en ese mismo orden (`resourceTone()` en `src/lib/resource-tone.ts`): una casilla `size-10 rounded-xl` con sus iniciales, acento 100 de fondo y 700 de texto (peach, 800). Así cada uno conserva su color en todas las pantallas, también en "Día por puesto". En la página de reservas no se usan estos colores: "¿Con quién?" son botones pequeños con el color del negocio en el elegido, como los días del calendario.

### 3.4 Superficies y proporción

- Por pantalla, aproximadamente: **70 % canvas y blanco, 15 % azul noche, 10 % acentos, 5 % melocotón.** En el panel, el azul noche baja a casi cero.
- **Bloques oscuros** (`bg-brand-900`, texto blanco, secundario `brand-200`, énfasis `peach-300`): uno por pantalla como mucho. Sirven para "cómo funciona" y el panel lateral del acceso. Dentro, las tarjetas son `bg-white/5` con `ring-1 ring-white/10`.
- **Bloque de llamada a la acción** (`bg-brand-700`, `rounded-[2rem]`): solo al final de la landing.
- **Manchas difuminadas** (círculos `blur-2xl/3xl` de peach, mint, grape o brand al 25-40 %): solo detrás de la escena, en bloques oscuros y en la llamada final. Nunca detrás de texto que haya que leer ni en el panel.

### 3.5 Modo oscuro

- **Cómo se activa:** `<html data-theme="dark">`. Lo pone un script en `layout.tsx` antes de pintar (sin parpadeo blanco): la elección guardada (`guardahora-theme` en `localStorage`) o, si no hay, la del sistema. El interruptor (`ThemeToggle`, `role="switch"`) está en la cabecera de la landing, en el acceso, abajo en el menú del panel (en móvil, junto a la inicial) y al pie de las páginas del negocio.
- **Mismos nombres, otros valores.** No se escriben colores para el modo oscuro en los componentes: los tokens cambian solos en `globals.css`. Para casos sueltos existe la variante `dark:` (por ejemplo, el subrayado del héroe).
- **Superficies en gris carbón suave** (desde el 2026-12-29; antes, azul marino): `canvas` pasa a `#16171A`, las tarjetas, campos y menús usan `surface` (`#1F2024`) y las líneas `#313338`. El azul y el melocotón del logo quedan solo para los acentos: botón principal, enlaces, foco, estado activo y la pieza del logo. **No uses `bg-white` para una superficie: usa `bg-surface`.** `bg-white/5`, `/10`, `/15` siguen bien dentro de bloques oscuros.
- **Pares de acento:** el fondo `X-100` pasa a un tinte oscuro y el texto `X-700` a un tono claro, así que "casilla 100 + icono 700" e insignias siguen funcionando. Los rellenos 400/500 no cambian.
- **`primary` (`#3450B0`) no cambia:** es el relleno del botón principal y de los bloques con texto blanco. **Para rellenos usa `bg-primary`, no `bg-brand-700`**, porque `brand-700` se aclara en oscuro (es también color de texto y enlaces).
- **Fijos en los dos modos:** `brand-200` y `peach-300` (texto sobre bloques oscuros), el melocotón del logo. `brand-900` pasa en oscuro a carbón elevado (`#27282D`): rellena los bloques oscuros y sigue siendo el texto sobre los rellenos de acento.
- **Logo:** `ProductSymbol` toma los azules claros en oscuro por sí solo; `inverted` los fuerza en los dos modos.
- **Páginas del negocio:** también siguen el modo. El tinte del color del negocio va con `.tenant-tint` (12 % sobre blanco en claro, 24 % sobre `surface` en oscuro).
- **Correos y documentos descargados:** siempre en claro.

## 4. Tipografía

- **Funnel Display 700** para titulares (h1-h3), cifras grandes y números de paso. Interlineado 1,05, espaciado −0,015 em, `text-wrap: balance`.
- **Funnel Sans** para todo lo demás: 17 px, interlineado 1,55. Negrita 600 en etiquetas, botones y nombres; 500 en el menú.
- Cifras que cambian (contadores, horas): `tabular-nums`.
- Se cargan con `next/font` desde nuestro dominio (sin peticiones a Google).

| Uso                          | Clase                                                  |
| ---------------------------- | ------------------------------------------------------ |
| Titular de la landing        | `text-5xl md:text-6xl`                                 |
| Titular de sección (landing) | `text-4xl md:text-5xl`                                 |
| Titular de página (panel)    | `text-3xl` (`PageHeader`)                              |
| Página pública del negocio   | `text-4xl`                                             |
| Título de tarjeta            | `text-xl` (landing) · `text-lg font-semibold` (listas) |
| Entradilla                   | `text-lg text-ink-soft`, máximo `max-w-xl`             |
| Metadatos, ayudas, chips     | `text-sm` · en ilustraciones `text-xs`                 |

Titulares en minúscula de frase. Una palabra clave por titular como mucho lleva énfasis: subrayado melocotón inclinado (`-rotate-1`, `h-[0.38em]`) sobre claro, o `text-peach-300` sobre oscuro.

### Logotipo

- **Símbolo:** una G hecha con las piezas redondeadas de Expancube (palo, barra de arriba, barra de abajo y codo a la derecha). En el sitio de la barra de la G entra la pieza melocotón: la hora guardada. Es un producto propio de la misma familia: mismas piezas y mismos colores, dibujo distinto. Componente `ProductSymbol` (`src/components/brand/logo.tsx`) y favicon `src/app/icon.svg`.
- **Logotipo:** símbolo + nombre del producto (`product.name`, hoy "Guardahora") en Funnel Display 700, `brand-900` (`ProductLogo`). "de Expancube" no va junto al logotipo: va en el pie de página y en los textos legales.
- **Sobre oscuro:** `ProductSymbol inverted` (azules claros; la pieza melocotón no cambia) y texto blanco.
- **No hacer:** cambiar los colores de las piezas, girar el símbolo, quitar la pieza melocotón o ponerle sombra.
- **Una tinta** (sin color): todo `brand-900` y la pieza en blanco con borde.
- Propuestas en `docs/marca/logo-guardahora.html` (la G es la opción A; las de la H, de cuando se llamaba Hueco, en `logo-propuestas.html`). Manual de marca completo, para enseñar: `docs/marca/identidad.html`.

## 5. Forma y profundidad

### 5.1 Radios

| Pieza                                       | Radio                       |
| ------------------------------------------- | --------------------------- |
| Campo de formulario                         | `0.6rem`                    |
| Botón                                       | `0.7rem`                    |
| Elemento del menú, casilla de icono pequeña | `rounded-lg` / `rounded-xl` |
| Tarjeta (`.card`)                           | `1rem` (`rounded-2xl`)      |
| Tarjeta grande, paso, escena                | `rounded-3xl`               |
| Bloque de llamada final                     | `rounded-[2rem]`            |
| Chips, insignias, puntos                    | `rounded-full`              |

### 5.2 Sombras

- Las tarjetas de la app son **planas**: fondo blanco y borde `line`. Sin sombra.
- La sombra es para lo que **flota**: la escena (`0 30px 60px -25px rgb(23 34 79 / .45)`), los avisos y tarjetas flotantes (`0 12px 30px -12px rgb(23 34 79 / .35)`), las muestras de marca (`shadow-xl`). Siempre teñida de azul noche, nunca negra.
- Elemento activo del menú y píldora del héroe: `shadow-sm ring-1 ring-line`.

### 5.3 Casilla de icono

El recurso más repetido: un cuadrado redondeado `bg-X-100 text-X-700` con un icono de trazo de 1,75 a 2 px (`src/components/icons.tsx`).

| Tamaño  | Casilla               | Icono           | Dónde                         |
| ------- | --------------------- | --------------- | ----------------------------- |
| Pequeña | `size-8 rounded-lg`   | `size-[1.1rem]` | Menú del panel                |
| Media   | `size-11 rounded-xl`  | `size-5`        | Cifras del panel              |
| Grande  | `size-12 rounded-2xl` | `size-6`        | Tarjetas de la landing, pasos |

## 6. Composición

- Anchos: landing `max-w-6xl`, panel `max-w-7xl` con menú lateral `w-56`, páginas del negocio `max-w-2xl`, formularios de acceso `max-w-md`.
- Margen lateral `px-6` (panel `px-4 md:px-6`). Secciones de la landing `py-24`.
- Rejillas de tarjetas `gap-4` (pasos `gap-6`), de 1 a 2 y a 3 columnas (`sm:` y `lg:`).
- Acceso: formulario a la izquierda, bloque azul noche con la escena a la derecha (`AuthShell`); en móvil, solo el formulario.
- Cabecera de la landing fija, translúcida (`bg-canvas/85 backdrop-blur`) con borde inferior.

### 6.1 Responsive

Se diseña primero para móvil (375 px) y se comprueba a 375, 768 y 1280 px. Puntos de corte de Tailwind: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.

- **Nada se sale de la pantalla.** Sin scroll horizontal en ninguna página. Los hijos de rejillas y filas flexibles con texto largo llevan `min-w-0`; las direcciones y correos, `truncate` o `break-words`.
- **Panel en móvil y tablet (< `lg`):** arriba, logo y la inicial del negocio, que abre la cuenta (página de reservas y cerrar sesión). Abajo, barra de pestañas fija con los seis apartados (icono y nombre corto; el activo con su casilla de color). El contenido deja sitio con `pb-28`. Desde `lg`, menú lateral (en tablet dejaba al contenido unos 470 px).
- **Agenda por columnas** ("Día por puesto"): desde `md`, una columna por puesto (mínimo 14rem; si no caben, scroll horizontal dentro de la tarjeta). En móvil, un puesto cada vez, elegido con botones encima.
- **Filas de datos** (citas, tramos de horario): en móvil se apilan. La hora y la acción van arriba, el detalle debajo a todo el ancho. Desde `sm` (o `lg` si comparten espacio con el menú lateral), en una fila.
- **Tablas:** solo desde `md`. En móvil, la misma información como lista de tarjetas enlazadas (ver Clientes).
- **Cifras del panel:** tres columnas también en móvil, con el icono encima del número; en fila desde `xl`.
- **Huecos libres** de la página de reserva: rejilla de 3 columnas en móvil y 4 en `sm`; columna con scroll solo desde `lg`, junto al calendario.
- **Botones con texto que sobra en móvil** se quedan en icono con `aria-label` (por ejemplo, "Quitar" en el horario), con 44 px de lado.
- **Titulares:** la puntuación va pegada a su palabra (`whitespace-nowrap` alrededor de la palabra resaltada y la coma).
- **Ilustraciones:** en móvil se quitan los textos que no caben (los bloques de la escena se quedan en color) en lugar de cortarlos con puntos suspensivos.

## 7. Componentes

Las clases base están en `globals.css`; no se reinventan con utilidades sueltas.

- **Botones** (`.btn`, alto mínimo 44 px; `.btn-sm` 36 px solo en barras y filtros):
  - `.btn-primary`: una acción principal por vista. Toma `--tenant` en las páginas del negocio.
  - `.btn-secondary`: blanco con borde `line`; al pasar, borde `brand-300`.
  - `.btn-danger`: blanco con texto rojo, para cancelar o borrar.
  - Con flecha: `ArrowRightIcon` que se desplaza 2 px al pasar (`group-hover:translate-x-0.5`).
- **Tarjeta** (`.card`): contenedor por defecto de listas, formularios y cifras. En la landing puede subir 4 px al pasar (`hover:-translate-y-1`); en el panel no se mueve.
- **Campo** (`Field` + `.input`, `.label`, `.hint`, `.field-error`): etiqueta encima, ayuda debajo, error en rojo con `aria-invalid`. Nunca el texto de ejemplo en lugar de la etiqueta.
- **Mensaje de formulario** (`FormMessage`): caja `rounded-lg` con fondo rojo o verde muy claro.
- **Insignia** (`.badge`): por defecto `brand-50 / brand-700` (recuentos de citas). Estados: `.badge-success` (mint: confirmada, próxima, visible), `.badge-danger` (rose: no vino, ausencias; lo que pide atención), `.badge-muted` (neutra: realizada, cancelada, oculto). La palabra dice el estado; el color lo apoya. Son los únicos acentos permitidos en las páginas del negocio. Etiquetas de cliente: `.badge-tag` (grape, el color de Clientes).
- **Pestañas de filtro**: fila de `.btn-sm` que puede pasar a dos líneas; la activa es `btn-primary` con `aria-current="page"`.
- **Menú desplegable** (cuenta en móvil y tablet): `DismissableDetails`, un `<details>` con tarjeta flotante y sombra azul noche que se cierra al tocar fuera, con Escape y al cambiar de página.
- **Cifra del panel**: `.card` con casilla de icono, número en Funnel Display `text-3xl tabular-nums` y etiqueta `text-sm text-ink-soft`.
- **Bloque destacado del panel**: el enlace "Tu página de reservas" en `bg-brand-700` blanco, uno por pantalla.
- **Estado vacío**: tarjeta centrada con una frase que diga qué falta y, si se puede, el botón para hacerlo.
- **Píldora de estado** (héroe): blanca, `ring-1 ring-line`, con punto mint que late (`scene-pulse`).

## 8. Movimiento

### 8.1 Tokens

| Token                                          | Uso                                                            |
| ---------------------------------------------- | -------------------------------------------------------------- |
| `animate-enter` (0,7 s, sube 14 px y aparece)  | Entrada del héroe, escalonada de 0,08 s en 0,08 s              |
| `animate-float` / `float-slow` (6-8 s)         | Tarjetas de ejemplo flotando, con retrasos negativos distintos |
| `animate-marquee` (40 s)                       | Cinta de tipos de negocio; se para al pasar el ratón           |
| `.scene-*` (bucle de 9 s)                      | Escena de la agenda: cursor, clic, cita, aviso, contador       |
| `scene-pulse` (2 s)                            | Punto "en directo"                                             |
| `animate-pop` (0,5 s, crece y se pasa un poco) | Marca de "Reserva confirmada" o "Hora cambiada", una vez       |

### 8.2 Reglas

- **Microinteracciones en hover**, 150-200 ms: tarjeta sube 4 px, casilla de icono gira 6° (landing) o crece 10 % (menú), flecha avanza 2 px, borde cambia de color. Nada más grande.
- **Bucles solo en la landing y el acceso.** En el panel y en las páginas del negocio no hay nada que se mueva solo, salvo el punto "en directo" si hace falta (en las páginas del negocio, `tenant-live` junto a "Próximo hueco").
- **Páginas del negocio:** entrada escalonada una sola vez (`animate-enter`): la franja, las tarjetas de servicio de 0,06 s en 0,06 s y las horas libres de 0,03 s en 0,03 s (máximo 12 pasos). Al tocar, lo que se pulsa se hunde un poco (`active:scale-95`).
- Una sola escena animada por pantalla.
- Se anima `transform` y `opacity`; nunca tamaño o posición de maquetación.
- Las curvas de entrada usan `cubic-bezier(0.2, 0.7, 0.2, 1)`; los "saltos" de la escena pueden pasarse un poco (`…, 1.3)`).
- **Movimiento reducido es obligatorio:** con `prefers-reduced-motion` todo se para y la escena muestra su estado final (cita reservada y aviso visibles). Cualquier animación nueva añade su caso en el bloque `@media (prefers-reduced-motion: reduce)`.
- Todo lo decorativo que se mueve lleva `aria-hidden="true"`.

## 9. Páginas del negocio

- El negocio elige su color (`brand_color`). `TenantTheme` lo pone en `--tenant` y calcula `--tenant-text` (blanco o casi negro) con `textOnBrand()`, para que el botón siempre se lea.
  _Decisión de Javier del 2026-12-29: las páginas de reserva tienen que ser más llamativas, y casi siempre se abren desde un móvil._

- **Franja de cabecera** (`.tenant-hero`): el color del negocio a todo lo ancho, con esquinas inferiores redondeadas, un degradado hacia `--tenant-shade` y dos círculos decorativos del color del texto al 7-10 % (`aria-hidden`). `--tenant-shade` lo calcula `TenantTheme`: hacia negro si el texto es blanco, hacia blanco si es oscuro, así el degradado nunca baja el contraste del texto.
- **Datos en la franja** (`.tenant-chip`): duración, precio y dirección, y en la portada del negocio "Confirmación al momento" y "Sin pagar ahora". Solo cosas que son ciertas para cualquier negocio.
- **Contenido montado sobre la franja:** la primera tarjeta sube 32-40 px sobre ella. En la reserva va primero la barra de pasos (1 Día y hora, 2 Tus datos).
- **Servicios:** tarjeta con título, precio en `tenant-tint`, duración, "Próximo hueco: hoy, 18:30" (mira 14 días y llega después, con `Suspense`) y flecha en un círculo del color del negocio.
- **Calendario:** en el mes actual empieza en la semana de hoy. Días con huecos en `tenant-tint` con un punto; el elegido, `.tenant-picked` (color del negocio con sombra suave). Horas en botones de 48 px agrupadas en Mañana (antes de las 14:00), Tarde (hasta las 21:00) y Noche.
- **"¿Con quién?":** fichas con la inicial en un círculo, en fila que se desliza en el móvil.
- **Hora elegida:** tarjeta del color del negocio con la hora en grande, la fecha, con quién y "Cambiar hora". La franja se acorta (sin descripción ni dirección) para que el formulario quede cerca.
- `--tenant` va en: la franja, el botón principal, los días y horas elegidos, los puntos de los días libres, el borde al pasar por un servicio y las flechas. El resto, neutros de Guardahora (`canvas`, `surface`, `ink`, `line`). Sin acentos de categoría de Guardahora.
- **Nunca texto en `--tenant` sobre blanco**: no sabemos si su color tiene contraste. Para texto de color, `--tenant` como fondo con `--tenant-text` encima.
- Logo del negocio o inicial en una casilla con su color (`TenantMark`). Firma discreta "Reservas con Guardahora" al pie (`PoweredBy`); sus enlaces abren otra pestaña, porque la página puede ir dentro de la web del negocio.
- **Todas las páginas del cliente usan la misma franja** (`TenantBand`): la del negocio, la del servicio, la de la cita y la de cambiar la hora. Las horas se agrupan igual en todas (`partsOfDay`).
- **Cita (`/reserva/[id]`):** en la franja, una marca en un círculo (verde si está confirmada, roja si se canceló; `animate-pop` solo al llegar de reservar o cambiar) y el estado. Debajo, un "billete": servicio, la hora en grande, la fecha, y tras una línea discontinua quién atiende, dónde y a nombre de quién. Las acciones en otra tarjeta: "Añadir a mi calendario" (principal), "Cambiar la hora" y cancelar.
- **Cambiar la hora:** la hora actual en la franja; días en fichas (día de la semana y número) que se deslizan en el móvil, horas por partes del día y la hora nueva en `tenant-tint` antes de confirmar.

## 10. Accesibilidad (mínimos)

- Texto normal 4,5:1 y texto grande o elementos de interfaz 3:1 (WCAG 2.1 AA; la Ley Europea de Accesibilidad aplica a este tipo de servicio). Pares comprobados:

| Par                                                            | Contraste                         |
| -------------------------------------------------------------- | --------------------------------- |
| `ink` sobre blanco / canvas                                    | 15,2 / 14,4                       |
| `ink-soft` sobre blanco / canvas                               | 9,0 / 8,5                         |
| blanco sobre `brand-700`                                       | 7,2                               |
| `brand-200` sobre `brand-900`                                  | 10,6                              |
| `peach-300` sobre `brand-900`                                  | 9,3                               |
| `brand-900` sobre `peach-400` / `sun-400` / `mint-500`         | 7,7 / 9,7 / 6,1                   |
| acento 700 sobre su 100 (mint, sun, grape, rose, peach, brand) | 4,7 · 5,0 · 5,6 · 5,1 · 6,4 · 6,0 |
| `focus` sobre canvas / `brand-900`                             | 4,2 / 3,5                         |

_Calculado con la fórmula de luminancia relativa de WCAG 2.1 el 2026-12-19._

Modo oscuro en gris carbón (calculado igual el 2026-12-29):

| Par                                                     | Contraste                   |
| ------------------------------------------------------- | --------------------------- |
| `ink` sobre `canvas` / `surface`                        | 15,2 / 13,8                 |
| `ink-soft` sobre `canvas` / `surface`                   | 7,9 / 7,2                   |
| blanco sobre `primary`                                  | 7,2                         |
| `brand-700` (claro) sobre `brand-100` / `surface`       | 7,6 / 8,7                   |
| acento 700 sobre su 100 (mint, sun, grape, rose, peach) | 8,5 · 9,5 · 7,5 · 7,8 · 8,8 |
| `danger` / `success` sobre `surface`                    | 7,1 / 8,3                   |
| `focus` (`#FFA078`) sobre `canvas` / `brand-900`        | 9,0 / 7,4                   |

- Foco visible siempre: anillo de 3 px `focus` con separación de 3 px. No se quita nunca.
- Objetivos táctiles de 44 px como mínimo (salvo `.btn-sm` en barras de escritorio).
- El color nunca es la única pista: los estados llevan texto ("Confirmada", "Cancelada") y los errores, mensaje.
- Idioma `es`, jerarquía de titulares sin saltos, `aria-current` en navegación y filtros.

## 11. Qué no hacemos

- Degradados de color en superficies, texto con degradado o brillos.
- Sombras negras o en tarjetas normales del panel.
- Fotos de stock e ilustraciones de personas. La ilustración de Guardahora es la propia interfaz (agenda, avisos, tarjetas de servicio).
- Emojis como iconos. Los iconos salen de `icons.tsx`.
- Colores fuera de los tokens. Si hace falta uno nuevo, se añade a `@theme` y a esta guía.

## 12. Lista para una pantalla nueva

1. ¿Territorio Guardahora o Negocio? Aplica su paleta.
2. Usa `PageHeader`, `.card`, `.btn`, `Field`; no estilos sueltos que repitan lo que ya existe.
3. Si la pantalla tiene sección propia, usa el color de la tabla 3.3 en su icono.
4. Una acción principal y, como mucho, un bloque oscuro o destacado.
5. Comprueba contraste, foco con teclado, movimiento reducido y las tres anchuras (375, 768 y 1280 px) sin scroll horizontal.
6. Mírala también en modo oscuro: superficies con `bg-surface`, rellenos con `bg-primary` y nada con colores escritos a mano.

## Cambios hechos al escribir la guía (2026-12-19)

- `sun-700` de `#9A6B00` a `#8A5F00` y `rose-700` de `#C4314D` a `#B42A45`: sobre su fondo claro daban 4,2 y 4,4:1 y no llegaban al 4,5:1 de texto pequeño (chips de la landing).
- Nuevo token `focus` (`#C2592B`): el anillo usaba `peach-600`, que sobre canvas da 2,9:1 y no llega al 3:1 de los elementos de interfaz.
- Número del paso 2 de la landing: texto `brand-900` en lugar de blanco sobre `mint-500` (2,5:1 → 6,1:1).

## Repaso de pantallas (2026-12-19)

Revisadas las 16 pantallas a 375, 768 y 1280 px con datos de prueba. Corregido:

- **Panel en móvil:** el menú horizontal se cortaba ("Horari…") y la cuenta ocupaba media pantalla antes del contenido. Ahora, barra de pestañas abajo y cuenta tras la inicial.
- **Servicios:** en móvil la página se salía 200 px por la derecha (direcciones largas sin `min-w-0`). Además, las tarjetas se movían al pasar el ratón y la insignia "Oculto" usaba colores sueltos.
- **Citas:** columnas apretadas en móvil (nombre y correo partidos en 4 líneas). Ahora se apilan. Cifras en 3 columnas en lugar de 3 tarjetas a todo el ancho. Se quita el enlace a la página pública repetido en la cabecera.
- **Horario:** en móvil cada tramo ocupaba tres líneas y en tablet se salía 27 px. Ahora, un tramo por línea con botón de quitar en icono.
- **Clientes:** la tabla de 5 columnas obligaba a desplazar en móvil. Ahora, lista de tarjetas en móvil; tabla desde `md`. Estados del historial como insignias.
- **Reserva (cliente):** los huecos libres eran una columna con scroll dentro de la página. Ahora, rejilla de 3. La zona horaria ya no parte la etiqueta.
- **Gestión de la cita:** insignias de estado con tokens (antes, colores sueltos) y el "cancelar la cita" con objetivo táctil de 44 px.
- **Landing:** la coma de "solos," quedaba sola al principio de línea en móvil. En la escena, los textos cortados ("Fisi…") se quitan en móvil. El 🔔 pasa a icono y el ✓ del aviso pasa a azul noche sobre mint (contraste).
- **Mensajes de formulario:** con tokens (`rose-100` / `mint-100`).

Los enlaces dentro de una frase (por ejemplo "Créala gratis") se quedan del tamaño del texto: WCAG los exime del tamaño mínimo.

Después, con el visto bueno de Javier: la barra de pestañas se mantiene hasta `lg` (tablet incluida) y el menú de cuenta se cierra al tocar fuera, con Escape y al navegar.
