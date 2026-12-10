# Panel del supervisor: ver las gestiones de cada asesor — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En `/prenec/supervisor`, el número de gestiones de cada asesor abre una ventana con esas gestiones, del mismo rango del panel.

**Architecture:**
- **Backend:** una ruta nueva, `GET /api/sv/reportes/equipo/gestiones`, en el controlador de reportes. Reusa `asesorAlAlcance` y devuelve las mismas gestiones que cuenta `reporteEquipo`, por páginas y en SQL directo.
- **GenFlow:** `TablaAsesores` emite `ver-gestiones` y `PanelSupervisor` abre `GestionesAsesorModal`. La ventana carga por páginas, como `GestionesClienteModal`, y pinta cada gestión con `HistorialItem`, que gana la prop `fechaCompleta`.

**Tech Stack:** Express 4, Sequelize 6 (`sequelize.query` con replacements), Joi, Jest y supertest; Vue 3 `<script setup>`, Pinia, Vitest con happy-dom y `@vue/test-utils`.

Spec: `docs/superpowers/specs/2026-12-10-gestiones-asesor-design.md` (commit 2e5c3b5).

## Global Constraints

- **Dónde se trabaja:**
  - Backend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-gestiones-asesor`, rama `feat/gestiones-asesor`, desde `origin/main` 211275c.
  - GenFlow: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-gestiones-asesor`, rama `feat/gestiones-asesor`, desde `main` baac82b.
  - El checkout principal de `mantix-backend` lo usan otras sesiones: no se toca.
- **`node_modules`:** en las dos carpetas es un enlace al checkout principal. Nunca se agrega a git. Cada commit agrega los archivos por nombre: nunca `git add -A` ni `git add .`.
- **Nada se conecta:**
  - Nunca se conecta a la base ni al ERP.
  - Nunca se arranca `server.js` ni `sequelize.sync`.
  - Las pruebas usan dobles (`jest.mock` y `vi.mock`).
- **Qué gestiones entran:** las del asesor (`g.gest_asesor_id = :asesorId`) con `g.gest_fecha_hora BETWEEN :inicio AND :fin`, donde `inicio = '<desde> 00:00:00'` y `fin = '<hasta> 23:59:59'`. Sin filtro de área ni de grupo: es la definición del conteo de `reporteEquipo`.
- **Textos exactos del backend:**
  - 403 por rol: `Solo SUPERVISOR+ pueden ver el equipo`.
  - 403 por alcance: `Fuera de tu alcance`.
  - 422 por rango: `La fecha Desde no puede ser mayor que Hasta`.
- **Log:** `[REPORTE_EQUIPO_GESTIONES] usr_id=<quien consulta> asesor_id=<asesor> desde=<desde> hasta=<hasta> total=<total>`, sin nombres ni teléfonos.
- **Textos exactos de GenFlow:**
  - `Gestiones de <nombre>`
  - `<total> gestiones · <desde> → <hasta>`, o `1 gestión · …`, y solo `<desde>` si `desde === hasta`
  - `Sin gestiones en este rango`
  - `Cargando…`
  - `Cargar más`
  - `Reintentar`
  - `Ver cliente`
  - `Sin nombre`
  - `—`
  - `Ver las gestiones de <nombre>`
- **Página:** 20 gestiones por página (`limit` 20). El backend acepta hasta 100.
- **"Ver cliente":** solo si `cliente.area_codigo === 'PRENEC'`. Navega a `{ name: 'prenec-ficha', params: { id: cliente.prosp_id } }` y emite `close`.
- **Estilo:** todos los archivos que se tocan van con punto y coma y con comillas simples, como ya están.
- **Commits:**
  - Cada uno termina con `Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>`, donde `<Modelo>` es el modelo que hace el commit (Haiku, Sonnet u Opus).
  - Sin push.
- **Fallas que ya estaban en el backend (no son de este trabajo):**
  - `src/masajes/__tests__/adapters.n8n.test.js`
  - `src/masajes/__tests__/adapters.test.js`
  - `tests/afiliadoEmpresaAccess.test.js`
  - `tests/invitacion.service.test.js`
  - `test/grupoIndivII.test.js`
  - `tests/publicEventos.routes.test.js` a veces se pasa de tiempo en paralelo; sola, pasa.

## Archivos

| Repo | Archivo | Qué cambia |
|---|---|---|
| backend | `src/sv/services/reportes.service.js` | nueva `gestionesDeAsesor` |
| backend | `tests/reportesEquipoGestiones.service.test.js` | nuevo |
| backend | `src/sv/validations/crm.validation.js` | nuevo esquema `reportes.equipoGestiones` |
| backend | `src/sv/controllers/reportes.controller.js` | nuevo handler `equipoGestiones` |
| backend | `src/sv/routes/reportes.routes.js` | nueva ruta `/equipo/gestiones` |
| backend | `tests/reportes.routes.test.js` | pruebas de la ruta nueva |
| GenFlow | `src/api/reportesApi.js` | nueva `equipoGestiones` |
| GenFlow | `src/components/common/HistorialItem.vue` | prop `fechaCompleta` |
| GenFlow | `src/components/common/__tests__/HistorialItem.spec.js` | pruebas de la prop |
| GenFlow | `src/components/dashboard/GestionesAsesorModal.vue` | nuevo |
| GenFlow | `src/components/dashboard/__tests__/GestionesAsesorModal.spec.js` | nuevo |
| GenFlow | `src/components/dashboard/TablaAsesores.vue` | botón y evento `ver-gestiones` |
| GenFlow | `src/components/dashboard/__tests__/TablaAsesores.spec.js` | pruebas del botón |
| GenFlow | `src/views/prenecesidad/PanelSupervisor.vue` | abre la ventana |
| GenFlow | `src/views/prenecesidad/__tests__/PanelSupervisor.gestiones.spec.js` | nuevo |

---

### Task 1: Backend · servicio `gestionesDeAsesor`

Carpeta: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-gestiones-asesor`.

**Files:**
- Modify: `src/sv/services/reportes.service.js`. Agrega una función y la exporta; lo demás no cambia.
- Create: `tests/reportesEquipoGestiones.service.test.js`

**Interfaces:**
- Produces: `reportes.gestionesDeAsesor(asesorId: number, { desde: 'YYYY-MM-DD', hasta: 'YYYY-MM-DD', page: number, limit: number })` → `Promise<{ desde, hasta, total: number, page, limit, hasMore: boolean, items: Gestion[] }>`.
  - `Gestion` = `{ gest_id, gest_fecha_hora, gest_canal, gest_comentario, gest_duracion_seg, gest_prox_fecha, gest_prox_hora, gest_motivo_no_compra, resultado: { resultado_nombre, resultado_es_positivo: boolean } | null, estadoNuevo: { estado_nombre, estado_color_hex } | null, firma: { gf_nombre } | null, cliente: { prosp_id: number, nombre: string | null, telefono: string | null, area_codigo: string | null } }`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `tests/reportesEquipoGestiones.service.test.js`:

```js
/** Gestiones de un asesor para el panel del supervisor (spec 2026-12-10). SQL directo, solo lee. */
jest.mock('../src/sv/services/ventas.service', () => ({ metricasPorAsesor: jest.fn(), areaRegistraVentas: jest.fn() }));
jest.mock('../src/sv/models', () => ({ sequelize: { query: jest.fn() } }));

