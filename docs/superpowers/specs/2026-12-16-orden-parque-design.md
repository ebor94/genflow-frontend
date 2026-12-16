# Número de orden de parque en la ficha del cliente — diseño

Fecha: 2026-12-16. Toca dos repos, cada uno en su rama `feat/orden-parque`:
- **backend:** mantix-backend, desde origin/main c698821;
- **GenFlow:** crm-frontend, desde main 26fbd57.

## Para qué

En `/prenec/cliente/:id`, la sección "Comercial" de la ficha debe tener el campo "N.º orden de parque". La ficha debe mostrar los datos de esa orden del ERP Karingsoft, sacados de la consulta que pasó el usuario.

## Decisiones del usuario

- **Qué se muestra:** lo útil para vender.
  - Se muestra: el encabezado de la orden (sin los datos delicados), el uso de lote o bóveda, las exhumaciones, la cremación y los responsables.
  - No se muestran: la causa del deceso, el certificado de defunción, padre, madre, estado civil, escolaridad, profesión y ocupación, los servicios de la orden ni sus operaciones.
- **Enfoque A:**
  - el número es un campo propio del cliente;
  - una ruta nueva lee todo en una sola petición al ERP;
  - una tarjeta nueva lo muestra debajo de la de la orden de salas.

## Lo que ya existe y se sigue

- `prosp_orden_servicio` (migración 032, spec 2026-12-01) es el número de la orden de **salas**.
  - Se edita en `EditarComercialModal.vue` y se muestra en la tarjeta "Comercial".
  - `OrdenServicioCliente.vue` pide `GET /prospectos/:id/orden-servicio`.
  - En el backend la lectura del ERP tiene un tope de 10 s (`sv/services/datosServicio.js`, `leerErp`). Si se pasa, devuelve `erp_error` y la ficha sigue.
  - Cada consulta deja el log `[PROSPECTO_ORDEN]` solo con identificadores.
- `src/sv/utils/ordenServicio.js` (backend) y `src/utils/ordenServicio.js` (GenFlow) validan y limpian el número: hasta 20 caracteres y sin espacios.
- `karingsoft.service.js` hace las consultas al ERP con `obtenerPool()` y `parametrosDe(...)`, siempre con parámetros. Devuelve las fechas como texto (`CONVERT(varchar(10), x, 23)`) para que no se corran un día por la zona horaria.
- Las órdenes de parque viven en `salas_ordenes` con `tipo = 1`, y su número lleva cero adelante (ej. `'024132'`). `'24132'`, sin el cero, es otra orden, de salas (`tipo = 0`).

## Datos

**Migración 034** (`src/sv/migrations/034_prospecto_orden_parque.sql`):
- Agrega `sv_crm_prospectos.prosp_orden_parque VARCHAR(20) NULL` al final de la tabla.
- Es idempotente, con la misma forma que la 032.
- La corre el usuario en Workbench **antes** del deploy del backend: el modelo lee la columna en toda consulta de prospectos, y `sync` no agrega columnas.

**Modelo:** `SvProspecto.prosp_orden_parque` es `STRING(20)`.

**Al editar** (`PUT /prospectos/:id`, `prospectos.service.actualizar`):
- `prosp_orden_parque` entra en los campos editables y en `CAMPOS_REGISTRADOS`, para que quede en el registro de cambios del cliente.
- `''` o `null` lo dejan en `null`.
- El número se guarda sin los espacios de alrededor y tal como viene: no se agrega ni se quita el cero.
- Con espacios por dentro o con más de 20 caracteres se rechaza con 422 ("Datos inválidos", con el campo en el detalle). Lo rechaza la validación de la petición (`crm.validation.js`), con el mismo validador de `prosp_orden_servicio`, antes de llegar al servicio.
  - *Ajuste del plan:* el diseño decía que el servicio lanzaba `VALIDATION_ERROR`. El número de salas ya se valida en ese esquema, y el esquema quita los campos que no conoce, así que el campo tiene que estar ahí de todos modos.
- Crear un cliente no recibe este campo.

## Lectura del ERP

**`karingsoft.ordenParque(numero)`** (en `src/h360/services/karingsoft.service.js`):
- Hace una sola petición con varias consultas y lee los `recordsets`.
- El número entra como parámetro (`@p_orden`, `varchar(20)`); nunca se pega al texto del SQL.
- Cada lista trae como máximo 20 filas.

