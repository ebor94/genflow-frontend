# Reportes de Prenecesidad: clientes nuevos y descartados

Fecha: 2026-12-09 · Repos: `mantix-backend` y `crm-frontend` (GenFlow) · Rama: `feat/reportes-prenec`

## Qué se pide

El rol ADMIN_AREA necesita dos reportes:

1. Ver los clientes nuevos del día, o de un rango de fechas, con sus gestiones.
2. Ver el listado de clientes descartados con sus motivos u observaciones.

Hoy los reportes de GenFlow (`/reportes/dashboard`, `/equipo`, `/asesor/:id`) muestran cifras y ventas, no listados de clientes.

Decisiones del usuario:

- **Área.** Solo Prenecesidad, porque es la única área con motivo de no compra. El reporte vive en el menú de Prenecesidad.
- **Clientes nuevos.** Cuenta todo cliente creado en el rango. Una columna dice si lo registró un asesor o vino de una lista cargada (CSV o Excel de telemercadeo), y un filtro permite ver solo uno de los dos.
- **Gestiones.** Cada fila muestra cuántas gestiones tiene el cliente y la última. Un botón "Ver gestiones" abre una ventana con todo el historial.
- **Descartados.** Entran los clientes que hoy siguen descartados y cuyo descarte cayó en el rango.
- **Quién lo ve.** ADMIN_AREA, Super Admin, Gerente General, Director Comercial y Supervisor. El Supervisor ve solo sus grupos. Los asesores no lo ven.
- **Formato.** Solo en pantalla, sin descarga a Excel.
- **Enfoque.** Rutas nuevas de reportes en el backend y una pantalla nueva en GenFlow. La lista de prospectos (`GET /prospectos`), que usan Mis clientes, Kanban y Agenda, no se toca.

## Parte 1 · Backend

### Rutas

En `reportes.routes.js`, con un controlador nuevo `reportesPrenec.controller.js`:

```js
router.get('/prenec/nuevos',      validate(v.reportes.prenecNuevos, 'query'),      prenec.nuevos);
router.get('/prenec/descartados', validate(v.reportes.prenecDescartados, 'query'), prenec.descartados);
```

### Validación (`crm.validation.reportes`)

```js
prenecNuevos: Joi.object({
  desde:     diaISO,
  hasta:     diaISO,
  origen:    Joi.string().valid('todos', 'asesor', 'lista').default('todos'),
  asesor_id: Joi.number().integer().min(1),
  page:      Joi.number().integer().min(1).default(1),
  limit:     Joi.number().integer().min(1).max(100).default(50)
}),
prenecDescartados: Joi.object({
  desde:     diaISO,
  hasta:     diaISO,
  motivo:    Joi.any().valid(...MOTIVOS_NO_COMPRA, 'SIN_MOTIVO'),
  asesor_id: Joi.number().integer().min(1),
  page:      Joi.number().integer().min(1).default(1),
  limit:     Joi.number().integer().min(1).max(100).default(50)
})
```

- `diaISO` sale de `validations/comunes.js` y `MOTIVOS_NO_COMPRA` de `utils/motivosNoCompra.js`.
- `desde` y `hasta` se pueden omitir. Cada uno toma por omisión hoy en Colombia (`hoyBogotaISO()`), y el que falte toma el valor del otro.
- El controlador revisa el rango después de completarlo:
  - Si `desde` es mayor que `hasta`, responde 422 `VALIDATION_ERROR` "La fecha Desde no puede ser mayor que Hasta".
  - Si el rango pasa de 366 días, responde 422 `VALIDATION_ERROR` "El rango no puede pasar de 366 días".
  - Se usa 422 porque es el código que el backend ya usa para datos inválidos (`middleware/validate`).

### Permiso (en el controlador, antes de consultar)

