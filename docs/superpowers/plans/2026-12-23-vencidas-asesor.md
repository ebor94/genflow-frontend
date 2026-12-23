# Trazabilidad de las vencidas en el panel del supervisor — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En `/prenec/supervisor`, el número de Vencidas de cada asesor abre una ventana con esos clientes (la más vencida primero), su última gestión y el acceso a su historial completo.

**Architecture:** En el backend, `GET /reportes/equipo/vencidas` lista los clientes con la misma condición del número de `reporteEquipo` (SQL directo, paginado primero y luego con la última gestión de cada cliente), con los permisos de la lista de gestiones del asesor y la regla de grupo del panel. En GenFlow, `TablaAsesores` hace del número un botón, `PanelSupervisor` sabe de qué grupo salió cada fila, y la ventana nueva `VencidasAsesorModal` pinta la lista y abre `GestionesClienteModal` encima.

**Tech Stack:** Backend Express + Sequelize (SQL directo con `sequelize.query`) + Joi, pruebas jest + supertest. GenFlow Vue 3 `<script setup>` + Pinia + Tailwind 3.4, pruebas Vitest + happy-dom + @vue/test-utils + @pinia/testing.

Spec: `docs/superpowers/specs/2026-12-23-vencidas-asesor-design.md` (GenFlow, commit 84295a6).

## Global Constraints

- **Worktrees y ramas:** backend `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-vencidas-asesor` (rama `feat/vencidas-asesor` desde origin/main 4f2321d); GenFlow `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-vencidas-asesor` (rama `feat/vencidas-asesor`, base main 3f2d02f). `node_modules` es un enlace: no correr `npm install`. No push, no tocar `main`, no cambiar de rama.
- **Nunca** arrancar `server.js`, ni `sequelize.sync`, ni conectarse a ninguna base. Las pruebas simulan los modelos y las consultas.
- **La condición de "vencida" es la del número** (`reporteEquipo`, paso 5): `prosp_asesor_id` = el asesor, `prosp_grupo_id` = el grupo, `prosp_activo = 1`, `prosp_prox_gestion_fecha < hoy` (hoy = `hoyISO()`, la fecha de Colombia), estado con `estado_es_final = 0`. Son clientes, no gestiones, y no dependen del rango de fechas del panel.
- **Permisos de la ruta nueva:** solo `ROLES_SUPERVISORES` (si no, 403 "Solo SUPERVISOR+ pueden ver el equipo"); el asesor con `asesorAlAlcance` (si no, 403 "Fuera de tu alcance"); el grupo como en `equipo`: JEFE_PAP siempre el 3, los demás con `grupoAlAlcance` (404 "Grupo no encontrado" / 403 "Grupo fuera de tu alcance").
- **Validación:** `asesor_id` y `grupo_id` enteros ≥ 1 obligatorios; `page` entero ≥ 1 (1 por omisión); `limit` entero de 1 a 50 (20 por omisión).
- **Respuesta:** `{ hoy, total, page, limit, hasMore, items }`; cada item `{ prosp_id, nombre, telefono, area_codigo, estado, prox_fecha, prox_hora, dias_vencida, ultima_gestion }`, con `ultima_gestion` = `{ gest_id, gest_fecha_hora, gest_canal, gest_comentario, resultado, estadoNuevo }` o `null`.
- **Textos exactos de la ventana:** título "Vencidas de <asesor>"; total "<n> cliente(s) · al <fecha de hoy>"; "Debía: <fecha>[, HH:MM]"; "<n> día(s)" en rojo; "Última gestión"; "Sin gestiones"; botones "Ver gestiones" y "Ver cliente" (solo Prenecesidad); "Ver más"; la última gestión muestra el icono del canal (el de `iconoCanal`, como en los historiales); vacía: "No tiene clientes vencidos."; botón de la tabla con `title`/`aria-label` "Ver las vencidas de <asesor>".
- **No cambian:** el cálculo del número en `reporteEquipo`, la ruta `/equipo`, la lista de gestiones, el KPI "Vencidas" del encabezado. Sin migración.
- **Fuera de alcance:** el menú del celular, el panel de Fidelización, los paneles del supervisor de Empresariales, PAP y SVC (Tarea 5: el botón solo en `/prenec/supervisor`), acciones sobre los clientes desde la ventana.
- **Estilo:** punto y coma; comentarios en español.
- **Commits:** mensaje en español con el prefijo del plan, terminado en `Co-Authored-By:` del modelo que hace el commit (Haiku: `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`).
- **Suite completa del backend:** `npx jest --testPathIgnorePatterns=/node_modules/ '--testPathIgnorePatterns=\.int\.test\.js$' --testPathIgnorePatterns=src/trk/__tests__/servidor.test.js`. Pasar los tres patrones: el de línea de comandos reemplaza al de package.json, y sin `\.int\.test\.js$` corren las pruebas de integración. Fallas de base (no son regresiones; no tocarlas): `src/masajes/__tests__/adapters.n8n.test.js`, `src/masajes/__tests__/adapters.test.js`, `tests/afiliadoEmpresaAccess.test.js`, `tests/invitacion.service.test.js`, `test/grupoIndivII.test.js`; intermitentes `tests/publicEventos.routes.test.js` y `tests/strictRateLimit.test.js`. Nunca correr `src/trk/__tests__/servidor.test.js`.

---

## Tarea 1 (backend): el servicio lista los clientes vencidos de un asesor

**Files:**
- Modify: `src/sv/services/reportes.service.js` (función nueva después de `gestionesDeAsesor`, y `module.exports`)
- Create: `tests/reportesEquipoVencidas.service.test.js`

**Interfaces:**
- Produces: `reportes.vencidasDeAsesor(asesorId, grupoId, { page = 1, limit = 20 } = {})` → `Promise<{ hoy, total, page, limit, hasMore, items }>` (forma de las Restricciones globales). La Tarea 2 la llama desde el controlador.

- [ ] **Step 1: Pruebas que fallan**

Crear `tests/reportesEquipoVencidas.service.test.js`:

