# Panel del supervisor: ver las gestiones de cada asesor

Fecha: 2026-12-10. Repos: `mantix-backend` y `crm-frontend` (GenFlow).

## 1. Problema

En `/prenec/supervisor`, la tabla "Rendimiento del equipo" muestra cuántas gestiones hizo cada asesor en el rango del panel. Los supervisores necesitan ver cuáles fueron.

Hoy no hay forma de verlas:

- El número sale de `reportes.service.reporteEquipo`, que cuenta en `sv_crm_gestiones` las filas con `gest_asesor_id` del asesor y `gest_fecha_hora` entre `desde 00:00:00` y `hasta 23:59:59`. No filtra por área ni por grupo del cliente.
- La única ruta que lista gestiones, `GET /api/sv/gestiones?prosp_id=`, da el historial de un cliente, no el de un asesor.

## 2. Decisiones (con el usuario, 2026-12-10)

- **Dónde:** en la tabla, el número de gestiones de cada asesor se vuelve un botón. Abre una ventana con sus gestiones del mismo rango del panel.
- **Qué muestra cada gestión:**
  - fecha y hora, cliente (nombre y teléfono), resultado, estado al que pasó, canal, comentario, motivo de no compra, próxima cita y firma;
  - un botón "Ver cliente" que abre la ficha de Prenecesidad (solo si el cliente es de esa área, ver 4.4).
- **Qué gestiones entran:** las mismas que cuenta la tabla. El total de la ventana siempre coincide con el número de la fila. Esto incluye las gestiones sobre clientes que hoy están en otro grupo, por ejemplo porque los reasignaron. El supervisor ve su nombre y su teléfono. La ficha decide por su cuenta si lo deja entrar.
- **Enfoque:** una ruta nueva del backend, no ampliar `GET /gestiones`. Esa ruta revisa si el usuario puede ver a un cliente; esta revisa si puede ver a un asesor.

## 3. Backend

### 3.1 Ruta

En `sv/routes/reportes.routes.js`:

```js
router.get('/equipo/gestiones', validate(v.reportes.equipoGestiones, 'query'), ctrl.equipoGestiones);
```

`/equipo` no choca con `/equipo/gestiones`: Express compara la ruta completa.

### 3.2 Validación (`crm.validation.reportes`)

```js
equipoGestiones: Joi.object({
  asesor_id: Joi.number().integer().min(1).required(),
  desde:     diaISO.required(),
  hasta:     diaISO.required(),
  page:      Joi.number().integer().min(1).default(1),
  limit:     Joi.number().integer().min(1).max(100).default(20)
})
```

- `diaISO` sale de `validations/comunes.js`. Deja la fecha como texto `'YYYY-MM-DD'`, sin pasarla a `Date`.
- Si falta un campo obligatorio, `middleware/validate` responde 422 `VALIDATION_ERROR`, como siempre.
- El panel siempre manda las dos fechas, así que no hay valores por omisión.
- No hay tope de días: la lista va por páginas, y la tabla del panel tampoco limita el rango.

### 3.3 Controlador: `reportes.controller.equipoGestiones`

Revisa en este orden:

1. Si el rol no está en `ROLES_SUPERVISORES`, responde 403 `FORBIDDEN` "Solo SUPERVISOR+ pueden ver el equipo". Es el mismo mensaje de `equipo`.
2. Si `desde` es mayor que `hasta`, responde 422 `VALIDATION_ERROR` "La fecha Desde no puede ser mayor que Hasta".
3. Si el asesor no está al alcance (`asesorAlAlcance(req.user, asesor_id)`, la misma regla de `/reportes/asesor/:id`), responde 403 `FORBIDDEN` "Fuera de tu alcance".
   - `usuariosAccesibles` da los usuarios activos de los grupos del supervisor, coordinador o jefe PAP, o los de las áreas del admin de área, gerente o director. `null` para Super Admin, que ve a todos.
   - Son los mismos asesores que aparecen en el panel, porque `reporteEquipo` también lista solo usuarios activos.
