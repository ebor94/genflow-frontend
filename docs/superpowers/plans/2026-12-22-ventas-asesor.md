# Reporte de ventas de cada asesor — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En `/prenec/reportes` cada asesor ve el reporte de ventas de las ventas que se le cuentan ("Mis ventas"); jefes y supervisores siguen viendo todo igual.

**Architecture:** En el backend, `preparar` del controlador de reportes gana la opción `permitirAsesor`, que solo usan Ventas y su Excel: el asesor entra y el servicio filtra `v.venta_asesor_id` con el id de la sesión. En GenFlow, la ruta deja entrar al nivel 4, el menú muestra "Mis ventas" al asesor, la pantalla le muestra solo Ventas sin pestañas, y `ReporteVentas` con la prop `propias` oculta el filtro y la agrupación por asesor.

**Tech Stack:** Backend Express + Sequelize (SQL directo con `sequelize.query`) + Joi, pruebas jest + supertest. GenFlow Vue 3 `<script setup>` + Pinia + Tailwind, pruebas Vitest + @vue/test-utils + @pinia/testing.

Spec: `docs/superpowers/specs/2026-12-22-ventas-asesor-design.md` (GenFlow, commit 4f330a2).

## Global Constraints

- **Worktrees y ramas:** backend `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-ventas-asesor` (rama `feat/ventas-asesor` desde origin/main c42ee5d); GenFlow `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-ventas-asesor` (rama `feat/ventas-asesor`, base main 0a56f41). `node_modules` es un enlace: no correr `npm install`. No push, no tocar `main`, no cambiar de rama.
- **Nunca** arrancar `server.js`, ni `sequelize.sync`, ni conectarse a ninguna base. Las pruebas simulan los modelos y las consultas.
- **"Lo suyo" = las ventas que se le cuentan al asesor:** `v.venta_asesor_id` = el `usr_id` de la sesión (`req.scope.asesorId`, que pone `svAreaGuard`). Nunca un id que venga en el pedido.
- **El asesor ve solo Ventas y su Excel.** Clientes nuevos, Descartados, Salas de velación y el Excel de salas siguen respondiéndole 403 "Solo jefes y supervisores ven los reportes".
- Para el asesor no se filtra por grupo (`grupos: null`); para jefes y supervisores, `asesorId: null` y los grupos como hoy.
- No cambian: el rango de 366 días, el tope de 3000 ventas, la revisión del área ("Fuera de tu área"), la forma de la respuesta, el Excel, las columnas del detalle, las gráficas, el historial de cada cliente, el registro en el log.
- **Roles de jefes y supervisores** (la misma lista del menú): `SUPER_ADMIN`, `GERENTE_GENERAL`, `DIRECTOR_COMERCIAL`, `ADMIN_AREA`, `JEFE_PAP`, `SUPERVISOR`, `COORDINADOR_PREVISION`.
- **Textos exactos:** título "Mis ventas"; menú "Mis ventas" con el icono "💰", justo después de "Presupuesto". Para jefes, el título "Reportes de Prenecesidad" y el menú "📋 Reportes" no cambian.
- **Fuera de alcance:** otras pestañas para asesores, quién ve el historial de un cliente, el menú inferior del celular (`BottomNav.vue`), otras áreas.
- **Estilo:** punto y coma; comentarios en español.
- **Commits:** mensaje en español con el prefijo del plan, terminado en `Co-Authored-By:` del modelo que hace el commit (Haiku: `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`).
- **Suite completa del backend:** `npx jest --testPathIgnorePatterns=/node_modules/ '--testPathIgnorePatterns=\.int\.test\.js$' --testPathIgnorePatterns=src/trk/__tests__/servidor.test.js`. Pasar los tres patrones: el de línea de comandos reemplaza al de package.json, y sin `\.int\.test\.js$` corren las pruebas de integración. Fallas de base (no son regresiones; no tocarlas): `src/masajes/__tests__/adapters.n8n.test.js`, `src/masajes/__tests__/adapters.test.js`, `tests/afiliadoEmpresaAccess.test.js`, `tests/invitacion.service.test.js`, `test/grupoIndivII.test.js`; intermitentes `tests/publicEventos.routes.test.js` y `tests/strictRateLimit.test.js`. Nunca correr `src/trk/__tests__/servidor.test.js`.

---

## Tarea 1 (backend): el servicio de ventas puede traer solo las de un asesor

