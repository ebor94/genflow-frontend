# Canal WhatsApp en Registrar gestión — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el asesor de Prenecesidad pueda registrar gestiones con el canal "WhatsApp". En las otras áreas el canal no se ofrece y el backend lo rechaza.

**Architecture:**
- El backend acepta `'whatsapp'` en la validación.
- Con `gestiones.service.canalPermitido(canal, areaId)` responde 422 si el prospecto no es de Prenecesidad.
- GenFlow ofrece la opción según el área del prospecto.
- Los historiales toman el icono de un solo helper, `utils/canales.iconoCanal`.

**Tech Stack:**
- Backend: Express 4, Sequelize 6, Joi, Jest y supertest.
- Frontend: Vue 3 `<script setup>`, Pinia, Vitest, @vue/test-utils y @pinia/testing.

**Spec:** `docs/superpowers/specs/2026-11-30-canal-whatsapp-design.md` (commit 43080d2).

## Global Constraints

- **Backend:**
  - Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-canal-whatsapp`.
  - Rama: `feat/canal-whatsapp`, desde origin/main 8866a60.
- **Frontend:**
  - Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-canal-whatsapp`.
  - Rama: `feat/canal-whatsapp`, desde main eb46ea6.
- **Sin migración:** `sv_crm_gestiones.gest_canal` es `VARCHAR(20)`.
- **Valor del canal:** `'whatsapp'`. **Etiqueta:** `💬 WhatsApp`. **Icono:** `💬`.
- **Mensaje exacto del 422:** `El canal WhatsApp solo está disponible en Prenecesidad`, con el código `VALIDATION_ERROR`.
- **Orden de las opciones** en Prenecesidad: `📞 Llamada`, `💬 WhatsApp`, `🤝 Presencial`, `✉️ Correo`. En las demás áreas: `📞 Llamada`, `🤝 Presencial`, `✉️ Correo`.
- **El código del área de Prenecesidad es `'PRENEC'`.**
- **Commits:** en español, terminados con la línea `Co-Authored-By` de tu propio modelo.
- **Nunca** hacer push ni tocar otros checkouts. Nunca conectarse a la base de producción.
- **Comandos de pruebas:**
  - Backend: `npx jest <archivos>`.
  - Frontend: `npx vitest run <archivos>`.
- **Suites del backend que ya fallaban antes:** `test/grupoIndivII`, `tests/invitacion.service`, `src/masajes/__tests__/adapters`, `adapters.n8n` y `tests/afiliadoEmpresaAccess`.
- **Suites intermitentes:** `tests/strictRateLimit`, `tests/jornadaObligatoria.routes` y `tests/eventosMulti.routes`.

## Archivos

| Archivo | Qué hace |
|---|---|
| `mantix-backend/src/sv/validations/crm.validation.js` (modificar) | `gest_canal` acepta `'whatsapp'` |
| `mantix-backend/src/sv/services/gestiones.service.js` (modificar) | `canalPermitido(canal, areaId)` |
| `mantix-backend/src/sv/controllers/gestiones.controller.js` (modificar) | 422 si el canal no vale en el área del prospecto |
| `crm-frontend/src/utils/canales.js` (nuevo) | `iconoCanal(canal)` |
| `crm-frontend/src/components/common/HistorialItem.vue` (modificar) | Usa `iconoCanal` |
| `crm-frontend/src/views/comun/HistorialClienteCompleto.vue` (modificar) | Usa `iconoCanal` en lugar de `colorCanal` |
| `crm-frontend/src/components/crm/RegistrarGestion.vue` (modificar) | `opcCanales` según el área; etiqueta de WhatsApp |

---

### Task 1: Backend — validación y regla por área

Worktree del backend.

**Files:**
- Modify: `src/sv/validations/crm.validation.js` (línea 132)
- Modify: `src/sv/services/gestiones.service.js` (imports en las líneas 7-9; `module.exports` en la línea 170)
- Modify: `src/sv/controllers/gestiones.controller.js` (`create`)
- Test: `tests/gestiones.routes.test.js`, `tests/gestiones.service.test.js`