1. Si el rol no está en `ROLES_SUPERVISORES`, responde 403 `FORBIDDEN` "Solo jefes y supervisores ven los reportes".
2. Si el usuario no tiene acceso al área Prenecesidad, responde 403 `FORBIDDEN` "Fuera de tu área". Se decide con `areaIdsAccesibles(user)` (null es todas), la misma regla de Salas (`tieneAccesoPrenec`).
3. **Grupos.** Si `req.scope.grupoId` existe (Supervisor, Coordinador o Jefe PAP), la consulta se limita a `prosp_grupo_id` en `grupoIdsAccesibles(user)` más `scope.grupoId`. Si no existe (ADMIN_AREA, Gerente, Director o Super Admin), cubre toda el área Prenecesidad.
4. **`asesor_id`.** No necesita revisión propia. La consulta ya está limitada al área o a los grupos, y un asesor fuera de ese alcance solo devuelve una lista vacía.

Los handlers son `async` y envuelven todo en `try/catch` con `next(e)`: en Express 4 una promesa rechazada no llega al manejador de errores y el proceso termina.

### Servicio `reportesPrenec.service.js`

**Catálogo.** Busca el área con `area_codigo = 'PRENEC'` y los ids de los estados con `estado_codigo = 'DESCARTADO'` de los grupos de esa área. Si falta el área, lanza un `Error` "Falta configurar el área Prenecesidad"; el controlador lo pasa a `next(e)` y el manejador responde 500.

**Fechas.** Del rango sale `inicio = '<desde> 00:00:00'` y `fin = '<hasta> 23:59:59'`. La base usa la hora de Colombia (`timezone: '-05:00'`), igual que `reportes.service`.

**Base común.** Ambas consultas toman solo clientes con `prosp_area_id` de Prenecesidad y `prosp_activo = 1`. Cuando aplica, también filtran por `prosp_grupo_id IN (:grupos)`.

#### `nuevos({ grupos, desde, hasta, origen, asesorId, page, limit })`

1. **Filtro.**
   - `prosp_created_at` entre `inicio` y `fin`.
   - Con `origen = 'asesor'`, solo `prosp_lista_id IS NULL`. Con `'lista'`, solo `IS NOT NULL`.
   - Con `asesorId`, solo `prosp_asesor_id = asesorId`.
2. **Orden.** `prosp_created_at DESC, prosp_id DESC`. El desempate por id deja la paginación estable.
3. **Página.** `LIMIT limit OFFSET (page-1)*limit`. Aparte se cuenta el total con el mismo filtro.
4. **Datos de cada fila:**
   - Persona: `persona_nombre` + `persona_apellido` y `persona_telefono_principal`.
   - Asesor: `usr_nombre` + `usr_apellido`. Si `prosp_asesor_id` es null, el asesor es null.
   - Estado: código, nombre y color.
   - Nombre de la lista, si tiene.
5. **Gestiones, solo para los ids de la página:**
   - El total por cliente.
   - La última, que es la de mayor `gest_id`: fecha y hora, nombre del asesor, nombre del resultado y canal.
   - Se piden con una consulta agrupada y otra para las últimas. Así no se consulta cliente por cliente.
6. **Conteo por asesor (`asesores`).**
   - Usa el mismo rango, alcance y origen, pero no el filtro de asesor.
   - Agrupa por `prosp_asesor_id`, sin los null.
   - Se ordena por nombre.

Respuesta:

```js
{
  desde, hasta, total, page, limit, hasMore,
  asesores: [{ usr_id, nombre, total }],
  items: [{
    prosp_id,
    creado_en,                                   // prosp_created_at
    cliente: { nombre, telefono },
    asesor: { usr_id, nombre } | null,
    estado: { codigo, nombre, color },
    origen: { tipo: 'asesor' | 'lista', lista_nombre: string | null },
    gestiones_total,
    ultima_gestion: { fecha_hora, asesor_nombre, resultado_nombre, canal } | null
  }]
}
```

#### `descartados({ grupos, desde, hasta, motivo, asesorId, page, limit })`

1. **Quiénes.** Clientes con `prosp_estado_id` en los estados DESCARTADO de Prenecesidad.
2. **Gestión del descarte.** Es la última gestión del cliente que lo pasó a Descartado: la de mayor `gest_id` con `gest_estado_nuevo_id` en esos estados. Se toma con un `LEFT JOIN` a esa gestión.
   - Las cargas de Excel de telemercadeo dejan esa gestión, así que también aparecen.
   - Si el cliente se reactivó, ya no está en Descartado y no aparece.
