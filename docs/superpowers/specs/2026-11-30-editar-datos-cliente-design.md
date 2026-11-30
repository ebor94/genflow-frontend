# El asesor edita los datos del cliente — diseño

Fecha: 2026-11-30. Estado: aprobado con el usuario.

Es el segundo de los cuatro bloques que pidió la reunión de pruebas de Prenecesidad. El primero (WhatsApp, punto Telemercadeo y ficha completa) ya está publicado. Los otros dos, con su propio diseño, son: datos del ERP en salas y firma en la gestión presencial.

**Para qué:** que el asesor corrija desde la ficha `/prenec/cliente/:id` los datos personales del cliente, los datos comerciales de su prospecto y sus productos de interés, sin pedírselo al supervisor. Cada cambio queda registrado con quién lo hizo, cuándo, y el valor anterior y el nuevo.

**Enfoque elegido (A):** un botón "Editar" en cada tarjeta de la ficha. Cada ventana guarda con su propia ruta del backend, que ya existe, así que una falla no deja los otros datos a medias.

## 1. Backend

Código en `mantix-backend`, rama `feat/editar-datos-cliente`.

### 1.1 Datos personales: `PUT /api/sv/personas/:id`

**Permiso:**
- Se quita `authorizeLevel(NIVELES.SUPERVISOR)` de la ruta.
- Queda `exigirRelacion`, la regla que ya existe:
  - el asesor o agente edita si al menos un prospecto de la persona es suyo;
  - el supervisor, si es de su grupo;
  - el administrador de área, si es de su área;
  - los roles cross-área, siempre.
- El orden se mantiene: primero la relación (403), después la validación del cuerpo (422).
- La ruta es una sola para todas las áreas, así que el permiso nuevo vale en todas, aunque la pantalla de este bloque es solo la ficha de Prenecesidad.

**Validación** (`validations/crm.validation.js`, schema `personas.update`):
- `persona_ciudad` pasa a aceptar `''` y `null`, como los demás campos opcionales. Hoy rechaza el vacío, y borrar la ciudad en la ventana daría 422.

Se agregan dos campos:
- `persona_fecha_nacimiento`:
  - día ISO sin hora, con `diaISO` de `validations/comunes.js`;
  - acepta `''` y `null`;
  - una fecha posterior a hoy, en día de Colombia (`diaBogotaISO`), se rechaza con 422.
- `persona_genero`: `'M'`, `'F'` o `'N'`; acepta `''` y `null`.

**Servicio** (`personas.service.actualizar(id, payload, usrId)`), todo en una transacción:
1. Lee la persona con bloqueo de fila. Si no existe, devuelve `NOT_FOUND`, igual que hoy.
2. En `persona_fecha_nacimiento` y `persona_genero`, `''` se guarda como `null`.
3. **Teléfono principal.** Cambia si su número normalizado (`utils/telefono.normalizar`) es distinto del actual. Hoy se comparan los textos; con la comparación normalizada, un cambio solo de formato ("300 123 4567" → "3001234567") no cuenta como número nuevo. Si cambia:
   - Se valida y se revisa que sea único, como hoy:
     - inválido → 422;
     - ya es de otra persona → 409 `DUPLICATE_PHONE`, con la persona y sus prospectos activos.
   - Se actualiza `persona_telefono_norm`.
   - **El número anterior pasa al alterno** si el alterno final queda vacío, o si es el mismo número nuevo (intercambio principal ↔ alterno). El alterno final es el que llega en el cuerpo o, si no llega, el actual.
   - Si el alterno final tiene otro número, no se toca.
4. Guarda los cambios.
5. Escribe en la tabla de cambios (sección 1.4) una fila por cada campo cuyo valor cambió.
6. Devuelve la persona actualizada.

El controlador le pasa `req.user.usr_id`.

### 1.2 Datos comerciales: `PUT /api/sv/prospectos/:id`

Acepta, igual que hoy: próxima gestión (fecha y hora), prioridad, zona PAP, nota inicial, punto y fuente.

**Arreglo en el controlador:**
- **Alcance:** pasa de comparar solo el asesor a la regla única `utils/alcanceProspecto.fueraDeAlcance(req.user, req.scope, prospecto)`, con `prospectos.obtenerAlcance(id)`. Hoy, a un supervisor no se le revisa el grupo.
- **Errores:** ya llegan al manejador de errores de `/sv`, gracias a `capturarAsync` en `routes/index.js`. El controlador los reenvía con `next(e)`, como `getOne`, y eso no cambia el comportamiento.

**Servicio** (`prospectos.service.actualizar(id, payload, usrId)`):
- Guarda y escribe en la tabla de cambios en una sola transacción.
- Registra prioridad, zona PAP, nota inicial, punto y fuente.
- No registra la próxima gestión (fecha y hora): ya deja rastro en las gestiones y cambia con cada agendamiento.
- Punto y fuente se registran con su nombre (`punto_nombre`, `fuente_nombre`), no con el id.

