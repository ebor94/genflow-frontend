# Reporte de ventas de Prenecesidad — diseño

Fecha: 2026-12-11. Pedido 3 de 3 del 2026-12-10 (antes: presupuesto sin CYM ni Póliza integral, y reporte de salas de velación).

## Para qué

Los jefes de Prenecesidad necesitan presentar las ventas de un rango de fechas. Quieren filtrarlas por la fuente del cliente y por lo demás que tenga cada venta (asesor, grupo, punto, productos, canal y origen). También quieren un resumen agrupado y el detalle venta por venta, y descargarlo en Excel.

## Decisiones del usuario

- **Resumen + detalle.** Arriba van los totales agrupados por lo que se elija y abajo la lista de ventas. Todo se filtra y se descarga en Excel. No lleva gráficas.
- **CYM y Póliza integral** cuentan, pero aparte. Cada cifra se parte en **Suma a la meta**, **No suma a la meta** y **Total**, con la misma lista del presupuesto.
- **Filtros y agrupaciones:** fuente, asesor y grupo, punto de atención, categoría y producto, canal y origen.
- **Enfoque A.** Un solo pedido trae todas las ventas del rango con sus productos. Filtros, agrupación, orden y totales se calculan en la pantalla. El rango llega hasta 366 días.
- Se agrega **mes** como agrupación (propuesta aceptada en el diseño).

## Dónde

Una pestaña nueva, **Ventas**, en Reportes de Prenecesidad (`/prenec/reportes`, `ReportesPrenec.vue`), después de Salas de velación.
- Usa el mismo rango Desde/Hasta y los mismos atajos de la página.
- La ven los mismos roles que hoy ven los reportes: `ROLES_SUPERVISORES` con acceso al área Prenecesidad.

## Reglas

### Ventas del rango

- Entran las ventas con `venta_anulada = 0`, `venta_area_id` = el área Prenecesidad y `venta_fecha` entre Desde y Hasta. `venta_fecha` es el día en Colombia en que se registró la venta; corregir la venta no lo mueve.
- El rango puede tener hasta **366 días**, contando los dos extremos. Rango al revés o más largo: 422 con los mensajes que ya usan los otros reportes.
- Con más de **3000** ventas en el rango responde 422 con "Hay más de 3000 ventas en el rango; acórtalo".
- **Alcance:** quien se limita por grupo (Supervisor, Coordinador, Jefe PAP) ve solo las ventas de los clientes de sus grupos (`prosp_grupo_id`). Son los mismos grupos que usan hoy Clientes nuevos y Descartados. Los demás ven toda el área.
- Cuentan también las ventas de clientes desactivados (`prosp_activo = 0`), como en el presupuesto.

### Datos de cada venta

| Dato | De dónde sale |
|---|---|
| Fecha | `venta_fecha` |
| Cliente | nombre y apellido de la persona del prospecto; "Sin nombre" si falta |
| N.º de orden | `prosp_orden_servicio` |
| Asesor | `venta_asesor_id`, a quien se le cuenta la venta (el dueño del cliente al cerrar). Si después reasignan al cliente, la venta sigue con este asesor |
| Grupo | grupo **actual** del cliente (`prosp_grupo_id`) |
| Fuente | fuente **actual** del cliente (`prosp_fuente_id`). Incluye las que asigna el sistema (Sala de velación, Evento público) aunque estén inactivas |
| Punto | punto de atención **actual** del cliente (`prosp_punto_id`) |
| Canal | `gest_canal` de la gestión que cerró la venta (`venta_gest_id`) |
| Origen | "De una lista" si el cliente tiene `prosp_lista_id` (con el nombre de la lista), o "Creado por el asesor" |
| Productos | los ítems de `sv_crm_ventas_items`, con el nombre y la categoría **actuales** del producto |

### Valores y meta

- El valor de un producto vendido es `vi_cantidad × vi_precio_unitario`, igual que el ejecutado del presupuesto.
- Cada producto lleva `suma_meta`, calculado en el servidor con `sumaALaMeta(prod_categoria)` de `src/sv/utils/categoriasMeta.js`. GenFlow no repite la lista.
- **Suma a la meta** = suma de los productos con `suma_meta`. **No suma a la meta** = suma de los demás. **Total** = las dos.
- Un producto sin categoría sale como "Sin categoría" y suma a la meta. El presupuesto no lo cuenta en el ejecutado, así que si llegara a existir, las cifras no cuadrarían. El reporte lo deja a la vista para corregirlo en Gestión de productos.

### Filtros

