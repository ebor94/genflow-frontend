# Panel del día: asesor en cada tarjeta y contratos del mes — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En `/prenec/panel-dia`, quien ve varios asesores ve el asesor asignado en cada tarjeta y en "Completados hoy", y "Contratos mes" cuenta los contratos del mes del grupo del panel. El asesor sigue viendo sus contratos y su barra de meta.

**Architecture:**
- **Backend:** el servidor del panel (`prospectos.service.panelDia`) agrega `contratos_mes`, contado por una función nueva, `ventas.contratosDeProspectos`, que sigue la regla de `metricasPorAsesor`. También filtra "Completados hoy" por el área, el grupo y el subproceso del panel, y manda el asesor de cada prospecto.
- **GenFlow:** `AgeCard` gana el prop `mostrarAsesor`. `PanelDia` decide por rol qué mostrar y de dónde sale "Contratos mes".

**Tech Stack:**
- Backend (mantix-backend): Express, Sequelize, MySQL; pruebas con jest y modelos simulados.
- GenFlow (crm-frontend): Vue 3 `<script setup>`, Pinia, Tailwind; pruebas con Vitest, happy-dom, `@vue/test-utils` y `@pinia/testing`.

Spec: `docs/superpowers/specs/2026-12-14-panel-dia-asesor-design.md` (GenFlow, commit c9ebed2).

## Global Constraints

- **Dónde va cada tarea:**
  - Tareas 1 y 2: backend, worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-panel-dia`, rama `feat/panel-dia-asesor`.
  - Tareas 3 y 4: GenFlow, worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-panel-dia`, rama `feat/panel-dia-asesor`.
  - No tocar `main` de ningún repo, no hacer push, no correr `server.js` ni `sequelize.sync`, no conectarse a ninguna base de datos.
- **Quién es quién:**
  - Asesor: rol `ASESOR` o `AGENTE_SVC`.
  - Quien ve varios asesores: cualquier otro rol. En GenFlow se lee de `auth.rolCodigo`; un `rolCodigo` nulo cuenta como "ve varios".
- **Texto de la línea del asesor:** "Asesor: Nombre Apellido", con nombre y apellido separados por un espacio y sin espacios sobrantes, o "Sin asesor" si el prospecto no tiene asesor. Clase `text-xs text-text3`, `data-testid="asesor"`.
- **Qué es un contrato:** la misma regla de `metricasPorAsesor`.
  - Cuentan las ventas no anuladas (`venta_anulada = 0`) con `venta_fecha` en el rango.
  - Cuentan también los cierres ganados sin venta: gestiones con estado `estado_es_ganado = 1` y `gest_fecha_hora` entre `desde 00:00:00` y `hasta 23:59:59`, sin una venta que las tenga en `venta_gest_id`. Se cuentan con `COUNT(DISTINCT gest_prosp_id, DATE(gest_fecha_hora))`.
  - No se filtra por `prosp_activo`.
- **Filtro de los contratos:** va sobre el prospecto. `prosp_area_id`, `prosp_grupo_id` y `prosp_subproceso` se aplican cuando llegan, y `prosp_asesor_id` cuando llega `asesorId`. `areaId` y `grupoId` aceptan un id o una lista (`IN`). Los valores van siempre como `replacements`, nunca pegados al SQL.
- **Mes del panel:** el del día del panel (`hoy`, día de Colombia), del día 1 al último día de ese mes.
- **Respuesta del panel:** `{ urgentes, hoy, nuevos, completados_hoy, contratos_mes, fecha }`.
- **Sin cambios en:** rutas, validaciones, tablas, Agenda inteligente y panel de SVC.
- **Commits:**
  - Backend con prefijo `feat(sv):` y GenFlow con `feat(crm):`, en español.
  - Cada commit termina con la línea `Co-Authored-By:` del modelo que lo escribe, con su propio nombre. Por ejemplo, `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

---

### Task 1: `contratosDeProspectos` en el backend

Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-panel-dia`

**Files:**
- Modify: `src/sv/services/ventas.service.js`. Va una función nueva después de `metricasPorAsesor` (línea ~258), y se exporta.
- Test: `tests/ventas.service.test.js`. Va un `describe` nuevo al final del archivo.

**Interfaces:**
- Consumes: `sequelize` y `QueryTypes`, que ya están importados en `ventas.service.js`.
- Produces: `contratosDeProspectos({ desde, hasta, areaId, grupoId, asesorId, subproceso }) → Promise<number>`.
  - `desde` y `hasta` son `'YYYY-MM-DD'`.
  - `areaId` y `grupoId` son un número o una lista de números; los demás filtros son opcionales.
  - Lo exporta `ventas.service.js` y lo usa la Tarea 2.

