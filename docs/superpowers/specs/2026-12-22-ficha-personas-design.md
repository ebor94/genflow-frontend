# Ficha del cliente: ser querido, contratante y solicitante de la orden, y exhumaciones por cédula

Fecha: 2026-12-22. Pedido del usuario tras publicar la orden de parque (backend edc25f8, GenFlow d37535f).

## 1. Qué se pide

1. En `/prenec/cliente/:id` (también en SVC, que reutiliza la ficha), la tarjeta **"Contrato N"** (`OrdenServicioCliente`, la orden de salas del ERP) muestra el **ser querido**, el **contratante** y el **solicitante**. Hoy solo muestra al contratante.
2. En la tarjeta de la **orden de parque** (`OrdenParqueCliente`) salen también las **exhumaciones de los lotes hallados por cédula** del fallecido, con la marca "por cédula" que ya tienen esos lotes.

Decisiones del usuario:
- El ser querido va en la primera línea, debajo del título.
- Las exhumaciones por cédula llevan la marca "por cédula".

## 2. Quién es quién

- **Ser querido:** el nombre del fallecido de la orden en el ERP Karingsoft. `karingsoft.resumenServicios` ya lo trae (`ser_querido`, con `NOMBRE_SQL`) y las tarjetas de Salas ya lo usan (spec 2026-12-09).
- **Contratante:** el cotizante de la orden en el ERP. Ya se muestra y no cambia.
- **Solicitante:** el contacto de la asistencia en H360 (`asistencias.nombre_contacto` y `asistencias.telefono_contacto`), igual que en Salas (spec 2026-12-09). Si varias asistencias tienen ese contrato, se usa la más reciente (mayor `id`) que tenga nombre o teléfono.
- **Nunca se mezclan el ERP y H360.** Si el contratante no tiene teléfono, no se usa el del solicitante: es otra persona.

## 3. Backend (mantix-backend)

### 3.1 `src/sv/services/homenajesSala.repo.js`

Función nueva `solicitanteDeContrato(contrato)`:
- Una consulta a `asistencias` con `:contrato` como reemplazo (nunca concatenado): la fila de mayor `id` con `a.contrato = :contrato` y nombre o teléfono no vacíos (sin contar espacios).
- Devuelve `{ nombre_contacto, telefono_contacto }` de esa fila, o `null` si no hay.
- Se exporta junto a las demás.

`asistenciasConContrato` no cambia.

### 3.2 `src/sv/services/datosServicio.js` — `deContrato(contrato)`

- Lee en paralelo, como hoy, las exequias de H360 y el ERP, y además el solicitante (`repo.solicitanteDeContrato`).
- Devuelve `{ erp_error, encontrada, servicio, ser_querido, contratante, solicitante }`:
  - `ser_querido`: `orden?.ser_querido ?? null` (texto o `null`).
  - `contratante`: como hoy.
  - `solicitante`: `{ nombre, telefono }`, cada uno recortado y `null` si queda vacío (el nombre con los espacios repetidos reducidos a uno). Si los dos quedan vacíos o no hay fila, `null`. No depende del ERP: sale aunque el ERP falle o no conozca la orden.
- `servicio` no cambia: no trae ni `ser_querido`, ni `contratante`, ni `solicitante`. Así `DatosServicio` y las tarjetas de Salas quedan igual.
- Si la lectura de H360 falla, `deContrato` lanza como hoy (la ruta responde 500 y la tarjeta muestra su aviso).

### 3.3 `src/sv/controllers/prospectos.controller.js` — `ordenServicio`

- Sin número válido responde `{ contrato: null, encontrada: null, erp_error: null, servicio: null, ser_querido: null, contratante: null, solicitante: null }`.
- Con número, como hoy: `{ contrato, ...datos }`.
- El log `[PROSPECTO_ORDEN]` no cambia: solo identificadores.

### 3.4 `src/h360/services/karingsoft.service.js` — exhumaciones de `ordenParque`

- La consulta de exhumaciones sigue los mismos lotes que la lista de lotes: por número de orden o por el `id_fallecido` de la orden de parque.

  ```sql
  WHERE e.orden_servicio_parque = @p_orden
     OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l
                          WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden
                             OR l.id_fallecido IN (SELECT o.id_fallecido FROM salas_ordenes o
                                                    WHERE o.orden_servicio = @p_orden AND o.tipo = 1 AND o.id_fallecido > 0))
  ```

- Columna nueva `vinculo`, calculada en el SQL (no en JS: la lista de lotes llega hasta 20 y una exhumación de un lote que quedó fuera perdería la marca):

  ```sql
  CASE WHEN e.orden_servicio_parque = @p_orden
         OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l
                              WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden)
       THEN 'orden' ELSE 'cedula' END AS vinculo
  ```