const { QueryTypes } = require('sequelize');
const M = require('../src/sv/models');
const reportes = require('../src/sv/services/reportes.service');

const RANGO = { desde: '2026-12-01', hasta: '2026-12-10', page: 1, limit: 20 };

// Cada consulta se reconoce por un pedazo de su SQL.
const TOTAL = /SELECT COUNT\(\*\) AS total/;
const FILAS = /LIMIT :limit OFFSET :offset/;

function responder({ total = 0, filas = [] } = {}) {
  M.sequelize.query.mockImplementation(async (sql) => {
    if (FILAS.test(sql)) return filas;
    if (TOTAL.test(sql)) return [{ total }];
    throw new Error(`consulta inesperada: ${sql}`);
  });
}
const llamada = (re) => M.sequelize.query.mock.calls.find(([sql]) => re.test(sql));

const FILA = {
  gest_id: 501, gest_prosp_id: 12, gest_fecha_hora: new Date('2026-12-10T15:20:00Z'), gest_canal: 'llamada',
  gest_comentario: 'Pidió que la llamen el lunes', gest_duracion_seg: 95,
  gest_prox_fecha: '2026-12-14', gest_prox_hora: '09:00:00', gest_motivo_no_compra: null,
  resultado_nombre: 'Interesado', resultado_es_positivo: 1,
  estado_nombre: 'Interesado', estado_color_hex: '#1A5C8A', gf_nombre: null,
  persona_nombre: 'Ana', persona_apellido: 'Ruiz', persona_telefono_principal: '3001234567', area_codigo: 'PRENEC'
};

beforeEach(() => {
  jest.resetAllMocks();
  responder();
});

describe('gestionesDeAsesor', () => {
  test('cuenta y pide la página con la misma condición del conteo del panel', async () => {
    responder({ total: 3, filas: [FILA] });
    await reportes.gestionesDeAsesor(7, RANGO);
    for (const re of [TOTAL, FILAS]) {
      const [sql, opts] = llamada(re);
      expect(sql).toContain('g.gest_asesor_id = :asesorId AND g.gest_fecha_hora BETWEEN :inicio AND :fin');
      expect(opts.replacements).toEqual(expect.objectContaining({
        asesorId: 7, inicio: '2026-12-01 00:00:00', fin: '2026-12-10 23:59:59'
      }));
      expect(opts.type).toBe(QueryTypes.SELECT);
    }
  });

  test('ordena de la más reciente a la más antigua', async () => {
    responder({ total: 1, filas: [FILA] });
    await reportes.gestionesDeAsesor(7, RANGO);
    expect(llamada(FILAS)[0]).toMatch(/ORDER BY g\.gest_fecha_hora DESC, g\.gest_id DESC/);
  });

  test('trae resultado, estado, firma, cliente y área con LEFT JOIN', async () => {
    responder({ total: 1, filas: [FILA] });
    await reportes.gestionesDeAsesor(7, RANGO);
    const sql = llamada(FILAS)[0];
    for (const join of [
      'LEFT JOIN sv_cfg_resultados_gestion r ON r.resultado_id = g.gest_resultado_id',
      'LEFT JOIN sv_cfg_estados_gestion e    ON e.estado_id = g.gest_estado_nuevo_id',
      'LEFT JOIN sv_crm_gestiones_firmas f   ON f.gf_gest_id = g.gest_id',
      'LEFT JOIN sv_crm_prospectos p         ON p.prosp_id = g.gest_prosp_id',
      'LEFT JOIN sv_crm_personas pe          ON pe.persona_id = p.prosp_persona_id',
      'LEFT JOIN sv_cfg_areas_negocio a      ON a.area_id = p.prosp_area_id'
    ]) expect(sql).toContain(join);
  });

  test('la próxima cita sale como texto desde MySQL', async () => {
    responder({ total: 1, filas: [FILA] });
    await reportes.gestionesDeAsesor(7, RANGO);
    expect(llamada(FILAS)[0]).toContain("DATE_FORMAT(g.gest_prox_fecha, '%Y-%m-%d') AS gest_prox_fecha");
  });

  test.each([[1, 20, 0], [2, 20, 20], [3, 50, 100]])('la página %i de %i salta %i filas', async (page, limit, offset) => {
    responder({ total: 500, filas: [] });
    await reportes.gestionesDeAsesor(7, { ...RANGO, page, limit });
    expect(llamada(FILAS)[1].replacements).toEqual(expect.objectContaining({ limit, offset }));
  });

  test('sin gestiones no pide la página', async () => {
    responder({ total: 0 });
    const r = await reportes.gestionesDeAsesor(7, RANGO);
    expect(llamada(FILAS)).toBeUndefined();
    expect(r).toEqual({ desde: '2026-12-01', hasta: '2026-12-10', total: 0, page: 1, limit: 20, hasMore: false, items: [] });
  });

  test.each([[45, 1, true], [45, 2, true], [45, 3, false], [40, 2, false], ['12', 1, false]])(
    'total %p, página %i: hasMore %s', async (total, page, hasMore) => {
      responder({ total, filas: [FILA] });
      const r = await reportes.gestionesDeAsesor(7, { ...RANGO, page });
      expect(r.hasMore).toBe(hasMore);
      expect(r.total).toBe(Number(total));
    });

  test('arma cada gestión con la forma de HistorialItem y el cliente', async () => {
    responder({ total: 1, filas: [FILA] });
    const r = await reportes.gestionesDeAsesor(7, RANGO);
    expect(r.items).toEqual([{
      gest_id: 501, gest_fecha_hora: FILA.gest_fecha_hora, gest_canal: 'llamada',
      gest_comentario: 'Pidió que la llamen el lunes', gest_duracion_seg: 95,
      gest_prox_fecha: '2026-12-14', gest_prox_hora: '09:00:00', gest_motivo_no_compra: null,
      resultado: { resultado_nombre: 'Interesado', resultado_es_positivo: true },
      estadoNuevo: { estado_nombre: 'Interesado', estado_color_hex: '#1A5C8A' },
      firma: null,
      cliente: { prosp_id: 12, nombre: 'Ana Ruiz', telefono: '3001234567', area_codigo: 'PRENEC' }
    }]);
  });

  test('sin resultado, sin estado y sin datos del cliente quedan en null; la firma trae quién firmó', async () => {
    responder({ total: 1, filas: [{
      ...FILA, resultado_nombre: null, resultado_es_positivo: null, estado_nombre: null, estado_color_hex: null,
      gf_nombre: 'Marta Gómez', persona_nombre: null, persona_apellido: null, persona_telefono_principal: '', area_codigo: null
    }] });
    const [g] = (await reportes.gestionesDeAsesor(7, RANGO)).items;
    expect(g.resultado).toBeNull();
    expect(g.estadoNuevo).toBeNull();
    expect(g.firma).toEqual({ gf_nombre: 'Marta Gómez' });
    expect(g.cliente).toEqual({ prosp_id: 12, nombre: null, telefono: null, area_codigo: null });
  });

  test.each([[0, false], ['0', false], ['1', true], [1, true]])('resultado_es_positivo %p es %s', async (valor, esperado) => {
    responder({ total: 1, filas: [{ ...FILA, resultado_es_positivo: valor }] });
    const [g] = (await reportes.gestionesDeAsesor(7, RANGO)).items;
    expect(g.resultado.resultado_es_positivo).toBe(esperado);
  });

  test('el nombre junta solo lo que hay', async () => {
    responder({ total: 1, filas: [{ ...FILA, persona_nombre: null, persona_apellido: 'Ruiz' }] });
    const [g] = (await reportes.gestionesDeAsesor(7, RANGO)).items;
    expect(g.cliente.nombre).toBe('Ruiz');
  });
});
```

- [ ] **Step 2: Correr la prueba y verla fallar**

Run: `npx jest tests/reportesEquipoGestiones.service.test.js`
Expected: FAIL con `reportes.gestionesDeAsesor is not a function`.

- [ ] **Step 3: Implementar**

En `src/sv/services/reportes.service.js`, justo antes de `module.exports`, agregar:

```js
// Gestiones de un asesor para el panel del supervisor (spec 2026-12-10). La condición es la del
// conteo de reporteEquipo: el total coincide con el número de la fila. En SQL directo, como
// contarGestiones: en un `where`, Sequelize correría las horas según la zona del servidor.
const CONDICION_GESTIONES_ASESOR = 'g.gest_asesor_id = :asesorId AND g.gest_fecha_hora BETWEEN :inicio AND :fin';