- [ ] **Step 1: Escribir las pruebas que fallan**

Agregar al final de `tests/ventas.service.test.js`. El archivo ya simula `sequelize.query` y tiene un `beforeEach` con `jest.resetAllMocks()`.

```js
describe('contratosDeProspectos', () => {
  const FILTROS = [
    'p.prosp_area_id IN (:areaId)', 'p.prosp_grupo_id IN (:grupoId)',
    'p.prosp_asesor_id = :asesorId', 'p.prosp_subproceso = :subproceso'
  ];
  const veces = (texto, pedazo) => texto.split(pedazo).length - 1;

  test('cuenta con el filtro del prospecto en las ventas y en los cierres sin venta', async () => {
    M.sequelize.query.mockResolvedValue([{ contratos: '7' }]);
    const r = await ventas.contratosDeProspectos({
      desde: '2026-12-01', hasta: '2026-12-31', areaId: 1, grupoId: 2, asesorId: 9, subproceso: 'nuevo'
    });
    expect(r).toBe(7);
    const [sql, opts] = M.sequelize.query.mock.calls[0];
    expect(opts.replacements).toEqual({
      desde: '2026-12-01', hasta: '2026-12-31', inicio: '2026-12-01 00:00:00', fin: '2026-12-31 23:59:59',
      areaId: 1, grupoId: 2, asesorId: 9, subproceso: 'nuevo'
    });
    for (const f of FILTROS) expect(veces(sql, f)).toBe(2);
  });

  test('sigue la regla de metricasPorAsesor y no mira si el prospecto está activo', async () => {
    M.sequelize.query.mockResolvedValue([{ contratos: 0 }]);
    await ventas.contratosDeProspectos({ desde: '2026-12-01', hasta: '2026-12-31' });
    const [sql, opts] = M.sequelize.query.mock.calls[0];
    expect(sql).toContain('v.venta_anulada = 0 AND v.venta_fecha BETWEEN :desde AND :hasta');
    expect(sql).toContain('e.estado_es_ganado = 1');
    expect(sql).toContain('COUNT(DISTINCT g.gest_prosp_id, DATE(g.gest_fecha_hora))');
    expect(sql).toContain('g.gest_fecha_hora BETWEEN :inicio AND :fin');
    expect(sql).toContain('NOT EXISTS (SELECT 1 FROM sv_crm_ventas v WHERE v.venta_gest_id = g.gest_id)');
    expect(sql).not.toContain('prosp_activo');
    for (const f of FILTROS) expect(sql).not.toContain(f);
    expect(opts.replacements).toEqual({
      desde: '2026-12-01', hasta: '2026-12-31', inicio: '2026-12-01 00:00:00', fin: '2026-12-31 23:59:59'
    });
  });

  test('acepta una lista de áreas o de grupos', async () => {
    M.sequelize.query.mockResolvedValue([{ contratos: '3' }]);
    await ventas.contratosDeProspectos({ desde: '2026-12-01', hasta: '2026-12-31', areaId: [1, 4], grupoId: [2, 5] });
    const opts = M.sequelize.query.mock.calls[0][1];
    expect(opts.replacements.areaId).toEqual([1, 4]);
    expect(opts.replacements.grupoId).toEqual([2, 5]);
  });

  test('sin filas devuelve 0', async () => {
    M.sequelize.query.mockResolvedValue([]);
    expect(await ventas.contratosDeProspectos({ desde: '2026-12-01', hasta: '2026-12-31' })).toBe(0);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/ventas.service.test.js -t contratosDeProspectos`
Expected: FAIL con `ventas.contratosDeProspectos is not a function`.

- [ ] **Step 3: Escribir la función**

En `src/sv/services/ventas.service.js`, justo después del cierre de `metricasPorAsesor` y antes de `module.exports`:

```js
/**
 * Contratos entre dos días (YYYY-MM-DD, ambos incluidos) de los prospectos que pasan el filtro.
 * Misma regla de metricasPorAsesor: ventas activas, más los cierres ganados sin venta (uno por
 * prospecto y día). El filtro va sobre el prospecto de la venta o de la gestión y no mira
 * prosp_activo, igual que el reporte de Ventas. areaId y grupoId aceptan un id o una lista.
 */
async function contratosDeProspectos({ desde, hasta, areaId, grupoId, asesorId, subproceso }) {
  const replacements = { desde, hasta, inicio: `${desde} 00:00:00`, fin: `${hasta} 23:59:59` };
  const filtros = [];
  if (areaId != null)     { filtros.push('p.prosp_area_id IN (:areaId)');     replacements.areaId = areaId; }
  if (grupoId != null)    { filtros.push('p.prosp_grupo_id IN (:grupoId)');   replacements.grupoId = grupoId; }
  if (asesorId != null)   { filtros.push('p.prosp_asesor_id = :asesorId');    replacements.asesorId = asesorId; }
  if (subproceso != null) { filtros.push('p.prosp_subproceso = :subproceso'); replacements.subproceso = subproceso; }
  const delProspecto = filtros.map((f) => `\n         AND ${f}`).join('');
  const [fila] = await sequelize.query(`
    SELECT
      (SELECT COUNT(*)
         FROM sv_crm_ventas v
         JOIN sv_crm_prospectos p ON p.prosp_id = v.venta_prosp_id
        WHERE v.venta_anulada = 0 AND v.venta_fecha BETWEEN :desde AND :hasta${delProspecto})
    + (SELECT COUNT(DISTINCT g.gest_prosp_id, DATE(g.gest_fecha_hora))
         FROM sv_crm_gestiones g
         JOIN sv_cfg_estados_gestion e ON e.estado_id = g.gest_estado_nuevo_id AND e.estado_es_ganado = 1
         JOIN sv_crm_prospectos p ON p.prosp_id = g.gest_prosp_id
        WHERE g.gest_fecha_hora BETWEEN :inicio AND :fin${delProspecto}
          AND NOT EXISTS (SELECT 1 FROM sv_crm_ventas v WHERE v.venta_gest_id = g.gest_id)) AS contratos`, {
    replacements,
    type: QueryTypes.SELECT
  });
  return Number(fila?.contratos || 0);
}
```

Y cambiar el `module.exports` del final por:

```js
module.exports = {
  areaRegistraVentas, errorYaRegistrada, yaRegistrada, registrarAlCerrar,
  listarDeProspecto, obtener, corregir, anular, metricasPorAsesor, contratosDeProspectos
};
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest tests/ventas.service.test.js`
Expected: PASS. Pasan todas, también las que ya estaban.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/ventas.service.js tests/ventas.service.test.js
git commit -m "feat(sv): contratos del mes por filtro del prospecto, con la misma regla del conteo por asesor

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 2: `panelDia` trae `contratos_mes` y filtra "Completados hoy"

Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-panel-dia`

**Files:**
- Modify: `src/sv/services/prospectos.service.js`. Se cambia la función `panelDia` (líneas ~139-200) y se agrega antes de ella la función local `mesDe`.
- Modify: `tests/panelDiaHoy.test.js`. Solo cambia la simulación de `ventas.service` (línea 7).
- Create: `tests/panelDiaContratos.test.js`.

**Interfaces:**
- Consumes: `ventas.contratosDeProspectos({ desde, hasta, areaId, grupoId, asesorId, subproceso }) → Promise<number>`, de la Tarea 1. `prospectos.service.js` ya tiene `const ventas = require('./ventas.service');`.
- Produces:
  - `panelDia(...)` devuelve `{ urgentes, hoy, nuevos, completados_hoy, contratos_mes, fecha }`. `contratos_mes` es un número.
  - Cada gestión de `completados_hoy` trae `prospecto.asesor` (`usr_id`, `usr_nombre`, `usr_apellido`) o `null`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `tests/panelDiaContratos.test.js`:

```js
/** panelDia: contratos del mes del panel y "Completados hoy" del área y grupo del panel (spec 2026-12-14). */
jest.mock('../src/sv/models', () => ({
  sequelize: {}, SvProspecto: { findAll: jest.fn() }, SvGestion: { findAll: jest.fn() },
  SvProspectoProducto: {}, SvProducto: {}, SvPersona: {}, SvUsuario: {}, SvEstado: {},
  SvFuente: {}, SvPunto: {}, SvLista: {}, SvResultado: {}, SvEmpresa: {}
}));
jest.mock('../src/sv/services/ventas.service', () => ({ contratosDeProspectos: jest.fn() }));

const M = require('../src/sv/models');
const ventas = require('../src/sv/services/ventas.service');
const { panelDia } = require('../src/sv/services/prospectos.service');

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers().setSystemTime(new Date('2026-12-01T01:30:00Z')); // 30 de nov, 8:30 p. m. en Colombia
  M.SvProspecto.findAll.mockResolvedValue([]);
  M.SvGestion.findAll.mockResolvedValue([]);
  ventas.contratosDeProspectos.mockResolvedValue(7);
});
afterEach(() => jest.useRealTimers());

const pedidoContratos = () => ventas.contratosDeProspectos.mock.calls[0][0];
const opcionesCompletados = () => M.SvGestion.findAll.mock.calls[0][0];
const prospectoDeCompletados = () => opcionesCompletados().include.find((i) => i.as === 'prospecto');

