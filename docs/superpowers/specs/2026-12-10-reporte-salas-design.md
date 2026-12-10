# Reporte de salas de velación — diseño

Fecha: 2026-12-10. Pedido 2 de 3 del 2026-12-10 (antes: presupuesto sin CYM ni Póliza integral; después: reporte de ventas).

## Para qué

Los jefes de Prenecesidad necesitan ver, para un rango de fechas, qué servicios velados en sala se gestionaron y cuáles no, con el destino final de cada uno y lo que se vendió después. La tabla se ordena por cualquier columna y se descarga en Excel.

## Decisiones del usuario

- Cada fila es un servicio velado: un registro de `homenajes_sala` de Homenajes360.
- Un servicio cuenta como **gestionado** solo si tiene al menos una visita registrada en sala. Si un asesor tocó "Atender" sin registrar visita, sale como **Atendido sin visita**.
- A cada servicio se le cuentan las ventas activas de su cliente desde el día del ingreso a sala, de cualquier canal.
- El Supervisor (y todo rol que se limita por grupo) ve **todos** los servicios del rango, aunque los haya visitado un asesor de otro grupo.
- Pantalla con columnas ordenables y filtros, y descarga en Excel de lo que se está viendo.
- Enfoque A: un solo pedido trae los servicios del rango con el destino final del ERP. Filtros y orden se aplican en la pantalla. En esta pestaña el rango llega hasta 92 días.

## Dónde

Una pestaña nueva, **Salas de velación**, en Reportes de Prenecesidad (`/prenec/reportes`, `ReportesPrenec.vue`), después de Clientes nuevos y Descartados. Usa el mismo rango Desde/Hasta y los mismos atajos. La ven los mismos roles que hoy ven los reportes (`ROLES_SUPERVISORES` con acceso al área Prenecesidad).

## Reglas

### Servicios del rango

- Entran los registros de `homenajes_sala` cuyo `created_at` (el ingreso a sala) cae entre Desde 00:00:00 y Hasta 23:59:59, hora de Colombia, sin importar si siguen en curso o ya terminaron.
- El rango puede tener hasta **92 días**, contando los dos extremos. Más de eso responde 422 con el mensaje "En Salas de velación el rango no puede pasar de 92 días".
- Con más de **2000** servicios en el rango responde 422 con "Hay más de 2000 servicios en el rango; acórtalo". Es un tope de seguridad: un trimestre normal queda muy por debajo.

### Estado de gestión de cada servicio

| Estado | Regla |
|---|---|
| `con_visita` — "Con visita" | Hay al menos una gestión con `gest_homenaje_sala_id` = el servicio. |
| `atendido` — "Atendido sin visita" | El servicio tiene cliente vinculado en `sv_crm_salas_contratantes` y ninguna visita. |
| `sin_gestion` — "Sin gestión" | Ni cliente vinculado ni visitas. |

Una visita siempre exige cliente vinculado, así que `con_visita` implica vínculo.

### Asesor

- Con visitas: los nombres de los asesores que visitaron, sin repetir, en el orden de su primera visita.
- Atendido sin visita: el asesor que atendió (`sc_usr_id`).
- Sin gestión: vacío.

### Último resultado y estado del cliente

- Último resultado: el resultado de la última gestión del cliente vinculado (mayor `gest_id`), de cualquier canal. Es la misma regla de Clientes nuevos (`resumenGestiones` de `reportesPrenec.service`).
- Estado: el estado actual del prospecto, con su color.
- Sin cliente vinculado, los dos quedan vacíos.

### Ventas de cada servicio

- Cuentan las ventas no anuladas (`venta_anulada = 0`) del cliente vinculado cuya `venta_fecha` es igual o posterior al día del ingreso a sala.
- Si el mismo cliente está vinculado a varios servicios, cada venta se le cuenta **solo a uno**: al de ingreso más reciente que no sea posterior a la venta. Se miran todos los servicios del cliente, aunque estén fuera del rango. Así, una venta de diciembre de un cliente que también estuvo en sala en diciembre no aparece en el reporte de octubre.
- Empate en el mismo día: gana el servicio de ingreso más tardío; si la hora también es igual, el de mayor id.
- Cada fila lleva `ventas: { cantidad, total }`.

