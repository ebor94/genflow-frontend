# Búsqueda por número de orden en el buscador global — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el buscador global de GenFlow (⌘K) encuentre al cliente por el número de orden (contrato) guardado en `prosp_orden_servicio`, con esas coincidencias primero.

**Architecture:**
- Backend: `buscador.service.js` suma una tercera consulta de prospectos, por número de orden, con el mismo alcance por rol. Sus resultados van primero, sin repetir y hasta `limit`.
- GenFlow: `BusquedaGlobalModal.vue` muestra "· Orden N" en la línea de cada prospecto que tiene número y menciona "# orden" en el texto de ayuda.
- No cambia la forma de la respuesta de `GET /buscar`.

**Tech Stack:**
- Backend: Express 4, Sequelize 6, Jest.
- GenFlow: Vue 3 `<script setup>`, Vitest con happy-dom, @vue/test-utils.

**Spec:** `docs/superpowers/specs/2026-12-09-buscador-orden-design.md` (commit 4f61660).

## Global Constraints

**Dónde se trabaja:**
- **Backend:** worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-buscador-orden`, rama `feat/buscador-orden`, base `origin/main` 3eec8ae.
- **GenFlow:** worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-buscador-orden`, rama `feat/buscador-orden`, base `main` e8ea850.

**Reglas del cambio:**
- La respuesta sigue siendo `{ personas, prospectos, empresas: [], casos: [] }`.
- `q` de menos de 2 caracteres responde vacío sin consultar, como hoy.
- **Cuándo se busca por orden:** solo si `ordenServicioValida(q)` de `src/sv/utils/ordenServicio.js` devuelve un número. Esa función quita los espacios de alrededor y rechaza:
  - el texto vacío;
  - el que tiene espacios por dentro (`SIN_ESPACIOS`);
  - el de más de `MAX_ORDEN_SERVICIO` = 20 caracteres.
- **Consulta por orden:**
  - `where`: `{ ...buildScopeWhere(scope), prosp_orden_servicio: { [Op.like]: '%<número>%' } }`.
  - `include`: persona (`required: true`, sin `where`), estado y asesor con `['usr_id', 'usr_nombre', 'usr_apellido']`.
  - `order`: `[[fn('LENGTH', col('prosp_orden_servicio')), 'ASC'], ['prosp_id', 'DESC']]`.
  - `limit`: el mismo del buscador.
- **Unión:** primero los encontrados por orden y luego los de nombre y teléfono, sin repetir `prosp_id`, hasta `limit`.
- **Sin cambios:** la consulta de personas, la de prospectos por nombre y teléfono, la validación, el controlador y la ruta.
- **Lo que no se agrega:** migración, índice y línea de log.
- **GenFlow:**
  - El texto de ayuda pasa a ser exactamente `Nombre, teléfono, email, NIT, # orden, # caso...`.
  - La línea pequeña de cada prospecto termina en `<span data-testid="orden-<prosp_id>">· Orden <número></span>`, solo si `p.prosp_orden_servicio` tiene número.
  - `buscadorApi` no cambia.

**Seguridad y proceso:**
- **Base compartida:** nunca iniciar `server.js` ni correr `sequelize.sync` contra la base compartida. Las pruebas simulan los modelos.
- **Datos de prueba:** ficticios ("Cliente Prueba", 42662). Nada de nombres ni teléfonos reales.
- **Publicación:** no hacer push, merge ni publicación. Solo commits en la rama del worktree.
- **Commits:** cada modelo firma con su propio nombre, por ejemplo `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Línea base del backend** (`npx jest tests` y las suites de `src`): ya fallan 4 suites y 1 test sin relación con este cambio.
  - `src/masajes/__tests__/adapters.n8n.test.js`
  - `src/masajes/__tests__/adapters.test.js`
  - `tests/afiliadoEmpresaAccess.test.js`
  - `tests/invitacion.service.test.js`

  Un cambio correcto deja esas mismas 4 y nada nuevo.

---

### Task 1: Backend — consulta por número de orden en `buscador.service.js`

**Files:**
- Modify: `src/sv/services/buscador.service.js` (archivo completo, 55 líneas hoy)
- Create: `tests/buscador.service.test.js`

**Interfaces:**
- Consumes:
  - `ordenServicioValida(valor) → string | null` de `src/sv/utils/ordenServicio.js` (ya existe).
  - `buildScopeWhere(scope) → object` de `src/sv/services/prospectos.service.js` (ya existe).
- Produces: `buscar({ q, scope, limit = 5 }) → { personas, prospectos, empresas: [], casos: [] }`. La firma no cambia. Cada prospecto trae `prosp_orden_servicio`, que Task 2 muestra.

- [ ] **Step 1: Escribir el test que falla**

Crear `tests/buscador.service.test.js`:

```js
/** buscador.service: búsqueda global, también por número de orden (spec 2026-12-09). */
jest.mock('../src/sv/models', () => ({
  SvPersona: { findAll: jest.fn() }, SvProspecto: { findAll: jest.fn() }, SvEstado: {}, SvUsuario: {}
}));
jest.mock('../src/sv/services/prospectos.service', () => ({ buildScopeWhere: jest.fn() }));