```js
/** Clientes vencidos de un asesor para el panel del supervisor (spec 2026-12-23). SQL directo, solo lee. */
jest.mock('../src/sv/services/ventas.service', () => ({ metricasPorAsesor: jest.fn(), areaRegistraVentas: jest.fn() }));
jest.mock('../src/sv/models', () => ({ sequelize: { query: jest.fn() } }));
jest.mock('../src/sv/utils/fechas', () => ({ ...jest.requireActual('../src/sv/utils/fechas'), hoyISO: jest.fn() }));

const { QueryTypes } = require('sequelize');
const M = require('../src/sv/models');
const fechas = require('../src/sv/utils/fechas');
const reportes = require('../src/sv/services/reportes.service');

// La condición del número de Vencidas en reporteEquipo (paso 5).
const CONDICION = 'p.prosp_asesor_id = :asesorId AND p.prosp_grupo_id = :grupoId AND p.prosp_activo = 1'
  + ' AND p.prosp_prox_gestion_fecha < :hoy AND e.estado_es_final = 0';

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
  prosp_id: 12, prox_fecha: '2026-12-11', prox_hora: '09:00:00', dias_vencida: 12,
  estado_nombre: 'Interesado', estado_color_hex: '#1A5C8A',
  persona_nombre: 'Ana', persona_apellido: 'Ruiz', persona_telefono_principal: '3001234567', area_codigo: 'PRENEC',
  ug_id: 501, ug_fecha_hora: new Date('2026-12-10T15:20:00Z'), ug_canal: 'llamada', ug_comentario: 'No contestó',
  ug_resultado_nombre: 'No contesta', ug_resultado_es_positivo: 0,
  ug_estado_nombre: 'Seguimiento', ug_estado_color_hex: '#C8902A'
};

beforeEach(() => {
  jest.resetAllMocks();
  fechas.hoyISO.mockReturnValue('2026-12-23');
  responder();
});

describe('vencidasDeAsesor', () => {
  test('cuenta y pide la página con la misma condición del número del panel', async () => {
    responder({ total: 3, filas: [FILA] });
    await reportes.vencidasDeAsesor(7, 1, { page: 1, limit: 20 });
    for (const re of [TOTAL, FILAS]) {
      const [sql, opts] = llamada(re);
      expect(sql).toContain(CONDICION);
      expect(sql).toContain('JOIN sv_cfg_estados_gestion e ON e.estado_id = p.prosp_estado_id');
      expect(opts.replacements).toEqual(expect.objectContaining({ asesorId: 7, grupoId: 1, hoy: '2026-12-23' }));
      expect(opts.type).toBe(QueryTypes.SELECT);
    }
  });

  test('la más vencida primero: pagina por fecha y la respeta al juntar', async () => {
    responder({ total: 1, filas: [FILA] });
    await reportes.vencidasDeAsesor(7, 1);
    const sql = llamada(FILAS)[0];
    expect(sql).toContain('ORDER BY p.prosp_prox_gestion_fecha ASC, p.prosp_id ASC');
    expect(sql).toContain('ORDER BY v.prox_fecha ASC, v.prosp_id ASC');
  });

  test('la fecha sale como texto y los días se cuentan contra hoy', async () => {
    responder({ total: 1, filas: [FILA] });
    await reportes.vencidasDeAsesor(7, 1);
    const sql = llamada(FILAS)[0];
    expect(sql).toContain("DATE_FORMAT(p.prosp_prox_gestion_fecha, '%Y-%m-%d') AS prox_fecha");
    expect(sql).toContain('DATEDIFF(:hoy, p.prosp_prox_gestion_fecha) AS dias_vencida');
  });

  test('trae la persona, el área y la última gestión del cliente, la haya hecho quien sea', async () => {
    responder({ total: 1, filas: [FILA] });
    await reportes.vencidasDeAsesor(7, 1);
    // Los espacios de alineación del SQL no importan.
    const sql = llamada(FILAS)[0].replace(/\s+/g, ' ');
    for (const join of [
      'LEFT JOIN sv_crm_personas pe ON pe.persona_id = v.prosp_persona_id',
      'LEFT JOIN sv_cfg_areas_negocio a ON a.area_id = v.prosp_area_id',
      'LEFT JOIN sv_crm_gestiones ug ON ug.gest_id = (',
      'LEFT JOIN sv_cfg_resultados_gestion r ON r.resultado_id = ug.gest_resultado_id',
      'LEFT JOIN sv_cfg_estados_gestion ue ON ue.estado_id = ug.gest_estado_nuevo_id'
    ]) expect(sql).toContain(join);
    expect(sql).toContain('WHERE g2.gest_prosp_id = v.prosp_id');
    expect(sql).toContain('ORDER BY g2.gest_fecha_hora DESC, g2.gest_id DESC');
    expect(sql).not.toMatch(/g2\.gest_asesor_id/);
  });

  test.each([[1, 20, 0], [2, 20, 20], [3, 50, 100]])('la página %i de %i salta %i clientes', async (page, limit, offset) => {
    responder({ total: 500, filas: [] });
    await reportes.vencidasDeAsesor(7, 1, { page, limit });
    expect(llamada(FILAS)[1].replacements).toEqual(expect.objectContaining({ limit, offset }));
  });

  test('sin vencidas no pide la página', async () => {
    responder({ total: 0 });
    const r = await reportes.vencidasDeAsesor(7, 1);
    expect(llamada(FILAS)).toBeUndefined();
    expect(r).toEqual({ hoy: '2026-12-23', total: 0, page: 1, limit: 20, hasMore: false, items: [] });
  });

  test.each([[45, 1, true], [45, 2, true], [45, 3, false], [40, 2, false], ['12', 1, false]])(
    'total %p, página %i: hasMore %s', async (total, page, hasMore) => {
      responder({ total, filas: [FILA] });
      const r = await reportes.vencidasDeAsesor(7, 1, { page, limit: 20 });
      expect(r.hasMore).toBe(hasMore);
      expect(r.total).toBe(Number(total));
    });

  test('arma cada cliente con su estado, la fecha que debía, los días y la última gestión', async () => {
    responder({ total: 1, filas: [FILA] });
    const r = await reportes.vencidasDeAsesor(7, 1);
    expect(r.items).toEqual([{
      prosp_id: 12, nombre: 'Ana Ruiz', telefono: '3001234567', area_codigo: 'PRENEC',
      estado: { estado_nombre: 'Interesado', estado_color_hex: '#1A5C8A' },
      prox_fecha: '2026-12-11', prox_hora: '09:00:00', dias_vencida: 12,
      ultima_gestion: {
        gest_id: 501, gest_fecha_hora: FILA.ug_fecha_hora, gest_canal: 'llamada', gest_comentario: 'No contestó',
        resultado: { resultado_nombre: 'No contesta', resultado_es_positivo: false },
        estadoNuevo: { estado_nombre: 'Seguimiento', estado_color_hex: '#C8902A' }
      }
    }]);
  });

  test('un cliente sin gestiones, sin hora y sin datos de persona', async () => {
    responder({ total: 1, filas: [{
      ...FILA, prox_hora: null, persona_nombre: null, persona_apellido: null, persona_telefono_principal: '', area_codigo: null,
      ug_id: null, ug_fecha_hora: null, ug_canal: null, ug_comentario: null,
      ug_resultado_nombre: null, ug_resultado_es_positivo: null, ug_estado_nombre: null, ug_estado_color_hex: null
    }] });
    const [c] = (await reportes.vencidasDeAsesor(7, 1)).items;
    expect(c.prox_hora).toBeNull();
    expect(c.nombre).toBeNull();
    expect(c.telefono).toBeNull();
    expect(c.area_codigo).toBeNull();
    expect(c.ultima_gestion).toBeNull();
  });

  test('una última gestión sin resultado ni estado nuevo los deja en null', async () => {
    responder({ total: 1, filas: [{
      ...FILA, ug_resultado_nombre: null, ug_resultado_es_positivo: null, ug_estado_nombre: null, ug_estado_color_hex: null
    }] });
    const [c] = (await reportes.vencidasDeAsesor(7, 1)).items;
    expect(c.ultima_gestion.resultado).toBeNull();
    expect(c.ultima_gestion.estadoNuevo).toBeNull();
    expect(c.ultima_gestion.gest_id).toBe(501);
  });

  test.each([[0, false], ['0', false], ['1', true], [1, true]])('resultado_es_positivo %p es %s', async (valor, esperado) => {
    responder({ total: 1, filas: [{ ...FILA, ug_resultado_es_positivo: valor }] });
    const [c] = (await reportes.vencidasDeAsesor(7, 1)).items;
    expect(c.ultima_gestion.resultado.resultado_es_positivo).toBe(esperado);
  });

  test('los días y los ids llegan como número aunque MySQL los mande como texto', async () => {
    responder({ total: 1, filas: [{ ...FILA, prosp_id: '12', dias_vencida: '12', ug_id: '501' }] });
    const [c] = (await reportes.vencidasDeAsesor(7, 1)).items;
    expect(c.prosp_id).toBe(12);
    expect(c.dias_vencida).toBe(12);
    expect(c.ultima_gestion.gest_id).toBe(501);
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx jest tests/reportesEquipoVencidas.service.test.js`
Expected: FAIL — `reportes.vencidasDeAsesor is not a function`.

- [ ] **Step 3: Implementar**

En `src/sv/services/reportes.service.js`, entre el final de `gestionesDeAsesor` y `module.exports`, agregar:

```js
// Clientes vencidos de un asesor para el panel del supervisor (spec 2026-12-23). La condición es la
// del paso 5 de reporteEquipo: el total coincide con el número de la fila. En SQL directo, como
// gestionesDeAsesor; hoy es la fecha de Colombia (hoyISO), la misma del conteo.
const CONDICION_VENCIDAS_ASESOR = 'p.prosp_asesor_id = :asesorId AND p.prosp_grupo_id = :grupoId AND p.prosp_activo = 1'
  + ' AND p.prosp_prox_gestion_fecha < :hoy AND e.estado_es_final = 0';

// Un cliente con la fecha que debía, los días de atraso y su última gestión (o null).
function vencidaDeFila(x) {
  return {
    prosp_id:     Number(x.prosp_id),
    nombre:       nombreDe(x.persona_nombre, x.persona_apellido) || null,
    telefono:     x.persona_telefono_principal || null,
    area_codigo:  x.area_codigo || null,
    estado:       { estado_nombre: x.estado_nombre, estado_color_hex: x.estado_color_hex },
    prox_fecha:   x.prox_fecha,
    prox_hora:    x.prox_hora || null,
    dias_vencida: Number(x.dias_vencida),
    ultima_gestion: x.ug_id
      ? {
        gest_id:         Number(x.ug_id),
        gest_fecha_hora: x.ug_fecha_hora,
        gest_canal:      x.ug_canal,
        gest_comentario: x.ug_comentario,
        resultado: x.ug_resultado_nombre
          ? { resultado_nombre: x.ug_resultado_nombre, resultado_es_positivo: Boolean(Number(x.ug_resultado_es_positivo)) }
          : null,
        estadoNuevo: x.ug_estado_nombre
          ? { estado_nombre: x.ug_estado_nombre, estado_color_hex: x.ug_estado_color_hex }
          : null
      }
      : null
  };
}

/** Clientes vencidos de un asesor en un grupo, la más vencida primero, por páginas. */
async function vencidasDeAsesor(asesorId, grupoId, { page = 1, limit = 20 } = {}) {
  const hoy = hoyISO();
  const replacements = { asesorId, grupoId, hoy, limit, offset: (page - 1) * limit };
  const [{ total }] = await sequelize.query(`
    SELECT COUNT(*) AS total
      FROM sv_crm_prospectos p
      JOIN sv_cfg_estados_gestion e ON e.estado_id = p.prosp_estado_id
     WHERE ${CONDICION_VENCIDAS_ASESOR}`, { replacements, type: QueryTypes.SELECT });
  const n = Number(total);
  // Primero la página (v) y solo para esos clientes la última gestión, la haya hecho quien sea.
  // La fecha que debía sale como texto: un Date se correría un día al serializarse.
  const filas = n === 0 ? [] : await sequelize.query(`
    SELECT v.prosp_id, v.prox_fecha, v.prox_hora, v.dias_vencida, v.estado_nombre, v.estado_color_hex,
           pe.persona_nombre, pe.persona_apellido, pe.persona_telefono_principal,
           a.area_codigo,
           ug.gest_id AS ug_id, ug.gest_fecha_hora AS ug_fecha_hora, ug.gest_canal AS ug_canal,
           ug.gest_comentario AS ug_comentario,
           r.resultado_nombre AS ug_resultado_nombre, r.resultado_es_positivo AS ug_resultado_es_positivo,
           ue.estado_nombre AS ug_estado_nombre, ue.estado_color_hex AS ug_estado_color_hex
      FROM (
        SELECT p.prosp_id, p.prosp_persona_id, p.prosp_area_id,
               DATE_FORMAT(p.prosp_prox_gestion_fecha, '%Y-%m-%d') AS prox_fecha,
               p.prosp_prox_gestion_hora AS prox_hora,
               DATEDIFF(:hoy, p.prosp_prox_gestion_fecha) AS dias_vencida,
               e.estado_nombre, e.estado_color_hex
          FROM sv_crm_prospectos p
          JOIN sv_cfg_estados_gestion e ON e.estado_id = p.prosp_estado_id
         WHERE ${CONDICION_VENCIDAS_ASESOR}
         ORDER BY p.prosp_prox_gestion_fecha ASC, p.prosp_id ASC
         LIMIT :limit OFFSET :offset
      ) v
      LEFT JOIN sv_crm_personas pe          ON pe.persona_id = v.prosp_persona_id
      LEFT JOIN sv_cfg_areas_negocio a      ON a.area_id = v.prosp_area_id
      LEFT JOIN sv_crm_gestiones ug         ON ug.gest_id = (
             SELECT g2.gest_id FROM sv_crm_gestiones g2
              WHERE g2.gest_prosp_id = v.prosp_id
              ORDER BY g2.gest_fecha_hora DESC, g2.gest_id DESC
              LIMIT 1)
      LEFT JOIN sv_cfg_resultados_gestion r ON r.resultado_id = ug.gest_resultado_id
      LEFT JOIN sv_cfg_estados_gestion ue   ON ue.estado_id = ug.gest_estado_nuevo_id
     ORDER BY v.prox_fecha ASC, v.prosp_id ASC`, { replacements, type: QueryTypes.SELECT });
  return { hoy, total: n, page, limit, hasMore: page * limit < n, items: filas.map(vencidaDeFila) };
}
```

