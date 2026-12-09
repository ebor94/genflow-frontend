# Reportes de Prenecesidad (clientes nuevos y descartados) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar a los jefes de Prenecesidad (ADMIN_AREA y los demás roles de jefe) una pantalla "Reportes" con la lista de clientes nuevos de un rango (con sus gestiones) y la de descartados del rango (con motivo y observación).

**Architecture:** El backend suma dos rutas de solo lectura, `GET /reportes/prenec/nuevos` y `GET /reportes/prenec/descartados`, con su controlador y su servicio. El servicio usa SQL directo con `replacements`. GenFlow suma la vista `/prenec/reportes` con dos pestañas, una pieza compartida de paginación (`useReportePaginado`), un filtro de asesor y una ventana de historial que usa la ruta que ya existe, `GET /gestiones?prosp_id=`.

**Tech Stack:**
- Backend: Express 4, Sequelize 6 (`sequelize.query`), Joi 18, Jest y supertest.
- Frontend: Vue 3 `<script setup>`, Pinia, Tailwind, Vitest con happy-dom, @vue/test-utils y @pinia/testing.

**Spec:** `docs/superpowers/specs/2026-12-09-reportes-prenec-design.md` (commit 02a7a9c).

## Dónde se trabaja

- **Backend:** `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-reportes-prenec`
  - Rama `feat/reportes-prenec`, desde `origin/main` 071525f.
  - `node_modules` está enlazado.
  - Las pruebas se corren con `npx jest <archivo>`.
- **GenFlow:** `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-reportes-prenec`
  - Rama `feat/reportes-prenec`, desde `main` 8776922.
  - `node_modules` está enlazado.
  - Las pruebas se corren con `npx vitest run <archivo>`.
- Las rutas de este plan son relativas a cada worktree. Las tareas 1 a 3 son del backend y las 4 a 8 de GenFlow.

## Global Constraints

- **Alcance.** Solo Prenecesidad (`area_codigo = 'PRENEC'`). Nada de Excel ni de otras áreas.
- **Quién ve los reportes.**
  - Rol en `ROLES_SUPERVISORES` y acceso al área Prenecesidad según `areaIdsAccesibles(user)`, donde `null` es todas.
  - Si `req.scope.grupoId` existe, solo `prosp_grupo_id` en `grupoIdsAccesibles(user)` más `scope.grupoId`. Si no, toda el área (`grupos = null`).
- **Mensajes 403, textuales:**
  - "Solo jefes y supervisores ven los reportes".
  - "Fuera de tu área".
- **Mensajes 422 `VALIDATION_ERROR`, textuales:**
  - "La fecha Desde no puede ser mayor que Hasta".
  - "El rango no puede pasar de 366 días".
- **Fechas.**
  - `desde` y `hasta` son 'YYYY-MM-DD'. Si falta uno, toma el valor del otro; si faltan los dos, hoy en Colombia (`hoyBogotaISO()`).
  - En SQL: `inicio = '<desde> 00:00:00'` y `fin = '<hasta> 23:59:59'`.
- **Paginación.**
  - Reportes: `limit` 50 por omisión y 100 como máximo; `page` 1 por omisión.
  - Ventana de gestiones: `limit` 20.
- **Filtros.**
  - Valores de `origen`: `'todos' | 'asesor' | 'lista'`.
  - Valores de `motivo`: los de `MOTIVOS_NO_COMPRA` o `'SIN_MOTIVO'`.
- **Rastro en el log**, textual y solo con identificadores:
  ```
  [REPORTE_PRENEC] tipo=<nuevos|descartados> usr_id=<id> desde=<desde> hasta=<hasta> total=<total>
  ```
- **Lo que no se toca:** `GET /prospectos`, `GestionesSalaModal.vue` y los reportes que ya existen.
- **Base de datos.** Nunca se arranca `server.js` ni `sequelize.sync` contra la base compartida. Las pruebas del backend usan mocks.
- **Git.**
  - Sin push.
  - Cada commit termina con la línea `Co-Authored-By` del modelo que lo hizo (el tuyo, con su nombre).

---

## Task 1: Servicio — catálogo y clientes nuevos (backend)

**Files:**
- Create: `src/sv/services/reportesPrenec.service.js`
- Test: `tests/reportesPrenec.service.test.js`

**Interfaces:**
- Produces:
  - `catalogo(): Promise<{ areaId: number, descartadosIds: number[] }>`. Lanza `Error('Falta configurar el área Prenecesidad')` si no existe el área.
  - `nuevos(cat, { grupos: number[] | null, desde: string, hasta: string, origen?: 'todos'|'asesor'|'lista', asesorId?: number|null, page?: number, limit?: number })`.
    - Devuelve `{ desde, hasta, total, page, limit, hasMore, asesores: [{ usr_id, nombre, total }], items: [...] }`, con la forma de items del spec.
  - Funciones internas que la tarea 2 reutiliza en el mismo archivo: `consultar`, `nombreDe`, `donde`, `base`, `replacementsDe`, `paginado`, `asesorDe`, `clienteDe`, `asesorFila`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `tests/reportesPrenec.service.test.js`:

```js
/** Reportes de Prenecesidad (spec 2026-12-09): catálogo y clientes nuevos. Solo lee, con SQL directo. */
jest.mock('../src/sv/models', () => ({
  sequelize: { query: jest.fn() },
  SvArea: { findOne: jest.fn() }, SvGrupo: { findAll: jest.fn() }, SvEstado: { findAll: jest.fn() }
}));

const M = require('../src/sv/models');
const svc = require('../src/sv/services/reportesPrenec.service');

const CAT = { areaId: 1, descartadosIds: [6] };
const BASE = { grupos: null, desde: '2026-12-01', hasta: '2026-12-09', page: 1, limit: 50 };

// Cada consulta se reconoce por un pedazo de su SQL.
const TOTAL    = /^\s*SELECT COUNT\(\*\) AS total\s+FROM/;
const FILAS    = /LIMIT :limit OFFSET :offset/;
const ASESORES = /GROUP BY u\.usr_id/;
const CONTEOS  = /GROUP BY g\.gest_prosp_id/;
const ULTIMAS  = /WHERE g\.gest_id IN \(:ultimas\)/;

function responder({ total = 0, filas = [], asesores = [], conteos = [], ultimas = [] } = {}) {
  M.sequelize.query.mockImplementation(async (sql) => {
    if (CONTEOS.test(sql)) return conteos;
    if (ULTIMAS.test(sql)) return ultimas;
    if (ASESORES.test(sql)) return asesores;
    if (FILAS.test(sql)) return filas;
    if (TOTAL.test(sql)) return [{ total }];
    throw new Error(`consulta inesperada: ${sql}`);
  });
}
const llamada = (re) => M.sequelize.query.mock.calls.find(([sql]) => re.test(sql));
const sqlDe = (re) => llamada(re)?.[0];
const optsDe = (re) => llamada(re)?.[1];

beforeEach(() => {
  jest.resetAllMocks();
  responder();
});

describe('catalogo', () => {
  test('busca Prenecesidad y los estados DESCARTADO de sus grupos', async () => {
    M.SvArea.findOne.mockResolvedValue({ area_id: 1 });
    M.SvGrupo.findAll.mockResolvedValue([{ grupo_id: 1 }, { grupo_id: 11 }]);
    M.SvEstado.findAll.mockResolvedValue([{ estado_id: 6 }, { estado_id: 16 }]);
    await expect(svc.catalogo()).resolves.toEqual({ areaId: 1, descartadosIds: [6, 16] });
    expect(M.SvArea.findOne.mock.calls[0][0].where).toEqual({ area_codigo: 'PRENEC' });
    expect(M.SvGrupo.findAll.mock.calls[0][0].where).toEqual({ grupo_area_id: 1 });
    expect(M.SvEstado.findAll.mock.calls[0][0].where).toEqual({ estado_codigo: 'DESCARTADO', estado_grupo_id: [1, 11] });
  });

  test('un área sin grupos no tiene estados de descarte', async () => {
    M.SvArea.findOne.mockResolvedValue({ area_id: 1 });
    M.SvGrupo.findAll.mockResolvedValue([]);
    await expect(svc.catalogo()).resolves.toEqual({ areaId: 1, descartadosIds: [] });
    expect(M.SvEstado.findAll).not.toHaveBeenCalled();
  });

  test('sin el área lanza el error de configuración', async () => {
    M.SvArea.findOne.mockResolvedValue(null);
    await expect(svc.catalogo()).rejects.toThrow('Falta configurar el área Prenecesidad');
  });
});

describe('nuevos', () => {
  test('clientes activos de Prenecesidad creados en el rango, del más reciente al más antiguo', async () => {
    await svc.nuevos(CAT, BASE);
    const sql = sqlDe(FILAS);
    expect(sql).toContain('p.prosp_area_id = :areaId');
    expect(sql).toContain('p.prosp_activo = 1');
    expect(sql).toContain('p.prosp_created_at BETWEEN :inicio AND :fin');
    expect(sql).toContain('ORDER BY p.prosp_created_at DESC, p.prosp_id DESC');
    expect(sql).not.toContain('prosp_grupo_id');
    expect(optsDe(FILAS)).toEqual({
      type: 'SELECT',
      replacements: expect.objectContaining({
        areaId: 1, inicio: '2026-12-01 00:00:00', fin: '2026-12-09 23:59:59', limit: 50, offset: 0
      })
    });
  });

  test('con grupos, solo los de esos grupos en el total, las filas y el conteo por asesor', async () => {
    await svc.nuevos(CAT, { ...BASE, grupos: [1, 11] });
    for (const re of [TOTAL, FILAS, ASESORES]) expect(sqlDe(re)).toContain('p.prosp_grupo_id IN (:grupos)');
    expect(optsDe(FILAS).replacements.grupos).toEqual([1, 11]);
  });

  test('con una lista de grupos vacía responde vacío sin consultar', async () => {
    const r = await svc.nuevos(CAT, { ...BASE, grupos: [] });
    expect(r).toEqual({ desde: '2026-12-01', hasta: '2026-12-09', total: 0, page: 1, limit: 50, hasMore: false, asesores: [], items: [] });
    expect(M.sequelize.query).not.toHaveBeenCalled();
  });

  test.each([
    ['asesor', 'p.prosp_lista_id IS NULL'],
    ['lista', 'p.prosp_lista_id IS NOT NULL']
  ])('origen %s filtra con «%s» en el total, las filas y el conteo por asesor', async (origen, condicion) => {
    await svc.nuevos(CAT, { ...BASE, origen });
    for (const re of [TOTAL, FILAS, ASESORES]) expect(sqlDe(re)).toContain(condicion);
  });

  test('origen todos no filtra por lista', async () => {
    await svc.nuevos(CAT, { ...BASE, origen: 'todos' });
    for (const re of [TOTAL, FILAS, ASESORES]) expect(sqlDe(re)).not.toContain('prosp_lista_id IS');
  });

  test('el asesor filtra el total y las filas, pero no el conteo por asesor', async () => {
    await svc.nuevos(CAT, { ...BASE, asesorId: 8 });
    expect(sqlDe(TOTAL)).toContain('p.prosp_asesor_id = :asesorId');
    expect(sqlDe(FILAS)).toContain('p.prosp_asesor_id = :asesorId');
    expect(sqlDe(ASESORES)).not.toContain(':asesorId');
    expect(optsDe(FILAS).replacements.asesorId).toBe(8);
  });

  test.each([
    [1, 120, 0, true],
    [2, 120, 50, true],
    [3, 120, 100, false],
    [1, '7', 0, false]
  ])('página %i con total %s: offset %i y hasMore %s', async (page, total, offset, hasMore) => {
    responder({ total });
    const r = await svc.nuevos(CAT, { ...BASE, page });
    expect(optsDe(FILAS).replacements.offset).toBe(offset);
    expect(r).toEqual(expect.objectContaining({ total: Number(total), page, limit: 50, hasMore }));
  });

  test('arma cada fila con cliente, asesor, estado, origen y su última gestión', async () => {
    responder({
      total: 2,
      filas: [
        { prosp_id: 12, creado_en: '2026-12-09T15:00:00.000Z', prosp_lista_id: 4,
          persona_nombre: 'Ana', persona_apellido: 'Ruiz', persona_telefono_principal: '3001112233',
          usr_id: 8, usr_nombre: 'Carmen', usr_apellido: 'Contreras',
          estado_codigo: 'NUEVO', estado_nombre: 'Nuevo', estado_color_hex: '#3366FF', lista_nombre: 'Telemercadeo carmencontreras' },
        { prosp_id: 11, creado_en: '2026-12-08T13:00:00.000Z', prosp_lista_id: null,
          persona_nombre: 'Luis', persona_apellido: null, persona_telefono_principal: '3004445566',
          usr_id: null, usr_nombre: null, usr_apellido: null,
          estado_codigo: 'CONTACTADO', estado_nombre: 'Contactado', estado_color_hex: null, lista_nombre: null }
      ],
      conteos: [{ prosp_id: 12, total: '3', ultima_id: '90' }],
      ultimas: [{ gest_id: '90', gest_fecha_hora: '2026-12-09T16:00:00.000Z', gest_canal: 'llamada',
                  usr_nombre: 'Carmen', usr_apellido: 'Contreras', resultado_nombre: 'Interesado' }],
      asesores: [{ usr_id: 8, usr_nombre: 'Carmen', usr_apellido: 'Contreras', total: '2' }]
    });
    const r = await svc.nuevos(CAT, BASE);
    expect(r).toEqual({
      desde: '2026-12-01', hasta: '2026-12-09', total: 2, page: 1, limit: 50, hasMore: false,
      asesores: [{ usr_id: 8, nombre: 'Carmen Contreras', total: 2 }],
      items: [
        {
          prosp_id: 12, creado_en: '2026-12-09T15:00:00.000Z',
          cliente: { nombre: 'Ana Ruiz', telefono: '3001112233' },
          asesor: { usr_id: 8, nombre: 'Carmen Contreras' },
          estado: { codigo: 'NUEVO', nombre: 'Nuevo', color: '#3366FF' },
          origen: { tipo: 'lista', lista_nombre: 'Telemercadeo carmencontreras' },
          gestiones_total: 3,
          ultima_gestion: { fecha_hora: '2026-12-09T16:00:00.000Z', asesor_nombre: 'Carmen Contreras', resultado_nombre: 'Interesado', canal: 'llamada' }
        },
        {
          prosp_id: 11, creado_en: '2026-12-08T13:00:00.000Z',
          cliente: { nombre: 'Luis', telefono: '3004445566' },
          asesor: null,
          estado: { codigo: 'CONTACTADO', nombre: 'Contactado', color: null },
          origen: { tipo: 'asesor', lista_nombre: null },
          gestiones_total: 0,
          ultima_gestion: null
        }
      ]
    });
    expect(optsDe(CONTEOS).replacements).toEqual({ ids: [12, 11] });
    expect(optsDe(ULTIMAS).replacements).toEqual({ ultimas: [90] });
  });

  test('sin filas no consulta las gestiones', async () => {
    await svc.nuevos(CAT, BASE);
    expect(llamada(CONTEOS)).toBeUndefined();
    expect(llamada(ULTIMAS)).toBeUndefined();
  });

  test('si ningún cliente de la página tiene gestiones, no busca las últimas', async () => {
    responder({ total: 1, filas: [{ prosp_id: 5, prosp_lista_id: null }], conteos: [] });
    const r = await svc.nuevos(CAT, BASE);
    expect(llamada(ULTIMAS)).toBeUndefined();
    expect(r.items[0]).toEqual(expect.objectContaining({ gestiones_total: 0, ultima_gestion: null }));
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx jest tests/reportesPrenec.service.test.js`
Expected: FAIL con "Cannot find module '../src/sv/services/reportesPrenec.service'".

