# Cantidad de registros por día en las agendas — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En `/agenda` y `/prenec/agenda` cada día del calendario muestra su cantidad de registros y el encabezado del día dice cuántos hay, contando en las dos agendas solo clientes pendientes (estado no final).

**Architecture:** En el backend, un ayudante `estadosNoFinales()` da la subconsulta de estados no finales; `agenda.service.listarDia/listarMes` la exigen a los prospectos y la lista de prospectos acepta `solo_pendientes`. En GenFlow, `MiniCalendar` gana la prop `conCantidad` (número en lugar del punto), y las dos vistas de agenda la activan y muestran el total en el encabezado.

**Tech Stack:** Backend Express + Sequelize (MySQL) + Joi, pruebas jest. GenFlow Vue 3 `<script setup>` + Pinia + Tailwind + dayjs, pruebas Vitest + @vue/test-utils + @pinia/testing.

Spec: `docs/superpowers/specs/2026-12-22-agenda-cantidad-design.md` (GenFlow, commit 67a4e84).

## Global Constraints

- **Worktrees y ramas:** backend `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-agenda-cantidad` (rama `feat/agenda-cantidad` desde origin/main f3700b3); GenFlow `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-agenda-cantidad` (rama `feat/agenda-cantidad`, base main d7c6327). `node_modules` es un enlace: no correr `npm install`. No push, no tocar `main`, no cambiar de rama.
- **Nunca** arrancar `server.js`, ni `sequelize.sync`, ni conectarse a ninguna base. Las pruebas simulan los modelos.
- **"Pendiente"** = `prosp_estado_id IN (SELECT estado_id FROM sv_cfg_estados_gestion WHERE estado_es_final = 0)`, la misma regla de `prospectos.agendaMes` y `applyFiltroRapido`. `prosp_activo = 1` y el alcance del usuario no cambian.
- Los **eventos manuales** de `/agenda` no cambian: se cuentan y listan como hoy.
- **Fuera de alcance:** `listarSemana` / `AgendaSeguimientoView`, el calendario de Fidelización (`CalendarioFideliz.vue`, no activa `conCantidad`), las demás pantallas que usan la lista de prospectos, el límite de 50 de la lista del día.
- **Textos exactos:** "N registros", "1 registro", "99+", "Se muestran X de Y". El formato de la fecha del encabezado no cambia.
- **data-testid nuevos:** `dia-cantidad` (MiniCalendar), `dia-total` (encabezado de las dos vistas), `dia-mostrando` (AgendaInteligente).
- **Colores del número:** rojo `text-danger` si `vencidas > 0`; si no, el `color` del día como estilo en línea; si no trae color, `text-gold`.
- **Estilo:** backend y GenFlow con punto y coma. Comentarios en español.
- **Commits:** mensaje en español con el prefijo del plan, terminado en `Co-Authored-By:` del modelo que hace el commit (Haiku: `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`).
- **Suite completa del backend:** `npx jest --testPathIgnorePatterns=/node_modules/ '--testPathIgnorePatterns=\.int\.test\.js$' --testPathIgnorePatterns=src/trk/__tests__/servidor.test.js`. Pasar los tres patrones: el de línea de comandos reemplaza al de package.json, y sin `\.int\.test\.js$` corren las pruebas de integración. Fallas de base (no son regresiones; no tocarlas): `src/masajes/__tests__/adapters.n8n.test.js`, `src/masajes/__tests__/adapters.test.js`, `tests/afiliadoEmpresaAccess.test.js`, `tests/invitacion.service.test.js`, `test/grupoIndivII.test.js`; intermitentes `tests/publicEventos.routes.test.js` y `tests/strictRateLimit.test.js`. Nunca correr `src/trk/__tests__/servidor.test.js`.

---

## Tarea 1 (backend): `/agenda` cuenta y lista solo prospectos pendientes

**Files:**
- Create: `src/sv/utils/estadosNoFinales.js`
- Modify: `src/sv/services/agenda.service.js` (comentario de arriba, `listarDia`, `listarMes`)
- Test: `tests/agendaPendientes.service.test.js` (nuevo)

**Interfaces:**
- Produces: `require('../utils/estadosNoFinales').estadosNoFinales() → literal('(SELECT estado_id FROM sv_cfg_estados_gestion WHERE estado_es_final = 0)')` (un `literal` de Sequelize nuevo en cada llamada). La Tarea 2 lo usa.
- Produces: `listarDia` y `listarMes` con la misma forma de respuesta que hoy.

- [ ] **Step 1: Prueba que falla**

Crear `tests/agendaPendientes.service.test.js`:

```js
/**
 * Las agendas cuentan y listan solo prospectos pendientes (spec 2026-12-22).
 * Modelos simulados: nunca toca la base.
 */
const util = require('util');
const { Op } = require('sequelize');

const mockEv    = { findAll: jest.fn() };
const mockAsis  = { findAll: jest.fn() };
const mockProsp = { findAll: jest.fn() };
const mockUsr   = { findAll: jest.fn(), findByPk: jest.fn() };
const mockEstado = {}, mockPersona = {}, mockEmpresa = {};

jest.mock('../src/sv/models', () => ({
  SvEventoAgenda: mockEv, SvEventoAsistente: mockAsis,
  SvProspecto: mockProsp, SvUsuario: mockUsr,
  SvEstado: mockEstado, SvPersona: mockPersona, SvEmpresa: mockEmpresa
}));
jest.mock('../src/sv/utils/acceso', () => ({
  grupoIdsAccesibles: jest.fn(() => [3, 4]),
  usuariosAccesibles: jest.fn()
}));

const svc = require('../src/sv/services/agenda.service');
const acceso = require('../src/sv/utils/acceso');
const { estadosNoFinales } = require('../src/sv/utils/estadosNoFinales');

const SQL_NO_FINALES = '(SELECT estado_id FROM sv_cfg_estados_gestion WHERE estado_es_final = 0)';
const asesor = { usr_id: 10, rol: { rol_codigo: 'ASESOR' } };
const jefe = { usr_id: 20, rol: { rol_codigo: 'COORDINADOR_PREVISION' } };

beforeEach(() => {
  jest.clearAllMocks();
  acceso.usuariosAccesibles.mockResolvedValue([10, 11]);
  mockAsis.findAll.mockResolvedValue([]);
  mockUsr.findAll.mockResolvedValue([{ usr_id: 10 }, { usr_id: 11 }]);
  mockProsp.findAll.mockResolvedValue([]);
  mockEv.findAll.mockResolvedValue([]);
});

describe('estadosNoFinales', () => {
  test('es la subconsulta de los estados que no son finales', () => {
    expect(estadosNoFinales().val).toBe(SQL_NO_FINALES);
  });
});

describe('agenda: solo prospectos pendientes', () => {
  test('listarDia pide los prospectos del día con estado no final', async () => {
    await svc.listarDia({ fecha: '2026-12-22', actor: asesor });
    const { where } = mockProsp.findAll.mock.calls[0][0];
    expect(where).toMatchObject({ prosp_prox_gestion_fecha: '2026-12-22', prosp_activo: 1, prosp_asesor_id: 10 });
    expect(where.prosp_estado_id[Op.in].val).toBe(SQL_NO_FINALES);
  });

  test('listarDia de un supervisor: sus grupos y también solo pendientes', async () => {
    await svc.listarDia({ fecha: '2026-12-22', actor: jefe });
    const { where } = mockProsp.findAll.mock.calls[0][0];
    expect(where.prosp_grupo_id).toEqual({ [Op.in]: [3, 4] });
    expect(where.prosp_estado_id[Op.in].val).toBe(SQL_NO_FINALES);
  });

  test('listarMes cuenta los prospectos del mes con estado no final', async () => {
    await svc.listarMes({ anio: 2026, mes: 12, actor: asesor });
    const { where } = mockProsp.findAll.mock.calls[0][0];
    expect(where).toMatchObject({ prosp_activo: 1, prosp_asesor_id: 10 });
    expect(where.prosp_prox_gestion_fecha).toEqual({ [Op.between]: ['2026-12-01', '2026-12-31'] });
    expect(where.prosp_estado_id[Op.in].val).toBe(SQL_NO_FINALES);
  });

  test('listarMes devuelve el mismo agregado por día que antes', async () => {
    mockProsp.findAll.mockResolvedValue([{ fecha: '2026-12-22', total: '2' }]);
    const r = await svc.listarMes({ anio: 2026, mes: 12, actor: asesor });
    expect(r['2026-12-22']).toEqual({ gestiones: 2, eventos: 0, total: 2 });
  });

  test('los eventos no llevan la condición de estado', async () => {
    await svc.listarDia({ fecha: '2026-12-22', actor: asesor });
    await svc.listarMes({ anio: 2026, mes: 12, actor: asesor });
    expect(mockEv.findAll).toHaveBeenCalled();
    const consultasEventos = util.inspect(mockEv.findAll.mock.calls, { depth: 12 });
    expect(consultasEventos).not.toMatch(/estado_es_final|prosp_estado_id/);
  });
});
```

- [ ] **Step 2: Ver que falla**

Run: `npx jest tests/agendaPendientes.service.test.js`
Expected: FAIL — `Cannot find module '../src/sv/utils/estadosNoFinales'`.

- [ ] **Step 3: Implementar — ayudante**

Crear `src/sv/utils/estadosNoFinales.js`:

```js
/**
 * sv/utils/estadosNoFinales.js
 * Subconsulta de los estados de gestión que no son finales: los clientes que
 * aún requieren gestión. Las agendas cuentan y listan solo esos (spec 2026-12-22).
 * Uso: { prosp_estado_id: { [Op.in]: estadosNoFinales() } }
 */
const { literal } = require('sequelize');

function estadosNoFinales() {
  return literal('(SELECT estado_id FROM sv_cfg_estados_gestion WHERE estado_es_final = 0)');
}

module.exports = { estadosNoFinales };
```

- [ ] **Step 4: Implementar — agenda.service**

En `src/sv/services/agenda.service.js`:

1. En el comentario de arriba, la línea
```
 *       - Prospectos con prosp_prox_gestion_fecha = fecha
```
pasa a
```
 *       - Prospectos pendientes (estado no final, spec 2026-12-22) con prosp_prox_gestion_fecha = fecha
```
y, después de la línea ` *     Cuenta un evento cada día que cae dentro del rango.`, agregar:
```
 *     Solo cuenta prospectos pendientes, igual que listarDia.
```

2. Después de `const { grupoIdsAccesibles, usuariosAccesibles } = require('../utils/acceso');` agregar:
```js
const { estadosNoFinales } = require('../utils/estadosNoFinales');
```