- Fuente, Grupo, Asesor, Punto, Categoría, Producto, Canal y Origen.
- Cada uno empieza en "Todas" y ofrece solo los valores que aparecen en las ventas del rango, en orden alfabético.
- Lo que falta se filtra como **Sin dato** y se muestra como "Sin fuente", "Sin punto" o "Sin categoría".
- Los filtros de fuente, grupo, asesor, punto, canal y origen dejan o quitan **ventas completas**.
- Los filtros de **categoría y producto** dejan las ventas que tengan al menos un producto que pase, y de esas ventas cuentan **solo esos productos**. En valores, unidades, la columna Productos del detalle y el Excel.

### Agrupaciones

- "Agrupar por": **Fuente** (por omisión), Asesor, Grupo, Punto, Categoría, Producto, Canal, Origen y Mes.
- Mes es el de `venta_fecha` y se muestra como "diciembre 2026".
- Por fuente, asesor, grupo, punto, canal, origen o mes, cada venta cae en una sola fila y la columna de cantidad es **Ventas**.
- Por categoría o producto, una venta puede caer en varias filas, así que la columna de cantidad es **Unidades** (suma de `vi_cantidad`).

### Etiquetas

- Canal: llamada → "Llamada", whatsapp → "WhatsApp", presencial → "Presencial", correo → "Correo", visita_sala → "Visita en sala". Un canal desconocido se muestra con su código. Una venta sin canal sale como "Sin canal" (clave `sin_dato`).
- Origen: "De una lista" o "Creado por el asesor".

## Backend (mantix-backend)

### `GET /api/sv/reportes/prenec/ventas?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`

- Usa el mismo permiso y el mismo rango que los otros reportes de Prenecesidad: `preparar` de `reportesPrenec.controller`, con 366 días.
- Hace dos consultas `SELECT`, nunca una por venta:
  1. Las ventas del rango con cliente, grupo, fuente, punto, lista, asesor y canal.
  2. Los ítems de esas ventas con su producto.
- No toca el ERP.
- Deja en el log la línea `[REPORTE_PRENEC] tipo=ventas usr_id=… desde=… hasta=… total=…`.

Respuesta (`ok`):

```json
{
  "desde": "2026-12-01",
  "hasta": "2026-12-11",
  "total": 1,
  "ventas": [{
    "venta_id": 91,
    "fecha": "2026-12-03",
    "cliente": { "prosp_id": 4410, "nombre": "…", "orden": "123456" },
    "asesor": { "id": 12, "nombre": "…" },
    "grupo": { "id": 3, "nombre": "…" },
    "fuente": { "id": 7, "nombre": "Referido" },
    "punto": { "id": 2, "nombre": "Punto San José" },
    "canal": "llamada",
    "origen": { "tipo": "lista", "lista_nombre": "…" },
    "items": [
      { "prod_id": 5, "producto": "…", "categoria": "…", "cantidad": 1, "valor": 1200000, "suma_meta": true }
    ]
  }]
}
```

- `fecha` sale como texto `AAAA-MM-DD`.
- Lo que falte va en `null`: `fuente`, `punto`, `cliente.nombre`, `cliente.orden`, `categoria` y `origen.lista_nombre`.
- `valor` es número.
- Las ventas van por fecha, de la más reciente a la más antigua, y luego por `venta_id` mayor. GenFlow las reordena.

### `POST /api/sv/reportes/prenec/ventas/excel`

Cuerpo:

```json
{
  "desde": "2026-12-01",
  "hasta": "2026-12-11",
  "ids": [91, 88],
  "agrupar_por": "fuente",
  "orden_resumen": { "columna": "total", "sentido": "desc" },
  "productos": { "categoria": null, "prod_id": null },
  "filtros_texto": ["Fuente: Referido"]
}
```

- `ids`: los `venta_id` de las ventas que pasan los filtros, en el orden del detalle de la pantalla. Son de 1 a 3000 enteros, sin repetir.
- `agrupar_por`: uno de `fuente`, `asesor`, `grupo`, `punto`, `categoria`, `producto`, `canal`, `origen`, `mes`.
- `orden_resumen.columna`: uno de `nombre`, `cantidad`, `meta`, `fuera_meta`, `total`. `sentido`: `asc` o `desc`.
- `productos`: el filtro de categoría y producto de la pantalla, porque cambia los valores.
  - `categoria`: texto, la cadena `sin_dato` (Sin categoría) o `null` (sin filtro).
  - `prod_id`: entero o `null`.