const nombreDe = (nombre, apellido) => [nombre, apellido].filter(Boolean).join(' ').trim();

// Una fila con la forma que ya pinta HistorialItem, más el cliente.
function gestionDeFila(x) {
  return {
    gest_id:               Number(x.gest_id),
    gest_fecha_hora:       x.gest_fecha_hora,
    gest_canal:            x.gest_canal,
    gest_comentario:       x.gest_comentario,
    gest_duracion_seg:     x.gest_duracion_seg,
    gest_prox_fecha:       x.gest_prox_fecha,
    gest_prox_hora:        x.gest_prox_hora,
    gest_motivo_no_compra: x.gest_motivo_no_compra,
    resultado: x.resultado_nombre
      ? { resultado_nombre: x.resultado_nombre, resultado_es_positivo: Boolean(Number(x.resultado_es_positivo)) }
      : null,
    estadoNuevo: x.estado_nombre ? { estado_nombre: x.estado_nombre, estado_color_hex: x.estado_color_hex } : null,
    firma: x.gf_nombre ? { gf_nombre: x.gf_nombre } : null,
    cliente: {
      prosp_id:    Number(x.gest_prosp_id),
      nombre:      nombreDe(x.persona_nombre, x.persona_apellido) || null,
      telefono:    x.persona_telefono_principal || null,
      area_codigo: x.area_codigo || null
    }
  };
}

/** Gestiones de un asesor en un rango, de la más reciente a la más antigua, por páginas. */
async function gestionesDeAsesor(asesorId, { desde, hasta, page = 1, limit = 20 }) {
  const replacements = {
    asesorId, inicio: `${desde} 00:00:00`, fin: `${hasta} 23:59:59`, limit, offset: (page - 1) * limit
  };
  const [{ total }] = await sequelize.query(`
    SELECT COUNT(*) AS total
      FROM sv_crm_gestiones g
     WHERE ${CONDICION_GESTIONES_ASESOR}`, { replacements, type: QueryTypes.SELECT });
  const n = Number(total);
  // La próxima cita sale como texto: un Date se correría un día al serializarse.
  const filas = n === 0 ? [] : await sequelize.query(`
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
     WHERE ${CONDICION_GESTIONES_ASESOR}
     ORDER BY g.gest_fecha_hora DESC, g.gest_id DESC
     LIMIT :limit OFFSET :offset`, { replacements, type: QueryTypes.SELECT });
  return { desde, hasta, total: n, page, limit, hasMore: page * limit < n, items: filas.map(gestionDeFila) };
}
```

Y cambiar la última línea a:

```js
module.exports = { dashboardArea, reporteAsesor, reporteEquipo, gestionesDeAsesor };
```

`QueryTypes` y `sequelize` ya se importan arriba en el archivo: no hay imports nuevos.

- [ ] **Step 4: Correr la prueba y verla pasar**

Run: `npx jest tests/reportesEquipoGestiones.service.test.js tests/reportesVentas.service.test.js`
Expected: PASS en los dos. `reportesVentas` cubre el resto de `reportes.service`.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/reportes.service.js tests/reportesEquipoGestiones.service.test.js
git commit -m "feat(sv): lista de las gestiones de un asesor con la misma condición del panel

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Backend · ruta `GET /reportes/equipo/gestiones`

Carpeta: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-gestiones-asesor`.

**Files:**
- Modify: `src/sv/validations/crm.validation.js`, dentro de `const reportes = { … }`.
- Modify: `src/sv/controllers/reportes.controller.js`
- Modify: `src/sv/routes/reportes.routes.js`
- Test: `tests/reportes.routes.test.js`

**Interfaces:**
- Consumes: `reportes.gestionesDeAsesor(asesorId, { desde, hasta, page, limit })` (Task 1).
- Produces: `GET /api/sv/reportes/equipo/gestiones?asesor_id&desde&hasta&page&limit`.
  - Responde 200 `{ success: true, data: <lo que devuelve gestionesDeAsesor> }`.
  - 403: `Solo SUPERVISOR+ pueden ver el equipo` o `Fuera de tu alcance`.
  - 422: `VALIDATION_ERROR` del esquema, o `La fecha Desde no puede ser mayor que Hasta`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/reportes.routes.test.js`:

a) Cambiar el mock del servicio (línea 4) por:

```js
jest.mock('../src/sv/services/reportes.service', () => ({ dashboardArea: jest.fn(), reporteAsesor: jest.fn(), reporteEquipo: jest.fn(), gestionesDeAsesor: jest.fn() }));
```

b) Debajo de `const reportes = require('../src/sv/services/reportes.service');`, agregar:

```js
const logger = require('../src/utils/logger');
```

c) Dentro del `beforeEach` de arriba, después de `reportes.reporteEquipo.mockResolvedValue({ asesores: [] });`, agregar:

```js
  reportes.gestionesDeAsesor.mockResolvedValue({ total: 4, items: [] });
