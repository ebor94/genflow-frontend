# Contratante y solicitante de la orden según KaringSoft

Fecha: 2026-12-24. Corrección pedida por el usuario con las pantallas de KaringSoft del contrato 42799, después de publicar los cuatro ajustes del 2026-12-22.

## 1. Qué se pide

En la tarjeta **"Contrato N"** de `/prenec/cliente/:id` (`OrdenServicioCliente`), el ser querido, el contratante y el solicitante deben ser los mismos que muestra KaringSoft para esa orden. Hoy el contratante y el solicitante no coinciden.

Decisión del usuario: la corrección vale también para **Salas de velación**, tanto en las tarjetas como en **"Atender contratante"**, con la misma regla en todas partes.

## 2. Causa

Confirmada con el usuario para el contrato 42799:

- La orden de KaringSoft tiene un bloque **SOLICITANTE** con identificación, nombres, primer apellido, segundo apellido y teléfonos. Son los campos `*_cotizante` de `salas_ordenes`. Hoy el backend los muestra como **contratante** (spec 2026-12-01, 2026-12-09 y 2026-12-22). Para 42799, GenFlow muestra como contratante a la persona de ese bloque.
- El **TITULAR** de la orden (`salas_ordenes.id_titular`, con su nombre y teléfonos en `terceros`) es el contratante, pero hoy no se lee.
- El solicitante sale hoy del contacto de la asistencia en H360. La spec 2026-12-09 decía que el ERP no tenía una columna de solicitante; sí la tiene: es el bloque SOLICITANTE.

El ser querido (el fallecido de la orden, `NOMBRE_SQL`) ya es el correcto y no cambia.

## 3. Quién es quién

- **Ser querido:** el fallecido de la orden en el ERP. Sin cambio.
- **Contratante:** el titular de la orden: `terceros.nombre` y `terceros.telefonos` del tercero `salas_ordenes.id_titular`. Es el mismo JOIN de la orden de parque (`t.compania = so.compania AND t.tercero = so.id_titular`), que sale de la consulta que pasó el usuario.
- **Solicitante:** el bloque SOLICITANTE de la orden en el ERP, con las expresiones de hoy del cotizante:
  - nombre: `nombres_cotizante + primer_apellido_cotizante + segundo_apellido_cotizante`;
  - teléfono: `telefonos_cotizante`, o si está vacío `telefono_servicio`, o si está vacío `telefonos_reclama`.
  
  El solicitante del ERP cuenta solo si tiene nombre, igual que el contratante (decisión del usuario tras la revisión final: el teléfono puede venir de `telefono_servicio` o `telefonos_reclama`, que no son del bloque SOLICITANTE). Si el ERP no tiene solicitante con nombre, no responde o no conoce la orden, el solicitante es el contacto de la asistencia en H360, como hoy.
- **Nunca se mezclan.** Cada persona sale entera de una sola fuente. El teléfono de una persona no completa a otra.

## 4. Backend (mantix-backend)

### 4.1 `src/h360/services/karingsoft.service.js` — `resumenServicios`

- La opción `conContratante` pasa a llamarse `conPersonas`. Sin la opción, la consulta no lee ni el titular ni el bloque SOLICITANTE: no aparecen `salas_ordenes so`, `id_titular` ni `cotizante`. (El JOIN a `terceros` de la exequia y del destino final sigue como hoy.) El reporte de salas sigue sin la opción.
- Con la opción, un solo `OUTER APPLY` toma la primera fila de `salas_ordenes` del contrato (como hoy) con un `LEFT JOIN terceros` del titular y trae cuatro columnas:
  - `contratante`: `RTRIM(ti.nombre)`, como en las demás consultas que leen `terceros.nombre`;
  - `contratante_telefono`: `ti.telefonos` crudo, como en la orden de parque (no se conoce su tipo en el ERP y una función de texto sobre un tipo que no la admite tumbaría la consulta); se recorta en `armarResumen`;
  - `solicitante` y `solicitante_telefono`: las expresiones de hoy del cotizante, sin cambio, solo con otro nombre de columna.