- Cada exhumación se arma con `vinculo: f.vinculo === 'cedula' ? 'cedula' : 'orden'` (igual que los lotes), más `fecha`, `procedimiento` y `observaciones` como hoy.
- Sigue siendo una sola petición al ERP, con `TOP 20`, `ORDER BY e.fecha` y el parámetro `@p_orden` (VarChar 20).

## 4. GenFlow (crm-frontend)

### 4.1 `src/components/crm/OrdenServicioCliente.vue`

Orden de las líneas de la tarjeta:
1. Título "Contrato N" (sin cambio).
2. Aviso del ERP y "El ERP no tiene la orden…" (sin cambio).
3. **Ser querido** (`data-testid="orden-ser-querido"`): `Ser querido: {nombre}`. Solo si `datos.ser_querido` tiene texto.
4. `DatosServicio` (sin cambio).
5. Contratante (`orden-contratante`, sin cambio).
6. **Solicitante** (`data-testid="orden-solicitante"`): `Solicitante: {nombre o "Sin nombre registrado"}` y, si hay, `· {teléfono}`, con el mismo estilo de la línea del contratante. Solo si `datos.solicitante` existe.

Al reintentar se conserva lo que ya se ve, como hoy.

### 4.2 `src/components/crm/OrdenParqueCliente.vue`

- Cada exhumación pasa a `{ porCedula, texto }`, como los lotes (`porCedula: e.vinculo === 'cedula'`).
- Dentro del `<li data-testid="parque-exhumacion">`: la marca `<span data-testid="exhumacion-por-cedula">por cédula</span>` con las mismas clases que `lote-por-cedula`, solo si `porCedula`, y el texto en `<span data-testid="exhumacion-texto">`.
- Las exhumaciones sin texto se siguen omitiendo.

## 5. Casos

- **ERP caído o sin configurar:** sin ser querido ni contratante, con el aviso del ERP como hoy. El solicitante sale si H360 lo tiene.
- **El ERP no conoce la orden:** "El ERP no tiene la orden…", sin ser querido ni contratante. El solicitante sale si H360 lo tiene.
- **Solo teléfono del solicitante:** "Solicitante: Sin nombre registrado · teléfono".
- **Sin datos:** la línea no aparece.
- **Lote por cédula sin exhumaciones:** nada cambia.
- **Compatibilidad:** con el backend viejo, GenFlow no recibe los campos nuevos y simplemente no muestra esas líneas ni marcas. El backend nuevo con el GenFlow viejo solo agrega campos que nadie lee.

## 6. Pruebas

Backend (jest):
- `tests/homenajesSala.repo.test.js`: `solicitanteDeContrato` consulta con `:contrato`, toma la de mayor `id` con datos y devuelve `null` sin filas.
- `tests/datosServicio.test.js` (`deContrato`): devuelve `ser_querido` y `solicitante`; el solicitante sale con el ERP caído y con la orden no encontrada; `null` sin datos; nombre recortado y sin espacios repetidos; `servicio` sigue sin `ser_querido` (la prueba existente se conserva).
- `tests/prospectosOrdenServicio.routes.test.js`: la respuesta sin número trae `ser_querido: null` y `solicitante: null`.
- `src/h360/services/__tests__/karingsoft.parque.test.js`: el WHERE nuevo de exhumaciones, la columna `vinculo` y su mapeo (`'cedula'` y `'orden'`).

GenFlow (Vitest):
- `OrdenServicioCliente.spec.js`: la línea del ser querido va antes de los datos del servicio; la del solicitante después de la del contratante; "Sin nombre registrado"; sin datos no aparecen.
- `OrdenParqueCliente.spec.js`: la exhumación por cédula lleva la marca y la de la orden no.

## 7. Restricciones

- Los logs llevan solo identificadores: ni nombres, ni teléfonos, ni números de orden.
- No se leen campos nuevos del ERP. De H360 solo el nombre y el teléfono del contacto.
- Textos exactos: "Ser querido:", "Solicitante:", "Sin nombre registrado", "por cédula".
- Sin migración.
- Publicación: backend primero (deploy-mantix lo corre el usuario) y después GenFlow con `publicar-genflow.sh`.

## 8. Fuera de alcance

- Las tarjetas de Salas: no cambian.
- Tomar el ser querido de H360 cuando el ERP no lo tiene.
- La línea "homenaje de …" de la visita en sala de `FichaCliente.vue`.

## 9. Primera prueba con datos reales

- Un cliente con N.º de orden de salas: comparar el ser querido y el contratante con el ERP, y el solicitante con la asistencia de H360.
- Una orden de parque con un lote por cédula que tenga exhumaciones: que salgan con la marca.
