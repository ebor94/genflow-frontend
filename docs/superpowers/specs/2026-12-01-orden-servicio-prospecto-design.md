# Número de orden (contrato) del prospecto — diseño

Fecha: 2026-12-01. Estado: aprobado con el usuario (enfoque A).

**Para qué:** que el asesor anote en los datos comerciales del prospecto el número de la orden de servicio del ERP Karingsoft y que, al abrir la ficha, vea los datos de ese servicio como en `/prenec/salas`:
- contrato;
- convenio;
- tipo de servicio;
- exequias;
- destino final;
- observaciones;
- contratante.

**Decisiones del usuario:**
- **El campo es opcional.** Se escribe en "Datos comerciales" al crear el prospecto y al editarlo.
- **Desde Salas se llena solo.** Al atender al contratante desde Salas de velación, el contrato del homenaje se copia al prospecto, pero solo si su campo estaba vacío.
- **Enfoque A.** La ficha carga como hoy y luego pide los datos del ERP a una ruta propia, como la pantalla de salas. Si el ERP tarda o se cae, la ficha no se frena.

**Descartados:**
- **B. Meter los datos del ERP en la carga del prospecto.** Cada ficha esperaría al ERP.
- **C. Guardar una copia de los datos del ERP.** La copia se desactualiza.

**"Contrato SAP" (`prosp_sap_contrato_id`) no cambia.** Es otra columna, que GenFlow nunca llena.

## 1. Base de datos

Migración `src/sv/migrations/032_prospecto_orden_servicio.sql`, en `mantix-backend`.

- **Columna nueva:** `prosp_orden_servicio VARCHAR(20) NULL`, después de `prosp_sap_contrato_id`, en `sv_crm_prospectos`.
  - El largo es el mismo de `orden_servicio` en el ERP (`MAX_CONTRATO = 20` en `karingsoft.service`).
- **Idempotente:** si la columna ya existe, solo informa. Usa el mismo patrón `information_schema` + `PREPARE` de `012_renovaciones.sql`.
- **Sin índice:** no hay búsqueda por número de orden.
- **La corre el usuario en Workbench** (con `USE serfuweb;`), antes de desplegar el backend.

## 2. Backend

Código en `mantix-backend`, worktree `.wt/mantix-backend-orden-erp`, rama `feat/orden-servicio-prospecto`, desde `origin/main` (hoy 62a224d).

### 2.1 Modelo y validación

- **`src/sv/models/Prospecto.js`:** `prosp_orden_servicio: { type: DataTypes.STRING(20) }`.
- **`src/sv/validations/crm.validation.js`:** en `prospectos.create` y en `prospectos.update`:
  ```js
  prosp_orden_servicio: Joi.string().trim().max(20).pattern(/^\S+$/).allow('', null)
  ```
  - Con espacios por dentro o más de 20 caracteres responde 422 "Datos inválidos".

### 2.2 Crear y editar (`src/sv/services/prospectos.service.js`)

- **`crear`:** guarda `prosp_orden_servicio: payload.prosp_orden_servicio || null`. El texto vacío queda como null.
- **`actualizar`:**
  - `prosp_orden_servicio` entra en `editables`. Si llega `''`, se guarda null.
  - También entra en `CAMPOS_REGISTRADOS`, así que cada cambio queda en `sv_crm_cambios_datos`, como la fuente o el punto. `cd_campo` es `VARCHAR(40)`, así que el nombre cabe.
- **Nada más cambia:** las listas, el panel del día y la agenda no muestran el número.

### 2.3 Salas: se copia el contrato al atender (`src/sv/services/salas.service.js`, `atender`)

El homenaje en curso ya trae `contrato` (`homenajesSala.repo`, columna `a.contrato` de las asistencias de H360).

- **Qué contrato se copia:** el de `h.contrato` sin espacios al inicio ni al final.
  - Si queda vacío, tiene espacios por dentro o pasa de 20 caracteres, no se copia nada.
- **Prospecto nuevo:** el `SvProspecto.create` incluye `prosp_orden_servicio`. Como los demás datos de la creación, no deja registro de cambios.
- **Prospecto activo que ya existía:**
  - Si su `prosp_orden_servicio` está vacío, se actualiza dentro de la misma transacción.
  - La condición de "vacío" va también en el WHERE del UPDATE. Así, un número que alguien guardó desde la ficha en ese mismo instante no se pisa. El registro de cambios se escribe solo si de verdad se actualizó la fila (ajuste de la revisión final).
  - El cambio queda con `registrarCambios`: `entidad: 'prospecto'`, `campos: ['prosp_orden_servicio']`, a nombre del asesor que atiende (`user.usr_id`).
  - Si el campo ya tenía un número, no se toca.
- **Lo que no cambia:** si el homenaje ya estaba vinculado (`existente`), la respuesta sale como hoy y no se toca el prospecto. El log `[SALA_ATENDER]` también sigue igual.