- `armarResumen` con la opción devuelve, en cada orden:
  - `contratante: { nombre, telefono }`;
  - `solicitante: { nombre, telefono }`.
  
  Cada campo va recortado y `null` si queda vacío, y el nombre lleva los espacios repetidos reducidos a uno. Si los dos campos quedan vacíos, la persona es `null`.
- Los comentarios dicen quién es quién según la sección 3. El comentario de `CONSULTA_R34_CABECERA` no cambia (ver la sección 8).

### 4.2 `src/sv/services/datosServicio.js`

- `LECTURA_SALAS`, `LECTURA_PROSPECTO` y `LECTURA_ATENDER` piden `{ conPersonas: true }`. `LECTURA_REPORTE` no cambia.
- `armar` (tarjetas de Salas): cada servicio trae `ser_querido`, `contratante` y, nuevo, `solicitante`, los tres del ERP o `null`.
- `deContrato` (ficha): devuelve las mismas claves de hoy. `solicitante` es `orden?.solicitante` si tiene nombre; si no, el contacto de H360 (`solicitanteDe(contacto)`, sin cambio). H360 se sigue leyendo en paralelo con el ERP.
- `contratanteDe(contrato)` se reemplaza por `personasDe(contrato)`, que devuelve `{ contratante, solicitante }` del ERP. Cada uno es `null` si no hay. Si no llega contrato, devuelve los dos en `null` sin consultar. Nunca lanza: si el ERP falla o pasa el tope de 10 s, devuelve los dos en `null` y `leerErp` deja el motivo en el log, como hoy.

### 4.3 `src/sv/services/salas.service.js` — `atender`

A quién se atiende, en este orden:
1. Al **contratante** del ERP, si tiene nombre (`formatearNombre`). Origen `'ERP'`.
2. Si no, al **solicitante del ERP**, si tiene nombre (`formatearNombre`). Origen `'ERP_SOLICITANTE'`.
3. Si no, al **contacto de H360** (`h.contratante_nombre`, `h.contratante_telefono`). Origen `'H360'`.

- El rol para los mensajes es `contratante` con origen `'ERP'` y `solicitante` con los otros dos.
- La verificación de origen no cambia: si el cuerpo trae datos escritos y un `origen` distinto del calculado, responde 409 `PERSONA_CAMBIO`.
- El log `[SALA_ATENDER] … origen=` muestra uno de los tres valores.

### 4.4 `src/sv/validations/salas.validation.js`

`origen` acepta `'ERP'`, `'ERP_SOLICITANTE'` y `'H360'`.

## 5. GenFlow (crm-frontend)

### 5.1 `src/utils/personasSala.js`

`personasSala(h, servicio)` sigue devolviendo `{ serQuerido, contratante, solicitante, aAtender }`:
- `contratante`: como hoy (`servicio.contratante` si tiene nombre). Ahora es el titular.
- `solicitante`: `servicio.solicitante` del ERP si tiene nombre. Si no, el contacto de H360 (`h.contratante_nombre`, `h.contratante_telefono`), como hoy. `null` si ninguno tiene datos.
- `aAtender`: con la misma regla del backend (4.3):
  - el contratante con `origen: 'ERP'`;
  - si no, el solicitante del ERP con `origen: 'ERP_SOLICITANTE'`;
  - si no, el contacto de H360 con `origen: 'H360'`, aunque esté vacío (como hoy).

### 5.2 `src/components/salas/AtenderContratanteModal.vue`

- La etiqueta dice "Contratante" con origen `'ERP'` y "Solicitante" con los otros dos.
- La nota "Sin contratante en el ERP: se atiende al solicitante." (`data-testid="nota-solicitante"`) sale con cualquier origen distinto de `'ERP'`.
- Al escribir datos manda el `origen` de la persona mostrada, ahora con tres valores posibles.

### 5.3 Sin cambio de pantalla

- `OrdenServicioCliente.vue` (ficha) y `SalasVelacion.vue` (tarjetas) siguen con las líneas Ser querido, Contratante y Solicitante, iguales a hoy. Solo cambian sus comentarios de cabecera, que dicen de dónde sale cada persona.
- La ficha no necesita cambio de código: el backend ya entrega las personas correctas con las mismas claves.

## 6. Casos

