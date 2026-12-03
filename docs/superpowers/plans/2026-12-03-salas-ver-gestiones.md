# Ver gestiones del cliente desde Salas · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En `/prenec/salas`, cada sala con cliente vinculado tiene un botón "Ver gestiones" que muestra el historial completo de ese cliente, de cualquier asesor.

**Architecture:**
- **Backend:** una ruta propia de Salas, `GET /salas/homenajes/:id/gestiones`. Usa el mismo permiso de la lista de Salas, exige que el homenaje esté en curso y que la sala tenga cliente, y devuelve `gestiones.historial()`, la misma consulta de la ficha.
- **GenFlow:** una ventana nueva (`GestionesSalaModal`) pinta ese historial con `HistorialItem`, sin "Ver firma", y pagina con "Cargar más".
- El permiso general de `/gestiones` no cambia.

**Tech Stack:**
- Backend: Express 4, Sequelize 6, Joi 18, Jest y supertest.
- GenFlow: Vue 3 `<script setup>`, Pinia, Vitest con happy-dom, @vue/test-utils y @pinia/testing.

**Spec:** `docs/superpowers/specs/2026-12-03-salas-ver-gestiones-design.md` (commit 13f0963).

**Worktrees** (rama `feat/salas-ver-gestiones` en los dos):
- Backend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-ver-gestiones` (desde origin/main 873b795)
- GenFlow: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-ver-gestiones` (desde acf4b2e + spec)

## Global Constraints

**Ruta y validación:**
- Ruta: `GET /api/sv/salas/homenajes/:id/gestiones?page=1&limit=20`.
- `page`: entero desde 1, 1 por omisión.
- `limit`: entero de 1 a 50, 20 por omisión.

**Servicio:**
- Se llama `salas.service.historialCliente(homenajeId, user, { page, limit })`. No `gestiones`: ese nombre ya es el módulo importado.
- Permiso: `exigirAcceso(user, cat)`, el mismo de la lista de Salas. Sin chequeo de rol.
- Homenaje: `homenajeEnCurso(homenajeId)`. Si no existe, 404 `HOMENAJE_NO_ENCONTRADO`; si terminó, 409 `HOMENAJE_CERRADO`.
- Sala sin vínculo: 409 `SIN_ATENDER` con el mensaje exacto "Esta sala todavía no tiene un cliente vinculado".
- Devuelve tal cual `gestiones.historial(vinculo.sc_prosp_id, { page, limit })`.
- Log exacto: `[SALA_GESTIONES] homenaje_sala_id=<id> prosp_id=<id> usr_id=<id>`. Solo ids: ni nombres ni teléfonos.

**Lo que no se toca:**
- El permiso de `GET /gestiones?prosp_id=` ni el de la ficha.
- Desde Salas no se pide la imagen de la firma.

**Textos de GenFlow, exactos:**
- Botón: "Ver gestiones".
- Título: "Gestiones del cliente".
- Mientras carga: "Cargando gestiones…" (con el carácter `…`).
- Sin gestiones: "Este cliente todavía no tiene gestiones".
- "Cargar más" y "Reintentar".
- Contratante sin nombre: "Sin nombre registrado".

**Códigos que recargan la lista:** `HOMENAJE_CERRADO`, `HOMENAJE_NO_ENCONTRADO` y `SIN_ATENDER`.

**`data-testid` nuevos:**
- En `SalasVelacion`: `btn-gestiones-<id>`.
- En la ventana: `gestiones-contratante`, `gestiones-etiqueta`, `gestiones-cargando`, `gestiones-vacio`, `gestiones-lista`, `gestiones-error`, `gestiones-reintentar` y `gestiones-mas`.