```

d) Al final del archivo, agregar:

```js
describe('GET /equipo/gestiones', () => {
  const RANGO = 'desde=2026-12-01&hasta=2026-12-10';
  const JEFES = ASESORES.filter(([, , , user]) => ![ASESOR, AGENTE, OTRO_ROL].includes(user));

  test.each(JEFES)('%s, %s → %i', async (_rol, _cual, estado, user, id) => {
    const r = await pedir(user, `equipo/gestiones?asesor_id=${id}&${RANGO}`);
    expect(r.status).toBe(estado);
    expect(reportes.gestionesDeAsesor).toHaveBeenCalledTimes(estado === 200 ? 1 : 0);
    if (estado === 200) {
      expect(reportes.gestionesDeAsesor).toHaveBeenCalledWith(id, { desde: '2026-12-01', hasta: '2026-12-10', page: 1, limit: 20 });
    } else {
      expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: 'Fuera de tu alcance' });
    }
  });

  test.each([['ASESOR', ASESOR], ['AGENTE_SVC', AGENTE], ['un rol desconocido', OTRO_ROL]])('%s no ve las gestiones de nadie, ni las suyas', async (_n, user) => {
    for (const id of [7, 8]) {
      const r = await pedir(user, `equipo/gestiones?asesor_id=${id}&${RANGO}`);
      expect(r.status).toBe(403);
      expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: 'Solo SUPERVISOR+ pueden ver el equipo' });
    }
    expect(reportes.gestionesDeAsesor).not.toHaveBeenCalled();
  });

  test('un asesor inactivo no está entre los accesibles', async () => {
    M.SvUsuario.findAll.mockResolvedValue([]);
    expect((await pedir(SUPERVISOR, `equipo/gestiones?asesor_id=8&${RANGO}`)).status).toBe(403);
    expect(reportes.gestionesDeAsesor).not.toHaveBeenCalled();
  });

  test.each([
    ['sin asesor_id', RANGO],
    ['sin desde', 'asesor_id=8&hasta=2026-12-10'],
    ['sin hasta', 'asesor_id=8&desde=2026-12-01'],
    ['con limit mayor que 100', `asesor_id=8&${RANGO}&limit=101`],
    ['con una fecha que no es fecha', 'asesor_id=8&desde=ayer&hasta=2026-12-10']
  ])('%s → 422', async (_n, q) => {
    const r = await pedir(SUPERVISOR, `equipo/gestiones?${q}`);
    expect(r.status).toBe(422);
    expect(r.body.error).toBe('VALIDATION_ERROR');
    expect(reportes.gestionesDeAsesor).not.toHaveBeenCalled();
  });

  test('Desde mayor que Hasta → 422 sin consultar', async () => {
    const r = await pedir(SUPERVISOR, 'equipo/gestiones?asesor_id=8&desde=2026-12-10&hasta=2026-12-01');
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'La fecha Desde no puede ser mayor que Hasta' });
    expect(reportes.gestionesDeAsesor).not.toHaveBeenCalled();
  });

  test('el mismo día en Desde y Hasta vale', async () => {
    expect((await pedir(SUPERVISOR, 'equipo/gestiones?asesor_id=8&desde=2026-12-10&hasta=2026-12-10')).status).toBe(200);
  });

  test('pasa la página y el tamaño pedidos, y responde lo del servicio', async () => {
    const datos = { desde: '2026-12-01', hasta: '2026-12-10', total: 45, page: 2, limit: 20, hasMore: true, items: [{ gest_id: 1 }] };
    reportes.gestionesDeAsesor.mockResolvedValue(datos);
    const r = await pedir(SUPERVISOR, `equipo/gestiones?asesor_id=8&${RANGO}&page=2&limit=20`);
    expect(r.status).toBe(200);
    expect(reportes.gestionesDeAsesor).toHaveBeenCalledWith(8, { desde: '2026-12-01', hasta: '2026-12-10', page: 2, limit: 20 });
    expect(r.body).toEqual({ success: true, data: datos });
  });

  test('deja en el log quién consultó, a qué asesor, el rango y el total', async () => {
    await pedir(SUPERVISOR, `equipo/gestiones?asesor_id=8&${RANGO}`);
    expect(logger.info).toHaveBeenCalledWith('[REPORTE_EQUIPO_GESTIONES] usr_id=7 asesor_id=8 desde=2026-12-01 hasta=2026-12-10 total=4');
  });

  test('un error del servicio llega al manejador de errores', async () => {
    reportes.gestionesDeAsesor.mockRejectedValue(new Error('se cayó la base'));
    const r = await pedir(SUPERVISOR, `equipo/gestiones?asesor_id=8&${RANGO}`);
    expect(r.status).toBe(500);
    expect(r.body.success).toBe(false);
  });
});
```

- [ ] **Step 2: Correr las pruebas y verlas fallar**

Run: `npx jest tests/reportes.routes.test.js -t "equipo/gestiones"`
Expected: FAIL. La ruta no existe, así que responde 404 en lugar de 200, 403 o 422.

- [ ] **Step 3: Implementar**

a) `src/sv/validations/crm.validation.js`: en `const reportes = { … }`, justo después del esquema `equipo: Joi.object({ … }),`, agregar:

```js
  // Gestiones de un asesor en el rango del panel (spec 2026-12-10). El panel manda las dos fechas.
  equipoGestiones: Joi.object({
    asesor_id: Joi.number().integer().min(1).required(),
    desde:     diaISO.required(),
    hasta:     diaISO.required(),
    page:      Joi.number().integer().min(1).default(1),
    limit:     Joi.number().integer().min(1).max(100).default(20)
  }),