- [ ] **Step 3: Escribir el servicio**

Crear `src/sv/services/reportesPrenec.service.js`:

```js
/**
 * sv/services/reportesPrenec.service.js — reportes de Prenecesidad (spec 2026-12-09): clientes
 * nuevos de un rango y clientes descartados en un rango, con lo que necesita cada fila. Solo lee.
 * El permiso lo revisa el controlador: aquí llegan el catálogo, los grupos (null = toda el área)
 * y el rango ya validado. SQL directo con replacements, como reportes.service: en un `where`,
 * Sequelize correría las horas del rango según la zona del servidor.
 */
const { QueryTypes } = require('sequelize');
const { sequelize, SvArea, SvGrupo, SvEstado } = require('../models');
const { AREAS } = require('../config/constants');
const { ESTADO_DESCARTADO } = require('../utils/motivosNoCompra');

const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
const nombreDe = (nombre, apellido) => [nombre, apellido].filter(Boolean).join(' ').trim();
const donde = (condiciones) => condiciones.join('\n       AND ');

/** Área Prenecesidad y los estados DESCARTADO de sus grupos. */
async function catalogo() {
  const area = await SvArea.findOne({ where: { area_codigo: AREAS.PRENEC }, attributes: ['area_id'] });
  if (!area) throw new Error('Falta configurar el área Prenecesidad');
  const grupos = await SvGrupo.findAll({ where: { grupo_area_id: area.area_id }, attributes: ['grupo_id'] });
  const estados = grupos.length
    ? await SvEstado.findAll({
      where: { estado_codigo: ESTADO_DESCARTADO, estado_grupo_id: grupos.map((g) => g.grupo_id) },
      attributes: ['estado_id']
    })
    : [];
  return { areaId: area.area_id, descartadosIds: estados.map((e) => e.estado_id) };
}

// Clientes activos de Prenecesidad y, si llegan grupos, solo de esos grupos.
function base(grupos) {
  const condiciones = ['p.prosp_area_id = :areaId', 'p.prosp_activo = 1'];
  if (grupos) condiciones.push('p.prosp_grupo_id IN (:grupos)');
  return condiciones;
}

function replacementsDe(cat, { grupos, desde, hasta, asesorId, page, limit }) {
  return {
    areaId: cat.areaId, grupos, asesorId,
    inicio: `${desde} 00:00:00`, fin: `${hasta} 23:59:59`,
    limit, offset: (page - 1) * limit
  };
}

const paginado = ({ desde, hasta, page, limit }, total) => ({ desde, hasta, total, page, limit, hasMore: page * limit < total });
const asesorDe = (a) => ({ usr_id: Number(a.usr_id), nombre: nombreDe(a.usr_nombre, a.usr_apellido), total: Number(a.total) });
const clienteDe = (x) => ({ nombre: nombreDe(x.persona_nombre, x.persona_apellido), telefono: x.persona_telefono_principal || null });
const asesorFila = (x) => (x.usr_id ? { usr_id: Number(x.usr_id), nombre: nombreDe(x.usr_nombre, x.usr_apellido) } : null);

// Cuántas gestiones tiene cada cliente de la página y cuál es la última (mayor gest_id).
// Dos consultas para toda la página, no una por cliente.
async function resumenGestiones(ids) {
  const resumen = new Map();
  if (!ids.length) return resumen;
  const conteos = await consultar(`
    SELECT g.gest_prosp_id AS prosp_id, COUNT(*) AS total, MAX(g.gest_id) AS ultima_id
      FROM sv_crm_gestiones g
     WHERE g.gest_prosp_id IN (:ids)
     GROUP BY g.gest_prosp_id`, { ids });
  if (!conteos.length) return resumen;
  const ultimas = await consultar(`
    SELECT g.gest_id, g.gest_fecha_hora, g.gest_canal, u.usr_nombre, u.usr_apellido, r.resultado_nombre
      FROM sv_crm_gestiones g
      LEFT JOIN sv_org_usuarios u           ON u.usr_id = g.gest_asesor_id
      LEFT JOIN sv_cfg_resultados_gestion r ON r.resultado_id = g.gest_resultado_id
     WHERE g.gest_id IN (:ultimas)`, { ultimas: conteos.map((c) => Number(c.ultima_id)) });
  const porId = new Map(ultimas.map((g) => [Number(g.gest_id), g]));
  for (const c of conteos) {
    const g = porId.get(Number(c.ultima_id));
    resumen.set(Number(c.prosp_id), {
      total: Number(c.total),
      ultima: g ? {
        fecha_hora: g.gest_fecha_hora,
        asesor_nombre: nombreDe(g.usr_nombre, g.usr_apellido) || null,
        resultado_nombre: g.resultado_nombre || null,
        canal: g.gest_canal || null
      } : null
    });
  }
  return resumen;
}

function filaNueva(x, resumen) {
  return {
    prosp_id: Number(x.prosp_id),
    creado_en: x.creado_en,
    cliente: clienteDe(x),
    asesor: asesorFila(x),
    estado: { codigo: x.estado_codigo || null, nombre: x.estado_nombre || null, color: x.estado_color_hex || null },
    origen: x.prosp_lista_id
      ? { tipo: 'lista', lista_nombre: x.lista_nombre || null }
      : { tipo: 'asesor', lista_nombre: null },
    gestiones_total: resumen?.total || 0,
    ultima_gestion: resumen?.ultima || null
  };
}

/** Clientes creados en el rango; origen 'asesor' (sin lista) o 'lista' (de una lista cargada). */
async function nuevos(cat, filtros) {
  const { grupos = null, origen = 'todos', asesorId = null, page = 1, limit = 50 } = filtros;
  const f = { ...filtros, grupos, asesorId, page, limit };
  if (grupos && !grupos.length) return { ...paginado(f, 0), asesores: [], items: [] };

  const condiciones = [...base(grupos), 'p.prosp_created_at BETWEEN :inicio AND :fin'];
  if (origen === 'asesor') condiciones.push('p.prosp_lista_id IS NULL');
  if (origen === 'lista') condiciones.push('p.prosp_lista_id IS NOT NULL');
  // El conteo por asesor no usa el filtro de asesor: muestra el panorama del rango.
  const filtradas = asesorId ? [...condiciones, 'p.prosp_asesor_id = :asesorId'] : condiciones;
  const r = replacementsDe(cat, f);

  const [{ total }] = await consultar(`
    SELECT COUNT(*) AS total
      FROM sv_crm_prospectos p
     WHERE ${donde(filtradas)}`, r);
  const filas = await consultar(`
    SELECT p.prosp_id, p.prosp_created_at AS creado_en, p.prosp_lista_id,
           pe.persona_nombre, pe.persona_apellido, pe.persona_telefono_principal,
           u.usr_id, u.usr_nombre, u.usr_apellido,
           e.estado_codigo, e.estado_nombre, e.estado_color_hex,
           l.lista_nombre
      FROM sv_crm_prospectos p
      LEFT JOIN sv_crm_personas pe        ON pe.persona_id = p.prosp_persona_id
      LEFT JOIN sv_org_usuarios u         ON u.usr_id = p.prosp_asesor_id
      LEFT JOIN sv_cfg_estados_gestion e  ON e.estado_id = p.prosp_estado_id
      LEFT JOIN sv_crm_listas l           ON l.lista_id = p.prosp_lista_id
     WHERE ${donde(filtradas)}
     ORDER BY p.prosp_created_at DESC, p.prosp_id DESC
     LIMIT :limit OFFSET :offset`, r);
  const asesores = await consultar(`
    SELECT u.usr_id, u.usr_nombre, u.usr_apellido, COUNT(*) AS total
      FROM sv_crm_prospectos p
      JOIN sv_org_usuarios u ON u.usr_id = p.prosp_asesor_id
     WHERE ${donde(condiciones)}
     GROUP BY u.usr_id, u.usr_nombre, u.usr_apellido
     ORDER BY u.usr_nombre, u.usr_apellido`, r);
  const resumen = await resumenGestiones(filas.map((x) => Number(x.prosp_id)));

  return {
    ...paginado(f, Number(total)),
    asesores: asesores.map(asesorDe),
    items: filas.map((x) => filaNueva(x, resumen.get(Number(x.prosp_id))))
  };
}

module.exports = { catalogo, nuevos };
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `npx jest tests/reportesPrenec.service.test.js`
Expected: PASS, todas las pruebas.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/reportesPrenec.service.js tests/reportesPrenec.service.test.js
git commit -m "feat(reportes): servicio de clientes nuevos de Prenecesidad con su última gestión

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 2: Servicio — descartados (backend)

**Files:**
- Modify: `src/sv/utils/motivosNoCompra.js`. Agregar `SIN_MOTIVO`.
- Modify: `src/sv/services/reportesPrenec.service.js`. Agregar `descartados` y exportarla.
- Test: `tests/reportesPrenecDescartados.service.test.js`

**Interfaces:**
- Consumes: de la tarea 1, en el mismo archivo, `consultar`, `donde`, `base`, `replacementsDe`, `paginado`, `asesorDe`, `clienteDe` y `asesorFila`.
- Produces:
  - `SIN_MOTIVO = 'SIN_MOTIVO'`, exportado por `src/sv/utils/motivosNoCompra.js`. La tarea 3 lo usa en la validación.
  - `descartados(cat, { grupos, desde, hasta, motivo?: string|null, asesorId?: number|null, page?, limit? })`.
    - Devuelve `{ desde, hasta, total, page, limit, hasMore, asesores: [{ usr_id, nombre, total }], motivos: [{ codigo: string|null, total }], items: [{ prosp_id, descartado_en, cliente: { nombre, telefono }, asesor: { usr_id, nombre }|null, motivo: string|null, observacion: string|null, gest_id: number|null }] }`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `tests/reportesPrenecDescartados.service.test.js`:

```js
/** Reportes de Prenecesidad (spec 2026-12-09): clientes descartados en el rango, con motivo y observación. */
jest.mock('../src/sv/models', () => ({
  sequelize: { query: jest.fn() },
  SvArea: { findOne: jest.fn() }, SvGrupo: { findAll: jest.fn() }, SvEstado: { findAll: jest.fn() }
}));

const M = require('../src/sv/models');
const svc = require('../src/sv/services/reportesPrenec.service');
const { SIN_MOTIVO } = require('../src/sv/utils/motivosNoCompra');

const CAT = { areaId: 1, descartadosIds: [6] };
const BASE = { grupos: null, desde: '2026-12-01', hasta: '2026-12-09', page: 1, limit: 50 };

const TOTAL    = /^\s*SELECT COUNT\(\*\) AS total\s+FROM/;
const FILAS    = /LIMIT :limit OFFSET :offset/;
const ASESORES = /GROUP BY u\.usr_id/;
const MOTIVOS  = /GROUP BY g\.gest_motivo_no_compra/;

function responder({ total = 0, filas = [], asesores = [], motivos = [] } = {}) {
  M.sequelize.query.mockImplementation(async (sql) => {
    if (ASESORES.test(sql)) return asesores;
    if (MOTIVOS.test(sql)) return motivos;
    if (FILAS.test(sql)) return filas;
    if (TOTAL.test(sql)) return [{ total }];
    throw new Error(`consulta inesperada: ${sql}`);
  });
}
const llamada = (re) => M.sequelize.query.mock.calls.find(([sql]) => re.test(sql));
const sqlDe = (re) => llamada(re)?.[0];
const optsDe = (re) => llamada(re)?.[1];
const TODAS = [TOTAL, FILAS, ASESORES, MOTIVOS];

beforeEach(() => {
  jest.resetAllMocks();
  responder();
});

test('SIN_MOTIVO es el valor del filtro de descartados sin motivo', () => {
  expect(SIN_MOTIVO).toBe('SIN_MOTIVO');
});

test('clientes activos de Prenecesidad que hoy están en Descartado, con la fecha del descarte en el rango', async () => {
  await svc.descartados(CAT, BASE);
  for (const re of TODAS) {
    const sql = sqlDe(re);
    expect(sql).toContain('p.prosp_area_id = :areaId');
    expect(sql).toContain('p.prosp_activo = 1');
    expect(sql).toContain('p.prosp_estado_id IN (:descartados)');
    expect(sql).toContain('COALESCE(g.gest_fecha_hora, p.prosp_created_at) BETWEEN :inicio AND :fin');
    // La gestión del descarte es la última que lo pasó a Descartado.
    expect(sql).toContain('SELECT MAX(g2.gest_id) FROM sv_crm_gestiones g2');
    expect(sql).toContain('g2.gest_estado_nuevo_id IN (:descartados)');
  }
  expect(sqlDe(FILAS)).toContain('ORDER BY descartado_en DESC, p.prosp_id DESC');
  expect(sqlDe(FILAS)).toContain('LEFT JOIN sv_org_usuarios u  ON u.usr_id = COALESCE(g.gest_asesor_id, p.prosp_asesor_id)');
  expect(optsDe(FILAS)).toEqual({
    type: 'SELECT',
    replacements: expect.objectContaining({
      areaId: 1, descartados: [6], inicio: '2026-12-01 00:00:00', fin: '2026-12-09 23:59:59', limit: 50, offset: 0
    })
  });
});

test('con grupos, solo los de esos grupos', async () => {
  await svc.descartados(CAT, { ...BASE, grupos: [1] });
  for (const re of TODAS) expect(sqlDe(re)).toContain('p.prosp_grupo_id IN (:grupos)');
  expect(optsDe(FILAS).replacements.grupos).toEqual([1]);
});

test.each([
  ['sin estados de descarte', { ...CAT, descartadosIds: [] }, BASE],
  ['con una lista de grupos vacía', CAT, { ...BASE, grupos: [] }]
])('%s responde vacío sin consultar', async (_n, cat, filtros) => {
  const r = await svc.descartados(cat, filtros);
  expect(r).toEqual({ desde: '2026-12-01', hasta: '2026-12-09', total: 0, page: 1, limit: 50, hasMore: false, asesores: [], motivos: [], items: [] });
  expect(M.sequelize.query).not.toHaveBeenCalled();
});

test('un motivo filtra el total y las filas, pero no los conteos', async () => {
  await svc.descartados(CAT, { ...BASE, motivo: 'SITUACION_ECONOMICA' });
  expect(sqlDe(TOTAL)).toContain('g.gest_motivo_no_compra = :motivo');
  expect(sqlDe(FILAS)).toContain('g.gest_motivo_no_compra = :motivo');
  expect(sqlDe(ASESORES)).not.toContain(':motivo');
  expect(sqlDe(MOTIVOS)).not.toContain(':motivo');
  expect(optsDe(FILAS).replacements.motivo).toBe('SITUACION_ECONOMICA');
});