**Reglas de trabajo:**
- Comentarios y mensajes en español, como el resto del código.
- Nunca arrancar `server.js` ni `sequelize.sync` contra la base compartida. Las pruebas del backend usan solo mocks.
- No hacer push. Cada commit termina con la línea `Co-Authored-By:` del modelo que lo escribe, por ejemplo `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

---

## Archivos

**Backend** (`.wt/mantix-backend-ver-gestiones`):
- Modificar `src/sv/validations/salas.validation.js`: schema `gestiones`.
- Modificar `src/sv/services/salas.service.js`: `historialCliente`.
- Modificar `src/sv/controllers/salas.controller.js`: handler `gestiones`.
- Modificar `src/sv/routes/salas.routes.js`: la ruta.
- Pruebas: `tests/salas.service.test.js` y `tests/salas.routes.test.js`.

**GenFlow** (`.wt/crm-frontend-ver-gestiones`):
- Modificar `src/components/common/HistorialItem.vue`: prop `conVerFirma`.
- Modificar `src/api/salasApi.js`: `gestiones`.
- Crear `src/components/salas/GestionesSalaModal.vue`.
- Modificar `src/views/prenecesidad/SalasVelacion.vue`: botón y ventana.
- Pruebas:
  - `src/components/common/__tests__/HistorialItem.spec.js`
  - `src/api/__tests__/salasApi.spec.js`
  - `src/components/salas/__tests__/GestionesSalaModal.spec.js` (nuevo)
  - `src/views/prenecesidad/__tests__/SalasVelacion.spec.js`

---

### Task 1: Backend · ruta del historial del cliente de una sala

**Files:**
- Modify: `src/sv/validations/salas.validation.js`
- Modify: `src/sv/services/salas.service.js`, a la altura de `registrarVisita` y del `module.exports` final
- Modify: `src/sv/controllers/salas.controller.js`
- Modify: `src/sv/routes/salas.routes.js`
- Test: `tests/salas.service.test.js`, `tests/salas.routes.test.js`

Todo se trabaja en `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-ver-gestiones`.

**Interfaces:**
- Consumes:
  - `gestiones.historial(prospId, { page, limit })` de `src/sv/services/gestiones.service.js`. Ya existe y devuelve `{ items, total, page, limit, hasMore }`.
  - De `salas.service.js`: `catalogos()`, `exigirAcceso(user, cat)` y `homenajeEnCurso(homenajeId)`.
- Produces: `GET /api/sv/salas/homenajes/:id/gestiones`, que responde `{ success: true, data: { items, total, page, limit, hasMore } }`. Los errores salen como `{ success: false, error, message }`.

- [ ] **Step 1: Pruebas del servicio, que deben fallar**

En `tests/salas.service.test.js`, cambia el mock de `gestiones.service` (al principio del archivo, junto a los demás `jest.mock`) para que también tenga `historial`:

```js
jest.mock('../src/sv/services/gestiones.service', () => ({ crear: jest.fn(), historial: jest.fn() }));
```

Agrega al final del archivo:

```js
describe('historialCliente', () => {
  const gestionesSvc = require('../src/sv/services/gestiones.service');
  const logger = require('../src/utils/logger');
  const PAGINA = { items: [{ gest_id: 1 }], total: 1, page: 2, limit: 5, hasMore: false };

  function salaConCliente() {
    repo.obtener.mockResolvedValue(H(57));
    M.SvSalaContratante.findOne.mockResolvedValue({ sc_homenaje_sala_id: 57, sc_prosp_id: 901 });
    gestionesSvc.historial.mockResolvedValue(PAGINA);
  }

  test('403 para un usuario sin acceso a Prenecesidad', async () => {
    await esperarError(salas.historialCliente(57, AJENO, { page: 1, limit: 20 }), 'FORBIDDEN', 403);
    expect(repo.obtener).not.toHaveBeenCalled();
    expect(gestionesSvc.historial).not.toHaveBeenCalled();
  });

  test('404 si el homenaje no existe', async () => {
    repo.obtener.mockResolvedValue(null);
    await esperarError(salas.historialCliente(57, ASESOR, { page: 1, limit: 20 }), 'HOMENAJE_NO_ENCONTRADO', 404);
    expect(gestionesSvc.historial).not.toHaveBeenCalled();
  });

  test('409 HOMENAJE_CERRADO si el homenaje ya terminó', async () => {
    repo.obtener.mockResolvedValue(H(57, { estado: 'FINALIZADO' }));
    await esperarError(salas.historialCliente(57, ASESOR, { page: 1, limit: 20 }), 'HOMENAJE_CERRADO', 409);
    expect(gestionesSvc.historial).not.toHaveBeenCalled();
  });

  test('409 SIN_ATENDER si la sala no tiene cliente vinculado', async () => {
    repo.obtener.mockResolvedValue(H(57));
    M.SvSalaContratante.findOne.mockResolvedValue(null);
    const e = await salas.historialCliente(57, ASESOR, { page: 1, limit: 20 }).then(() => null, (err) => err);
    expect(e).toBeInstanceOf(SalaError);
    expect(e.code).toBe('SIN_ATENDER');
    expect(e.status).toBe(409);
    expect(e.message).toBe('Esta sala todavía no tiene un cliente vinculado');
    expect(M.SvSalaContratante.findOne).toHaveBeenCalledWith({ where: { sc_homenaje_sala_id: 57 } });
    expect(gestionesSvc.historial).not.toHaveBeenCalled();
  });

  test('devuelve el historial del cliente vinculado con la página y el límite pedidos', async () => {
    salaConCliente();
    expect(await salas.historialCliente(57, ASESOR, { page: 2, limit: 5 })).toBe(PAGINA);
    expect(gestionesSvc.historial).toHaveBeenCalledWith(901, { page: 2, limit: 5 });
  });

  test('un supervisor del área también lo ve: no hace falta poder atender', async () => {
    salaConCliente();
    expect(await salas.historialCliente(57, SUPERVISOR, { page: 1, limit: 20 })).toBe(PAGINA);
    expect(gestionesSvc.historial).toHaveBeenCalledWith(901, { page: 1, limit: 20 });
  });

  test('deja el rastro [SALA_GESTIONES] solo con ids', async () => {
    salaConCliente();
    await salas.historialCliente(57, ASESOR, { page: 1, limit: 20 });
    expect(logger.info).toHaveBeenCalledWith('[SALA_GESTIONES] homenaje_sala_id=57 prosp_id=901 usr_id=7');
  });
});
```

- [ ] **Step 2: Comprobar que fallan**

Run: `npx jest tests/salas.service.test.js -t historialCliente`
Expected: FAIL con `salas.historialCliente is not a function`.

- [ ] **Step 3: Implementar `historialCliente`**

En `src/sv/services/salas.service.js`, agrega después de `registrarVisita` (antes de `module.exports`):

```js
// Historial completo del cliente vinculado a una sala en curso (spec 2026-12-03):
// todas sus gestiones, de cualquier asesor y canal. El permiso es el de la lista de
// Salas, no el de la ficha; el permiso general de /gestiones no cambia.
async function historialCliente(homenajeId, user, { page = 1, limit = 20 } = {}) {
  const cat = await catalogos();
  exigirAcceso(user, cat);
  await homenajeEnCurso(homenajeId);

  const vinculo = await SvSalaContratante.findOne({ where: { sc_homenaje_sala_id: homenajeId } });
  if (!vinculo) throw new SalaError('SIN_ATENDER', 409, 'Esta sala todavía no tiene un cliente vinculado');

  const r = await gestiones.historial(vinculo.sc_prosp_id, { page, limit });
  logger.info(`[SALA_GESTIONES] homenaje_sala_id=${homenajeId} prosp_id=${vinculo.sc_prosp_id} usr_id=${user.usr_id}`);
  return r;
}
```

Y cambia el `module.exports` final por:

```js
module.exports = { listar, obtener, servicios, atender, registrarVisita, historialCliente, SalaError };
```

- [ ] **Step 4: Comprobar que pasan**

Run: `npx jest tests/salas.service.test.js`
Expected: PASS, el archivo completo.

- [ ] **Step 5: Pruebas de la ruta, que deben fallar**

En `tests/salas.routes.test.js`, cambia el mock del servicio para incluir `historialCliente`:

```js
jest.mock('../src/sv/services/salas.service', () => ({
  listar: jest.fn(), obtener: jest.fn(), servicios: jest.fn(), atender: jest.fn(), registrarVisita: jest.fn(),
  historialCliente: jest.fn()
}));
```

Agrega estas pruebas dentro de `describe('rutas /sv/salas', …)`, antes de la última (`un error inesperado llega al manejador…`):

```js
  test('GET /homenajes/:id/gestiones pasa id, usuario, página y límite como números', async () => {
    const pagina = { items: [{ gest_id: 1 }], total: 1, page: 2, limit: 5, hasMore: false };
    salas.historialCliente.mockResolvedValue(pagina);
    const r = await request(app()).get('/api/sv/salas/homenajes/57/gestiones?page=2&limit=5');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: pagina });
    expect(salas.historialCliente).toHaveBeenCalledWith(57, ASESOR, { page: 2, limit: 5 });
  });

  test('GET /homenajes/:id/gestiones sin page ni limit toma 1 y 20', async () => {
    salas.historialCliente.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20, hasMore: false });
    const r = await request(app()).get('/api/sv/salas/homenajes/57/gestiones');
    expect(r.status).toBe(200);
    expect(salas.historialCliente).toHaveBeenCalledWith(57, ASESOR, { page: 1, limit: 20 });
  });

  test.each(['limit=51', 'page=0', 'limit=abc'])('GET /homenajes/:id/gestiones con %s responde 422', async (q) => {
    const r = await request(app()).get(`/api/sv/salas/homenajes/57/gestiones?${q}`);
    expect(r.status).toBe(422);
    expect(r.body.error).toBe('VALIDATION_ERROR');
    expect(salas.historialCliente).not.toHaveBeenCalled();
  });

  test('GET /homenajes/:id/gestiones con id no numérico responde 404 sin llamar al servicio', async () => {
    const r = await request(app()).get('/api/sv/salas/homenajes/abc/gestiones');
    expect(r.status).toBe(404);
    expect(r.body.error).toBe('HOMENAJE_NO_ENCONTRADO');
    expect(salas.historialCliente).not.toHaveBeenCalled();
  });

  test('GET /homenajes/:id/gestiones responde un SalaError con su código', async () => {
    salas.historialCliente.mockRejectedValue(new SalaError('SIN_ATENDER', 409, 'Esta sala todavía no tiene un cliente vinculado'));
    const r = await request(app()).get('/api/sv/salas/homenajes/57/gestiones');
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ success: false, error: 'SIN_ATENDER', message: 'Esta sala todavía no tiene un cliente vinculado' });
  });