### Destino final y ser querido

- El destino final sale del ERP (`karingsoft.resumenServicios`), como hoy en la pantalla de Salas: `{ tipo, lugar }`, con tipo Inhumación, Cremación o Traslado.
- Los contratos del rango se piden en tandas de `TOPE_RESUMEN` (200), todas a la vez, con el mismo tope de 10 s por tanda que usa `datosServicio`. Si una tanda falla o se pasa del tope, el reporte sale igual: los destinos de esa tanda quedan vacíos y la respuesta trae `erp_error`.
- Sin contrato, o con un contrato que el ERP no conoce, el destino queda vacío.
- Ser querido: el del ERP; si el ERP no lo trae, el `nombre_ser_querido` de Homenajes360.

### Ver gestiones

- Cada fila con cliente vinculado lleva `cliente.ver_gestiones`. Es verdadero si el usuario ve toda el área, o si el grupo del cliente (`prosp_grupo_id`) está entre sus grupos (los mismos grupos que usan hoy Clientes nuevos y Descartados).
- El botón "Ver gestiones" sale solo cuando `ver_gestiones` es verdadero, y abre la ventana `GestionesClienteModal` de los otros reportes. El permiso de `/gestiones` no cambia.

## Backend (mantix-backend)

### `GET /api/sv/reportes/prenec/salas?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`

- Usa el mismo permiso que los otros reportes de Prenecesidad (`preparar` de `reportesPrenec.controller`), con 92 días como máximo en lugar de 366.
- Los grupos del usuario no filtran filas; solo deciden `ver_gestiones`.
- Deja en el log la línea `[REPORTE_PRENEC] tipo=salas usr_id=… desde=… hasta=… total=…`.

Respuesta (`ok`):

```json
{
  "desde": "2026-12-01",
  "hasta": "2026-12-10",
  "erp_error": null,
  "total": 1,
  "filas": [{
    "homenaje_sala_id": 812,
    "ingreso": "2026-12-03 14:25:00",
    "sede": { "id": 2, "nombre": "Sede Norte" },
    "sala": "Sala 3",
    "ser_querido": "…",
    "contrato": "123456",
    "destino_final": { "tipo": "Inhumación", "lugar": "…" },
    "gestion": "con_visita",
    "visitas": 2,
    "asesores": ["…"],
    "cliente": { "prosp_id": 4410, "nombre": "…", "ver_gestiones": true },
    "ultimo_resultado": "Interesado",
    "estado": { "nombre": "Seguimiento", "color": "#C9A227" },
    "ventas": { "cantidad": 1, "total": 2450000 }
  }]
}
```

- `ingreso` sale como texto (`DATE_FORMAT`), así no se corre de hora al serializar.
- Los campos que falten van en `null`. Las listas vacías van como `[]` y `ventas` sin ventas como `{ cantidad: 0, total: 0 }`.
- Las filas van ordenadas por ingreso, del más reciente al más antiguo; GenFlow las reordena.

### `POST /api/sv/reportes/prenec/salas/excel`

- Cuerpo: `{ desde, hasta, ids }`. `ids` son los `homenaje_sala_id` de las filas que se están viendo, en el orden de la pantalla: entre 1 y 2000 enteros.
- Con el mismo permiso y las mismas reglas, vuelve a armar las filas del rango, deja solo las de `ids` y las pone en ese orden. Un id que ya no está en el rango se omite.
- Así el Excel tiene exactamente los filtros y el orden de la pantalla sin repetir en el backend la lógica de filtrar y ordenar.
- Responde el `.xlsx` con `Content-Disposition: attachment; filename="salas-velacion-<desde>-a-<hasta>.xlsx"` y `Cache-Control: no-store`, igual que la plantilla del presupuesto.

Contenido del libro:

- Una hoja, **Salas de velación**.
- A1: "Salas de velación — del DD/MM/AAAA al DD/MM/AAAA".
- A2: "N servicios · generado DD/MM/AAAA HH:mm" (hora de Colombia). Si hubo `erp_error`, se agrega " · sin destino final del ERP".
- Fila 3: encabezados con filtro automático, y la fila queda fija al desplazarse.
- Desde la fila 4, una fila por servicio con estas columnas:
  - Ingreso: texto DD/MM/AAAA HH:mm.
  - Sede, Sala, Ser querido, Contrato.
  - Destino final (tipo) y Lugar del destino.
  - Gestión: la etiqueta.
  - Visitas: número.
  - Asesor: nombres separados por coma.
  - Último resultado, Estado del cliente.
  - Ventas: cantidad.
  - Valor ventas: número con formato `#,##0`.

### Piezas

- `homenajesSala.repo`: una consulta nueva, `registradosEntre(inicio, fin)`. Trae los servicios del rango con id, ingreso, sede (id y nombre), sala, contrato y `nombre_ser_querido`. Es solo `SELECT`, como el resto del archivo. `SELECT_HOMENAJE` no cambia.
- `datosServicio`: una función exportada nueva, `destinosDe(contratos)`. Parte los contratos en tandas y lee cada una con `leerErp`, con la etiqueta `[REPORTE_SALAS]`. Devuelve `{ porContrato, erp_error }`, donde `porContrato[contrato] = { destino_final, ser_querido }`.
- `reporteSalas.service` (nuevo): arma las filas con las reglas de arriba. Hace pocas consultas para todo el rango (vínculos y clientes, visitas, servicios de esos clientes, ventas), nunca una por fila.
- `reporteSalasExcel.service` (nuevo): arma el libro con ExcelJS.
- `reportesPrenec.controller`: los manejadores `salas` y `salasExcel`. `preparar` recibe el máximo de días.
- `reportes.routes` y `crm.validation`: las rutas y sus esquemas Joi (`prenecSalas` en query; `prenecSalasExcel` en body).
- Sin migración. No hacen falta índices nuevos: `homenajes_sala` es pequeña y las demás búsquedas van por columnas que ya tienen índice.

## GenFlow (crm-frontend)

### Pestaña y rango

- `ReportesPrenec.vue` agrega la pestaña `salas`, "Salas de velación".
- Si la pestaña abierta es Salas y el rango pasa de 92 días, el aviso de rango dice "En Salas de velación el rango no puede pasar de 92 días" y no se consulta. Las otras pestañas siguen con 366.

### `ReporteSalas.vue` (nuevo, en `src/components/reportes/`)

- Pide `GET /reportes/prenec/salas` al montarse y con cada cambio de rango. Solo aplica la respuesta del último pedido.
- Mientras carga muestra "Cargando…". Si falla, muestra el error con "Reintentar", como los otros reportes.
- **Aviso del ERP**: si llega `erp_error`, muestra "No se pudo leer el destino final del ERP; esa columna sale vacía." y esconde el filtro de destino.
- **Filtros**, en una fila:
  - Sede: Todas, más las sedes que aparecen en el rango.
  - Gestión: Todas, Con visita, Atendido sin visita, Sin gestión.
  - Destino final: Todos, Inhumación, Cremación, Traslado, Sin dato.
- **Totales** de las filas que pasan los filtros:
  - Servicios, Con visita, Atendidos sin visita, Sin gestión.
  - % gestionado: con visita sobre servicios, entero; "—" si no hay servicios.
  - Ventas: "N ventas por $X".
- **Tabla** (pantallas anchas: `<table>` con desplazamiento horizontal si no cabe). Columnas:
  - Ingreso, Sede, Sala, Ser querido, Contrato.
  - Destino final: "Inhumación — Jardines…", o "—".
  - Gestión: etiqueta con color de estado. No es el color de StatusPill del cliente.
  - Visitas, Asesor.
  - Último resultado.
  - Estado: StatusPill.
  - Ventas: valor en COP, y la cantidad debajo si es más de una.
  - El botón Ver gestiones.