- `filtros_texto`: de 0 a 10 textos de hasta 120 caracteres, para el encabezado del libro. El servidor solo los copia.
- Con el mismo permiso y las mismas reglas, vuelve a leer las ventas del rango y deja solo las de `ids`, en ese orden. Un id que ya no está (anulada, fuera del rango o de otro grupo) se omite. Si no queda ninguna, responde 422 con "No hay ventas para descargar".
- Aplica el filtro de productos y arma el resumen con las mismas reglas de la pantalla (ver "Reglas compartidas").
- Responde el `.xlsx` con `Content-Disposition: attachment; filename="ventas-prenec-<desde>-a-<hasta>.xlsx"` y `Cache-Control: no-store`, como el Excel de salas.
- Deja en el log `[REPORTE_PRENEC] tipo=ventas_excel usr_id=… desde=… hasta=… total=…`.

Contenido del libro, con dos hojas.

**Resumen**
- A1: "Ventas de Prenecesidad — del DD/MM/AAAA al DD/MM/AAAA".
- A2: "N ventas · Total $X · generado DD/MM/AAAA HH:mm" (hora de Colombia).
- A3: "Filtros: …" con los `filtros_texto` separados por " · ", o "Filtros: ninguno".
- Fila 4: encabezados, con filtro automático y la fila fija al desplazarse:
  - el nombre de la agrupación ("Fuente", "Asesor", …);
  - Ventas o Unidades;
  - Suma a la meta, No suma a la meta, Total y % del total.
- Desde la fila 5, una fila por grupo en el orden de `orden_resumen`. Después, una fila vacía y la fila **Total** en negrita: la fila vacía evita que el filtro automático la mezcle con los grupos.
- Los pesos van con formato `#,##0`. El % va como número entero.

**Detalle**
- A1 a A3 iguales.
- Fila 4: encabezados, con filtro automático y fila fija:
  - Fecha, Cliente, N.º de orden;
  - Asesor, Grupo, Fuente, Punto, Canal, Origen, Lista;
  - Productos, Suma a la meta, No suma a la meta, Total.
- Desde la fila 5, una fila por venta en el orden de `ids`.
- Fecha va como fecha de Excel con formato `dd/mm/yyyy`.
- Productos va como "Nombre ×cantidad", separados por coma. Con filtro de categoría o producto, solo los que cuentan.
- Los pesos van con formato `#,##0`.

### Reglas compartidas (pantalla y Excel)

Están dos veces: en `src/utils/reporteVentas.js` de GenFlow y en `src/sv/services/reporteVentasResumen.js` del backend. Las dos se prueban con los mismos casos.

- **Valores de una venta con el filtro de productos.**
  - Pasan los ítems cuya categoría y producto coinciden con el filtro; sin filtro, todos.
  - `meta`, `fuera_meta`, `total` y `unidades` salen de esos ítems.
  - Una venta sin ítems que pasen queda fuera.
- **Clave y nombre de cada grupo.**

| Agrupación | Clave | Nombre |
|---|---|---|
| fuente | id de la fuente | su nombre |
| asesor | id del asesor | su nombre |
| grupo | id del grupo | su nombre |
| punto | id del punto | su nombre |
| canal | código | su etiqueta |
| origen | `lista` o `asesor` | su etiqueta |
| mes | `AAAA-MM` | "diciembre 2026", con los nombres de los meses escritos en el código (sin `Intl`), para que pantalla y Excel digan lo mismo |
| categoria | texto de la categoría | el mismo texto |
| producto | `prod_id` | nombre del producto |

  - Sin dato, la clave es `sin_dato` y el nombre es "Sin fuente", "Sin punto" o "Sin categoría".
- **Fila del resumen:** `{ clave, nombre, cantidad, meta, fuera_meta, total, porcentaje }`.
  - `cantidad` son ventas distintas, o unidades si se agrupa por categoría o producto.
  - `porcentaje` = total del grupo / total general × 100, redondeado a entero. Es `null` si el total general es 0.
- **Fila Total** (pantalla y Excel): `cantidad` es el número de ventas, o la suma de unidades si se agrupa por categoría o producto. `meta`, `fuera_meta` y `total` son las sumas. `porcentaje` es 100, o `null` si el total es 0.
- **Orden del resumen.**
  - `nombre` compara con `localeCompare('es', { sensitivity: 'base', numeric: true })`. Por mes compara la clave `AAAA-MM`.
  - Los números se comparan como números.
  - "Sin dato" va siempre al final, sea cual sea el sentido.
  - Los empates se rompen por nombre, de A a Z.
  - Por omisión va por `total` descendente; por mes, por `nombre` ascendente, es decir de enero a diciembre.