**Files:**
- Modify: `src/sv/services/reporteVentas.service.js` (comentario de arriba, comentario y cuerpo de `ventas`)
- Test: `tests/reporteVentas.service.test.js` (pruebas nuevas al final)

**Interfaces:**
- Produces: `reporteVentas.ventas(cat, { grupos = null, desde, hasta, asesorId = null })`. Con `asesorId`, la consulta agrega `v.venta_asesor_id = :asesorId` y lo manda en los reemplazos. Sin él, igual que hoy. La respuesta (`{ ventas }` o `{ demasiados: true }`) no cambia. La Tarea 2 lo llama con `asesorId`.

- [ ] **Step 1: Prueba que falla**

Al final de `tests/reporteVentas.service.test.js`, agregar:

```js
describe('reporteVentas.ventas de un asesor (spec 2026-12-22)', () => {
  test('con asesorId trae solo las ventas que se le cuentan a ese asesor', async () => {
    responder({ ventas: [FILA(1)], items: [ITEM(1, 5, 'Lote', 'Lotes', 1, '1000000.00')] });
    const r = await svc.ventas(CAT, { ...RANGO, asesorId: 12 });
    const [sql, opciones] = llamada(VENTAS);
    expect(sql).toMatch(/v\.venta_asesor_id = :asesorId/);
    expect(sql).not.toMatch(/prosp_grupo_id IN/);
    expect(opciones.replacements).toMatchObject({ areaId: 1, desde: '2026-12-01', hasta: '2026-12-11', asesorId: 12 });
    expect(r.ventas.map((v) => v.venta_id)).toEqual([1]);
  });

  test('sin asesorId la consulta no filtra por asesor', async () => {
    responder();
    await svc.ventas(CAT, RANGO);
    expect(llamada(VENTAS)[0]).not.toMatch(/venta_asesor_id = :asesorId/);
  });
});
```

(`responder`, `llamada`, `VENTAS`, `FILA`, `ITEM`, `CAT` y `RANGO` ya están definidos arriba en el archivo.)

- [ ] **Step 2: Ver que falla**

Run: `npx jest tests/reporteVentas.service.test.js`
Expected: FAIL en "con asesorId trae solo las ventas…" (la consulta no tiene `v.venta_asesor_id = :asesorId`). La segunda prueba nueva ya pasa: protege que sin `asesorId` no cambie nada.

- [ ] **Step 3: Implementar**

En `src/sv/services/reporteVentas.service.js`:

1. En el comentario de arriba, la línea
```
 * El permiso, el rango y los grupos los revisa el controlador. La fuente, el punto, el grupo y
```
pasa a
```
 * El permiso, el rango, los grupos y el asesor los decide el controlador. La fuente, el punto, el grupo y
```

2. El comentario y el comienzo de `ventas` quedan:
```js
/**
 * Ventas no anuladas de Prenecesidad con venta_fecha entre desde y hasta (AAAA-MM-DD), de la
 * más reciente a la más antigua. grupos: null = toda el área; si no, solo clientes de esos
 * grupos. asesorId: solo las ventas que se le cuentan a ese asesor (spec 2026-12-22).
 * Con más de TOPE_VENTAS devuelve { demasiados: true }; si no, { ventas }.
 */
async function ventas(cat, { grupos = null, desde, hasta, asesorId = null }) {
  if (grupos && !grupos.length) return { ventas: [] };
  const condiciones = ['v.venta_anulada = 0', 'v.venta_area_id = :areaId', 'v.venta_fecha BETWEEN :desde AND :hasta'];
  if (grupos) condiciones.push('p.prosp_grupo_id IN (:grupos)');
  if (asesorId) condiciones.push('v.venta_asesor_id = :asesorId');
  const filas = await ventasDelRango(condiciones, { areaId: cat.areaId, desde, hasta, grupos, asesorId, tope: TOPE_VENTAS + 1 });
```

El resto de `ventas`, `enOrden` y las consultas no cambian.

- [ ] **Step 4: Ver que pasan**

Run: `npx jest tests/reporteVentas.service.test.js tests/reporteVentas.routes.test.js`
Expected: PASS, las 2 suites.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/reporteVentas.service.js tests/reporteVentas.service.test.js
git commit -m "feat(sv): el servicio del reporte de ventas puede traer solo las ventas de un asesor

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 2 (backend): el asesor entra a Ventas y a su Excel con lo suyo