describe('panelDia: contratos_mes', () => {
  test('cuenta el mes del día de Colombia con el filtro del panel', async () => {
    const r = await panelDia({ scope: { crossArea: true }, areaId: '1', grupoId: '2', subproceso: 'nuevo' });
    expect(pedidoContratos()).toEqual({
      desde: '2026-11-01', hasta: '2026-11-30', areaId: 1, grupoId: 2, subproceso: 'nuevo'
    });
    expect(r.contratos_mes).toBe(7);
    expect(Object.keys(r).sort()).toEqual(['completados_hoy', 'contratos_mes', 'fecha', 'hoy', 'nuevos', 'urgentes']);
  });

  test('con fecha usa el mes de esa fecha, hasta su último día', async () => {
    await panelDia({ scope: { crossArea: true }, fecha: '2028-02-10' });
    expect(pedidoContratos()).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' });
  });

  test('con alcance de supervisor y sin parámetros cuenta su grupo', async () => {
    await panelDia({ scope: { areaId: 1, grupoId: 2 } });
    expect(pedidoContratos()).toEqual({ desde: '2026-11-01', hasta: '2026-11-30', grupoId: 2 });
  });

  test('con alcance de asesor cuenta solo sus prospectos', async () => {
    await panelDia({ scope: { areaId: 1, grupoId: 2, asesorId: 9 }, areaId: '1', grupoId: '2' });
    expect(pedidoContratos()).toEqual({
      desde: '2026-11-01', hasta: '2026-11-30', areaId: 1, grupoId: 2, asesorId: 9
    });
  });
});

describe('panelDia: completados_hoy', () => {
  test('trae solo los prospectos del área, el grupo y el subproceso del panel, con su asesor', async () => {
    await panelDia({ scope: { crossArea: true }, areaId: '1', grupoId: '2', subproceso: 'nuevo' });
    expect(opcionesCompletados().where.gest_asesor_id).toBeUndefined();
    const inc = prospectoDeCompletados();
    expect(inc.where).toEqual({ prosp_area_id: 1, prosp_grupo_id: 2, prosp_subproceso: 'nuevo' });
    expect(inc.required).toBe(true);
    expect(inc.include).toContainEqual({ model: M.SvPersona, as: 'persona' });
    expect(inc.include).toContainEqual({ model: M.SvUsuario, as: 'asesor', attributes: ['usr_id', 'usr_nombre', 'usr_apellido'] });
  });

  test('al asesor le siguen saliendo solo sus gestiones, dentro del área y el grupo del panel', async () => {
    await panelDia({ scope: { areaId: 1, grupoId: 2, asesorId: 9 }, areaId: '1', grupoId: '2' });
    expect(opcionesCompletados().where.gest_asesor_id).toBe(9);
    expect(prospectoDeCompletados().where).toEqual({ prosp_area_id: 1, prosp_grupo_id: 2 });
  });
});
```

En `tests/panelDiaHoy.test.js`, cambiar la línea 7:

```js
jest.mock('../src/sv/services/ventas.service', () => ({}));
```

por:

```js
jest.mock('../src/sv/services/ventas.service', () => ({ contratosDeProspectos: jest.fn(async () => 0) }));
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/panelDiaContratos.test.js`
Expected: FAIL. `contratosDeProspectos` no se llama (`Cannot read properties of undefined`), `include.where` es `undefined` y falta `contratos_mes`.

- [ ] **Step 3: Escribir el cambio**

En `src/sv/services/prospectos.service.js`, reemplazar el comentario `// Panel del día: 4 categorías ejecutadas en paralelo` y toda la función `panelDia` (hasta su `return` y la llave que la cierra) por:

```js
// Primer y último día del mes de un día 'YYYY-MM-DD'.
function mesDe(dia) {
  const [anio, mes] = dia.split('-').map(Number);
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, '0');
  return { desde: `${anio}-${mm}-01`, hasta: `${anio}-${mm}-${String(ultimo).padStart(2, '0')}` };
}

// Panel del día: 4 listas y los contratos del mes, en paralelo
async function panelDia({ scope, fecha, areaId, grupoId, subproceso }) {
  const hoy = aISO(fecha) || hoyISO();
  const { start: diaStart, end: diaEnd } = rangoDia(hoy);
  const baseWhere = buildScopeWhere(scope);
  // Filtro de contexto (área activa) — evita que multi-área mezcle
  if (areaId)     baseWhere.prosp_area_id    = parseInt(areaId);
  if (grupoId)    baseWhere.prosp_grupo_id   = parseInt(grupoId);
  if (subproceso) baseWhere.prosp_subproceso = subproceso;
  const includes = [
    { model: SvPersona, as: 'persona' },
    { model: SvEstado,  as: 'estado' },
    { model: SvUsuario, as: 'asesor', attributes: ['usr_id', 'usr_nombre', 'usr_apellido'] }
  ];
  // "Completados hoy" solo trae gestiones de prospectos del área, el grupo y el subproceso del panel.
  const delPanel = {};
  for (const campo of ['prosp_area_id', 'prosp_grupo_id', 'prosp_subproceso']) {
    if (baseWhere[campo] !== undefined) delPanel[campo] = baseWhere[campo];
  }

  // Subquery: ids de estados FINAL (Contrato firmado, Cerrado, Perdido...). Estos
  // prospectos se excluyen de urgentes/hoy/nuevos porque ya no requieren gestión.
  const estadosNoFinales = literal(`(SELECT estado_id FROM sv_cfg_estados_gestion WHERE estado_es_final = 0)`);

  const [urgentes, hoyItems, nuevos, completadosHoy, contratosMes] = await Promise.all([
    SvProspecto.findAll({
      where: {
        ...baseWhere,
        prosp_prox_gestion_fecha: { [Op.lt]: hoy },
        prosp_estado_id: { [Op.in]: estadosNoFinales }
      },
      include: includes,
      order: [['prosp_prox_gestion_fecha', 'ASC'], ['prosp_prox_gestion_hora', 'ASC']],
      limit: 50
    }),
    SvProspecto.findAll({
      where: {
        ...baseWhere,
        prosp_prox_gestion_fecha: hoy,
        prosp_estado_id: { [Op.in]: estadosNoFinales }
      },
      include: includes,
      order: [['prosp_prox_gestion_hora', 'ASC']],
      limit: 100
    }),
    SvProspecto.findAll({
      where: { ...baseWhere, prosp_estado_id: { [Op.in]: literal(`(SELECT estado_id FROM sv_cfg_estados_gestion WHERE estado_codigo = 'NUEVO')`) } },
      include: includes,
      order: [['prosp_created_at', 'DESC']],
      limit: 50
    }),
    SvGestion.findAll({
      where: {
        ...(scope?.asesorId ? { gest_asesor_id: scope.asesorId } : {}),
        gest_fecha_hora: { [Op.gte]: diaStart, [Op.lte]: diaEnd }
      },
      include: [
        {
          model: SvProspecto, as: 'prospecto', where: delPanel, required: true,
          include: [
            { model: SvPersona, as: 'persona' },
            { model: SvUsuario, as: 'asesor', attributes: ['usr_id', 'usr_nombre', 'usr_apellido'] }
          ]
        },
        { model: SvResultado, as: 'resultado' }
      ],
      order: [['gest_fecha_hora', 'DESC']],
      limit: 50
    }),
    // Contratos del mes con el mismo filtro de las listas (spec 2026-12-14).
    ventas.contratosDeProspectos({
      ...mesDe(hoy),
      areaId:     baseWhere.prosp_area_id,
      grupoId:    baseWhere.prosp_grupo_id,
      asesorId:   baseWhere.prosp_asesor_id,
      subproceso: baseWhere.prosp_subproceso
    })
  ]);

  return { urgentes, hoy: hoyItems, nuevos, completados_hoy: completadosHoy, contratos_mes: contratosMes, fecha: hoy };
}
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest tests/panelDiaContratos.test.js tests/panelDiaHoy.test.js`
Expected: PASS, 7 pruebas.

Luego la suite completa:

Run: `npx jest 2>&1 | tail -8`
Expected: solo fallan las suites que ya fallaban en main antes de este cambio:
- `src/masajes/__tests__/adapters.n8n.test.js`
- `src/masajes/__tests__/adapters.test.js`
- `tests/afiliadoEmpresaAccess.test.js`
- `tests/invitacion.service.test.js`
- `test/grupoIndivII.test.js`