const { Op, fn, col } = require('sequelize');
const { SvPersona, SvProspecto, SvEstado, SvUsuario } = require('../src/sv/models');
const { buildScopeWhere } = require('../src/sv/services/prospectos.service');
const { buscar } = require('../src/sv/services/buscador.service');

const scope = { areaId: 2 };
const alcance = { prosp_activo: 1, prosp_area_id: 2 };
const prosp = (prosp_id) => ({ prosp_id });
const ids = (r) => r.prospectos.map((p) => p.prosp_id);
const llamadas = () => SvProspecto.findAll.mock.calls.map(([o]) => o);
const consultaOrden = () => llamadas().find((o) => o.where.prosp_orden_servicio);
const consultaNombre = () => llamadas().find((o) => !o.where.prosp_orden_servicio);

// Cada consulta de prospectos responde según sea la de orden o la de nombre.
function responder({ orden = [], nombre = [] } = {}) {
  SvProspecto.findAll.mockImplementation(async (o) => (o.where.prosp_orden_servicio ? orden : nombre));
}

beforeEach(() => {
  jest.resetAllMocks();
  buildScopeWhere.mockImplementation(() => ({ ...alcance }));
  SvPersona.findAll.mockResolvedValue([]);
  responder();
});

describe('búsqueda por número de orden', () => {
  test('con un número busca también por orden, con el alcance del usuario', async () => {
    await buscar({ q: '42662', scope, limit: 5 });
    expect(buildScopeWhere).toHaveBeenCalledWith(scope);
    expect(SvProspecto.findAll).toHaveBeenCalledTimes(2);
    const o = consultaOrden();
    expect(o.where).toEqual({ ...alcance, prosp_orden_servicio: { [Op.like]: '%42662%' } });
    expect(o.include).toEqual([
      { model: SvPersona, as: 'persona', required: true },
      { model: SvEstado, as: 'estado' },
      { model: SvUsuario, as: 'asesor', attributes: ['usr_id', 'usr_nombre', 'usr_apellido'] }
    ]);
    expect(o.order).toEqual([[fn('LENGTH', col('prosp_orden_servicio')), 'ASC'], ['prosp_id', 'DESC']]);
    expect(o.limit).toBe(5);
  });

  test('los encontrados por orden van primero y no se repiten', async () => {
    responder({ orden: [prosp(7), prosp(3)], nombre: [prosp(3), prosp(9)] });
    expect(ids(await buscar({ q: '42662', scope, limit: 5 }))).toEqual([7, 3, 9]);
  });

  test('el total no pasa del límite', async () => {
    responder({ orden: [prosp(1), prosp(2)], nombre: [prosp(3), prosp(4)] });
    expect(ids(await buscar({ q: '42662', scope, limit: 3 }))).toEqual([1, 2, 3]);
  });

  test('con un espacio por dentro no busca por orden', async () => {
    responder({ nombre: [prosp(5)] });
    const r = await buscar({ q: 'Ana Ruiz', scope, limit: 5 });
    expect(SvProspecto.findAll).toHaveBeenCalledTimes(1);
    expect(consultaOrden()).toBeUndefined();
    expect(ids(r)).toEqual([5]);
  });

  test('con más de 20 caracteres no busca por orden', async () => {
    await buscar({ q: '1'.repeat(21), scope, limit: 5 });
    expect(SvProspecto.findAll).toHaveBeenCalledTimes(1);
    expect(consultaOrden()).toBeUndefined();
  });

  test('con 20 caracteres sí busca por orden', async () => {
    await buscar({ q: '1'.repeat(20), scope, limit: 5 });
    expect(consultaOrden().where.prosp_orden_servicio).toEqual({ [Op.like]: `%${'1'.repeat(20)}%` });
  });

  test('quita los espacios de alrededor del número', async () => {
    await buscar({ q: ' 42662 ', scope, limit: 5 });
    expect(consultaOrden().where.prosp_orden_servicio).toEqual({ [Op.like]: '%42662%' });
  });
});