**Files:**
- Modify: `src/sv/controllers/reportesPrenec.controller.js` (comentario de arriba, `preparar`, `ventas`, `ventasExcel`)
- Test: `tests/reporteVentas.routes.test.js` (ajustes y pruebas nuevas)

**Interfaces:**
- Consumes: `reporteVentas.ventas(cat, { grupos, desde, hasta, asesorId })` (Tarea 1).
- Produces: `GET /reportes/prenec/ventas` y `POST /reportes/prenec/ventas/excel` responden 200 a un ASESOR con solo sus ventas; las demás rutas de reportes le siguen respondiendo 403. La respuesta no cambia de forma.

- [ ] **Step 1: Pruebas que fallan**

En `tests/reporteVentas.routes.test.js`:

1. En `describe('GET /reportes/prenec/ventas', …)`, la tabla de la primera prueba deja solo la fila del área ajena:
```js
  test.each([
    ['ADMIN_AREA de otra área', ADMIN_OTRA, 'Fuera de tu área']
  ])('%s → 403 sin consultar', async (_n, user, mensaje) => {
```
(el cuerpo de esa prueba no cambia).

2. En la prueba `'%s → 200'` de ese mismo bloque, la línea
```js
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos, desde: '2026-12-01', hasta: '2026-12-11' });
```
pasa a
```js
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos, desde: '2026-12-01', hasta: '2026-12-11', asesorId: null });
```

3. Al final de ese bloque `describe('GET /reportes/prenec/ventas', …)`, antes de su `});`, agregar:
```js
  test('ASESOR → 200 solo con sus ventas: su usr_id y sin grupos', async () => {
    const r = await pedirVentas(ASESOR);
    expect(r.status).toBe(200);
    expect(r.body.data.total).toBe(3);
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: null, desde: '2026-12-01', hasta: '2026-12-11', asesorId: 7 });
    expect(logger.info).toHaveBeenCalledWith('[REPORTE_PRENEC] tipo=ventas usr_id=7 desde=2026-12-01 hasta=2026-12-11 total=3');
  });

  test('un asesor_id en el pedido no cambia el asesor: sale de la sesión', async () => {
    const r = await pedirVentas(ASESOR, `${RANGO}&asesor_id=99`);
    expect(r.status).toBe(200);
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: null, desde: '2026-12-01', hasta: '2026-12-11', asesorId: 7 });
  });

  test('un ADMIN_AREA que manda asesor_id sigue viendo toda el área', async () => {
    await pedirVentas(ADMIN, `${RANGO}&asesor_id=99`);
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: null, desde: '2026-12-01', hasta: '2026-12-11', asesorId: null });
  });

  test('un ASESOR de otra área → 403 sin consultar', async () => {
    const r = await pedirVentas(usuario('ASESOR', { usr_area_id: 2, usr_grupo_id: 2 }));
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: 'Fuera de tu área' });
    expect(svc.ventas).not.toHaveBeenCalled();
  });
```

4. En `describe('POST /reportes/prenec/ventas/excel', …)`:
   - En la prueba `'escribe las ventas de los ids en ese orden…'`, la línea
```js
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: null, desde: '2026-12-01', hasta: '2026-12-11' });
```
   pasa a
```js
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: null, desde: '2026-12-01', hasta: '2026-12-11', asesorId: null });
```
   - En la prueba `'el SUPERVISOR descarga solo con sus grupos'`, la línea
```js
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: [1, 11], desde: '2026-12-01', hasta: '2026-12-11' });
```
   pasa a
```js
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: [1, 11], desde: '2026-12-01', hasta: '2026-12-11', asesorId: null });
```
   - La prueba completa
```js
  test('ASESOR → 403', async () => {
    const r = await pedirExcel(ASESOR, BODY);
    expect(r.status).toBe(403);
    expect(json(r).message).toBe('Solo jefes y supervisores ven los reportes');
  });
```
   se reemplaza por
```js
  test('el ASESOR descarga solo sus ventas', async () => {
    const r = await pedirExcel(ASESOR, BODY);
    expect(r.status).toBe(200);
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: null, desde: '2026-12-01', hasta: '2026-12-11', asesorId: 7 });
    expect(excel.escribir.mock.calls[0][0].ventas).toEqual([VENTAS[2], VENTAS[0]]);
  });
```