```

- [ ] **Step 6: Comprobar que fallan**

Run: `npx jest tests/salas.routes.test.js -t gestiones`
Expected: FAIL. La ruta no existe todavía, así que responde 404 donde se espera 200, 422 o 409.

- [ ] **Step 7: Validación, controlador y ruta**

En `src/sv/validations/salas.validation.js`, agrega antes de `module.exports`:

```js
// Página del historial del cliente de una sala (GET /homenajes/:id/gestiones).
const gestiones = Joi.object({
  page:  Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(20)
});
```

y cambia el export por:

```js
module.exports = { atender, visita, gestiones };
```

En `src/sv/controllers/salas.controller.js`, agrega después de `registrarVisita`:

```js
async function gestiones(req, res, next) {
  const id = idDe(req);
  if (!id) return noEncontrado(res);
  try {
    return ok(res, await salas.historialCliente(id, req.user, { page: req.query.page, limit: req.query.limit }));
  } catch (e) { return responderError(e, res, next); }
}
```

y cambia el export por:

```js
module.exports = { listar, obtener, servicios, atender, registrarVisita, gestiones };
```

En `src/sv/routes/salas.routes.js`, agrega después de `router.get ('/homenajes/:id', ctrl.obtener);`:

```js
router.get ('/homenajes/:id/gestiones', validate(v.gestiones, 'query'), ctrl.gestiones);
```

- [ ] **Step 8: Comprobar que pasan**

Run: `npx jest tests/salas.service.test.js tests/salas.routes.test.js`
Expected: PASS, los dos archivos completos.

- [ ] **Step 9: Suite completa**

Run: `npx jest 2>&1 | grep -E "^(FAIL|Tests:|Test Suites:)"`

Expected: fallan solo las 5 suites que ya fallaban antes de este cambio:
- `test/grupoIndivII.test.js`
- `tests/afiliadoEmpresaAccess.test.js`
- `tests/invitacion.service.test.js`
- `src/masajes/__tests__/adapters.test.js`
- `src/masajes/__tests__/adapters.n8n.test.js`

Ninguna suite de salas puede fallar.

- [ ] **Step 10: Commit**

```bash
git add src/sv/validations/salas.validation.js src/sv/services/salas.service.js src/sv/controllers/salas.controller.js src/sv/routes/salas.routes.js tests/salas.service.test.js tests/salas.routes.test.js
git commit -m "feat(sv): Salas devuelve el historial del cliente vinculado a una sala en curso

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 2: GenFlow · ventana "Gestiones del cliente"

