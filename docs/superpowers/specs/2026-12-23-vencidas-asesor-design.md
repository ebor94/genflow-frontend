# Trazabilidad de las vencidas en el panel del supervisor — Diseño

Fecha: 2026-12-23. Ajuste 4 de la lista del 2026-12-22.

## 1. Qué se pide

En `/prenec/supervisor` (panel del supervisor de Prenecesidad), la tabla "Rendimiento del equipo" muestra por asesor el número de **Vencidas**. Hoy es solo un número. Al hacer clic en él, el supervisor debe ver la trazabilidad de esas vencidas: qué clientes son, desde cuándo están vencidos, qué se hizo con ellos por última vez y, si quiere, el historial completo de cada uno.

Decisión del usuario: **clientes + su historial** (lista de clientes vencidos con su última gestión y un botón para ver todas sus gestiones), con una **lista nueva** en el backend armada con la misma condición del número.

## 2. Qué cuenta hoy el número

`reportes.service.reporteEquipo`, paso 5 ("Vencidas acumuladas"): clientes (`sv_crm_prospectos`) con

- `prosp_asesor_id` = el asesor,
- `prosp_grupo_id` = el grupo cargado en el panel,
- `prosp_activo = 1`,
- `prosp_prox_gestion_fecha < hoy` (hoy = `hoyISO()`, la fecha de Colombia),
- estado con `estado_es_final = 0`.

Es una foto de hoy: no depende del rango de fechas del panel. Son **clientes**, no gestiones.

## 3. Backend (mantix-backend)

### 3.1 Ruta

`GET /api/sv/reportes/equipo/vencidas`

Validación (`crm.validation.js`, `reportes.equipoVencidas`, sobre query):

- `asesor_id`: entero ≥ 1, obligatorio.
- `grupo_id`: entero ≥ 1, obligatorio.
- `page`: entero ≥ 1, por omisión 1.
- `limit`: entero de 1 a 50, por omisión 20.

### 3.2 Permisos (`reportes.controller.equipoVencidas`)

Las mismas reglas del panel y de la lista de gestiones del asesor (spec 2026-12-10):

1. Solo jefes y supervisores (`ROLES_SUPERVISORES`); si no, 403 "Solo SUPERVISOR+ pueden ver el equipo".
2. El asesor al alcance (`asesorAlAlcance`); si no, 403 "Fuera de tu alcance".
3. El grupo como en `equipo`: JEFE_PAP siempre el grupo PAP (3), sin importar lo que pida; los demás, `grupoAlAlcance` (404 "Grupo no encontrado" o 403 "Grupo fuera de tu alcance").

Registra una línea de log: `[REPORTE_EQUIPO_VENCIDAS] usr_id=… asesor_id=… grupo_id=… total=…`.

### 3.3 Consulta (`reportes.service.vencidasDeAsesor(asesorId, grupoId, { page, limit })`)

SQL directo, como `gestionesDeAsesor`. La condición es la del paso 5 de `reporteEquipo`, con `:hoy = hoyISO()`:

```
p.prosp_asesor_id = :asesorId AND p.prosp_grupo_id = :grupoId AND p.prosp_activo = 1
AND p.prosp_prox_gestion_fecha < :hoy AND e.estado_es_final = 0
```

(`e` = `sv_cfg_estados_gestion` unido por `p.prosp_estado_id`.) Primero cuenta; si hay, trae la página.

Orden: la más vencida primero (`p.prosp_prox_gestion_fecha ASC, p.prosp_id ASC`).

Cada cliente:

- `prosp_id`, `nombre` (persona nombre + apellido), `telefono` (teléfono principal), `area_codigo`.
- `estado`: `{ estado_nombre, estado_color_hex }`.
- `prox_fecha` (`'AAAA-MM-DD'`, como texto), `prox_hora` (o null), `dias_vencida` (`DATEDIFF(:hoy, prox_fecha)`).
- `ultima_gestion`: la más reciente del cliente, la haya hecho quien sea (`gest_fecha_hora DESC, gest_id DESC`), con `gest_fecha_hora`, `gest_canal`, `gest_comentario`, `resultado` (`{ resultado_nombre, resultado_es_positivo }` o null) y `estadoNuevo` (`{ estado_nombre, estado_color_hex }` o null). Sin gestiones: `null`.

Respuesta: `{ hoy, total, page, limit, hasMore, items }`.

