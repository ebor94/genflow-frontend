# Panel del día de Prenecesidad: asesor en cada tarjeta y contratos del mes — diseño

Fecha: 2026-12-14.
- Backend (mantix-backend): rama `feat/panel-dia-asesor`, desde origin/main 9e8fa7c.
- GenFlow (crm-frontend): rama `feat/panel-dia-asesor`, desde main 8465e37.

## Para qué

El usuario pidió dos cosas en `/prenec/panel-dia` (`PanelDia.vue`), con una captura del 2026-12-14 entrando como Admin (Urgentes 0, Hoy 83, Contratos mes 0):

1. Ver en cada tarjeta el asesor asignado a cada cliente o prospecto.
2. La tarjeta "Contratos mes" sale en 0.

## Lo que se encontró

- El panel pide `area_id` = Prenecesidad y `grupo_id` = Telemercadeo. El asesor ve solo sus prospectos (el alcance le pone `asesorId`). Supervisores, coordinadores, jefes, director, gerente y Admin ven los de todo su alcance.
- El servidor ya manda `prospecto.asesor` (`usr_id`, `usr_nombre`, `usr_apellido`) en `urgentes`, `hoy` y `nuevos`, pero `AgeCard.vue` no lo muestra.
- "Contratos mes" sale de `reportesApi.asesor(<usuario que entró>, { mes, anio })`. Eso llama a `reporteAsesor` y luego a `ventas.metricasPorAsesor([ese usuario])`, así que cuenta solo las ventas del mes de quien entró. El Admin no vende y por eso ve 0, aunque el panel le liste los prospectos de todo el grupo. La barra "Meta mensual" usa la meta personal (`sv_org_metas` por usuario). No hay metas de grupo cargadas: `reporteEquipo` busca campos que la tabla no tiene, así que siempre da 0.
- Hay otro problema en el mismo panel. `completados_hoy` filtra solo por quien hizo la gestión (`gest_asesor_id`) cuando el alcance es de un asesor. Para los demás no filtra por área ni grupo, así que al Admin le salen hasta 50 gestiones del día de todas las áreas.

## Decisiones del usuario

- El nombre del asesor se muestra solo a quien ve varios asesores. El asesor no lo ve, porque todas sus tarjetas son suyas. Un prospecto sin asesor dice "Sin asesor".
- Para quien ve varios asesores, "Contratos mes" cuenta los contratos del mes del grupo del panel (Prenecesidad Telemercadeo), con el mismo filtro de las listas. Se cuentan igual que hoy: ventas no anuladas más cierres ganados sin venta registrada.
- Enfoque A: el servidor del panel trae el número y, en el mismo cambio, se corrige el filtro de "Completados hoy". Necesita `deploy-mantix`.
- El asesor sigue viendo sus contratos y su barra de meta. Para los demás no hay barra de meta.

## Quién es quién

- **Asesor:** rol `ASESOR` o `AGENTE_SVC`. En GenFlow se lee de `auth.rolCodigo`.
- **Quien ve varios asesores:** cualquier otro rol (SUPERVISOR, COORDINADOR_PREVISION, JEFE_PAP, ADMIN_AREA, DIRECTOR_COMERCIAL, GERENTE_GENERAL, SUPER_ADMIN).

## Lo que se ve

### Tarjetas de Urgentes, Para hoy y Nuevos

- Quien ve varios asesores ve en cada tarjeta, debajo de la línea del teléfono y el estado, una línea en `text-xs text-text3`:
  - "Asesor: Ana Ruiz", con nombre y apellido separados por un espacio y sin espacios sobrantes;
  - "Sin asesor", si el prospecto no tiene asesor.
- El asesor ve la tarjeta igual que hoy.
- `AgeCard` también se usa en la Agenda inteligente y en el panel de SVC. Ahí no cambia nada.

### Completados hoy

- Quien ve varios asesores ve en cada fila la misma línea, "Asesor: …" o "Sin asesor", con el asesor asignado al prospecto. Va debajo del resultado de la gestión.
- La lista trae solo las gestiones del día de los prospectos del área, el grupo y el subproceso que pide el panel, dentro del alcance de quien entra.
- Al asesor le siguen saliendo solo las gestiones que hizo él.

### Contratos mes

- **Asesor:** igual que hoy. Los contratos son los de su reporte personal y la barra "Meta mensual" sale si tiene meta.
- **Quien ve varios asesores:** el número es `contratos_mes` del panel, no hay barra de meta y no se pide el reporte personal.
- Si la respuesta no trae `contratos_mes` (GenFlow publicado antes que el servidor), la tarjeta muestra 0.

## Servidor (mantix-backend)

No cambian las rutas, las validaciones ni las tablas, y no hay SQL que correr.

### `ventas.service.js`: `contratosDeProspectos`

Es una función nueva junto a `metricasPorAsesor`, para que la regla de qué es un contrato quede en un solo lugar.

- **Firma:** `contratosDeProspectos({ desde, hasta, areaId, grupoId, asesorId, subproceso })`. Devuelve un número.
- **Qué cuenta:**
  - las ventas no anuladas (`venta_anulada = 0`) con `venta_fecha` entre `desde` y `hasta`;
  - más los cierres ganados sin venta: gestiones con estado `estado_es_ganado = 1`, con `gest_fecha_hora` entre `desde 00:00:00` y `hasta 23:59:59`, sin una venta que las tenga en `venta_gest_id`, contadas una por prospecto y día (`COUNT(DISTINCT gest_prosp_id, DATE(gest_fecha_hora))`).
  - Es la misma definición de `metricasPorAsesor`.
