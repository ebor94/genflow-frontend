# Gráficas del reporte de ventas de Prenecesidad — diseño

Fecha: 2026-12-11. Rama `feat/graficas-ventas` de GenFlow (crm-frontend), desde main f4c94a0.

## Para qué

La pestaña Ventas de Reportes de Prenecesidad (publicada el 2026-12-11) muestra filtros, tarjetas de totales, Resumen y Detalle. Para presentar las ventas hace falta verlas de un vistazo: cómo se reparten en el tiempo y entre los grupos, y cuánto suma a la meta. Este cambio agrega dos gráficas estilo tablero que obedecen los filtros.

## Decisiones del usuario

- Dos gráficas: ventas en el tiempo y barras de la agrupación elegida en "Agrupar por". Sin panel fijo por dimensión ni barra de composición.
- Las dos miden pesos, partidos en "Suma a la meta" y "No suma a la meta". El número de ventas sale en el cuadrito de cada columna o barra.
- Clic en una barra de la agrupación pone el filtro de esa barra. La gráfica en el tiempo no filtra. El filtro se quita desde su selector, como siempre.
- Basta verlas en pantalla. El Excel no cambia y no hay descarga de imagen.
- Se dibujan con piezas propias (HTML y Tailwind), sin librería de gráficas.

## Dónde

- Solo GenFlow. El servidor, sus rutas y el Excel no cambian.
- En `ReporteVentas.vue`, entre las tarjetas de totales y el título "Resumen", dentro del mismo bloque que solo se muestra cuando hay ventas que pasan los filtros. Desde `lg` van lado a lado (dos columnas iguales); más angosto, una debajo de la otra.
- Cada gráfica va en una tarjeta blanca con borde, como la tabla del Resumen.

## Colores

- Suma a la meta: `#00875c` (verde de la marca, primary-500).
- No suma a la meta: `#257de0` (azul).
- El par pasa el validador de paletas en modo claro: banda de luminosidad, croma, separación para daltonismo (ΔE 20,7), visión normal (ΔE 21,7) y contraste ≥ 3:1 sobre blanco. GenFlow no tiene modo oscuro.
- Los textos (nombres, cifras, ejes, leyenda) van en los colores de texto de GenFlow (`text1`, `text2`, `text3`), nunca en el color de la serie. Los colores de estado (`sage`, `warning`, `danger`) no se usan en las gráficas.
- Cada gráfica tiene leyenda con las dos series. Entre los dos tramos de una columna o barra hay 2 px de separación (solo cuando los dos son mayores que 0). Los extremos de datos son redondeados de 4 px. Ejes y líneas guía son finos y grises, nunca punteados.

## Gráfica en el tiempo

- Título según la escala: "Ventas por día", "Ventas por semana" o "Ventas por mes".
- La escala sale del rango con que se pidieron los datos que se están mostrando (no del que esté escrito en los campos mientras carga otro). Días del rango, contando los dos extremos:
  - hasta 31 → una columna por día;
  - de 32 a 92 → una por semana, de lunes a domingo; la primera y la última se cortan en los bordes del rango;
  - más de 92 → una por mes; el primero y el último se cortan en los bordes del rango.
- Hay columna para cada periodo del rango, tenga o no ventas. Un periodo sin ventas queda vacío.
- Cada columna apila lo que suma a la meta abajo y lo que no suma encima. Su altura es proporcional al total del periodo respecto al tope del eje.
- Eje vertical a la izquierda con tres marcas: 0, la mitad del tope y el tope, en pesos abreviados (ver Cálculos). Sin datos (tope 0), una sola marca "$ 0".
- Fechas bajo el eje: a lo sumo 5, la primera columna y luego cada `ceil(n / 5)` columnas. Texto: día y semana "3 dic" (inicio del periodo), mes "dic 2026".
- Cuadrito: al pasar el mouse sobre la franja de una columna (toda su altura, no solo la barra) o al recorrerla con el teclado. Muestra el título del periodo y, en pesos completos (`fmtCOP`): Suma a la meta, No suma, Total; y "N ventas" ("1 venta" en singular). La columna activa se marca con un contorno.
- Teclado: la gráfica es un solo punto de Tab. Al entrar se activa la primera columna (o la última que estuvo activa); flecha derecha e izquierda pasan a la siguiente y la anterior; Inicio y Fin van a la primera y la última; Escape quita el cuadrito. Lo que dice el cuadrito se anuncia a los lectores de pantalla.
- Botón "Ver tabla" / "Ocultar tabla": muestra los mismos números en una tabla con columnas Periodo (título del periodo), Ventas, Suma a la meta, No suma y Total.
- Obedece todos los filtros. Con categoría o producto cuenta solo el valor de esos productos, como las tarjetas. La suma de las columnas da el Total de las tarjetas.