Las pruebas de `tests/reportesPrenec.routes.test.js` (nuevos y descartados) y `tests/reporteSalas.routes.test.js` (salas y su Excel) que esperan 403 para el ASESOR no se tocan: deben seguir pasando.

- [ ] **Step 2: Ver que fallan**

Run: `npx jest tests/reporteVentas.routes.test.js`
Expected: FAIL — el ASESOR recibe 403 ("Solo jefes y supervisores ven los reportes") y `svc.ventas` no recibe `asesorId`.

- [ ] **Step 3: Implementar**

En `src/sv/controllers/reportesPrenec.controller.js`:

1. En el comentario de arriba, después de la línea
```
 * el área), con rango hasta 366 días.
```
agregar:
```
 * Un asesor (spec 2026-12-22) ve solo Ventas y su Excel, con las ventas que se le cuentan; su id
 * sale de la sesión. Las demás pestañas le siguen respondiendo 403.
```

2. Después de la línea `const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';` agregar:
```js
// Ventas y su Excel dejan entrar al asesor (spec 2026-12-22).
const CON_ASESOR = { permitirAsesor: true };
```

3. El comentario y la función `preparar` completos quedan:
```js
/**
 * Revisa el permiso y el rango. Devuelve { cat, grupos, desde, hasta, asesorId }, o null si ya
 * respondió. grupos: null = toda el área. asesorId: el asesor que ve lo suyo (solo con
 * permitirAsesor); null para jefes y supervisores. fuente: de dónde salen las fechas (query o,
 * en el Excel, body).
 */
async function preparar(req, res, {
  fuente = req.query,
  maxDias = MAX_DIAS,
  mensajeRango = `El rango no puede pasar de ${MAX_DIAS} días`,
  permitirAsesor = false
} = {}) {
  // El id del asesor sale de la sesión (svAreaGuard), nunca del pedido.
  const asesorId = permitirAsesor && req.scope?.asesorId ? Number(req.scope.asesorId) : null;
  if (!asesorId && !ROLES_SUPERVISORES.includes(req.user.rol?.rol_codigo)) {
    prohibido(res, 'Solo jefes y supervisores ven los reportes');
    return null;
  }
  // Cada fecha por omisión es hoy en Colombia; la que falte toma el valor de la otra.
  const desde = fuente.desde || fuente.hasta || hoyBogotaISO();
  const hasta = fuente.hasta || fuente.desde || hoyBogotaISO();
  if (desde > hasta) {
    invalido(res, 'La fecha Desde no puede ser mayor que Hasta');
    return null;
  }
  if (diasDelRango(desde, hasta) > maxDias) {
    invalido(res, mensajeRango);
    return null;
  }
  const cat = await reportesPrenec.catalogo();
  const areas = areaIdsAccesibles(req.user); // null = todas
  if (areas !== null && !areas.map(Number).includes(Number(cat.areaId))) {
    prohibido(res, 'Fuera de tu área');
    return null;
  }
  // El asesor no se limita por grupo, solo por asesor.
  const grupos = !asesorId && req.scope?.grupoId
    ? [...new Set([...(grupoIdsAccesibles(req.user) || []), req.scope.grupoId].map(Number))]
    : null;
  return { cat, grupos, desde, hasta, asesorId };
}
```

4. En `ventas`, las líneas
```js
    const p = await preparar(req, res);
    if (!p) return;
    const r = await reporteVentas.ventas(p.cat, { grupos: p.grupos, desde: p.desde, hasta: p.hasta });
```
pasan a
```js
    const p = await preparar(req, res, CON_ASESOR);
    if (!p) return;
    const r = await reporteVentas.ventas(p.cat, { grupos: p.grupos, desde: p.desde, hasta: p.hasta, asesorId: p.asesorId });
```

5. En `ventasExcel`, las líneas
```js
    const p = await preparar(req, res, { fuente: req.body });
    if (!p) return;
    const r = await reporteVentas.ventas(p.cat, { grupos: p.grupos, desde: p.desde, hasta: p.hasta });
```
pasan a
```js
    const p = await preparar(req, res, { ...CON_ASESOR, fuente: req.body });
    if (!p) return;
    const r = await reporteVentas.ventas(p.cat, { grupos: p.grupos, desde: p.desde, hasta: p.hasta, asesorId: p.asesorId });
```

`nuevos`, `descartados`, `salas` y `salasExcel` no se tocan.