4. Llama a `reportes.gestionesDeAsesor(asesorId, { desde, hasta, page, limit })` y responde `ok(res, r)`.
5. Deja en el log `[REPORTE_EQUIPO_GESTIONES] usr_id=<quien consulta> asesor_id=<asesor> desde=<desde> hasta=<hasta> total=<total>`, sin datos personales.

El handler es `async` y envuelve todo en `try/catch` con `next(e)`. En Express 4, una promesa rechazada no llega al manejador de errores.

### 3.4 Servicio: `reportes.service.gestionesDeAsesor`

Usa SQL directo con replacements, como `contarGestiones` y `reportesPrenec.service`: en un `where`, Sequelize correría las horas del rango según la zona del servidor.

Replacements:

```js
{ asesorId, inicio: `${desde} 00:00:00`, fin: `${hasta} 23:59:59`, limit, offset: (page - 1) * limit }
```

Condición común del conteo y de la página. Es la misma del conteo de `reporteEquipo`:

```sql
g.gest_asesor_id = :asesorId AND g.gest_fecha_hora BETWEEN :inicio AND :fin
```

Conteo:

```sql
SELECT COUNT(*) AS total FROM sv_crm_gestiones g WHERE <condición>
```

Página:

```sql
SELECT g.gest_id, g.gest_prosp_id, g.gest_fecha_hora, g.gest_canal, g.gest_comentario,
       g.gest_duracion_seg, DATE_FORMAT(g.gest_prox_fecha, '%Y-%m-%d') AS gest_prox_fecha,
       g.gest_prox_hora, g.gest_motivo_no_compra,
       r.resultado_nombre, r.resultado_es_positivo,
       e.estado_nombre, e.estado_color_hex,
       f.gf_nombre,
       pe.persona_nombre, pe.persona_apellido, pe.persona_telefono_principal,
       a.area_codigo
  FROM sv_crm_gestiones g
  LEFT JOIN sv_cfg_resultados_gestion r ON r.resultado_id = g.gest_resultado_id
  LEFT JOIN sv_cfg_estados_gestion e    ON e.estado_id = g.gest_estado_nuevo_id
  LEFT JOIN sv_crm_gestiones_firmas f   ON f.gf_gest_id = g.gest_id
  LEFT JOIN sv_crm_prospectos p         ON p.prosp_id = g.gest_prosp_id
  LEFT JOIN sv_crm_personas pe          ON pe.persona_id = p.prosp_persona_id
  LEFT JOIN sv_cfg_areas_negocio a      ON a.area_id = p.prosp_area_id
 WHERE <condición>
 ORDER BY g.gest_fecha_hora DESC, g.gest_id DESC
 LIMIT :limit OFFSET :offset
```

- Si `total` es 0, no corre la consulta de la página.
- `DATE_FORMAT` deja la próxima cita como texto: un `Date` se correría un día al serializarse.
- `gest_fecha_hora` sale como hoy en los reportes. La conexión está en `-05:00`, y GenFlow la muestra con `fmtFechaHora`.

Respuesta:

```js
{
  desde, hasta, total, page, limit,
  hasMore: page * limit < total,
  items: [{
    gest_id, gest_fecha_hora, gest_canal, gest_comentario, gest_duracion_seg,
    gest_prox_fecha, gest_prox_hora, gest_motivo_no_compra,
    resultado:   r.resultado_nombre ? { resultado_nombre, resultado_es_positivo: Boolean(...) } : null,
    estadoNuevo: e.estado_nombre ? { estado_nombre, estado_color_hex } : null,
    firma:       f.gf_nombre ? { gf_nombre } : null,
    cliente: {
      prosp_id:    Number(gest_prosp_id),
      nombre:      nombre y apellido unidos con espacio, o null si quedan vacíos,
      telefono:    persona_telefono_principal || null,
      area_codigo: area_codigo || null
    }
  }]
}
```