```

`diaISO` ya se importa arriba (`const { diaISO, diaDelMes, motivoNoCompra } = require('./comunes');`).

b) `src/sv/controllers/reportes.controller.js`:

- Debajo de `const { areaIdsAccesibles, grupoIdsAccesibles, usuariosAccesibles } = require('../utils/acceso');`, agregar:

```js
const logger = require('../../utils/logger');
```

- Debajo de `const prohibido = (res, mensaje) => fail(res, 403, ERROR_CODES.FORBIDDEN, mensaje);`, agregar:

```js
const invalido = (res, mensaje) => fail(res, 422, ERROR_CODES.VALIDATION_ERROR, mensaje);
```

- Justo antes de `module.exports`, agregar:

```js
// Gestiones de un asesor en el rango del panel (spec 2026-12-10): las mismas que cuenta `equipo`.
// El acceso es el de /asesor/:id, pero solo para jefes, como `equipo`.
async function equipoGestiones(req, res, next) {
  try {
    if (!ROLES_SUPERVISORES.includes(rolDe(req.user))) return prohibido(res, 'Solo SUPERVISOR+ pueden ver el equipo');
    const { asesor_id: asesorId, desde, hasta, page, limit } = req.query;
    if (desde > hasta) return invalido(res, 'La fecha Desde no puede ser mayor que Hasta');
    if (!(await asesorAlAlcance(req.user, asesorId))) return prohibido(res, 'Fuera de tu alcance');
    const r = await reportes.gestionesDeAsesor(asesorId, { desde, hasta, page, limit });
    logger.info(`[REPORTE_EQUIPO_GESTIONES] usr_id=${req.user.usr_id} asesor_id=${asesorId} desde=${desde} hasta=${hasta} total=${r.total}`);
    return ok(res, r);
  } catch (e) {
    return next(e);
  }
}
```

- Cambiar la exportación a:

```js
module.exports = { dashboard, asesor, equipo, equipoGestiones };
```

c) `src/sv/routes/reportes.routes.js`: debajo de la línea de `/equipo`, agregar:

```js
router.get('/equipo/gestiones', validate(v.reportes.equipoGestiones, 'query'), ctrl.equipoGestiones);
```

- [ ] **Step 4: Correr las pruebas y verlas pasar**

Run: `npx jest tests/reportes.routes.test.js tests/reportesEquipoGestiones.service.test.js`
Expected: PASS. Las 254 pruebas que ya tenía `reportes.routes` siguen pasando, más las nuevas.

- [ ] **Step 5: Correr toda la suite del backend**

Run: `npx jest 2>&1 | tail -40`
Expected: solo fallan las suites de la lista de Global Constraints. Si aparece otra, se compara contra `origin/main` antes de culpar a la rama.

- [ ] **Step 6: Commit**

```bash
git add src/sv/validations/crm.validation.js src/sv/controllers/reportes.controller.js src/sv/routes/reportes.routes.js tests/reportes.routes.test.js
git commit -m "feat(sv): ruta para ver las gestiones de un asesor desde el panel del supervisor

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 3: GenFlow · ventana `GestionesAsesorModal`

Carpeta: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-gestiones-asesor`.

**Files:**
- Modify: `src/api/reportesApi.js`
- Modify: `src/components/common/HistorialItem.vue`
- Modify: `src/components/common/__tests__/HistorialItem.spec.js`
- Create: `src/components/dashboard/GestionesAsesorModal.vue`
- Create: `src/components/dashboard/__tests__/GestionesAsesorModal.spec.js`

**Interfaces:**
- Consumes: `GET /reportes/equipo/gestiones` (Task 2). Responde `{ success, data: { desde, hasta, total, page, limit, hasMore, items } }`, con los ítems de Task 1.
- Produces:
  - `reportesApi.equipoGestiones({ asesor_id, desde, hasta, page, limit })` → `Promise<{ success, data }>`.
  - Componente `GestionesAsesorModal` con props `open: Boolean`, `asesor: { usrId: number, nombre: string } | null`, `desde: String`, `hasta: String`. Emite `close`.
  - `HistorialItem` acepta la prop `fechaCompleta` (Boolean, `false` por omisión).

- [ ] **Step 1: Escribir las pruebas que fallan**

a) En `src/components/common/__tests__/HistorialItem.spec.js`, cambiar la importación de arriba a:

```js
import { mount } from '@vue/test-utils';
import { describe, it, expect } from 'vitest';
import HistorialItem from '@/components/common/HistorialItem.vue';
import { fmtFechaHora, fmtRelativo } from '@/utils/format';
```

Y agregar dentro del `describe('HistorialItem', …)`, al final:

```js
  it('con fecha-completa muestra la fecha y la hora exactas', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada' }, fechaCompleta: true } });
    const fecha = w.get('[data-testid="fecha-gestion"]').text();
    expect(fecha).toBe(fmtFechaHora(base.gest_fecha_hora));
    expect(fecha).toContain('10:40');
  });

  it('sin la prop sigue mostrando la fecha relativa', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada' } } });
    expect(w.get('[data-testid="fecha-gestion"]').text()).toBe(fmtRelativo(base.gest_fecha_hora));
  });
```

b) Crear `src/components/dashboard/__tests__/GestionesAsesorModal.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { equipoGestiones: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import GestionesAsesorModal from '@/components/dashboard/GestionesAsesorModal.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';
import BaseModal from '@/components/ui/BaseModal.vue';

const CLIENTE = { prosp_id: 12, nombre: 'Ana Ruiz', telefono: '3001234567', area_codigo: 'PRENEC' };
const G = (id, extra = {}) => ({ gest_id: id, gest_fecha_hora: '2026-12-10T10:40:00', gest_canal: 'llamada', cliente: CLIENTE, ...extra });
const PAGINA = (items, { total = items.length, hasMore = false, page = 1 } = {}) =>
  ({ success: true, data: { desde: '2026-12-01', hasta: '2026-12-10', items, total, page, limit: 20, hasMore } });
const ERROR = (message) => ({ response: { data: { success: false, error: 'INTERNAL_ERROR', message } } });
const ids = (w) => w.findAllComponents(HistorialItem).map((c) => c.props('gestion').gest_id);
const ASESOR = { usrId: 8, nombre: 'Carmen Contreras' };

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function factory(props = {}) {
  return mount(GestionesAsesorModal, {
    props: { open: true, asesor: ASESOR, desde: '2026-12-01', hasta: '2026-12-10', ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true, VerFirmaModal: true } }
  });
}