A veces fallan también, por tiempo, `tests/publicEventos.routes.test.js` y `tests/strictRateLimit.test.js`; corridas solas pasan. Si falla otra suite, anotar su nombre y el error en el reporte.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/prospectos.service.js tests/panelDiaContratos.test.js tests/panelDiaHoy.test.js
git commit -m "feat(sv): el panel del día trae los contratos del mes de su filtro y Completados hoy solo del área y grupo del panel, con el asesor

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 3: línea del asesor en `AgeCard`

Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-panel-dia`

**Files:**
- Modify: `src/utils/nombres.js`. Va la función nueva `etiquetaAsesor`.
- Modify: `src/utils/__tests__/nombres.spec.js`.
- Modify: `src/components/common/AgeCard.vue`.
- Create: `src/components/common/__tests__/AgeCard.asesor.spec.js`.

**Interfaces:**
- Produces:
  - `etiquetaAsesor(asesor) → string`, en `@/utils/nombres`. `asesor` es `{ usr_nombre, usr_apellido }`, `null` o `undefined`. Devuelve `"Asesor: Nombre Apellido"` o `"Sin asesor"`.
  - `AgeCard` tiene el prop `mostrarAsesor` (Boolean, por omisión `false`). Encendido, muestra `etiquetaAsesor(prospecto.asesor)` en un elemento con `data-testid="asesor"`.
  - La Tarea 4 usa las dos.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `src/utils/__tests__/nombres.spec.js`, cambiar el import:

```js
import { separarNombre, etiquetaAsesor } from '@/utils/nombres';
```

y agregar al final:

```js
describe('etiquetaAsesor', () => {
  it.each([
    [{ usr_nombre: 'Ana', usr_apellido: 'Ruiz' }, 'Asesor: Ana Ruiz'],
    [{ usr_nombre: 'Ana', usr_apellido: null }, 'Asesor: Ana'],
    [{ usr_nombre: '  Ana ', usr_apellido: ' Ruiz  ' }, 'Asesor: Ana Ruiz'],
    [{ usr_nombre: 'Ana  María', usr_apellido: '' }, 'Asesor: Ana María'],
    [{ usr_nombre: '', usr_apellido: '' }, 'Sin asesor'],
    [null, 'Sin asesor'],
    [undefined, 'Sin asesor']
  ])('%p', (asesor, esperado) => {
    expect(etiquetaAsesor(asesor)).toBe(esperado);
  });
});
```

Crear `src/components/common/__tests__/AgeCard.asesor.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi } from 'vitest';
import AgeCard from '@/components/common/AgeCard.vue';

const ANA = { usr_id: 4, usr_nombre: 'Ana', usr_apellido: 'Ruiz' };
const PROSPECTO = { prosp_id: 1, prosp_prox_gestion_fecha: '2026-12-14', persona: { persona_nombre: 'LUIS', persona_telefono_principal: '3001234567' } };

function montar(prospecto, extra = {}) {
  return mount(AgeCard, {
    props: { prospecto: { ...PROSPECTO, ...prospecto }, ...extra },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })] }
  });
}
const linea = (w) => w.find('[data-testid="asesor"]');