### 2.4 ERP: contratante de la orden (`src/h360/services/karingsoft.service.js`)

- **`resumenServicios(contratos, { conContratante = false } = {})`.** Recibe una opción nueva.
- **Sin la opción** (así llama salas), la consulta y el resultado son idénticos a los de hoy.
- **Con `conContratante: true`**, `consultaResumen` agrega dos cosas:
  - un `OUTER APPLY (SELECT TOP 1 … FROM salas_ordenes so WHERE so.orden_servicio = o.orden_servicio)`, que trae el cotizante;
  - dos columnas: `contratante` (nombres, primer apellido y segundo apellido del cotizante) y `contratante_telefono` (`telefonos_cotizante`; si está vacío, `telefono_servicio`; si también, `telefonos_reclama`).
- **Son las mismas expresiones de la cabecera del R-34** (`CONSULTA_R34_CABECERA`), que ya funcionan en producción. Ahí está comprobado que el contratante es el cotizante.
- **Qué devuelve:** `armarResumen` agrega `contratante: { nombre, telefono }` solo cuando la opción está activa. Es null si los dos están vacíos.
- **El teléfono se entrega tal como está en el ERP:** puede traer más de un número.

### 2.5 Datos del servicio de un contrato (`src/sv/services/datosServicio.js`)

Función nueva `deContrato(contrato)`, que reutiliza las reglas de salas:

1. **Exequias de H360.**
   - Una función nueva de `homenajesSala.repo`, `asistenciasConContrato(contrato)`, devuelve los ids de las asistencias con ese contrato.
   - Después se usa `repo.exequiasDe(ids)`, que ya deja fuera las canceladas, y cada una pasa por el mismo `exequiaH360` de salas.
2. **ERP.** `leerErp([contrato], { conContratante: true })` lee con el mismo tope de 10 s y el mismo `ERP_ERROR`.
   - `leerErp` recibe además la etiqueta del log: salas sigue con `[SALA_SERVICIOS]` y esta lectura usa `[PROSPECTO_ORDEN]`.
   - Los logs solo dicen cuántos contratos y cuánto tardó, nunca nombres ni teléfonos.
3. **Exequias:** las de H360; si no hay, la del ERP (`origen: 'ERP'`).

Devuelve:

```js
{
  erp_error,        // null o 'No se pudieron leer los datos del ERP.'
  encontrada,       // true si el ERP conoce la orden; false si no; null si el ERP falló
  servicio: { convenio, tipo_servicio, exequias, destino_final, observaciones },
  contratante       // { nombre, telefono } o null
}
```

- **Un error de la base propia sube.** Uno del ERP no: se avisa con `erp_error`, como en salas.

### 2.6 Ruta nueva: `GET /api/sv/prospectos/:id/orden-servicio`

- **Dónde:** en `src/sv/routes/prospectos.routes.js`, junto a `/:id/ventas`. Se atiende con `prospectos.controller.ordenServicio`.
- **Id y alcance:** el id debe tener solo cifras.
  - Prospecto que no existe: 404 "Prospecto no encontrado".
  - Alcance: el mismo de la ficha, `fueraDeAlcance(req.user, req.scope, p)`. Fuera del alcance responde 403.
  - `p` sale de una sola consulta: los campos de alcance de `obtenerAlcance` (`prosp_id`, `prosp_asesor_id`, `prosp_grupo_id`, `prosp_area_id`) más `prosp_orden_servicio`. `obtenerAlcance` no cambia: lo usan las gestiones y las ventas.
- **Sin número de orden** responde `{ contrato: null, encontrada: null, erp_error: null, servicio: null, contratante: null }`. No consulta ni H360 ni el ERP.
- **Con número de orden** responde `{ contrato, ...deContrato(contrato) }`.
- **Solo lee:** no escribe en el ERP, en H360 ni en sv.
- **Deja rastro de quién consultó** (decisión del usuario en la revisión final):
  - Cualquier asesor puede anotar cualquier número de orden en un prospecto suyo y ver el contratante de esa orden.
  - Por eso cada consulta al ERP deja en el log `[PROSPECTO_ORDEN] prosp_id=… usr_id=… encontrada=…`. Lleva solo identificadores: ni el número de orden, ni nombres, ni teléfonos.
  - No deja línea cuando responde 404 o 403, ni cuando el prospecto no tiene número.

## 3. GenFlow

Código en `crm-frontend`, worktree `.wt/crm-frontend-orden-erp`, rama `feat/orden-servicio-prospecto`, desde main 50b9f52.

### 3.1 Escribir el número

El campo se llama "Número de orden (contrato)", es opcional, admite hasta 20 caracteres y muestra el ejemplo "Ej. 42662". Al enviar, GenFlow le quita todos los espacios.