- `resultado`, `estadoNuevo` y `firma` tienen la forma que ya usa `HistorialItem`.
- No va `asesor`: es el mismo en todas las filas, y la ventana lo muestra en el título.
- El nombre del cliente se arma como `nombreDe` de `reportesPrenec.service`. Puede copiarse o moverse a un util compartido.

## 4. GenFlow

### 4.1 `src/api/reportesApi.js`

```js
/** Gestiones de un asesor en un rango (spec 2026-12-10): { asesor_id, desde, hasta, page, limit }. */
equipoGestiones: (params = {}) => api.get('/reportes/equipo/gestiones', { params }).then(r => r.data),
```

### 4.2 `src/components/dashboard/TablaAsesores.vue`

- Nuevo evento `ver-gestiones`, con la fila del asesor.
- La celda de gestiones:
  - Si `snap_gestiones_realizadas > 0`, es un `<button type="button">` con el número, `data-testid="btn-gestiones-<usr_id>"` y estilo de enlace (sage, subrayado al pasar). Su `title` y `aria-label` son "Ver las gestiones de <nombre>".
  - Si es 0, sigue siendo texto.
- Lo demás de la tabla no cambia, y sus pruebas siguen pasando.

### 4.3 `src/views/prenecesidad/PanelSupervisor.vue`

- Escucha `@ver-gestiones` de `TablaAsesores`.
- Guarda en `viendo` el asesor y el rango de ese momento: `{ usrId, nombre, desde, hasta }`. Así, si el supervisor cambia las fechas con la ventana cerrada, la próxima apertura toma el rango nuevo.
- `nombre` es `usr_nombre` y `usr_apellido` unidos con espacio.
- Renderiza `GestionesAsesorModal` con `:open="!!viendo"`, y lo cierra poniendo `viendo = null`.
- Sirve igual en Consolidado y en la pestaña de cada grupo: cada fila trae su `usuario.usr_id`.

### 4.4 `src/components/dashboard/GestionesAsesorModal.vue` (nuevo)

Props: `open` (Boolean), `asesor` (`{ usrId, nombre }` o null), `desde` y `hasta` (texto `'YYYY-MM-DD'`). Emite `close`.

- **Título:** "Gestiones de <nombre>".
- **Debajo del título**, después de la primera página:
  - "<total> gestiones · <desde> → <hasta>", o "1 gestión", y una sola fecha si `desde === hasta`;
  - "Sin gestiones en este rango" si el total es 0.
- **Carga:** igual que `GestionesClienteModal`.
  - Páginas de 20 con "Cargar más".
  - Un contador `pedido` para aplicar solo la respuesta del último pedido.
  - Sin repetir filas por `gest_id`.
  - Al abrir, al cerrar o al cambiar de asesor o de rango, descarta lo que esté en camino y empieza de la página 1.
- **Cada gestión:**
  - Una cabecera con el nombre del cliente ("Sin nombre" si es null) y su teléfono ("—" si es null).
  - Si `cliente.area_codigo === 'PRENEC'`, un botón "Ver cliente" (`data-testid="btn-ver-cliente-<gest_id>"`). Hace `router.push({ name: 'prenec-ficha', params: { id: cliente.prosp_id } })` y emite `close`. En otras áreas no se muestra, porque `/prenec/cliente/:id` es la ficha de Prenecesidad.
  - Debajo, `HistorialItem` con `:gestion` y `fecha-completa`. "Ver firma" queda encendido: `GET /gestiones/:id/firma` revisa el alcance, y `VerFirmaModal` ya muestra "No se pudo cargar la firma" si lo niega.
- **Error:** la ventana muestra el mensaje (`useApiError().extract`) con "Reintentar", que pide la misma página otra vez.
- **Estados de carga:** "Cargando…" mientras llega la primera página. "Cargar más" lleva `loading` mientras llega la siguiente.