Y `module.exports` queda:

```js
module.exports = { dashboardArea, reporteAsesor, reporteEquipo, gestionesDeAsesor, vencidasDeAsesor };
```

(`sequelize`, `QueryTypes`, `hoyISO` y `nombreDe` ya están en el archivo.)

- [ ] **Step 4: Ver que pasan**

Run: `npx jest tests/reportesEquipoVencidas.service.test.js tests/reportesEquipoGestiones.service.test.js`
Expected: PASS, las 2 suites.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/reportes.service.js tests/reportesEquipoVencidas.service.test.js
git commit -m "feat(sv): el servicio de reportes lista los clientes vencidos de un asesor con su última gestión

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 2 (backend): la ruta de las vencidas del asesor

**Files:**
- Modify: `src/sv/validations/crm.validation.js` (bloque `reportes`, después de `equipoGestiones`)
- Modify: `src/sv/controllers/reportes.controller.js` (función nueva después de `equipoGestiones`, y `module.exports`)
- Modify: `src/sv/routes/reportes.routes.js`
- Test: `tests/reportes.routes.test.js`

**Interfaces:**
- Consumes: `reportes.vencidasDeAsesor(asesorId, grupoId, { page, limit })` (Tarea 1).
- Produces: `GET /api/sv/reportes/equipo/vencidas?asesor_id=&grupo_id=&page=&limit=` → `{ success: true, data: { hoy, total, page, limit, hasMore, items } }`. GenFlow (Tarea 3) lo pide.

- [ ] **Step 1: Pruebas que fallan**

En `tests/reportes.routes.test.js`:

1. El `jest.mock` del servicio de reportes queda:
```js
jest.mock('../src/sv/services/reportes.service', () => ({ dashboardArea: jest.fn(), reporteAsesor: jest.fn(), reporteEquipo: jest.fn(), gestionesDeAsesor: jest.fn(), vencidasDeAsesor: jest.fn() }));
```

2. En el `beforeEach` de arriba, después de `reportes.gestionesDeAsesor.mockResolvedValue({ total: 4, items: [] });`, agregar:
```js
  reportes.vencidasDeAsesor.mockResolvedValue({ total: 3, items: [] });
```

3. Al final del archivo, agregar:
```js
describe('GET /equipo/vencidas', () => {
  const JEFES = ASESORES.filter(([, , , user]) => ![ASESOR, AGENTE, OTRO_ROL].includes(user));
  // Un grupo que cada jefe alcanza: el suyo o, si no tiene, el 1 (gerentes y SUPER_ADMIN ven el área 1).
  const grupoDe = (user) => user.usr_grupo_id || 1;

  test.each(JEFES)('asesor: %s, %s → %i', async (_rol, _cual, estado, user, id) => {
    const r = await pedir(user, `equipo/vencidas?asesor_id=${id}&grupo_id=${grupoDe(user)}`);
    expect(r.status).toBe(estado);
    expect(reportes.vencidasDeAsesor).toHaveBeenCalledTimes(estado === 200 ? 1 : 0);
    if (estado === 403) expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: 'Fuera de tu alcance' });
  });

  test.each(GRUPOS_POR_ROL)('grupo: %s, %s → %i', async (_rol, _cual, estado, user, id) => {
    const r = await pedir(user, `equipo/vencidas?asesor_id=${user.usr_id}&grupo_id=${id}`);
    expect(r.status).toBe(estado);
    expect(reportes.vencidasDeAsesor).toHaveBeenCalledTimes(estado === 200 ? 1 : 0);
    if (estado === 200) expect(reportes.vencidasDeAsesor).toHaveBeenCalledWith(user.usr_id, id, { page: 1, limit: 20 });
    if (estado === 403) expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: 'Grupo fuera de tu alcance' });
    if (estado === 404) expect(r.body).toEqual({ success: false, error: 'NOT_FOUND', message: 'Grupo no encontrado' });
  });

  test.each([['ASESOR', ASESOR], ['AGENTE_SVC', AGENTE], ['un rol desconocido', OTRO_ROL]])('%s no ve las vencidas de nadie, ni las suyas', async (_n, user) => {
    for (const id of [7, 8]) {
      const r = await pedir(user, `equipo/vencidas?asesor_id=${id}&grupo_id=1`);
      expect(r.status).toBe(403);
      expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: 'Solo SUPERVISOR+ pueden ver el equipo' });
    }
    expect(reportes.vencidasDeAsesor).not.toHaveBeenCalled();
  });

  test.each([3, 13, 1, 99])('JEFE_PAP ve siempre el grupo PAP (pide el %i)', async (id) => {
    expect((await pedir(JEFE_PAP, `equipo/vencidas?asesor_id=31&grupo_id=${id}`)).status).toBe(200);
    expect(reportes.vencidasDeAsesor).toHaveBeenCalledWith(31, 3, { page: 1, limit: 20 });
  });

  test('un asesor inactivo no está entre los accesibles', async () => {
    M.SvUsuario.findAll.mockResolvedValue([]);
    expect((await pedir(SUPERVISOR, 'equipo/vencidas?asesor_id=8&grupo_id=1')).status).toBe(403);
    expect(reportes.vencidasDeAsesor).not.toHaveBeenCalled();
  });

  test.each([
    ['sin asesor_id', 'grupo_id=1'],
    ['sin grupo_id', 'asesor_id=8'],
    ['con limit mayor que 50', 'asesor_id=8&grupo_id=1&limit=51'],
    ['con page 0', 'asesor_id=8&grupo_id=1&page=0'],
    ['con un asesor que no es número', 'asesor_id=ana&grupo_id=1']
  ])('%s → 422', async (_n, q) => {
    const r = await pedir(SUPERVISOR, `equipo/vencidas?${q}`);
    expect(r.status).toBe(422);
    expect(r.body.error).toBe('VALIDATION_ERROR');
    expect(reportes.vencidasDeAsesor).not.toHaveBeenCalled();
  });

  test('pasa la página y el tamaño pedidos, y responde lo del servicio', async () => {
    const datos = { hoy: '2026-12-23', total: 45, page: 2, limit: 20, hasMore: true, items: [{ prosp_id: 1 }] };
    reportes.vencidasDeAsesor.mockResolvedValue(datos);
    const r = await pedir(SUPERVISOR, 'equipo/vencidas?asesor_id=8&grupo_id=1&page=2&limit=20');
    expect(r.status).toBe(200);
    expect(reportes.vencidasDeAsesor).toHaveBeenCalledWith(8, 1, { page: 2, limit: 20 });
    expect(r.body).toEqual({ success: true, data: datos });
  });

  test('deja en el log quién consultó, a qué asesor, el grupo y el total', async () => {
    await pedir(SUPERVISOR, 'equipo/vencidas?asesor_id=8&grupo_id=1');
    expect(logger.info).toHaveBeenCalledWith('[REPORTE_EQUIPO_VENCIDAS] usr_id=7 asesor_id=8 grupo_id=1 total=3');
  });

  test('un error del servicio llega al manejador de errores', async () => {
    reportes.vencidasDeAsesor.mockRejectedValue(new Error('se cayó la base'));
    const r = await pedir(SUPERVISOR, 'equipo/vencidas?asesor_id=8&grupo_id=1');
    expect(r.status).toBe(500);
    expect(r.body.success).toBe(false);
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx jest tests/reportes.routes.test.js`
Expected: FAIL en el bloque nuevo (la ruta no existe: 404); las pruebas de antes siguen pasando.

- [ ] **Step 3: Implementar — validación**

En `src/sv/validations/crm.validation.js`, dentro del objeto `reportes`, justo después del bloque `equipoGestiones: Joi.object({ … }),`, agregar:

```js
  // Clientes vencidos de un asesor en un grupo del panel (spec 2026-12-23).
  equipoVencidas: Joi.object({
    asesor_id: Joi.number().integer().min(1).required(),
    grupo_id:  Joi.number().integer().min(1).required(),
    page:      Joi.number().integer().min(1).default(1),
    limit:     Joi.number().integer().min(1).max(50).default(20)
  }),
```

- [ ] **Step 4: Implementar — controlador**

En `src/sv/controllers/reportes.controller.js`, después de la función `equipoGestiones`, agregar:

```js
// Clientes vencidos de un asesor en un grupo (spec 2026-12-23): los mismos que cuenta `equipo`.
// El acceso al asesor es el de la lista de gestiones; el grupo, el del panel (JEFE_PAP, siempre el PAP).
async function equipoVencidas(req, res, next) {
  try {
    const rol = rolDe(req.user);
    if (!ROLES_SUPERVISORES.includes(rol)) return prohibido(res, 'Solo SUPERVISOR+ pueden ver el equipo');
    const { asesor_id: asesorId, page, limit } = req.query;
    if (!(await asesorAlAlcance(req.user, asesorId))) return prohibido(res, 'Fuera de tu alcance');
    let grupoId = req.query.grupo_id;
    if (rol === ROLES.JEFE_PAP) grupoId = GRUPO_PAP_ID;
    else if (!(await grupoAlAlcance(req, res, grupoId))) return;
    const r = await reportes.vencidasDeAsesor(asesorId, grupoId, { page, limit });
    logger.info(`[REPORTE_EQUIPO_VENCIDAS] usr_id=${req.user.usr_id} asesor_id=${asesorId} grupo_id=${grupoId} total=${r.total}`);
    return ok(res, r);
  } catch (e) {
    return next(e);
  }
}
```

Y `module.exports` queda:

```js
module.exports = { dashboard, asesor, equipo, equipoGestiones, equipoVencidas };
```

- [ ] **Step 5: Implementar — ruta**

En `src/sv/routes/reportes.routes.js`, después de la línea de `/equipo/gestiones`, agregar:

```js
router.get('/equipo/vencidas', validate(v.reportes.equipoVencidas, 'query'), ctrl.equipoVencidas);
```

- [ ] **Step 6: Ver que pasan**

Run: `npx jest tests/reportes.routes.test.js tests/reportesEquipoVencidas.service.test.js tests/reportesEquipoGestiones.service.test.js`
Expected: PASS, las 3 suites.

- [ ] **Step 7: Suite completa del backend**

Run: `npx jest --testPathIgnorePatterns=/node_modules/ '--testPathIgnorePatterns=\.int\.test\.js$' --testPathIgnorePatterns=src/trk/__tests__/servidor.test.js 2>&1 | tail -40`
Expected: solo fallan las suites de base de las Restricciones globales (y, a veces, las intermitentes). Ninguna `*.int.test.js` en la salida. Cualquier otra que falle se corre sola; si sigue fallando, se reporta sin tocar código ajeno.

- [ ] **Step 8: Commit**

```bash
git add src/sv/validations/crm.validation.js src/sv/controllers/reportes.controller.js src/sv/routes/reportes.routes.js tests/reportes.routes.test.js
git commit -m "feat(sv): ruta de los clientes vencidos de un asesor para el panel del supervisor

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 3 (GenFlow): la ventana de las vencidas del asesor

**Files:**
- Modify: `src/api/reportesApi.js`
- Modify: `src/api/__tests__/reportesApi.spec.js`
- Create: `src/components/dashboard/VencidasAsesorModal.vue`
- Create: `src/components/dashboard/__tests__/VencidasAsesorModal.spec.js`

**Interfaces:**
- Consumes: `GET /reportes/equipo/vencidas` (Tareas 1-2), con la respuesta de las Restricciones globales.
- Consumes: `GestionesClienteModal` (`src/components/reportes/GestionesClienteModal.vue`), props `open` (Boolean), `prospId` (Number o null), `cliente` (String); emite `close`.
- Produces: `reportesApi.equipoVencidas(params)`; `<VencidasAsesorModal :open :asesor @close />` con `asesor = { usrId, nombre, grupoId }`. La Tarea 4 la monta en el panel.

- [ ] **Step 1: Pruebas que fallan**

1. En `src/api/__tests__/reportesApi.spec.js`, dentro del `describe`, después de la prueba `'prenecVentas pide las ventas del rango'`, agregar:
```js
  it('equipoVencidas pide los clientes vencidos de un asesor en un grupo', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { items: [] } } });
    const params = { asesor_id: 8, grupo_id: 11, page: 2, limit: 20 };
    expect(await reportesApi.equipoVencidas(params)).toEqual({ success: true, data: { items: [] } });
    expect(api.get).toHaveBeenCalledWith('/reportes/equipo/vencidas', { params });
  });
```

2. Crear `src/components/dashboard/__tests__/VencidasAsesorModal.spec.js`:
```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { equipoVencidas: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import VencidasAsesorModal from '@/components/dashboard/VencidasAsesorModal.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import { fmtFecha, fmtFechaHora } from '@/utils/format';

const ULTIMA = {
  gest_id: 501, gest_fecha_hora: '2026-12-10T10:15:00', gest_canal: 'llamada', gest_comentario: 'No contestó, volver a llamar',
  resultado: { resultado_nombre: 'No contesta', resultado_es_positivo: false },
  estadoNuevo: { estado_nombre: 'Seguimiento', estado_color_hex: '#C8902A' }
};
const C = (id, extra = {}) => ({
  prosp_id: id, nombre: 'Ana Ruiz', telefono: '3001234567', area_codigo: 'PRENEC',
  estado: { estado_nombre: 'Interesado', estado_color_hex: '#1A5C8A' },
  prox_fecha: '2026-12-11', prox_hora: '09:00:00', dias_vencida: 12, ultima_gestion: ULTIMA, ...extra
});
const PAGINA = (items, { total = items.length, hasMore = false, page = 1 } = {}) =>
  ({ success: true, data: { hoy: '2026-12-23', items, total, page, limit: 20, hasMore } });
const ERROR = (message) => ({ response: { data: { success: false, error: 'INTERNAL_ERROR', message } } });
const ids = (w) => w.findAll('[data-testid^="vencida-"]').map((e) => Number(e.attributes('data-testid').slice(8)));
const ASESOR = { usrId: 8, nombre: 'Carmen Contreras', grupoId: 11 };
const historial = (w) => w.findComponent({ name: 'GestionesClienteModal' });

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function factory(props = {}) {
  return mount(VencidasAsesorModal, {
    props: { open: true, asesor: ASESOR, ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true, GestionesClienteModal: true } }
  });
}