- [ ] **Step 4: Ver que pasan**

Run: `npx jest tests/reporteVentas.routes.test.js tests/reporteVentas.service.test.js tests/reportesPrenec.routes.test.js tests/reporteSalas.routes.test.js`
Expected: PASS, las 4 suites.

- [ ] **Step 5: Suite completa del backend**

Run: `npx jest --testPathIgnorePatterns=/node_modules/ '--testPathIgnorePatterns=\.int\.test\.js$' --testPathIgnorePatterns=src/trk/__tests__/servidor.test.js 2>&1 | tail -40`
Expected: solo fallan las suites de base de las restricciones globales (y, a veces, las intermitentes). Ninguna `*.int.test.js` en la salida. Cualquier otra que falle se corre sola; si sigue fallando, se reporta sin tocar código ajeno.

- [ ] **Step 6: Commit**

```bash
git add src/sv/controllers/reportesPrenec.controller.js tests/reporteVentas.routes.test.js
git commit -m "feat(sv): el asesor ve el reporte de ventas y el Excel de sus propias ventas

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 3 (GenFlow): el reporte de ventas en modo "propias"

**Files:**
- Modify: `src/components/reportes/ReporteVentas.vue`
- Test: `src/components/reportes/__tests__/ReporteVentas.spec.js` (bloque nuevo al final)

**Interfaces:**
- Produces: `<ReporteVentas :desde :hasta propias />`. Prop `propias` (Boolean, por omisión `false`): con `true` no aparecen el filtro `filtro-asesor` ni la opción "Asesor" de `agrupar-por`. Sin la prop, igual que hoy. La Tarea 4 la usa.

- [ ] **Step 1: Prueba que falla**

Al final de `src/components/reportes/__tests__/ReporteVentas.spec.js`, agregar:

```js
describe('ReporteVentas — las ventas propias de un asesor (spec 2026-12-22)', () => {
  const agrupaciones = (w) => w.findAll('[data-testid="agrupar-por"] option').slice(1).map((o) => o.text());

  beforeEach(() => {
    vi.clearAllMocks();
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
  });

  it('con propias no muestra el filtro Asesor ni la opción Asesor de Agrupar por', async () => {
    const w = factory({ propias: true });
    await flushPromises();
    expect(w.find('[data-testid="filtro-asesor"]').exists()).toBe(false);
    expect(w.find('[data-testid="filtro-grupo"]').exists()).toBe(true);
    expect(agrupaciones(w)).toEqual(['Fuente', 'Grupo', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen', 'Mes']);
    expect(vistas(w)).toEqual([3, 2, 1]);
  });

  it('sin propias los dos están, como siempre', async () => {
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="filtro-asesor"]').exists()).toBe(true);
    expect(agrupaciones(w)).toEqual(['Fuente', 'Asesor', 'Grupo', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen', 'Mes']);
  });
});
```

(`factory`, `RESP`, `TRES`, `vistas`, `reportesApi` y `flushPromises` ya están en el archivo. `slice(1)` salta la opción "Seleccione..." que agrega `BaseSelect`.)

- [ ] **Step 2: Ver que falla**

Run: `npx vitest run src/components/reportes/__tests__/ReporteVentas.spec.js`
Expected: FAIL en "con propias…" (el filtro Asesor y la opción Asesor siguen ahí). "sin propias…" ya pasa.

- [ ] **Step 3: Implementar**

En `src/components/reportes/ReporteVentas.vue`:

1. Al final del comentario de arriba, antes de ` */`, agregar la línea:
```
 * Con `propias` (el asesor que ve sus ventas, spec 2026-12-22) no hay filtro ni agrupación por asesor.
```

2. `defineProps` queda:
```js
const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true },
  propias: { type: Boolean, default: false }
});
```

3. El `computed` `selects` queda:
```js
// Con propias no se filtra por asesor: siempre sería el mismo.
const selects = computed(() => FILTROS.filter((f) => !(props.propias && f.id === 'asesor')).map((f) => ({
  ...f, opciones: [{ value: TODAS, label: 'Todas' }, ...opciones.value[f.id]]
})));
const agrupaciones = computed(() => (props.propias ? AGRUPACIONES.filter((a) => a.value !== 'asesor') : AGRUPACIONES));
```

4. En el `<template>`, el selector de agrupación
```html
      <BaseSelect v-model="agruparPor" label="Agrupar por" aria-label="Agrupar por" :options="AGRUPACIONES"
                  data-testid="agrupar-por" class="w-44" />