- **Orden con titular y solicitante (42799):** contratante = el titular, con el teléfono de `terceros`; solicitante = el bloque SOLICITANTE, con sus teléfonos.
- **Titular sin teléfono en `terceros`:** "Contratante: nombre", sin teléfono. Al atender, la ventana pide el teléfono del contratante, y el backend responde 422 si no llega uno válido. No se usa el del solicitante.
- **Orden sin titular, o con un titular que no está en `terceros`:** no sale la línea de contratante en la ficha. En Salas sale "Contratante: Sin datos del ERP", como hoy. Se atiende al solicitante del ERP.
- **Orden sin bloque SOLICITANTE, o con uno sin nombre:** el solicitante es el contacto de H360, como hoy; un teléfono suelto del ERP no lo tapa.
- **ERP caído o sin configurar:**
  - ficha: sin ser querido ni contratante, con el aviso del ERP, y el solicitante de H360;
  - Salas: se atiende al contacto de H360, como hoy.
- **El ERP no conoce la orden:** como el ERP caído, con el mensaje "El ERP no tiene la orden…".
- **Entre el deploy del backend y la publicación de GenFlow:**
  - el GenFlow viejo ya muestra al titular como contratante, porque la clave `contratante` no cambia de nombre;
  - las tarjetas de Salas siguen mostrando el contacto de H360 como solicitante hasta publicar GenFlow;
  - en una tarjeta sin titular, la ventana vieja atiende al contacto de H360 mientras el backend nuevo atiende al solicitante del ERP. Si se escribieron datos, el 409 `PERSONA_CAMBIO` evita pegarlos a otra persona.

## 7. Pruebas

Backend (jest):
- `src/h360/services/__tests__/karingsoft.resumen.test.js`:
  - sin la opción, el SQL no tiene `id_titular`, `cotizante` ni `salas_ordenes so`, y la orden no trae `contratante` ni `solicitante`;
  - con `conPersonas`, el SQL toma el contratante de `terceros` por `so.id_titular` y el solicitante de las columnas `*_cotizante` con las expresiones de hoy;
  - `armarResumen` arma las dos personas: recorta, reduce espacios y da `null` cuando están vacías.
- `tests/datosServicio.test.js`:
  - `armar` trae `solicitante`;
  - `deContrato` usa el solicitante del ERP si tiene nombre y el de H360 si el ERP no lo tiene, falla o no conoce la orden;
  - `personasDe` devuelve las dos personas, los dos `null` si el ERP falla y no consulta sin contrato.
- `tests/salas.service.test.js`: `atender` sigue los tres pasos, con origen `'ERP'`, `'ERP_SOLICITANTE'` y `'H360'`, y responde 409 `PERSONA_CAMBIO` cuando la pantalla mandó otro origen, también con `'ERP_SOLICITANTE'`.
- La validación acepta `'ERP_SOLICITANTE'` y rechaza un origen desconocido.

GenFlow (vitest):
- `src/utils/__tests__/personasSala.spec.js`:
  - solicitante del ERP antes que el de H360;
  - el de H360 cuando el ERP no lo tiene;
  - `aAtender` con cada uno de los tres orígenes.
- Prueba de `AtenderContratanteModal`:
  - con origen `'ERP_SOLICITANTE'`: etiqueta "Solicitante" y nota visible;
  - al escribir datos manda ese origen.

## 8. Fuera de alcance

- El formato R-34 de H360 (`CONSULTA_R34_CABECERA`) también llama "contratante" al cotizante. Es otro documento y no se pidió.
- El reporte de salas de velación: no usa las personas.
- El parentesco del titular con el fallecido (en 42799, "Madre"): no se muestra.
- La identificación del contratante y del solicitante: no se muestra, como hoy.

## 9. Publicación

1. Backend primero: push a `main` y deploy (`deploy-mantix`, lo corre el usuario). No hay migración.
2. GenFlow después: mezclar, publicar y verificar como siempre.
3. Prueba real: el contrato 42799 en `/prenec/cliente/:id` debe coincidir con las dos pantallas de KaringSoft que pasó el usuario. Si hay un homenaje en sala con contrato, revisar también su tarjeta y la ventana de atender.