test('SIN_MOTIVO pide los que no tienen motivo', async () => {
  await svc.descartados(CAT, { ...BASE, motivo: SIN_MOTIVO });
  expect(sqlDe(TOTAL)).toContain('g.gest_motivo_no_compra IS NULL');
  expect(sqlDe(FILAS)).toContain('g.gest_motivo_no_compra IS NULL');
  expect(sqlDe(FILAS)).not.toContain(':motivo');
  expect(sqlDe(MOTIVOS)).not.toContain('IS NULL');
});

test('el asesor del descarte filtra el total y las filas, pero no los conteos', async () => {
  await svc.descartados(CAT, { ...BASE, asesorId: 8 });
  const condicion = 'COALESCE(g.gest_asesor_id, p.prosp_asesor_id) = :asesorId';
  expect(sqlDe(TOTAL)).toContain(condicion);
  expect(sqlDe(FILAS)).toContain(condicion);
  expect(sqlDe(ASESORES)).not.toContain(':asesorId');
  expect(sqlDe(MOTIVOS)).not.toContain(':asesorId');
  expect(optsDe(FILAS).replacements.asesorId).toBe(8);
});

test.each([[1, 51, 0, true], [2, 51, 50, false]])('página %i con total %i: offset %i y hasMore %s', async (page, total, offset, hasMore) => {
  responder({ total });
  const r = await svc.descartados(CAT, { ...BASE, page });
  expect(optsDe(FILAS).replacements.offset).toBe(offset);
  expect(r).toEqual(expect.objectContaining({ total, page, hasMore }));
});