**Files:**
- Modify: `src/components/common/HistorialItem.vue`
- Modify: `src/api/salasApi.js`
- Create: `src/components/salas/GestionesSalaModal.vue`
- Test: `src/components/common/__tests__/HistorialItem.spec.js`, `src/api/__tests__/salasApi.spec.js`, `src/components/salas/__tests__/GestionesSalaModal.spec.js` (nuevo)

Todo se trabaja en `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-ver-gestiones`.

**Interfaces:**
- Consumes:
  - La ruta de la Task 1, `GET /salas/homenajes/:id/gestiones`. Responde `{ success: true, data: { items, total, page, limit, hasMore } }`, o un error `{ response: { data: { error, message } } }`.
  - `BaseModal` (props `open` y `title`; emite `close`).
  - `BaseButton` (props `variant`, `size` y `loading`).
  - `useToastStore().warning(msg)` y `useApiError().extract(e)`.
- Produces:
  - `salasApi.gestiones(id, params)`, que devuelve el cuerpo de la respuesta.
  - `GestionesSalaModal`, con props `open` (Boolean), `homenaje` (Object o null) y `etiqueta` (String); emite `close` y `recargar`.
  - `HistorialItem`, con la prop `conVerFirma` (Boolean, `true` por omisión).

- [ ] **Step 1: Pruebas de `HistorialItem` y `salasApi`, que deben fallar**

En `src/components/common/__tests__/HistorialItem.spec.js`, agrega dentro del `describe('HistorialItem', …)`, al final:

```js
  it('con con-ver-firma en false dice quién firmó pero no ofrece Ver firma', () => {
    const w = mount(HistorialItem, {
      props: {
        gestion: { ...base, gest_id: 77, gest_canal: 'presencial', firma: { gf_nombre: 'Marta Gómez', gf_created_at: '2026-11-30T10:15:00' } },
        conVerFirma: false
      },
      global: { stubs: { VerFirmaModal: true } }
    });
    expect(w.find('[data-testid="firmada-por"]').text()).toBe('✍️ Firmada por Marta Gómez');
    expect(w.find('[data-testid="ver-firma"]').exists()).toBe(false);
    expect(w.findComponent({ name: 'VerFirmaModal' }).exists()).toBe(false);
  });
```

