# Salas: ser querido, contratante y solicitante

Fecha: 2026-12-09. Repos: `mantix-backend` y `crm-frontend` (GenFlow).

## 1. Problema

En `/prenec/salas` la tarjeta de cada homenaje muestra el ser querido y una línea "Contratante". Los dos datos salen de Homenajes360 (H360): `asistencias.nombre_ser_querido` y el contacto de la asistencia (`asistencias.nombre_contacto` y `telefono_contacto`).

Ese contacto es quien pidió el servicio en H360. No siempre es quien firmó el contrato. El contratante del contrato está en el ERP Karingsoft: es el cotizante de `salas_ordenes`, el mismo que muestran la cabecera del R-34 y la ficha del cliente (spec 2026-12-01).

Hoy, del ERP, la pantalla solo lee el tipo de servicio, el convenio, la exequia, el destino final y las observaciones (spec 2026-11-30).

## 2. Decisiones (con el usuario, 2026-12-09)

- **Ser querido:** el fallecido de la orden en el ERP. Si el ERP no lo trae, el de H360.
- **Contratante:** el cotizante del ERP, con las mismas expresiones del R-34.
- **Solicitante:** el contacto de la asistencia en H360. Es lo que hoy dice "Contratante".
- **Atender:** "Atender contratante" crea el cliente con el contratante del ERP. Si el ERP no responde o no tiene contratante, lo crea con el solicitante de H360. Si faltan datos, el asesor los escribe, como hoy.
- **Enfoque:**
  - La lista sigue saliendo solo de H360, así que carga rápido aunque el ERP falle.
  - Los datos del ERP llegan por la consulta que ya existe, `GET /api/sv/salas/homenajes/servicios`.
  - Al atender, el backend vuelve a leer el ERP. No confía en lo que mande el navegador.

## 3. Backend

### 3.1 ERP: `karingsoft.resumenServicios`

- `consultaResumen` agrega siempre la columna `${NOMBRE_SQL} AS ser_querido`.
  - Es la misma expresión de la pantalla de duelo (R-56): primer apellido, segundo apellido y nombres, con `ISNULL`.
  - Se calcula sobre la misma fila de `salas_ordenes_view o`, sin joins nuevos.
- `armarResumen` agrega siempre `ser_querido`. Es el texto con los espacios colapsados (`/\s+/g` → `' '`), o `null` si queda vacío. Sin segundo apellido quedarían dos espacios en medio.
- El contratante no cambia: sigue bajo la opción `{ conContratante: true }`.
- Sin esa opción, la consulta sigue sin `cotizante`, sin `salas_ordenes so` y sin `ct.`. Ya hay una prueba que lo exige.

### 3.2 `sv/services/datosServicio.js`

- `LECTURA_SALAS` pasa a pedir `karingsoft.resumenServicios(contratos, { conContratante: true })`.
  - Hay que actualizar el comentario de `CONTRATANTE_COLUMNAS` en `karingsoft.service.js`: hoy dice "Salas no lo pide".
- `armar`: cada `servicios[h.id]` lleva, además de lo de hoy:
  - `ser_querido`: texto o `null`;
  - `contratante`: `{ nombre, telefono }` o `null`.

  Los dos salen de la orden del ERP. Sin orden, ambos son `null`.
- `servicioDe` no cambia. La respuesta de la ficha del cliente (`deContrato`) queda igual.
- **Nueva `contratanteDe(contrato)`:**
  - Lee el ERP para un solo contrato con `leerErp`, el mismo tope de 10 s y la etiqueta `[SALA_ATENDER]` en los logs.
  - Devuelve `{ nombre, telefono }` o `null`.
  - Nunca lanza. Si el ERP no está configurado, falla o tarda, devuelve `null`; `leerErp` ya registra el motivo.
  - Si el contrato está vacío, devuelve `null` sin leer el ERP.
- Exporta `{ armar, deContrato, contratanteDe }`.

### 3.3 Atender: `salas.service.atender`

1. **Igual que hoy:** catálogos, `exigirAsesor` y `homenajeEnCurso`. Si el homenaje ya tiene cliente vinculado, devuelve la respuesta de siempre sin leer el ERP.
2. **Antes de abrir la transacción:** `const delErp = await datosServicio.contratanteDe(h.contrato)`. Leerlo antes evita retener bloqueos de la base hasta 10 s.
3. **Persona a atender:**
   - Si `formatearNombre(delErp?.nombre)` no está vacío, es el contratante del ERP (`origen = 'ERP'`).
   - Si no, es el contacto de H360: `h.contratante_nombre` y `h.contratante_telefono` (`origen = 'H360'`).
   - **Nunca se mezclan el ERP y H360.** Si el contratante del ERP no tiene teléfono válido, no se usa el teléfono del solicitante: es otra persona.