3. **Fecha del descarte.** `COALESCE(g.gest_fecha_hora, p.prosp_created_at)`. Si no hay gestión, es un cliente creado ya descartado y cuenta su fecha de creación. Esa fecha debe caer en el rango.
4. **Asesor del descarte.** `COALESCE(g.gest_asesor_id, p.prosp_asesor_id)`. Con `asesorId`, se filtra por ese valor.
5. **Motivo.**
   - Con un código, solo `g.gest_motivo_no_compra` igual a ese código.
   - Con `SIN_MOTIVO`, solo los que no tienen motivo (`IS NULL`). Son los descartados antes del 2026-12-03, los cargados de Excel y los que no tienen gestión.
6. **Orden.** Fecha del descarte `DESC`, luego `prosp_id DESC`. Se pagina igual que en nuevos.
7. **Datos de cada fila:**
   - Persona y asesor del descarte.
   - `motivo`: el código o null.
   - `observacion`: `g.gest_comentario`, o null.
   - `gest_id`.
8. **Conteos.**
   - `asesores`: por asesor del descarte.
   - `motivos`: por `gest_motivo_no_compra`, donde null es "sin motivo".
   - Los dos usan el mismo rango y alcance, sin los filtros de asesor ni de motivo. Así los chips muestran siempre el panorama completo del rango.

Respuesta:

```js
{
  desde, hasta, total, page, limit, hasMore,
  asesores: [{ usr_id, nombre, total }],
  motivos:  [{ codigo: string | null, total }],
  items: [{
    prosp_id,
    descartado_en,
    cliente: { nombre, telefono },
    asesor: { usr_id, nombre } | null,
    motivo: string | null,
    observacion: string | null,
    gest_id: number | null
  }]
}
```

**Consultas.** Van en SQL con `sequelize.query` y `replacements`, como `reportes.service`. Nunca se concatenan valores en el texto.

**Índices.** Ya existen:
- `idx_gest_prosp_fecha (gest_prosp_id, gest_fecha_hora)`.
- `idx_prosp_area_estado (prosp_area_id, prosp_estado_id, prosp_activo)`.

No hay índice por `prosp_created_at`. Los clientes de Prenecesidad son unos pocos miles, así que no se agrega migración.

**Rastro.** Después de consultar, el controlador escribe una sola línea con identificadores y conteos, sin nombres ni teléfonos:

```
logger.info(`[REPORTE_PRENEC] tipo=<nuevos|descartados> usr_id=… desde=… hasta=… total=…`)
```

### "Ver gestiones"

No necesita ruta nueva. GenFlow usa `GET /gestiones?prosp_id=…&page=…&limit=…` (`gestiones.historial`), que ya revisa el alcance con `fueraDeAlcance`:
- Supervisor: por grupo.
- ADMIN_AREA: por área.
- Roles de varias áreas: entran.

Es la misma regla de la ficha.

## Parte 2 · GenFlow

### Ruta y menú

- **`src/router/index.js`:**

  ```js
  { path: '/prenec/reportes', name: 'prenec-reportes', component: () => import('@/views/prenecesidad/ReportesPrenec.vue'),
    meta: { requiereAuth: true, areaCodigo: 'PRENEC', nivelMaximo: 3 } },
  ```

  Un asesor (nivel 4) que escriba la dirección a mano va a la pantalla de prohibido.
- **`AppSidebar.vue`, menú de PRENEC:** justo después de "Panel supervisor" va `...(sup ? [{ to: { name: 'prenec-reportes' }, label: 'Reportes', icon: '📋' }] : [])`.

### `src/api/reportesApi.js`

```js
prenecNuevos:      (params = {}) => api.get('/reportes/prenec/nuevos', { params }).then(r => r.data),
prenecDescartados: (params = {}) => api.get('/reportes/prenec/descartados', { params }).then(r => r.data)
```

Devuelven el mismo sobre que las demás llamadas de `reportesApi`. Los datos van en `.data`.

### `src/views/prenecesidad/ReportesPrenec.vue` (nuevo)