test('arma cada fila y los conteos por asesor y por motivo', async () => {
  responder({
    total: '2',
    filas: [
      { prosp_id: 21, descartado_en: '2026-12-09T14:00:00.000Z', persona_nombre: 'Ana', persona_apellido: 'Ruiz',
        persona_telefono_principal: '3001112233', usr_id: 8, usr_nombre: 'Carmen', usr_apellido: 'Contreras',
        gest_id: '300', motivo: 'SITUACION_ECONOMICA', observacion: 'No le alcanza este mes' },
      { prosp_id: 20, descartado_en: '2026-12-02T17:00:00.000Z', persona_nombre: 'Luis', persona_apellido: null,
        persona_telefono_principal: null, usr_id: null, usr_nombre: null, usr_apellido: null,
        gest_id: null, motivo: null, observacion: null }
    ],
    asesores: [{ usr_id: '8', usr_nombre: 'Carmen', usr_apellido: 'Contreras', total: '1' }],
    motivos: [{ codigo: 'SITUACION_ECONOMICA', total: '1' }, { codigo: null, total: 1 }]
  });
  const r = await svc.descartados(CAT, BASE);
  expect(r).toEqual({
    desde: '2026-12-01', hasta: '2026-12-09', total: 2, page: 1, limit: 50, hasMore: false,
    asesores: [{ usr_id: 8, nombre: 'Carmen Contreras', total: 1 }],
    motivos: [{ codigo: 'SITUACION_ECONOMICA', total: 1 }, { codigo: null, total: 1 }],
    items: [
      { prosp_id: 21, descartado_en: '2026-12-09T14:00:00.000Z', cliente: { nombre: 'Ana Ruiz', telefono: '3001112233' },
        asesor: { usr_id: 8, nombre: 'Carmen Contreras' }, motivo: 'SITUACION_ECONOMICA', observacion: 'No le alcanza este mes', gest_id: 300 },
      { prosp_id: 20, descartado_en: '2026-12-02T17:00:00.000Z', cliente: { nombre: 'Luis', telefono: null },
        asesor: null, motivo: null, observacion: null, gest_id: null }
    ]
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx jest tests/reportesPrenecDescartados.service.test.js`
Expected: FAIL. `SIN_MOTIVO` es `undefined` y `svc.descartados is not a function`.

- [ ] **Step 3: Agregar `SIN_MOTIVO`**

En `src/sv/utils/motivosNoCompra.js`, antes de `module.exports`:

```js
// Filtro del reporte de descartados (spec 2026-12-09): los que no tienen motivo, como los
// descartados antes de la migración 033 o los cargados desde el Excel de telemercadeo.
const SIN_MOTIVO = 'SIN_MOTIVO';
```

y cambiar la exportación a:

```js
module.exports = { MOTIVOS_NO_COMPRA, MOTIVO_OTRO, ESTADO_DESCARTADO, SIN_MOTIVO };
```

- [ ] **Step 4: Agregar `descartados` al servicio**

En `src/sv/services/reportesPrenec.service.js`, cambiar el import de motivos a:

```js
const { ESTADO_DESCARTADO, SIN_MOTIVO } = require('../utils/motivosNoCompra');
```

Agregar antes de `module.exports`:

```js
// La gestión del descarte: la última que pasó al cliente a Descartado (mayor gest_id).
// Las cargas del Excel de telemercadeo también la dejan.
const DESDE_DESCARTE = `
      FROM sv_crm_prospectos p
      LEFT JOIN sv_crm_gestiones g ON g.gest_id = (
        SELECT MAX(g2.gest_id) FROM sv_crm_gestiones g2
         WHERE g2.gest_prosp_id = p.prosp_id AND g2.gest_estado_nuevo_id IN (:descartados))`;
// Sin esa gestión, el cliente se creó ya descartado: cuentan su creación y su asesor.
const FECHA_DESCARTE = 'COALESCE(g.gest_fecha_hora, p.prosp_created_at)';
const ASESOR_DESCARTE = 'COALESCE(g.gest_asesor_id, p.prosp_asesor_id)';

const filaDescartada = (x) => ({
  prosp_id: Number(x.prosp_id),
  descartado_en: x.descartado_en,
  cliente: clienteDe(x),
  asesor: asesorFila(x),
  motivo: x.motivo || null,
  observacion: x.observacion || null,
  gest_id: x.gest_id == null ? null : Number(x.gest_id)
});

/** Clientes que hoy siguen descartados y cuyo descarte cayó en el rango. */
async function descartados(cat, filtros) {
  const { grupos = null, motivo = null, asesorId = null, page = 1, limit = 50 } = filtros;
  const f = { ...filtros, grupos, asesorId, page, limit };
  if ((grupos && !grupos.length) || !cat.descartadosIds.length) {
    return { ...paginado(f, 0), asesores: [], motivos: [], items: [] };
  }

  const condiciones = [
    ...base(grupos),
    'p.prosp_estado_id IN (:descartados)',
    `${FECHA_DESCARTE} BETWEEN :inicio AND :fin`
  ];
  // Los conteos por asesor y por motivo no usan esos filtros: muestran el panorama del rango.
  const filtradas = [...condiciones];
  if (asesorId) filtradas.push(`${ASESOR_DESCARTE} = :asesorId`);
  if (motivo === SIN_MOTIVO) filtradas.push('g.gest_motivo_no_compra IS NULL');
  else if (motivo) filtradas.push('g.gest_motivo_no_compra = :motivo');
  const r = { ...replacementsDe(cat, f), descartados: cat.descartadosIds, motivo };

  const [{ total }] = await consultar(`
    SELECT COUNT(*) AS total${DESDE_DESCARTE}
     WHERE ${donde(filtradas)}`, r);
  const filas = await consultar(`
    SELECT p.prosp_id, ${FECHA_DESCARTE} AS descartado_en,
           pe.persona_nombre, pe.persona_apellido, pe.persona_telefono_principal,
           u.usr_id, u.usr_nombre, u.usr_apellido,
           g.gest_id, g.gest_motivo_no_compra AS motivo, g.gest_comentario AS observacion${DESDE_DESCARTE}
      LEFT JOIN sv_crm_personas pe ON pe.persona_id = p.prosp_persona_id
      LEFT JOIN sv_org_usuarios u  ON u.usr_id = ${ASESOR_DESCARTE}
     WHERE ${donde(filtradas)}
     ORDER BY descartado_en DESC, p.prosp_id DESC
     LIMIT :limit OFFSET :offset`, r);
  const asesores = await consultar(`
    SELECT u.usr_id, u.usr_nombre, u.usr_apellido, COUNT(*) AS total${DESDE_DESCARTE}
      JOIN sv_org_usuarios u ON u.usr_id = ${ASESOR_DESCARTE}
     WHERE ${donde(condiciones)}
     GROUP BY u.usr_id, u.usr_nombre, u.usr_apellido
     ORDER BY u.usr_nombre, u.usr_apellido`, r);
  const motivos = await consultar(`
    SELECT g.gest_motivo_no_compra AS codigo, COUNT(*) AS total${DESDE_DESCARTE}
     WHERE ${donde(condiciones)}
     GROUP BY g.gest_motivo_no_compra`, r);

  return {
    ...paginado(f, Number(total)),
    asesores: asesores.map(asesorDe),
    motivos: motivos.map((m) => ({ codigo: m.codigo || null, total: Number(m.total) })),
    items: filas.map(filaDescartada)
  };
}
```

y cambiar la exportación a:

```js
module.exports = { catalogo, nuevos, descartados };
```

- [ ] **Step 5: Correr las pruebas del servicio y de los motivos**

Run: `npx jest tests/reportesPrenecDescartados.service.test.js tests/reportesPrenec.service.test.js tests/motivoNoCompra.service.test.js tests/gestionesMotivo.service.test.js`
Expected: PASS, todas.

- [ ] **Step 6: Commit**

```bash
git add src/sv/utils/motivosNoCompra.js src/sv/services/reportesPrenec.service.js tests/reportesPrenecDescartados.service.test.js
git commit -m "feat(reportes): descartados de Prenecesidad con motivo, observación y conteos

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 3: Rutas, validación y controlador (backend)

**Files:**
- Create: `src/sv/controllers/reportesPrenec.controller.js`
- Modify: `src/sv/routes/reportes.routes.js`
- Modify: `src/sv/validations/crm.validation.js`, en el objeto `reportes` y en los imports.
- Test: `tests/reportesPrenec.routes.test.js`

**Interfaces:**
- Consumes:
  - `catalogo()`, `nuevos(cat, filtros)` y `descartados(cat, filtros)` de `reportesPrenec.service`, tareas 1 y 2.
  - `SIN_MOTIVO` y `MOTIVOS_NO_COMPRA` de `utils/motivosNoCompra`.
- Produces: `GET /api/sv/reportes/prenec/nuevos` y `GET /api/sv/reportes/prenec/descartados`.
  - Responden `{ success: true, data: <respuesta del servicio> }`.
  - El servicio recibe `{ grupos, desde, hasta, page, limit }` más, según la ruta, `{ origen, asesorId }` o `{ motivo, asesorId }`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `tests/reportesPrenec.routes.test.js`:

```js
/** Reportes de Prenecesidad (spec 2026-12-09): permiso, rango y filtros, con svAreaGuard, validate y acceso.js reales. */
jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));
jest.mock('../src/sv/models', () => ({ SvUsuario: { findAll: jest.fn() }, SvGrupo: { findByPk: jest.fn() } }));
jest.mock('../src/sv/services/reportesPrenec.service', () => ({ catalogo: jest.fn(), nuevos: jest.fn(), descartados: jest.fn() }));

const express = require('express');
const request = require('supertest');
const logger = require('../src/utils/logger');
const svc = require('../src/sv/services/reportesPrenec.service');
const { svAreaGuard } = require('../src/sv/middleware/svAreaGuard');
const { capturarAsync } = require('../src/sv/utils/capturarAsync');
const { svErrorHandler } = require('../src/sv/middleware/svErrorHandler');
const { hoyBogotaISO } = require('../src/sv/utils/fechas');
const { escuchar, cerrarTodos } = require('./helpers/servidorLocal');

// Prenecesidad es el área 1 (grupos 1 y 11); Empresariales, la 2; PAP, la 3.
const CAT = { areaId: 1, descartadosIds: [6] };
const usuario = (rol_codigo, extra = {}) => ({
  usr_id: 7, usr_area_id: 1, usr_grupo_id: 1, rol: { rol_codigo }, gruposExtra: [], areasExtra: [], ...extra
});
const ASESOR     = usuario('ASESOR');
const AGENTE     = usuario('AGENTE_SVC');
const SUPERVISOR = usuario('SUPERVISOR', { gruposExtra: [{ grupo_id: 11 }] });
const ADMIN      = usuario('ADMIN_AREA');
const ADMIN_OTRA = usuario('ADMIN_AREA', { usr_area_id: 2, usr_grupo_id: 2 });
const ADMIN_COM  = usuario('ADMIN_AREA', { usr_area_id: 2, usr_grupo_id: 2, areasExtra: [{ area_id: 1 }] });
const GERENTE    = usuario('GERENTE_GENERAL', { usr_area_id: null, usr_grupo_id: null, areasExtra: [{ area_id: 1 }, { area_id: 2 }] });
const DIRECTOR   = usuario('DIRECTOR_COMERCIAL', { usr_area_id: 2, usr_grupo_id: 2, areasExtra: [{ area_id: 3 }] });
const SUPER      = usuario('SUPER_ADMIN', { usr_area_id: null, usr_grupo_id: null });

async function pedir(user, ruta) {
  const r = express.Router();
  r.use('/reportes', svAreaGuard, require('../src/sv/routes/reportes.routes'));
  capturarAsync(r);
  r.use(svErrorHandler);
  const a = express();
  a.use((req, res, next) => { req.user = user; next(); });
  a.use('/api/sv', r);
  return request(await escuchar(a)).get(`/api/sv/reportes/${ruta}`);
}

const RESP = { total: 3, items: [] };
const RANGO = 'desde=2026-12-01&hasta=2026-12-09';

beforeEach(() => {
  jest.resetAllMocks();
  svc.catalogo.mockResolvedValue(CAT);
  svc.nuevos.mockResolvedValue(RESP);
  svc.descartados.mockResolvedValue(RESP);
});
afterEach(cerrarTodos);

describe.each(['nuevos', 'descartados'])('GET /reportes/prenec/%s', (tipo) => {
  const ruta = (query = RANGO) => `prenec/${tipo}?${query}`;

  test.each([
    ['ASESOR', ASESOR, 'Solo jefes y supervisores ven los reportes'],
    ['AGENTE_SVC', AGENTE, 'Solo jefes y supervisores ven los reportes'],
    ['ADMIN_AREA de otra área', ADMIN_OTRA, 'Fuera de tu área'],
    ['DIRECTOR_COMERCIAL sin Prenecesidad', DIRECTOR, 'Fuera de tu área']
  ])('%s → 403 sin consultar', async (_n, user, mensaje) => {
    const r = await pedir(user, ruta());
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: mensaje });
    expect(svc[tipo]).not.toHaveBeenCalled();
  });

  test.each([
    ['ADMIN_AREA', ADMIN, null],
    ['ADMIN_AREA con Prenecesidad como área extra', ADMIN_COM, null],
    ['GERENTE_GENERAL', GERENTE, null],
    ['SUPER_ADMIN', SUPER, null],
    ['SUPERVISOR, solo sus grupos', SUPERVISOR, [1, 11]]
  ])('%s → 200 con grupos %j', async (_n, user, grupos) => {
    const r = await pedir(user, ruta());
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: RESP });
    expect(svc[tipo]).toHaveBeenCalledWith(CAT, expect.objectContaining({
      grupos, desde: '2026-12-01', hasta: '2026-12-09', page: 1, limit: 50
    }));
  });

  test('Desde mayor que Hasta responde 422 sin consultar', async () => {
    const r = await pedir(ADMIN, ruta('desde=2026-12-10&hasta=2026-12-09'));
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'La fecha Desde no puede ser mayor que Hasta' });
    expect(svc[tipo]).not.toHaveBeenCalled();
  });

  test('un rango de 367 días responde 422 y uno de 366 se acepta', async () => {
    const largo = await pedir(ADMIN, ruta('desde=2025-12-08&hasta=2026-12-09'));
    expect(largo.status).toBe(422);
    expect(largo.body).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'El rango no puede pasar de 366 días' });
    expect((await pedir(ADMIN, ruta('desde=2025-12-09&hasta=2026-12-09'))).status).toBe(200);
  });

  test('sin fechas toma hoy en Colombia', async () => {
    const hoy = hoyBogotaISO();
    expect((await pedir(ADMIN, ruta(''))).status).toBe(200);
    expect(svc[tipo]).toHaveBeenCalledWith(CAT, expect.objectContaining({ desde: hoy, hasta: hoy }));
  });

  test('con una sola fecha, la otra toma el mismo día', async () => {
    await pedir(ADMIN, ruta('desde=2026-12-05'));
    expect(svc[tipo]).toHaveBeenLastCalledWith(CAT, expect.objectContaining({ desde: '2026-12-05', hasta: '2026-12-05' }));
    await pedir(ADMIN, ruta('hasta=2026-12-04'));
    expect(svc[tipo]).toHaveBeenLastCalledWith(CAT, expect.objectContaining({ desde: '2026-12-04', hasta: '2026-12-04' }));
  });

  test('page y limit llegan como número; limit 101 responde 422', async () => {
    await pedir(ADMIN, ruta(`${RANGO}&page=2&limit=20`));
    expect(svc[tipo]).toHaveBeenCalledWith(CAT, expect.objectContaining({ page: 2, limit: 20 }));
    const r = await pedir(ADMIN, ruta(`${RANGO}&limit=101`));
    expect(r.status).toBe(422);
    expect(r.body.error).toBe('VALIDATION_ERROR');
  });

  test('asesor_id llega como número', async () => {
    await pedir(ADMIN, ruta(`${RANGO}&asesor_id=8`));
    expect(svc[tipo]).toHaveBeenCalledWith(CAT, expect.objectContaining({ asesorId: 8 }));
  });

  test('deja en el log solo identificadores y el total', async () => {
    await pedir(ADMIN, ruta());
    expect(logger.info).toHaveBeenCalledWith(`[REPORTE_PRENEC] tipo=${tipo} usr_id=7 desde=2026-12-01 hasta=2026-12-09 total=3`);
  });

  test('un error del servicio responde 500 y el siguiente pedido sigue funcionando', async () => {
    svc[tipo].mockRejectedValueOnce(new Error('falló la base'));
    expect((await pedir(ADMIN, ruta())).status).toBe(500);
    expect((await pedir(ADMIN, ruta())).status).toBe(200);
  });

  test('si falta el área en la base responde 500', async () => {
    svc.catalogo.mockRejectedValueOnce(new Error('Falta configurar el área Prenecesidad'));
    expect((await pedir(ADMIN, ruta())).status).toBe(500);
    expect(svc[tipo]).not.toHaveBeenCalled();
  });
});

describe('filtros propios', () => {
  test('nuevos: origen y asesor', async () => {
    await pedir(ADMIN, `prenec/nuevos?${RANGO}&origen=lista&asesor_id=8`);
    expect(svc.nuevos).toHaveBeenCalledWith(CAT, expect.objectContaining({ origen: 'lista', asesorId: 8 }));
  });

  test('nuevos: sin origen es todos y sin asesor es null', async () => {
    await pedir(ADMIN, `prenec/nuevos?${RANGO}`);
    expect(svc.nuevos).toHaveBeenCalledWith(CAT, expect.objectContaining({ origen: 'todos', asesorId: null }));
  });

  test('nuevos: un origen desconocido responde 422', async () => {
    expect((await pedir(ADMIN, `prenec/nuevos?${RANGO}&origen=otro`)).status).toBe(422);
  });

  test.each(['SITUACION_ECONOMICA', 'OTRO', 'SIN_MOTIVO'])('descartados: motivo %s', async (motivo) => {
    await pedir(ADMIN, `prenec/descartados?${RANGO}&motivo=${motivo}`);
    expect(svc.descartados).toHaveBeenCalledWith(CAT, expect.objectContaining({ motivo }));
  });

  test('descartados: sin motivo ni asesor llegan null', async () => {
    await pedir(ADMIN, `prenec/descartados?${RANGO}`);
    expect(svc.descartados).toHaveBeenCalledWith(CAT, expect.objectContaining({ motivo: null, asesorId: null }));
  });

  test('descartados: un motivo desconocido responde 422', async () => {
    expect((await pedir(ADMIN, `prenec/descartados?${RANGO}&motivo=PRECIO`)).status).toBe(422);
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx jest tests/reportesPrenec.routes.test.js`
Expected: FAIL. Las rutas no existen: 404 donde se espera 200, 403 o 422.

- [ ] **Step 3: Agregar la validación**

En `src/sv/validations/crm.validation.js`, junto a los demás imports del encabezado:

```js
const { MOTIVOS_NO_COMPRA, SIN_MOTIVO } = require('../utils/motivosNoCompra');
```

Dentro de `const reportes = { … }`, después de `equipo`, agregar con una coma:

```js
  // Reportes de Prenecesidad (spec 2026-12-09). El rango se completa y se revisa en el controlador.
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
    motivo:    Joi.any().valid(...MOTIVOS_NO_COMPRA, SIN_MOTIVO),
    asesor_id: Joi.number().integer().min(1),
    page:      Joi.number().integer().min(1).default(1),
    limit:     Joi.number().integer().min(1).max(100).default(50)
  })
```

`diaISO` ya está importado en ese archivo desde `./comunes`.

- [ ] **Step 4: Escribir el controlador**

Crear `src/sv/controllers/reportesPrenec.controller.js`:

```js
/**
 * sv/controllers/reportesPrenec.controller.js — reportes de Prenecesidad (spec 2026-12-09).
 * Los ven los jefes (ROLES_SUPERVISORES) con acceso al área. Quien se limita por grupo
 * (Supervisor, Coordinador, Jefe PAP) ve solo sus grupos; los demás, toda el área. Solo lee.
 */
const reportesPrenec = require('../services/reportesPrenec.service');
const { ok, fail } = require('../utils/response');
const { ERROR_CODES, ROLES_SUPERVISORES } = require('../config/constants');
const { areaIdsAccesibles, grupoIdsAccesibles } = require('../utils/acceso');
const { hoyBogotaISO } = require('../utils/fechas');
const logger = require('../../utils/logger');

const MAX_DIAS = 366;
const DIA_MS = 86400000;

const prohibido = (res, mensaje) => fail(res, 403, ERROR_CODES.FORBIDDEN, mensaje);
const invalido = (res, mensaje) => fail(res, 422, ERROR_CODES.VALIDATION_ERROR, mensaje);

// Días del rango, contando los dos extremos. Las fechas son 'YYYY-MM-DD'.
const diasDelRango = (desde, hasta) => Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA_MS) + 1;

/**
 * Revisa el permiso y el rango. Devuelve { cat, grupos, desde, hasta }, o null si ya respondió.
 * grupos: null = toda el área.
 */
async function preparar(req, res) {
  if (!ROLES_SUPERVISORES.includes(req.user.rol?.rol_codigo)) {
    prohibido(res, 'Solo jefes y supervisores ven los reportes');
    return null;
  }
  // Cada fecha por omisión es hoy en Colombia; la que falte toma el valor de la otra.
  const desde = req.query.desde || req.query.hasta || hoyBogotaISO();
  const hasta = req.query.hasta || req.query.desde || hoyBogotaISO();
  if (desde > hasta) {
    invalido(res, 'La fecha Desde no puede ser mayor que Hasta');
    return null;
  }
  if (diasDelRango(desde, hasta) > MAX_DIAS) {
    invalido(res, 'El rango no puede pasar de 366 días');
    return null;
  }
  const cat = await reportesPrenec.catalogo();
  const areas = areaIdsAccesibles(req.user); // null = todas
  if (areas !== null && !areas.map(Number).includes(Number(cat.areaId))) {
    prohibido(res, 'Fuera de tu área');
    return null;
  }
  const grupos = req.scope?.grupoId
    ? [...new Set([...(grupoIdsAccesibles(req.user) || []), req.scope.grupoId].map(Number))]
    : null;
  return { cat, grupos, desde, hasta };
}

function registrar(tipo, req, p, total) {
  logger.info(`[REPORTE_PRENEC] tipo=${tipo} usr_id=${req.user.usr_id} desde=${p.desde} hasta=${p.hasta} total=${total}`);
}

async function nuevos(req, res, next) {
  try {
    const p = await preparar(req, res);
    if (!p) return;
    const r = await reportesPrenec.nuevos(p.cat, {
      grupos: p.grupos, desde: p.desde, hasta: p.hasta,
      origen: req.query.origen, asesorId: req.query.asesor_id || null,
      page: req.query.page, limit: req.query.limit
    });
    registrar('nuevos', req, p, r.total);
    return ok(res, r);
  } catch (e) {
    return next(e);
  }
}

async function descartados(req, res, next) {
  try {
    const p = await preparar(req, res);
    if (!p) return;
    const r = await reportesPrenec.descartados(p.cat, {
      grupos: p.grupos, desde: p.desde, hasta: p.hasta,
      motivo: req.query.motivo || null, asesorId: req.query.asesor_id || null,
      page: req.query.page, limit: req.query.limit
    });
    registrar('descartados', req, p, r.total);
    return ok(res, r);
  } catch (e) {
    return next(e);
  }
}

module.exports = { nuevos, descartados };
```

- [ ] **Step 5: Montar las rutas**

Reemplazar `src/sv/routes/reportes.routes.js` por:

```js
const router = require('express').Router();
const ctrl = require('../controllers/reportes.controller');
const prenec = require('../controllers/reportesPrenec.controller');
const v    = require('../validations/crm.validation');
const { validate } = require('../middleware/validate');

router.get('/dashboard',  validate(v.reportes.dashboard, 'query'), ctrl.dashboard);
router.get('/equipo',     validate(v.reportes.equipo, 'query'),    ctrl.equipo);
router.get('/asesor/:id', validate(v.reportes.asesor, 'query'),    ctrl.asesor);

// Reportes de Prenecesidad (spec 2026-12-09)
router.get('/prenec/nuevos',      validate(v.reportes.prenecNuevos, 'query'),      prenec.nuevos);
router.get('/prenec/descartados', validate(v.reportes.prenecDescartados, 'query'), prenec.descartados);

module.exports = router;
```

- [ ] **Step 6: Correr las pruebas de las rutas, la de los reportes que ya existían y la de validación**

Run: `npx jest tests/reportesPrenec.routes.test.js tests/reportes.routes.test.js tests/reportesPrenec.service.test.js tests/reportesPrenecDescartados.service.test.js`
Expected: PASS, todas. `reportes.routes.test.js` sigue con sus 254 pruebas.

- [ ] **Step 7: Correr toda la suite del backend**

Run: `npx jest 2>&1 | tail -15`

Expected: las mismas fallas que había antes de la tarea 1, sin fallas nuevas. El controlador anotó la cifra de base en el ledger.

- [ ] **Step 8: Commit**

```bash
git add src/sv/controllers/reportesPrenec.controller.js src/sv/routes/reportes.routes.js src/sv/validations/crm.validation.js tests/reportesPrenec.routes.test.js
git commit -m "feat(reportes): rutas de clientes nuevos y descartados de Prenecesidad para jefes

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 4: Ventana con el historial del cliente (GenFlow)

**Files:**
- Create: `src/components/reportes/GestionesClienteModal.vue`
- Test: `src/components/reportes/__tests__/GestionesClienteModal.spec.js`

**Interfaces:**
- Consumes: `gestionesApi.historial(prospId, { page, limit })`. Ya existe y devuelve `{ success, data: { items, total, page, limit, hasMore } }`.
- Produces:
  - Componente `GestionesClienteModal` con props `open: Boolean` (requerido), `prospId: Number|null` y `cliente: String`.
  - Emite `close`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `src/components/reportes/__tests__/GestionesClienteModal.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { gestionesApi } from '@/api/gestionesApi';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';
import BaseModal from '@/components/ui/BaseModal.vue';

const G = (id, extra = {}) => ({
  gest_id: id, gest_fecha_hora: '2026-12-09T10:40:00', gest_canal: 'llamada',
  asesor: { usr_nombre: 'Carmen', usr_apellido: 'Contreras' }, ...extra
});
const PAGINA = (items, hasMore = false, page = 1) => ({ success: true, data: { items, total: items.length, page, limit: 20, hasMore } });
const ERROR = (message) => ({ response: { data: { success: false, error: 'INTERNAL_ERROR', message } } });
const ids = (w) => w.findAllComponents(HistorialItem).map((c) => c.props('gestion').gest_id);

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function factory(props = {}) {
  return mount(GestionesClienteModal, {
    props: { open: true, prospId: 12, cliente: 'Ana Ruiz', ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

describe('GestionesClienteModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la página 1 del historial y pinta las gestiones sin Ver firma', async () => {
    gestionesApi.historial.mockResolvedValue(PAGINA([G(2, { gest_comentario: 'Pidió que la llamen el lunes' }), G(1)]));
    const w = factory();
    await flushPromises();
    expect(gestionesApi.historial).toHaveBeenCalledWith(12, { page: 1, limit: 20 });
    expect(w.text()).toContain('Gestiones del cliente');
    expect(w.find('[data-testid="gestiones-cliente"]').text()).toBe('Ana Ruiz');
    expect(ids(w)).toEqual([2, 1]);
    expect(w.findAllComponents(HistorialItem).every((c) => c.props('conVerFirma') === false)).toBe(true);
    expect(w.text()).toContain('Pidió que la llamen el lunes');
    expect(w.find('[data-testid="gestiones-mas"]').exists()).toBe(false);
  });

  it('cerrada no pide nada', async () => {
    factory({ open: false });
    await flushPromises();
    expect(gestionesApi.historial).not.toHaveBeenCalled();
  });

  it('muestra "Cargando gestiones…" mientras llega la primera página', async () => {
    const d = diferido();
    gestionesApi.historial.mockReturnValue(d.promise);
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cargando"]').text()).toBe('Cargando gestiones…');
    d.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cargando"]').exists()).toBe(false);
  });

  it('Cargar más pide la página 2 y la agrega al final sin repetir', async () => {
    gestionesApi.historial
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], true))
      .mockResolvedValueOnce(PAGINA([G(2), G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(gestionesApi.historial).toHaveBeenLastCalledWith(12, { page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 2, 1]);
    expect(w.find('[data-testid="gestiones-mas"]').exists()).toBe(false);
  });

  it('sin gestiones lo dice', async () => {
    gestionesApi.historial.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-vacio"]').text()).toBe('Este cliente todavía no tiene gestiones');
  });

  it('con un error muestra el mensaje y Reintentar pide la misma página sin perder lo cargado', async () => {
    gestionesApi.historial
      .mockResolvedValueOnce(PAGINA([G(3)], true))
      .mockRejectedValueOnce(ERROR('Fuera de tu grupo'))
      .mockResolvedValueOnce(PAGINA([G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="gestiones-error"]').text()).toContain('Fuera de tu grupo');
    expect(ids(w)).toEqual([3]);
    await w.find('[data-testid="gestiones-reintentar"]').trigger('click');
    await flushPromises();
    expect(gestionesApi.historial).toHaveBeenLastCalledWith(12, { page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 1]);
  });

  it('una respuesta pedida antes de cerrar no se pinta al volver a abrir', async () => {
    const vieja = diferido();
    const nueva = diferido();
    gestionesApi.historial.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
    const w = factory();
    await flushPromises();
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await flushPromises();
    vieja.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(ids(w)).toEqual([]);
    nueva.resolve(PAGINA([G(5)]));
    await flushPromises();
    expect(ids(w)).toEqual([5]);
  });

  it('al pasar a otro cliente descarta la respuesta del anterior', async () => {
    const primera = diferido();
    gestionesApi.historial.mockReturnValueOnce(primera.promise).mockResolvedValueOnce(PAGINA([G(9)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ prospId: 13, cliente: 'Luis Pérez' });
    await flushPromises();
    primera.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(gestionesApi.historial).toHaveBeenLastCalledWith(13, { page: 1, limit: 20 });
    expect(ids(w)).toEqual([9]);
  });

  it('cerrar la ventana emite close', async () => {
    gestionesApi.historial.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    w.findComponent(BaseModal).vm.$emit('close');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx vitest run src/components/reportes/__tests__/GestionesClienteModal.spec.js`
Expected: FAIL, porque no se puede resolver `@/components/reportes/GestionesClienteModal.vue`.

- [ ] **Step 3: Escribir el componente**

Crear `src/components/reportes/GestionesClienteModal.vue`:

```vue
<script setup>
/**
 * GestionesClienteModal.vue — historial completo de un cliente desde los reportes de
 * Prenecesidad (spec 2026-12-09). Lo pide a GET /gestiones?prosp_id=, que revisa el alcance
 * igual que la ficha. No ofrece "Ver firma". Se parece a GestionesSalaModal, pero esa pide a
 * otra ruta y maneja los cierres propios de una sala.
 */
import { ref, watch } from 'vue';
import { gestionesApi } from '@/api/gestionesApi';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';

const props = defineProps({
  open: { type: Boolean, required: true },
  prospId: { type: Number, default: null },
  cliente: { type: String, default: '' }
});
const emit = defineEmits(['close']);

const { extract } = useApiError();
const LIMITE = 20;

const items = ref([]);
const pagina = ref(0);      // última página cargada; la siguiente es pagina + 1
const hayMas = ref(false);
const cargando = ref(false);
const error = ref(null);    // mensaje de un error que se puede reintentar
let pedido = 0;             // solo se aplica la respuesta del último pedido

async function pedirSiguiente() {
  const id = props.prospId;
  if (!id) return;
  const n = pagina.value + 1;
  const actual = ++pedido;
  cargando.value = true;
  error.value = null;
  try {
    const datos = (await gestionesApi.historial(id, { page: n, limit: LIMITE })).data;
    if (actual !== pedido) return;
    // Si se registró una gestión con la ventana abierta, la página siguiente repite una fila.
    const vistos = new Set(items.value.map((g) => g.gest_id));
    items.value = [...items.value, ...(datos.items || []).filter((g) => !vistos.has(g.gest_id))];
    pagina.value = n;
    hayMas.value = !!datos.hasMore;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

// Al abrir, al cerrar o al cambiar de cliente: lo que esté en camino se descarta y la lista
// vuelve a empezar desde la página 1.
watch(() => [props.open, props.prospId], ([abierto]) => {
  pedido++;
  items.value = [];
  pagina.value = 0;
  hayMas.value = false;
  cargando.value = false;
  error.value = null;
  if (abierto) pedirSiguiente();
}, { immediate: true });
</script>

<template>
  <BaseModal :open="open" title="Gestiones del cliente" @close="emit('close')">
    <div v-if="cliente" data-testid="gestiones-cliente" class="mb-4 text-sm font-semibold text-text1">{{ cliente }}</div>

    <p v-if="cargando && !items.length" data-testid="gestiones-cargando" class="text-sm text-text3">Cargando gestiones…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="gestiones-vacio" class="text-sm text-text3">
      Este cliente todavía no tiene gestiones
    </p>

    <div v-if="items.length" data-testid="gestiones-lista">
      <HistorialItem v-for="g in items" :key="g.gest_id" :gestion="g" :con-ver-firma="false" />
    </div>

    <div v-if="error" data-testid="gestiones-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="gestiones-reintentar"
                  :loading="cargando" @click="pedirSiguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="gestiones-mas"
                  :loading="cargando" @click="pedirSiguiente">Cargar más</BaseButton>
    </div>
  </BaseModal>
</template>
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `npx vitest run src/components/reportes/__tests__/GestionesClienteModal.spec.js`
Expected: PASS, 9 pruebas.

- [ ] **Step 5: Commit**

```bash
git add src/components/reportes/GestionesClienteModal.vue src/components/reportes/__tests__/GestionesClienteModal.spec.js
git commit -m "feat(crm): ventana con el historial del cliente para los reportes de Prenecesidad

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 5: API de reportes, paginación compartida y filtro de asesor (GenFlow)

**Files:**
- Modify: `src/api/reportesApi.js`
- Create: `src/composables/useReportePaginado.js`
- Create: `src/components/reportes/FiltroAsesor.vue`
- Test: `src/api/__tests__/reportesApi.spec.js`
- Test: `src/composables/__tests__/useReportePaginado.spec.js`
- Test: `src/components/reportes/__tests__/FiltroAsesor.spec.js`

**Interfaces:**
- Produces:
  - `reportesApi.prenecNuevos(params)` y `reportesApi.prenecDescartados(params)`. Devuelven el sobre `{ success, data }`.
  - `useReportePaginado(pedir, clave = 'prosp_id')`.
    - `pedir(page)` es una función async que devuelve los datos de la página: `{ items, total, hasMore, … }`.
    - Devuelve los refs `{ items, datos, pagina, hayMas, cargando, error }` y las funciones `{ siguiente, reiniciar }`.
    - `datos` es la última respuesta aplicada y se conserva mientras `reiniciar` vuelve a pedir.
  - Componente `FiltroAsesor`.
    - Props: `modelValue: String` (`'todos'` o el `usr_id` como texto) y `asesores: [{ usr_id, nombre, total }]`.
    - Emite `update:modelValue`.
    - La raíz es un `BaseSelect` con `data-testid="filtro-asesor"`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `src/api/__tests__/reportesApi.spec.js`:

```js
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/axios', () => ({ default: { get: vi.fn() } }));

import api from '@/api/axios';
import { reportesApi } from '@/api/reportesApi';

describe('reportesApi de Prenecesidad', () => {
  beforeEach(() => vi.clearAllMocks());

  it('prenecNuevos pide los clientes nuevos con sus parámetros', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { items: [] } } });
    const params = { desde: '2026-12-01', hasta: '2026-12-09', origen: 'lista', page: 1, limit: 50 };
    expect(await reportesApi.prenecNuevos(params)).toEqual({ success: true, data: { items: [] } });
    expect(api.get).toHaveBeenCalledWith('/reportes/prenec/nuevos', { params });
  });

  it('prenecDescartados pide los descartados con sus parámetros', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { items: [] } } });
    const params = { desde: '2026-12-01', hasta: '2026-12-09', motivo: 'SIN_MOTIVO', page: 2, limit: 50 };
    expect(await reportesApi.prenecDescartados(params)).toEqual({ success: true, data: { items: [] } });
    expect(api.get).toHaveBeenCalledWith('/reportes/prenec/descartados', { params });
  });
});
```

Crear `src/composables/__tests__/useReportePaginado.spec.js`:

```js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { useReportePaginado } from '@/composables/useReportePaginado';

const PAG = (ids, extra = {}) => ({ items: ids.map((prosp_id) => ({ prosp_id })), total: 10, hasMore: true, ...extra });
const ids = (l) => l.items.value.map((f) => f.prosp_id);

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

describe('useReportePaginado', () => {
  beforeEach(() => setActivePinia(createTestingPinia({ createSpy: vi.fn })));

  it('reiniciar pide la página 1; siguiente, la 2, y agrega sin repetir', async () => {
    const pedir = vi.fn()
      .mockResolvedValueOnce(PAG([3, 2]))
      .mockResolvedValueOnce(PAG([2, 1], { hasMore: false }));
    const l = useReportePaginado(pedir);
    await l.reiniciar();
    expect(pedir).toHaveBeenLastCalledWith(1);
    expect(ids(l)).toEqual([3, 2]);
    expect(l.pagina.value).toBe(1);
    expect(l.hayMas.value).toBe(true);
    await l.siguiente();
    expect(pedir).toHaveBeenLastCalledWith(2);
    expect(ids(l)).toEqual([3, 2, 1]);
    expect(l.hayMas.value).toBe(false);
    expect(l.datos.value.total).toBe(10);
  });

  it('reiniciar descarta la respuesta que venía en camino', async () => {
    const vieja = diferido();
    const pedir = vi.fn().mockReturnValueOnce(vieja.promise).mockResolvedValueOnce(PAG([9]));
    const l = useReportePaginado(pedir);
    const primera = l.reiniciar();
    await l.reiniciar();
    vieja.resolve(PAG([1]));
    await primera;
    expect(ids(l)).toEqual([9]);
    expect(l.cargando.value).toBe(false);
  });

  it('mientras vuelve a pedir conserva los datos de la respuesta anterior', async () => {
    const d = diferido();
    const pedir = vi.fn().mockResolvedValueOnce(PAG([1], { total: 4 })).mockReturnValueOnce(d.promise);
    const l = useReportePaginado(pedir);
    await l.reiniciar();
    const p = l.reiniciar();
    expect(l.items.value).toEqual([]);
    expect(l.pagina.value).toBe(0);
    expect(l.cargando.value).toBe(true);
    expect(l.datos.value.total).toBe(4);
    d.resolve(PAG([2], { total: 7 }));
    await p;
    expect(l.datos.value.total).toBe(7);
  });

  it('un error deja el mensaje y siguiente vuelve a pedir la misma página', async () => {
    const pedir = vi.fn()
      .mockRejectedValueOnce({ response: { data: { message: 'Fuera de tu área' } } })
      .mockResolvedValueOnce(PAG([1]));
    const l = useReportePaginado(pedir);
    await l.reiniciar();
    expect(l.error.value).toBe('Fuera de tu área');
    expect(l.cargando.value).toBe(false);
    await l.siguiente();
    expect(pedir).toHaveBeenLastCalledWith(1);
    expect(l.error.value).toBe(null);
    expect(ids(l)).toEqual([1]);
  });

  it('usa la clave que se le indica para no repetir filas', async () => {
    const pedir = vi.fn()
      .mockResolvedValueOnce({ items: [{ gest_id: 2 }], hasMore: true })
      .mockResolvedValueOnce({ items: [{ gest_id: 2 }, { gest_id: 1 }], hasMore: false });
    const l = useReportePaginado(pedir, 'gest_id');
    await l.reiniciar();
    await l.siguiente();
    expect(l.items.value.map((g) => g.gest_id)).toEqual([2, 1]);
  });
});
```

Crear `src/components/reportes/__tests__/FiltroAsesor.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { describe, it, expect } from 'vitest';
import FiltroAsesor from '@/components/reportes/FiltroAsesor.vue';

const ASESORES = [{ usr_id: 8, nombre: 'Carmen Contreras', total: 5 }, { usr_id: 9, nombre: 'Denis Moreno', total: 2 }];
const opciones = (w) => w.findAll('option').filter((o) => !o.element.disabled).map((o) => [o.element.value, o.text()]);

describe('FiltroAsesor', () => {
  it('ofrece "Todos los asesores" y cada asesor con su conteo', () => {
    const w = mount(FiltroAsesor, { props: { modelValue: 'todos', asesores: ASESORES } });
    expect(opciones(w)).toEqual([
      ['todos', 'Todos los asesores'], ['8', 'Carmen Contreras (5)'], ['9', 'Denis Moreno (2)']
    ]);
    expect(w.find('[data-testid="filtro-asesor"]').exists()).toBe(true);
  });

  it('al elegir emite el usr_id como texto', async () => {
    const w = mount(FiltroAsesor, { props: { modelValue: 'todos', asesores: ASESORES } });
    await w.find('select').setValue('9');
    expect(w.emitted('update:modelValue')).toEqual([['9']]);
  });

  it('el asesor elegido sigue en la lista con (0) si el rango nuevo no lo trae', async () => {
    const w = mount(FiltroAsesor, { props: { modelValue: 'todos', asesores: ASESORES } });
    await w.find('select').setValue('9');
    await w.setProps({ modelValue: '9', asesores: [ASESORES[0]] });
    expect(opciones(w)).toEqual([
      ['todos', 'Todos los asesores'], ['8', 'Carmen Contreras (5)'], ['9', 'Denis Moreno (0)']
    ]);
    expect(w.find('select').element.value).toBe('9');
  });

  it('volver a Todos olvida al asesor elegido', async () => {
    const w = mount(FiltroAsesor, { props: { modelValue: 'todos', asesores: ASESORES } });
    await w.find('select').setValue('9');
    await w.find('select').setValue('todos');
    await w.setProps({ modelValue: 'todos', asesores: [ASESORES[0]] });
    expect(opciones(w)).toEqual([['todos', 'Todos los asesores'], ['8', 'Carmen Contreras (5)']]);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/api/__tests__/reportesApi.spec.js src/composables/__tests__/useReportePaginado.spec.js src/components/reportes/__tests__/FiltroAsesor.spec.js`

Expected: FAIL. `reportesApi.prenecNuevos is not a function`, y no se pueden resolver `useReportePaginado` ni `FiltroAsesor.vue`.

- [ ] **Step 3: Agregar las llamadas a `reportesApi`**

En `src/api/reportesApi.js`, después de la línea `asesor: …`, agregar una coma y luego:

```js
  /** Reportes de Prenecesidad (spec 2026-12-09): { desde, hasta, origen, asesor_id, page, limit }. */
  prenecNuevos:      (params = {}) => api.get('/reportes/prenec/nuevos', { params }).then(r => r.data),
  /** { desde, hasta, motivo (código o 'SIN_MOTIVO'), asesor_id, page, limit }. */
  prenecDescartados: (params = {}) => api.get('/reportes/prenec/descartados', { params }).then(r => r.data)
```

- [ ] **Step 4: Escribir la paginación compartida**

Crear `src/composables/useReportePaginado.js`:

```js
/**
 * useReportePaginado — lista de un reporte que se pide por páginas con "Cargar más"
 * (spec 2026-12-09). Solo aplica la respuesta del último pedido y no repite filas.
 * pedir(page) devuelve los datos de la página: { items, total, hasMore, … }.
 * datos es la última respuesta aplicada (total y conteos); se conserva mientras se vuelve a
 * pedir, para que los filtros no se vacíen.
 */
import { ref } from 'vue';
import { useApiError } from '@/composables/useApiError';

export function useReportePaginado(pedir, clave = 'prosp_id') {
  const { extract } = useApiError();

  const items = ref([]);
  const datos = ref(null);
  const pagina = ref(0);      // última página cargada; la siguiente es pagina + 1
  const hayMas = ref(false);
  const cargando = ref(false);
  const error = ref(null);    // mensaje de un error que se puede reintentar
  let pedido = 0;

  async function siguiente() {
    const n = pagina.value + 1;
    const actual = ++pedido;
    cargando.value = true;
    error.value = null;
    try {
      const d = await pedir(n);
      if (actual !== pedido) return;
      const vistos = new Set(items.value.map((f) => f[clave]));
      items.value = [...items.value, ...(d.items || []).filter((f) => !vistos.has(f[clave]))];
      datos.value = d;
      pagina.value = n;
      hayMas.value = !!d.hasMore;
    } catch (e) {
      if (actual !== pedido) return;
      error.value = extract(e);
    } finally {
      if (actual === pedido) cargando.value = false;
    }
  }

  // Vuelve a la página 1: lo que esté en camino se descarta.
  function reiniciar() {
    pedido++;
    items.value = [];
    pagina.value = 0;
    hayMas.value = false;
    cargando.value = false;
    error.value = null;
    return siguiente();
  }

  return { items, datos, pagina, hayMas, cargando, error, siguiente, reiniciar };
}
```

- [ ] **Step 5: Escribir el filtro de asesor**

Crear `src/components/reportes/FiltroAsesor.vue`:

```vue
<script setup>
/**
 * FiltroAsesor.vue — filtro de asesor de los reportes de Prenecesidad (spec 2026-12-09).
 * Las opciones son los asesores del rango con su conteo. El asesor elegido sigue en la lista,
 * con (0), aunque el rango nuevo no lo traiga: así el filtro no queda en blanco.
 */
import { ref, computed } from 'vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';

const props = defineProps({
  modelValue: { type: String, default: 'todos' },
  asesores: { type: Array, default: () => [] } // [{ usr_id, nombre, total }]
});
const emit = defineEmits(['update:modelValue']);

const elegido = ref(null); // { usr_id, nombre } del último asesor elegido

const opciones = computed(() => {
  const lista = props.asesores.map((a) => ({ value: String(a.usr_id), label: `${a.nombre} (${a.total})` }));
  const e = elegido.value;
  if (e && String(e.usr_id) === props.modelValue && !lista.some((o) => o.value === props.modelValue)) {
    lista.push({ value: String(e.usr_id), label: `${e.nombre} (0)` });
  }
  return [{ value: 'todos', label: 'Todos los asesores' }, ...lista];
});

function elegir(valor) {
  const a = props.asesores.find((x) => String(x.usr_id) === valor);
  elegido.value = a ? { usr_id: a.usr_id, nombre: a.nombre } : null;
  emit('update:modelValue', valor);
}
</script>

<template>
  <BaseSelect :model-value="modelValue" label="Asesor" :options="opciones"
              data-testid="filtro-asesor" class="w-64" @update:model-value="elegir" />
</template>
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/api/__tests__/reportesApi.spec.js src/composables/__tests__/useReportePaginado.spec.js src/components/reportes/__tests__/FiltroAsesor.spec.js`
Expected: PASS, todas.

- [ ] **Step 7: Commit**

```bash
git add src/api/reportesApi.js src/composables/useReportePaginado.js src/components/reportes/FiltroAsesor.vue src/api/__tests__/reportesApi.spec.js src/composables/__tests__/useReportePaginado.spec.js src/components/reportes/__tests__/FiltroAsesor.spec.js
git commit -m "feat(crm): API, paginación y filtro de asesor para los reportes de Prenecesidad

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 6: Pestaña "Clientes nuevos" (GenFlow)

**Files:**
- Create: `src/components/reportes/ReporteNuevos.vue`
- Test: `src/components/reportes/__tests__/ReporteNuevos.spec.js`

**Interfaces:**
- Consumes:
  - `reportesApi.prenecNuevos(params)`.
  - `useReportePaginado(pedir)` y `FiltroAsesor` de la tarea 5.
  - `GestionesClienteModal` de la tarea 4, con props `open`, `prospId` y `cliente`.
- Produces: componente `ReporteNuevos` con props `desde: String` y `hasta: String`, ambas requeridas.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `src/components/reportes/__tests__/ReporteNuevos.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { prenecNuevos: vi.fn() } }));
vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import ReporteNuevos from '@/components/reportes/ReporteNuevos.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const FILA = (id, extra = {}) => ({
  prosp_id: id, creado_en: '2026-12-09T15:00:00.000Z',
  cliente: { nombre: `Cliente ${id}`, telefono: '3001112233' },
  asesor: { usr_id: 8, nombre: 'Carmen Contreras' },
  estado: { codigo: 'NUEVO', nombre: 'Nuevo', color: '#3366FF' },
  origen: { tipo: 'asesor', lista_nombre: null },
  gestiones_total: 0, ultima_gestion: null, ...extra
});
const RESP = (items, extra = {}) => ({
  success: true,
  data: {
    desde: '2026-12-01', hasta: '2026-12-09', total: items.length, page: 1, limit: 50, hasMore: false,
    asesores: [{ usr_id: 8, nombre: 'Carmen Contreras', total: 2 }], items, ...extra
  }
});
const filas = (w) => w.findAll('[data-testid^="fila-nuevo-"]').map((f) => f.attributes('data-testid'));

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function factory(props = {}) {
  return mount(ReporteNuevos, {
    props: { desde: '2026-12-01', hasta: '2026-12-09', ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

describe('ReporteNuevos', () => {
  beforeEach(() => vi.clearAllMocks());

  it('pide la página 1 del rango con origen todos y pinta el total y las filas', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12), FILA(11)]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-09', origen: 'todos', page: 1, limit: 50 });
    expect(w.find('[data-testid="nuevos-total"]').text()).toBe('2 clientes nuevos');
    expect(filas(w)).toEqual(['fila-nuevo-12', 'fila-nuevo-11']);
  });

  it('cada fila muestra cliente, asesor, estado, origen, gestiones y la última', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([
      FILA(12, {
        origen: { tipo: 'lista', lista_nombre: 'Telemercadeo carmencontreras' },
        gestiones_total: 3,
        ultima_gestion: { fecha_hora: '2026-12-09T16:00:00.000Z', asesor_nombre: 'Carmen Contreras', resultado_nombre: 'Interesado', canal: 'llamada' }
      }),
      FILA(11, { asesor: null })
    ], { total: 1 }));
    const w = factory();
    await flushPromises();
    const conLista = w.find('[data-testid="fila-nuevo-12"]');
    expect(conLista.text()).toContain('Cliente 12');
    expect(conLista.text()).toContain('3001112233');
    expect(conLista.text()).toContain('Nuevo');
    expect(conLista.find('[data-testid="origen"]').text()).toBe('Telemercadeo carmencontreras');
    expect(conLista.find('[data-testid="gestiones-total"]').text()).toBe('3');
    expect(conLista.find('[data-testid="ultima-gestion"]').text()).toContain('Carmen Contreras · Interesado');
    const sinAsesor = w.find('[data-testid="fila-nuevo-11"]');
    expect(sinAsesor.find('[data-testid="asesor"]').text()).toBe('Sin asignar');
    expect(sinAsesor.find('[data-testid="origen"]').text()).toBe('Asesor');
    expect(sinAsesor.find('[data-testid="ultima-gestion"]').text()).toBe('Sin gestiones');
    expect(w.find('[data-testid="nuevos-total"]').text()).toBe('1 cliente nuevo');
  });

  it('el filtro de origen vuelve a pedir desde la página 1', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="filtro-origen"] select').setValue('lista');
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenLastCalledWith({ desde: '2026-12-01', hasta: '2026-12-09', origen: 'lista', page: 1, limit: 50 });
  });

  it('el filtro de asesor manda asesor_id', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="filtro-asesor"] select').setValue('8');
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenLastCalledWith(expect.objectContaining({ asesor_id: 8, page: 1 }));
  });

  it('al cambiar el rango vuelve a pedir con el rango nuevo', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ desde: '2026-11-10' });
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenLastCalledWith(expect.objectContaining({ desde: '2026-11-10', hasta: '2026-12-09', page: 1 }));
  });

  it('Cargar más pide la página 2 y agrega sin repetir', async () => {
    reportesApi.prenecNuevos
      .mockResolvedValueOnce(RESP([FILA(13), FILA(12)], { total: 3, hasMore: true }))
      .mockResolvedValueOnce(RESP([FILA(12), FILA(11)], { total: 3, page: 2 }));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-cargar-mas"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(filas(w)).toEqual(['fila-nuevo-13', 'fila-nuevo-12', 'fila-nuevo-11']);
    expect(w.find('[data-testid="btn-cargar-mas"]').exists()).toBe(false);
  });

  it('una respuesta de un filtro anterior no se pinta', async () => {
    const vieja = diferido();
    reportesApi.prenecNuevos.mockReturnValueOnce(vieja.promise).mockResolvedValueOnce(RESP([FILA(20)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="filtro-origen"] select').setValue('asesor');
    await flushPromises();
    vieja.resolve(RESP([FILA(1)]));
    await flushPromises();
    expect(filas(w)).toEqual(['fila-nuevo-20']);
  });

  it('sin clientes lo dice', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="nuevos-vacio"]').text()).toBe('No hay clientes nuevos en este rango');
  });

  it('con un error muestra el mensaje y Reintentar vuelve a pedir', async () => {
    reportesApi.prenecNuevos
      .mockRejectedValueOnce({ response: { data: { message: 'Fuera de tu área' } } })
      .mockResolvedValueOnce(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="nuevos-error"]').text()).toContain('Fuera de tu área');
    await w.find('[data-testid="nuevos-reintentar"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenCalledTimes(2);
    expect(filas(w)).toEqual(['fila-nuevo-12']);
  });

  it('Ver gestiones abre la ventana con ese cliente y se cierra', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    const modal = () => w.findComponent(GestionesClienteModal);
    expect(modal().props('open')).toBe(false);
    await w.find('[data-testid="btn-gestiones-12"]').trigger('click');
    expect(modal().props()).toEqual(expect.objectContaining({ open: true, prospId: 12, cliente: 'Cliente 12' }));
    modal().vm.$emit('close');
    await flushPromises();
    expect(modal().props('open')).toBe(false);
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx vitest run src/components/reportes/__tests__/ReporteNuevos.spec.js`
Expected: FAIL, porque no se puede resolver `@/components/reportes/ReporteNuevos.vue`.

- [ ] **Step 3: Escribir el componente**

Crear `src/components/reportes/ReporteNuevos.vue`:

```vue
<script setup>
/**
 * ReporteNuevos.vue — clientes de Prenecesidad creados en el rango (spec 2026-12-09), con su
 * origen (asesor o lista cargada), cuántas gestiones tienen y la última. De a 50 con "Cargar más".
 * Cada fila es una sola marca: tabla en pantallas anchas y tarjeta en las angostas.
 */
import { ref, watch } from 'vue';
import { reportesApi } from '@/api/reportesApi';
import { useReportePaginado } from '@/composables/useReportePaginado';
import { fmtFechaHora, fmtNumero } from '@/utils/format';

import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import StatusPill from '@/components/common/StatusPill.vue';
import FiltroAsesor from '@/components/reportes/FiltroAsesor.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true }
});

const LIMITE = 50;
const ORIGENES = [
  { value: 'todos',  label: 'Todos' },
  { value: 'asesor', label: 'Registrados por asesor' },
  { value: 'lista',  label: 'De listas cargadas' }
];
const COLUMNAS = 'md:grid md:grid-cols-[8rem_minmax(0,1.3fr)_minmax(0,1fr)_7rem_minmax(0,1fr)_4.5rem_minmax(0,1.6fr)_auto] md:gap-x-3 md:items-center';

const origen = ref('todos');
const asesor = ref('todos');
const viendo = ref(null); // fila cuyo historial está abierto

const { items, datos, pagina, hayMas, cargando, error, siguiente, reiniciar } = useReportePaginado(async (page) => {
  const params = { desde: props.desde, hasta: props.hasta, origen: origen.value, page, limit: LIMITE };
  if (asesor.value !== 'todos') params.asesor_id = Number(asesor.value);
  return (await reportesApi.prenecNuevos(params)).data;
});

// Al montarse y con cada cambio de rango o de filtro, la lista vuelve a la página 1.
watch(() => [props.desde, props.hasta, origen.value, asesor.value], () => reiniciar(), { immediate: true });

const origenDe = (f) => (f.origen?.tipo === 'lista' ? (f.origen.lista_nombre || 'Lista cargada') : 'Asesor');
const ultimaDe = (g) => [fmtFechaHora(g.fecha_hora), g.asesor_nombre || 'Sin asesor', g.resultado_nombre || 'Sin resultado'].join(' · ');
const totalTexto = (n) => `${fmtNumero(n)} ${n === 1 ? 'cliente nuevo' : 'clientes nuevos'}`;
</script>

<template>
  <section>
    <div class="flex flex-wrap items-end gap-3 mb-4">
      <BaseSelect v-model="origen" label="Origen" :options="ORIGENES" data-testid="filtro-origen" class="w-56" />
      <FiltroAsesor v-model="asesor" :asesores="datos?.asesores || []" />
    </div>

    <p v-if="pagina > 0" data-testid="nuevos-total" class="text-sm font-semibold text-text2 mb-2">
      {{ totalTexto(datos?.total || 0) }}
    </p>

    <p v-if="cargando && !items.length" data-testid="nuevos-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="nuevos-vacio" class="text-sm text-text3">
      No hay clientes nuevos en este rango
    </p>

    <ul v-if="items.length" data-testid="nuevos-lista" class="divide-y divide-text3/10 rounded-sv border border-text3/15 bg-white">
      <li class="hidden px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text3" :class="COLUMNAS">
        <span>Creado</span><span>Cliente</span><span>Asesor</span><span>Estado</span>
        <span>Origen</span><span>Gestiones</span><span>Última gestión</span><span></span>
      </li>
      <li v-for="f in items" :key="f.prosp_id" :data-testid="`fila-nuevo-${f.prosp_id}`"
          class="grid gap-1 px-3 py-3 text-sm" :class="COLUMNAS">
        <div class="text-text3">{{ fmtFechaHora(f.creado_en) }}</div>
        <div>
          <div class="font-semibold text-text1">{{ f.cliente?.nombre || 'Sin nombre' }}</div>
          <div class="text-xs text-text3">{{ f.cliente?.telefono || '—' }}</div>
        </div>
        <div data-testid="asesor">{{ f.asesor?.nombre || 'Sin asignar' }}</div>
        <div><StatusPill v-if="f.estado?.nombre" :label="f.estado.nombre" :color-hex="f.estado.color || undefined" /></div>
        <div data-testid="origen" class="text-text2">{{ origenDe(f) }}</div>
        <div><span class="md:hidden text-text3">Gestiones: </span><span data-testid="gestiones-total">{{ f.gestiones_total }}</span></div>
        <div data-testid="ultima-gestion" class="text-text2">
          <template v-if="f.ultima_gestion">{{ ultimaDe(f.ultima_gestion) }}</template>
          <template v-else>Sin gestiones</template>
        </div>
        <div>
          <BaseButton variant="secondary" size="sm" :data-testid="`btn-gestiones-${f.prosp_id}`" @click="viendo = f">
            Ver gestiones
          </BaseButton>
        </div>
      </li>
    </ul>

    <div v-if="error" data-testid="nuevos-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="nuevos-reintentar"
                  :loading="cargando" @click="siguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="btn-cargar-mas"
                  :loading="cargando" @click="siguiente">Cargar más</BaseButton>
    </div>

    <GestionesClienteModal :open="!!viendo" :prosp-id="viendo?.prosp_id ?? null"
                           :cliente="viendo?.cliente?.nombre || ''" @close="viendo = null" />
  </section>
</template>
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `npx vitest run src/components/reportes/__tests__/ReporteNuevos.spec.js`
Expected: PASS, 10 pruebas.

- [ ] **Step 5: Commit**

```bash
git add src/components/reportes/ReporteNuevos.vue src/components/reportes/__tests__/ReporteNuevos.spec.js
git commit -m "feat(crm): pestaña de clientes nuevos de Prenecesidad con su última gestión

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 7: Pestaña "Descartados" (GenFlow)

**Files:**
- Modify: `src/utils/motivosNoCompra.js`. Agregar `SIN_MOTIVO`.
- Create: `src/components/reportes/ReporteDescartados.vue`
- Test: `src/components/reportes/__tests__/ReporteDescartados.spec.js`

**Interfaces:**
- Consumes:
  - `reportesApi.prenecDescartados(params)`, `useReportePaginado` y `FiltroAsesor`, de la tarea 5.
  - `GestionesClienteModal`, de la tarea 4.
  - `MOTIVOS_NO_COMPRA` y `nombreMotivoNoCompra` de `@/utils/motivosNoCompra`.
- Produces:
  - Componente `ReporteDescartados` con props `desde: String` y `hasta: String`, ambas requeridas.
  - `SIN_MOTIVO = 'SIN_MOTIVO'`, exportado por `src/utils/motivosNoCompra.js`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `src/components/reportes/__tests__/ReporteDescartados.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { prenecDescartados: vi.fn() } }));
vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import ReporteDescartados from '@/components/reportes/ReporteDescartados.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const LARGA = 'A'.repeat(150) + ' y luego dijo que lo pensaría con la familia';
const FILA = (id, extra = {}) => ({
  prosp_id: id, descartado_en: '2026-12-09T14:00:00.000Z',
  cliente: { nombre: `Cliente ${id}`, telefono: '3001112233' },
  asesor: { usr_id: 8, nombre: 'Carmen Contreras' },
  motivo: 'SITUACION_ECONOMICA', observacion: 'No le alcanza este mes', gest_id: id * 10, ...extra
});
const MOTIVOS = [
  { codigo: 'OTRO', total: 2 }, { codigo: 'SITUACION_ECONOMICA', total: 3 },
  { codigo: null, total: 5 }, { codigo: 'PRECIO_VIEJO', total: 1 }
];
const RESP = (items, extra = {}) => ({
  success: true,
  data: {
    desde: '2026-12-01', hasta: '2026-12-09', total: items.length, page: 1, limit: 50, hasMore: false,
    asesores: [{ usr_id: 8, nombre: 'Carmen Contreras', total: 11 }], motivos: MOTIVOS, items, ...extra
  }
});
const chips = (w) => w.findAll('[data-testid^="chip-motivo-"]').map((c) => [c.attributes('data-testid'), c.text()]);
const filas = (w) => w.findAll('[data-testid^="fila-descartado-"]').map((f) => f.attributes('data-testid'));

function factory(props = {}) {
  return mount(ReporteDescartados, {
    props: { desde: '2026-12-01', hasta: '2026-12-09', ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

describe('ReporteDescartados', () => {
  beforeEach(() => vi.clearAllMocks());

  it('pide la página 1 del rango sin motivo ni asesor y pinta las filas', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21), FILA(20)]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-09', page: 1, limit: 50 });
    expect(filas(w)).toEqual(['fila-descartado-21', 'fila-descartado-20']);
    expect(w.find('[data-testid="descartados-total"]').text()).toBe('2 descartados');
  });

  it('los chips: Todos, los motivos conocidos en su orden, los desconocidos y Sin motivo al final', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    expect(chips(w)).toEqual([
      ['chip-motivo-todos', 'Todos (11)'],
      ['chip-motivo-SITUACION_ECONOMICA', 'Situación económica (3)'],
      ['chip-motivo-OTRO', 'Otro (2)'],
      ['chip-motivo-PRECIO_VIEJO', 'PRECIO_VIEJO (1)'],
      ['chip-motivo-SIN_MOTIVO', 'Sin motivo (5)']
    ]);
    expect(w.find('[data-testid="chip-motivo-todos"]').attributes('aria-pressed')).toBe('true');
  });

  it('un chip filtra por su motivo y tocarlo otra vez vuelve a Todos', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="chip-motivo-SITUACION_ECONOMICA"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenLastCalledWith(expect.objectContaining({ motivo: 'SITUACION_ECONOMICA', page: 1 }));
    expect(w.find('[data-testid="chip-motivo-SITUACION_ECONOMICA"]').attributes('aria-pressed')).toBe('true');
    await w.find('[data-testid="chip-motivo-SITUACION_ECONOMICA"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecDescartados.mock.lastCall[0]).not.toHaveProperty('motivo');
  });

  it('el chip Sin motivo manda SIN_MOTIVO', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="chip-motivo-SIN_MOTIVO"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenLastCalledWith(expect.objectContaining({ motivo: 'SIN_MOTIVO' }));
  });

  it('el chip elegido sigue a la vista aunque el rango nuevo no tenga ese motivo', async () => {
    reportesApi.prenecDescartados
      .mockResolvedValueOnce(RESP([FILA(21)]))
      .mockResolvedValueOnce(RESP([FILA(21)]))
      .mockResolvedValueOnce(RESP([], { motivos: [{ codigo: null, total: 4 }] }));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="chip-motivo-OTRO"]').trigger('click');
    await flushPromises();
    await w.setProps({ desde: '2026-12-08' });
    await flushPromises();
    expect(chips(w)).toEqual([
      ['chip-motivo-todos', 'Todos (4)'],
      ['chip-motivo-OTRO', 'Otro (0)'],
      ['chip-motivo-SIN_MOTIVO', 'Sin motivo (4)']
    ]);
  });

  it('el filtro de asesor manda asesor_id', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="filtro-asesor"] select').setValue('8');
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenLastCalledWith(expect.objectContaining({ asesor_id: 8, page: 1 }));
  });

  it('cada fila muestra cliente, asesor, motivo y observación', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([
      FILA(21),
      FILA(20, { asesor: null, motivo: null, observacion: null, gest_id: null })
    ]));
    const w = factory();
    await flushPromises();
    const conMotivo = w.find('[data-testid="fila-descartado-21"]');
    expect(conMotivo.text()).toContain('Cliente 21');
    expect(conMotivo.find('[data-testid="asesor"]').text()).toBe('Carmen Contreras');
    expect(conMotivo.find('[data-testid="motivo"]').text()).toBe('Situación económica');
    expect(conMotivo.find('[data-testid="observacion-21"]').text()).toBe('No le alcanza este mes');
    expect(conMotivo.find('[data-testid="ver-mas-21"]').exists()).toBe(false);
    const sinMotivo = w.find('[data-testid="fila-descartado-20"]');
    expect(sinMotivo.find('[data-testid="asesor"]').text()).toBe('Sin asignar');
    expect(sinMotivo.find('[data-testid="motivo"]').text()).toBe('Sin motivo');
    expect(sinMotivo.find('[data-testid="observacion-20"]').text()).toBe('—');
  });

  it('una observación de más de 160 caracteres se corta con "ver más"', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21, { observacion: LARGA })]));
    const w = factory();
    await flushPromises();
    const obs = () => w.find('[data-testid="observacion-21"]').text();
    expect(obs()).toBe(`${LARGA.slice(0, 160)}…`);
    await w.find('[data-testid="ver-mas-21"]').trigger('click');
    expect(obs()).toBe(LARGA);
    expect(w.find('[data-testid="ver-mas-21"]').text()).toBe('ver menos');
  });

  it('Cargar más pide la página 2 y agrega sin repetir', async () => {
    reportesApi.prenecDescartados
      .mockResolvedValueOnce(RESP([FILA(22), FILA(21)], { total: 3, hasMore: true }))
      .mockResolvedValueOnce(RESP([FILA(21), FILA(20)], { total: 3, page: 2 }));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-cargar-mas"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(filas(w)).toEqual(['fila-descartado-22', 'fila-descartado-21', 'fila-descartado-20']);
  });

  it('sin descartados lo dice', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([], { motivos: [] }));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="descartados-vacio"]').text()).toBe('No hay descartados en este rango');
  });

  it('con un error muestra el mensaje y Reintentar vuelve a pedir', async () => {
    reportesApi.prenecDescartados
      .mockRejectedValueOnce({ response: { data: { message: 'Error interno' } } })
      .mockResolvedValueOnce(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="descartados-error"]').text()).toContain('Error interno');
    await w.find('[data-testid="descartados-reintentar"]').trigger('click');
    await flushPromises();
    expect(filas(w)).toEqual(['fila-descartado-21']);
  });

  it('Ver gestiones abre la ventana con ese cliente', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-gestiones-21"]').trigger('click');
    expect(w.findComponent(GestionesClienteModal).props()).toEqual(expect.objectContaining({ open: true, prospId: 21, cliente: 'Cliente 21' }));
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx vitest run src/components/reportes/__tests__/ReporteDescartados.spec.js`
Expected: FAIL, porque no se puede resolver `@/components/reportes/ReporteDescartados.vue`.

- [ ] **Step 3: Agregar `SIN_MOTIVO` en GenFlow**

En `src/utils/motivosNoCompra.js`, debajo de `export const MOTIVO_OTRO = 'OTRO';`:

```js
/** Filtro del reporte de descartados (spec 2026-12-09): los que no tienen motivo. */
export const SIN_MOTIVO = 'SIN_MOTIVO';
```

- [ ] **Step 4: Escribir el componente**

Crear `src/components/reportes/ReporteDescartados.vue`:

```vue
<script setup>
/**
 * ReporteDescartados.vue — clientes de Prenecesidad que hoy siguen descartados y cuyo descarte
 * cayó en el rango (spec 2026-12-09), con motivo y observación. Los chips muestran el conteo
 * por motivo del rango completo y sirven de filtro. De a 50 con "Cargar más".
 */
import { ref, computed, watch } from 'vue';
import { reportesApi } from '@/api/reportesApi';
import { useReportePaginado } from '@/composables/useReportePaginado';
import { MOTIVOS_NO_COMPRA, SIN_MOTIVO, nombreMotivoNoCompra } from '@/utils/motivosNoCompra';
import { fmtFechaHora, fmtNumero } from '@/utils/format';

import BaseButton from '@/components/ui/BaseButton.vue';
import FiltroAsesor from '@/components/reportes/FiltroAsesor.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true }
});

const LIMITE = 50;
const CORTE_OBSERVACION = 160;
const COLUMNAS = 'md:grid md:grid-cols-[8rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto] md:gap-x-3 md:items-start';

const motivo = ref('todos');
const asesor = ref('todos');
const viendo = ref(null);          // fila cuyo historial está abierto
const abiertas = ref(new Set());   // prosp_id con la observación completa a la vista

const { items, datos, pagina, hayMas, cargando, error, siguiente, reiniciar } = useReportePaginado(async (page) => {
  const params = { desde: props.desde, hasta: props.hasta, page, limit: LIMITE };
  if (motivo.value !== 'todos') params.motivo = motivo.value;
  if (asesor.value !== 'todos') params.asesor_id = Number(asesor.value);
  return (await reportesApi.prenecDescartados(params)).data;
});

// Al montarse y con cada cambio de rango o de filtro, la lista vuelve a la página 1.
watch(() => [props.desde, props.hasta, motivo.value, asesor.value], () => {
  abiertas.value = new Set();
  reiniciar();
}, { immediate: true });

// Todos, los motivos conocidos en su orden, los que GenFlow no conoce y "Sin motivo".
// Un motivo sin clientes en el rango no sale, salvo que sea el elegido.
const chips = computed(() => {
  const conteos = datos.value?.motivos || [];
  const porCodigo = new Map(conteos.map((m) => [m.codigo ?? SIN_MOTIVO, m.total]));
  const conocidos = MOTIVOS_NO_COMPRA.map((m) => m.codigo);
  const otros = conteos.map((m) => m.codigo).filter((c) => c && !conocidos.includes(c));
  const visible = (c) => (porCodigo.get(c) || 0) > 0 || motivo.value === c;
  const total = conteos.reduce((s, m) => s + m.total, 0);
  return [
    { codigo: 'todos', nombre: 'Todos', total },
    ...[...conocidos, ...otros].filter(visible)
      .map((c) => ({ codigo: c, nombre: nombreMotivoNoCompra(c), total: porCodigo.get(c) || 0 })),
    ...(visible(SIN_MOTIVO) ? [{ codigo: SIN_MOTIVO, nombre: 'Sin motivo', total: porCodigo.get(SIN_MOTIVO) || 0 }] : [])
  ];
});

function elegirMotivo(codigo) {
  motivo.value = codigo === 'todos' || codigo === motivo.value ? 'todos' : codigo;
}

function observacionDe(f) {
  const o = f.observacion;
  if (!o) return '—';
  return o.length > CORTE_OBSERVACION && !abiertas.value.has(f.prosp_id) ? `${o.slice(0, CORTE_OBSERVACION)}…` : o;
}

function alternar(id) {
  const s = new Set(abiertas.value);
  if (s.has(id)) s.delete(id); else s.add(id);
  abiertas.value = s;
}

const totalTexto = (n) => `${fmtNumero(n)} ${n === 1 ? 'descartado' : 'descartados'}`;
</script>

<template>
  <section>
    <div class="flex flex-wrap gap-2 mb-3" role="group" aria-label="Motivo de no compra">
      <button v-for="c in chips" :key="c.codigo" type="button"
              :data-testid="`chip-motivo-${c.codigo}`" :aria-pressed="motivo === c.codigo ? 'true' : 'false'"
              class="px-3 py-1 rounded-full border text-xs font-semibold transition-colors"
              :class="motivo === c.codigo ? 'border-gold bg-gold/10 text-gold' : 'border-text3/20 text-text2 hover:border-gold hover:text-gold'"
              @click="elegirMotivo(c.codigo)">{{ c.nombre }} ({{ fmtNumero(c.total) }})</button>
    </div>
    <div class="flex flex-wrap items-end gap-3 mb-4">
      <FiltroAsesor v-model="asesor" :asesores="datos?.asesores || []" />
    </div>

    <p v-if="pagina > 0" data-testid="descartados-total" class="text-sm font-semibold text-text2 mb-2">
      {{ totalTexto(datos?.total || 0) }}
    </p>

    <p v-if="cargando && !items.length" data-testid="descartados-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="descartados-vacio" class="text-sm text-text3">
      No hay descartados en este rango
    </p>

    <ul v-if="items.length" data-testid="descartados-lista" class="divide-y divide-text3/10 rounded-sv border border-text3/15 bg-white">
      <li class="hidden px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text3" :class="COLUMNAS">
        <span>Descartado</span><span>Cliente</span><span>Asesor</span><span>Motivo</span><span>Observación</span><span></span>
      </li>
      <li v-for="f in items" :key="f.prosp_id" :data-testid="`fila-descartado-${f.prosp_id}`"
          class="grid gap-1 px-3 py-3 text-sm" :class="COLUMNAS">
        <div class="text-text3">{{ fmtFechaHora(f.descartado_en) }}</div>
        <div>
          <div class="font-semibold text-text1">{{ f.cliente?.nombre || 'Sin nombre' }}</div>
          <div class="text-xs text-text3">{{ f.cliente?.telefono || '—' }}</div>
        </div>
        <div data-testid="asesor">{{ f.asesor?.nombre || 'Sin asignar' }}</div>
        <div data-testid="motivo" class="font-semibold text-text2">{{ f.motivo ? nombreMotivoNoCompra(f.motivo) : 'Sin motivo' }}</div>
        <div class="text-text2 whitespace-pre-line break-words">
          <span :data-testid="`observacion-${f.prosp_id}`">{{ observacionDe(f) }}</span>
          <button v-if="(f.observacion || '').length > CORTE_OBSERVACION" type="button"
                  :data-testid="`ver-mas-${f.prosp_id}`" class="ml-1 text-xs font-semibold text-gold"
                  @click="alternar(f.prosp_id)">{{ abiertas.has(f.prosp_id) ? 'ver menos' : 'ver más' }}</button>
        </div>
        <div>
          <BaseButton variant="secondary" size="sm" :data-testid="`btn-gestiones-${f.prosp_id}`" @click="viendo = f">
            Ver gestiones
          </BaseButton>
        </div>
      </li>
    </ul>

    <div v-if="error" data-testid="descartados-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="descartados-reintentar"
                  :loading="cargando" @click="siguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="btn-cargar-mas"
                  :loading="cargando" @click="siguiente">Cargar más</BaseButton>
    </div>

    <GestionesClienteModal :open="!!viendo" :prosp-id="viendo?.prosp_id ?? null"
                           :cliente="viendo?.cliente?.nombre || ''" @close="viendo = null" />
  </section>
</template>
```

- [ ] **Step 5: Correr la prueba y ver que pasa**

Run: `npx vitest run src/components/reportes/__tests__/ReporteDescartados.spec.js`
Expected: PASS, 12 pruebas.

- [ ] **Step 6: Commit**

```bash
git add src/utils/motivosNoCompra.js src/components/reportes/ReporteDescartados.vue src/components/reportes/__tests__/ReporteDescartados.spec.js
git commit -m "feat(crm): pestaña de descartados de Prenecesidad con motivo y observación

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 8: Vista "Reportes", ruta y menú (GenFlow)

**Files:**
- Create: `src/views/prenecesidad/ReportesPrenec.vue`
- Modify: `src/router/index.js`. Agregar la ruta después de `prenec-supervisor`.
- Modify: `src/components/layout/AppSidebar.vue`. Agregar el ítem en el `case 'PRENEC'`.
- Test: `src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`
- Test: `src/components/layout/__tests__/AppSidebar.reportes.spec.js`

**Interfaces:**
- Consumes: `ReporteNuevos` y `ReporteDescartados`, de las tareas 6 y 7. Los dos reciben las props `desde` y `hasta`.
- Produces: la ruta `prenec-reportes` (`/prenec/reportes`) y el ítem de menú "Reportes" 📋.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/components/reportes/ReporteNuevos.vue', () => ({
  default: { name: 'ReporteNuevos', props: ['desde', 'hasta'], template: '<div data-testid="rep-nuevos">{{ desde }}|{{ hasta }}</div>' }
}));
vi.mock('@/components/reportes/ReporteDescartados.vue', () => ({
  default: { name: 'ReporteDescartados', props: ['desde', 'hasta'], template: '<div data-testid="rep-descartados">{{ desde }}|{{ hasta }}</div>' }
}));

import ReportesPrenec from '@/views/prenecesidad/ReportesPrenec.vue';

const hay = (w, id) => w.find(`[data-testid="${id}"]`).exists();

describe('ReportesPrenec', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0)); // 9 de diciembre de 2026, hora local
  });
  afterEach(() => vi.useRealTimers());

  it('arranca en hoy con la pestaña de clientes nuevos', () => {
    const w = mount(ReportesPrenec);
    expect(w.find('h1').text()).toBe('Reportes de Prenecesidad');
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe('2026-12-09|2026-12-09');
    expect(hay(w, 'rep-descartados')).toBe(false);
    expect(w.find('[data-testid="tab-nuevos"]').attributes('aria-selected')).toBe('true');
  });

  it('la pestaña Descartados monta solo los descartados, con el mismo rango', async () => {
    const w = mount(ReportesPrenec);
    await w.find('[data-testid="tab-descartados"]').trigger('click');
    expect(hay(w, 'rep-nuevos')).toBe(false);
    expect(w.find('[data-testid="rep-descartados"]').text()).toBe('2026-12-09|2026-12-09');
  });

  it.each([['preset-7', '2026-12-03'], ['preset-30', '2026-11-10'], ['preset-hoy', '2026-12-09']])('%s pone Desde en %s y Hasta en hoy', async (preset, desde) => {
    const w = mount(ReportesPrenec);
    await w.find(`[data-testid="${preset}"]`).trigger('click');
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe(`${desde}|2026-12-09`);
  });

  it('con Desde mayor que Hasta avisa y no monta ningún reporte', async () => {
    const w = mount(ReportesPrenec);
    await w.find('[data-testid="rango-desde"] input').setValue('2026-12-10');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('La fecha Desde no puede ser mayor que Hasta');
    expect(hay(w, 'rep-nuevos')).toBe(false);
    await w.find('[data-testid="rango-hasta"] input').setValue('2026-12-11');
    await nextTick();
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe('2026-12-10|2026-12-11');
  });

  it('con una fecha vacía pide escoger las dos y no monta ningún reporte', async () => {
    const w = mount(ReportesPrenec);
    await w.find('[data-testid="rango-hasta"] input').setValue('');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('Escoge las fechas Desde y Hasta');
    expect(hay(w, 'rep-nuevos')).toBe(false);
  });
});
```

Crear `src/components/layout/__tests__/AppSidebar.reportes.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { nextTick } from 'vue';
import { describe, it, expect, vi } from 'vitest';

vi.mock('vue-router', () => ({
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ name: 'prenec-panel' })
}));

import { useAuthStore } from '@/stores/useAuthStore';
import AppSidebar from '@/components/layout/AppSidebar.vue';

async function etiquetas(rol) {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  const auth = useAuthStore(pinia);
  auth.rolCodigo = rol;
  auth.areaActual = { area_codigo: 'PRENEC' };
  auth.areasAccesibles = [{ area_codigo: 'PRENEC', area_nombre: 'Prenecesidad' }];
  auth.rutaInicio = vi.fn(() => ({ name: 'inicio' }));
  const w = mount(AppSidebar, { global: { plugins: [pinia] } });
  await nextTick();
  return w.findAll('a').map((a) => a.text().trim());
}

describe('AppSidebar · Reportes de Prenecesidad', () => {
  it.each(['ADMIN_AREA', 'SUPERVISOR', 'GERENTE_GENERAL', 'DIRECTOR_COMERCIAL', 'SUPER_ADMIN'])('%s ve Reportes justo después de Panel supervisor', async (rol) => {
    const e = await etiquetas(rol);
    const i = e.findIndex((t) => t.includes('Panel supervisor'));
    expect(i).toBeGreaterThan(-1);
    expect(e[i + 1]).toContain('Reportes');
    expect(e[i + 1]).toContain('📋');
  });

  it('un asesor no ve Reportes', async () => {
    const e = await etiquetas('ASESOR');
    expect(e.some((t) => t.includes('Reportes'))).toBe(false);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/views/prenecesidad/__tests__/ReportesPrenec.spec.js src/components/layout/__tests__/AppSidebar.reportes.spec.js`

Expected: FAIL. No se puede resolver `ReportesPrenec.vue` y "Reportes" no está en el menú.

- [ ] **Step 3: Escribir la vista**

Crear `src/views/prenecesidad/ReportesPrenec.vue`:

```vue
<script setup>
/**
 * ReportesPrenec.vue — reportes de Prenecesidad para jefes y supervisores (spec 2026-12-09):
 * clientes nuevos y descartados de un rango. Solo está montada la pestaña abierta; al cambiar
 * de pestaña, sus filtros vuelven a empezar y el rango se mantiene.
 */
import { ref, computed } from 'vue';
import { diaLocal } from '@/utils/format';

import BaseInput from '@/components/ui/BaseInput.vue';
import ReporteNuevos from '@/components/reportes/ReporteNuevos.vue';
import ReporteDescartados from '@/components/reportes/ReporteDescartados.vue';

// Mismos atajos que el Panel supervisor, sin el trimestre.
const PRESETS = [
  { label: 'Hoy',     dias: 0,  testid: 'preset-hoy' },
  { label: '7 días',  dias: 6,  testid: 'preset-7' },
  { label: '30 días', dias: 29, testid: 'preset-30' }
];
const PESTANAS = [
  { id: 'nuevos',      label: 'Clientes nuevos' },
  { id: 'descartados', label: 'Descartados' }
];

const hoy = diaLocal();
const desde = ref(hoy);
const hasta = ref(hoy);
const tab = ref('nuevos');

function aplicarPreset(dias) {
  const fin = new Date();
  desde.value = diaLocal(new Date(fin.getTime() - dias * 86400000));
  hasta.value = diaLocal(fin);
}

// Sin las dos fechas, o con el rango al revés, no se consulta.
const aviso = computed(() => {
  if (!desde.value || !hasta.value) return 'Escoge las fechas Desde y Hasta';
  if (desde.value > hasta.value) return 'La fecha Desde no puede ser mayor que Hasta';
  return '';
});
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24">
    <header class="mb-5">
      <h1 class="font-serif text-3xl text-brown-deep mb-3">Reportes de Prenecesidad</h1>
      <div class="flex gap-2 items-end flex-wrap mb-3">
        <BaseInput v-model="desde" type="date" label="Desde" data-testid="rango-desde" />
        <BaseInput v-model="hasta" type="date" label="Hasta" data-testid="rango-hasta" />
      </div>
      <div class="flex items-center gap-2 flex-wrap text-xs">
        <span class="text-text3">Rango rápido:</span>
        <button v-for="p in PRESETS" :key="p.label" type="button" :data-testid="p.testid"
                class="px-3 py-1 rounded-full border border-text3/20 hover:border-gold hover:text-gold transition-colors text-text2 font-semibold"
                @click="aplicarPreset(p.dias)">{{ p.label }}</button>
      </div>
      <p v-if="aviso" data-testid="rango-aviso" role="alert"
         class="mt-3 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">{{ aviso }}</p>
    </header>

    <div class="border-b border-text3/15 flex gap-1 mb-5 overflow-x-auto" role="tablist">
      <button v-for="p in PESTANAS" :key="p.id" type="button" role="tab"
              :data-testid="`tab-${p.id}`" :aria-selected="tab === p.id ? 'true' : 'false'"
              class="px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors whitespace-nowrap"
              :class="tab === p.id ? 'border-gold text-gold' : 'border-transparent text-text3 hover:text-text2'"
              @click="tab = p.id">{{ p.label }}</button>
    </div>

    <template v-if="!aviso">
      <ReporteNuevos v-if="tab === 'nuevos'" :desde="desde" :hasta="hasta" />
      <ReporteDescartados v-else :desde="desde" :hasta="hasta" />
    </template>
  </div>
</template>
```

- [ ] **Step 4: Agregar la ruta**

En `src/router/index.js`, justo después de la ruta `prenec-supervisor`:

```js
  { path: '/prenec/reportes',    name: 'prenec-reportes',  component: () => import('@/views/prenecesidad/ReportesPrenec.vue'),
    meta: { requiereAuth: true, areaCodigo: 'PRENEC', nivelMaximo: 3 } },
```

- [ ] **Step 5: Agregar el ítem del menú**

En `src/components/layout/AppSidebar.vue`, dentro de `case 'PRENEC': return [ … ]`, reemplazar la línea:

```js
      ...(sup ? [{ to: { name: 'prenec-supervisor' }, label: 'Panel supervisor', icon: '👁️' }] : []),
```

por:

```js
      ...(sup ? [
        { to: { name: 'prenec-supervisor' }, label: 'Panel supervisor', icon: '👁️' },
        { to: { name: 'prenec-reportes' },   label: 'Reportes',         icon: '📋' }
      ] : []),
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/views/prenecesidad/__tests__/ReportesPrenec.spec.js src/components/layout/__tests__/AppSidebar.reportes.spec.js src/components/layout/__tests__/AppSidebar.presupuesto.spec.js`
Expected: PASS, todas.

- [ ] **Step 7: Correr toda la suite de GenFlow y el build**

Run: `npx vitest run 2>&1 | tail -8`
Expected: las mismas fallas que había antes de la tarea 4, sin fallas nuevas. El controlador anotó la cifra de base en el ledger.

Run: `npm run build 2>&1 | tail -5`
Expected: el build termina sin errores.

- [ ] **Step 8: Commit**

```bash
git add src/views/prenecesidad/ReportesPrenec.vue src/router/index.js src/components/layout/AppSidebar.vue src/views/prenecesidad/__tests__/ReportesPrenec.spec.js src/components/layout/__tests__/AppSidebar.reportes.spec.js
git commit -m "feat(crm): pantalla Reportes de Prenecesidad para jefes y supervisores

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Después de las tareas (controlador)

1. **Revisión final** de las dos ramas, contra el spec.
2. **Prueba manual con la base real**, opcional y sin escribir nada:
   - No se puede desde aquí, porque no se arranca el backend contra la base compartida.
   - La prueba real la hace el usuario después del deploy: abrir Reportes con un ADMIN_AREA y con un Supervisor.
3. **Publicación**, cada paso con el sí del usuario. No hay migración.
   1. Revisar que `origin/main` del backend sea ancestro de la rama.
   2. Push del backend.
   3. El usuario corre `deploy-mantix`.
   4. Merge de GenFlow a `main`, push, y publicar con `publicar-genflow.sh`.
   5. Comprobar la publicación como siempre, incluido `sw.js`.