1. **Encabezado**, `TOP 1` de `salas_ordenes o` con `o.orden_servicio = @orden AND o.tipo = 1`, `ORDER BY o.fecha`. Se toma lo siguiente de la consulta del usuario:

   | Dato | De la consulta |
   |---|---|
   | fecha | `CONVERT(varchar(10), o.fecha, 23)` |
   | sede | `cc.descripcion` |
   | tipo_servicio | `ts.descripcion` |
   | entidad | `pe.descripcion` |
   | convenio | `pcv.descripcion` |
   | titular_nombre | `RTRIM(tt.nombre)` |
   | titular_telefono | `tt.telefonos` |
   | parentesco | `pa.descripcion`, qué es el ser querido para el titular |
   | ser_querido | nombres y apellidos del fallecido, como en la consulta |
   | fecha_fallecimiento | `CONVERT(varchar(10), o.fecha_fallecimiento, 23)` |
   | destino_final | `pdf.descripcion`; si no hay, `o.inhumacion` traducido con el mapa `DESTINO_FINAL` del servicio (`'I'` → Inhumación, `'C'` → Cremación, `'T'` → Traslado), el mismo de la tarjeta de salas *(ajuste del plan)* |
   | ubicacion | `o.ubicacion` |
   | contrato | `o.contrato` |
   | propietario | `o.nombres_propietario` |
   | vendedor | `RTRIM(tv.nombre)` |

   Usa los mismos `LEFT JOIN` de la consulta del usuario, salvo los de los datos que no se muestran.

2. **Lote o bóveda** (`lotes_usos l`):
   - Vínculo por orden: `l.orden_servicio = @orden OR l.orden_servicio_parque = @orden`.
   - Vínculo por cédula: `l.id_fallecido IN (SELECT o.id_fallecido FROM salas_ordenes o WHERE o.orden_servicio = @orden AND o.tipo = 1 AND o.id_fallecido > 0)`. Va con `IN` para que varias filas de la orden no repitan usos.
   - Columnas: `vinculo` ('orden' o 'cedula'), `ubicacion`, `acomodacion`, `fecha`, `servicio`, `inicia`, `termina` (las tres fechas como texto), `nombres_propietario`, `numero_contrato`, `contrato`.
   - Orden: por fecha.

3. **Exhumaciones** (`lotes_usos_exumaciones e`), con el mismo `WHERE` de la consulta del usuario.
   - Columnas: `fecha` (como texto), `procedicmiento_seguir` como procedimiento (así se escribe la columna en el ERP) y `observaciones`.
   - Orden: por fecha.

4. **Cremación** (`parque_ordenes_cremacion c`), con `c.orden_servicio = @orden OR c.orden_servicio_parque = @orden`.
   - Columnas: `fecha`, `destino_cenizas`, `nombres_reclama_cenizas` y `fecha_reclama_cenizas` (las fechas como texto).
   - Orden: por fecha.

5. **Responsables** (`salas_ordenes_responsables r`), con `r.orden_servicio = @orden`.
   - Columnas: `nombres_responsable`, `telefonos_responsable`, `parentesco` y `email`. El parentesco va como lo guarda el ERP, sin unirlo a otra tabla, como en la consulta del usuario.
   - Orden: por nombre.

**Qué devuelve:**
- Sin la orden: `{ encontrada: false }`.
- Con la orden: `{ encontrada: true, orden, lotes, exhumaciones, cremaciones, responsables }`.
- Los textos van sin espacios de los lados y los vacíos quedan en `null`.
- `orden.titular` es `{ nombre, telefono }` o `null`, y `orden.ser_querido` es `{ nombre, parentesco, fecha_fallecimiento }` o `null`.
- En cada lote, `contrato` es `numero_contrato` y, si no hay, `contrato`.
- Con un número que no sirve devuelve `{ encontrada: false }` sin pedir la conexión.

**`sv/services/ordenParque.js`** (servicio nuevo, `deNumero(numero)`):
- Si el ERP no está configurado, avisa y devuelve `erp_error`.
- Lee con el mismo tope de 10 s.
- Si el ERP falla o se pasa del tope, deja el log y devuelve `erp_error: 'No se pudieron leer los datos del ERP.'`.
- El tope deja de estar escrito dos veces: la carrera contra el tiempo sale de `datosServicio.leerErp` a un ayudante compartido, `src/sv/utils/conTope.js`, que usan los dos. Ahí quedan también el tope (10 s) y el aviso del ERP. `datosServicio` se comporta igual que hoy.

**Ruta `GET /prospectos/:id/orden-parque`** (`prospectos.controller.ordenParque`):
- Responde 404 si el cliente no existe y 403 si está fuera del alcance de quien consulta (`fueraDeAlcance`, igual que `orden-servicio`).
- Toma solo los campos del alcance y `prosp_orden_parque`, con `prospectos.obtenerOrdenParque(id)`.
- Si el número no sirve o está vacío, no consulta el ERP y responde `{ numero: null, encontrada: null, erp_error: null, orden: null, lotes: [], exhumaciones: [], cremaciones: [], responsables: [] }`.
- Si no, responde `{ numero, encontrada, erp_error, orden, lotes, exhumaciones, cremaciones, responsables }`. Con `erp_error`, `encontrada` va en `null` y las listas vacías.
- Deja el log `[PROSPECTO_ORDEN_PARQUE] prosp_id=… usr_id=… encontrada=…`, sin datos personales.

## Lo que se ve (GenFlow)