- **`src/components/crm/NuevoProspecto.vue`:** el campo va en el bloque "🎯 Datos comerciales", dentro de la grilla de Fuente, Punto, Estado y Prioridad. Si queda vacío, no se envía.
- **`src/components/crm/EditarComercialModal.vue`:**
  - El mismo campo, después de Prioridad. El comentario del archivo lo menciona.
  - En `cambios` solo se envía si cambió. Vacío se envía como null.

### 3.2 Ver los datos en la ficha (`src/views/prenecesidad/FichaCliente.vue`)

La ficha la comparten Prenecesidad y SVC.

- **Tarjeta "Comercial":** la fila "N.º de orden" con `p.prosp_orden_servicio`, solo si tiene número.
- **Componente nuevo `src/components/crm/OrdenServicioCliente.vue`:**
  - Recibe `prospId` y `contrato`.
  - Va después de la sección de Contacto y Comercial y antes de "Productos de interés", solo si el prospecto tiene número.
  - Pide `prospectosApi.ordenServicio(id)` al montarse y cada vez que cambia el número, por ejemplo después de editarlo.
  - Muestra, en una tarjeta `sv-card`:
    - **Título:** "Contrato 42662".
    - **Datos del servicio:** `<DatosServicio :servicio :cargando />`, el mismo componente de salas, sin cambios.
    - **Contratante:** "Contratante: nombre · teléfono", si el ERP lo trae.
  - **Si el ERP falla:** el aviso "No se pudieron leer los datos del ERP." con el botón "Reintentar", como en salas, y debajo las exequias de H360 que hayan llegado.
  - **Si el ERP no conoce la orden:** "El ERP no tiene la orden 42662. Revisa el número." Si H360 tiene exequias para ese contrato, se muestran debajo.
  - **Si la petición misma falla** (red, 403, 500): "No se pudieron cargar los datos de la orden." con "Reintentar". La ficha sigue sirviendo.
- **`src/api/prospectosApi.js`:** `ordenServicio(id)` → `GET /prospectos/:id/orden-servicio`.

## 4. Pruebas

### Backend (Jest)

- **Validación:** con `'42662'` se acepta en crear y en editar. Con `''` y con null también.
  - Con `'42 662'` o con 21 caracteres responde 422.
- **`prospectos.service`:**
  - `crear` guarda el número; con `''` guarda null.
  - `actualizar` lo guarda y registra el cambio. Si no cambió, no escribe registro.
- **`salas.service.atender`:**
  - Con prospecto nuevo, crea con el contrato del homenaje.
  - Con prospecto existente vacío, lo llena y registra el cambio.
  - Con prospecto existente que ya tenía número, no lo toca.
  - Con contrato vacío o inválido en el homenaje, no copia nada.
- **`karingsoft.resumenServicios`:**
  - Sin la opción, el SQL no menciona `cotizante` ni `salas_ordenes so`, y el resultado no trae `contratante`.
  - Con la opción, trae `contratante`. Si están vacíos, es null.
- **`datosServicio.deContrato`:**
  - Exequias de H360 primero y la del ERP si H360 no tiene.
  - `encontrada` en true, false y null.
  - Con el ERP caído o pasado del tope, `erp_error` y las exequias de H360.
  - Una falla de la base propia sube.
- **Ruta:**
  - 404 con id inválido o prospecto que no existe; 403 fuera del alcance.
  - Sin número, null sin llamar a `deContrato`.
  - Con número, la respuesta de `deContrato` con el contrato.

### GenFlow (Vitest)

- **`NuevoProspecto`:** envía `prosp_orden_servicio` sin espacios. Si quedó vacío, no lo envía.
- **`EditarComercialModal`:** envía el número cuando cambió y null al borrarlo. Si no cambió, no lo envía.
- **`OrdenServicioCliente`:**
  - Muestra "Contrato …", los datos y el contratante.
  - El aviso del ERP con "Reintentar", que vuelve a pedir.
  - El texto de orden no encontrada.
  - Vuelve a pedir cuando cambia el número.
- **`FichaCliente`:** sin número no aparece ni la fila ni la tarjeta. Con número aparecen las dos.

## 5. Publicación

Con el sí del usuario en cada paso.

1. **Migración 032 en Workbench.**
2. **Despliegue del backend (`deploy-mantix`).** Debe ir después de la migración: el modelo lee la columna, y sin ella toda lectura de prospectos fallaría.
3. **Publicación de GenFlow.** Antes del backend no rompe nada, porque el backend actual descarta los campos que no conoce (`stripUnknown`). Pero el número no se guardaría y la ruta nueva daría 404.

**Reversión:**
1. Primero GenFlow.
2. Después el backend.
3. La columna puede quedarse.

## 6. Fuera de alcance

- Empresariales (`FichaEmpresa`), que no usa este formulario.
- Buscar o filtrar prospectos por número de orden.
- Validar el número contra el ERP al guardarlo.
- Cambiar o quitar "Contrato SAP".
- Mostrar los datos del ERP en listas, panel del día o agenda.