### 4.5 `src/components/common/HistorialItem.vue`

- Nueva prop `fechaCompleta` (Boolean, por omisión `false`).
- En `true`, la fecha se muestra con `fmtFechaHora` en lugar de `fmtRelativo`.
- En la ventana del supervisor la fecha exacta importa más que "hace 3 días", porque el rango puede ser de un trimestre.
- Sin la prop, todo queda como hoy (ficha, Salas, reportes).

### 4.6 Celular

`BaseModal` ya ocupa la pantalla en celular. La cabecera del cliente y el botón "Ver cliente" van en una línea que se parte (`flex-wrap`).

## 5. Pruebas

### Backend (Jest, modelos simulados)

- **Ruta y validación:**
  - Sin `asesor_id`, sin `desde` o sin `hasta` → 422.
  - `page` y `limit` toman 1 y 20 por omisión.
  - `limit` mayor que 100 → 422.
- **Controlador:**
  - Un rol `ASESOR` → 403 "Solo SUPERVISOR+ pueden ver el equipo".
  - `desde > hasta` → 422.
  - Asesor fuera de `usuariosAccesibles` → 403 "Fuera de tu alcance".
  - Asesor dentro → 200 con lo que devuelve el servicio.
  - Super Admin (`null`) → 200.
  - Deja la línea del log con el total.
- **Servicio:**
  - El conteo y la página usan `asesorId`, `inicio = desde 00:00:00` y `fin = hasta 23:59:59`, y la condición `gest_asesor_id` y `BETWEEN`, que son la definición de `reporteEquipo`.
  - `offset = (page - 1) * limit`.
  - Con total 0 no corre la consulta de la página.
  - Arma `resultado`, `estadoNuevo` y `firma` como objeto o null.
  - `cliente.nombre` es null si no hay nombre ni apellido.
  - `resultado_es_positivo` es Boolean.
  - `hasMore` es correcto en la última página.

### GenFlow (Vitest)

- **`TablaAsesores`:**
  - Con gestiones mayores a 0 hay un botón, y al hacer clic emite `ver-gestiones` con la fila.
  - Con 0 no hay botón.
  - Las pruebas de hoy siguen pasando.
- **`GestionesAsesorModal`:**
  - Al abrir pide `{ asesor_id, desde, hasta, page: 1, limit: 20 }`.
  - Muestra el total y el rango.
  - "Cargar más" pide la página 2 y no repite filas.
  - Una respuesta vieja no pisa la nueva.
  - "Ver cliente" solo aparece con `area_codigo` PRENEC, navega a `prenec-ficha` y emite `close`.
  - Un error muestra "Reintentar", que vuelve a pedir la misma página.
  - Con total 0 muestra "Sin gestiones en este rango".
- **`HistorialItem`:** con `fecha-completa` muestra `fmtFechaHora`; sin la prop, la fecha relativa.
- **`PanelSupervisor`:** el evento de la tabla abre la ventana con el asesor y el rango del panel.

## 6. Publicación

No hay migración.

1. Push del backend, después de revisar que `origin/main` sea ancestro. El usuario corre `deploy-mantix`.
2. Se publica GenFlow con `publicar-genflow.sh` y se comprueba como siempre, incluido `sw.js`.

Cada paso lleva el sí del usuario. El backend va primero: un GenFlow nuevo con el backend viejo recibiría 404 al abrir la ventana. Un GenFlow viejo con el backend nuevo no nota nada.

## 7. Fuera de alcance

- Descargar a Excel.
- Los paneles de supervisor de otras áreas (Empresariales, PAP, Fidelización, SVC).
- Filtrar por resultado o canal dentro de la ventana.
- Volver a la ventana abierta al regresar de la ficha: el panel se recarga como hoy.
- Cambiar cómo cuenta la tabla.
