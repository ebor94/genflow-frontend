# Motivo de no compra y día de pago (Prenecesidad)

Fecha: 2026-12-03 · Repos: `mantix-backend` y `crm-frontend` (GenFlow) · Rama: `feat/motivo-no-compra-dia-pago`

## Qué se pide

1. Cuando un cliente de Prenecesidad pasa a **Descartado**, anotar el motivo de no compra.
2. Cuando se cierra la venta, anotar el **día del mes en que el cliente paga**. Más adelante se usará para la gestión de cobro. La ficha lo muestra cuando el cliente lo tiene.

Decisiones del usuario:

- El motivo se pide solo al pasar a **Descartado**, no en otros estados finales.
- El motivo es obligatorio y hay una opción "Otro".
- El día de pago es un día del mes, de 1 a 31.
- El día es obligatorio al cerrar.
- El asesor lo corrige desde la ficha.
- Se usa el enfoque 1: columnas nuevas y listas fijas en el código, con el día de pago guardado en el cliente.

## Parte 1 · Motivo de no compra

### Cuándo se pide

En "Registrar gestión", si el cliente es del área **PRENEC** y el estado elegido en "Cambiar estado a..." tiene el código `DESCARTADO`, aparece el campo **"Motivo de no compra \*"**. Esto vale también al registrar la gestión desde Salas, que usa el mismo formulario y llega a `gestiones.crear`.

Opciones. El código se guarda; el nombre es lo que se ve:

| Código | Nombre |
|---|---|
| `SITUACION_ECONOMICA` | Situación económica |
| `TRASLADO_RESTOS` | Traslado de restos a otro cementerio |
| `COMPRA_EN_EL_MOMENTO` | Compra en el momento de realizar el proceso |
| `PROBLEMAS_FAMILIARES` | Problemas familiares |
| `OTRO` | Otro |

### Reglas, iguales en GenFlow y en el servidor

- **Sin motivo no se guarda.**
  - GenFlow avisa "Escoge el motivo de no compra".
  - El servidor responde 422 `VALIDATION_ERROR`: "Escoge el motivo de no compra. Si no ves ese campo, recarga GenFlow".
- **Con `OTRO`, el comentario es obligatorio.** Con el comentario vacío o solo espacios:
  - El formulario muestra "Escribe el motivo en el comentario".
  - El servidor responde 422: "Con «Otro», escribe el motivo en el comentario".
- **Un motivo enviado sin descartar se rechaza.** Esto incluye otro estado, sin cambio de estado o un `DESCARTADO` de otra área. El servidor responde 422: "El motivo de no compra solo se registra al descartar un cliente de Prenecesidad". GenFlow no lo envía en esos casos.
- **Un código que no está en la lista** lo rechaza la validación Joi.

### Qué se guarda

- `sv_crm_gestiones.gest_motivo_no_compra` guarda el motivo en la gestión que descarta. Es la historia: no se modifica.
- `sv_crm_prospectos.prosp_motivo_no_compra` es el motivo actual del cliente:
  - Se escribe en la misma transacción de la gestión que lo descarta.
  - Vuelve a `NULL` cuando una gestión posterior cambia el estado a otro que no es `DESCARTADO`. Es la reactivación.
  - No cambia en una gestión sin cambio de estado.

### Dónde se ve

- **Ficha del cliente:** junto a la píldora del estado, *Motivo: Situación económica*, cuando `prosp_motivo_no_compra` tiene valor.
- **Historial de gestiones** (`HistorialItem`): en la gestión que lo tiene, la línea *Motivo de no compra: …*. Se ve donde se use ese componente.

### Crear un cliente ya descartado

En Prenecesidad, "Nuevo cliente" deja de ofrecer `DESCARTADO` como estado inicial. El servidor rechaza crear un prospecto PRENEC con ese estado: "Un cliente nuevo no puede quedar descartado: créalo y descártalo con una gestión para anotar el motivo". Es la misma regla que ya existe para el estado ganado donde se registran ventas.