**Interfaces:**
- Produces:
  - `gestiones.canalPermitido(canal: string, areaId: number) → Promise<boolean>`.
  - `POST /api/sv/gestiones` acepta `gest_canal: 'whatsapp'` en prospectos de PRENEC. En otras áreas responde 422 `{ success: false, error: 'VALIDATION_ERROR', message: 'El canal WhatsApp solo está disponible en Prenecesidad' }`.

- [ ] **Step 1: Pruebas del servicio que fallan**

En `tests/gestiones.service.test.js`:
- En el `jest.mock('../src/sv/models', …)`, agrega al objeto que devuelve: `SvArea: { findByPk: jest.fn() },`.
- Cambia las dos líneas de require por:

```js
const { SvGestion, SvArea } = require('../src/sv/models');
const { crear, canalPermitido } = require('../src/sv/services/gestiones.service');
```

- Al final del archivo agrega:

```js
describe('gestiones.service.canalPermitido', () => {
  test.each(['llamada', 'presencial', 'correo'])('%s vale en cualquier área sin consultar', async (canal) => {
    expect(await canalPermitido(canal, 2)).toBe(true);
    expect(SvArea.findByPk).not.toHaveBeenCalled();
  });

  test('whatsapp vale en Prenecesidad', async () => {
    SvArea.findByPk.mockResolvedValue({ area_codigo: 'PRENEC' });
    expect(await canalPermitido('whatsapp', 1)).toBe(true);
    expect(SvArea.findByPk).toHaveBeenCalledWith(1, { attributes: ['area_codigo'] });
  });

  test('whatsapp no vale en otra área', async () => {
    SvArea.findByPk.mockResolvedValue({ area_codigo: 'PREV-EMP' });
    expect(await canalPermitido('whatsapp', 2)).toBe(false);
  });

  test('whatsapp con un área que no existe no vale', async () => {
    SvArea.findByPk.mockResolvedValue(null);
    expect(await canalPermitido('whatsapp', 99)).toBe(false);
  });
});
```

- [ ] **Step 2: Pruebas de la ruta que fallan**

En `tests/gestiones.routes.test.js`:
- El mock del servicio pasa a ser:

```js
jest.mock('../src/sv/services/gestiones.service', () => ({
  crear: jest.fn(), historial: jest.fn(), resumenDia: jest.fn(), canalPermitido: jest.fn()
}));
```

- En el `beforeEach`, después de `gestiones.crear.mockResolvedValue({ gest_id: 1 });`, agrega:

```js
  gestiones.canalPermitido.mockResolvedValue(true);
```

  `jest.clearAllMocks()` no borra las implementaciones. Sin esta línea, un `false` de una prueba quedaría para las siguientes.
- Al final del archivo agrega:

```js
describe('POST /api/sv/gestiones — canal WhatsApp', () => {
  test('whatsapp en un prospecto de Prenecesidad → 201', async () => {
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send({ ...GESTION, gest_canal: 'whatsapp' });
    expect(r.status).toBe(201);
    expect(gestiones.canalPermitido).toHaveBeenCalledWith('whatsapp', 1);
    expect(gestiones.crear).toHaveBeenCalledWith(expect.objectContaining({ gest_canal: 'whatsapp' }), 10);
  });

  test('whatsapp en un prospecto de otra área → 422 con el mensaje y no registra', async () => {
    gestiones.canalPermitido.mockResolvedValue(false);
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send({ ...GESTION, gest_canal: 'whatsapp' });
    expect(r.status).toBe(422);
    expect(r.body).toEqual({
      success: false, error: 'VALIDATION_ERROR', message: 'El canal WhatsApp solo está disponible en Prenecesidad'
    });
    expect(gestiones.crear).not.toHaveBeenCalled();
  });

  test('un canal inventado sigue dando 422 Datos inválidos sin consultar el prospecto', async () => {
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send({ ...GESTION, gest_canal: 'sms' });
    expect(r.status).toBe(422);
    expect(r.body.message).toBe('Datos inválidos');
    expect(prospectos.obtenerAlcance).not.toHaveBeenCalled();
    expect(gestiones.crear).not.toHaveBeenCalled();
  });

  test('fuera de alcance responde 403 antes de mirar el canal', async () => {
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones')
      .send({ ...GESTION, gest_prosp_id: 101, gest_canal: 'whatsapp' });
    expect(r.status).toBe(403);
    expect(gestiones.canalPermitido).not.toHaveBeenCalled();
    expect(gestiones.crear).not.toHaveBeenCalled();
  });

  test('los canales de siempre también pasan por la regla con el área del prospecto', async () => {
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send(GESTION);
    expect(r.status).toBe(201);
    expect(gestiones.canalPermitido).toHaveBeenCalledWith('llamada', 1);
  });
});
```

