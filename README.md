# DocBeat — V9.4

Plugin de Figma que combina documentación de propiedades de componentes y medición visual de espaciados.

## Medición automática por selección\n\n- Al seleccionar un único frame, componente, Component Set o instancia, DocBeat crea automáticamente un overlay de medidas en el lienzo.\n- Al cambiar la selección, reemplaza el overlay automático anterior para evitar duplicados.\n- Las opciones de dimensiones, padding y gaps se sincronizan desde la pestaña Spacing.\n- La medición automática puede desactivarse; el botón «Actualizar mediciones» conserva la generación manual.\n- Las anotaciones automáticas se distinguen por el prefijo `DocBeat · Auto spacing —` y se pueden eliminar desde la lista de mediciones.\n\n## Mejoras V9.4 de visualización de medidas

- Resalta cada región de gap con una banda de fondo translúcida (18 %), usando el color correspondiente al gap directo o interno.
- Resalta las cuatro áreas de padding con un fondo translúcido (16 %) sin ocultar el contenido ni las cotas.
- Mantiene las líneas y etiquetas de medición por encima de los fondos para conservar el contraste.
- Consulta las variables vinculadas a `itemSpacing`, `paddingTop/Right/Bottom/Left` y dimensiones cuando Figma expone esos bindings.
- Si existe una variable vinculada, muestra su nombre como token junto al valor medido; si no existe, muestra únicamente el valor en px.
- Mantiene la visualización de dimensiones, padding y gaps con sus colores establecidos.

## Mejoras V9.1 de visualización de medidas

- Amplía el área del overlay para que las etiquetas de cotas queden fuera del componente sin recortarse.
- Separa las cotas de ancho y alto y las identifica explícitamente en píxeles.
- Ancla las mediciones de padding a los límites reales del contenedor y del área de contenido.
- Ubica las etiquetas de padding izquierdo y derecho fuera del tramo medido para evitar cubrir el contenido.
- Diferencia el padding exterior del componente en azul `#1A77D0` y el padding interior de contenedores anidados en verde `#19880E`.
- Expresa padding y gaps en píxeles y conserva los colores de gaps directos `#D620A7` e internos `#8B58E6`.

## Mejoras V7 de visualización de medidas

- Redibuja las cotas de padding como segmentos con extremos marcados entre el borde exterior y el límite real del área de contenido.
- Coloca las etiquetas junto a las líneas de medición y fuera del contenido cuando es posible, siguiendo la lectura visual de DesignDoc.
- Distingue claramente las cuatro direcciones de padding (top, right, bottom y left).
- Sitúa las etiquetas de gaps directos e internos según la posición de cada medición para reducir superposiciones con el contenido.
- Mantiene los colores de medición: padding exterior `#1A77D0` y padding interior `#19880E`, gaps directos `#D620A7` y gaps internos `#8B58E6`.

## Mejoras V5 de interfaz

- Reorganiza la navegación principal en dos pestañas: **Properties** y **Spacing**.
- Integra la lista de anotaciones dentro de **Spacing**, evitando una tercera pestaña independiente.
- Mantiene las secciones de propiedades y mediciones separadas y accesibles sin reiniciar el plugin.

## Mejoras V4 de medición

- Corrige el redondeo numérico que impedía calcular correctamente las medidas.
- Corrige el mensaje de selección para actualizar el panel Measure al cambiar de nodo.
- Calcula separaciones a partir de los límites geométricos visibles de los nodos, no de una aproximación basada solo en `itemSpacing`.
- Mide gaps directos de Auto Layout y separaciones geométricas de vecinos en contenedores sin Auto Layout.
- Detecta gaps de Auto Layout anidados, también dentro de grupos.
- Omite hijos ocultos, transparentes y posicionados de forma absoluta en los cálculos de flujo.
- Dibuja las líneas entre los límites reales de los elementos y sus etiquetas con colores diferenciados:
  - Gap directo: `#D620A7`
  - Padding: `#1A77D0`
  - Gap interno: `#8B58E6`
- Mantiene seleccionado el componente original después de generar el overlay.
- Crea las anotaciones en un frame independiente de nivel de página para no alterar el Auto Layout ni la estructura del componente documentado.

## Instalación