describe('VencidasAsesorModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la página 1 del asesor en su grupo y pinta los clientes en el orden del servidor', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12), C(13, { nombre: 'Luis Pérez', dias_vencida: 3, prox_fecha: '2026-12-20' })]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.equipoVencidas).toHaveBeenCalledWith({ asesor_id: 8, grupo_id: 11, page: 1, limit: 20 });
    expect(w.text()).toContain('Vencidas de Carmen Contreras');
    expect(w.get('[data-testid="vencidas-total"]').text()).toBe(`2 clientes · al ${fmtFecha('2026-12-23')}`);
    expect(ids(w)).toEqual([12, 13]);
    expect(w.find('[data-testid="vencidas-mas"]').exists()).toBe(false);
  });

  it('un solo cliente', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12)]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-total"]').text()).toBe(`1 cliente · al ${fmtFecha('2026-12-23')}`);
  });

  it('el total es el del backend aunque la página traiga menos', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12), C(13)], { total: 45, hasMore: true }));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-total"]').text()).toBe(`45 clientes · al ${fmtFecha('2026-12-23')}`);
  });

  it('cada cliente dice quién es, su estado, cuándo debía gestionarse y cuántos días lleva', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12), C(13, { prox_hora: null, dias_vencida: 1 })]));
    const w = factory();
    await flushPromises();
    const c12 = w.get('[data-testid="vencida-12"]');
    expect(c12.get('[data-testid="cliente-nombre"]').text()).toBe('Ana Ruiz');
    expect(c12.get('[data-testid="cliente-telefono"]').text()).toBe('3001234567');
    expect(c12.get('[data-testid="cliente-estado"]').text()).toBe('Interesado');
    expect(c12.get('[data-testid="cliente-debia"]').text()).toBe(`Debía: ${fmtFecha('2026-12-11')}, 09:00`);
    expect(c12.get('[data-testid="cliente-dias"]').text()).toBe('12 días');
    expect(c12.get('[data-testid="cliente-dias"]').classes()).toContain('text-danger');
    const c13 = w.get('[data-testid="vencida-13"]');
    expect(c13.get('[data-testid="cliente-debia"]').text()).toBe(`Debía: ${fmtFecha('2026-12-11')}`);
    expect(c13.get('[data-testid="cliente-dias"]').text()).toBe('1 día');
  });

  it('sin nombre, sin teléfono y sin estado', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12, { nombre: null, telefono: null, estado: null })]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="cliente-nombre"]').text()).toBe('Sin nombre');
    expect(w.get('[data-testid="cliente-telefono"]').text()).toBe('—');
    expect(w.find('[data-testid="cliente-estado"]').exists()).toBe(false);
  });

  it('muestra la última gestión: fecha y hora, resultado, estado nuevo y el comentario en 2 líneas', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12)]));
    const w = factory();
    await flushPromises();
    const u = w.get('[data-testid="ultima-gestion"]');
    expect(u.text()).toContain('Última gestión');
    expect(u.get('[data-testid="ultima-canal"]').text()).toBe('📞');
    expect(u.get('[data-testid="ultima-fecha"]').text()).toBe(fmtFechaHora('2026-12-10T10:15:00'));
    expect(u.get('[data-testid="ultima-resultado"]').text()).toBe('· No contesta');
    expect(u.get('[data-testid="ultima-estado"]').text()).toBe('→ Seguimiento');
    expect(u.get('[data-testid="ultima-comentario"]').text()).toBe('No contestó, volver a llamar');
    expect(u.get('[data-testid="ultima-comentario"]').classes()).toContain('line-clamp-2');
    expect(w.find('[data-testid="sin-gestiones"]').exists()).toBe(false);
  });

  it('sin gestiones lo dice; una última gestión sin resultado, estado ni comentario muestra solo la fecha', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([
      C(12, { ultima_gestion: null }),
      C(13, { ultima_gestion: { ...ULTIMA, resultado: null, estadoNuevo: null, gest_comentario: null } })
    ]));
    const w = factory();
    await flushPromises();
    const c12 = w.get('[data-testid="vencida-12"]');
    expect(c12.get('[data-testid="sin-gestiones"]').text()).toBe('Sin gestiones');
    expect(c12.find('[data-testid="ultima-gestion"]').exists()).toBe(false);
    const c13 = w.get('[data-testid="vencida-13"]');
    expect(c13.get('[data-testid="ultima-fecha"]').text()).toBe(fmtFechaHora('2026-12-10T10:15:00'));
    expect(c13.find('[data-testid="ultima-resultado"]').exists()).toBe(false);
    expect(c13.find('[data-testid="ultima-estado"]').exists()).toBe(false);
    expect(c13.find('[data-testid="ultima-comentario"]').exists()).toBe(false);
  });

  it('Ver gestiones abre el historial del cliente encima y al cerrarlo se quita', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12), C(13, { nombre: null })]));
    const w = factory();
    await flushPromises();
    expect(historial(w).props('open')).toBe(false);
    await w.get('[data-testid="btn-historial-12"]').trigger('click');
    expect(w.get('[data-testid="btn-historial-12"]').text()).toBe('Ver gestiones');
    expect(historial(w).props('open')).toBe(true);
    expect(historial(w).props('prospId')).toBe(12);
    expect(historial(w).props('cliente')).toBe('Ana Ruiz');
    historial(w).vm.$emit('close');
    await flushPromises();
    expect(historial(w).props('open')).toBe(false);
    expect(w.emitted('close')).toBeUndefined();
    await w.get('[data-testid="btn-historial-13"]').trigger('click');
    expect(historial(w).props('prospId')).toBe(13);
    expect(historial(w).props('cliente')).toBe('Sin nombre');
  });

  it('Ver cliente abre la ficha de Prenecesidad y cierra la ventana', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12)]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="btn-ver-cliente-12"]').text()).toBe('Ver cliente');
    await w.get('[data-testid="btn-ver-cliente-12"]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 12 } });
    expect(w.emitted('close')).toHaveLength(1);
  });

  it.each([['SVC'], [null]])('con un cliente de área %p no hay Ver cliente, pero sí Ver gestiones', async (area) => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12, { area_codigo: area })]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="btn-ver-cliente-12"]').exists()).toBe(false);
    expect(w.find('[data-testid="btn-historial-12"]').exists()).toBe(true);
  });

  it('cerrada no pide nada', async () => {
    factory({ open: false });
    await flushPromises();
    expect(reportesApi.equipoVencidas).not.toHaveBeenCalled();
  });

  it('sin grupo no pide nada', async () => {
    factory({ asesor: { usrId: 8, nombre: 'Carmen Contreras' } });
    await flushPromises();
    expect(reportesApi.equipoVencidas).not.toHaveBeenCalled();
  });

  it('muestra "Cargando…" mientras llega la primera página', async () => {
    const d = diferido();
    reportesApi.equipoVencidas.mockReturnValue(d.promise);
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-cargando"]').text()).toBe('Cargando…');
    d.resolve(PAGINA([C(12)]));
    await flushPromises();
    expect(w.find('[data-testid="vencidas-cargando"]').exists()).toBe(false);
  });

  it('Ver más pide la página 2 y la agrega al final sin repetir', async () => {
    reportesApi.equipoVencidas
      .mockResolvedValueOnce(PAGINA([C(12), C(13)], { total: 3, hasMore: true }))
      .mockResolvedValueOnce(PAGINA([C(13), C(14)], { total: 3, page: 2 }));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-mas"]').text()).toBe('Ver más');
    await w.get('[data-testid="vencidas-mas"]').trigger('click');
    await flushPromises();
    expect(reportesApi.equipoVencidas).toHaveBeenLastCalledWith({ asesor_id: 8, grupo_id: 11, page: 2, limit: 20 });
    expect(ids(w)).toEqual([12, 13, 14]);
    expect(w.find('[data-testid="vencidas-mas"]').exists()).toBe(false);
  });

  it('sin clientes vencidos lo dice y no muestra el total', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-vacio"]').text()).toBe('No tiene clientes vencidos.');
    expect(w.find('[data-testid="vencidas-total"]').exists()).toBe(false);
  });

  it('con un error muestra el mensaje y Reintentar pide la misma página sin perder lo cargado', async () => {
    reportesApi.equipoVencidas
      .mockResolvedValueOnce(PAGINA([C(12)], { total: 2, hasMore: true }))
      .mockRejectedValueOnce(ERROR('Fuera de tu alcance'))
      .mockResolvedValueOnce(PAGINA([C(14)], { total: 2, page: 2 }));
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="vencidas-mas"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="vencidas-error"]').text()).toContain('Fuera de tu alcance');
    expect(ids(w)).toEqual([12]);
    expect(w.get('[data-testid="vencidas-reintentar"]').text()).toBe('Reintentar');
    await w.get('[data-testid="vencidas-reintentar"]').trigger('click');
    await flushPromises();
    expect(reportesApi.equipoVencidas).toHaveBeenLastCalledWith({ asesor_id: 8, grupo_id: 11, page: 2, limit: 20 });
    expect(ids(w)).toEqual([12, 14]);
  });

  it('una respuesta pedida antes de cerrar no se pinta al volver a abrir', async () => {
    const vieja = diferido();
    const nueva = diferido();
    reportesApi.equipoVencidas.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
    const w = factory();
    await flushPromises();
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await flushPromises();
    vieja.resolve(PAGINA([C(12)]));
    await flushPromises();
    expect(ids(w)).toEqual([]);
    nueva.resolve(PAGINA([C(15)]));
    await flushPromises();
    expect(ids(w)).toEqual([15]);
  });

  it('al pasar a otro asesor descarta la respuesta del anterior y cierra el historial abierto', async () => {
    const primera = diferido();
    reportesApi.equipoVencidas
      .mockResolvedValueOnce(PAGINA([C(12)]))
      .mockReturnValueOnce(primera.promise)
      .mockResolvedValueOnce(PAGINA([C(19)]));
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="btn-historial-12"]').trigger('click');
    expect(historial(w).props('open')).toBe(true);
    await w.setProps({ asesor: { usrId: 9, nombre: 'Luis Pérez', grupoId: 11 } });
    await w.setProps({ asesor: { usrId: 10, nombre: 'Marta Gómez', grupoId: 1 } });
    await flushPromises();
    primera.resolve(PAGINA([C(17)]));
    await flushPromises();
    expect(reportesApi.equipoVencidas).toHaveBeenLastCalledWith({ asesor_id: 10, grupo_id: 1, page: 1, limit: 20 });
    expect(ids(w)).toEqual([19]);
    expect(w.text()).toContain('Vencidas de Marta Gómez');
    expect(historial(w).props('open')).toBe(false);
  });

  it('cerrar la ventana emite close', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    w.findComponent(BaseModal).vm.$emit('close');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/api/__tests__/reportesApi.spec.js src/components/dashboard/__tests__/VencidasAsesorModal.spec.js`
Expected: FAIL — `reportesApi.equipoVencidas is not a function` y no se encuentra `VencidasAsesorModal.vue`.

- [ ] **Step 3: Implementar — API**

En `src/api/reportesApi.js`, después de la línea de `equipoGestiones`, agregar:

```js
  /** Clientes vencidos de un asesor en un grupo (spec 2026-12-23): { asesor_id, grupo_id, page, limit }. */
  equipoVencidas: (params = {}) => api.get('/reportes/equipo/vencidas', { params }).then(r => r.data),
```

- [ ] **Step 4: Implementar — ventana**

Crear `src/components/dashboard/VencidasAsesorModal.vue`:

```vue
<script setup>
/**
 * VencidasAsesorModal.vue — clientes vencidos de un asesor en el panel del supervisor
 * (spec 2026-12-23). Los pide a GET /reportes/equipo/vencidas, con la misma condición del número
 * de la tabla, la más vencida primero. Cada cliente trae su última gestión; "Ver gestiones" abre su
 * historial completo (GestionesClienteModal) encima de esta ventana. La carga sigue el patrón de
 * GestionesAsesorModal.
 */
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { reportesApi } from '@/api/reportesApi';
import { useApiError } from '@/composables/useApiError';
import { fmtFecha, fmtFechaHora } from '@/utils/format';
import { iconoCanal } from '@/utils/canales';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  open:   { type: Boolean, required: true },
  asesor: { type: Object, default: null }   // { usrId, nombre, grupoId }
});
const emit = defineEmits(['close']);