### 1.3 Productos de interés: `PUT /api/sv/prospectos/:id/productos`

La regla de productos no cambia: conserva el precio ofrecido de los que siguen, pone el precio de hoy a los nuevos y admite un solo principal.

**El controlador recibe el mismo arreglo de alcance de 1.2,** con `fueraDeAlcance` y `obtenerAlcance`. Los errores no previstos se reenvían con `next(err)` en vez de `throw err`: el resultado es el mismo, porque `capturarAsync` ya los atrapa.

**Servicio** (`actualizarProductos(prospId, productos, usrId)`): dentro de su transacción, si cambió el conjunto de productos o el principal, escribe una fila:
- campo `productos`;
- antes y después como la lista de `prod_codigo` ordenada, separada por `, `;
- el principal lleva `*` al final ("PRE-CRT, PRE-SOL-01*").

Las notas de cada producto no se registran.

### 1.4 Tabla de cambios: migración `030_cambios_datos.sql`

```sql
CREATE TABLE IF NOT EXISTS sv_crm_cambios_datos (
  cd_id          INT          AUTO_INCREMENT PRIMARY KEY,
  cd_entidad     VARCHAR(10)  NOT NULL,   -- persona, prospecto
  cd_entidad_id  INT          NOT NULL,   -- persona_id o prosp_id
  cd_campo       VARCHAR(40)  NOT NULL,   -- nombre de la columna, o 'productos'
  cd_antes       TEXT         NULL,
  cd_despues     TEXT         NULL,
  cd_usr_id      INT          NOT NULL,
  cd_created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cd_entidad (cd_entidad, cd_entidad_id),
  CONSTRAINT fk_cd_usuario FOREIGN KEY (cd_usr_id) REFERENCES sv_org_usuarios(usr_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT 'SerVentas: cambios en los datos de personas y prospectos';
```

- Es idempotente: se puede correr dos veces sin error.
- Modelo `SvCambioDato` (`src/sv/models/CambioDato.js`), registrado en `src/sv/models/index.js`, con el patrón de `SvVentaCambio`.
- Una sola función escribe las filas, para que las tres rutas no repitan la lógica:
  - recibe la entidad, su id, el usuario, los valores de antes y de después, y la transacción;
  - compara cada campo como texto, con vacío y `null` como iguales;
  - no escribe nada si ningún campo cambió;
  - no registra `persona_telefono_norm`, que se deriva del principal.
- Registra los cambios de cualquier usuario que pase por esas rutas: asesor, supervisor o gerencia.

## 2. GenFlow (ficha de Prenecesidad)

Código en `crm-frontend`, rama `feat/editar-datos-cliente`.

### 2.1 Ficha `src/views/prenecesidad/FichaCliente.vue`

- Las tarjetas **Contacto**, **Comercial** y **Productos de interés** llevan un botón "✏️ Editar" junto al título: `data-testid` `editar-contacto`, `editar-comercial` y `editar-productos`.
- Los ve todo el que abre la ficha; el backend decide si el cambio procede.
- La tarjeta de productos se muestra siempre. Sin productos dice "Sin productos de interés".
- Cada botón abre su ventana. Al guardarse, la ficha se recarga con `cargar()`.

### 2.2 Tres ventanas nuevas en `src/components/crm/`

Siguen el patrón de `EditarEmpresaModal.vue`: `BaseModal`, `BaseInput`, `BaseSelect`, `BaseTextarea` y `BaseButton`; props `open` + `update:open`; evento `guardado`.

**`EditarPersonaModal.vue`**
- **Props:** `open`, `persona` y `otrasAreas`. `otrasAreas` son los nombres de las otras áreas donde el cliente tiene prospectos activos; la ficha los saca de `otrosProspectos`, sin el área del prospecto abierto.
- **Campos:**

  | Campo | Detalle |
  |---|---|
  | Nombres | obligatorio |
  | Apellidos | |
  | Teléfono principal | obligatorio |
  | Teléfono alterno | |
  | Email | |
  | Tipo de documento | CC, CE, PAS, TI, NIT o vacío |
  | Número de documento | |
  | Dirección | |
  | Barrio | |
  | Ciudad | |
  | Fecha de nacimiento | `type="date"`, `max` = hoy |
  | Género | Masculino, Femenino, No informa o "Sin dato" |

- **Aviso del alterno:** si el principal cambió y el alterno quedará vacío o es el número nuevo, debajo del principal aparece "El número anterior quedará como alterno".
- **Aviso de otras áreas:** si `otrasAreas` no está vacío, arriba aparece "Este cliente también está en <áreas>; los cambios se verán allí."
- **Teléfono duplicado:** ante un 409 `DUPLICATE_PHONE`, la ventana sigue abierta y muestra "Ese teléfono ya es de <nombre y apellido de errors.persona>".
- Guarda con `personasApi.update(persona_id, cambios)`.