describe('GestionesAsesorModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la página 1 del asesor en el rango y pinta las gestiones con fecha completa', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(2, { gest_comentario: 'Pidió que la llamen el lunes' }), G(1)]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenCalledWith({ asesor_id: 8, desde: '2026-12-01', hasta: '2026-12-10', page: 1, limit: 20 });
    expect(w.text()).toContain('Gestiones de Carmen Contreras');
    expect(w.get('[data-testid="gestiones-asesor-total"]').text()).toBe('2 gestiones · 2026-12-01 → 2026-12-10');
    expect(ids(w)).toEqual([2, 1]);
    expect(w.findAllComponents(HistorialItem).every((c) => c.props('fechaCompleta') === true)).toBe(true);
    expect(w.text()).toContain('Pidió que la llamen el lunes');
    expect(w.find('[data-testid="gestiones-asesor-mas"]').exists()).toBe(false);
  });

  it('una sola gestión en un solo día', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(1)]));
    const w = factory({ desde: '2026-12-10', hasta: '2026-12-10' });
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-total"]').text()).toBe('1 gestión · 2026-12-10');
  });

  it('el total es el del backend aunque la página traiga menos', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(3), G(2)], { total: 45, hasMore: true }));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-total"]').text()).toBe('45 gestiones · 2026-12-01 → 2026-12-10');
  });

  it('cada gestión dice de qué cliente es', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([
      G(2), G(1, { cliente: { prosp_id: 13, nombre: null, telefono: null, area_codigo: 'PRENEC' } })
    ]));
    const w = factory();
    await flushPromises();
    const g2 = w.get('[data-testid="gestion-2"]');
    expect(g2.get('[data-testid="cliente-nombre"]').text()).toBe('Ana Ruiz');
    expect(g2.get('[data-testid="cliente-telefono"]').text()).toBe('3001234567');
    const g1 = w.get('[data-testid="gestion-1"]');
    expect(g1.get('[data-testid="cliente-nombre"]').text()).toBe('Sin nombre');
    expect(g1.get('[data-testid="cliente-telefono"]').text()).toBe('—');
  });

  it('Ver cliente abre la ficha de Prenecesidad y cierra la ventana', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(2)]));
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="btn-ver-cliente-2"]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 12 } });
    expect(w.emitted('close')).toHaveLength(1);
  });

  it.each([['SVC'], [null]])('con un cliente de área %p no hay Ver cliente', async (area) => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(2, { cliente: { ...CLIENTE, area_codigo: area } })]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="btn-ver-cliente-2"]').exists()).toBe(false);
    expect(w.get('[data-testid="cliente-nombre"]').text()).toBe('Ana Ruiz');
  });

  it('cerrada no pide nada', async () => {
    factory({ open: false });
    await flushPromises();
    expect(reportesApi.equipoGestiones).not.toHaveBeenCalled();
  });

  it('muestra "Cargando…" mientras llega la primera página', async () => {
    const d = diferido();
    reportesApi.equipoGestiones.mockReturnValue(d.promise);
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-cargando"]').text()).toBe('Cargando…');
    d.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(w.find('[data-testid="gestiones-asesor-cargando"]').exists()).toBe(false);
  });

  it('Cargar más pide la página 2 y la agrega al final sin repetir', async () => {
    reportesApi.equipoGestiones
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], { total: 3, hasMore: true }))
      .mockResolvedValueOnce(PAGINA([G(2), G(1)], { total: 3, page: 2 }));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-mas"]').text()).toBe('Cargar más');
    await w.get('[data-testid="gestiones-asesor-mas"]').trigger('click');
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenLastCalledWith({ asesor_id: 8, desde: '2026-12-01', hasta: '2026-12-10', page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 2, 1]);
    expect(w.find('[data-testid="gestiones-asesor-mas"]').exists()).toBe(false);
  });

  it('sin gestiones lo dice y no muestra el total', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-vacio"]').text()).toBe('Sin gestiones en este rango');
    expect(w.find('[data-testid="gestiones-asesor-total"]').exists()).toBe(false);
  });

  it('con un error muestra el mensaje y Reintentar pide la misma página sin perder lo cargado', async () => {
    reportesApi.equipoGestiones
      .mockResolvedValueOnce(PAGINA([G(3)], { total: 2, hasMore: true }))
      .mockRejectedValueOnce(ERROR('Fuera de tu alcance'))
      .mockResolvedValueOnce(PAGINA([G(1)], { total: 2, page: 2 }));
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="gestiones-asesor-mas"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-error"]').text()).toContain('Fuera de tu alcance');
    expect(ids(w)).toEqual([3]);
    expect(w.get('[data-testid="gestiones-asesor-reintentar"]').text()).toBe('Reintentar');
    await w.get('[data-testid="gestiones-asesor-reintentar"]').trigger('click');
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenLastCalledWith({ asesor_id: 8, desde: '2026-12-01', hasta: '2026-12-10', page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 1]);
  });

  it('una respuesta pedida antes de cerrar no se pinta al volver a abrir', async () => {
    const vieja = diferido();
    const nueva = diferido();
    reportesApi.equipoGestiones.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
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

  it('al pasar a otro asesor descarta la respuesta del anterior', async () => {
    const primera = diferido();
    reportesApi.equipoGestiones.mockReturnValueOnce(primera.promise).mockResolvedValueOnce(PAGINA([G(9)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ asesor: { usrId: 9, nombre: 'Luis Pérez' } });
    await flushPromises();
    primera.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenLastCalledWith({ asesor_id: 9, desde: '2026-12-01', hasta: '2026-12-10', page: 1, limit: 20 });
    expect(ids(w)).toEqual([9]);
    expect(w.text()).toContain('Gestiones de Luis Pérez');
  });

  it('con otro rango vuelve a empezar desde la página 1', async () => {
    reportesApi.equipoGestiones
      .mockResolvedValueOnce(PAGINA([G(3)], { total: 2, hasMore: true }))
      .mockResolvedValueOnce(PAGINA([G(7)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ desde: '2026-11-01', hasta: '2026-11-30' });
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenLastCalledWith({ asesor_id: 8, desde: '2026-11-01', hasta: '2026-11-30', page: 1, limit: 20 });
    expect(ids(w)).toEqual([7]);
  });

  it('cerrar la ventana emite close', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    w.findComponent(BaseModal).vm.$emit('close');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Correr las pruebas y verlas fallar**

Run: `npx vitest run src/components/common/__tests__/HistorialItem.spec.js src/components/dashboard/__tests__/GestionesAsesorModal.spec.js`
Expected: FAIL.
- `HistorialItem`: no encuentra `[data-testid="fecha-gestion"]`.
- `GestionesAsesorModal`: el archivo `GestionesAsesorModal.vue` no existe.

- [ ] **Step 3: Implementar**

a) `src/api/reportesApi.js`: debajo de la línea `asesor:    (id, params = {}) => …`, agregar:

```js
  /** Gestiones de un asesor en un rango (spec 2026-12-10): { asesor_id, desde, hasta, page, limit }. */
  equipoGestiones: (params = {}) => api.get('/reportes/equipo/gestiones', { params }).then(r => r.data),
```

b) `src/components/common/HistorialItem.vue`:

- En `defineProps`, después de `conVerFirma`, agregar:

```js
  conVerFirma: { type: Boolean, default: true },
  // En la ventana del supervisor la fecha exacta importa más que "hace 3 días" (spec 2026-12-10).
  fechaCompleta: { type: Boolean, default: false }
```

  Hay que poner una coma después de la línea de `conVerFirma`, que hoy es la última.

- Cambiar el `<span>` de la fecha:

```html
      <span class="text-xs text-text3 ml-auto" data-testid="fecha-gestion" :title="fmtFechaHora(gestion.gest_fecha_hora)">
        {{ fechaCompleta ? fmtFechaHora(gestion.gest_fecha_hora) : fmtRelativo(gestion.gest_fecha_hora) }}
      </span>
```

c) Crear `src/components/dashboard/GestionesAsesorModal.vue`:

```vue
<script setup>
/**
 * GestionesAsesorModal.vue — gestiones de un asesor en el rango del panel del supervisor
 * (spec 2026-12-10). Las pide a GET /reportes/equipo/gestiones, que devuelve las mismas que
 * cuenta la tabla: el total coincide con el número de la fila. La carga sigue el patrón de
 * GestionesClienteModal. Cada gestión lleva su cliente y, si es de Prenecesidad, "Ver cliente".
 */
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { reportesApi } from '@/api/reportesApi';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';

const props = defineProps({
  open:   { type: Boolean, required: true },
  asesor: { type: Object, default: null },   // { usrId, nombre }
  desde:  { type: String, default: '' },     // 'YYYY-MM-DD'
  hasta:  { type: String, default: '' }
});
const emit = defineEmits(['close']);

const router = useRouter();
const { extract } = useApiError();
const LIMITE = 20;

const items = ref([]);
const total = ref(0);
const pagina = ref(0);      // última página cargada; la siguiente es pagina + 1
const hayMas = ref(false);
const cargando = ref(false);
const error = ref(null);    // mensaje de un error que se puede reintentar
let pedido = 0;             // solo se aplica la respuesta del último pedido

const titulo = computed(() => `Gestiones de ${props.asesor?.nombre || ''}`.trim());
const rango = computed(() => (props.desde === props.hasta ? props.desde : `${props.desde} → ${props.hasta}`));
const totalTexto = computed(() => `${total.value} ${total.value === 1 ? 'gestión' : 'gestiones'} · ${rango.value}`);

async function pedirSiguiente() {
  const usrId = props.asesor?.usrId;
  if (!usrId) return;
  const n = pagina.value + 1;
  const actual = ++pedido;
  cargando.value = true;
  error.value = null;
  try {
    const datos = (await reportesApi.equipoGestiones({
      asesor_id: usrId, desde: props.desde, hasta: props.hasta, page: n, limit: LIMITE
    })).data;
    if (actual !== pedido) return;
    // Si el asesor registró una gestión con la ventana abierta, la página siguiente repite una fila.
    const vistos = new Set(items.value.map((g) => g.gest_id));
    items.value = [...items.value, ...(datos.items || []).filter((g) => !vistos.has(g.gest_id))];
    total.value = Number(datos.total) || 0;
    pagina.value = n;
    hayMas.value = !!datos.hasMore;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

function verCliente(g) {
  router.push({ name: 'prenec-ficha', params: { id: g.cliente.prosp_id } });
  emit('close');
}

// Al abrir, al cerrar o al cambiar de asesor o de rango: lo que esté en camino se descarta y
// la lista vuelve a empezar desde la página 1.
watch(() => [props.open, props.asesor?.usrId, props.desde, props.hasta], ([abierto]) => {
  pedido++;
  items.value = [];
  total.value = 0;
  pagina.value = 0;
  hayMas.value = false;
  cargando.value = false;
  error.value = null;
  if (abierto) pedirSiguiente();
}, { immediate: true });
</script>

<template>
  <BaseModal :open="open" :title="titulo" @close="emit('close')">
    <p v-if="pagina > 0 && total > 0" data-testid="gestiones-asesor-total" class="mb-4 text-sm font-semibold text-text2">
      {{ totalTexto }}
    </p>

    <p v-if="cargando && !items.length" data-testid="gestiones-asesor-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="gestiones-asesor-vacio" class="text-sm text-text3">
      Sin gestiones en este rango
    </p>

    <ul v-if="items.length" data-testid="gestiones-asesor-lista" class="space-y-3">
      <li v-for="g in items" :key="g.gest_id" :data-testid="`gestion-${g.gest_id}`">
        <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span data-testid="cliente-nombre" class="font-semibold text-text1">{{ g.cliente?.nombre || 'Sin nombre' }}</span>
          <span data-testid="cliente-telefono" class="text-text3">{{ g.cliente?.telefono || '—' }}</span>
          <BaseButton v-if="g.cliente?.area_codigo === 'PRENEC'" variant="secondary" size="sm" class="ml-auto"
                      :data-testid="`btn-ver-cliente-${g.gest_id}`" @click="verCliente(g)">Ver cliente</BaseButton>
        </div>
        <HistorialItem :gestion="g" fecha-completa />
      </li>
    </ul>

    <div v-if="error" data-testid="gestiones-asesor-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="gestiones-asesor-reintentar"
                  :loading="cargando" @click="pedirSiguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="gestiones-asesor-mas"
                  :loading="cargando" @click="pedirSiguiente">Cargar más</BaseButton>
    </div>
  </BaseModal>
</template>
```

- [ ] **Step 4: Correr las pruebas y verlas pasar**

Run: `npx vitest run src/components/common src/components/dashboard src/components/reportes src/components/salas`
Expected: PASS. Incluye las pruebas de siempre de `HistorialItem`, `GestionesClienteModal` y `GestionesSalaModal`, que usan `HistorialItem` sin la prop nueva.

- [ ] **Step 5: Commit**

```bash
git add src/api/reportesApi.js src/components/common/HistorialItem.vue src/components/common/__tests__/HistorialItem.spec.js src/components/dashboard/GestionesAsesorModal.vue src/components/dashboard/__tests__/GestionesAsesorModal.spec.js
git commit -m "feat(crm): ventana con las gestiones de un asesor en el rango del panel

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 4: GenFlow · la tabla abre la ventana desde el panel

Carpeta: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-gestiones-asesor`.

**Files:**
- Modify: `src/components/dashboard/TablaAsesores.vue`
- Modify: `src/components/dashboard/__tests__/TablaAsesores.spec.js`
- Modify: `src/views/prenecesidad/PanelSupervisor.vue`
- Create: `src/views/prenecesidad/__tests__/PanelSupervisor.gestiones.spec.js`

**Interfaces:**
- Consumes: `GestionesAsesorModal` (Task 3), con props `open`, `asesor: { usrId, nombre }`, `desde` y `hasta`, y el evento `close`.
- Produces: `TablaAsesores` emite `ver-gestiones` con la fila del asesor, en la forma de `reporteEquipo`: `{ snap_usuario_id, usuario: { usr_id, usr_nombre, usr_apellido, usr_email }, snap_gestiones_realizadas, … }`.

- [ ] **Step 1: Escribir las pruebas que fallan**

a) En `src/components/dashboard/__tests__/TablaAsesores.spec.js`, agregar dentro del `describe('TablaAsesores', …)`, al final:

```js
  it('con gestiones, el número es un botón que emite ver-gestiones con la fila', async () => {
    const fila = { ...FILA, snap_usuario_id: 8, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila] } });
    const b = w.get('[data-testid="btn-gestiones-8"]');
    expect(b.element.tagName).toBe('BUTTON');
    expect(b.attributes('type')).toBe('button');
    expect(b.text()).toBe('5');
    expect(b.attributes('aria-label')).toBe('Ver las gestiones de Denis M');
    expect(b.attributes('title')).toBe('Ver las gestiones de Denis M');
    await b.trigger('click');
    expect(w.emitted('ver-gestiones')).toEqual([[fila]]);
  });

  it('sin gestiones el número sigue siendo texto', () => {
    const fila = { ...FILA, snap_gestiones_realizadas: 0, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila] } });
    expect(w.find('[data-testid="btn-gestiones-8"]').exists()).toBe(false);
    expect(w.find('button').exists()).toBe(false);
    expect(w.findAll('td')[1].text()).toBe('0');
  });
```

b) Crear `src/views/prenecesidad/__tests__/PanelSupervisor.gestiones.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { equipo: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import { diaLocal } from '@/utils/format';
import PanelSupervisor from '@/views/prenecesidad/PanelSupervisor.vue';

const FILA = {
  snap_usuario_id: 8, usuario: { usr_id: 8, usr_nombre: 'Carmen', usr_apellido: 'Contreras', usr_email: 'c@x' },
  snap_gestiones_realizadas: 5, snap_interesados_nuevos: 1, snap_contratos_cerrados: 0,
  snap_valor_vendido_cop: 0, snap_vencidas_acumuladas: 0, snap_meta_contratos: 0
};

function factory() {
  return mount(PanelSupervisor, {
    global: {
      plugins: [createTestingPinia({
        createSpy: vi.fn,
        initialState: { svAuth: { usuario: { usr_id: 7, grupos_supervisados: [{ grupo_id: 1, grupo_nombre: 'Prenecesidad 1' }] } } }
      })],
      stubs: { CargarListaModal: true, GestionesAsesorModal: true, teleport: true }
    }
  });
}
const modal = (w) => w.findComponent({ name: 'GestionesAsesorModal' });

describe('PanelSupervisor · gestiones del asesor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reportesApi.equipo.mockResolvedValue({ success: true, data: { registra_ventas: false, asesores: [FILA] } });
  });

  it('empieza con la ventana cerrada', async () => {
    const w = factory();
    await flushPromises();
    expect(modal(w).props('open')).toBe(false);
  });

  it('el clic en las gestiones de un asesor abre la ventana con él y el rango del panel', async () => {
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="btn-gestiones-8"]').trigger('click');
    expect(modal(w).props('open')).toBe(true);
    expect(modal(w).props('asesor')).toEqual(expect.objectContaining({ usrId: 8, nombre: 'Carmen Contreras' }));
    expect(modal(w).props('desde')).toBe(diaLocal());
    expect(modal(w).props('hasta')).toBe(diaLocal());
  });

  it('si el supervisor cambió las fechas, la ventana toma el rango nuevo', async () => {
    const w = factory();
    await flushPromises();
    const [desde] = w.findAll('input[type="date"]');
    await desde.setValue('2026-12-01');
    await flushPromises();
    await w.get('[data-testid="btn-gestiones-8"]').trigger('click');
    expect(modal(w).props('desde')).toBe('2026-12-01');
    expect(modal(w).props('hasta')).toBe(diaLocal());
  });

  it('al cerrar la ventana se quita', async () => {
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="btn-gestiones-8"]').trigger('click');
    modal(w).vm.$emit('close');
    await flushPromises();
    expect(modal(w).props('open')).toBe(false);
  });
});
```