- **Tarjeta "Comercial"** (`FichaCliente.vue`): debajo de "N.º de orden", la fila "Orden de parque" con el número (`data-testid="dato-orden-parque"`), solo si el cliente lo tiene.
- **`EditarComercialModal.vue`:**
  - Campo nuevo "N.º orden de parque", debajo del N.º de orden (`data-testid="campo-orden-parque"`), con la ayuda "Con el cero adelante, ej. 024132".
  - Usa `limpiarOrden` y `MAX_ORDEN_SERVICIO` de `src/utils/ordenServicio.js`.
  - Solo se envía si cambió, y vacío se envía como `null`, igual que el N.º de orden.
- **`prospectosApi.ordenParque(id)`:** pide `GET /prospectos/:id/orden-parque`.
- **`OrdenParqueCliente.vue`** (componente nuevo):
  - Va en la ficha debajo de `OrdenServicioCliente`, con `v-if="p.prosp_orden_parque"` (`data-testid="orden-parque"`).
  - Título: "Orden de parque {número}". Pide los datos al montarse y cada vez que cambia el cliente o el número; solo aplica la respuesta de la última petición, como `OrdenServicioCliente`.
  - Bloques, cada uno solo si tiene datos, y en cada uno solo las filas con valor:
    - **Orden:**
      - fecha y sede;
      - tipo de servicio;
      - entidad y convenio;
      - titular, con su teléfono;
      - ser querido, con parentesco y fecha de fallecimiento;
      - destino final y ubicación;
      - contrato, propietario y vendedor.
    - **Lote o bóveda:** una fila por uso, con ubicación, acomodación, fecha, servicio, vigencia (inicia – termina), propietario y contrato. Lleva la marca "por cédula" cuando el vínculo es por cédula.
    - **Exhumaciones:** fecha, procedimiento y observaciones.
    - **Cremación:** fecha, destino de las cenizas, quién las reclamó y cuándo.
    - **Responsables:** nombre, teléfono, parentesco y correo.
  - Fechas con `fmtFecha` (ej. "14 dic 2026").
  - Mientras carga: "Cargando…".
  - Si no se encuentra: "El ERP no tiene la orden de parque {número}. Revisa el número: las órdenes de parque llevan el cero adelante."
  - Si llega `erp_error` o falla la petición: el aviso con el botón Reintentar, como en `OrdenServicioCliente`. Reintentar conserva lo que ya se ve hasta que llega la respuesta nueva.
- **SVC:** `FichaClienteSvc.vue` reusa `FichaCliente.vue`, así que el campo y la tarjeta salen también ahí.

## Fuera de alcance

- El buscador por número de orden: sigue buscando solo `prosp_orden_servicio`.
- Atender una sala no llena este campo.
- Crear un cliente con este número.
- Los servicios (`salas_ordenes_detalle`) y las operaciones de la orden.
- Los datos delicados del encabezado listados en "Decisiones del usuario".

## Pruebas

**Backend (jest, ERP y modelos simulados; nunca contra la base ni el ERP):**
- `karingsoft.ordenParque`:
  - la consulta lleva `tipo = 1` y el número va como parámetro;
  - arma las cinco partes;
  - los textos van recortados y los vacíos en `null`;
  - `contrato` del lote cae a `contrato` cuando no hay `numero_contrato`;
  - `destino_final` cae al texto de `inhumacion`;
  - el vínculo del lote sale 'orden' o 'cedula';
  - sin encabezado devuelve `{ encontrada: false }`;
  - un número inválido no pide la conexión.
- `conTope`: devuelve el resultado, el aviso de tope o el error, y no deja la promesa sin atender. Las pruebas de `datosServicio` siguen pasando.
- `ordenParque.deNumero`: el ERP no configurado, el tope y la falla dan `erp_error`; una orden encontrada y una no encontrada.
- La ruta:
  - responde 404 y 403;
  - con un número vacío o inválido no llama al ERP;
  - devuelve la forma completa;
  - el log no lleva nombres ni teléfonos.
- Al editar:
  - guarda el número;
  - `''` lo deja en `null`;
  - uno con espacios por dentro o largo responde 422;
  - entra en el registro de cambios.

**GenFlow (Vitest):**
- La fila de la tarjeta "Comercial".
- `EditarComercialModal`: el campo, que se envía solo si cambió y vacío como `null`.
- `OrdenParqueCliente`:
  - cargando;
  - con todos los bloques;
  - solo los bloques con datos;
  - la marca "por cédula";
  - no encontrada;
  - aviso y Reintentar;
  - otro número vuelve a pedir;
  - una respuesta vieja no pisa la nueva.

**Lo que solo se confirma en producción:** desde aquí no se consulta el ERP. La primera prueba real es con la orden `024132`, comparándola con lo que muestra el ERP. Si alguna columna que se trata como fecha no lo es, se verá ahí.

## Publicación

En este orden, con el sí del usuario en cada paso:
1. El usuario corre la migración 034 en Workbench.
2. El backend se sube a origin/main desde su rama, sin tocar el main local.
3. El usuario corre `deploy-mantix`.
4. GenFlow se mezcla, se sube y se publica con `publicar-genflow.sh`, con respaldo y comprobación de paridad.

Para revertir: primero GenFlow, después el backend.