4. **Lo demás, como hoy:**
   - `telefono = primerTelefonoValido(persona.telefono) || primerTelefonoValido(body.telefono)`.
   - `nombre = formatearNombre(persona.nombre) || formatearNombre(body.nombre)`.
   - Los mismos errores 422 (`TELEFONO_REQUERIDO`, `NOMBRE_REQUERIDO`); los mensajes nombran el rol (ver 5).
5. **Verificación de origen:** si el cuerpo trae datos escritos (`nombre` o `telefono` no vacíos) y `origen` (`'ERP'` | `'H360'`) distinto del calculado, responde 409 `PERSONA_CAMBIO` antes de usar el cuerpo. Sin datos o sin `origen`, no se verifica. Los mensajes 422 nombran el rol (`contratante` o `solicitante`).
6. **Log:** el `[SALA_ATENDER]` de éxito agrega `origen=ERP` u `origen=H360`. No lleva nombres ni teléfonos.

Los campos `contratante_nombre` y `contratante_telefono` de la lista de homenajes conservan su nombre, porque los usan varias pantallas y pruebas. Desde este cambio se muestran como solicitante. Un comentario en la consulta de `homenajesSala.repo.js` lo aclara.

### 3.4 Nombre del cliente vinculado

- `clienteDe` (en `salas.service.armar`) agrega `nombre`: el nombre y el apellido de la persona del prospecto vinculado, unidos con un espacio. Si no hay persona, es `null`.
- La consulta de vínculos incluye la persona del prospecto (`as: 'persona'`, con `persona_nombre` y `persona_apellido`).
- **Por qué:** las salas que ya se atendieron se vincularon con el contacto de H360. La ventana de gestiones debe mostrar a quien de verdad quedó vinculado, no aplicar la regla de quién se atiende.

## 4. GenFlow

### 4.1 La regla, en un solo lugar: `src/utils/personasSala.js`

`personasSala(h, servicio)` devuelve `{ serQuerido, contratante, solicitante, aAtender }`:

- `serQuerido`: `servicio?.ser_querido || h.nombre_ser_querido || null`.
- `contratante`:
  - con `servicio?.contratante?.nombre` → `{ nombre, telefono }` del ERP (`telefono` puede ser `null`);
  - si no → `null`.

  Un contratante del ERP con teléfono pero sin nombre cuenta como "sin contratante".
- `solicitante`:
  - con `h.contratante_nombre` o `h.contratante_telefono` → `{ nombre, telefono }` (cada uno o `null`);
  - si no → `null`.
- `aAtender`:
  - con `contratante` → `{ ...contratante, origen: 'ERP' }`;
  - si no → `{ nombre: h.contratante_nombre || null, telefono: h.contratante_telefono || null, origen: 'H360' }`.

  Es la misma regla del backend (§3.3).

### 4.2 Tarjeta: `SalasVelacion.vue`

- **Título:** `serQuerido`, o `'—'` si no hay.
- **Orden de las líneas:** "Contrato …", luego `DatosServicio`, luego "Contratante:" y luego "Solicitante:".
- **Línea "Contratante:"** (`data-testid="contratante-{id}"`):
  - mientras cargan los datos del ERP: "Cargando…";
  - con contratante: el nombre y, si hay, "· teléfono";
  - sin contratante: "Sin datos del ERP".
- **Línea "Solicitante:"** (`data-testid="solicitante-{id}"`): el nombre (o "Sin nombre registrado") y, si hay, "· teléfono". Es la línea que hoy dice "Contratante".
- **Botón "Atender contratante":** queda deshabilitado mientras cargan los datos del ERP (`cargandoServicios`). Así la ventana muestra a quien el backend va a atender.
- **Ventana de atender:** recibe `:servicio="atendiendo ? servicios[atendiendo.id] || null : null"`.

### 4.3 Ventana de atender: `AtenderContratanteModal.vue`

- Nuevo prop `servicio` (`Object`, por defecto `null`).
- "Homenaje de …" usa `serQuerido`.
- **A quién atiende:**
  - Muestra a `aAtender` con una etiqueta: "Contratante" (origen ERP) o "Solicitante" (origen H360).
  - Con origen H360 agrega la nota "Sin contratante en el ERP: se atiende al solicitante." (`data-testid="nota-solicitante"`).
- **Datos que faltan:** `faltanDatos` y el prellenado del formulario usan `aAtender`, ya no `homenaje.contratante_*`.
- **Textos según el rol** (`contratante` o `solicitante`):
  - la etiqueta del campo es "Nombre del {rol}";
  - el aviso de datos incompletos es "Escribe el nombre y el teléfono del {rol}".
- El título de la ventana ("Atender contratante") no cambia.

### 4.4 Ventana de gestiones: `GestionesSalaModal.vue`

- El encabezado muestra `homenaje.cliente?.nombre`, o "Sin nombre registrado" si no hay. Antes mostraba `homenaje.contratante_nombre`.

## 5. Errores y casos límite