- [ ] **Step 3: Verificar que fallan**

Run: `npx jest tests/gestiones.service.test.js tests/gestiones.routes.test.js`
Expected: FAIL.
- El servicio falla con `canalPermitido is not a function`.
- La ruta responde 422 "Datos inválidos" a `'whatsapp'`, y `canalPermitido` nunca se llama.

- [ ] **Step 4: Implementar**

`src/sv/validations/crm.validation.js`, en `gestiones.create`:

```js
    gest_canal:           Joi.string().valid('llamada', 'whatsapp', 'presencial', 'correo').default('llamada'),
```

`src/sv/services/gestiones.service.js`:
- El require de modelos pasa a ser:

```js
const {
  sequelize, SvGestion, SvProspecto, SvResultado, SvEstado, SvUsuario, SvArea
} = require('../models');
```

- Después de `const { rangoDia } = require('../utils/fechas');` agrega:

```js
const { AREAS } = require('../config/constants');
```

- Antes de `module.exports` agrega:

```js
const CANAL_WHATSAPP = 'whatsapp';

// WhatsApp es un canal solo de Prenecesidad (spec 2026-11-30). Los demás
// canales valen en todas las áreas y no consultan nada.
async function canalPermitido(canal, areaId) {
  if (canal !== CANAL_WHATSAPP) return true;
  const area = await SvArea.findByPk(areaId, { attributes: ['area_codigo'] });
  return area?.area_codigo === AREAS.PRENEC;
}
```

- `module.exports = { crear, historial, resumenDia, canalPermitido };`

`src/sv/controllers/gestiones.controller.js`: `create` pasa a ser:

```js
async function create(req, res, next) {
  try {
    // Registrar una venta exige el alcance de ventas: el director y el gerente, solo en sus áreas.
    const alcance = req.body.venta ? fueraDeAlcanceVentas : fueraDeAlcance;
    const p = await prospectoVisible(req, res, req.body.gest_prosp_id, alcance);
    if (!p) return;
    // WhatsApp solo en Prenecesidad; se mira después del alcance para no revelar el área de un prospecto ajeno.
    if (!(await gestiones.canalPermitido(req.body.gest_canal, p.prosp_area_id))) {
      return fail(res, 422, ERROR_CODES.VALIDATION_ERROR, 'El canal WhatsApp solo está disponible en Prenecesidad');
    }
    const g = await gestiones.crear(req.body, req.user.usr_id);
    return created(res, g);
  } catch (e) {
    return next(e);
  }
}
```

- [ ] **Step 5: Verificar que pasan, junto con las demás pruebas de gestiones**

Run: `npx jest tests/gestiones.service.test.js tests/gestiones.routes.test.js tests/gestionesCitaPap.test.js tests/gestionesFirmaHoy.test.js tests/gestionesHomenaje.service.test.js tests/gestionesVenta.service.test.js`
Expected: PASS en todas.

- [ ] **Step 6: Commit**