- **Orden**:
  - Cada encabezado, menos el del botón, es un botón. Un clic ordena por esa columna; otro clic invierte el orden. El encabezado activo lleva `aria-sort` y una flecha.
  - Por omisión: Ingreso, del más reciente al más antiguo.
  - Los vacíos van siempre al final, sea cual sea el sentido.
  - El texto se compara con `localeCompare('es', { sensitivity: 'base', numeric: true })`.
  - Gestión se ordena Sin gestión < Atendido sin visita < Con visita.
  - Destino se ordena por tipo y luego por lugar.
  - Ventas se ordena por valor y luego por cantidad.
  - Empates: ingreso más reciente primero y luego id mayor, para que el orden sea estable.
- **Pantallas angostas**: cada fila es una tarjeta. Arriba salen un selector "Ordenar por" y un botón para invertir el sentido, con las mismas columnas.
- **Páginas**:
  - Se muestran 50 filas, y "Ver más" agrega 50.
  - Cambiar un filtro, el orden o el rango vuelve a 50.
  - El texto "Mostrando N de M servicios" indica cuántas hay.
- **Descargar Excel**:
  - Manda `POST …/salas/excel` con el rango cargado y los ids de **todas** las filas filtradas en el orden actual, no solo las 50 visibles.
  - Guarda el archivo como lo hace hoy la plantilla del presupuesto: nombre del `Content-Disposition` y error leído del Blob.
  - Está deshabilitado si no hay filas.
- Vacío: "No hay servicios en sala en este rango".

### Piezas

- `src/utils/reporteSalas.js` (nuevo): funciones puras.
  - `filtrar(filas, filtros)`, `ordenar(filas, columna, sentido)` y `totales(filas)`.
  - Las etiquetas de gestión y destino.
  - El componente y el Excel (vía ids) dependen de ellas.
- `reportesApi`: `prenecSalas(params)` y `prenecSalasExcel(body)`. El segundo usa `responseType: 'blob'`.

## Errores

| Caso | Qué pasa |
|---|---|
| Rol sin permiso o fuera del área | 403, como los otros reportes. |
| Rango al revés, de más de 92 días, o con más de 2000 servicios | 422 con su mensaje. GenFlow avisa antes de pedir los dos primeros. |
| ERP caído, lento o tanda fallida | Reporte completo, `erp_error` y destinos vacíos de las tandas afectadas. |
| Error de la base propia | Sube como 500, como en los otros reportes. |
| Excel con `ids` vacío, de más de 2000 o con algo que no es entero | 422. |

## Pruebas

**Backend** (Jest, con mocks de `sequelize.query` y del ERP):

- La clasificación en los tres estados.
- El asesor de cada caso.
- La atribución de ventas:
  - una venta anterior al ingreso no cuenta;
  - un cliente con dos servicios reparte cada venta al servicio correcto, incluso con el otro servicio fuera del rango;
  - los empates se resuelven como dice la regla.
- Las tandas del ERP: 250 contratos se piden en 2 tandas.
- Una tanda que falla da `erp_error` y deja vacíos solo sus destinos.
- La regla de respaldo del ser querido.
- `ver_gestiones` según los grupos.
- Controlador:
  - el permiso;
  - el límite de 92 días;
  - el tope de 2000;
  - el Excel filtra y ordena por `ids` y omite los ids ajenos.
- El libro: título, encabezados en la fila 3 y valores de una fila.

**GenFlow** (Vitest):

- `reporteSalas.js`: cada filtro, el orden de cada columna en los dos sentidos con los vacíos al final, y los totales.
- El componente:
  - pinta filas y totales;
  - el clic en un encabezado cambia el orden y `aria-sort`;
  - los filtros recalculan los totales;
  - "Ver más";
  - el aviso del ERP esconde el filtro de destino;
  - "Ver gestiones" sale solo con `ver_gestiones`;
  - el Excel manda los ids filtrados en orden.
- `ReportesPrenec`: la pestaña nueva y el aviso de 92 días.

## Publicación

- Sin migración.
- Primero el backend (rutas nuevas; el GenFlow publicado no las usa) y después GenFlow.
- Publicar GenFlow con `publicar-genflow.sh` y revisar el `sw.js`.

## Fuera de alcance

- Reporte de ventas con filtros por fuente: es el pedido 3, con su propio spec.
- Cambiar la pantalla de Salas o el permiso de `/gestiones`.
- Guardar el reporte o programarlo.