En `src/api/__tests__/salasApi.spec.js`, agrega dentro del `describe('salasApi', …)`, al final:

```js
  it('gestiones pide la página del historial del cliente de la sala', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { items: [], hasMore: false } } });
    expect(await salasApi.gestiones(57, { page: 2, limit: 20 })).toEqual({ success: true, data: { items: [], hasMore: false } });
    expect(api.get).toHaveBeenCalledWith('/salas/homenajes/57/gestiones', { params: { page: 2, limit: 20 } });
  });
```

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run src/components/common/__tests__/HistorialItem.spec.js src/api/__tests__/salasApi.spec.js`
Expected: FAIL en las dos pruebas nuevas: `ver-firma` todavía existe y `salasApi.gestiones is not a function`.

- [ ] **Step 3: `conVerFirma` y `salasApi.gestiones`**

En `src/components/common/HistorialItem.vue`, cambia `defineProps` por:

```js
const props = defineProps({
  gestion: { type: Object, required: true },
  // Desde Salas se apaga: quien ve la sala no siempre tiene al cliente en su alcance,
  // y la imagen de la firma solo sale para quien lo tiene (spec 2026-12-03).
  conVerFirma: { type: Boolean, default: true }
});
```

En el template, el botón "Ver firma" y el `VerFirmaModal` quedan así (el `<span data-testid="firmada-por">` no cambia):

```html
      <button v-if="conVerFirma" type="button" data-testid="ver-firma" class="text-sage font-semibold hover:underline"
              @click="verFirma = true">Ver firma</button>
    </div>
    <VerFirmaModal v-if="gestion.firma && conVerFirma" :open="verFirma" :gest-id="gestion.gest_id" @close="verFirma = false" />
```

En `src/api/salasApi.js`, agrega al objeto, después de `registrarVisita`. Pon una coma al final de la línea de `registrarVisita`:

```js
  gestiones:       (id, params = {}) => api.get(`/salas/homenajes/${id}/gestiones`, { params }).then(r => r.data)
```

- [ ] **Step 4: Comprobar que pasan**

Run: `npx vitest run src/components/common/__tests__/HistorialItem.spec.js src/api/__tests__/salasApi.spec.js`
Expected: PASS.

- [ ] **Step 5: Pruebas de la ventana, que deben fallar**

Crea `src/components/salas/__tests__/GestionesSalaModal.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { gestiones: vi.fn() } }));

import { salasApi } from '@/api/salasApi';
import GestionesSalaModal from '@/components/salas/GestionesSalaModal.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import { useToastStore } from '@/stores/useToastStore';

const HOMENAJE = { id: 57, contratante_nombre: 'MARTA GOMEZ' };
const ETIQUETA = 'Cliente de Carmen Contreras · Contactado';
const G = (id, extra = {}) => ({
  gest_id: id, gest_fecha_hora: '2026-11-18T10:40:00', gest_canal: 'llamada',
  asesor: { usr_nombre: 'Carmen', usr_apellido: 'Contreras' }, ...extra
});
const PAGINA = (items, hasMore = false, page = 1) => ({ success: true, data: { items, total: items.length, page, limit: 20, hasMore } });
const ERROR = (error, message) => ({ response: { data: { success: false, error, message } } });
const ids = (w) => w.findAllComponents(HistorialItem).map((c) => c.props('gestion').gest_id);