```bash
git add src/sv/validations/crm.validation.js src/sv/services/gestiones.service.js src/sv/controllers/gestiones.controller.js tests/gestiones.service.test.js tests/gestiones.routes.test.js
git commit -m "feat(sv): canal WhatsApp en las gestiones, solo para prospectos de Prenecesidad

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 2: Frontend — icono del canal en un solo lugar

Worktree del frontend.

**Files:**
- Create: `src/utils/canales.js`
- Modify: `src/components/common/HistorialItem.vue` (líneas 16-18 y 26)
- Modify: `src/views/comun/HistorialClienteCompleto.vue` (líneas 74-76 y 152)
- Test: `src/utils/__tests__/canales.spec.js` (nuevo), `src/components/common/__tests__/HistorialItem.spec.js`

**Interfaces:**
- Produces: `iconoCanal(canal: string|null|undefined) → string`, exportado con nombre desde `@/utils/canales`.

- [ ] **Step 1: Pruebas que fallan**

Create `src/utils/__tests__/canales.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import { iconoCanal } from '@/utils/canales';

describe('iconoCanal', () => {
  it.each([
    ['llamada', '📞'], ['whatsapp', '💬'], ['presencial', '🤝'], ['correo', '✉️'], ['visita_sala', '🏛️']
  ])('%s → %s', (canal, icono) => {
    expect(iconoCanal(canal)).toBe(icono);
  });

  it.each([['sistema'], [''], [null], [undefined], ['toString']])('%p → 📝', (canal) => {
    expect(iconoCanal(canal)).toBe('📝');
  });
});
```

En `src/components/common/__tests__/HistorialItem.spec.js`, dentro del `describe`, después del test `'no lo muestra para una llamada'`, agrega:

```js
  it('muestra 💬 para el canal whatsapp', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'whatsapp' } } });
    expect(w.text()).toContain('💬');
    expect(w.text()).not.toContain('📝');
  });
```

- [ ] **Step 2: Verificar que fallan**

Run: `npx vitest run src/utils/__tests__/canales.spec.js src/components/common/__tests__/HistorialItem.spec.js`
Expected: FAIL.
- `canales.spec` falla porque no encuentra `@/utils/canales`.
- `HistorialItem` falla porque muestra `📝` en lugar de `💬`.

- [ ] **Step 3: Implementar**

Create `src/utils/canales.js`:

```js
/**
 * utils/canales.js — icono de cada canal de gestión, el mismo en todos los
 * historiales. Un canal que no está en la lista se ve con 📝.
 */
const ICONOS = { llamada: '📞', whatsapp: '💬', presencial: '🤝', correo: '✉️', visita_sala: '🏛️' };

export function iconoCanal(canal) {
  return Object.hasOwn(ICONOS, canal) ? ICONOS[canal] : '📝';
}
```

`src/components/common/HistorialItem.vue`:
- Después de `import { fmtFecha, fmtFechaHora, fmtRelativo } from '@/utils/format';` agrega:

```js
import { iconoCanal } from '@/utils/canales';
```

- Reemplaza el computed `iconoCanal` (líneas 16-18) por:

```js
const icono = computed(() => iconoCanal(props.gestion.gest_canal));
```

- En el template, `{{ iconoCanal }}` (línea 26) pasa a ser `{{ icono }}`.

`src/views/comun/HistorialClienteCompleto.vue`:
- Después de `import { fmtFecha, fmtFechaHora, fmtRelativo } from '@/utils/format';` agrega:

```js
import { iconoCanal } from '@/utils/canales';
```

- Borra la función `colorCanal` completa (líneas 74-76).
- En el template, `{{ colorCanal(g.gest_canal) }}` (línea 152) pasa a ser `{{ iconoCanal(g.gest_canal) }}`.
- Confirma que no queda ninguna referencia: `grep -n colorCanal src/views/comun/HistorialClienteCompleto.vue` no debe imprimir nada.

- [ ] **Step 4: Verificar que pasan**

Run: `npx vitest run src/utils/__tests__/canales.spec.js src/components/common/__tests__/HistorialItem.spec.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/canales.js src/utils/__tests__/canales.spec.js src/components/common/HistorialItem.vue src/components/common/__tests__/HistorialItem.spec.js src/views/comun/HistorialClienteCompleto.vue
git commit -m "feat(prenec): icono 💬 para las gestiones por WhatsApp en los historiales