### 3.4 Lo que no cambia

El cálculo del número en `reporteEquipo`, la ruta `/equipo`, la lista de gestiones. Sin migración.

## 4. GenFlow (crm-frontend)

### 4.1 API

`reportesApi.equipoVencidas(params)` → `GET /reportes/equipo/vencidas`.

### 4.2 Tabla de asesores (`TablaAsesores.vue`)

Con `snap_vencidas_acumuladas > 0`, el número rojo pasa a ser un botón (`data-testid="btn-vencidas-<usr_id>"`, `title` y `aria-label` "Ver las vencidas de <asesor>") que emite `ver-vencidas` con la fila. En 0 queda como texto, igual que hoy. El color rojo se mantiene.

### 4.3 Panel (`PanelSupervisor.vue`)

Sabe de qué grupo salió cada fila (también en "Consolidado", donde se juntan las filas de todos los grupos) y abre la ventana con `{ usrId, nombre, grupoId }`.

### 4.4 Ventana nueva (`components/dashboard/VencidasAsesorModal.vue`)

- Título "Vencidas de <asesor>"; debajo, "<total> cliente(s) · al <hoy>" (fecha que devuelve el servidor).
- Una tarjeta por cliente, la más vencida primero:
  - nombre y teléfono;
  - estado con su color;
  - "Debía: <fecha>[, <hora>]" y "<n> día(s)" en rojo;
  - la última gestión: fecha y hora, canal, resultado y comentario (cortado a 2 líneas); o "Sin gestiones";
  - botones "Ver gestiones" (abre `GestionesClienteModal`, el historial del cliente que ya usa el reporte de ventas, encima de esta ventana) y "Ver cliente" (solo si `area_codigo === 'PRENEC'`; va a `prenec-ficha`).
- Carga de a 20 con "Ver más"; un error muestra el mensaje y "Reintentar"; solo aplica la respuesta del último pedido (el patrón de `GestionesAsesorModal`).
- Sin clientes: "No tiene clientes vencidos." (el número de la tabla pudo cargarse antes).

### 4.5 Solo en Prenecesidad (decisión del usuario del 2026-12-23, tras la revisión final)

`PanelSupervisor.vue` también lo usan `/emp/supervisor`, `/pap/supervisor` y `/svc/supervisor` (PanelSupervisorEmp, PanelSupervisorPap y PanelSupervisorSvc lo envuelven sin props). El botón sale solo en `/prenec/supervisor`: `TablaAsesores` y `PanelSupervisor` reciben la prop `conVencidas` (por omisión `false`) y la ruta `prenec-supervisor` la enciende con `props: { conVencidas: true }`. En los otros paneles el número queda como texto rojo, igual que hoy, y la ventana no se monta. (En Empresariales el cliente es una empresa, `prosp_empresa_id`, y la ventana habría mostrado "Sin nombre".)

## 5. Orden de publicación

Backend primero (sin migración), luego GenFlow.

## 6. Pruebas

Backend:

- Ruta: un asesor → 403; asesor fuera de alcance → 403; grupo fuera de alcance → 403; grupo inexistente → 404; JEFE_PAP con otro `grupo_id` → usa el 3; validación (falta `asesor_id` o `grupo_id`, `limit` > 50 → 422); respuesta y log.
- Servicio: el SQL tiene la condición del número (asesor, grupo, activo, `< :hoy`, estado no final), el orden, los reemplazos (hoy, página); cómo se arma cada cliente (estado, días, última gestión, cliente sin gestiones → `null`); sin clientes no pide la página.

GenFlow:

- `TablaAsesores`: botón con número > 0, texto con 0, emite `ver-vencidas`.
- `PanelSupervisor`: abre la ventana con el grupo de la fila, en "Consolidado" y en la pestaña de un grupo.
- `VencidasAsesorModal`: qué pide, qué muestra (días, última gestión, sin gestiones), "Ver más", error y "Reintentar", "Ver gestiones" abre el historial del cliente, "Ver cliente" navega (y no aparece fuera de Prenecesidad), lista vacía.

## 7. Fuera de alcance

El menú del celular, el panel de Fidelización, los paneles del supervisor de Empresariales, PAP y SVC (ver 4.5), cambiar cómo se calcula el número, acciones sobre los clientes desde la ventana (reasignar, reprogramar).