### Fuera de alcance

- Las cargas masivas siguen creando clientes sin motivo. Usan su propio camino: el Excel de telemercadeo y las listas.
- Las demás áreas no cambian.
- No hay informe de motivos; queda para cuando se pida.

## Parte 2 · Día de pago

### Al cerrar la venta

En la sección "🧾 Productos vendidos" de "Registrar gestión" aparece **"Día de pago de cada mes \*"**, un select con las opciones 1 a 31. Vale también desde Salas.

- Llega puesto con `prosp_dia_pago` si el cliente ya tiene uno.
- **Es obligatorio.**
  - GenFlow avisa "Escoge el día de pago".
  - En el servidor, la validación Joi acepta `venta.dia_pago` como entero de 1 a 31, y `ventas.registrarAlCerrar` lo exige. Si falta, responde 422: "Escoge el día de pago. Si no ves ese campo, recarga GenFlow". La revisión va en el servicio porque GenFlow muestra el mensaje del servicio; ante un error de Joi solo mostraría "Datos inválidos".
- `ventas.registrarAlCerrar` guarda el día en `sv_crm_prospectos.prosp_dia_pago`, en la misma transacción de la venta. Si el valor cambió, también cuando antes era vacío, lo anota en el historial de cambios (`registrarCambios`, entidad `prospecto`, campo `prosp_dia_pago`) a nombre de quien registra.

### Dónde se ve

En la ficha, en el bloque Comercial, aparece la fila **"Día de pago: 15 de cada mes"** (`data-testid="dato-dia-pago"`). Solo se muestra si `prosp_dia_pago` tiene valor.

### Cómo se corrige

En "Editar datos comerciales" aparece el select **"Día de pago (cada mes)"**, con las opciones "Sin día" y 1 a 31.

- Se muestra si el cliente ya tiene día, o si es de PRENEC y su estado es ganado.
- `PUT /prospectos/:id` acepta `prosp_dia_pago`: un entero de 1 a 31, o `null`.
- Entra en los campos editables y en `CAMPOS_REGISTRADOS`, así que cada cambio queda en el historial de cambios.
- Los clientes que cerraron antes de este cambio no tienen día; el asesor se lo pone aquí.

### Para el cobro, más adelante

El día se guarda tal cual, de 1 a 31. Qué hacer con los días 29 a 31 en los meses cortos se decide al construir la gestión de cobro.

## Base de datos · migración 033

`033_motivo_no_compra_dia_pago.sql` es idempotente, con el mismo patrón de la 032: revisa `information_schema` columna por columna.

- `sv_crm_gestiones.gest_motivo_no_compra VARCHAR(30) NULL`
- `sv_crm_prospectos.prosp_motivo_no_compra VARCHAR(30) NULL`
- `sv_crm_prospectos.prosp_dia_pago TINYINT UNSIGNED NULL`

Debe correr **antes** del deploy del backend. Los modelos leen las columnas en cada consulta, y `sync` usa `alter: false`.

## Piezas

### Backend

- **`src/sv/utils/motivosNoCompra.js`:** `MOTIVOS_NO_COMPRA` (los cinco códigos), `MOTIVO_OTRO` y `ESTADO_DESCARTADO = 'DESCARTADO'`.
- **Modelos:** `SvGestion` con `gest_motivo_no_compra`; `SvProspecto` con `prosp_motivo_no_compra` y `prosp_dia_pago`.
- **Validaciones:**
  - `gestiones.create` y `salas.visita` aceptan `gest_motivo_no_compra`, que debe ser uno de los códigos o `null`.
  - `ventas.venta` acepta `dia_pago` (1 a 31); `registrarAlCerrar` lo exige.
  - `prospectos.update` acepta `prosp_dia_pago`.