Los dos historiales toman el icono del canal de utils/canales en lugar de
tener cada uno su copia.

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 3: Frontend — WhatsApp en Registrar gestión, solo para Prenecesidad

Worktree del frontend.

**Files:**
- Modify: `src/components/crm/RegistrarGestion.vue`:
  - imports en las líneas 13-31;
  - `ETIQUETAS_CANAL` en la línea 50;
  - `opcCanales` en las líneas 181-185.
- Test: `src/components/crm/__tests__/RegistrarGestion.canal.spec.js` (nuevo)

**Interfaces:**
- Consumes: `useAuthStore().areasAccesibles`, un arreglo de `{ area_id: number, area_codigo: string, … }` que ya existe en `src/stores/useAuthStore.js`, calculado desde `usuario.areas_accesibles`.
- Produces: la ventana envía `gest_canal: 'whatsapp'` cuando se elige WhatsApp. Ese valor lo acepta la Task 1.

- [ ] **Step 1: Pruebas que fallan**

Create `src/components/crm/__tests__/RegistrarGestion.canal.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { registrarVisita: vi.fn() } }));
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { actualizarProductos: vi.fn() } }));

import { useConfigStore } from '@/stores/useConfigStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useGestionesStore } from '@/stores/useGestionesStore';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';

const AREAS = [{ area_id: 1, area_codigo: 'PRENEC' }, { area_id: 2, area_codigo: 'PREV-EMP' }];
const prospecto = (areaId) => ({
  prosp_id: 900, prosp_area_id: areaId, prosp_grupo_id: 1,
  persona: { persona_nombre: 'Marta', persona_telefono_principal: '3001234567' }, productos: []
});

let pinia;
async function abrir(areaId, { areas = AREAS, resumenCliente = null } = {}) {
  pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).usuario = { areas_accesibles: areas };
  useConfigStore(pinia).actual = {
    productos: [], estados: [],
    resultados: [{ resultado_id: 3, resultado_grupo_id: 1, resultado_activo: 1, resultado_orden: 1, resultado_nombre: 'Interesado', resultado_requiere_fecha: 0 }]
  };
  const w = mount(RegistrarGestion, {
    props: { open: false, prospecto: prospecto(areaId), resumenCliente },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  await w.setProps({ open: true });
  return w;
}
const selectCanal = (w) => w.findAll('select')[0];
const canales = (w) => selectCanal(w).findAll('option')
  .filter((o) => o.attributes('value') !== '')
  .map((o) => o.text());

describe('RegistrarGestion: canal WhatsApp', () => {
  beforeEach(() => vi.clearAllMocks());

  it('en Prenecesidad ofrece Llamada, WhatsApp, Presencial y Correo, en ese orden', async () => {
    const w = await abrir(1);
    expect(canales(w)).toEqual(['📞 Llamada', '💬 WhatsApp', '🤝 Presencial', '✉️ Correo']);
  });

  it('en otra área quedan los tres canales de siempre', async () => {
    const w = await abrir(2);
    expect(canales(w)).toEqual(['📞 Llamada', '🤝 Presencial', '✉️ Correo']);
  });

  it('si el área del prospecto no está en las del usuario, no ofrece WhatsApp', async () => {
    const w = await abrir(1, { areas: [{ area_id: 2, area_codigo: 'PREV-EMP' }] });
    expect(canales(w)).not.toContain('💬 WhatsApp');
  });

  it('el canal por defecto sigue siendo Llamada', async () => {
    const w = await abrir(1);
    expect(selectCanal(w).element.value).toBe('llamada');
  });

  it('con WhatsApp no pide duración y envía gest_canal whatsapp', async () => {
    const w = await abrir(1);
    expect(w.text()).toContain('Duración (segundos)');
    await selectCanal(w).setValue('whatsapp');
    expect(w.text()).not.toContain('Duración (segundos)');
    await w.findAll('select')[1].setValue('3');
    await w.findAll('button').find((b) => b.text().trim() === 'Registrar').trigger('click');
    await flushPromises();
    expect(useGestionesStore(pinia).registrar).toHaveBeenCalledWith(expect.objectContaining({
      gest_prosp_id: 900, gest_canal: 'whatsapp', gest_duracion_seg: null
    }));
  });

  it('la última gestión por WhatsApp de otro asesor se lee como 💬 WhatsApp', async () => {
    const w = await abrir(1, { resumenCliente: {
      duenio_nombre: 'Carmen Contreras', estado_nombre: 'Contactado', prox_gestion_fecha: null,
      ultima_gestion: { fecha_hora: '2026-11-30T10:00:00', canal: 'whatsapp', resultado_nombre: 'Interesado' }
    } });
    expect(w.text()).toContain('💬 WhatsApp');
  });
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `npx vitest run src/components/crm/__tests__/RegistrarGestion.canal.spec.js`
Expected: FAIL en las pruebas de Prenecesidad (no está WhatsApp), en la del envío y en la de la última gestión, que hoy muestra `whatsapp`.

- [ ] **Step 3: Implementar**

En `src/components/crm/RegistrarGestion.vue`:
- Después de `import { useConfigStore } from '@/stores/useConfigStore';` agrega:

```js
import { useAuthStore } from '@/stores/useAuthStore';
```

- Después de `const config = useConfigStore();` agrega:

```js
const auth = useAuthStore();
```

- `ETIQUETAS_CANAL` (línea 50) pasa a ser:

```js
const ETIQUETAS_CANAL = { llamada: '📞 Llamada', whatsapp: '💬 WhatsApp', presencial: '🤝 Presencial', correo: '✉️ Correo', visita_sala: '🏛️ Visita en sala' };
```

- Reemplaza la constante `opcCanales` (líneas 181-185) por:

```js
// WhatsApp es solo de Prenecesidad (spec 2026-11-30): se ofrece según el área
// del prospecto. El backend aplica la misma regla.
const esDePrenec = computed(() => {
  const areaId = props.prospecto?.prosp_area_id;
  return auth.areasAccesibles.some((a) => a.area_id === areaId && a.area_codigo === 'PRENEC');
});