- **El ERP falla o tarda al cargar la pantalla:**
  - aparece el aviso `erp_error` con "Reintentar", como hoy;
  - la línea Contratante dice "Sin datos del ERP";
  - el ser querido es el de H360;
  - la ventana muestra al solicitante. Si al atender el ERP sí responde, el backend atiende al contratante del ERP. La pantalla lo muestra enseguida, porque abre la ficha o la visita con el nombre del cliente creado.
- **Homenaje sin contrato:** se comporta como si no hubiera datos del ERP. Al atender no se consulta el ERP.
- **Contratante del ERP sin teléfono válido:** el backend responde 422 y la ventana pide los datos con el nombre del contratante ya escrito. No se usa el teléfono del solicitante.
- **Homenaje ya vinculado:** atender no lee el ERP.
- **La pantalla mostró a una persona y, al atender, el ERP contesta otra** (falló al cargar o al atender). Si la asesora escribió datos para completar, el backend responde 409 `PERSONA_CAMBIO` y la pantalla se cierra y se recarga: lo escrito solo completa a la persona que se mostró. Sin datos escritos se atiende a quien diga el ERP en ese momento, como antes. GenFlow manda `origen` con los datos; un GenFlow viejo que no lo manda sigue como hoy. Caso raro aceptado: si la lectura de servicios de la pantalla sigue fallando mientras la de atender sí responde y el contratante del ERP no tiene teléfono, la sala no se puede atender hasta que la pantalla cargue los datos del ERP (es más seguro que mezclar personas).
- **Formato del ser querido del ERP:** sale como está guardado (apellidos y luego nombres, normalmente en mayúsculas), con los espacios colapsados. Mientras cargan los datos del ERP, el título muestra el nombre de H360 y cambia cuando llegan.

## 6. Pruebas

Backend (Jest con modelos simulados; nada se conecta al ERP ni a la base):

- **`src/h360/services/__tests__/karingsoft.resumen.test.js`:**
  - la consulta trae `AS ser_querido` con la expresión de `NOMBRE_SQL`, con la opción y sin ella;
  - `ser_querido` sale con los espacios colapsados, y `null` cuando viene vacío o en blanco;
  - las comparaciones de un resumen completo incluyen `ser_querido`.
- **`tests/datosServicio.test.js`:**
  - `armar` pide el resumen con `{ conContratante: true }` y entrega `ser_querido` y `contratante` por homenaje (`null` sin orden);
  - `deContrato` no cambia su salida (su `servicio` no trae `ser_querido`);
  - `contratanteDe` devuelve el contratante;
  - con contrato vacío devuelve `null` sin leer el ERP;
  - devuelve `null` si el ERP no está configurado, si falla o si pasa el tope de 10 s.
- **`tests/salas.service.test.js` (atender):**
  - ERP completo → la persona sale del ERP y el log dice `origen=ERP`;
  - ERP `null` → la persona sale de H360 (`origen=H360`);
  - ERP con nombre y sin teléfono válido, y H360 completo → 422 `TELEFONO_REQUERIDO` (no se mezclan);
  - ERP con nombre y sin teléfono, más `body.telefono` → nombre del ERP y teléfono escrito;
  - homenaje ya vinculado → no llama a `contratanteDe`;
  - el ERP se lee antes de abrir la transacción;
  - `clienteDe` incluye `nombre`.

GenFlow (Vitest):

- **`src/utils/__tests__/personasSala.spec.js`:** las reglas de §4.1.
- **`SalasVelacion.spec.js`:**
  - el título usa el ser querido del ERP y, sin él, el de H360;
  - la línea Contratante en sus tres estados;
  - la línea Solicitante;
  - el botón Atender queda deshabilitado mientras carga.
- **`AtenderContratanteModal.spec.js`:**
  - muestra al contratante del ERP;
  - sin él, muestra al solicitante con la nota;
  - el formulario se prellena con `aAtender`.
- **`GestionesSalaModal.spec.js`:** el encabezado usa `cliente.nombre`.

## 7. Fuera de alcance

- Buscar una columna de "solicitante" en el ERP: no hay una conocida.
- Renombrar los campos `contratante_*` de la lista de homenajes.
- La ficha del cliente: ni `OrdenServicioCliente` ni la línea "homenaje de …" de `FichaCliente.vue`.

## 8. Publicación

- No lleva migración.
- **Orden:** primero el backend (el usuario corre `deploy-mantix`) y enseguida GenFlow.
  - El GenFlow viejo ignora los campos nuevos.
  - Entre las dos publicaciones, la ventana vieja muestra al solicitante, pero el backend nuevo ya atiende al contratante del ERP. Por eso GenFlow se publica justo después.
- **Pruebas antes de la prueba real:** el SQL contra el ERP solo se prueba con simulaciones. La prueba real la hace el usuario con una sala en curso, revisando:
  - el ser querido;
  - el contratante, comparado con el R-34 de la misma orden;
  - el solicitante;
  - atender una sala.