- [ ] **Step 2: Correr las pruebas y verlas fallar**

Run: `npx vitest run src/components/dashboard/__tests__/TablaAsesores.spec.js src/views/prenecesidad/__tests__/PanelSupervisor.gestiones.spec.js`
Expected: FAIL. No encuentra `[data-testid="btn-gestiones-8"]`, y el panel no tiene `GestionesAsesorModal`.

- [ ] **Step 3: Implementar**

a) `src/components/dashboard/TablaAsesores.vue`:

- En el `<script setup>`, debajo de `const props = defineProps({ … });`, agregar:

```js
const emit = defineEmits(['ver-gestiones']);

// Para el botón de las gestiones (spec 2026-12-10).
const nombreDe = (a) => `${a.usuario?.usr_nombre || ''} ${a.usuario?.usr_apellido || ''}`.trim();
```

- Cambiar la celda de gestiones, `<td class="px-4 py-3 text-right">{{ a.snap_gestiones_realizadas }}</td>`, por:

```html
          <td class="px-4 py-3 text-right">
            <button v-if="a.snap_gestiones_realizadas > 0" type="button"
                    :data-testid="`btn-gestiones-${a.usuario?.usr_id}`"
                    :title="`Ver las gestiones de ${nombreDe(a)}`"
                    :aria-label="`Ver las gestiones de ${nombreDe(a)}`"
                    class="font-semibold text-sage hover:underline"
                    @click="emit('ver-gestiones', a)">{{ a.snap_gestiones_realizadas }}</button>
            <template v-else>{{ a.snap_gestiones_realizadas }}</template>
          </td>
```