describe('lo que no cambia', () => {
  test('con menos de 2 caracteres responde vacío sin consultar', async () => {
    const r = await buscar({ q: '4', scope, limit: 5 });
    expect(r).toEqual({ personas: [], prospectos: [], empresas: [], casos: [] });
    expect(SvProspecto.findAll).not.toHaveBeenCalled();
    expect(SvPersona.findAll).not.toHaveBeenCalled();
  });

  test('personas y prospectos por nombre se buscan como antes', async () => {
    SvPersona.findAll.mockResolvedValue([{ persona_id: 4 }]);
    responder({ nombre: [prosp(8)] });
    const r = await buscar({ q: '42662', scope, limit: 5 });
    expect(r).toEqual({ personas: [{ persona_id: 4 }], prospectos: [prosp(8)], empresas: [], casos: [] });
    const n = consultaNombre();
    expect(n.where).toEqual(alcance);
    expect(n.include[0].where[Op.or]).toEqual([
      { persona_nombre: { [Op.like]: '%42662%' } },
      { persona_apellido: { [Op.like]: '%42662%' } },
      { persona_telefono_norm: { [Op.like]: '%42662%' } }
    ]);
    expect(n.limit).toBe(5);
    expect(SvPersona.findAll.mock.calls[0][0].limit).toBe(5);
  });
});
```

- [ ] **Step 2: Correr el test y ver que falla**

Run: `npx jest tests/buscador.service.test.js`

Expected: 5 failed, 4 passed. Fallan los cinco tests de orden que esperan una consulta por orden:
- "con un número busca también por orden…";
- "van primero…";
- "no pasa del límite";
- "con 20 caracteres…";
- "quita los espacios…".

Pasan "con un espacio por dentro", "más de 20", "menos de 2" y "como antes".

- [ ] **Step 3: Implementar**

Reemplazar todo `src/sv/services/buscador.service.js` por:

```js
/**
 * sv/services/buscador.service.js
 * Búsqueda global cross-entidad (personas, prospectos) respetando scope.
 * Los prospectos se buscan por nombre y teléfono y, si lo escrito puede ser un
 * número de orden (contrato), también por prosp_orden_servicio; esos van
 * primero (spec 2026-12-09). Empresas y casos se sumarán en Fases 2 y 4.
 */
const { Op, fn, col } = require('sequelize');
const { SvPersona, SvProspecto, SvEstado, SvUsuario } = require('../models');
const { normalizar } = require('../utils/telefono');
const { ordenServicioValida } = require('../utils/ordenServicio');
const { buildScopeWhere } = require('./prospectos.service');

// Persona, estado y asesor de cada prospecto encontrado.
function incluir(persona) {
  return [
    { model: SvPersona, as: 'persona', required: true, ...persona },
    { model: SvEstado, as: 'estado' },
    { model: SvUsuario, as: 'asesor', attributes: ['usr_id', 'usr_nombre', 'usr_apellido'] }
  ];
}

// Prospectos cuyo número de orden contiene lo escrito. El número exacto es la
// coincidencia más corta, así que sale primero.
function porOrden(orden, scope, limit) {
  return SvProspecto.findAll({
    where: { ...buildScopeWhere(scope), prosp_orden_servicio: { [Op.like]: `%${orden}%` } },
    include: incluir(),
    order: [[fn('LENGTH', col('prosp_orden_servicio')), 'ASC'], ['prosp_id', 'DESC']],
    limit
  });
}