const router = useRouter();
const { extract } = useApiError();
const LIMITE = 20;

const items = ref([]);
const total = ref(0);
const hoy = ref('');         // 'YYYY-MM-DD' con que el servidor decidió qué está vencido
const pagina = ref(0);       // última página cargada; la siguiente es pagina + 1
const hayMas = ref(false);
const cargando = ref(false);
const error = ref(null);     // mensaje de un error que se puede reintentar
const historial = ref(null); // cliente cuyo historial se ve encima: { prospId, nombre }
let pedido = 0;              // solo se aplica la respuesta del último pedido

const titulo = computed(() => `Vencidas de ${props.asesor?.nombre || ''}`.trim());
const totalTexto = computed(() => `${total.value} ${total.value === 1 ? 'cliente' : 'clientes'} · al ${fmtFecha(hoy.value)}`);
const textoDias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
// La hora llega como 'HH:MM:SS'; se muestra 'HH:MM'.
const textoDebia = (c) => `Debía: ${fmtFecha(c.prox_fecha)}${c.prox_hora ? `, ${c.prox_hora.slice(0, 5)}` : ''}`;

async function pedirSiguiente() {
  const usrId = props.asesor?.usrId;
  const grupoId = props.asesor?.grupoId;
  if (!usrId || !grupoId) return;
  const n = pagina.value + 1;
  const actual = ++pedido;
  cargando.value = true;
  error.value = null;
  try {
    const datos = (await reportesApi.equipoVencidas({ asesor_id: usrId, grupo_id: grupoId, page: n, limit: LIMITE })).data;
    if (actual !== pedido) return;
    // Si un cliente salió o entró a las vencidas con la ventana abierta, la página siguiente puede repetir una fila.
    const vistos = new Set(items.value.map((c) => c.prosp_id));
    items.value = [...items.value, ...(datos.items || []).filter((c) => !vistos.has(c.prosp_id))];
    total.value = Number(datos.total) || 0;
    hoy.value = datos.hoy || '';
    pagina.value = n;
    hayMas.value = !!datos.hasMore;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

function verHistorial(c) {
  historial.value = { prospId: c.prosp_id, nombre: c.nombre || 'Sin nombre' };
}

function verCliente(c) {
  router.push({ name: 'prenec-ficha', params: { id: c.prosp_id } });
  emit('close');
}

// Al abrir, al cerrar o al cambiar de asesor o de grupo: lo que esté en camino se descarta, el
// historial abierto se cierra y la lista vuelve a empezar desde la página 1.
watch(() => [props.open, props.asesor?.usrId, props.asesor?.grupoId], ([abierto]) => {
  pedido++;
  items.value = [];
  total.value = 0;
  hoy.value = '';
  pagina.value = 0;
  hayMas.value = false;
  cargando.value = false;
  error.value = null;
  historial.value = null;
  if (abierto) pedirSiguiente();
}, { immediate: true });
</script>

<template>
  <BaseModal :open="open" :title="titulo" @close="emit('close')">
    <p v-if="pagina > 0 && total > 0" data-testid="vencidas-total" class="mb-4 text-sm font-semibold text-text2">
      {{ totalTexto }}
    </p>

    <p v-if="cargando && !items.length" data-testid="vencidas-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="vencidas-vacio" class="text-sm text-text3">
      No tiene clientes vencidos.
    </p>

    <ul v-if="items.length" data-testid="vencidas-lista" class="space-y-3">
      <li v-for="c in items" :key="c.prosp_id" :data-testid="`vencida-${c.prosp_id}`"
          class="rounded-sv border border-text3/15 px-3 py-3">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span data-testid="cliente-nombre" class="font-semibold text-text1">{{ c.nombre || 'Sin nombre' }}</span>
          <span data-testid="cliente-telefono" class="text-text3">{{ c.telefono || '—' }}</span>
          <span v-if="c.estado?.estado_nombre" data-testid="cliente-estado" class="text-xs px-2 py-0.5 rounded-full"
                :style="`background:${c.estado.estado_color_hex}1f; color:${c.estado.estado_color_hex}`">{{ c.estado.estado_nombre }}</span>
        </div>
        <div class="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
          <span data-testid="cliente-debia" class="text-text2">{{ textoDebia(c) }}</span>
          <span data-testid="cliente-dias" class="font-semibold text-danger">{{ textoDias(c.dias_vencida) }}</span>
        </div>
        <div v-if="c.ultima_gestion" data-testid="ultima-gestion" class="mt-2 rounded-sv bg-cream px-3 py-2 text-sm">
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-text3">
            <span data-testid="ultima-canal" :title="c.ultima_gestion.gest_canal">{{ iconoCanal(c.ultima_gestion.gest_canal) }}</span>
            <span class="font-semibold text-text2">Última gestión</span>
            <span data-testid="ultima-fecha">{{ fmtFechaHora(c.ultima_gestion.gest_fecha_hora) }}</span>
            <span v-if="c.ultima_gestion.resultado" data-testid="ultima-resultado">· {{ c.ultima_gestion.resultado.resultado_nombre }}</span>
            <span v-if="c.ultima_gestion.estadoNuevo" data-testid="ultima-estado">→ {{ c.ultima_gestion.estadoNuevo.estado_nombre }}</span>
          </div>
          <p v-if="c.ultima_gestion.gest_comentario" data-testid="ultima-comentario" class="mt-1 line-clamp-2 text-text2">{{ c.ultima_gestion.gest_comentario }}</p>
        </div>
        <p v-else data-testid="sin-gestiones" class="mt-2 text-xs text-text3">Sin gestiones</p>
        <div class="mt-2 flex flex-wrap justify-end gap-2">
          <BaseButton variant="secondary" size="sm" :data-testid="`btn-historial-${c.prosp_id}`"
                      @click="verHistorial(c)">Ver gestiones</BaseButton>
          <BaseButton v-if="c.area_codigo === 'PRENEC'" variant="secondary" size="sm"
                      :data-testid="`btn-ver-cliente-${c.prosp_id}`" @click="verCliente(c)">Ver cliente</BaseButton>
        </div>
      </li>
    </ul>

    <div v-if="error" data-testid="vencidas-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="vencidas-reintentar"
                  :loading="cargando" @click="pedirSiguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="vencidas-mas"
                  :loading="cargando" @click="pedirSiguiente">Ver más</BaseButton>
    </div>

    <GestionesClienteModal :open="!!historial" :prosp-id="historial?.prospId ?? null"
                           :cliente="historial?.nombre || ''" @close="historial = null" />
  </BaseModal>
</template>
```

- [ ] **Step 5: Ver que pasan**

Run: `npx vitest run src/api/__tests__/reportesApi.spec.js src/components/dashboard/__tests__/VencidasAsesorModal.spec.js src/components/dashboard/__tests__/GestionesAsesorModal.spec.js`
Expected: PASS, sin avisos de Vue.

- [ ] **Step 6: Commit**

```bash
git add src/api/reportesApi.js src/api/__tests__/reportesApi.spec.js src/components/dashboard/VencidasAsesorModal.vue src/components/dashboard/__tests__/VencidasAsesorModal.spec.js
git commit -m "feat(crm): ventana con los clientes vencidos de un asesor, su última gestión y su historial

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 4 (GenFlow): el número de Vencidas abre la ventana

**Files:**
- Modify: `src/components/dashboard/TablaAsesores.vue`
- Modify: `src/components/dashboard/__tests__/TablaAsesores.spec.js`
- Modify: `src/views/prenecesidad/PanelSupervisor.vue`
- Create: `src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js`

**Interfaces:**
- Consumes: `<VencidasAsesorModal :open :asesor @close />` con `asesor = { usrId, nombre, grupoId }` (Tarea 3).
- Produces: `TablaAsesores` emite `ver-vencidas` con la fila (además de `ver-gestiones`).

- [ ] **Step 1: Pruebas que fallan**

1. En `src/components/dashboard/__tests__/TablaAsesores.spec.js`, al final del `describe`, agregar:
```js
  it('con vencidas, el número rojo es un botón que emite ver-vencidas con la fila', async () => {
    const fila = { ...FILA, snap_vencidas_acumuladas: 4, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila] } });
    const b = w.get('[data-testid="btn-vencidas-8"]');
    expect(b.element.tagName).toBe('BUTTON');
    expect(b.attributes('type')).toBe('button');
    expect(b.text()).toBe('4');
    expect(b.classes()).toContain('text-danger');
    expect(b.attributes('aria-label')).toBe('Ver las vencidas de Denis M');
    expect(b.attributes('title')).toBe('Ver las vencidas de Denis M');
    await b.trigger('click');
    expect(w.emitted('ver-vencidas')).toEqual([[fila]]);
    expect(w.emitted('ver-gestiones')).toBeUndefined();
  });

  it('sin vencidas el número sigue siendo texto', () => {
    const fila = { ...FILA, snap_vencidas_acumuladas: 0, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila] } });
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    expect(w.findAll('td')[4].text()).toBe('0');
  });
```

2. Crear `src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js`:
```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { equipo: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import PanelSupervisor from '@/views/prenecesidad/PanelSupervisor.vue';

const fila = (usrId, nombre, apellido, vencidas) => ({
  snap_usuario_id: usrId, usuario: { usr_id: usrId, usr_nombre: nombre, usr_apellido: apellido, usr_email: 'x@x' },
  snap_gestiones_realizadas: 0, snap_interesados_nuevos: 0, snap_contratos_cerrados: 0,
  snap_valor_vendido_cop: 0, snap_vencidas_acumuladas: vencidas, snap_meta_contratos: 0
});
const CARMEN = fila(8, 'Carmen', 'Contreras', 4);
const LUIS = fila(9, 'Luis', 'Pérez', 2);
const UN_GRUPO = [{ grupo_id: 1, grupo_nombre: 'Prenecesidad 1' }];
const DOS_GRUPOS = [{ grupo_id: 1, grupo_nombre: 'Prenecesidad 1' }, { grupo_id: 11, grupo_nombre: 'Prenecesidad 2' }];
const respuesta = (asesores) => ({ success: true, data: { registra_ventas: false, asesores } });

function factory(grupos) {
  return mount(PanelSupervisor, {
    global: {
      plugins: [createTestingPinia({
        createSpy: vi.fn,
        initialState: { svAuth: { usuario: { usr_id: 7, grupos_supervisados: grupos } } }
      })],
      stubs: { CargarListaModal: true, GestionesAsesorModal: true, VencidasAsesorModal: true, teleport: true }
    }
  });
}
const modal = (w) => w.findComponent({ name: 'VencidasAsesorModal' });

describe('PanelSupervisor · vencidas del asesor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reportesApi.equipo.mockImplementation(async (grupoId) => respuesta(grupoId === 11 ? [LUIS] : [CARMEN]));
  });

  it('empieza con la ventana cerrada', async () => {
    const w = factory(UN_GRUPO);
    await flushPromises();
    expect(modal(w).props('open')).toBe(false);
  });

  it('con un grupo, el clic en las vencidas abre la ventana con el asesor y ese grupo', async () => {
    const w = factory(UN_GRUPO);
    await flushPromises();
    await w.get('[data-testid="btn-vencidas-8"]').trigger('click');
    expect(modal(w).props('open')).toBe(true);
    expect(modal(w).props('asesor')).toEqual({ usrId: 8, nombre: 'Carmen Contreras', grupoId: 1 });
  });

  it('en Consolidado, cada fila abre la ventana con el grupo de donde salió', async () => {
    const w = factory(DOS_GRUPOS);
    await flushPromises();
    await w.get('[data-testid="btn-vencidas-9"]').trigger('click');
    expect(modal(w).props('asesor')).toEqual({ usrId: 9, nombre: 'Luis Pérez', grupoId: 11 });
    await w.get('[data-testid="btn-vencidas-8"]').trigger('click');
    expect(modal(w).props('asesor')).toEqual({ usrId: 8, nombre: 'Carmen Contreras', grupoId: 1 });
  });

  it('en la pestaña de un grupo, la ventana pide ese grupo', async () => {
    const w = factory(DOS_GRUPOS);
    await flushPromises();
    const pestana = w.findAll('button').find((b) => b.text().startsWith('Prenecesidad 2'));
    await pestana.trigger('click');
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    await w.get('[data-testid="btn-vencidas-9"]').trigger('click');
    expect(modal(w).props('asesor')).toEqual({ usrId: 9, nombre: 'Luis Pérez', grupoId: 11 });
  });

  it('el KPI de Vencidas sigue sumando las de las filas', async () => {
    const w = factory(DOS_GRUPOS);
    await flushPromises();
    expect(w.text()).toContain('Vencidas');
    const kpi = w.findAllComponents({ name: 'KpiCard' }).find((k) => k.props('label') === 'Vencidas');
    expect(kpi.props('value')).toBe(6);
  });

  it('al cerrar la ventana se quita', async () => {
    const w = factory(UN_GRUPO);
    await flushPromises();
    await w.get('[data-testid="btn-vencidas-8"]').trigger('click');
    modal(w).vm.$emit('close');
    await flushPromises();
    expect(modal(w).props('open')).toBe(false);
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/components/dashboard/__tests__/TablaAsesores.spec.js src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js`
Expected: FAIL — no existe `btn-vencidas-8` ni el componente `VencidasAsesorModal` en el panel. (La prueba del KPI y la de "sin vencidas" ya pasan.)

- [ ] **Step 3: Implementar — tabla**

En `src/components/dashboard/TablaAsesores.vue`:

1. La línea
```js
const emit = defineEmits(['ver-gestiones']);
```
pasa a
```js
// ver-gestiones (spec 2026-12-10) y ver-vencidas (spec 2026-12-23) llevan la fila.
const emit = defineEmits(['ver-gestiones', 'ver-vencidas']);
```

2. La celda de Vencidas
```html
          <td class="px-4 py-3 text-right" :class="a.snap_vencidas_acumuladas > 0 ? 'text-danger font-semibold' : 'text-text3'">
            {{ a.snap_vencidas_acumuladas }}
          </td>
```
pasa a
```html
          <td class="px-4 py-3 text-right" :class="a.snap_vencidas_acumuladas > 0 ? 'text-danger font-semibold' : 'text-text3'">
            <button v-if="a.snap_vencidas_acumuladas > 0" type="button"
                    :data-testid="`btn-vencidas-${a.usuario?.usr_id}`"
                    :title="`Ver las vencidas de ${nombreDe(a)}`"
                    :aria-label="`Ver las vencidas de ${nombreDe(a)}`"
                    class="font-semibold text-danger hover:underline"
                    @click="emit('ver-vencidas', a)">{{ a.snap_vencidas_acumuladas }}</button>
            <template v-else>{{ a.snap_vencidas_acumuladas }}</template>
          </td>
```

- [ ] **Step 4: Implementar — panel**

En `src/views/prenecesidad/PanelSupervisor.vue`:

1. Después de `import GestionesAsesorModal from '@/components/dashboard/GestionesAsesorModal.vue';` agregar:
```js
import VencidasAsesorModal from '@/components/dashboard/VencidasAsesorModal.vue';
```

2. Después de la función `verGestiones` (y antes de `// Presets de rango`), agregar:
```js
// Asesor cuyas vencidas se ven, con el grupo de su fila: el número se contó en ese grupo (spec 2026-12-23).
const viendoVencidas = ref(null);
function verVencidas(a) {
  viendoVencidas.value = {
    usrId: a.usuario?.usr_id,
    nombre: `${a.usuario?.usr_nombre || ''} ${a.usuario?.usr_apellido || ''}`.trim(),
    grupoId: a.grupoId
  };
}
```

3. El `computed` `asesoresVisibles` completo
```js
// Asesores y totales del tab activo
const asesoresVisibles = computed(() => {
  if (tab.value === 'consolidado') {
    // Concatena asesores de todos los grupos
    return Array.from(dataPorGrupo.value.values()).flatMap(d => d?.asesores || []);
  }
  const gid = parseInt(tab.value);
  return dataPorGrupo.value.get(gid)?.asesores || [];
});
```
pasa a
```js
// Cada fila lleva el grupo con que se cargó: la ventana de vencidas pide ese grupo (spec 2026-12-23).
const conGrupo = (gid, d) => (d?.asesores || []).map((a) => ({ ...a, grupoId: gid }));

// Asesores y totales del tab activo
const asesoresVisibles = computed(() => {
  if (tab.value === 'consolidado') {
    // Concatena asesores de todos los grupos
    return Array.from(dataPorGrupo.value.entries()).flatMap(([gid, d]) => conGrupo(gid, d));
  }
  const gid = parseInt(tab.value);
  return conGrupo(gid, dataPorGrupo.value.get(gid));
});
```

4. En el `<template>`, la tabla
```html
      <TablaAsesores :asesores="asesoresVisibles" :con-ventas="conVentas" @ver-gestiones="verGestiones" />
```
pasa a
```html
      <TablaAsesores :asesores="asesoresVisibles" :con-ventas="conVentas" @ver-gestiones="verGestiones"
                     @ver-vencidas="verVencidas" />
```

5. Después de `<GestionesAsesorModal … @close="viendo = null" />`, agregar:
```html
    <VencidasAsesorModal :open="!!viendoVencidas" :asesor="viendoVencidas" @close="viendoVencidas = null" />
```

- [ ] **Step 5: Ver que pasan**

Run: `npx vitest run src/components/dashboard/__tests__/TablaAsesores.spec.js src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js src/views/prenecesidad/__tests__/PanelSupervisor.gestiones.spec.js src/components/dashboard/__tests__/VencidasAsesorModal.spec.js`
Expected: PASS, sin avisos de Vue.

- [ ] **Step 6: Suite completa y build**

Run: `npx vitest run 2>&1 | tail -15` y luego `npm run build 2>&1 | tail -5`
Expected: todas las pruebas pasan y el build termina sin error. No publicar nada; no agregar `dist/` al commit.

- [ ] **Step 7: Commit**

```bash
git add src/components/dashboard/TablaAsesores.vue src/components/dashboard/__tests__/TablaAsesores.spec.js src/views/prenecesidad/PanelSupervisor.vue src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js
git commit -m "feat(crm): el número de vencidas del panel del supervisor abre los clientes vencidos del asesor

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 5 (GenFlow): el botón de vencidas sale solo en el panel de Prenecesidad

Decisión del usuario tras la revisión final (spec 4.5): `PanelSupervisor.vue` también lo usan `/emp/supervisor`, `/pap/supervisor` y `/svc/supervisor` (sus vistas lo envuelven sin props). El botón y la ventana quedan solo en `/prenec/supervisor`; en los otros paneles el número sigue como texto rojo.

**Files:**
- Modify: `src/components/dashboard/TablaAsesores.vue`
- Modify: `src/components/dashboard/__tests__/TablaAsesores.spec.js`
- Modify: `src/views/prenecesidad/PanelSupervisor.vue`
- Modify: `src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js`
- Modify: `src/router/index.js` (ruta `prenec-supervisor`)
- Create: `src/router/__tests__/supervisor.spec.js`

**Interfaces:**
- Consumes: `TablaAsesores` (emite `ver-vencidas`), `PanelSupervisor` con `verVencidas`/`viendoVencidas` y `<VencidasAsesorModal>` (Tarea 4).
- Produces: prop `conVencidas` (Boolean, por omisión `false`) en `TablaAsesores` y en `PanelSupervisor`; la ruta `prenec-supervisor` la pasa en `true`.

- [ ] **Step 1: Pruebas que fallan**

1. En `src/components/dashboard/__tests__/TablaAsesores.spec.js`, las dos pruebas que agregó la Tarea 4 (`'con vencidas, el número rojo es un botón que emite ver-vencidas con la fila'` y `'sin vencidas el número sigue siendo texto'`) quedan así, y se agrega una tercera después de ellas:
```js
  it('con vencidas, el número rojo es un botón que emite ver-vencidas con la fila', async () => {
    const fila = { ...FILA, snap_vencidas_acumuladas: 4, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila], conVencidas: true } });
    const b = w.get('[data-testid="btn-vencidas-8"]');
    expect(b.element.tagName).toBe('BUTTON');
    expect(b.attributes('type')).toBe('button');
    expect(b.text()).toBe('4');
    expect(b.classes()).toContain('text-danger');
    expect(b.attributes('aria-label')).toBe('Ver las vencidas de Denis M');
    expect(b.attributes('title')).toBe('Ver las vencidas de Denis M');
    await b.trigger('click');
    expect(w.emitted('ver-vencidas')).toEqual([[fila]]);
    expect(w.emitted('ver-gestiones')).toBeUndefined();
  });

  it('sin vencidas el número sigue siendo texto', () => {
    const fila = { ...FILA, snap_vencidas_acumuladas: 0, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila], conVencidas: true } });
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    expect(w.findAll('td')[4].text()).toBe('0');
  });

  it('sin conVencidas (los paneles de otras áreas) las vencidas siguen siendo texto rojo', () => {
    const fila = { ...FILA, snap_vencidas_acumuladas: 4, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila] } });
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    const celda = w.findAll('td')[4];
    expect(celda.text()).toBe('4');
    expect(celda.find('button').exists()).toBe(false);
    expect(celda.classes()).toContain('text-danger');
  });