**`EditarComercialModal.vue`**
- **Props:** `open` y `prospecto`.
- **Campos:**
  - Fuente: fuentes activas de `config.actual.fuentes`.
  - Punto: puntos activos de `config.actual.puntos`, que ya vienen filtrados por área (Telemercadeo aparece en Prenecesidad).
  - Prioridad: 1 a 5.
  - Nota inicial.
- **Etiquetas:** las mismas de `NuevoProspecto`.
- **Fuente o punto vacío:** se envía `null`.
- Guarda con `useProspectosStore().actualizar(prosp_id, cambios)`, que ya refresca la ficha activa.

**`EditarProductosModal.vue`**
- **Props:** `open`, `prospecto` y `productos` (el catálogo activo del área, el `productosArea` de la ficha).
- Usa `SelectorProductos`:
  - `v-model` arranca con los productos actuales: `{ prod_id: pp_prod_id, es_principal: !!pp_es_principal, nota: pp_nota }`;
  - `actuales` = `prospecto.productos`.
- Guarda con `prospectosApi.actualizarProductos(prosp_id, lista)`.

### 2.3 Al guardar (las tres ventanas)

- Se envían solo los campos que cambiaron.
- En productos, "cambió" significa otro conjunto de productos, otro principal u otra nota.
- Si nada cambió, la ventana se cierra sin llamar al backend.
- **Validación local:** nombres y teléfono principal obligatorios, con `toast.warning`, como `EditarEmpresaModal`.
- **Si sale bien:** `toast.success('Datos guardados')`, se emite `guardado` y la ventana se cierra.
- **Si sale mal:** `notify(e)`, salvo el 409 de teléfono, que se muestra dentro de la ventana. La ventana queda abierta con lo escrito.
- **Mientras guarda:** el botón muestra `loading` y no se puede volver a pulsar.

## 3. Pruebas

### Backend (Jest)

**`tests/personas.routes.test.js`**
- El asesor con un prospecto propio de la persona → 200. Hoy recibe 403 de nivel; esa prueba cambia.
- El asesor sin prospectos de la persona → 403.
- El asesor con relación y cuerpo inválido → 422. Sin relación → 403 antes de validar.

**Servicio de personas**
- **Teléfono:**
  - el viejo pasa al alterno cuando el alterno queda vacío;
  - el intercambio principal ↔ alterno;
  - un alterno con otro número no se toca;
  - un cambio solo de formato no mueve el alterno;
  - un número duplicado da `DUPLICATE_PHONE`.
- **Nacimiento y género:** el vacío se guarda como `null`.
- **Validación:** una fecha de nacimiento futura → 422, y un género fuera de M, F, N → 422.

**Tabla de cambios**
- Escribe una fila por campo cambiado, y ninguna si no hay cambios.
- Punto y fuente quedan con su nombre.
- Los productos quedan con sus códigos y el `*` del principal.
- Cambiar la próxima gestión no deja fila.
- Si falla la escritura del registro, el cambio tampoco queda.

**Rutas de prospecto (`PUT /prospectos/:id` y `PUT /prospectos/:id/productos`)**
- Un supervisor con un prospecto de otro grupo → 403.
- Un error de la base sigue respondiendo 500.

**Migración `030`:** probada en Docker (MySQL 8); se puede correr dos veces sin error.

### GenFlow (Vitest)

- **Las tres ventanas:**
  - abren con los valores actuales;
  - envían solo lo que cambió;
  - no llaman al backend si no hubo cambios;
  - al guardar bien, emiten `guardado`;
  - ante un error, siguen abiertas.
- **`EditarPersonaModal`:** el aviso del alterno, el aviso de otras áreas y el mensaje del 409.
- **`FichaCliente`:**
  - los tres botones "Editar" abren su ventana;
  - la tarjeta de productos aparece sin productos.

## 4. Publicación

Cada paso, con el permiso del usuario:

1. El usuario corre la `030` en Workbench. Se le entregan como archivos la revisión previa, la migración y la revisión posterior.
2. **Backend:** push a main y `deploy-mantix`, que corre él.
   - Va después de la `030`, porque el backend escribe en la tabla nueva.
   - Si fuera antes, fallarían las ediciones y también registrar una gestión que cambie los productos de interés, en cualquier área: `RegistrarGestion` actualiza los productos con la misma ruta antes de guardar la gestión.
3. **GenFlow:** compilación y publicación en AppServ con `publicar-genflow.sh`. Va después del backend: con el backend viejo, el asesor recibiría 403 al guardar sus datos personales.

## 5. Fuera de alcance

- Una pantalla para ver la tabla de cambios. Por ahora se consulta por SQL.
- Editar desde las fichas de otras áreas (SVC, PAP) o desde la de empresas.
- Unir personas duplicadas.
- Cambiar el estado, el asesor o la próxima gestión desde estas ventanas: ya tienen su propio camino.
- La zona PAP en la ventana comercial.