## Gráfica por la agrupación

- Título "Por " más la agrupación en minúscula: "Por fuente", "Por asesor", "Por grupo", "Por punto", "Por categoría", "Por producto", "Por canal", "Por origen", "Por mes".
- Las filas salen de las mismas filas del Resumen (`resumen(filtradas, agruparPor)`), así que sus cifras son las de la tabla.
- Orden:
  - por mes: de enero a diciembre (clave AAAA-MM), todos los meses, sin juntar;
  - por lo demás: total de mayor a menor y, en empate, por nombre de la A a la Z. Las filas "Sin …" compiten por su total como cualquier otra (a diferencia de la tabla, que las deja al final), para que un "Sin fuente" grande no quede escondido en "Otros".
- Si hay 11 grupos o menos salen todos. Si hay más, salen los 10 primeros y una fila "Otros" con la suma del resto. Su nombre según la agrupación: "Otras fuentes", "Otros asesores", "Otros grupos", "Otros puntos", "Otras categorías", "Otros productos", "Otros canales", "Otros orígenes", seguido del número de grupos entre paréntesis: "Otros asesores (12)". Va partida en los dos colores como las demás.
- Cada fila: el nombre (recortado con "…" si no cabe; completo en el cuadrito), la barra y el total en pesos abreviados. La barra más larga es la fila de mayor total (incluida "Otros"); las demás se miden contra ella. Una fila en $0 no tiene barra.
- Cuadrito al pasar el mouse o con el foco: nombre, Suma a la meta, No suma, Total (en `fmtCOP`), "N ventas" o, por categoría o producto, "N unidades" (singular con 1), y "X % del total" (entero; se omite si el total general es 0).
- Clic: cada fila filtrable es un botón con nombre accesible "Filtrar por {Agrupación}: {nombre}" (p. ej. "Filtrar por Fuente: Referido"). Al hacer clic (o Enter / Espacio) avisa la clave de su grupo y `ReporteVentas` pone `filtros[agruparPor] = clave`. Con eso cambian tarjetas, las dos gráficas, Resumen, Detalle y lo que baja en Excel.
- No filtran: las filas de Mes (no hay filtro por mes) y la fila "Otros". Se ven igual, no son botones, pero se pueden alcanzar con Tab para ver su cuadrito.
- Debajo, solo si hay filas filtrables: "Clic en una barra para filtrar".
- Por categoría o producto una venta con productos de varias categorías aporta a varias barras, como en el Resumen; la suma de las barras sigue dando el Total.

## Cálculos (`src/utils/graficaVentas.js`, nuevo)

Funciones puras, solo para la pantalla. Van aparte de `src/utils/reporteVentas.js` porque las reglas de ese archivo tienen copia en el servidor para el Excel; estas no. Usan `valoresDe` y `nombreMes` de `reporteVentas.js`, `fmtCOP` de `utils/format.js` y `dayjs` en español. Las fechas se manejan como días de calendario AAAA-MM-DD, sin horas ni zona horaria.

- `escalaDe(desde, hasta)` → `'dia' | 'semana' | 'mes'` con los límites de arriba (31 → día; 32 y 92 → semana; 93 → mes).
- `serieTiempo(ventas, desde, hasta)` → `{ escala, periodos }`. Cada periodo: `{ clave, desde, hasta, eje, titulo, ventas, meta, fuera_meta, total }`.
  - `clave`: día AAAA-MM-DD; semana, la fecha de inicio del periodo (lunes, o `desde` si la primera semana está cortada); mes AAAA-MM.
  - `desde` y `hasta`: los días que cubre, ya cortados al rango.
  - `eje`: "3 dic" para día y semana; "dic 2026" para mes.
  - `titulo`: día "jueves 3 dic 2026"; semana "1 al 7 dic 2026", o con el año en los dos lados si cruza de año ("29 dic 2025 al 4 ene 2026"); mes completo `nombreMes` ("diciembre 2026"); mes cortado, como una semana ("11 al 31 dic 2026").
  - `ventas`: cuántas ventas caen en el periodo; `meta`, `fuera_meta`, `total`: suma de `valoresDe(v.items)` de esas ventas.
  - Una venta con fecha fuera del rango no cuenta en ningún periodo (el servidor solo trae ventas del rango).
- `barrasDe(filas, agruparPor, tope = 10)` → `{ barras, otros }`.
  - `barras`: filas del Resumen en el orden de arriba, cada una con `filtrable` (falso por mes).
  - `otros`: `null`, o `{ nombre, grupos, cantidad, meta, fuera_meta, total, porcentaje }` con la suma de las filas que no entran; `porcentaje` entero sobre el total general, `null` si es 0.