describe('AgeCard: asesor asignado', () => {
  it('con mostrarAsesor dice el asesor del prospecto', () => {
    const l = linea(montar({ asesor: ANA }, { mostrarAsesor: true }));
    expect(l.text()).toBe('Asesor: Ana Ruiz');
    expect(l.classes()).toEqual(expect.arrayContaining(['text-xs', 'text-text3']));
  });

  it('sin asesor dice Sin asesor', () => {
    expect(linea(montar({ asesor: null }, { mostrarAsesor: true })).text()).toBe('Sin asesor');
  });

  it('por omisión no muestra la línea (agenda, SVC)', () => {
    expect(linea(montar({ asesor: ANA })).exists()).toBe(false);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/utils/__tests__/nombres.spec.js src/components/common/__tests__/AgeCard.asesor.spec.js`
Expected: FAIL. `etiquetaAsesor` no existe (`is not a function`) y no aparece el elemento `[data-testid="asesor"]`.

- [ ] **Step 3: Escribir el cambio**

Agregar al final de `src/utils/nombres.js`:

```js
/** Línea del asesor asignado en el panel del día: "Asesor: Nombre Apellido" o "Sin asesor". */
export function etiquetaAsesor(asesor) {
  const nombre = [asesor?.usr_nombre, asesor?.usr_apellido].join(' ').trim().replace(/\s+/g, ' ');
  return nombre ? `Asesor: ${nombre}` : 'Sin asesor';
}
```

En `src/components/common/AgeCard.vue`:

1. Después de `import IconoWhatsapp from './IconoWhatsapp.vue';`, agregar:

```js
import { etiquetaAsesor } from '@/utils/nombres';
```

2. Reemplazar `defineProps` por:

```js
const props = defineProps({
  prospecto: { type: Object, required: true },
  // Solo el panel del día lo activa; la agenda y SVC no muestran WhatsApp.
  whatsapp: { type: Boolean, default: false },
  // Solo el panel del día lo activa, para quien ve varios asesores.
  mostrarAsesor: { type: Boolean, default: false }
});
```

3. En el template, dentro de `<div class="flex-1 min-w-0">` y justo después del `<div class="text-xs text-text3 flex items-center gap-2 mt-0.5">…</div>` (el del teléfono y el `StatusPill`), agregar:

```html
      <div v-if="mostrarAsesor" data-testid="asesor" class="text-xs text-text3 mt-0.5 truncate">
        {{ etiquetaAsesor(prospecto.asesor) }}
      </div>
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/utils/__tests__/nombres.spec.js src/components/common/__tests__/AgeCard.asesor.spec.js src/components/common/__tests__/AgeCard.whatsapp.spec.js`
Expected: PASS. Pasan todas, también las de WhatsApp que ya estaban.

- [ ] **Step 5: Commit**

```bash
git add src/utils/nombres.js src/utils/__tests__/nombres.spec.js src/components/common/AgeCard.vue src/components/common/__tests__/AgeCard.asesor.spec.js
git commit -m "feat(crm): la tarjeta de agenda puede mostrar el asesor asignado del prospecto

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 4: `PanelDia` muestra el asesor y los contratos del panel según el rol

Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-panel-dia`

**Files:**
- Modify: `src/views/prenecesidad/PanelDia.vue`.
- Modify: `src/stores/useProspectosStore.js:12`, el valor inicial de `panelDia`.
- Create: `src/views/prenecesidad/__tests__/PanelDia.asesor.spec.js`.

**Interfaces:**
- Consumes:
  - `etiquetaAsesor(asesor)` de `@/utils/nombres` y el prop `mostrarAsesor` de `AgeCard`, de la Tarea 3.
  - `store.panelDia.contratos_mes`, un número que manda el backend de la Tarea 2; puede faltar si el servidor no está actualizado.
  - `auth.rolCodigo`, del store `svAuth`, que se lee de `usuario.rol.rol_codigo`.
- Produces: nada que usen otras tareas.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `src/views/prenecesidad/__tests__/PanelDia.asesor.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { asesor: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import PanelDia from '@/views/prenecesidad/PanelDia.vue';
import AgeCard from '@/components/common/AgeCard.vue';
import MetaBar from '@/components/common/MetaBar.vue';

enableAutoUnmount(afterEach);

const ANA = { usr_id: 4, usr_nombre: 'Ana', usr_apellido: 'Ruiz' };
const prosp = (id, asesor = ANA) => ({ prosp_id: id, asesor, persona: { persona_nombre: 'LUIS', persona_telefono_principal: '3001234567' } });
const completado = (id, asesor) => ({
  gest_id: id, gest_fecha_hora: '2026-12-14T10:00:00',
  prospecto: { prosp_id: 20 + id, asesor, persona: { persona_nombre: 'LUIS', persona_telefono_principal: '6075712345' } },
  resultado: { resultado_nombre: 'Interesado' }
});
const PANEL = {
  urgentes: [prosp(11)], hoy: [prosp(12, null)], nuevos: [prosp(13)],
  completados_hoy: [completado(1, ANA), completado(2, null)], contratos_mes: 7, fecha: null
};

beforeEach(() => {
  reportesApi.asesor.mockReset();
  reportesApi.asesor.mockResolvedValue({ data: { totales: { contratos: 3 }, meta: { meta_contratos: 10 } } });
});

async function montar(rol, panel = {}) {
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: {
      svAuth: { usuario: { usr_id: 9, usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS', rol: { rol_codigo: rol } } },
      svProspectos: { panelDia: { ...PANEL, ...panel } }
    }
  });
  const w = mount(PanelDia, {
    global: { plugins: [pinia], stubs: { AgeCard: true, MetaBar: true, RegistrarGestion: true, NuevoProspecto: true, EmptyState: true } }
  });
  await flushPromises();
  return w;
}
const contratos = (w) => w.find('[data-testid="contratos-mes"]').text();

describe.each(['SUPERVISOR', 'SUPER_ADMIN'])('PanelDia como %s', (rol) => {
  it('las tarjetas de Urgentes, Para hoy y Nuevos muestran el asesor', async () => {
    const tarjetas = (await montar(rol)).findAllComponents(AgeCard);
    expect(tarjetas).toHaveLength(3);
    for (const t of tarjetas) expect(t.props('mostrarAsesor')).toBe(true);
  });

  it('Completados hoy dice el asesor de cada prospecto', async () => {
    const lineas = (await montar(rol)).findAll('[data-testid="asesor"]').map((l) => l.text());
    expect(lineas).toEqual(['Asesor: Ana Ruiz', 'Sin asesor']);
  });

  it('Contratos mes sale del panel, sin reporte personal ni barra de meta', async () => {
    const w = await montar(rol);
    expect(contratos(w)).toBe('7');
    expect(reportesApi.asesor).not.toHaveBeenCalled();
    expect(w.findComponent(MetaBar).exists()).toBe(false);
  });

  it('si el servidor no manda contratos_mes muestra 0', async () => {
    expect(contratos(await montar(rol, { contratos_mes: undefined }))).toBe('0');
  });
});

describe.each(['ASESOR', 'AGENTE_SVC'])('PanelDia como %s', (rol) => {
  it('no muestra la línea del asesor', async () => {
    const w = await montar(rol);
    for (const t of w.findAllComponents(AgeCard)) expect(t.props('mostrarAsesor')).toBe(false);
    expect(w.find('[data-testid="asesor"]').exists()).toBe(false);
  });

  it('Contratos mes y la barra de meta salen de su reporte', async () => {
    const w = await montar(rol);
    expect(reportesApi.asesor).toHaveBeenCalledWith(9, { mes: expect.any(Number), anio: expect.any(Number) });
    expect(contratos(w)).toBe('3');
    const barra = w.findComponent(MetaBar);
    expect(barra.props('actual')).toBe(3);
    expect(barra.props('meta')).toBe(10);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/views/prenecesidad/__tests__/PanelDia.asesor.spec.js`
Expected: FAIL. No existe `[data-testid="contratos-mes"]`, `mostrarAsesor` es `false` para el supervisor y no hay líneas del asesor.

- [ ] **Step 3: Escribir el cambio**

En `src/stores/useProspectosStore.js`, cambiar la línea 12 por:

```js
  const panelDia = ref({ urgentes: [], hoy: [], nuevos: [], completados_hoy: [], contratos_mes: 0, fecha: null });
```

En `src/views/prenecesidad/PanelDia.vue`:

1. Después de `import { AREAS, GRUPOS } from '@/utils/areasIds';`, agregar:

```js
import { etiquetaAsesor } from '@/utils/nombres';
```

2. Después de `const prospectoActivo = ref(null);`, agregar:

```js
// El asesor y el agente SVC solo ven lo suyo; los demás roles ven a varios asesores.
const ROLES_SOLO_LO_SUYO = ['ASESOR', 'AGENTE_SVC'];
const veVarios = computed(() => !ROLES_SOLO_LO_SUYO.includes(auth.rolCodigo));
// Quien ve varios: contratos del mes del panel. El asesor: los de su reporte personal.
const contratosMes = computed(() => (veVarios.value
  ? store.panelDia.contratos_mes ?? 0
  : meta.value?.totales?.contratos ?? 0));
```

3. En `cargar()`, cambiar `if (auth.usuario?.usr_id) {` por:

```js
    if (!veVarios.value && auth.usuario?.usr_id) {
```

4. En el template, cambiar la tarjeta de "Contratos mes":

```html
          <div class="text-2xl font-serif text-cream">{{ meta?.totales?.contratos ?? 0 }}</div>
```

por:

```html
          <div class="text-2xl font-serif text-cream" data-testid="contratos-mes">{{ contratosMes }}</div>
```

5. Cambiar `<div v-if="meta?.meta" class="mt-4">` por:

```html
      <div v-if="!veVarios && meta?.meta" class="mt-4">
```

6. Agregar `:mostrar-asesor="veVarios"` a las tres `AgeCard`. Quedan así:

```html
        <AgeCard v-for="p in store.panelDia.urgentes" :key="p.prosp_id"
                 :prospecto="p" whatsapp :mostrar-asesor="veVarios" @abrir="abrirFicha" @llamar="abrirFicha(p)" />
```

```html
        <AgeCard v-for="p in store.panelDia.hoy" :key="p.prosp_id" :prospecto="p" whatsapp :mostrar-asesor="veVarios" @abrir="abrirFicha" />
```

```html
        <AgeCard v-for="p in store.panelDia.nuevos" :key="p.prosp_id" :prospecto="p" whatsapp :mostrar-asesor="veVarios" @abrir="abrirFicha" />
```

7. En "Completados hoy", justo después de:

```html
            <div class="text-xs text-text3">{{ g.resultado?.resultado_nombre || 'Gestión registrada' }}</div>
```

agregar:

```html
            <div v-if="veVarios" data-testid="asesor" class="text-xs text-text3">{{ etiquetaAsesor(g.prospecto?.asesor) }}</div>
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/views/prenecesidad/__tests__/PanelDia.asesor.spec.js src/views/prenecesidad/__tests__/PanelDia.whatsapp.spec.js`
Expected: PASS. Pasan todas, también las de WhatsApp que ya estaban.

Luego la suite completa y el build:

Run: `npx vitest run 2>&1 | tail -5`
Expected: todas pasan.

Run: `npm run build 2>&1 | tail -3`
Expected: termina sin errores (`✓ built in …`).

- [ ] **Step 5: Commit**

```bash
git add src/views/prenecesidad/PanelDia.vue src/stores/useProspectosStore.js src/views/prenecesidad/__tests__/PanelDia.asesor.spec.js
git commit -m "feat(crm): en el panel del día, quien ve varios asesores ve el asesor de cada tarjeta y los contratos del mes del panel

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```