- **`salas.service.registrarVisita`:** pasa `gest_motivo_no_compra` a `gestiones.crear`.
- **`gestiones.service.crear`:**
  - Aplica las reglas del motivo dentro de la transacción: área del prospecto, código del estado nuevo y comentario.
  - Guarda el motivo en la gestión.
  - Actualiza o limpia `prosp_motivo_no_compra` con el resto del `prospUpdate`.
- **`ventas.service.registrarAlCerrar`:** guarda `prosp_dia_pago` y registra el cambio.
- **`prospectos.service`:**
  - `crear` rechaza el estado inicial `DESCARTADO` en PRENEC.
  - `actualizar` acepta y registra `prosp_dia_pago`.

### GenFlow

- **`src/utils/motivosNoCompra.js`:** la lista con código y nombre, y `nombreMotivoNoCompra(codigo)`.
- **`RegistrarGestion.vue`:**
  - Muestra el select del motivo y vuelve obligatorio el comentario con "Otro".
  - Agrega el select del día en la sección de venta.
  - Envía `gest_motivo_no_compra` solo al descartar en PRENEC, y `venta.dia_pago`.
  - Si cambia el estado, el motivo elegido se borra.
- **`NuevoProspecto.vue`:** quita `DESCARTADO` de los estados iniciales en PRENEC.
- **`FichaCliente.vue`:** el motivo junto al estado y la fila del día de pago.
- **`HistorialItem.vue`:** la línea del motivo.
- **`EditarComercialModal.vue`:** el select del día, enviado solo si cambió.

## Pruebas

**Backend (Jest):**

- Descartar en PRENEC: sin motivo, con motivo y con `OTRO`, tanto con comentario como sin él.
- Un motivo enviado sin descartar.
- `DESCARTADO` de otra área enviado con motivo.
- Reactivar: el motivo del cliente vuelve a `NULL`.
- Una gestión sin cambio de estado conserva el motivo.
- Cerrar la venta sin `dia_pago` y con `dia_pago`: se guarda y queda el registro de cambio.
- Cerrar de nuevo con el mismo día: no hay registro.
- Salas pasa el motivo.
- `crear` con `DESCARTADO` en PRENEC.
- `actualizar` con `prosp_dia_pago`.

**GenFlow (Vitest):**

- El motivo aparece y desaparece según el estado y el área.
- La obligatoriedad, y "Otro" sin comentario.
- El payload con y sin motivo.
- El día viene precargado y es obligatorio en la venta.
- La ficha muestra el motivo y el día.
- El historial muestra el motivo.
- El modal de edición muestra el día y envía solo los cambios.
- "Nuevo cliente" sin `DESCARTADO` en PRENEC.

## Antes de publicar

El usuario corre en Workbench esta consulta de solo lectura. Confirma que el estado "Descartado" de cada grupo de Prenecesidad tiene el código `DESCARTADO`:

```sql
USE serfuweb;
SELECT g.grupo_id, g.grupo_nombre, e.estado_id, e.estado_codigo, e.estado_nombre,
       e.estado_es_final, e.estado_es_ganado, e.estado_activo
  FROM sv_cfg_estados_gestion e
  JOIN sv_cfg_grupos_trabajo g ON g.grupo_id = e.estado_grupo_id
  JOIN sv_cfg_areas_negocio a  ON a.area_id  = g.grupo_area_id
 WHERE a.area_codigo = 'PRENEC'
 ORDER BY g.grupo_id, e.estado_orden;
```

## Publicación

1. El usuario corre la migración 033 en Workbench.
2. Push del backend, después de revisar que `origin/main` sea ancestro.
3. El usuario corre `deploy-mantix`.
4. Se publica GenFlow con `publicar-genflow.sh`.

Cada paso lleva el sí del usuario. Para revertir: primero GenFlow, después el backend.

Mientras el backend nuevo convive con un GenFlow viejo en caché, cerrar una venta o descartar en PRENEC falla con el aviso de recargar. Es el comportamiento buscado: así no quedan ventas sin día ni descartes sin motivo.