- `marcasEje(max)` → `{ tope, marcas }`. `paso` es el menor valor de la forma {1; 2; 2,5; 5} × 10^k, con k entero ≥ 0, tal que `2 × paso ≥ max`; `tope = 2 × paso`; `marcas = [0, paso, tope]`. Con `max = 0`: `{ tope: 0, marcas: [0] }`.
- `pesosCortos(n)`: la unidad se elige después de redondear.
  - desde 1.000.000: millones con un decimal y sin ",0" — "$ 1,2 M", "$ 40 M";
  - desde 1.000: miles enteros — "$ 850 mil"; 999.600 da "$ 1 M", no "$ 1.000 mil";
  - menos de 1.000: `fmtCOP(n)`.
  - El prefijo "$ " es el mismo que produce `fmtCOP`.

## Componentes

- `src/components/reportes/GraficaVentasTiempo.vue`: recibe `serie` (`{ escala, periodos }`). Dibuja título, leyenda, eje, columnas, fechas, cuadrito, manejo con teclado y "Ver tabla".
- `src/components/reportes/GraficaVentasGrupos.vue`: recibe `barras`, `otros` y `agruparPor`. Dibuja título, leyenda, filas, cuadrito y la nota de clic. Emite `filtrar` con la clave del grupo.
- `ReporteVentas.vue`:
  - guarda junto con los datos el rango con que se pidieron;
  - calcula `serieTiempo(filtradas, desde, hasta)` y `barrasDe(resumen(filtradas, agruparPor), agruparPor)`;
  - pone las dos gráficas en una grilla `lg:grid-cols-2` entre las tarjetas y "Resumen";
  - con `filtrar(clave)` asigna `filtros[agruparPor] = clave`.

## Casos raros

- Todo en $0: columnas y barras sin altura ni ancho, eje "$ 0", sin dividir por cero.
- Un solo periodo o un solo grupo (por ejemplo, después de un clic): se dibuja igual.
- Celular: con 31 días las columnas quedan delgadas pero caben; solo van las fechas de la regla de 5.
- Cargando, error, "No hay ventas en este rango" y "Ninguna venta coincide con los filtros": como hoy; las gráficas no aparecen en esos estados.

## Pruebas

- `graficaVentas.spec.js`:
  - `escalaDe`: 31 → día, 32 → semana, 92 → semana, 93 → mes.
  - Semanas de lunes a domingo, cortadas en los bordes; meses cortados; periodos vacíos; títulos y ejes, incluido el cruce de año.
  - La suma de `total` de los periodos es igual a `totales(ventas).total`.
  - `barrasDe`: orden por total con desempate por nombre; "Sin …" compite por su total; 11 filas salen todas; 12 dan 10 + "Otros (2)" con las sumas y el porcentaje; nombres de "Otros" por agrupación; mes en orden de calendario, sin "Otros" y sin filtrar.
  - `marcasEje` (0 → [0]; 1 → tope 2; 37.000.000 y 40.000.000 → [0, 20 M, 40 M]; 41.000.000 → [0, 25 M, 50 M]) y `pesosCortos` (0, 500, 850.000, 999.600, 1.200.000, 40.000.000).
- `GraficaVentasTiempo.spec.js`: número de columnas; alturas proporcionales al tope; tramo de meta abajo; cuadrito con el mouse y con el foco; flechas, Inicio, Fin y Escape; "Ver tabla" con las filas de los periodos.
- `GraficaVentasGrupos.spec.js`: número de filas y fila "Otros"; anchos proporcionales a la mayor; clic y Enter emiten `filtrar` con la clave; mes y "Otros" no emiten; nombre accesible; nota de clic solo cuando hay filas filtrables.
- `ReporteVentas.spec.js`: las gráficas aparecen con ventas y no sin ellas; clic en una barra cambia el selector del filtro y las tarjetas; cambiar un filtro cambia las gráficas.
- A ojo, antes de publicar: la pestaña en el navegador con datos de prueba, en ancho de escritorio y de celular, revisando que las etiquetas no se monten ni se corten.

## Publicación

Solo GenFlow: mezclar en main, subir y publicar con `publicar-genflow.sh` (respaldo antes y comparación de paridad después). No hay despliegue del servidor ni SQL.

## Fuera de alcance

- Gráficas en el Excel o descarga como imagen.
- Panel fijo por dimensión y barra de composición de la meta.
- Filtro por mes y quitar el filtro desde la gráfica.
- Meta o presupuesto dibujados en la gráfica.
- Modo oscuro (GenFlow no lo tiene).