1. Descomprime el ZIP.
2. En Figma abre **Plugins → Development → Import plugin from manifest**.
3. Selecciona `manifest.json` de esta carpeta.
4. Ejecuta **DocBeat**.
5. Selecciona un componente, frame o instancia y abre la pestaña **Spacing**.
6. Activa las mediciones deseadas y pulsa **Measure node**.

## Notas de precisión

- El padding se obtiene de las propiedades nativas de Auto Layout de Figma.
- En contenedores sin Auto Layout, las separaciones se calculan geométricamente entre vecinos visibles y se representan como gaps visuales, no como tokens ni valores declarados de Auto Layout.
- Las transformaciones/rotaciones complejas, layouts con solapamientos y geometrías no ortogonales deben validarse visualmente en el archivo de diseño.
- La generación crea un frame overlay independiente; no modifica los nodos fuente.

## Estructura

- `manifest.json`: configuración del plugin.
- `src/code.js`: extracción de propiedades, medición y creación de anotaciones.
- `src/ui.html`: interfaz del plugin.
- `assets/docbeat-icon.png` y `assets/icon.png`: icono genérico de DocBeat (128 × 128 px).

## Identidad visual

El nombre del plugin y el icono están actualizados a **DocBeat**. El icono se incluye como recurso del proyecto y también se muestra en la cabecera de la interfaz. No se agrega una propiedad `icon` al `manifest.json`, porque Figma la rechaza en los manifiestos locales de desarrollo.


## v9.7 — Corrección de colores de padding
- Padding exterior (Component padding): azul `#1A77D0`.
- Padding interior (Nested container padding): verde `#19880E`.
- Actualizados los colores de las anotaciones, las miniaturas de selección y la leyenda para mantener correspondencia visual.


## v9.7
- Removed the manual “Actualizar mediciones” action; spacing annotations are generated automatically when selecting a node and refreshed when measurement tiles change.
- Reworked measurement types into fully clickable tile cards.
- Split “Children” (direct child gaps) and “Spacing” (nested/internal gaps) into separate selectable tiles.


## v10.0 — Measurement mark accessibility
- Measurement labels are appended after their corresponding marks in the layer order and positioned at the terminal endpoint.
- Measurement mark lines use a dashed stroke for clearer distinction from component geometry.


## v10.1 — Measurement rendering refinement

- Dashed styling is now applied to a single vector centerline for each measurement, rather than the outline of a thin rectangle.
- Translucent spacing highlights remain solid and unobstructed; the dashed pattern no longer creates a double-edge artifact.
- Measurement labels are grouped in a dedicated rounded frame with consistent padding, higher legibility, and a stable foreground layer.
- Endpoint ticks and label offsets are refined to reduce visual collisions.
- The inner-content boundary uses a subtle solid guide; dashed styling is reserved for measurement marks.


## v10.2 — Definición y extracción de padding

- **Outer padding** mide exclusivamente el padding Auto Layout del componente/frame seleccionado.
- **Inner padding** mide el padding de contenedores Auto Layout anidados dentro del componente seleccionado.
- Se evita duplicar la medición del padding raíz en ambas opciones.
- La leyenda y las tarjetas de Measurement types describen explícitamente cada alcance.


## v10.3 — Nombres de acciones de padding

- **Component padding** reemplaza “Outer padding”: identifica exclusivamente el padding Auto Layout propio del componente o frame seleccionado.
- **Nested container padding** reemplaza “Inner padding”: identifica el padding Auto Layout de los contenedores internos que organizan los elementos del componente.
- Se actualizaron las tarjetas seleccionables, sus descripciones accesibles, el resumen, la leyenda y las etiquetas dibujadas sobre el lienzo.
- Se mantienen los identificadores internos de las opciones (`outerPadding` e `innerPadding`) para conservar la compatibilidad con la lógica de medición y las preferencias existentes.


## v10.5 — Selección segura de Measurement labels

- Evita que seleccionar un `Measurement label`, `Measurement mark` u otro elemento dentro del overlay se interprete como una nueva selección de componente.
- Conserva visibles todas las mediciones al seleccionar etiquetas o marcas en el lienzo.
- Impide que el proceso de medición automática elimine y regenere el overlay usando una anotación como origen.
- Las mediciones siguen actualizándose al seleccionar un componente real y al modificar su geometría.