```

2. En `src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js`:
   - La función `factory` recibe las props del panel, con `conVencidas: true` por omisión. Su primera línea
```js
function factory(grupos) {
  return mount(PanelSupervisor, {
```
     pasa a
```js
// Por omisión, como lo monta la ruta /prenec/supervisor.
function factory(grupos, props = { conVencidas: true }) {
  return mount(PanelSupervisor, {
    props,
```
     (el resto de `factory` no cambia).
   - Al final del `describe`, agregar:
```js
  it('sin conVencidas (Empresariales, PAP, SVC) el número no es botón y la ventana no se monta', async () => {
    const w = factory(DOS_GRUPOS, {});
    await flushPromises();
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    expect(w.find('[data-testid="btn-vencidas-9"]').exists()).toBe(false);
    expect(modal(w).exists()).toBe(false);
  });
```

3. Crear `src/router/__tests__/supervisor.spec.js`:
```js
import { describe, it, expect } from 'vitest';
import router from '@/router';

const ruta = (name) => router.getRoutes().find((x) => x.name === name);

describe('panel del supervisor: las vencidas abren la ventana solo en Prenecesidad (spec 2026-12-23, 4.5)', () => {
  it('/prenec/supervisor enciende conVencidas y conserva su meta', () => {
    const r = ruta('prenec-supervisor');
    expect(r.props.default).toEqual({ conVencidas: true });
    expect(r.meta).toEqual(expect.objectContaining({ requiereAuth: true, areaCodigo: 'PRENEC', nivelMaximo: 3 }));
  });

  it.each(['emp-supervisor', 'pap-supervisor', 'svc-supervisor', 'fideliz-supervisor'])('%s no la enciende', (name) => {
    expect(ruta(name).props.default).toBeFalsy();
  });
});
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/components/dashboard/__tests__/TablaAsesores.spec.js src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js src/router/__tests__/supervisor.spec.js`
Expected: FAIL — la prueba nueva de la tabla (sale el botón sin la prop), la nueva del panel (sale el botón y la ventana) y la de `/prenec/supervisor` (no tiene props). Las demás pasan.

- [ ] **Step 3: Implementar — tabla**

En `src/components/dashboard/TablaAsesores.vue`:

1. Las props
```js
const props = defineProps({
  asesores: { type: Array, default: () => [] }, // filas de reporteEquipo: [{ usuario, snap_* }]
  conVentas: { type: Boolean, default: false }  // el área registra el valor vendido
});
```
pasan a
```js
const props = defineProps({
  asesores: { type: Array, default: () => [] }, // filas de reporteEquipo: [{ usuario, snap_* }]
  conVentas: { type: Boolean, default: false }, // el área registra el valor vendido
  // Las vencidas abren su ventana solo en /prenec/supervisor (spec 2026-12-23, 4.5).
  conVencidas: { type: Boolean, default: false }
});
```

2. El comentario
```js
// Para el botón de las gestiones (spec 2026-12-10).
```
pasa a
```js
// Nombre del asesor para el title y el aria-label de los botones de gestiones y de vencidas.
```

3. En la celda de Vencidas, la línea
```html
            <button v-if="a.snap_vencidas_acumuladas > 0" type="button"
```
pasa a
```html
            <button v-if="conVencidas && a.snap_vencidas_acumuladas > 0" type="button"
```

- [ ] **Step 4: Implementar — panel y ruta**

1. En `src/views/prenecesidad/PanelSupervisor.vue`, justo antes de `const auth = useAuthStore();`, agregar:
```js
// Las vencidas abren su ventana solo en /prenec/supervisor: la ruta enciende esta prop, y
// /emp, /pap y /svc reusan esta vista sin ella (spec 2026-12-23, 4.5).
defineProps({
  conVencidas: { type: Boolean, default: false }
});

```

2. En el `<template>`, la tabla
```html
      <TablaAsesores :asesores="asesoresVisibles" :con-ventas="conVentas" @ver-gestiones="verGestiones"
                     @ver-vencidas="verVencidas" />
```
pasa a
```html
      <TablaAsesores :asesores="asesoresVisibles" :con-ventas="conVentas" :con-vencidas="conVencidas"
                     @ver-gestiones="verGestiones" @ver-vencidas="verVencidas" />
```
y la ventana
```html
    <VencidasAsesorModal :open="!!viendoVencidas" :asesor="viendoVencidas" @close="viendoVencidas = null" />
```
pasa a
```html
    <VencidasAsesorModal v-if="conVencidas" :open="!!viendoVencidas" :asesor="viendoVencidas"
                         @close="viendoVencidas = null" />
```

3. En `src/router/index.js`, la ruta
```js
  { path: '/prenec/supervisor',  name: 'prenec-supervisor',component: () => import('@/views/prenecesidad/PanelSupervisor.vue'),
    meta: { requiereAuth: true, areaCodigo: 'PRENEC', nivelMaximo: 3 } },
```
pasa a
```js
  // Solo aquí las vencidas abren su ventana (spec 2026-12-23, 4.5); /emp, /pap y /svc reusan la vista sin la prop.
  { path: '/prenec/supervisor',  name: 'prenec-supervisor',component: () => import('@/views/prenecesidad/PanelSupervisor.vue'),
    props: { conVencidas: true }, meta: { requiereAuth: true, areaCodigo: 'PRENEC', nivelMaximo: 3 } },
```

- [ ] **Step 5: Ver que pasan**

Run: `npx vitest run src/components/dashboard/__tests__/TablaAsesores.spec.js src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js src/views/prenecesidad/__tests__/PanelSupervisor.gestiones.spec.js src/router/__tests__/supervisor.spec.js src/router/__tests__/reportes.spec.js`
Expected: PASS, sin avisos de Vue.

- [ ] **Step 6: Suite completa y build**

Run: `npx vitest run 2>&1 | tail -15` y luego `npm run build 2>&1 | tail -5`
Expected: todas las pruebas pasan y el build termina sin error. No agregar `dist/` al commit.

- [ ] **Step 7: Commit**

```bash
git add src/components/dashboard/TablaAsesores.vue src/components/dashboard/__tests__/TablaAsesores.spec.js src/views/prenecesidad/PanelSupervisor.vue src/views/prenecesidad/__tests__/PanelSupervisor.vencidas.spec.js src/router/index.js src/router/__tests__/supervisor.spec.js
git commit -m "feat(crm): las vencidas abren su ventana solo en el panel del supervisor de Prenecesidad

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Publicación (después de la revisión final, cada paso con el sí del usuario)

1. Push del backend: `git push origin HEAD:refs/heads/main` desde el worktree del backend, comprobando antes (con `git fetch`) que es avance rápido sobre origin/main.
2. El usuario corre deploy-mantix.
3. GenFlow: mezclar `feat/vencidas-asesor` en `main` (avance rápido), pruebas y build, push, respaldo y `publicar-genflow.sh`, comprobación de `assets/*.js`, `sw.js` e `index.html` por LAN y por web.