### Piezas

- `reporteVentas.service` (nuevo):
  - `TOPE_VENTAS = 3000`.
  - `ventas(cat, { grupos, desde, hasta })` devuelve `{ ventas }` con la lista de la respuesta. Con más de 3000 devuelve `{ demasiados: true }`, como `reporteSalas.filas`, y el controlador responde 422.
  - `enOrden(lista, ids)` deja las ventas de los ids en ese orden.
- `reporteVentasResumen.js` (nuevo, funciones puras):
  - `filtrarProductos(ventas, productos)`;
  - `resumen(ventas, agruparPor)`;
  - `ordenarResumen(filas, columna, sentido, agruparPor)`;
  - `totales(ventas)` y las etiquetas.
- `reporteVentasExcel.service` (nuevo): arma el libro con ExcelJS, con la misma hora de Colombia del Excel de salas.
- `reportesPrenec.controller`: los manejadores `ventas` y `ventasExcel`.
- `reportes.routes` y `crm.validation`: las rutas y sus esquemas Joi (`prenecVentas` en query; `prenecVentasExcel` en body).
- Sin migración y sin índices nuevos: las ventas se buscan por fecha y área sobre una tabla pequeña, y los ítems por `vi_venta_id`.

## GenFlow (crm-frontend)

### Pestaña

- `ReportesPrenec.vue` agrega la pestaña `ventas`, "Ventas", después de Salas de velación.
- Usa el límite general de 366 días.

### `ReporteVentas.vue` (nuevo, en `src/components/reportes/`)

- **Carga.**
  - Pide `GET /reportes/prenec/ventas` al montarse y con cada cambio de rango, y solo aplica la respuesta del último pedido.
  - Mientras carga muestra "Cargando…".
  - Si falla, muestra el error con "Reintentar".
- **Filtros**, en una fila que se acomoda en pantallas angostas: Fuente, Grupo, Asesor, Punto, Categoría, Producto, Canal y Origen, cada uno con "Todas" y los valores del rango.
- **Agrupar por**: un selector con las nueve agrupaciones, Fuente por omisión.
- **Tarjetas**, de las ventas que pasan los filtros: Ventas (cuántas), Suma a la meta, No suma a la meta y Total, en pesos.
- **Resumen**: una tabla con estas columnas:
  - el nombre de la agrupación;
  - Ventas o Unidades;
  - Suma a la meta, No suma a la meta y Total;
  - % del total ("—" si es `null`).
  - Al final, una fila Total.
- **Orden del resumen.**
  - Cada encabezado ordena con un clic e invierte el sentido con otro, con `aria-sort` y una flecha. El primer clic en el nombre ordena de la A a la Z; en una columna de números, de mayor a menor.
  - El encabezado de % ordena como Total; la flecha y `aria-sort` quedan en Total.
  - Cambiar la agrupación vuelve al orden por omisión.
- **Detalle**: una tabla con estas columnas:
  - Fecha, Cliente, N.º de orden;
  - Asesor, Grupo, Fuente, Punto, Canal;
  - Origen: "De una lista" con el nombre de la lista debajo, o "Creado por el asesor";
  - Productos ("Nombre ×cantidad");
  - Suma a la meta, No suma a la meta, Total;
  - el botón **Ver gestiones**, que abre `GestionesClienteModal` como en los otros reportes. Todas las ventas del reporte son de clientes que el usuario puede ver, así que el botón sale siempre.
- **Orden del detalle.**
  - Cada encabezado, menos Productos y el botón, ordena con un clic e invierte con otro, con `aria-sort` y una flecha.
  - Por omisión va por fecha, de la más reciente a la más antigua.
  - Los vacíos van al final en los dos sentidos.
  - El texto se compara con `localeCompare('es', { sensitivity: 'base', numeric: true })`.
  - Los empates se rompen por fecha más reciente y luego por `venta_id` mayor.
- **Pantallas angostas**: cada venta del detalle es una tarjeta, con un selector "Ordenar por" y un botón para invertir el sentido. El resumen se desplaza a lo ancho si no cabe.
- **Páginas del detalle.**
  - Se muestran 50 ventas, y "Ver más" agrega 50.
  - Cambiar un filtro, el orden o el rango vuelve a 50.
  - Se indica "Mostrando N de M ventas".
- **Descargar Excel.**
  - Manda `POST …/ventas/excel` con el rango cargado, los ids de **todas** las ventas filtradas en el orden del detalle, la agrupación, el orden del resumen, el filtro de productos y el texto de los filtros activos, como "Fuente: Referido".
  - Guarda el archivo con `guardarArchivo` y lee el error con `mensajeDeBlob` (`src/utils/descargas.js`).
  - Está deshabilitado si no hay ventas.
