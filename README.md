# PRUEBA BEAT

Plugin de Figma para consultar propiedades de componentes y documentar sus medidas visuales.

## Flujo de uso

1. Selecciona un componente, una instancia o un conjunto de variantes.
2. En **Propiedades**, revisa las dimensiones, variantes y propiedades expuestas. Usa **Crear ficha en el lienzo** para generar una documentación visual.
3. En **Espaciado**, selecciona un componente, activa las medidas deseadas y pulsa **Documentar medidas de la selección**. Seleccionar otro elemento no crea guías nuevas; las capas ya guardadas permanecen en el lienzo.
4. Consulta los componentes documentados en **Documentadas en el lienzo**. Al desactivar una opción, esa categoría se quita de las mediciones guardadas.

## Medidas disponibles

- Ancho y alto del elemento seleccionado.
- Padding de Auto Layout del componente y de sus contenedores internos.
- Separación entre elementos directos y entre elementos de contenedores anidados.
- En contenedores sin Auto Layout, separaciones calculadas a partir de la geometría visible.

Las guías usan colores distintos para dimensiones, padding exterior e interno, y separaciones directas e internas. Las etiquetas se colocan fuera del área seleccionada.

## Precisión y comportamiento

- El padding procede de las propiedades de Auto Layout de Figma.
- Las separaciones geométricas en contenedores libres describen distancias visibles; no representan tokens ni valores declarados de Auto Layout.
- Las mediciones se dibujan en capas independientes para no cambiar la estructura del componente.
- Las guías se actualizan cuando cambia la geometría del componente documentado o cuando activas o desactivas una opción de medición.
- Cada capa conserva el ID de su componente de origen. Al abrir el plugin, las mediciones guardadas se resincronizan con la posición actual del componente.
- Revisa manualmente rotaciones complejas, solapamientos y formas no ortogonales.

## Instalación en Figma

1. Abre **Plugins → Development → Import plugin from manifest**.
2. Selecciona `manifest.json`.
3. Ejecuta **PRUEBA BEAT**.

## Archivos principales

- `manifest.json`: configuración del plugin.
- `src/code.js`: inspección de propiedades y generación de mediciones.
- `src/ui.html`: interfaz del plugin.