- **Filtro, sobre el prospecto de cada venta o gestión:**
  - `prosp_area_id`, `prosp_grupo_id` y `prosp_subproceso` cuando llegan;
  - `prosp_asesor_id` cuando llega `asesorId`.
  - No se filtra por `prosp_activo`, igual que el reporte de Ventas.
  - Un `areaId` o `grupoId` puede llegar como lista (el alcance de un administrador de área): en ese caso se usa `IN`.
  - Los valores van como parámetros (`replacements`), nunca pegados al texto del SQL.

### `prospectos.service.js`: `panelDia`

- **`contratos_mes`:**
  - el mes es el del día del panel (`hoy`, el día de Colombia), del día 1 al último día de ese mes;
  - el filtro son los mismos valores que terminan en `baseWhere` para área, grupo, asesor y subproceso, después de aplicar los de la consulta;
  - se calcula en paralelo con las listas.
- **`completados_hoy`:**
  - el `include` del prospecto lleva un `where` con el área, el grupo y el subproceso que quedaron en `baseWhere`, y `required: true`;
  - el filtro por `gest_asesor_id` se mantiene cuando el alcance es de un asesor;
  - el prospecto incluye además a su `asesor` (`usr_id`, `usr_nombre`, `usr_apellido`).
- **Respuesta:** `{ urgentes, hoy, nuevos, completados_hoy, contratos_mes, fecha }`.

## GenFlow (crm-frontend)

- **`AgeCard.vue`:**
  - prop nueva `mostrarAsesor` (Boolean, por omisión `false`);
  - encendida, muestra la línea con `data-testid="asesor"`;
  - apagada, no muestra nada nuevo.
- **`PanelDia.vue`:**
  - `veVarios` es verdadero si `auth.rolCodigo` no es `ASESOR` ni `AGENTE_SVC`;
  - pasa `:mostrar-asesor="veVarios"` a las tarjetas de Urgentes, Para hoy y Nuevos;
  - en Completados hoy, si `veVarios`, muestra la línea con `data-testid="asesor"`;
  - "Contratos mes": si `veVarios`, el número sale de `store.panelDia.contratos_mes ?? 0`, no se llama a `reportesApi.asesor` y no hay barra; si no, todo sigue como hoy.
- El texto "Asesor: Nombre Apellido" o "Sin asesor" sale de una sola función, que usan la tarjeta y la fila de completados.
- **`useProspectosStore`:** el valor inicial de `panelDia` incluye `contratos_mes: 0`.

## Casos raros

- **Prospecto sin asesor:** dice "Sin asesor".
- **Asesor sin apellido:** solo el nombre, sin espacio al final.
- **Mes sin contratos:** 0.
- **Panel abierto el último día del mes, de noche en Colombia (ya es otro día en UTC):** cuenta el mes del día de Colombia, igual que el resto del panel.
- **Venta anulada:** no cuenta.
- **Cierre ganado que ya tiene su venta:** cuenta una sola vez, por la venta.

## Pruebas

- **Backend (jest, con los modelos simulados como `tests/panelDiaHoy.test.js`):**
  - `contratosDeProspectos`:
    - manda al SQL `desde` y `hasta` y los filtros de área, grupo, asesor y subproceso como parámetros;
    - usa `IN` con una lista;
    - devuelve un número.
  - `panelDia`:
    - pide `contratos_mes` con el mes del día de Colombia: el 2026-11-30 a las 8:30 p. m. en Colombia pide del 2026-11-01 al 2026-11-30;
    - lleva el área y el grupo de la consulta y `asesorId` cuando el alcance es de un asesor;
    - `completados_hoy` incluye el prospecto con `where` de área y grupo, `required: true` y su asesor;
    - la respuesta trae `contratos_mes`.
  - `tests/panelDiaHoy.test.js` sigue pasando; se ajusta su simulación de `ventas.service` si hace falta.
- **GenFlow (Vitest):**
  - `AgeCard`:
    - con `mostrarAsesor` muestra "Asesor: Ana Ruiz";
    - sin asesor muestra "Sin asesor";
    - por omisión no muestra la línea.
  - `PanelDia` como SUPERVISOR:
    - las tarjetas y los completados muestran "Asesor: …";
    - Contratos mes muestra el `contratos_mes` del panel (por ejemplo 7);
    - no se llama a `reportesApi.asesor` y no hay barra de meta.
  - `PanelDia` como ASESOR:
    - no hay línea de asesor;
    - Contratos mes y la barra salen de `reportesApi.asesor`.
  - Las pruebas existentes de `PanelDia` y `AgeCard` siguen pasando.

## Publicación

1. Backend: mezclar `feat/panel-dia-asesor` a main y subir, con el sí del usuario. Luego el usuario corre `deploy-mantix`. No hay SQL.
2. GenFlow: mezclar, subir y publicar con `publicar-genflow.sh`, con respaldo y comprobación de paridad (LAN y pública, `sw.js` con `no-store` y `cf-cache-status: BYPASS`).
3. Prueba con datos reales:
   - como supervisor o Admin, que Contratos mes cuadre con Reportes › Ventas del mes filtrado por grupo Telemercadeo más los cierres ganados sin venta;
   - que cada tarjeta diga su asesor;
   - como asesor, que nada cambie.

## Fuera de alcance

- Metas de grupo o una barra de meta para supervisores.
- La Agenda inteligente y el panel de SVC.
- Filtrar el panel por asesor.
- Cambiar quién puede ver qué (el alcance de cada rol).