function diferido() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function factory(props = {}) {
  return mount(GestionesSalaModal, {
    props: { open: true, homenaje: HOMENAJE, etiqueta: ETIQUETA, ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

describe('GestionesSalaModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la página 1 y pinta las gestiones sin Ver firma', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([G(2, { gest_comentario: 'Pidió que lo llamen el lunes' }), G(1)]));
    const w = factory();
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenCalledWith(57, { page: 1, limit: 20 });
    expect(w.text()).toContain('Gestiones del cliente');
    expect(w.find('[data-testid="gestiones-contratante"]').text()).toBe('MARTA GOMEZ');
    expect(w.find('[data-testid="gestiones-etiqueta"]').text()).toBe(ETIQUETA);
    expect(ids(w)).toEqual([2, 1]);
    expect(w.findAllComponents(HistorialItem).every((c) => c.props('conVerFirma') === false)).toBe(true);
    expect(w.text()).toContain('Pidió que lo llamen el lunes');
    expect(w.find('[data-testid="gestiones-mas"]').exists()).toBe(false);
  });

  it('sin nombre del contratante dice "Sin nombre registrado"', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([G(1)]));
    const w = factory({ homenaje: { id: 57, contratante_nombre: null } });
    await flushPromises();
    expect(w.find('[data-testid="gestiones-contratante"]').text()).toBe('Sin nombre registrado');
  });

  it('muestra "Cargando gestiones…" mientras llega la primera página', async () => {
    const d = diferido();
    salasApi.gestiones.mockReturnValue(d.promise);
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cargando"]').text()).toBe('Cargando gestiones…');
    d.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cargando"]').exists()).toBe(false);
  });

  it('Cargar más pide la página 2 y la agrega al final', async () => {
    salasApi.gestiones
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], true))
      .mockResolvedValueOnce(PAGINA([G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenLastCalledWith(57, { page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 2, 1]);
    expect(w.find('[data-testid="gestiones-mas"]').exists()).toBe(false);
  });

  it('sin gestiones lo dice', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-vacio"]').text()).toBe('Este cliente todavía no tiene gestiones');
    expect(w.find('[data-testid="gestiones-lista"]').exists()).toBe(false);
  });

  it.each(['HOMENAJE_CERRADO', 'HOMENAJE_NO_ENCONTRADO', 'SIN_ATENDER'])('con %s avisa y pide recargar la lista', async (codigo) => {
    salasApi.gestiones.mockRejectedValue(ERROR(codigo, 'Mensaje del servidor'));
    const w = factory();
    await flushPromises();
    expect(useToastStore().warning).toHaveBeenCalledWith('Mensaje del servidor');
    expect(w.emitted('recargar')).toHaveLength(1);
    expect(w.find('[data-testid="gestiones-error"]').exists()).toBe(false);
  });

  it('con otro error muestra el mensaje y Reintentar vuelve a pedir la misma página', async () => {
    salasApi.gestiones
      .mockRejectedValueOnce(ERROR('INTERNAL_ERROR', 'Error interno'))
      .mockResolvedValueOnce(PAGINA([G(1)]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-error"]').text()).toContain('Error interno');
    expect(w.emitted('recargar')).toBeUndefined();
    await w.find('[data-testid="gestiones-reintentar"]').trigger('click');
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenCalledTimes(2);
    expect(salasApi.gestiones).toHaveBeenLastCalledWith(57, { page: 1, limit: 20 });
    expect(w.find('[data-testid="gestiones-error"]').exists()).toBe(false);
    expect(ids(w)).toEqual([1]);
  });

  it('si falla Cargar más conserva lo cargado y Reintentar pide la página 2', async () => {
    salasApi.gestiones
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], true))
      .mockRejectedValueOnce(ERROR('INTERNAL_ERROR', 'Error interno'))
      .mockResolvedValueOnce(PAGINA([G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(ids(w)).toEqual([3, 2]);
    expect(w.find('[data-testid="gestiones-error"]').text()).toContain('Error interno');
    await w.find('[data-testid="gestiones-reintentar"]').trigger('click');
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenLastCalledWith(57, { page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 2, 1]);
  });

  it('una respuesta que llega después de cerrar no se pinta al volver a abrir', async () => {
    const vieja = diferido();
    const nueva = diferido();
    salasApi.gestiones.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
    const w = factory();
    await flushPromises();
    await w.setProps({ open: false });
    vieja.resolve(PAGINA([G(1)]));
    await flushPromises();
    await w.setProps({ open: true });
    await flushPromises();
    expect(ids(w)).toEqual([]);
    expect(w.find('[data-testid="gestiones-cargando"]').exists()).toBe(true);
  });

  it('al pasar a otra sala descarta la respuesta de la anterior', async () => {
    const primera = diferido();
    salasApi.gestiones
      .mockReturnValueOnce(primera.promise)
      .mockResolvedValueOnce(PAGINA([G(9)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ homenaje: { id: 58, contratante_nombre: 'JUAN RUIZ' } });
    await flushPromises();
    primera.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenLastCalledWith(58, { page: 1, limit: 20 });
    expect(ids(w)).toEqual([9]);
  });

  it('cerrar la ventana emite close', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    w.findComponent(BaseModal).vm.$emit('close');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
```

- [ ] **Step 6: Comprobar que fallan**

Run: `npx vitest run src/components/salas/__tests__/GestionesSalaModal.spec.js`
Expected: FAIL, porque no se puede resolver `@/components/salas/GestionesSalaModal.vue`.

- [ ] **Step 7: Crear la ventana**

Crea `src/components/salas/GestionesSalaModal.vue`:

```vue
<script setup>
/**
 * GestionesSalaModal.vue — historial completo del cliente vinculado a una sala de
 * velación en curso, de cualquier asesor y canal (spec 2026-12-03). Lo pide a
 * GET /salas/homenajes/:id/gestiones: el permiso es el de la lista de Salas y no el
 * de la ficha, por eso no ofrece "Ver firma".
 */
import { ref, watch } from 'vue';
import { salasApi } from '@/api/salasApi';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';

const props = defineProps({
  open: { type: Boolean, required: true },
  homenaje: { type: Object, default: null },
  etiqueta: { type: String, default: '' }
});
const emit = defineEmits(['close', 'recargar']);

const toast = useToastStore();
const { extract } = useApiError();

// Los mismos de CODIGOS_RECARGA en SalasVelacion: la sala ya no está como la lista la muestra.
const CODIGOS_RECARGA = ['HOMENAJE_CERRADO', 'HOMENAJE_NO_ENCONTRADO', 'SIN_ATENDER'];
const LIMITE = 20;

const items = ref([]);
const pagina = ref(0);      // última página cargada; la siguiente es pagina + 1
const hayMas = ref(false);
const cargando = ref(false);
const error = ref(null);    // mensaje de un error que se puede reintentar
let pedido = 0;             // solo se aplica la respuesta del último pedido

async function pedirSiguiente() {
  const id = props.homenaje?.id;
  if (!id) return;
  const n = pagina.value + 1;
  const actual = ++pedido;
  cargando.value = true;
  error.value = null;
  try {
    const datos = (await salasApi.gestiones(id, { page: n, limit: LIMITE })).data;
    if (actual !== pedido) return;
    items.value = [...items.value, ...(datos.items || [])];
    pagina.value = n;
    hayMas.value = !!datos.hasMore;
  } catch (e) {
    if (actual !== pedido) return;
    if (CODIGOS_RECARGA.includes(e?.response?.data?.error)) {
      toast.warning(extract(e));
      emit('recargar');
      return;
    }
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

// Al abrir, al cerrar o al cambiar de sala: lo que esté en camino se descarta
// y la lista vuelve a empezar desde la página 1.
watch(() => [props.open, props.homenaje?.id], ([abierto]) => {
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
    <div v-if="homenaje" class="mb-4 text-sm">
      <div data-testid="gestiones-contratante" class="font-semibold text-text1">
        {{ homenaje.contratante_nombre || 'Sin nombre registrado' }}
      </div>
      <div v-if="etiqueta" data-testid="gestiones-etiqueta" class="text-xs text-text3">{{ etiqueta }}</div>
    </div>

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

- [ ] **Step 8: Comprobar que pasan**

Run: `npx vitest run src/components/salas/__tests__/GestionesSalaModal.spec.js src/components/common/__tests__/HistorialItem.spec.js src/api/__tests__/salasApi.spec.js`
Expected: PASS, los tres archivos.

- [ ] **Step 9: Commit**

```bash
git add src/components/common/HistorialItem.vue src/api/salasApi.js src/components/salas/GestionesSalaModal.vue src/components/common/__tests__/HistorialItem.spec.js src/api/__tests__/salasApi.spec.js src/components/salas/__tests__/GestionesSalaModal.spec.js
git commit -m "feat(crm): ventana con el historial del cliente de una sala de velación

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 3: GenFlow · botón "Ver gestiones" en cada sala

**Files:**
- Modify: `src/views/prenecesidad/SalasVelacion.vue`
- Test: `src/views/prenecesidad/__tests__/SalasVelacion.spec.js`

Todo se trabaja en `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-ver-gestiones`.

**Interfaces:**
- Consumes: `GestionesSalaModal` de la Task 2, con props `open`, `homenaje` y `etiqueta`, que emite `close` y `recargar`. También usa `etiqueta(h)` y `cargar()`, que ya existen en `SalasVelacion.vue`.
- Produces: el botón `btn-gestiones-<id>` en cada tarjeta con `h.cliente`.

- [ ] **Step 1: Pruebas, que deben fallar**

En `src/views/prenecesidad/__tests__/SalasVelacion.spec.js`:

1. Agrega el import, junto a los demás imports de componentes:

```js
import GestionesSalaModal from '@/components/salas/GestionesSalaModal.vue';
```

2. En `factory()`, agrega `GestionesSalaModal: true` a los stubs:

```js
      stubs: { teleport: true, RegistrarGestion: true, AtenderContratanteModal: true, GestionesSalaModal: true }
```

3. Reemplaza la prueba `it('sin puede_atender no muestra botones', …)` completa por:

```js
  it('sin puede_atender solo muestra Ver gestiones, y solo donde hay cliente', async () => {
    salasApi.listar.mockResolvedValue({ success: true, data: LISTA.map((h) => ({ ...h, puede_atender: false })) });
    const w = factory();
    await flushPromises();
    expect(w.findAll('[data-testid^="btn-"]').map((b) => b.attributes('data-testid')))
      .toEqual(['btn-gestiones-56', 'btn-gestiones-57']);
  });
```

4. Agrega dentro de `describe('SalasVelacion', …)`, al final:

```js
  it('Ver gestiones aparece en las tarjetas con cliente y no en las Sin atender', async () => {
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="btn-gestiones-55"]').exists()).toBe(false);
    expect(w.find('[data-testid="btn-gestiones-56"]').text()).toBe('Ver gestiones');
    expect(w.find('[data-testid="btn-gestiones-57"]').text()).toBe('Ver gestiones');
    expect(w.find('[data-testid="btn-ficha-56"]').exists()).toBe(true);
    expect(w.find('[data-testid="btn-visita-57"]').exists()).toBe(true);
  });

  it('Ver gestiones abre la ventana con la sala y su etiqueta, y close la cierra sin recargar', async () => {
    const w = factory();
    await flushPromises();
    const modal = w.findComponent(GestionesSalaModal);
    expect(modal.props('open')).toBe(false);
    await w.find('[data-testid="btn-gestiones-57"]').trigger('click');
    expect(modal.props('open')).toBe(true);
    expect(modal.props('homenaje').id).toBe(57);
    expect(modal.props('etiqueta')).toBe('Cliente de Carmen Contreras · Contactado');
    modal.vm.$emit('close');
    await flushPromises();
    expect(modal.props('open')).toBe(false);
    expect(salasApi.listar).toHaveBeenCalledTimes(1);
  });

  it('cuando la ventana pide recargar, se cierra y recarga la lista', async () => {
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-gestiones-57"]').trigger('click');
    w.findComponent(GestionesSalaModal).vm.$emit('recargar');
    await flushPromises();
    expect(w.findComponent(GestionesSalaModal).props('open')).toBe(false);
    expect(salasApi.listar).toHaveBeenCalledTimes(2);
  });
```

- [ ] **Step 2: Comprobar que fallan**

Run: `npx vitest run src/views/prenecesidad/__tests__/SalasVelacion.spec.js`
Expected: FAIL en las cuatro pruebas nuevas o reemplazadas: el botón `btn-gestiones-*` y la ventana todavía no existen.

- [ ] **Step 3: Botón y ventana en la vista**

En `src/views/prenecesidad/SalasVelacion.vue`:

1. Agrega el import junto a los demás componentes:

```js
import GestionesSalaModal from '@/components/salas/GestionesSalaModal.vue';
```

2. Agrega el estado después de `const visita = ref(null);`:

```js
const viendoGestiones = ref(null); // homenaje cuyo historial del cliente se está viendo
```

3. Agrega la función después de `onSalaCerrada`:

```js
// La sala cambió (terminó o perdió el vínculo) mientras se veían sus gestiones.
function onRecargarGestiones() {
  viendoGestiones.value = null;
  cargar();
}
```

4. En el template, reemplaza el bloque `<div v-if="h.puede_atender" class="pt-1"> … </div>` completo por:

```html
        <div v-if="h.puede_atender || h.cliente" class="pt-1 flex flex-wrap gap-2">
          <template v-if="h.puede_atender">
            <BaseButton v-if="!h.cliente" :data-testid="`btn-atender-${h.id}`"
                        variant="primary" size="sm" @click="atendiendo = h">Atender contratante</BaseButton>
            <BaseButton v-else-if="h.cliente.es_mio" :data-testid="`btn-ficha-${h.id}`"
                        variant="primary" size="sm" @click="irAFicha(h.cliente.prosp_id, h.id)">Abrir ficha</BaseButton>
            <BaseButton v-else :data-testid="`btn-visita-${h.id}`"
                        variant="secondary" size="sm" @click="registrarVisita(h)">Registrar visita</BaseButton>
          </template>
          <BaseButton v-if="h.cliente" :data-testid="`btn-gestiones-${h.id}`"
                      variant="secondary" size="sm" @click="viendoGestiones = h">Ver gestiones</BaseButton>
        </div>
```

5. Agrega la ventana después del `<RegistrarGestion … />`, antes del `</div>` final del template:

```html
    <GestionesSalaModal :open="!!viendoGestiones" :homenaje="viendoGestiones"
                        :etiqueta="viendoGestiones ? etiqueta(viendoGestiones) : ''"
                        @close="viendoGestiones = null"
                        @recargar="onRecargarGestiones" />
```

- [ ] **Step 4: Comprobar que pasan**

Run: `npx vitest run src/views/prenecesidad/__tests__/SalasVelacion.spec.js`
Expected: PASS, el archivo completo.

- [ ] **Step 5: Suite completa y build**

Run: `npx vitest run 2>&1 | tail -5`
Expected: todas pasan (antes de este plan eran 790), sin fallas.

Run: `npm run build 2>&1 | tail -3`
Expected: termina sin errores. El build deja `dist/`; no lo publiques.

- [ ] **Step 6: Commit**

```bash
git add src/views/prenecesidad/SalasVelacion.vue src/views/prenecesidad/__tests__/SalasVelacion.spec.js
git commit -m "feat(crm): botón Ver gestiones en cada sala con cliente vinculado

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```