3. En `listarDia`, el `whereProsp` queda:
```js
  const whereProsp = {
    prosp_prox_gestion_fecha: dia,
    prosp_activo: 1,
    // Solo clientes que aún requieren gestión (spec 2026-12-22)
    prosp_estado_id: { [Op.in]: estadosNoFinales() }
  };
```

4. En `listarMes`, el `whereProsp` queda:
```js
  const whereProsp = {
    prosp_prox_gestion_fecha: { [Op.between]: [inicio, fin] },
    prosp_activo: 1,
    // Solo clientes que aún requieren gestión (spec 2026-12-22)
    prosp_estado_id: { [Op.in]: estadosNoFinales() }
  };
```

`listarSemana` y `listarEventosDia` no se tocan.

- [ ] **Step 5: Ver que pasan**

Run: `npx jest tests/agendaPendientes.service.test.js tests/agendaSemana.service.test.js tests/eventosMulti.routes.test.js`
Expected: PASS, las 3 suites.

- [ ] **Step 6: Commit**

```bash
git add src/sv/utils/estadosNoFinales.js src/sv/services/agenda.service.js tests/agendaPendientes.service.test.js
git commit -m "feat(sv): la agenda unificada cuenta y lista solo clientes pendientes

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 2 (backend): filtro `solo_pendientes` en la lista de prospectos

**Files:**
- Modify: `src/sv/validations/crm.validation.js` (esquema `prospectos.list`)
- Modify: `src/sv/services/prospectos.service.js` (función `list`)
- Test: `tests/prospectosSoloPendientes.test.js` (nuevo)

**Interfaces:**
- Consumes: `estadosNoFinales()` de `src/sv/utils/estadosNoFinales.js` (Tarea 1).
- Produces: `GET /prospectos?solo_pendientes=true&…` → la misma respuesta `{ items, total, page, limit }`, solo con clientes de estado no final. Sin el parámetro, igual que hoy.

- [ ] **Step 1: Prueba que falla**

Crear `tests/prospectosSoloPendientes.test.js`:

```js
/**
 * Filtro solo_pendientes de la lista de prospectos: lo usa la agenda de
 * Prenecesidad (spec 2026-12-22). Modelos simulados: nunca toca la base.
 */
jest.mock('../src/sv/models', () => ({
  sequelize: { transaction: jest.fn() },
  SvProspecto: { findAndCountAll: jest.fn() },
  SvProspectoProducto: {}, SvProducto: {}, SvPersona: {}, SvUsuario: {}, SvEstado: {},
  SvFuente: {}, SvPunto: {}, SvLista: {}, SvGestion: {}, SvResultado: {}, SvEmpresa: {},
  SvArea: {}, SvCambioDato: {}
}));
jest.mock('../src/sv/services/ventas.service', () => ({}));

const { Op } = require('sequelize');
const { SvProspecto } = require('../src/sv/models');
const { prospectos: v } = require('../src/sv/validations/crm.validation');
const svc = require('../src/sv/services/prospectos.service');

const SQL_NO_FINALES = '(SELECT estado_id FROM sv_cfg_estados_gestion WHERE estado_es_final = 0)';
const whereDe = () => SvProspecto.findAndCountAll.mock.calls[0][0].where;

beforeEach(() => {
  jest.clearAllMocks();
  SvProspecto.findAndCountAll.mockResolvedValue({ rows: [], count: 0 });
});

describe('esquema de la lista', () => {
  test('acepta solo_pendientes y lo convierte a booleano', () => {
    expect(v.list.validate({ solo_pendientes: 'true' }).value.solo_pendientes).toBe(true);
    expect(v.list.validate({ solo_pendientes: 'false' }).value.solo_pendientes).toBe(false);
    expect(v.list.validate({ solo_pendientes: 'quizas' }).error).toBeTruthy();
  });
});

describe('list con solo_pendientes', () => {
  test('agrega la condición de estados no finales en Op.and', async () => {
    const r = await svc.list({ scope: {}, filtros: { solo_pendientes: true, prox_gestion_fecha: '2026-12-22' } });
    const where = whereDe();
    expect(where.prosp_prox_gestion_fecha).toBe('2026-12-22');
    expect(where[Op.and]).toHaveLength(1);
    expect(where[Op.and][0].prosp_estado_id[Op.in].val).toBe(SQL_NO_FINALES);
    expect(r).toEqual({ items: [], total: 0, page: 1, limit: 20 });
  });

  test('también con el texto "true"', async () => {
    await svc.list({ scope: {}, filtros: { solo_pendientes: 'true' } });
    expect(whereDe()[Op.and][0].prosp_estado_id[Op.in].val).toBe(SQL_NO_FINALES);
  });

  test('no pisa otro filtro de estado', async () => {
    await svc.list({ scope: {}, filtros: { solo_pendientes: true, estado_id: 7 } });
    const where = whereDe();
    expect(where.prosp_estado_id).toBe(7);
    expect(where[Op.and][0].prosp_estado_id[Op.in].val).toBe(SQL_NO_FINALES);
  });

  test.each([[{}], [{ solo_pendientes: false }], [{ solo_pendientes: 'false' }]])('sin el filtro (%p) la lista no cambia', async (filtros) => {
    await svc.list({ scope: {}, filtros });
    expect(whereDe()[Op.and]).toBeUndefined();
    expect(whereDe().prosp_estado_id).toBeUndefined();
  });
});
```

- [ ] **Step 2: Ver que falla**

Run: `npx jest tests/prospectosSoloPendientes.test.js`
Expected: FAIL — el esquema rechaza `solo_pendientes` (`"solo_pendientes" is not allowed`) y `where[Op.and]` es `undefined`.

- [ ] **Step 3: Implementar — validación**

En `src/sv/validations/crm.validation.js`, esquema `prospectos.list`, después de la línea
```js
    prox_gestion_mes:   Joi.string().pattern(/^\d{4}-\d{2}$/)