```
pasa a
```html
      <BaseSelect v-model="agruparPor" label="Agrupar por" aria-label="Agrupar por" :options="agrupaciones"
                  data-testid="agrupar-por" class="w-44" />
```

`filtros` sigue teniendo la clave `asesor` (queda en "Todas"); nada más cambia.

- [ ] **Step 4: Ver que pasan**

Run: `npx vitest run src/components/reportes/__tests__/ReporteVentas.spec.js`
Expected: PASS, sin avisos de Vue.

- [ ] **Step 5: Commit**

```bash
git add src/components/reportes/ReporteVentas.vue src/components/reportes/__tests__/ReporteVentas.spec.js
git commit -m "feat(crm): el reporte de ventas puede mostrar solo las ventas propias, sin filtro ni agrupación por asesor

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 4 (GenFlow): el asesor entra a "Mis ventas"

**Files:**
- Modify: `src/router/index.js` (ruta `prenec-reportes`)
- Modify: `src/components/layout/AppSidebar.vue` (menú de Prenecesidad)
- Modify: `src/views/prenecesidad/ReportesPrenec.vue`
- Test: `src/router/__tests__/reportes.spec.js` (nuevo), `src/components/layout/__tests__/AppSidebar.reportes.spec.js`, `src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`

**Interfaces:**
- Consumes: la prop `propias` de `ReporteVentas` (Tarea 3). El backend de las Tareas 1-2 responde las ventas del asesor.
- Consumes: `useAuthStore().rolCodigo` (texto del rol o `null`).

- [ ] **Step 1: Pruebas que fallan**

1. Crear `src/router/__tests__/reportes.spec.js`:
```js
import { describe, it, expect } from 'vitest';
import router from '@/router';

describe('ruta de Reportes de Prenecesidad', () => {
  it('/prenec/reportes es de Prenecesidad y deja entrar al asesor (nivel 4)', () => {
    const r = router.getRoutes().find((x) => x.name === 'prenec-reportes');
    expect(r.path).toBe('/prenec/reportes');
    expect(r.meta.areaCodigo).toBe('PRENEC');
    expect(r.meta.requiereAuth).toBe(true);
    expect(r.meta.nivelMaximo).toBe(4);
  });
});
```

2. En `src/components/layout/__tests__/AppSidebar.reportes.spec.js`, la prueba
```js
  it('un asesor no ve Reportes', async () => {
    const e = await etiquetas('ASESOR');
    expect(e.some((t) => t.includes('Reportes'))).toBe(false);
  });
```
se reemplaza por
```js
  it('un asesor ve Mis ventas justo después de Presupuesto, y no Reportes ni Panel supervisor', async () => {
    const e = await etiquetas('ASESOR');
    const i = e.findIndex((t) => t.includes('Presupuesto'));
    expect(i).toBeGreaterThan(-1);
    expect(e[i + 1]).toContain('Mis ventas');
    expect(e[i + 1]).toContain('💰');
    expect(e.some((t) => t.includes('Reportes'))).toBe(false);
    expect(e.some((t) => t.includes('Panel supervisor'))).toBe(false);
  });

  it.each(['ADMIN_AREA', 'SUPERVISOR', 'GERENTE_GENERAL'])('%s no ve Mis ventas', async (rol) => {
    const e = await etiquetas(rol);
    expect(e.some((t) => t.includes('Mis ventas'))).toBe(false);
  });
```

3. En `src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`:
   - El `vi.mock` de `ReporteVentas.vue` queda (prop `propias` de tipo Boolean, para que llegue `true`/`false`):
```js
vi.mock('@/components/reportes/ReporteVentas.vue', () => ({
  default: {
    name: 'ReporteVentas',
    props: { desde: String, hasta: String, propias: Boolean },
    template: '<div data-testid="rep-ventas" :data-propias="String(propias)">{{ desde }}|{{ hasta }}</div>'
  }
}));
```
   - Junto a los demás `import` (después de los `vi.mock`), agregar:
```js
import { createTestingPinia } from '@pinia/testing';
import { useAuthStore } from '@/stores/useAuthStore';
```
   - Después de la línea `const hay = (w, id) => w.find(\`[data-testid="${id}"]\`).exists();`, agregar:
```js
// Monta la pantalla con la sesión de un rol; por omisión, un supervisor (como hasta ahora).
function montar(rol = 'SUPERVISOR') {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).rolCodigo = rol;
  return mount(ReportesPrenec, { global: { plugins: [pinia] } });
}
```
   - Cambiar **todas** las apariciones de `mount(ReportesPrenec)` en las pruebas existentes por `montar()` (por ejemplo: `sed -i '' 's/mount(ReportesPrenec)/montar()/' src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`, y revisar que la de dentro de `montar` siga siendo `mount(ReportesPrenec, { global: … })`, que no cambia porque lleva más texto). Ninguna aserción existente cambia.
   - Al final del archivo, agregar:
```js
describe('ReportesPrenec · asesor (spec 2026-12-22)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('el asesor ve "Mis ventas", sin pestañas, con sus ventas', () => {
    const w = montar('ASESOR');
    expect(w.find('h1').text()).toBe('Mis ventas');
    expect(w.findAll('[role="tab"]')).toHaveLength(0);
    expect(hay(w, 'rep-nuevos')).toBe(false);
    expect(w.find('[data-testid="rep-ventas"]').text()).toBe('2026-12-09|2026-12-09');
    expect(w.find('[data-testid="rep-ventas"]').attributes('data-propias')).toBe('true');
  });

  it('el asesor cambia el rango con los atajos y su rango llega hasta 366 días', async () => {
    const w = montar('ASESOR');
    await w.find('[data-testid="preset-7"]').trigger('click');
    expect(w.find('[data-testid="rep-ventas"]').text()).toBe('2026-12-03|2026-12-09');
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-09');
    expect(hay(w, 'rango-aviso')).toBe(false);
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-08');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('El rango no puede pasar de 366 días');
    expect(hay(w, 'rep-ventas')).toBe(false);
  });

  it.each(['SUPERVISOR', 'ADMIN_AREA'])('%s ve el título de siempre, las cuatro pestañas y Ventas sin propias', async (rol) => {
    const w = montar(rol);
    expect(w.find('h1').text()).toBe('Reportes de Prenecesidad');
    expect(w.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Clientes nuevos', 'Descartados', 'Salas de velación', 'Ventas']);
    await w.find('[data-testid="tab-ventas"]').trigger('click');
    expect(w.find('[data-testid="rep-ventas"]').attributes('data-propias')).toBe('false');
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/router/__tests__/reportes.spec.js src/components/layout/__tests__/AppSidebar.reportes.spec.js src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`
Expected: FAIL — `nivelMaximo` es 3, el asesor no ve "Mis ventas" y la pantalla del asesor muestra "Reportes de Prenecesidad" con pestañas. (Las pruebas existentes de la pantalla, ya con `montar()`, pasan.)

- [ ] **Step 3: Implementar — ruta**

En `src/router/index.js`, la ruta
```js
  { path: '/prenec/reportes',    name: 'prenec-reportes',  component: () => import('@/views/prenecesidad/ReportesPrenec.vue'),
    meta: { requiereAuth: true, areaCodigo: 'PRENEC', nivelMaximo: 3 } },
```
pasa a
```js
  // Nivel 4: el asesor entra a ver sus ventas (spec 2026-12-22); la pantalla le muestra solo eso.
  { path: '/prenec/reportes',    name: 'prenec-reportes',  component: () => import('@/views/prenecesidad/ReportesPrenec.vue'),
    meta: { requiereAuth: true, areaCodigo: 'PRENEC', nivelMaximo: 4 } },
```

- [ ] **Step 4: Implementar — menú**

En `src/components/layout/AppSidebar.vue`, en `case 'PRENEC'`, la línea
```js
      { to: { name: 'prenec-presupuesto' }, label: 'Presupuesto',   icon: '🎯' },
```
pasa a
```js
      { to: { name: 'prenec-presupuesto' }, label: 'Presupuesto',   icon: '🎯' },
      // El asesor ve su reporte de ventas (spec 2026-12-22); los jefes ven Reportes más abajo.
      ...(sup ? [] : [{ to: { name: 'prenec-reportes' }, label: 'Mis ventas', icon: '💰' }]),
```

- [ ] **Step 5: Implementar — pantalla**

En `src/views/prenecesidad/ReportesPrenec.vue`:

1. El comentario de arriba queda:
```js
/**
 * ReportesPrenec.vue — reportes de Prenecesidad para jefes y supervisores (spec 2026-12-09):
 * clientes nuevos, descartados, salas de velación (spec 2026-12-10) y ventas (spec 2026-12-11)
 * de un rango. Solo está montada la pestaña abierta; al cambiar de pestaña, sus filtros vuelven
 * a empezar y el rango se mantiene.
 * El asesor (spec 2026-12-22) ve "Mis ventas": solo el reporte de ventas de lo suyo, sin pestañas.
 */
```

2. Después de `import { diaLocal } from '@/utils/format';` agregar:
```js
import { useAuthStore } from '@/stores/useAuthStore';
```

3. Después de la constante `MAX_DIAS_SALAS`, agregar:
```js
// Jefes y supervisores (la misma lista del menú) ven las cuatro pestañas; los demás, solo sus ventas.
const ROLES_JEFES = ['SUPER_ADMIN', 'GERENTE_GENERAL', 'DIRECTOR_COMERCIAL', 'ADMIN_AREA', 'JEFE_PAP', 'SUPERVISOR', 'COORDINADOR_PREVISION'];

const auth = useAuthStore();
const esJefe = computed(() => ROLES_JEFES.includes(auth.rolCodigo));
```

4. La línea `const tab = ref('nuevos');` pasa a:
```js
const tab = ref(esJefe.value ? 'nuevos' : 'ventas');
```

5. En el `<template>`, el título
```html
      <h1 class="font-serif text-3xl text-brown-deep mb-3">Reportes de Prenecesidad</h1>
```
pasa a
```html
      <h1 class="font-serif text-3xl text-brown-deep mb-3">{{ esJefe ? 'Reportes de Prenecesidad' : 'Mis ventas' }}</h1>
```

6. La barra de pestañas
```html
    <div class="border-b border-text3/15 flex gap-1 mb-5 overflow-x-auto" role="tablist">
```
pasa a
```html
    <div v-if="esJefe" class="border-b border-text3/15 flex gap-1 mb-5 overflow-x-auto" role="tablist">
```

7. El bloque de los reportes queda:
```html
    <template v-if="!aviso">
      <ReporteVentas v-if="!esJefe" :desde="desde" :hasta="hasta" propias />
      <ReporteNuevos v-else-if="tab === 'nuevos'" :desde="desde" :hasta="hasta" />
      <ReporteDescartados v-else-if="tab === 'descartados'" :desde="desde" :hasta="hasta" />
      <ReporteSalas v-else-if="tab === 'salas'" :desde="desde" :hasta="hasta" />
      <ReporteVentas v-else :desde="desde" :hasta="hasta" />
    </template>
```

- [ ] **Step 6: Ver que pasan**

Run: `npx vitest run src/router/__tests__/reportes.spec.js src/router/__tests__/presupuesto.spec.js src/components/layout/__tests__/AppSidebar.reportes.spec.js src/components/layout/__tests__/AppSidebar.presupuesto.spec.js src/views/prenecesidad/__tests__/ReportesPrenec.spec.js src/components/reportes/__tests__/ReporteVentas.spec.js`
Expected: PASS, sin avisos de Vue.

- [ ] **Step 7: Suite completa y build**

Run: `npx vitest run 2>&1 | tail -15` y luego `npm run build 2>&1 | tail -5`
Expected: todas las pruebas pasan y el build termina sin error. No publicar nada; no agregar `dist/` al commit.

- [ ] **Step 8: Commit**

```bash
git add src/router/index.js src/router/__tests__/reportes.spec.js src/components/layout/AppSidebar.vue src/components/layout/__tests__/AppSidebar.reportes.spec.js src/views/prenecesidad/ReportesPrenec.vue src/views/prenecesidad/__tests__/ReportesPrenec.spec.js
git commit -m "feat(crm): el asesor entra a Mis ventas en Reportes de Prenecesidad

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Publicación (después de la revisión final, cada paso con el sí del usuario)

1. Push del backend: `git push origin HEAD:refs/heads/main` desde el worktree del backend, comprobando antes que es avance rápido sobre origin/main.
2. El usuario corre deploy-mantix.
3. GenFlow: mezclar `feat/ventas-asesor` en `main` (avance rápido), pruebas y build, push, respaldo y `publicar-genflow.sh`, comprobación de `assets/*.js` y `sw.js` por web.