b) `src/views/prenecesidad/PanelSupervisor.vue`:

- Debajo de `import CargarListaModal from '@/components/crm/CargarListaModal.vue';`, agregar:

```js
import GestionesAsesorModal from '@/components/dashboard/GestionesAsesorModal.vue';
```

- Debajo de `const showCargarLista = ref(false);`, agregar:

```js
// Asesor cuyas gestiones se ven, con el rango del panel al abrir la ventana (spec 2026-12-10).
const viendo = ref(null);
function verGestiones(a) {
  viendo.value = {
    usrId: a.usuario?.usr_id,
    nombre: `${a.usuario?.usr_nombre || ''} ${a.usuario?.usr_apellido || ''}`.trim(),
    desde: desde.value,
    hasta: hasta.value
  };
}
```

- Cambiar `<TablaAsesores :asesores="asesoresVisibles" :con-ventas="conVentas" />` por:

```html
      <TablaAsesores :asesores="asesoresVisibles" :con-ventas="conVentas" @ver-gestiones="verGestiones" />
```

- Debajo de la línea de `<CargarListaModal … />`, al final del template, agregar:

```html
    <GestionesAsesorModal :open="!!viendo" :asesor="viendo" :desde="viendo?.desde || ''" :hasta="viendo?.hasta || ''"
                          @close="viendo = null" />
```

- [ ] **Step 4: Correr las pruebas y verlas pasar**

Run: `npx vitest run src/components/dashboard src/views/prenecesidad`
Expected: PASS.

- [ ] **Step 5: Suite completa y build**

Run: `npx vitest run 2>&1 | tail -8 && npm run build 2>&1 | tail -5`
Expected: todas las pruebas pasan y el build termina sin errores. El build deja `dist/`, que ya está en `.gitignore`.

- [ ] **Step 6: Commit**

```bash
git add src/components/dashboard/TablaAsesores.vue src/components/dashboard/__tests__/TablaAsesores.spec.js src/views/prenecesidad/PanelSupervisor.vue src/views/prenecesidad/__tests__/PanelSupervisor.gestiones.spec.js
git commit -m "feat(crm): en el panel del supervisor, el número de gestiones abre la lista del asesor

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

## Después de las tareas

1. Revisión final de las dos ramas (backend `origin/main..feat/gestiones-asesor`, GenFlow `baac82b..feat/gestiones-asesor`).
2. Con el sí del usuario: mezclar y subir el backend. El usuario corre `deploy-mantix`.
3. Con el sí del usuario: mezclar GenFlow y publicarlo con `publicar-genflow.sh`, y comprobarlo como siempre, incluido `sw.js`.

El backend va primero: un GenFlow nuevo con el backend viejo recibiría 404 al abrir la ventana.