const opcCanales = computed(() => [
  { value: 'llamada', label: '📞 Llamada' },
  ...(esDePrenec.value ? [{ value: 'whatsapp', label: '💬 WhatsApp' }] : []),
  { value: 'presencial', label: '🤝 Presencial' },
  { value: 'correo', label: '✉️ Correo' }
]);
```

  El template (`:options="opcCanales"`) no cambia.

- [ ] **Step 4: Verificar que pasan, con las demás pruebas de la ventana**

Run: `npx vitest run src/components/crm/__tests__/RegistrarGestion.canal.spec.js src/components/crm/__tests__/RegistrarGestion.productos.spec.js src/components/crm/__tests__/RegistrarGestion.sala.spec.js src/components/crm/__tests__/RegistrarGestion.venta.spec.js`
Expected: PASS en todas.

Run: `npx vitest run` y `npm run build`
Expected: toda la suite en verde y el build sin errores.

- [ ] **Step 5: Commit**

```bash
git add src/components/crm/RegistrarGestion.vue src/components/crm/__tests__/RegistrarGestion.canal.spec.js
git commit -m "feat(prenec): canal WhatsApp en Registrar gestión para clientes de Prenecesidad

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 4: Verificación (la hace el controlador, no un subagente)

- [ ] **Step 1: Suites completas**
  - Backend: `npx jest 2>&1 | tail -40`. Solo pueden fallar las suites de base o las intermitentes de las Global Constraints.
  - Frontend: `npx vitest run` y `npm run build`.
- [ ] **Step 2: Revisión final de toda la rama**
  - La revisión final la hace el revisor de código.
  - Después se pasa a la publicación con el sí del usuario: backend (`deploy-mantix`) y después GenFlow. Puede salir junto con el bloque 3.