- **Vacío**: "No hay ventas en este rango".
- Los pesos se muestran sin decimales y con separador de miles.

### Piezas

- `src/utils/reporteVentas.js` (nuevo, funciones puras):
  - las reglas compartidas de arriba;
  - `opcionesDe(ventas)` para los filtros;
  - `filtrar(ventas, filtros)`;
  - `ordenarDetalle(ventas, columna, sentido)`;
  - las etiquetas.
- `reportesApi`: `prenecVentas(params)` y `prenecVentasExcel(body)`. El segundo usa `responseType: 'blob'`.

## Errores

| Caso | Qué pasa |
|---|---|
| Rol sin permiso o fuera del área | 403, como los otros reportes. GenFlow no muestra la página a esos roles. |
| Rango al revés o de más de 366 días | 422 con su mensaje. GenFlow avisa antes de pedir. |
| Más de 3000 ventas en el rango | 422 "Hay más de 3000 ventas en el rango; acórtalo". |
| Sin ventas en el rango | "No hay ventas en este rango" y el Excel deshabilitado. |
| Excel con ids que ya no valen | Se omiten. Si no queda ninguno: 422 "No hay ventas para descargar". |
| Excel con cuerpo inválido (ids vacíos, más de 3000, repetidos o no enteros; agrupación, columna o sentido desconocidos; más de 10 textos o de más de 120 caracteres) | 422. |
| Error de red o del servidor | Mensaje y "Reintentar". |
| Error de la base propia | Sube como 500, como en los otros reportes. |

## Pruebas

**Backend** (Jest, solo con mocks de `sequelize.query`):

- `reporteVentas.service`:
  - arma cada venta con sus datos y sus ítems, en dos consultas;
  - los `null` de lo que falta;
  - `suma_meta` para CYM, Póliza integral (con tildes y mayúsculas distintas), otra categoría y sin categoría;
  - el filtro por grupos;
  - el tope de 3000.
- `reporteVentasResumen.js`:
  - el filtro de productos, por categoría, por producto y por Sin categoría, cambia valores y unidades;
  - cada agrupación con su clave y su nombre;
  - Ventas frente a Unidades;
  - el porcentaje y el `null`;
  - el orden de cada columna en los dos sentidos, con Sin dato al final;
  - el orden por mes.
- Controlador:
  - el permiso;
  - el rango;
  - el 422 del tope;
  - el Excel deja solo los ids válidos en su orden y responde 422 si no queda ninguno;
  - el log.
- Validación: los casos inválidos del cuerpo del Excel.
- El libro:
  - las dos hojas y las filas 1 a 4;
  - una fila de cada hoja con sus formatos (fecha de Excel, `#,##0`);
  - la fila Total del resumen.

**GenFlow** (Vitest):

- `reporteVentas.js`, con los mismos casos de las reglas compartidas, más:
  - `opcionesDe`;
  - cada filtro de venta;
  - `ordenarDetalle` en los dos sentidos con los vacíos al final;
  - los totales.
- `ReporteVentas.vue`:
  - pinta tarjetas, resumen y detalle;
  - cambiar la agrupación cambia el resumen y vuelve al orden por omisión;
  - el filtro de categoría cambia los valores;
  - el clic en un encabezado cambia el orden y `aria-sort`;
  - "Ver más";
  - "Ver gestiones";
  - el Excel manda los ids filtrados en orden con la agrupación, el orden y los filtros;
  - una respuesta vieja no pisa la nueva.
- `ReportesPrenec`: la pestaña nueva.
- `npm run build` sin errores.

**Con datos reales, después de publicar:**
- Agrupar un mes por asesor y comparar "Suma a la meta" de cada asesor con el ejecutado del presupuesto de ese mes. Tienen que dar igual, salvo productos sin categoría.
- Revisar que un Supervisor vea solo las ventas de sus grupos.

## Publicación

- Sin migración.
- Primero el backend (rutas nuevas; el GenFlow publicado no las usa) y después GenFlow.
- Publicar GenFlow con `publicar-genflow.sh` y revisar el `sw.js`.

## Fuera de alcance

- Gráficas.
- Atajos de rango "Este mes" y "Mes anterior".
- Comparar contra el presupuesto o contra otro periodo.
- Ventas de otras áreas.
- Guardar el reporte o programarlo.
- Cambiar cómo se registran o corrigen las ventas.