- **Título:** "Reportes de Prenecesidad".
- **Rango:**
  - Desde y Hasta con `BaseInput type="date"`; los dos empiezan en hoy (`diaLocal()`).
  - Atajos: Hoy, 7 días y 30 días, con la misma lógica de `PanelSupervisor`.
- **Rango invertido.** Si "Desde" queda mayor que "Hasta", se ve el aviso "La fecha Desde no puede ser mayor que Hasta" y no se consulta.
- **Pestañas.** "Clientes nuevos" (`tab-nuevos`, la que abre primero) y "Descartados" (`tab-descartados`).
  - Solo está montada la pestaña abierta (`v-if`), y recibe `desde` y `hasta` como props.
  - Al cambiar de pestaña, sus filtros vuelven a su valor inicial. El rango se mantiene.

### `src/components/reportes/ReporteNuevos.vue` (nuevo)

- **Props:** `desde` y `hasta`.
- **Filtros:**
  - Origen (`BaseSelect`): "Todos", "Registrados por asesor" y "De listas cargadas".
  - Asesor (`BaseSelect`): "Todos los asesores" y luego "Nombre (n)", según `asesores` de la respuesta.
- **Carga.** Al montarse, y cada vez que cambian `desde`, `hasta` o un filtro, vacía la lista y pide la página 1 con `limit` 50.
- **Encabezado.** "N clientes nuevos", con el `total`.
- **Cada fila** (`fila-nuevo-<prosp_id>`):
  - Fecha de creación.
  - Cliente y teléfono.
  - Asesor, o "Sin asignar".
  - Estado, con `StatusPill` (`label` = nombre del estado, `color-hex` = su color).
  - Origen: "Asesor" o el nombre de la lista.
  - Número de gestiones.
  - Última gestión: fecha, asesor y resultado; si no tiene, "Sin gestiones".
  - Botón "Ver gestiones" (`btn-gestiones-<prosp_id>`).
- **"Cargar más"** (`btn-cargar-mas`):
  - Aparece mientras `hasMore`.
  - Pide la página siguiente y agrega al final.
  - Descarta las filas cuyo `prosp_id` ya está en la lista.
- **Estados:**
  - Cargando: "Cargando…".
  - Vacío: "No hay clientes nuevos en este rango".
  - Error: el mensaje (`extract(e)`) y un botón "Reintentar" que repite el último pedido.
- **Respuestas atrasadas.** Un contador de pedidos aplica solo la respuesta del último pedido, como en `GestionesSalaModal`.

### `src/components/reportes/ReporteDescartados.vue` (nuevo)

- **Props:** `desde` y `hasta`.
- **Chips de motivo** (`chip-motivo-<codigo>`, `chip-motivo-SIN_MOTIVO`, `chip-motivo-todos`):
  - Primero "Todos (total)". Después cada motivo con conteo mayor que 0, en el orden de `MOTIVOS_NO_COMPRA`, con su nombre (`nombreMotivoNoCompra`). Al final "Sin motivo (n)".
  - Un código que GenFlow no conoce se muestra con el texto del código.
  - El chip activo se resalta. Tocar el activo vuelve a "Todos".
  - Los conteos salen de `motivos` de la respuesta.
- **Filtro de asesor:** igual que en nuevos.
- **Carga, "Cargar más", estados y respuestas atrasadas:** igual que en nuevos. El texto vacío es "No hay descartados en este rango".
- **Cada fila** (`fila-descartado-<prosp_id>`):
  - Fecha del descarte.
  - Cliente y teléfono.
  - Asesor que descartó.
  - Motivo, o "Sin motivo".
  - Observación: si pasa de 160 caracteres, se corta con un botón "ver más" que la muestra completa.
  - Botón "Ver gestiones".

### `src/components/reportes/GestionesClienteModal.vue` (nuevo)