// Primero los encontrados por orden y luego los demás, sin repetir, hasta limit.
function unir(primero, despues, limit) {
  const vistos = new Set();
  const lista = [];
  for (const p of [...primero, ...despues]) {
    if (vistos.has(p.prosp_id)) continue;
    vistos.add(p.prosp_id);
    lista.push(p);
  }
  return lista.slice(0, limit);
}

async function buscar({ q, scope, limit = 5 }) {
  if (!q || q.length < 2) return { personas: [], prospectos: [], empresas: [], casos: [] };

  const term = `%${q}%`;
  const norm = normalizar(q) || q;
  const termNorm = `%${norm}%`;
  const orden = ordenServicioValida(q);

  const [personas, prospectosOrden, prospectosNombre] = await Promise.all([
    SvPersona.findAll({
      where: {
        [Op.or]: [
          { persona_nombre:        { [Op.like]: term } },
          { persona_apellido:      { [Op.like]: term } },
          { persona_telefono_norm: { [Op.like]: termNorm } },
          { persona_email:         { [Op.like]: term } },
          { persona_documento_num: { [Op.like]: term } }
        ]
      },
      limit
    }),

    orden ? porOrden(orden, scope, limit) : [],

    SvProspecto.findAll({
      where: buildScopeWhere(scope),
      include: incluir({
        where: {
          [Op.or]: [
            { persona_nombre:        { [Op.like]: term } },
            { persona_apellido:      { [Op.like]: term } },
            { persona_telefono_norm: { [Op.like]: termNorm } }
          ]
        }
      }),
      limit
    })
  ]);

  return { personas, prospectos: unir(prospectosOrden, prospectosNombre, limit), empresas: [], casos: [] };
}