```
agregar (con la coma que falta en la línea anterior):
```js
    prox_gestion_mes:   Joi.string().pattern(/^\d{4}-\d{2}$/),
    // Solo clientes que aún requieren gestión: la agenda de Prenecesidad (spec 2026-12-22)
    solo_pendientes:    Joi.boolean()
```

- [ ] **Step 4: Implementar — servicio**

En `src/sv/services/prospectos.service.js`:

1. Después de `const { ESTADO_DESCARTADO } = require('../utils/motivosNoCompra');` agregar:
```js
const { estadosNoFinales } = require('../utils/estadosNoFinales');
```

2. En `list`, justo después de la línea `if (filtros.filtro_rapido) applyFiltroRapido(where, filtros.filtro_rapido);`, agregar:
```js
  // Solo clientes que aún requieren gestión (spec 2026-12-22): lo pide la agenda de
  // Prenecesidad para listar lo mismo que cuenta su calendario. Va en Op.and para no
  // pisar otro filtro de estado.
  if (filtros.solo_pendientes === true || filtros.solo_pendientes === 'true') {
    where[Op.and] = [...(where[Op.and] || []), { prosp_estado_id: { [Op.in]: estadosNoFinales() } }];
  }
```

`agendaMes` y `applyFiltroRapido` no se tocan.

- [ ] **Step 5: Ver que pasan**

Run: `npx jest tests/prospectosSoloPendientes.test.js tests/agendaPendientes.service.test.js tests/agendaMesArea.routes.test.js`
Expected: PASS, las 3 suites.

- [ ] **Step 6: Suite completa del backend**

Run: `npx jest --testPathIgnorePatterns=/node_modules/ '--testPathIgnorePatterns=\.int\.test\.js$' --testPathIgnorePatterns=src/trk/__tests__/servidor.test.js 2>&1 | tail -40`
Expected: solo fallan las suites de base de las restricciones globales (y, a veces, las intermitentes). Ninguna `*.int.test.js` en la salida. Cualquier otra que falle se corre sola; si sigue fallando, se reporta sin tocar código ajeno.

- [ ] **Step 7: Commit**

```bash
git add src/sv/validations/crm.validation.js src/sv/services/prospectos.service.js tests/prospectosSoloPendientes.test.js
git commit -m "feat(sv): la lista de prospectos acepta solo_pendientes para la agenda de Prenecesidad

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 3 (GenFlow): el calendario puede mostrar la cantidad del día

**Files:**
- Modify: `src/utils/format.js` (función nueva `textoRegistros`)
- Modify: `src/components/common/MiniCalendar.vue`
- Test: `src/utils/__tests__/format.registros.spec.js` (nuevo), `src/components/common/__tests__/MiniCalendar.spec.js` (nuevo)

**Interfaces:**
- Produces: `textoRegistros(n: number) → string` en `@/utils/format`: `"1 registro"` si n es 1, `"N registros"` si no. Las Tareas 4 y 5 lo usan.
- Produces: `<MiniCalendar con-cantidad :eventos="[{ fecha, total, vencidas?, color? }]">`: con `conCantidad` el día con `total > 0` muestra `<span data-testid="dia-cantidad">` en lugar del punto. Sin la prop, igual que hoy.

- [ ] **Step 1: Pruebas que fallan**

Crear `src/utils/__tests__/format.registros.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import { textoRegistros } from '@/utils/format';

describe('textoRegistros', () => {
  it.each([[1, '1 registro'], [0, '0 registros'], [2, '2 registros'], [63, '63 registros']])('%i → %s', (n, texto) => {
    expect(textoRegistros(n)).toBe(texto);
  });
});
```

Crear `src/components/common/__tests__/MiniCalendar.spec.js`:

```js
import { mount, enableAutoUnmount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MiniCalendar from '@/components/common/MiniCalendar.vue';

enableAutoUnmount(afterEach);

const dia = (d) => new Date(`2026-11-${d}T12:00:00`);
const montar = (eventos, props = {}) => mount(MiniCalendar, { props: { modelValue: dia(25), eventos, ...props } });
const cantidades = (w) => w.findAll('[data-testid="dia-cantidad"]');

describe('MiniCalendar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T09:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('sin conCantidad muestra los puntos como siempre y ningún número', () => {
    const w = montar([{ fecha: dia(28), total: 5, vencidas: 0 }, { fecha: dia(20), total: 2, vencidas: 1 }]);
    expect(cantidades(w)).toHaveLength(0);
    expect(w.findAll('span.rounded-full.bg-gold')).toHaveLength(1);
    expect(w.findAll('span.rounded-full.bg-danger')).toHaveLength(1);
  });

  it('con conCantidad muestra el número en lugar del punto, en dorado', () => {
    const w = montar([{ fecha: dia(28), total: 5, vencidas: 0 }], { conCantidad: true });
    expect(cantidades(w)).toHaveLength(1);
    const [n] = cantidades(w);
    expect(n.text()).toBe('5');
    expect(n.classes()).toContain('text-gold');
    expect(n.attributes('title')).toBe('5 registros');
    expect(n.element.parentElement.querySelector('span').textContent).toBe('28');
    expect(w.findAll('span.rounded-full')).toHaveLength(0);
  });

  it('uno dice "1 registro" y más de 99 se muestra como 99+', () => {
    const w = montar([{ fecha: dia(27), total: 1 }, { fecha: dia(28), total: 150 }], { conCantidad: true });
    expect(cantidades(w).map((n) => [n.text(), n.attributes('title')])).toEqual([['1', '1 registro'], ['99+', '150 registros']]);
  });

  it('con vencidas el número va en rojo aunque el día traiga color', () => {
    const w = montar([{ fecha: dia(20), total: 3, vencidas: 2, color: '#9333ea' }], { conCantidad: true });
    const [n] = cantidades(w);
    expect(n.classes()).toContain('text-danger');
    expect(n.attributes('style') || '').not.toMatch(/color/);
  });

  it('sin vencidas usa el color del día', () => {
    const w = montar([{ fecha: dia(28), total: 2, vencidas: 0, color: '#9333ea' }], { conCantidad: true });
    const [n] = cantidades(w);
    expect(n.classes()).not.toContain('text-gold');
    expect(n.classes()).not.toContain('text-danger');
    expect(n.attributes('style')).toMatch(/color: (#9333ea|rgb\(147, 51, 234\))/);
  });

  it('un día con total 0 no muestra número', () => {
    const w = montar([{ fecha: dia(28), total: 0 }], { conCantidad: true });
    expect(cantidades(w)).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/utils/__tests__/format.registros.spec.js src/components/common/__tests__/MiniCalendar.spec.js`
Expected: FAIL — `textoRegistros` no existe; no hay `dia-cantidad` (la primera prueba de MiniCalendar, sin `conCantidad`, ya pasa).

- [ ] **Step 3: Implementar — textoRegistros**

En `src/utils/format.js`, justo antes de la línea final `export { dayjs };`, agregar:

```js
// "1 registro" / "N registros": cantidad de registros de un día en las agendas (spec 2026-12-22).
export function textoRegistros(n) {
  return `${n} ${n === 1 ? 'registro' : 'registros'}`;
}

```

- [ ] **Step 4: Implementar — MiniCalendar**

En `src/components/common/MiniCalendar.vue`:

1. El comentario de arriba queda:
```js
/**
 * MiniCalendar.vue
 * Calendario mini 7×N con dots de eventos.
 * Props:
 *   - modelValue (Date)
 *   - eventos: [{ fecha: 'YYYY-MM-DD', total, vencidas, color? }]
 *   - conCantidad (Boolean): en lugar del punto, el número de registros del día
 *     (spec 2026-12-22). Rojo si hay vencidas; si no, el color del día; si no, dorado.
 * Emits:
 *   - update:modelValue (fecha seleccionada)
 *   - month-change (anio, mes)
 */
```

2. Después de `import { useAgenda } from '@/composables/useAgenda';` agregar:
```js
import { textoRegistros } from '@/utils/format';
```

3. `defineProps` queda:
```js
const props = defineProps({
  modelValue: { type: [Date, String], default: () => new Date() },
  eventos: { type: Array, default: () => [] },
  conCantidad: { type: Boolean, default: false }
});
```

4. Después de la función `infoDia`, agregar:
```js
// Número del día con conCantidad: "99+" si pasa de 99.
function cantidad(n) {
  return n > 99 ? '99+' : String(n);
}

function claseCantidad(info) {
  if (info.vencidas > 0) return 'text-danger';
  return info.color ? '' : 'text-gold';
}

function estiloCantidad(info) {
  return info.vencidas > 0 || !info.color ? undefined : { color: info.color };
}
```

5. En el `<template>`, los dos `<span>` del punto:
```html
        <span v-if="infoDia(cell.fecha)?.vencidas > 0"
              class="absolute bottom-0.5 right-1 w-1.5 h-1.5 rounded-full bg-danger"></span>
        <span v-else-if="infoDia(cell.fecha)?.total > 0"
              class="absolute bottom-0.5 right-1 w-1.5 h-1.5 rounded-full bg-gold"></span>
```
pasan a:
```html
        <template v-if="conCantidad">
          <span v-if="infoDia(cell.fecha)?.total > 0" data-testid="dia-cantidad"
                class="absolute bottom-0.5 right-1 text-[9px] font-bold leading-none"
                :class="claseCantidad(infoDia(cell.fecha))"
                :style="estiloCantidad(infoDia(cell.fecha))"
                :title="textoRegistros(infoDia(cell.fecha).total)">{{ cantidad(infoDia(cell.fecha).total) }}</span>
        </template>
        <template v-else>
          <span v-if="infoDia(cell.fecha)?.vencidas > 0"
                class="absolute bottom-0.5 right-1 w-1.5 h-1.5 rounded-full bg-danger"></span>
          <span v-else-if="infoDia(cell.fecha)?.total > 0"
                class="absolute bottom-0.5 right-1 w-1.5 h-1.5 rounded-full bg-gold"></span>
        </template>
```