- **Props:** `open` (Boolean), `prospId` (Number o null) y `cliente` (String, para el subtítulo).
- **Emite:** `close`.
- **Marco.** `BaseModal` con el título "Gestiones del cliente" y el nombre del cliente debajo.
- **Al abrirse**, o al cambiar `prospId` estando abierta, vacía la lista y pide `gestionesApi.historial(prospId, { page: 1, limit: 20 })`.
- **Lista.** Usa `HistorialItem` con `:con-ver-firma="false"`.
- **"Cargar más"** pide la página siguiente y agrega al final, sin repetir `gest_id`.
- **Estados:**
  - Cargando: "Cargando gestiones…".
  - Vacío: "Este cliente todavía no tiene gestiones".
  - Error: el mensaje y "Reintentar", sin perder lo ya cargado.
- **Respuestas atrasadas.** Si la ventana se cierra o cambia de cliente mientras llega una respuesta, esa respuesta se descarta.
- **Por qué no se reutiliza `GestionesSalaModal`.** Es parecida, pero pide a otra ruta y maneja los cierres propios de una sala, como `HOMENAJE_CERRADO`. Por eso va aparte, y la de Salas, que ya está en producción, no se toca.

### Celular

Cada lista usa una sola marca por fila, sin duplicar filas para el celular:
- En pantallas anchas se ve como tabla, con columnas alineadas.
- En pantallas angostas cada fila se apila como tarjeta con los mismos datos.

## Pruebas

**Backend (Jest con mocks, como las de Salas):**

- **Ruta y controlador:**
  - Un asesor recibe 403.
  - Un jefe sin Prenecesidad recibe 403.
  - `desde` mayor que `hasta` responde 422.
  - Un rango de más de 366 días responde 422.
  - Sin fechas, toma hoy.
  - Un `limit` de 101 o un `origen` o `motivo` desconocido responden 422.
  - Un error del servicio va a `next`, no tumba el proceso.
  - El log `[REPORTE_PRENEC]` lleva solo identificadores y conteos.
- **Alcance que se pasa al servicio:**
  - Un Supervisor, solo sus grupos.
  - ADMIN_AREA y Super Admin, sin grupos.
- **Servicio:**
  - Los filtros de origen, asesor y motivo, incluido `SIN_MOTIVO`, llegan a la consulta como `replacements`.
  - Los conteos no usan el filtro de asesor ni el de motivo.
  - La paginación y `hasMore`.
  - El armado de cada fila: sin asesor, sin gestiones, sin lista.

**GenFlow (Vitest):**

- `ReportesPrenec`:
  - Arranca en hoy con la pestaña de nuevos.
  - Los atajos cambian el rango.
  - Con el rango invertido avisa y no consulta.
  - Solo monta la pestaña abierta.
- `ReporteNuevos`:
  - Pide con el rango y los filtros correctos y pinta filas, conteos y la última gestión.
  - "Cargar más" agrega sin repetir.
  - Una respuesta atrasada no se pinta.
  - Estados vacío y error con reintento.
  - "Ver gestiones" abre la ventana con ese cliente.
- `ReporteDescartados`:
  - Los chips con conteo; un chip filtra y tocarlo otra vez vuelve a "Todos".
  - "Sin motivo" manda `SIN_MOTIVO`.
  - La observación larga se corta con "ver más".
  - Lo demás, igual que en nuevos.
- `GestionesClienteModal`:
  - Carga la página 1.
  - "Cargar más" sin repetir.
  - Estado vacío.
  - Error con reintento.
  - Una respuesta después de cerrar no se pinta.
- `AppSidebar`: "Reportes" sale para un jefe y no para un asesor.
- `reportesApi`: las dos llamadas usan su ruta y sus parámetros.

## Publicación

No hay migración.

1. Push del backend, después de revisar que `origin/main` sea ancestro. El usuario corre `deploy-mantix`.
2. Se publica GenFlow con `publicar-genflow.sh` y se comprueba como siempre, incluido `sw.js`.

Cada paso lleva el sí del usuario. El backend va primero: un GenFlow nuevo con el backend viejo recibiría 404 en la pantalla de reportes. Un GenFlow viejo con el backend nuevo no nota nada.

## Fuera de alcance

- Descargar a Excel.
- Otras áreas (Empresariales, PAP, SVC).
- Editar, reasignar o abrir la ficha desde el reporte.
- Ver la imagen de la firma.
- Descartados que hoy ya no están en Descartado (reactivados).
- Gráficas o tendencias.