module.exports = { buscar };
```

Notas:
- `persona` es `belongsTo`. Por eso, con `limit`, Sequelize no arma subconsulta y `col('prosp_orden_servicio')` se resuelve sin ambigüedad: la columna solo existe en `sv_prospectos`.
- Las instancias de Sequelize exponen `prosp_id` como propiedad, así que `unir` funciona igual con instancias que con objetos simples.

- [ ] **Step 4: Correr los tests y ver que pasan**

Run: `npx jest tests/buscador.service.test.js`
Expected: 9 passed.

Run: `npx jest tests src 2>&1 | grep -E "^Tests:|^Test Suites:|FAIL "`

Expected:
- Las mismas 4 suites de la línea base fallando, con 1 test fallido. Nada nuevo.
- 9 tests más que pasan respecto de la línea base.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/buscador.service.js tests/buscador.service.test.js
git commit -m "feat(crm): el buscador global encuentra prospectos por número de orden

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 2: GenFlow — número de orden en la ventana del buscador

**Files:**
- Modify: `src/components/crm/BusquedaGlobalModal.vue`: el `placeholder` del `BaseInput` (línea 59) y la línea pequeña del prospecto (líneas 73-77).
- Create: `src/components/crm/__tests__/BusquedaGlobalModal.spec.js`

**Interfaces:**
- Consumes: cada prospecto de `buscadorApi.buscar(q)` ya trae `prosp_orden_servicio` (string o null). El backend de hoy ya lo devuelve; Task 1 solo cambia qué prospectos llegan y en qué orden.
- Produces: nada nuevo para otros archivos.

- [ ] **Step 1: Escribir el test que falla**

Crear `src/components/crm/__tests__/BusquedaGlobalModal.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { push, buscar } = vi.hoisted(() => ({ push: vi.fn(), buscar: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/api/buscadorApi', () => ({ buscadorApi: { buscar } }));

import BusquedaGlobalModal from '@/components/crm/BusquedaGlobalModal.vue';

const prospecto = (extra) => ({
  prosp_id: 11,
  persona: { persona_nombre: 'Cliente', persona_apellido: 'Prueba', persona_telefono_principal: '3001234567' },
  estado: { estado_nombre: 'Nuevo' },
  asesor: { usr_nombre: 'Asesor' },
  ...extra
});

function montar() {
  return mount(BusquedaGlobalModal, {
    props: { open: true },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

// Escribe en el buscador, deja pasar la espera de 300 ms y la respuesta.
async function buscarCon(texto, prospectos) {
  buscar.mockResolvedValue({ data: { personas: [], prospectos, empresas: [], casos: [] } });
  const w = montar();
  await w.find('input').setValue(texto);
  vi.advanceTimersByTime(300);
  await flushPromises();
  return w;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  push.mockReset();
  buscar.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('BusquedaGlobalModal: número de orden', () => {
  it('muestra el número de orden en la línea del prospecto que lo tiene', async () => {
    const w = await buscarCon('42662', [prospecto({ prosp_orden_servicio: '42662' })]);
    expect(buscar).toHaveBeenCalledWith('42662');
    expect(w.find('[data-testid="orden-11"]').text()).toBe('· Orden 42662');
  });

  it('sin número de orden no muestra nada', async () => {
    const w = await buscarCon('Cliente', [prospecto({ prosp_orden_servicio: null })]);
    expect(w.text()).toContain('Cliente Prueba');
    expect(w.find('[data-testid="orden-11"]').exists()).toBe(false);
  });

  it('el texto de ayuda menciona el número de orden', () => {
    expect(montar().find('input').attributes('placeholder')).toBe('Nombre, teléfono, email, NIT, # orden, # caso...');
  });

  it('tocar un resultado cierra la ventana y abre el cliente', async () => {
    const w = await buscarCon('42662', [prospecto({ prosp_orden_servicio: '42662' })]);
    await w.find('li').trigger('click');
    expect(w.emitted('close')).toHaveLength(1);
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 11 } });
  });
});
```

- [ ] **Step 2: Correr el test y ver que falla**

Run: `npx vitest run src/components/crm/__tests__/BusquedaGlobalModal.spec.js`

Expected: 2 failed, 2 passed.
- "muestra el número de orden…" falla con `Cannot call text on an empty DOMWrapper`.
- "el texto de ayuda…" falla porque el `placeholder` todavía es `Nombre, teléfono, email, NIT, # caso...`.

- [ ] **Step 3: Implementar**

En `src/components/crm/BusquedaGlobalModal.vue`, cambiar el `placeholder` del `BaseInput`:

```vue
    <BaseInput v-model="q" placeholder="Nombre, teléfono, email, NIT, # orden, # caso..." autocomplete="off" />
```

En la misma plantilla, agregar el número de orden al final de la línea pequeña de cada prospecto, después del `span` del asesor:

```vue
            <div class="text-xs text-text3 flex gap-2">
              <span>{{ formato(p.persona?.persona_telefono_principal) }}</span>
              <span v-if="p.estado">· {{ p.estado.estado_nombre }}</span>
              <span v-if="p.asesor">· {{ p.asesor.usr_nombre }}</span>
              <span v-if="p.prosp_orden_servicio" :data-testid="`orden-${p.prosp_id}`">· Orden {{ p.prosp_orden_servicio }}</span>
            </div>
```

No se toca nada más: el `<script setup>`, la sección "Personas" y el mensaje "Sin resultados" se quedan igual.

- [ ] **Step 4: Correr los tests y ver que pasan**

Run: `npx vitest run src/components/crm/__tests__/BusquedaGlobalModal.spec.js src/components/crm/__tests__/ventanas.spec.js`
Expected: 12 passed: los 4 nuevos y los 8 de `ventanas.spec.js`, que también monta este componente.

Run: `npx vitest run 2>&1 | tail -5`
Expected: todo en verde. Son 872 tests: los 868 de `main` más los 4 nuevos.

Run: `npm run build 2>&1 | tail -3`
Expected: compila sin errores.

- [ ] **Step 5: Commit**

```bash
git add src/components/crm/BusquedaGlobalModal.vue src/components/crm/__tests__/BusquedaGlobalModal.spec.js
git commit -m "feat(crm): el buscador global muestra el número de orden de cada cliente

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

## Después del plan (con el usuario, no lo hace ningún subagente)

1. Revisión final de las dos ramas.
2. **Backend:** con el sí del usuario, push de `feat/buscador-orden` a `main`, solo si `origin/main` sigue siendo ancestro. Después, el usuario corre `deploy-mantix`.
3. **GenFlow:** con el sí del usuario, merge a `main`, push y publicación con `publicar-genflow.sh`, con respaldo y revisión de `sw.js`.
4. **Prueba real:** en ⌘K escribir un número de orden conocido. Debe salir su cliente primero, con "· Orden N" en la línea.