- [ ] **Step 5: Ver que pasan**

Run: `npx vitest run src/utils/__tests__/format.registros.spec.js src/components/common/__tests__/MiniCalendar.spec.js src/views/prenecesidad/__tests__/AgendaInteligente.spec.js src/views/__tests__/hoyLocal.spec.js`
Expected: PASS, sin avisos de Vue. (AgendaInteligente todavía no activa `conCantidad`: sus pruebas de puntos siguen pasando.)

- [ ] **Step 6: Commit**

```bash
git add src/utils/format.js src/components/common/MiniCalendar.vue src/utils/__tests__/format.registros.spec.js src/components/common/__tests__/MiniCalendar.spec.js
git commit -m "feat(crm): el calendario puede mostrar la cantidad de registros del día

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 4 (GenFlow): `/agenda` muestra la cantidad en el calendario y en el encabezado

**Files:**
- Modify: `src/views/comun/AgendaUnificada.vue`
- Test: `src/views/comun/__tests__/AgendaUnificada.cantidad.spec.js` (nuevo)

**Interfaces:**
- Consumes: `textoRegistros` de `@/utils/format` y la prop `conCantidad` de `MiniCalendar` (Tarea 3).
- Consumes: `agendaApi.mes` → `{ data: { 'YYYY-MM-DD': { gestiones, eventos, total } } }` y `agendaApi.dia` → `{ data: { gestiones, eventos } }`, ya solo con pendientes (Tarea 1); la forma no cambia.

- [ ] **Step 1: Pruebas que fallan**

Crear `src/views/comun/__tests__/AgendaUnificada.cantidad.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { dia, mes } = vi.hoisted(() => ({ dia: vi.fn(), mes: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/api/agendaApi', () => ({ agendaApi: { dia, mes }, eventosAgendaApi: {} }));
vi.mock('@/api/usuariosApi', () => ({ usuariosApi: { list: vi.fn().mockResolvedValue({ data: [] }) } }));

import { useAuthStore } from '@/stores/useAuthStore';
import AgendaUnificada from '@/views/comun/AgendaUnificada.vue';
import MiniCalendar from '@/components/common/MiniCalendar.vue';

enableAutoUnmount(afterEach);

const gestion = (id) => ({
  prosp_id: id, prosp_grupo_id: 1, prosp_area_id: 1, prosp_prox_gestion_hora: '09:00:00',
  persona: { persona_id: id, persona_nombre: 'Cliente', persona_apellido: 'Prueba' },
  estado: { estado_nombre: 'Nuevo' }, asesor: { usr_nombre: 'Asesor', usr_apellido: 'Prueba' }, empresa: null
});
const evento = (id) => ({
  evento_id: id, evento_titulo: 'Reunión', evento_tipo: 'OTRO',
  evento_fecha_hora: '2026-11-25T10:00:00', evento_completado: 0
});

function montarSinEsperar() {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).rolCodigo = 'ASESOR';
  return mount(AgendaUnificada, { global: { plugins: [pinia], stubs: { MiniCalendar: true, NuevoEventoAgendaModal: true } } });
}

async function montar({ gestiones = [], eventos = [], mesData = {} } = {}) {
  dia.mockResolvedValue({ data: { gestiones, eventos } });
  mes.mockResolvedValue({ data: mesData });
  const w = montarSinEsperar();
  await flushPromises();
  return w;
}

describe('AgendaUnificada: cantidad de registros', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T09:00:00'));
    dia.mockReset();
    mes.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('el calendario muestra números: vencidas en días pasados con gestiones y morado si hay eventos', async () => {
    const w = await montar({ mesData: {
      '2026-11-20': { gestiones: 2, eventos: 1, total: 3 },
      '2026-11-25': { gestiones: 1, eventos: 0, total: 1 },
      '2026-11-28': { gestiones: 0, eventos: 2, total: 2 },
      '2026-11-29': { gestiones: 0, eventos: 0, total: 0 }
    } });
    const cal = w.findComponent(MiniCalendar);
    expect(cal.props('conCantidad')).toBe(true);
    expect(cal.props('eventos')).toEqual([
      { fecha: new Date('2026-11-20T12:00:00'), total: 3, vencidas: 2, color: '#9333ea' },
      { fecha: new Date('2026-11-25T12:00:00'), total: 1, vencidas: 0, color: '#C8902A' },
      { fecha: new Date('2026-11-28T12:00:00'), total: 2, vencidas: 0, color: '#9333ea' }
    ]);
  });

  it('el encabezado dice cuántos registros tiene el día: gestiones más eventos', async () => {
    const w = await montar({ gestiones: [gestion(1), gestion(2)], eventos: [evento(9)] });
    expect(w.get('[data-testid="dia-total"]').text()).toBe('· 3 registros');
  });

  it('con uno dice "1 registro"', async () => {
    const w = await montar({ gestiones: [gestion(1)] });
    expect(w.get('[data-testid="dia-total"]').text()).toBe('· 1 registro');
  });

  it('sin nada no hay número, solo el aviso de día vacío', async () => {
    const w = await montar();
    expect(w.find('[data-testid="dia-total"]').exists()).toBe(false);
    expect(w.text()).toContain('Nada agendado para este día.');
  });

  it('mientras carga no hay número', async () => {
    dia.mockReturnValue(new Promise(() => {}));
    mes.mockResolvedValue({ data: {} });
    const w = montarSinEsperar();
    await flushPromises();
    expect(w.text()).toContain('Cargando…');
    expect(w.find('[data-testid="dia-total"]').exists()).toBe(false);
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/views/comun/__tests__/AgendaUnificada.cantidad.spec.js`
Expected: FAIL — `conCantidad` es `false`, los días no traen `vencidas` y no existe `dia-total`.

- [ ] **Step 3: Implementar**

En `src/views/comun/AgendaUnificada.vue`:

1. La línea `import { diaLocal } from '@/utils/format';` pasa a:
```js
import { diaLocal, textoRegistros } from '@/utils/format';
```

2. El `computed` `itemsCalendar` completo queda:
```js
const itemsCalendar = computed(() => {
  // MiniCalendar usa dayjs para parsear `fecha`. Si pasamos string 'YYYY-MM-DD',
  // dayjs lo interpreta como UTC midnight y en zona Bogota (UTC-5) se corre un
  // día atrás. Forzamos Date local al mediodía para que el día sea el correcto
  // en cualquier zona horaria.
  const out = [];
  for (const [fecha, info] of Object.entries(eventosPorDia.value)) {
    if (info.total > 0) {
      out.push({
        fecha: new Date(`${fecha}T12:00:00`),
        total: info.total,
        // Día pasado con gestiones pendientes: el número sale en rojo (spec 2026-12-22).
        vencidas: fecha < hoy ? (info.gestiones || 0) : 0,
        color: info.eventos > 0 ? '#9333ea' : '#C8902A'
      });
    }
  }
  return out;
});

// Registros del día elegido: gestiones pendientes más eventos (spec 2026-12-22).
const totalDia = computed(() => gestionesDia.value.length + eventosDia.value.length);
```

3. En el `<template>`, el `<MiniCalendar …>` queda:
```html
        <MiniCalendar
          v-model="fechaSelDate"
          :eventos="itemsCalendar"
          con-cantidad
          @month-change="onMesCambio"
        />
```

4. El encabezado del día queda:
```html
        <h2 class="font-serif text-lg text-brown-deep">
          {{ new Date(fechaSel + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }}
          <span v-if="!loading && totalDia > 0" data-testid="dia-total" class="font-sans text-base text-text3">· {{ textoRegistros(totalDia) }}</span>
        </h2>
```

- [ ] **Step 4: Ver que pasan**

Run: `npx vitest run src/views/comun/__tests__/AgendaUnificada.cantidad.spec.js src/views/comun/__tests__/AgendaUnificada.abrir.spec.js src/views/__tests__/hoyLocal.spec.js`
Expected: PASS, sin avisos de Vue.

- [ ] **Step 5: Commit**

```bash
git add src/views/comun/AgendaUnificada.vue src/views/comun/__tests__/AgendaUnificada.cantidad.spec.js
git commit -m "feat(crm): la agenda unificada muestra la cantidad de registros por día

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 5 (GenFlow): `/prenec/agenda` muestra la cantidad y lista solo pendientes

**Files:**
- Modify: `src/views/prenecesidad/AgendaInteligente.vue`
- Test: `src/views/prenecesidad/__tests__/AgendaInteligente.spec.js` (el ayudante `marcas` y pruebas nuevas)

**Interfaces:**
- Consumes: `textoRegistros` de `@/utils/format` y la prop `conCantidad` de `MiniCalendar` (Tarea 3).
- Consumes: `GET /prospectos?solo_pendientes=true` (Tarea 2) vía `store.fetchList({ …, solo_pendientes: true })`; `store.total` es el total real de la lista.

- [ ] **Step 1: Pruebas que fallan**

En `src/views/prenecesidad/__tests__/AgendaInteligente.spec.js`:

1. El ayudante `marcas` (y su comentario) pasa a leer el número en lugar del punto:

```js
// Celdas del calendario que llevan número, su cantidad y si va en rojo (vencidas).
// `pos` es la posición en la cuadrícula: el 28 de noviembre de 2026 es la celda 33 (la cuadrícula arranca el 26 de octubre).
const marcas = (w) => w.findAll('button.relative')
  .map((b, pos) => ({ b, pos }))
  .filter(({ b }) => b.find('[data-testid="dia-cantidad"]').exists())
  .map(({ b, pos }) => {
    const n = b.get('[data-testid="dia-cantidad"]');
    return { pos, dia: b.find('span').text(), cantidad: n.text(), vencida: n.classes().includes('text-danger') };
  });
```

2. Las dos pruebas de `describe('AgendaInteligente: marcas del calendario', …)` esperan ahora la cantidad:

```js
  it.each(['2026-11-28', '2026-11-28T05:00:00.000Z'])('marca el día de la gestión (%s) y no el de hoy', async (f) => {
    const w = await montar([{ prosp_prox_gestion_fecha: f, total: 2, vencidas: 0 }]);
    expect(marcas(w)).toEqual([{ pos: 33, dia: '28', cantidad: '2', vencida: false }]);
  });

  it.each(['2026-11-28', '2026-11-28T05:00:00.000Z'])('con vencidas la marca es la de vencida (%s)', async (f) => {
    const w = await montar([{ prosp_prox_gestion_fecha: f, total: 2, vencidas: 1 }]);
    expect(marcas(w)).toEqual([{ pos: 33, dia: '28', cantidad: '2', vencida: true }]);
  });
```

3. Al final del archivo, agregar:

```js
describe('AgendaInteligente: cantidad del día (spec 2026-12-22)', () => {
  async function montarDia({ total = 0, items = [] } = {}) {
    const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { agendaMes: [], items, total } } });
    const w = mount(AgendaInteligente, { global: { plugins: [pinia], stubs: { AgeCard: true } } });
    await flushPromises();
    return { w, store: useProspectosStore() };
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T09:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('pide la lista del día solo con clientes pendientes', async () => {
    const { store } = await montarDia();
    expect(store.fetchList).toHaveBeenCalledWith(expect.objectContaining({
      prox_gestion_fecha: '2026-11-25', page: 1, limit: 50, solo_pendientes: true
    }));
  });

  it('el encabezado dice el total real y avisa cuántos se muestran', async () => {
    const { w } = await montarDia({ total: 63, items: [{ prosp_id: 1 }, { prosp_id: 2 }] });
    expect(w.get('[data-testid="dia-total"]').text()).toBe('· 63 registros');
    expect(w.get('[data-testid="dia-mostrando"]').text()).toBe('Se muestran 2 de 63');
  });

  it('con uno dice "1 registro" y no avisa nada más', async () => {
    const { w } = await montarDia({ total: 1, items: [{ prosp_id: 1 }] });
    expect(w.get('[data-testid="dia-total"]').text()).toBe('· 1 registro');
    expect(w.find('[data-testid="dia-mostrando"]').exists()).toBe(false);
  });

  it('sin registros no hay número', async () => {
    const { w } = await montarDia();
    expect(w.find('[data-testid="dia-total"]').exists()).toBe(false);
    expect(w.text()).toContain('Sin gestiones para este día');
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/views/prenecesidad/__tests__/AgendaInteligente.spec.js`
Expected: FAIL — no hay `dia-cantidad` (el calendario aún muestra puntos), `fetchList` no recibe `solo_pendientes` y no existen `dia-total` ni `dia-mostrando`.

- [ ] **Step 3: Implementar**

En `src/views/prenecesidad/AgendaInteligente.vue`:

1. La línea `import { dayjs } from '@/utils/format';` pasa a:
```js
import { dayjs, textoRegistros } from '@/utils/format';
```

2. En `cargarDia`, la llamada queda:
```js
    await store.fetchList({
      area_id: areaIdActiva.value,
      prox_gestion_fecha: f,
      // Solo clientes que aún requieren gestión: lo mismo que cuenta el calendario (spec 2026-12-22)
      solo_pendientes: true,
      page: 1, limit: 50
    });
```

3. En el `<template>`, el `<MiniCalendar …>` queda:
```html
      <MiniCalendar
        v-model="fechaSel"
        :eventos="eventosMes"
        con-cantidad
        @month-change="onMesChange"
      />
```

4. La `<section>` del día queda:
```html
      <section>
        <h2 class="text-base font-semibold text-text2 mb-3 capitalize">
          {{ fmtFechaSel }}
          <span v-if="!cargandoDia && store.total > 0" data-testid="dia-total" class="font-normal normal-case text-text3">· {{ textoRegistros(store.total) }}</span>
        </h2>
        <div v-if="cargandoDia" class="text-text3 text-center py-8 text-sm">Cargando...</div>
        <EmptyState v-else-if="!store.items.length" titulo="Sin gestiones para este día" icono="📭" />
        <div v-else class="space-y-2">
          <AgeCard v-for="p in store.items" :key="p.prosp_id" :prospecto="p" @abrir="abrir" />
          <p v-if="store.total > store.items.length" data-testid="dia-mostrando" class="text-xs text-text3 text-center pt-2">
            Se muestran {{ store.items.length }} de {{ store.total }}
          </p>
        </div>
      </section>
```

`normal-case` evita que el `capitalize` del `<h2>` ponga "Registros" en mayúscula.

- [ ] **Step 4: Ver que pasan**

Run: `npx vitest run src/views/prenecesidad/__tests__/AgendaInteligente.spec.js src/components/common/__tests__/MiniCalendar.spec.js`
Expected: PASS, sin avisos de Vue.

- [ ] **Step 5: Suite completa y build**

Run: `npx vitest run 2>&1 | tail -15` y luego `npm run build 2>&1 | tail -5`
Expected: todas las pruebas pasan y el build termina sin error. No publicar nada; no agregar `dist/` al commit.

- [ ] **Step 6: Commit**

```bash
git add src/views/prenecesidad/AgendaInteligente.vue src/views/prenecesidad/__tests__/AgendaInteligente.spec.js
git commit -m "feat(crm): la agenda de Prenecesidad muestra la cantidad de registros y lista solo pendientes

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Publicación (después de la revisión final, cada paso con el sí del usuario)

1. Push del backend: `git push origin HEAD:refs/heads/main` desde el worktree del backend, comprobando antes que es avance rápido sobre origin/main.
2. El usuario corre deploy-mantix.
3. GenFlow: mezclar `feat/agenda-cantidad` en `main` (avance rápido), pruebas y build, push, respaldo y `publicar-genflow.sh`, comprobación de `assets/*.js` y `sw.js` por web.
