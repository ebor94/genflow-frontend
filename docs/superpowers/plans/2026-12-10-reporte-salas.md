# Reporte de salas de velación — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una pestaña "Salas de velación" en Reportes de Prenecesidad que muestra, para un rango de hasta 92 días, cada servicio que ingresó a sala: si se gestionó, su destino final del ERP y las ventas que se le cuentan, con filtros, orden por columnas y descarga en Excel.

**Architecture:** El backend arma todas las filas del rango en un solo pedido (`GET /api/sv/reportes/prenec/salas`), con pocas consultas para todo el rango y el destino final leído del ERP en tandas de 200. GenFlow filtra, ordena, totaliza y pagina en pantalla con funciones puras (`utils/reporteSalas.js`). El Excel (`POST …/salas/excel`) recibe los ids en el orden de la pantalla y el backend solo vuelve a armar las filas y las escribe.

**Tech Stack:** Backend `mantix-backend`: Express 4, Sequelize 6 (SQL directo con `sequelize.query`), ExcelJS, Joi, Jest + supertest (solo mocks). GenFlow `crm-frontend`: Vue 3 `<script setup>`, Pinia, Tailwind, Vitest + @vue/test-utils (happy-dom).

**Spec:** `docs/superpowers/specs/2026-12-10-reporte-salas-design.md` (en la carpeta de GenFlow).

**Carpetas de trabajo** (M = `/Users/bortega/Shared/Files From c.localized/apps/mantix`):
- Backend: `M/.wt/mantix-backend-reporte-salas`, rama `feat/reporte-salas` (desde origin/main 721e9ab). Tareas 1 a 3.
- GenFlow: `M/.wt/crm-frontend-reporte-salas`, rama `feat/reporte-salas` (desde main f3b7f8b). Tareas 4 a 6.
- En las dos, `node_modules` es un enlace simbólico: nunca se agrega a un commit.

## Global Constraints

- Cada fila es un registro de `homenajes_sala`; entra si su `created_at` cae entre Desde 00:00:00 y Hasta 23:59:59 (hora de Colombia), en curso o terminado.
- Rango de Salas: hasta **92 días** contando los dos extremos. Mensaje exacto: `En Salas de velación el rango no puede pasar de 92 días`. Los otros reportes siguen con 366 y `El rango no puede pasar de 366 días`.
- Tope de filas: **2000**. Mensaje exacto: `Hay más de 2000 servicios en el rango; acórtalo`.
- Estados de gestión y etiquetas exactas: `con_visita` "Con visita", `atendido` "Atendido sin visita", `sin_gestion` "Sin gestión".
- Ventas: solo `venta_anulada = 0`, con `venta_fecha` igual o posterior al día del ingreso; cada venta va a un solo servicio del cliente: el de ingreso más reciente no posterior a la venta (empate: ingreso más tardío, luego id mayor), mirando también servicios fuera del rango.
- El ERP se lee en tandas de `TOPE_RESUMEN` (200), todas a la vez, con el tope de 10 s de `leerErp`; etiqueta de log `[REPORTE_SALAS]`. Si una tanda falla, el reporte sale igual con `erp_error`.
- Log del reporte: `[REPORTE_PRENEC] tipo=salas …` y `[REPORTE_PRENEC] tipo=salas_excel …`.
- Excel: hoja `Salas de velación`; A1 `Salas de velación — del DD/MM/AAAA al DD/MM/AAAA`; A2 `N servicios · generado DD/MM/AAAA HH:mm` (+ ` · sin destino final del ERP` si hubo `erp_error`); encabezados en la fila 3 con filtro automático y fila fija; datos desde la fila 4; archivo `salas-velacion-<desde>-a-<hasta>.xlsx`; `Cache-Control: no-store`.
- Textos de GenFlow exactos: aviso del ERP `No se pudo leer el destino final del ERP; esa columna sale vacía.`; vacío `No hay servicios en sala en este rango`.
- Las tablas de Homenajes360 (`homenajes_sala`, `asistencias`, `salas_velacion`, `sedes`) solo se leen (`SELECT`). Sin migración.
- Pruebas del backend: Jest con mocks; nunca la base real, nunca `server.js` ni `sequelize.sync`. Pruebas de GenFlow: Vitest.
- Comentarios, mensajes y textos en español. Backend CommonJS con punto y coma; GenFlow `<script setup>`.
- Cada commit termina con `Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>`, con el nombre del modelo que lo escribe. No hacer push ni merge.

---

## Mapa de archivos

Backend (`M/.wt/mantix-backend-reporte-salas`):
- Modificar `src/sv/services/homenajesSala.repo.js` — consulta `registradosEntre` (Tarea 1).
- Modificar `src/sv/services/datosServicio.js` — `destinosDe` con tandas del ERP (Tarea 1).
- Modificar `src/sv/services/reportesPrenec.service.js` — exportar `resumenGestiones` (Tarea 2).
- Crear `src/sv/services/reporteSalas.service.js` — arma las filas (Tarea 2).
- Crear `src/sv/services/reporteSalasExcel.service.js` — escribe el libro (Tarea 3).
- Modificar `src/sv/controllers/reportesPrenec.controller.js`, `src/sv/routes/reportes.routes.js`, `src/sv/validations/crm.validation.js` (Tarea 3).
- Pruebas: `tests/homenajesSala.repo.test.js`, `tests/datosServicio.test.js` (modificar); `tests/reporteSalas.service.test.js`, `tests/reporteSalasExcel.service.test.js`, `tests/reporteSalas.routes.test.js` (crear).

GenFlow (`M/.wt/crm-frontend-reporte-salas`):
- Crear `src/utils/reporteSalas.js` y `src/utils/descargas.js`; modificar `src/views/prenecesidad/Presupuesto.vue` y `src/api/reportesApi.js` (Tarea 4).
- Crear `src/components/reportes/ReporteSalas.vue` (Tarea 5).
- Modificar `src/views/prenecesidad/ReportesPrenec.vue` (Tarea 6).
- Pruebas: `src/utils/__tests__/reporteSalas.spec.js`, `src/utils/__tests__/descargas.spec.js`, `src/components/reportes/__tests__/ReporteSalas.spec.js` (crear); `src/views/prenecesidad/__tests__/ReportesPrenec.spec.js` (modificar).

---

### Task 1: Backend — servicios del rango y destinos del ERP en tandas

**Files:**
- Modify: `src/sv/services/homenajesSala.repo.js`
- Modify: `src/sv/services/datosServicio.js`
- Test: `tests/homenajesSala.repo.test.js`, `tests/datosServicio.test.js`

**Interfaces:**
- Produces:
  - `repo.registradosEntre(inicio: 'AAAA-MM-DD HH:mm:ss', fin: 'AAAA-MM-DD HH:mm:ss', tope: number) → Promise<Array<{ id, ingreso: 'AAAA-MM-DD HH:mm:ss', sede_id, sede_nombre, sala_nombre, contrato, nombre_ser_querido }>>`, del ingreso más reciente al más antiguo, a lo sumo `tope` filas.
  - `datosServicio.destinosDe(contratos: Array<string|null>) → Promise<{ porContrato: { [contrato]: { destino_final: {tipo, lugar}|null, ser_querido: string|null } }, erp_error: string|null }>`. Las claves son los contratos sin espacios.

- [ ] **Step 1: Escribir la prueba del repo**

Agregar dentro del `describe('homenajesSala.repo', …)` de `tests/homenajesSala.repo.test.js`:

```js
  test('registradosEntre trae los servicios del rango, en curso o terminados, con tope', async () => {
    sequelize.query.mockResolvedValue([{ id: 3 }]);
    await expect(repo.registradosEntre('2026-12-01 00:00:00', '2026-12-10 23:59:59', 2001)).resolves.toEqual([{ id: 3 }]);
    const [sql, opts] = sequelize.query.mock.calls[0];
    expect(sql).toMatch(/FROM homenajes_sala h/);
    expect(sql).toMatch(/WHERE h\.created_at BETWEEN :inicio AND :fin/);
    expect(sql).not.toMatch(/h\.estado/);
    expect(sql).toMatch(/DATE_FORMAT\(h\.created_at, '%Y-%m-%d %H:%i:%s'\) AS ingreso/);
    expect(sql).toMatch(/s\.id AS sede_id, s\.nombre AS sede_nombre, sv\.nombre AS sala_nombre/);
    expect(sql).toMatch(/a\.contrato, a\.nombre_ser_querido/);
    expect(sql).toMatch(/ORDER BY h\.created_at DESC, h\.id DESC/);
    expect(sql).toMatch(/LIMIT :tope/);
    expect(opts).toEqual({
      replacements: { inicio: '2026-12-01 00:00:00', fin: '2026-12-10 23:59:59', tope: 2001 },
      type: 'SELECT'
    });
  });
```

- [ ] **Step 2: Escribir las pruebas de `destinosDe`**

Agregar al final de `tests/datosServicio.test.js` (usa `ks`, `logger`, `ORDEN` y `ERP_ERROR` que ya están arriba en el archivo):

```js
describe('datosServicio.destinosDe (spec 2026-12-10)', () => {
  const contratos = (n) => Array.from({ length: n }, (_, i) => `C-${i + 1}`);
  const INHUMACION = { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' };

  test('sin contratos no consulta el ERP', async () => {
    await expect(datosServicio.destinosDe([null, '  '])).resolves.toEqual({ porContrato: {}, erp_error: null });
    expect(ks.resumenServicios).not.toHaveBeenCalled();
  });

  test('quita repetidos y espacios, y pide 250 contratos en dos tandas de 200 y 50', async () => {
    await datosServicio.destinosDe([...contratos(250), ' C-1 ', 'C-2']);
    expect(ks.resumenServicios).toHaveBeenCalledTimes(2);
    expect(ks.resumenServicios.mock.calls[0][0]).toEqual(contratos(200));
    expect(ks.resumenServicios.mock.calls[1][0]).toEqual(contratos(250).slice(200));
  });

  test('devuelve destino final y ser querido de cada contrato que el ERP conoce', async () => {
    ks.resumenServicios.mockResolvedValue({ 'C-1': ORDEN({ ser_querido: 'Rosa Díaz' }), 'C-2': ORDEN({ destino_final: null }) });
    await expect(datosServicio.destinosDe(['C-1', 'C-2', 'C-3'])).resolves.toEqual({
      erp_error: null,
      porContrato: {
        'C-1': { destino_final: INHUMACION, ser_querido: 'Rosa Díaz' },
        'C-2': { destino_final: null, ser_querido: null }
      }
    });
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('[REPORTE_SALAS] erp n=3'));
  });

  test('si una tanda falla, las otras sirven y avisa con erp_error', async () => {
    ks.resumenServicios
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce({ 'C-201': ORDEN() });
    const r = await datosServicio.destinosDe(contratos(201));
    expect(r).toEqual({ erp_error: ERP_ERROR, porContrato: { 'C-201': { destino_final: INHUMACION, ser_querido: null } } });
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('[REPORTE_SALAS]'));
  });

  test('con el ERP sin configurar avisa sin consultarlo', async () => {
    ks.configurado.mockReturnValue(false);
    await expect(datosServicio.destinosDe(['C-1'])).resolves.toEqual({ porContrato: {}, erp_error: ERP_ERROR });
    expect(ks.resumenServicios).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Correr las pruebas y ver que fallan**

Run: `npx jest tests/homenajesSala.repo.test.js tests/datosServicio.test.js`
Expected: FAIL — `repo.registradosEntre is not a function` y `datosServicio.destinosDe is not a function`.

- [ ] **Step 4: Implementar `registradosEntre`**

En `src/sv/services/homenajesSala.repo.js`, agregar antes de `function estaEnCurso`:

```js
// Servicios que ingresaron a sala en el rango, en curso o terminados, para el reporte de
// salas de velación (spec 2026-12-10). El ingreso sale como texto: con el typeCast de
// config/database.js un DATETIME llegaría como Date y se correría de hora al serializarse.
// Trae a lo sumo `tope` filas; quien llama pide una de más para saber si se pasó.
async function registradosEntre(inicio, fin, tope) {
  return sequelize.query(
    `SELECT h.id,
            DATE_FORMAT(h.created_at, '%Y-%m-%d %H:%i:%s') AS ingreso,
            s.id AS sede_id, s.nombre AS sede_nombre, sv.nombre AS sala_nombre,
            a.contrato, a.nombre_ser_querido
       FROM homenajes_sala h
       LEFT JOIN asistencias a     ON a.id  = h.asistencia_id
       LEFT JOIN salas_velacion sv ON sv.id = h.sala_id
       LEFT JOIN sedes s           ON s.id  = sv.sede_id
      WHERE h.created_at BETWEEN :inicio AND :fin
      ORDER BY h.created_at DESC, h.id DESC
      LIMIT :tope`,
    { replacements: { inicio, fin, tope }, type: QueryTypes.SELECT }
  );
}
```

Y cambiar la última línea por:

```js
module.exports = { listarEnCurso, obtener, exequiasDe, asistenciasConContrato, registradosEntre, estaEnCurso };
```

- [ ] **Step 5: Implementar `destinosDe`**

En `src/sv/services/datosServicio.js`:

1. En el comentario de arriba del archivo, agregar a la lista de usos la línea:
   ` *   - el reporte de salas de velación: destinosDe (spec 2026-12-10).`
2. Después de `LECTURA_ATENDER`, agregar:

```js
// El reporte de salas solo necesita el destino final y el ser querido: sin contratante.
const LECTURA_REPORTE = {
  etiqueta: '[REPORTE_SALAS]',
  leer: (contratos) => karingsoft.resumenServicios(contratos)
};
```

3. Antes de `module.exports`, agregar:

```js
/**
 * Destino final y ser querido de muchas órdenes, para el reporte de salas de velación
 * (spec 2026-12-10). El ERP admite TOPE_RESUMEN contratos por consulta: se piden en tandas,
 * todas a la vez, cada una con el tope de tiempo de leerErp. Si una falla, las demás igual
 * sirven y erp_error avisa.
 */
async function destinosDe(contratos) {
  const unicos = [...new Set(contratos.map(textoONull).filter(Boolean))];
  const tandas = [];
  for (let i = 0; i < unicos.length; i += karingsoft.TOPE_RESUMEN) {
    tandas.push(unicos.slice(i, i + karingsoft.TOPE_RESUMEN));
  }
  const lecturas = await Promise.all(tandas.map((t) => leerErp(t, LECTURA_REPORTE)));
  const porContrato = {};
  let error = null;
  for (const l of lecturas) {
    if (l.error) error = l.error;
    for (const [contrato, orden] of Object.entries(l.resumen)) {
      porContrato[contrato] = { destino_final: orden?.destino_final ?? null, ser_querido: orden?.ser_querido ?? null };
    }
  }
  return { porContrato, erp_error: error };
}
```

4. Cambiar `module.exports` por:

```js
module.exports = { armar, deContrato, contratanteDe, destinosDe };
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx jest tests/homenajesSala.repo.test.js tests/datosServicio.test.js`
Expected: PASS, todas.

- [ ] **Step 7: Commit**

```bash
git add src/sv/services/homenajesSala.repo.js src/sv/services/datosServicio.js tests/homenajesSala.repo.test.js tests/datosServicio.test.js
git commit -m "feat(sv): servicios en sala de un rango y destino final del ERP en tandas para el reporte de salas

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Backend — filas del reporte de salas

**Files:**
- Modify: `src/sv/services/reportesPrenec.service.js` (solo la línea de `module.exports`)
- Create: `src/sv/services/reporteSalas.service.js`
- Test: `tests/reporteSalas.service.test.js`

**Interfaces:**
- Consumes: `repo.registradosEntre(inicio, fin, tope)` y `datosServicio.destinosDe(contratos)` de la Tarea 1; `resumenGestiones(prospIds) → Promise<Map<prospId, { total, ultima: { resultado_nombre, … } | null }>>` de `reportesPrenec.service` (ya existe; esta tarea solo lo exporta).
- Produces:
  - `reporteSalas.TOPE_FILAS` = `2000`.
  - `reporteSalas.filas({ desde: 'AAAA-MM-DD', hasta: 'AAAA-MM-DD', grupos: number[] | null }) → Promise<{ erp_error: string|null, filas: Fila[] } | { demasiados: true }>`.
  - `reporteSalas.enOrden(filas: Fila[], ids: number[]) → Fila[]` (las de esos ids, en ese orden).
  - `Fila` = `{ homenaje_sala_id, ingreso, sede: {id, nombre}|null, sala, ser_querido, contrato, destino_final: {tipo, lugar}|null, gestion: 'con_visita'|'atendido'|'sin_gestion', visitas, asesores: string[], cliente: { prosp_id, nombre, ver_gestiones }|null, ultimo_resultado, estado: { nombre, color }|null, ventas: { cantidad, total } }`.

- [ ] **Step 1: Escribir las pruebas**

Crear `tests/reporteSalas.service.test.js`:

```js
/** Reporte de salas de velación (spec 2026-12-10). Solo lee, con SQL directo. */
jest.mock('../src/sv/models', () => ({ sequelize: { query: jest.fn() } }));
jest.mock('../src/sv/services/homenajesSala.repo', () => ({ registradosEntre: jest.fn() }));
jest.mock('../src/sv/services/datosServicio', () => ({ destinosDe: jest.fn() }));
jest.mock('../src/sv/services/reportesPrenec.service', () => ({ resumenGestiones: jest.fn() }));

const { sequelize } = require('../src/sv/models');
const repo = require('../src/sv/services/homenajesSala.repo');
const datosServicio = require('../src/sv/services/datosServicio');
const { resumenGestiones } = require('../src/sv/services/reportesPrenec.service');
const svc = require('../src/sv/services/reporteSalas.service');

const RANGO = { desde: '2026-12-01', hasta: '2026-12-05', grupos: null };

// Cada consulta se reconoce por un pedazo de su SQL.
const VINCULOS    = /WHERE sc\.sc_homenaje_sala_id IN \(:ids\)/;
const VISITAS     = /WHERE g\.gest_homenaje_sala_id IN \(:ids\)/;
const DE_CLIENTES = /WHERE sc\.sc_prosp_id IN \(:prospIds\)/;
const VENTAS      = /FROM sv_crm_ventas v/;

function responder({ vinculos = [], visitas = [], deClientes = [], ventas = [] } = {}) {
  sequelize.query.mockImplementation(async (sql) => {
    if (VINCULOS.test(sql)) return vinculos;
    if (VISITAS.test(sql)) return visitas;
    if (DE_CLIENTES.test(sql)) return deClientes;
    if (VENTAS.test(sql)) return ventas;
    throw new Error(`consulta inesperada: ${sql}`);
  });
}
const llamada = (re) => sequelize.query.mock.calls.find(([sql]) => re.test(sql));

const SERV = (id, extra = {}) => ({
  id, ingreso: '2026-12-03 10:00:00', sede_id: 2, sede_nombre: 'Sede Norte', sala_nombre: 'Sala 3',
  contrato: ` ${id}00 `, nombre_ser_querido: `Ser querido H360 ${id}`, ...extra
});
const VINC = (homenajeId, prospId, extra = {}) => ({
  sc_homenaje_sala_id: homenajeId, sc_prosp_id: prospId, prosp_grupo_id: 11,
  persona_nombre: 'Cliente', persona_apellido: `${prospId}`,
  atendio_nombre: 'Ana', atendio_apellido: 'Ruiz',
  estado_nombre: 'Seguimiento', estado_color_hex: '#C9A227', ...extra
});
const VISITA = (homenajeId, asesorId, nombre, apellido) => ({
  gest_homenaje_sala_id: homenajeId, gest_asesor_id: asesorId, usr_nombre: nombre, usr_apellido: apellido
});
const SIN_VENTAS = { cantidad: 0, total: 0 };

beforeEach(() => {
  jest.resetAllMocks();
  repo.registradosEntre.mockResolvedValue([]);
  datosServicio.destinosDe.mockResolvedValue({ porContrato: {}, erp_error: null });
  resumenGestiones.mockResolvedValue(new Map());
  responder();
});

describe('reporteSalas.filas', () => {
  test('sin servicios en el rango no hace más consultas', async () => {
    await expect(svc.filas(RANGO)).resolves.toEqual({ erp_error: null, filas: [] });
    expect(repo.registradosEntre).toHaveBeenCalledWith('2026-12-01 00:00:00', '2026-12-05 23:59:59', 2001);
    expect(sequelize.query).not.toHaveBeenCalled();
    expect(datosServicio.destinosDe).not.toHaveBeenCalled();
  });

  test('con más de 2000 servicios avisa sin armar filas', async () => {
    repo.registradosEntre.mockResolvedValue(Array.from({ length: 2001 }, (_, i) => SERV(i + 1)));
    await expect(svc.filas(RANGO)).resolves.toEqual({ demasiados: true });
    expect(svc.TOPE_FILAS).toBe(2000);
    expect(sequelize.query).not.toHaveBeenCalled();
  });

  test('un servicio con visitas: fila completa y asesores sin repetir, en el orden de su primera visita', async () => {
    repo.registradosEntre.mockResolvedValue([SERV(5)]);
    datosServicio.destinosDe.mockResolvedValue({
      erp_error: null,
      porContrato: { 500: { destino_final: { tipo: 'Cremación', lugar: 'Crematorio Central' }, ser_querido: 'Rosa Díaz' } }
    });
    responder({
      vinculos: [VINC(5, 40)],
      visitas: [VISITA(5, 8, 'Beto', 'Paz'), VISITA(5, 7, 'Ana', 'Ruiz'), VISITA(5, 8, 'Beto', 'Paz')]
    });
    resumenGestiones.mockResolvedValue(new Map([[40, { total: 4, ultima: { resultado_nombre: 'Interesado' } }]]));
    await expect(svc.filas(RANGO)).resolves.toEqual({
      erp_error: null,
      filas: [{
        homenaje_sala_id: 5,
        ingreso: '2026-12-03 10:00:00',
        sede: { id: 2, nombre: 'Sede Norte' },
        sala: 'Sala 3',
        ser_querido: 'Rosa Díaz',
        contrato: '500',
        destino_final: { tipo: 'Cremación', lugar: 'Crematorio Central' },
        gestion: 'con_visita',
        visitas: 3,
        asesores: ['Beto Paz', 'Ana Ruiz'],
        cliente: { prosp_id: 40, nombre: 'Cliente 40', ver_gestiones: true },
        ultimo_resultado: 'Interesado',
        estado: { nombre: 'Seguimiento', color: '#C9A227' },
        ventas: SIN_VENTAS
      }]
    });
    expect(datosServicio.destinosDe).toHaveBeenCalledWith([' 500 ']);
    expect(resumenGestiones).toHaveBeenCalledWith([40]);
  });

  test('atendido sin visita lleva a quien atendió; sin gestión va sin cliente ni asesor', async () => {
    repo.registradosEntre.mockResolvedValue([
      SERV(6),
      SERV(7, { contrato: null, sede_id: null, sede_nombre: null, sala_nombre: null })
    ]);
    responder({ vinculos: [VINC(6, 41, { estado_nombre: null })] });
    const { filas } = await svc.filas(RANGO);
    expect(filas[0]).toEqual({
      homenaje_sala_id: 6, ingreso: '2026-12-03 10:00:00', sede: { id: 2, nombre: 'Sede Norte' }, sala: 'Sala 3',
      ser_querido: 'Ser querido H360 6', contrato: '600', destino_final: null,
      gestion: 'atendido', visitas: 0, asesores: ['Ana Ruiz'],
      cliente: { prosp_id: 41, nombre: 'Cliente 41', ver_gestiones: true },
      ultimo_resultado: null, estado: null, ventas: SIN_VENTAS
    });
    expect(filas[1]).toEqual({
      homenaje_sala_id: 7, ingreso: '2026-12-03 10:00:00', sede: null, sala: null,
      ser_querido: 'Ser querido H360 7', contrato: null, destino_final: null,
      gestion: 'sin_gestion', visitas: 0, asesores: [], cliente: null,
      ultimo_resultado: null, estado: null, ventas: SIN_VENTAS
    });
  });

  test('con grupos, ver_gestiones es verdadero solo si el cliente es de uno de ellos', async () => {
    repo.registradosEntre.mockResolvedValue([SERV(5), SERV(6)]);
    responder({ vinculos: [VINC(5, 40, { prosp_grupo_id: '11' }), VINC(6, 41, { prosp_grupo_id: 3 })] });
    const { filas } = await svc.filas({ ...RANGO, grupos: [1, 11] });
    expect(filas.map((f) => f.cliente.ver_gestiones)).toEqual([true, false]);
  });

  test('pasa el aviso del ERP y deja el destino vacío', async () => {
    repo.registradosEntre.mockResolvedValue([SERV(5)]);
    datosServicio.destinosDe.mockResolvedValue({ porContrato: {}, erp_error: 'No se pudieron leer los datos del ERP.' });
    const r = await svc.filas(RANGO);
    expect(r.erp_error).toBe('No se pudieron leer los datos del ERP.');
    expect(r.filas[0].destino_final).toBeNull();
  });

  test('vínculos y visitas se piden una vez para todos los servicios', async () => {
    repo.registradosEntre.mockResolvedValue([SERV(5), SERV(6)]);
    await svc.filas(RANGO);
    expect(llamada(VINCULOS)[1].replacements).toEqual({ ids: [5, 6] });
    expect(llamada(VISITAS)[1].replacements).toEqual({ ids: [5, 6] });
    expect(llamada(VISITAS)[0]).toMatch(/ORDER BY g\.gest_fecha_hora, g\.gest_id/);
    expect(sequelize.query).toHaveBeenCalledTimes(2);
  });
});

describe('reporteSalas.filas: ventas de cada servicio', () => {
  test('cuentan desde el día del ingreso; la venta posterior a otro servicio del cliente es de ese otro', async () => {
    repo.registradosEntre.mockResolvedValue([SERV(5, { ingreso: '2026-12-03 18:00:00' })]);
    responder({
      vinculos: [VINC(5, 40)],
      deClientes: [
        { sc_prosp_id: 40, id: 5, ingreso: '2026-12-03 18:00:00' },
        { sc_prosp_id: 40, id: 9, ingreso: '2026-12-08 09:00:00' } // fuera del rango
      ],
      ventas: [
        { venta_prosp_id: 40, venta_fecha: '2026-12-02', venta_total: '100000.00' }, // antes del ingreso
        { venta_prosp_id: 40, venta_fecha: '2026-12-03', venta_total: '250000.00' }, // el mismo día
        { venta_prosp_id: 40, venta_fecha: '2026-12-07', venta_total: '50000.00' },
        { venta_prosp_id: 40, venta_fecha: '2026-12-08', venta_total: '900000.00' } // del servicio 9
      ]
    });
    const { filas } = await svc.filas(RANGO);
    expect(filas[0].ventas).toEqual({ cantidad: 2, total: 300000 });
    const [sql, opts] = llamada(VENTAS);
    expect(sql).toMatch(/v\.venta_anulada = 0/);
    expect(opts.replacements).toEqual({ prospIds: [40] });
    expect(llamada(DE_CLIENTES)[1].replacements).toEqual({ prospIds: [40] });
  });

  test('empate de día: gana el ingreso más tardío y, con la misma hora, el id mayor', async () => {
    repo.registradosEntre.mockResolvedValue([
      SERV(5, { ingreso: '2026-12-03 09:00:00' }), SERV(6, { ingreso: '2026-12-03 15:00:00' }),
      SERV(7, { ingreso: '2026-12-04 08:00:00' }), SERV(8, { ingreso: '2026-12-04 08:00:00' })
    ]);
    responder({
      vinculos: [VINC(5, 40), VINC(6, 40), VINC(7, 41), VINC(8, 41)],
      deClientes: [
        { sc_prosp_id: 40, id: 5, ingreso: '2026-12-03 09:00:00' },
        { sc_prosp_id: 40, id: 6, ingreso: '2026-12-03 15:00:00' },
        { sc_prosp_id: 41, id: 7, ingreso: '2026-12-04 08:00:00' },
        { sc_prosp_id: 41, id: 8, ingreso: '2026-12-04 08:00:00' }
      ],
      ventas: [
        { venta_prosp_id: 40, venta_fecha: '2026-12-03', venta_total: 10 },
        { venta_prosp_id: 41, venta_fecha: '2026-12-04', venta_total: 20 }
      ]
    });
    const { filas } = await svc.filas(RANGO);
    expect(Object.fromEntries(filas.map((f) => [f.homenaje_sala_id, f.ventas.cantidad]))).toEqual({ 5: 0, 6: 1, 7: 0, 8: 1 });
  });

  test('sin clientes vinculados no busca ventas ni gestiones', async () => {
    repo.registradosEntre.mockResolvedValue([SERV(5)]);
    await svc.filas(RANGO);
    expect(llamada(VENTAS)).toBeUndefined();
    expect(llamada(DE_CLIENTES)).toBeUndefined();
    expect(resumenGestiones).not.toHaveBeenCalled();
  });
});

describe('reporteSalas.enOrden', () => {
  test('deja las filas de los ids en ese orden y omite los que no están', () => {
    const filas = [{ homenaje_sala_id: 1 }, { homenaje_sala_id: 2 }, { homenaje_sala_id: 3 }];
    expect(svc.enOrden(filas, [3, 99, 1])).toEqual([{ homenaje_sala_id: 3 }, { homenaje_sala_id: 1 }]);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/reporteSalas.service.test.js`
Expected: FAIL — `Cannot find module '../src/sv/services/reporteSalas.service'`.

- [ ] **Step 3: Exportar `resumenGestiones`**

En `src/sv/services/reportesPrenec.service.js`, cambiar la última línea por:

```js
module.exports = { catalogo, nuevos, descartados, resumenGestiones };
```

- [ ] **Step 4: Crear el servicio**

Crear `src/sv/services/reporteSalas.service.js`:

```js
/**
 * sv/services/reporteSalas.service.js — reporte de salas de velación de Prenecesidad
 * (spec 2026-12-10): cada servicio que ingresó a sala en el rango, si se gestionó, su destino
 * final y las ventas que se le cuentan. Solo lee. El permiso y el rango los revisa el
 * controlador. Pocas consultas para todo el rango, nunca una por fila.
 */
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');
const repo = require('./homenajesSala.repo');
const datosServicio = require('./datosServicio');
const { resumenGestiones } = require('./reportesPrenec.service');

const TOPE_FILAS = 2000;

const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
const nombreDe = (nombre, apellido) => [nombre, apellido].filter(Boolean).join(' ').trim();
const textoONull = (valor) => {
  const t = String(valor ?? '').trim();
  return t || null;
};

// Cliente vinculado a cada servicio ("Atender"), con quien atendió, su grupo y su estado.
const vinculosDe = (ids) => consultar(`
    SELECT sc.sc_homenaje_sala_id, sc.sc_prosp_id, p.prosp_grupo_id,
           pe.persona_nombre, pe.persona_apellido,
           ua.usr_nombre AS atendio_nombre, ua.usr_apellido AS atendio_apellido,
           e.estado_nombre, e.estado_color_hex
      FROM sv_crm_salas_contratantes sc
      JOIN sv_crm_prospectos p           ON p.prosp_id = sc.sc_prosp_id
      LEFT JOIN sv_crm_personas pe       ON pe.persona_id = p.prosp_persona_id
      LEFT JOIN sv_org_usuarios ua       ON ua.usr_id = sc.sc_usr_id
      LEFT JOIN sv_cfg_estados_gestion e ON e.estado_id = p.prosp_estado_id
     WHERE sc.sc_homenaje_sala_id IN (:ids)`, { ids });

// Visitas en sala de esos servicios, de la primera a la última.
const visitasDe = (ids) => consultar(`
    SELECT g.gest_homenaje_sala_id, g.gest_asesor_id, u.usr_nombre, u.usr_apellido
      FROM sv_crm_gestiones g
      LEFT JOIN sv_org_usuarios u ON u.usr_id = g.gest_asesor_id
     WHERE g.gest_homenaje_sala_id IN (:ids)
     ORDER BY g.gest_fecha_hora, g.gest_id`, { ids });

// Todos los servicios de esos clientes, también los de fuera del rango, para repartir las ventas.
const serviciosDeClientes = (prospIds) => consultar(`
    SELECT sc.sc_prosp_id, h.id,
           DATE_FORMAT(h.created_at, '%Y-%m-%d %H:%i:%s') AS ingreso
      FROM sv_crm_salas_contratantes sc
      JOIN homenajes_sala h ON h.id = sc.sc_homenaje_sala_id
     WHERE sc.sc_prosp_id IN (:prospIds)`, { prospIds });

// Ventas activas de esos clientes.
const ventasDe = (prospIds) => consultar(`
    SELECT v.venta_prosp_id, DATE_FORMAT(v.venta_fecha, '%Y-%m-%d') AS venta_fecha, v.venta_total
      FROM sv_crm_ventas v
     WHERE v.venta_prosp_id IN (:prospIds)
       AND v.venta_anulada = 0`, { prospIds });

/**
 * Cada venta va al servicio del cliente con el ingreso más reciente que no sea posterior a la
 * venta (se compara el día). Empate de día: el ingreso más tardío y luego el id mayor.
 * Devuelve Map<homenaje_sala_id, { cantidad, total }>.
 */
function repartirVentas(servicios, ventas) {
  const porCliente = new Map();
  for (const s of servicios) {
    const clave = Number(s.sc_prosp_id);
    const lista = porCliente.get(clave) || [];
    lista.push({ id: Number(s.id), ingreso: s.ingreso });
    porCliente.set(clave, lista);
  }
  // Del más reciente al más antiguo: el primero que no es posterior a la venta es el suyo.
  for (const lista of porCliente.values()) {
    lista.sort((a, b) => (a.ingreso === b.ingreso ? b.id - a.id : (a.ingreso < b.ingreso ? 1 : -1)));
  }
  const suma = new Map();
  for (const v of ventas) {
    const lista = porCliente.get(Number(v.venta_prosp_id)) || [];
    const destino = lista.find((s) => s.ingreso.slice(0, 10) <= v.venta_fecha);
    if (!destino) continue;
    const actual = suma.get(destino.id) || { cantidad: 0, total: 0 };
    actual.cantidad += 1;
    actual.total = Math.round((actual.total + Number(v.venta_total)) * 100) / 100;
    suma.set(destino.id, actual);
  }
  return suma;
}

// Por servicio: cuántas visitas y los asesores sin repetir, en el orden de su primera visita.
function agruparVisitas(visitas) {
  const por = new Map();
  for (const g of visitas) {
    const id = Number(g.gest_homenaje_sala_id);
    const v = por.get(id) || { total: 0, asesores: new Map() };
    v.total += 1;
    if (g.gest_asesor_id != null && !v.asesores.has(Number(g.gest_asesor_id))) {
      v.asesores.set(Number(g.gest_asesor_id), nombreDe(g.usr_nombre, g.usr_apellido));
    }
    por.set(id, v);
  }
  return por;
}

function asesoresDe(visita, vinculo) {
  if (visita) return [...visita.asesores.values()].filter(Boolean);
  const atendio = vinculo ? nombreDe(vinculo.atendio_nombre, vinculo.atendio_apellido) : '';
  return atendio ? [atendio] : [];
}

function filaDe(s, { vinculo, visita, orden, ventas, ultima, grupos }) {
  return {
    homenaje_sala_id: Number(s.id),
    ingreso: s.ingreso,
    sede: s.sede_id == null ? null : { id: Number(s.sede_id), nombre: s.sede_nombre || null },
    sala: s.sala_nombre || null,
    ser_querido: orden?.ser_querido || textoONull(s.nombre_ser_querido),
    contrato: textoONull(s.contrato),
    destino_final: orden?.destino_final || null,
    gestion: visita ? 'con_visita' : (vinculo ? 'atendido' : 'sin_gestion'),
    visitas: visita ? visita.total : 0,
    asesores: asesoresDe(visita, vinculo),
    cliente: vinculo ? {
      prosp_id: Number(vinculo.sc_prosp_id),
      nombre: nombreDe(vinculo.persona_nombre, vinculo.persona_apellido) || null,
      ver_gestiones: grupos === null || grupos.includes(Number(vinculo.prosp_grupo_id))
    } : null,
    ultimo_resultado: vinculo ? (ultima?.resultado_nombre || null) : null,
    estado: vinculo?.estado_nombre ? { nombre: vinculo.estado_nombre, color: vinculo.estado_color_hex || null } : null,
    ventas: ventas || { cantidad: 0, total: 0 }
  };
}

/**
 * Filas del reporte, del ingreso más reciente al más antiguo. grupos: los del usuario
 * (null = toda el área); solo deciden cliente.ver_gestiones. Con más de TOPE_FILAS
 * servicios devuelve { demasiados: true }.
 */
async function filas({ desde, hasta, grupos }) {
  const servicios = await repo.registradosEntre(`${desde} 00:00:00`, `${hasta} 23:59:59`, TOPE_FILAS + 1);
  if (servicios.length > TOPE_FILAS) return { demasiados: true };
  if (!servicios.length) return { erp_error: null, filas: [] };

  const ids = servicios.map((s) => Number(s.id));
  const [vinculos, visitas, erp] = await Promise.all([
    vinculosDe(ids),
    visitasDe(ids),
    datosServicio.destinosDe(servicios.map((s) => s.contrato))
  ]);
  const prospIds = [...new Set(vinculos.map((v) => Number(v.sc_prosp_id)))];
  const [deClientes, ventas, resumen] = prospIds.length
    ? await Promise.all([serviciosDeClientes(prospIds), ventasDe(prospIds), resumenGestiones(prospIds)])
    : [[], [], new Map()];

  const vinculoPor = new Map(vinculos.map((v) => [Number(v.sc_homenaje_sala_id), v]));
  const visitasPor = agruparVisitas(visitas);
  const ventasPor = repartirVentas(deClientes, ventas);

  return {
    erp_error: erp.erp_error,
    filas: servicios.map((s) => {
      const id = Number(s.id);
      const vinculo = vinculoPor.get(id);
      const contrato = textoONull(s.contrato);
      return filaDe(s, {
        vinculo,
        visita: visitasPor.get(id),
        orden: contrato ? erp.porContrato[contrato] : null,
        ventas: ventasPor.get(id),
        ultima: vinculo ? resumen.get(Number(vinculo.sc_prosp_id))?.ultima : null,
        grupos
      });
    })
  };
}

/** Las filas de esos ids, en el orden de los ids; un id que no está se omite. */
function enOrden(lista, ids) {
  const porId = new Map(lista.map((f) => [f.homenaje_sala_id, f]));
  return ids.map((id) => porId.get(Number(id))).filter(Boolean);
}

module.exports = { TOPE_FILAS, filas, enOrden };
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx jest tests/reporteSalas.service.test.js tests/reportesPrenec.service.test.js tests/reportesPrenecDescartados.service.test.js`
Expected: PASS, todas.

- [ ] **Step 6: Commit**

```bash
git add src/sv/services/reporteSalas.service.js src/sv/services/reportesPrenec.service.js tests/reporteSalas.service.test.js
git commit -m "feat(sv): filas del reporte de salas de velación con gestión, destino final y ventas

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Backend — libro de Excel, rutas y permisos

**Files:**
- Create: `src/sv/services/reporteSalasExcel.service.js`
- Modify: `src/sv/controllers/reportesPrenec.controller.js` (archivo completo abajo)
- Modify: `src/sv/routes/reportes.routes.js`
- Modify: `src/sv/validations/crm.validation.js`
- Test: `tests/reporteSalasExcel.service.test.js`, `tests/reporteSalas.routes.test.js`

**Interfaces:**
- Consumes: `reporteSalas.filas`, `reporteSalas.enOrden`, `reporteSalas.TOPE_FILAS` (Tarea 2).
- Produces:
  - `reporteSalasExcel.escribir({ desde, hasta, filas, erpError = null, generado = <ahora en Colombia 'AAAA-MM-DD HH:mm:ss'> }) → Promise<Buffer>`.
  - `GET /api/sv/reportes/prenec/salas?desde&hasta` → `{ success: true, data: { desde, hasta, erp_error, total, filas } }`.
  - `POST /api/sv/reportes/prenec/salas/excel` con cuerpo `{ desde, hasta, ids }` → el `.xlsx`.

- [ ] **Step 1: Escribir la prueba del libro**

Crear `tests/reporteSalasExcel.service.test.js`:

```js
/** Libro del reporte de salas de velación (spec 2026-12-10). */
const ExcelJS = require('exceljs');
const { escribir } = require('../src/sv/services/reporteSalasExcel.service');

const FILA = (extra = {}) => ({
  homenaje_sala_id: 5, ingreso: '2026-12-03 14:25:00', sede: { id: 2, nombre: 'Sede Norte' }, sala: 'Sala 3',
  ser_querido: 'Rosa Díaz', contrato: '500', destino_final: { tipo: 'Cremación', lugar: 'Crematorio Central' },
  gestion: 'con_visita', visitas: 2, asesores: ['Beto Paz', 'Ana Ruiz'],
  cliente: { prosp_id: 40, nombre: 'Cliente 40', ver_gestiones: true },
  ultimo_resultado: 'Interesado', estado: { nombre: 'Seguimiento', color: '#C9A227' },
  ventas: { cantidad: 2, total: 2450000 }, ...extra
});
const VACIA = FILA({
  homenaje_sala_id: 6, sede: null, sala: null, ser_querido: null, contrato: null, destino_final: null,
  gestion: 'sin_gestion', visitas: 0, asesores: [], cliente: null, ultimo_resultado: null, estado: null,
  ventas: { cantidad: 0, total: 0 }
});

async function hoja(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb.getWorksheet('Salas de velación');
}

describe('reporteSalasExcel.escribir', () => {
  test('título, resumen, encabezados con filtro en la fila 3 y una fila por servicio desde la 4', async () => {
    const ws = await hoja(await escribir({
      desde: '2026-12-01', hasta: '2026-12-10', erpError: null, generado: '2026-12-10 15:30:12',
      filas: [FILA(), VACIA]
    }));
    expect(ws.getCell('A1').value).toBe('Salas de velación — del 01/12/2026 al 10/12/2026');
    expect(ws.getCell('A2').value).toBe('2 servicios · generado 10/12/2026 15:30');
    expect(ws.getRow(3).values.slice(1)).toEqual([
      'Ingreso', 'Sede', 'Sala', 'Ser querido', 'Contrato', 'Destino final', 'Lugar del destino',
      'Gestión', 'Visitas', 'Asesor', 'Último resultado', 'Estado del cliente', 'Ventas', 'Valor ventas'
    ]);
    expect(ws.autoFilter).toBe('A3:N3');
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 3 });
    expect(ws.getRow(4).values.slice(1)).toEqual([
      '03/12/2026 14:25', 'Sede Norte', 'Sala 3', 'Rosa Díaz', '500', 'Cremación', 'Crematorio Central',
      'Con visita', 2, 'Beto Paz, Ana Ruiz', 'Interesado', 'Seguimiento', 2, 2450000
    ]);
    expect(ws.getCell('N4').numFmt).toBe('#,##0');
    expect(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'].map((c) => ws.getCell(`${c}5`).value)).toEqual([
      '03/12/2026 14:25', null, null, null, null, null, null, 'Sin gestión', 0, null, null, null, 0, 0
    ]);
  });

  test('un servicio y sin datos del ERP: lo dice en la fila 2', async () => {
    const ws = await hoja(await escribir({
      desde: '2026-12-01', hasta: '2026-12-01', erpError: 'No se pudieron leer los datos del ERP.',
      generado: '2026-12-01 08:05:00', filas: [FILA({ gestion: 'atendido' })]
    }));
    expect(ws.getCell('A2').value).toBe('1 servicio · generado 01/12/2026 08:05 · sin destino final del ERP');
    expect(ws.getCell('H4').value).toBe('Atendido sin visita');
  });

  test('sin generado usa la hora actual de Colombia', async () => {
    const ws = await hoja(await escribir({ desde: '2026-12-01', hasta: '2026-12-01', filas: [] }));
    expect(ws.getCell('A2').value).toMatch(/^0 servicios · generado \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  });
});
```

- [ ] **Step 2: Escribir la prueba de las rutas**

Crear `tests/reporteSalas.routes.test.js`:

```js
/** Rutas del reporte de salas de velación (spec 2026-12-10). */
jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));
jest.mock('../src/sv/models', () => ({ SvUsuario: { findAll: jest.fn() }, SvGrupo: { findByPk: jest.fn() } }));
jest.mock('../src/sv/services/reportesPrenec.service', () => ({
  catalogo: jest.fn(), nuevos: jest.fn(), descartados: jest.fn(), resumenGestiones: jest.fn()
}));
jest.mock('../src/sv/services/reporteSalas.service', () => ({
  ...jest.requireActual('../src/sv/services/reporteSalas.service'),
  filas: jest.fn()
}));
jest.mock('../src/sv/services/reporteSalasExcel.service', () => ({ escribir: jest.fn() }));

const express = require('express');
const request = require('supertest');
const logger = require('../src/utils/logger');
const prenec = require('../src/sv/services/reportesPrenec.service');
const salas = require('../src/sv/services/reporteSalas.service');
const excel = require('../src/sv/services/reporteSalasExcel.service');
const { svAreaGuard } = require('../src/sv/middleware/svAreaGuard');
const { capturarAsync } = require('../src/sv/utils/capturarAsync');
const { svErrorHandler } = require('../src/sv/middleware/svErrorHandler');
const { escuchar, cerrarTodos } = require('./helpers/servidorLocal');

// Prenecesidad es el área 1 (grupos 1 y 11); Empresariales, la 2.
const CAT = { areaId: 1, descartadosIds: [6] };
const usuario = (rol_codigo, extra = {}) => ({
  usr_id: 7, usr_area_id: 1, usr_grupo_id: 1, rol: { rol_codigo }, gruposExtra: [], areasExtra: [], ...extra
});
const ASESOR     = usuario('ASESOR');
const SUPERVISOR = usuario('SUPERVISOR', { gruposExtra: [{ grupo_id: 11 }] });
const ADMIN      = usuario('ADMIN_AREA');
const ADMIN_OTRA = usuario('ADMIN_AREA', { usr_area_id: 2, usr_grupo_id: 2 });

async function cliente(user) {
  const r = express.Router();
  r.use('/reportes', svAreaGuard, require('../src/sv/routes/reportes.routes'));
  capturarAsync(r);
  r.use(svErrorHandler);
  const a = express();
  a.use(express.json());
  a.use((req, res, next) => { req.user = user; next(); });
  a.use('/api/sv', r);
  return request(await escuchar(a));
}
// El Excel llega como bytes; los errores, como JSON dentro de esos bytes.
const binario = (res, cb) => {
  const partes = [];
  res.on('data', (c) => partes.push(c));
  res.on('end', () => cb(null, Buffer.concat(partes)));
};
const json = (r) => JSON.parse(r.body.toString());
const RANGO = 'desde=2026-12-01&hasta=2026-12-10';
const pedirSalas = async (user, query = RANGO) => (await cliente(user)).get(`/api/sv/reportes/prenec/salas?${query}`);
const pedirExcel = async (user, body) => (await cliente(user))
  .post('/api/sv/reportes/prenec/salas/excel').send(body).buffer(true).parse(binario);

const FILAS = [{ homenaje_sala_id: 1 }, { homenaje_sala_id: 2 }, { homenaje_sala_id: 3 }];
const BODY = { desde: '2026-12-01', hasta: '2026-12-10', ids: [3, 1] };
const ERP_ERROR = 'No se pudieron leer los datos del ERP.';

beforeEach(() => {
  jest.resetAllMocks();
  prenec.catalogo.mockResolvedValue(CAT);
  salas.filas.mockResolvedValue({ erp_error: null, filas: FILAS });
  excel.escribir.mockResolvedValue(Buffer.from('libro'));
});
afterEach(cerrarTodos);

describe('GET /reportes/prenec/salas', () => {
  test.each([
    ['ASESOR', ASESOR, 'Solo jefes y supervisores ven los reportes'],
    ['ADMIN_AREA de otra área', ADMIN_OTRA, 'Fuera de tu área']
  ])('%s → 403 sin consultar', async (_n, user, mensaje) => {
    const r = await pedirSalas(user);
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: mensaje });
    expect(salas.filas).not.toHaveBeenCalled();
  });

  test.each([
    ['ADMIN_AREA, toda el área', ADMIN, null],
    ['SUPERVISOR, todos los servicios con sus grupos para Ver gestiones', SUPERVISOR, [1, 11]]
  ])('%s → 200', async (_n, user, grupos) => {
    const r = await pedirSalas(user);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      success: true,
      data: { desde: '2026-12-01', hasta: '2026-12-10', erp_error: null, total: 3, filas: FILAS }
    });
    expect(salas.filas).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-10', grupos });
    expect(logger.info).toHaveBeenCalledWith('[REPORTE_PRENEC] tipo=salas usr_id=7 desde=2026-12-01 hasta=2026-12-10 total=3');
  });

  test('pasa el aviso del ERP', async () => {
    salas.filas.mockResolvedValue({ erp_error: ERP_ERROR, filas: [] });
    const r = await pedirSalas(ADMIN);
    expect(r.body.data).toEqual({ desde: '2026-12-01', hasta: '2026-12-10', erp_error: ERP_ERROR, total: 0, filas: [] });
  });

  test('un rango de 93 días responde 422 y uno de 92 se acepta', async () => {
    const largo = await pedirSalas(ADMIN, 'desde=2026-09-09&hasta=2026-12-10');
    expect(largo.status).toBe(422);
    expect(largo.body).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'En Salas de velación el rango no puede pasar de 92 días' });
    expect(salas.filas).not.toHaveBeenCalled();
    expect((await pedirSalas(ADMIN, 'desde=2026-09-10&hasta=2026-12-10')).status).toBe(200);
  });

  test('Desde mayor que Hasta responde 422', async () => {
    const r = await pedirSalas(ADMIN, 'desde=2026-12-10&hasta=2026-12-09');
    expect(r.status).toBe(422);
    expect(r.body.message).toBe('La fecha Desde no puede ser mayor que Hasta');
  });

  test('con más de 2000 servicios responde 422', async () => {
    salas.filas.mockResolvedValue({ demasiados: true });
    const r = await pedirSalas(ADMIN);
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'Hay más de 2000 servicios en el rango; acórtalo' });
  });
});

describe('POST /reportes/prenec/salas/excel', () => {
  test('escribe las filas de los ids, en ese orden, y las descarga', async () => {
    salas.filas.mockResolvedValue({ erp_error: ERP_ERROR, filas: FILAS });
    const r = await pedirExcel(ADMIN, { ...BODY, ids: [3, 99, 1] });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(r.headers['content-disposition']).toBe('attachment; filename="salas-velacion-2026-12-01-a-2026-12-10.xlsx"');
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.toString()).toBe('libro');
    expect(salas.filas).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-10', grupos: null });
    expect(excel.escribir).toHaveBeenCalledWith({
      desde: '2026-12-01', hasta: '2026-12-10', erpError: ERP_ERROR,
      filas: [{ homenaje_sala_id: 3 }, { homenaje_sala_id: 1 }]
    });
    expect(logger.info).toHaveBeenCalledWith('[REPORTE_PRENEC] tipo=salas_excel usr_id=7 desde=2026-12-01 hasta=2026-12-10 total=2');
  });

  test.each([
    ['ids vacío', { ...BODY, ids: [] }],
    ['más de 2000 ids', { ...BODY, ids: Array.from({ length: 2001 }, (_, i) => i + 1) }],
    ['un id que no es entero', { ...BODY, ids: ['x'] }],
    ['ids repetidos', { ...BODY, ids: [1, 1] }],
    ['sin ids', { desde: BODY.desde, hasta: BODY.hasta }],
    ['sin desde', { hasta: BODY.hasta, ids: [1] }]
  ])('%s → 422 sin consultar', async (_n, body) => {
    const r = await pedirExcel(ADMIN, body);
    expect(r.status).toBe(422);
    expect(json(r).error).toBe('VALIDATION_ERROR');
    expect(salas.filas).not.toHaveBeenCalled();
  });

  test('ASESOR → 403', async () => {
    const r = await pedirExcel(ASESOR, BODY);
    expect(r.status).toBe(403);
    expect(json(r).message).toBe('Solo jefes y supervisores ven los reportes');
  });

  test('un rango de 93 días responde 422', async () => {
    const r = await pedirExcel(ADMIN, { ...BODY, desde: '2026-09-09' });
    expect(r.status).toBe(422);
    expect(json(r).message).toBe('En Salas de velación el rango no puede pasar de 92 días');
  });

  test('con más de 2000 servicios responde 422 sin escribir el libro', async () => {
    salas.filas.mockResolvedValue({ demasiados: true });
    const r = await pedirExcel(ADMIN, BODY);
    expect(r.status).toBe(422);
    expect(json(r).message).toBe('Hay más de 2000 servicios en el rango; acórtalo');
    expect(excel.escribir).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Correr las pruebas y ver que fallan**

Run: `npx jest tests/reporteSalasExcel.service.test.js tests/reporteSalas.routes.test.js`
Expected: FAIL — no existe `reporteSalasExcel.service` y las rutas responden 404.

- [ ] **Step 4: Crear el libro**

Crear `src/sv/services/reporteSalasExcel.service.js`:

```js
/**
 * sv/services/reporteSalasExcel.service.js — libro del reporte de salas de velación
 * (spec 2026-12-10). Recibe las filas ya filtradas y ordenadas como en la pantalla; no toca
 * la base de datos. Las fechas van como texto, así no se corren de zona horaria.
 */
const ExcelJS = require('exceljs');

const HOJA = 'Salas de velación';
const FILA_ENCABEZADO = 3;
const ETIQUETA_GESTION = { con_visita: 'Con visita', atendido: 'Atendido sin visita', sin_gestion: 'Sin gestión' };
const AHORA_BOGOTA = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

// 'AAAA-MM-DD…' → 'DD/MM/AAAA'; 'AAAA-MM-DD HH:mm:ss' → 'DD/MM/AAAA HH:mm'.
function dia(iso) {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}
const fechaHora = (iso) => (iso ? `${dia(iso)} ${iso.slice(11, 16)}` : null);

// Una celda vacía va como null.
const COLUMNAS = [
  { titulo: 'Ingreso',            ancho: 17, valor: (f) => fechaHora(f.ingreso) },
  { titulo: 'Sede',               ancho: 18, valor: (f) => f.sede?.nombre || null },
  { titulo: 'Sala',               ancho: 14, valor: (f) => f.sala || null },
  { titulo: 'Ser querido',        ancho: 30, valor: (f) => f.ser_querido || null },
  { titulo: 'Contrato',           ancho: 12, valor: (f) => f.contrato || null },
  { titulo: 'Destino final',      ancho: 14, valor: (f) => f.destino_final?.tipo || null },
  { titulo: 'Lugar del destino',  ancho: 28, valor: (f) => f.destino_final?.lugar || null },
  { titulo: 'Gestión',            ancho: 20, valor: (f) => ETIQUETA_GESTION[f.gestion] || null },
  { titulo: 'Visitas',            ancho: 9,  valor: (f) => f.visitas },
  { titulo: 'Asesor',             ancho: 30, valor: (f) => f.asesores.join(', ') || null },
  { titulo: 'Último resultado',   ancho: 22, valor: (f) => f.ultimo_resultado || null },
  { titulo: 'Estado del cliente', ancho: 18, valor: (f) => f.estado?.nombre || null },
  { titulo: 'Ventas',             ancho: 9,  valor: (f) => f.ventas.cantidad },
  { titulo: 'Valor ventas',       ancho: 16, valor: (f) => f.ventas.total, formato: '#,##0' }
];

/** Libro con las filas en el orden recibido. generado: 'AAAA-MM-DD HH:mm:ss' de Colombia. */
async function escribir({ desde, hasta, filas, erpError = null, generado = AHORA_BOGOTA.format(new Date()) }) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(HOJA, { views: [{ state: 'frozen', ySplit: FILA_ENCABEZADO }] });

  ws.getCell('A1').value = `Salas de velación — del ${dia(desde)} al ${dia(hasta)}`;
  ws.getCell('A1').font = { bold: true, size: 14 };
  const n = filas.length;
  ws.getCell('A2').value = `${n} ${n === 1 ? 'servicio' : 'servicios'} · generado ${fechaHora(generado)}`
    + (erpError ? ' · sin destino final del ERP' : '');

  COLUMNAS.forEach((c, i) => {
    const celda = ws.getCell(FILA_ENCABEZADO, i + 1);
    celda.value = c.titulo;
    celda.font = { bold: true };
    ws.getColumn(i + 1).width = c.ancho;
  });
  const ultima = ws.getColumn(COLUMNAS.length).letter;
  ws.autoFilter = `A${FILA_ENCABEZADO}:${ultima}${FILA_ENCABEZADO}`;

  filas.forEach((f, k) => {
    COLUMNAS.forEach((c, i) => {
      const celda = ws.getCell(FILA_ENCABEZADO + 1 + k, i + 1);
      celda.value = c.valor(f);
      if (c.formato) celda.numFmt = c.formato;
    });
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

module.exports = { escribir };
```

- [ ] **Step 5: Agregar las validaciones**

En `src/sv/validations/crm.validation.js`, dentro del objeto `reportes`, justo después del bloque `prenecDescartados: Joi.object({ … })` (agregar una coma después de su `})`), agregar:

```js
  // Salas de velación (spec 2026-12-10). El rango se completa y se revisa en el controlador.
  prenecSalas: Joi.object({
    desde: diaISO,
    hasta: diaISO
  }),
  // Excel de lo que se ve en pantalla: los ids de las filas en el orden de la pantalla.
  prenecSalasExcel: Joi.object({
    desde: diaISO.required(),
    hasta: diaISO.required(),
    ids:   Joi.array().items(Joi.number().integer().min(1)).min(1).max(2000).unique().required()
  })
```

- [ ] **Step 6: Agregar las rutas**

En `src/sv/routes/reportes.routes.js`, después de la línea de `/prenec/descartados`, agregar:

```js
// Salas de velación (spec 2026-12-10)
router.get('/prenec/salas',        validate(v.reportes.prenecSalas, 'query'),     prenec.salas);
router.post('/prenec/salas/excel', validate(v.reportes.prenecSalasExcel, 'body'), prenec.salasExcel);
```

- [ ] **Step 7: Reescribir el controlador**

Reemplazar todo `src/sv/controllers/reportesPrenec.controller.js` por:

```js
/**
 * sv/controllers/reportesPrenec.controller.js — reportes de Prenecesidad (spec 2026-12-09).
 * Los ven los jefes (ROLES_SUPERVISORES) con acceso al área. Quien se limita por grupo
 * (Supervisor, Coordinador, Jefe PAP) ve solo sus grupos; los demás, toda el área. Solo lee.
 * Salas de velación (spec 2026-12-10) muestra todos los servicios a todos: los grupos solo
 * deciden quién ve el historial de cada cliente. Su rango llega hasta 92 días.
 */
const reportesPrenec = require('../services/reportesPrenec.service');
const reporteSalas = require('../services/reporteSalas.service');
const reporteSalasExcel = require('../services/reporteSalasExcel.service');
const { ok, fail } = require('../utils/response');
const { ERROR_CODES, ROLES_SUPERVISORES } = require('../config/constants');
const { areaIdsAccesibles, grupoIdsAccesibles } = require('../utils/acceso');
const { hoyBogotaISO } = require('../utils/fechas');
const logger = require('../../utils/logger');

const MAX_DIAS = 366;
const MAX_DIAS_SALAS = 92;
const DIA_MS = 86400000;
const RANGO_SALAS = {
  maxDias: MAX_DIAS_SALAS,
  mensajeRango: `En Salas de velación el rango no puede pasar de ${MAX_DIAS_SALAS} días`
};
const DEMASIADOS = `Hay más de ${reporteSalas.TOPE_FILAS} servicios en el rango; acórtalo`;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const prohibido = (res, mensaje) => fail(res, 403, ERROR_CODES.FORBIDDEN, mensaje);
const invalido = (res, mensaje) => fail(res, 422, ERROR_CODES.VALIDATION_ERROR, mensaje);

// Días del rango, contando los dos extremos. Las fechas son 'YYYY-MM-DD'.
const diasDelRango = (desde, hasta) => Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA_MS) + 1;

/**
 * Revisa el permiso y el rango. Devuelve { cat, grupos, desde, hasta }, o null si ya respondió.
 * grupos: null = toda el área. fuente: de dónde salen las fechas (query o, en el Excel, body).
 */
async function preparar(req, res, {
  fuente = req.query,
  maxDias = MAX_DIAS,
  mensajeRango = `El rango no puede pasar de ${MAX_DIAS} días`
} = {}) {
  if (!ROLES_SUPERVISORES.includes(req.user.rol?.rol_codigo)) {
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

async function salas(req, res, next) {
  try {
    const p = await preparar(req, res, RANGO_SALAS);
    if (!p) return;
    const r = await reporteSalas.filas({ desde: p.desde, hasta: p.hasta, grupos: p.grupos });
    if (r.demasiados) return invalido(res, DEMASIADOS);
    registrar('salas', req, p, r.filas.length);
    return ok(res, { desde: p.desde, hasta: p.hasta, erp_error: r.erp_error, total: r.filas.length, filas: r.filas });
  } catch (e) {
    return next(e);
  }
}

// El Excel vuelve a armar las filas del rango y deja las de los ids, en el orden de la pantalla.
async function salasExcel(req, res, next) {
  try {
    const p = await preparar(req, res, { ...RANGO_SALAS, fuente: req.body });
    if (!p) return;
    const r = await reporteSalas.filas({ desde: p.desde, hasta: p.hasta, grupos: p.grupos });
    if (r.demasiados) return invalido(res, DEMASIADOS);
    const filas = reporteSalas.enOrden(r.filas, req.body.ids);
    const buffer = await reporteSalasExcel.escribir({ desde: p.desde, hasta: p.hasta, filas, erpError: r.erp_error });
    registrar('salas_excel', req, p, filas.length);
    res.set({
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="salas-velacion-${p.desde}-a-${p.hasta}.xlsx"`,
      'Content-Length': buffer.length,
      'Cache-Control': 'no-store'
    });
    return res.send(buffer);
  } catch (e) {
    return next(e);
  }
}

module.exports = { nuevos, descartados, salas, salasExcel };
```

- [ ] **Step 8: Correr las pruebas y ver que pasan**

Run: `npx jest tests/reporteSalasExcel.service.test.js tests/reporteSalas.routes.test.js tests/reportesPrenec.routes.test.js tests/reportes.routes.test.js`
Expected: PASS, todas (las de `reportesPrenec.routes` siguen igual: 366 días y sus mensajes).

- [ ] **Step 9: Correr toda la suite del backend**

Run: `npx jest 2>&1 | grep -E "^FAIL|^Tests:|^Test Suites:"`
Expected: solo fallan las 5 suites que ya fallan en main (`test/grupoIndivII.test.js`, `tests/afiliadoEmpresaAccess.test.js`, `src/masajes/__tests__/adapters.test.js`, `src/masajes/__tests__/adapters.n8n.test.js`, `tests/invitacion.service.test.js`). `publicEventos.routes` y `strictRateLimit` a veces fallan solas; si fallan, correrlas otra vez aparte.

- [ ] **Step 10: Commit**

```bash
git add src/sv/services/reporteSalasExcel.service.js src/sv/controllers/reportesPrenec.controller.js src/sv/routes/reportes.routes.js src/sv/validations/crm.validation.js tests/reporteSalasExcel.service.test.js tests/reporteSalas.routes.test.js
git commit -m "feat(sv): rutas del reporte de salas de velación y su descarga en Excel

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 4: GenFlow — reglas del reporte, descargas y API

**Files:**
- Create: `src/utils/reporteSalas.js`, `src/utils/descargas.js`
- Modify: `src/views/prenecesidad/Presupuesto.vue` (usar `utils/descargas`)
- Modify: `src/api/reportesApi.js`
- Test: `src/utils/__tests__/reporteSalas.spec.js`, `src/utils/__tests__/descargas.spec.js`

**Interfaces:**
- Consumes: la forma de `Fila` del backend (Tarea 2).
- Produces:
  - `utils/reporteSalas.js`: `TODAS = 'todas'`, `SIN_DATO = 'sin_dato'`, `GESTIONES` (`[{ value, label }]`), `DESTINOS` (`['Inhumación', 'Cremación', 'Traslado']`), `COLUMNAS` (`[{ id, label, valor, comparar }]` con ids `ingreso, sede, sala, ser_querido, contrato, destino, gestion, visitas, asesor, resultado, estado, ventas`), `etiquetaGestion(codigo)`, `textoDestino(destino)`, `filtrar(filas, { sede, gestion, destino })`, `ordenar(filas, columna, sentido)`, `totales(filas) → { servicios, con_visita, atendido, sin_gestion, ventas, valor, porcentaje }`, `sedesDe(filas) → [{ value, label }]`.
  - `utils/descargas.js`: `mensajeDeBlob(blob) → Promise<string|null>`, `guardarArchivo(respuestaAxios, porDefecto)`.
  - `reportesApi.prenecSalas(params) → Promise<{ success, data }>` y `reportesApi.prenecSalasExcel(body) → Promise<respuesta de axios con data Blob>`.

- [ ] **Step 1: Escribir las pruebas de `reporteSalas.js`**

Crear `src/utils/__tests__/reporteSalas.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import {
  COLUMNAS, GESTIONES, DESTINOS, TODAS, SIN_DATO,
  etiquetaGestion, textoDestino, filtrar, ordenar, totales, sedesDe
} from '@/utils/reporteSalas';

const F = (id, extra = {}) => ({
  homenaje_sala_id: id, ingreso: `2026-12-0${id} 10:00:00`, sede: { id: 1, nombre: 'Sede Norte' }, sala: 'Sala 1',
  ser_querido: `Ser ${id}`, contrato: `${id}00`, destino_final: { tipo: 'Inhumación', lugar: 'Jardines' },
  gestion: 'con_visita', visitas: 1, asesores: ['Ana Ruiz'], cliente: null, ultimo_resultado: null,
  estado: null, ventas: { cantidad: 0, total: 0 }, ...extra
});
const ids = (filas) => filas.map((f) => f.homenaje_sala_id);

describe('reporteSalas: etiquetas y columnas', () => {
  it('etiquetas de gestión y de destino', () => {
    expect(GESTIONES.map((g) => g.label)).toEqual(['Con visita', 'Atendido sin visita', 'Sin gestión']);
    expect(etiquetaGestion('atendido')).toBe('Atendido sin visita');
    expect(etiquetaGestion('otra')).toBe('');
    expect(DESTINOS).toEqual(['Inhumación', 'Cremación', 'Traslado']);
    expect(textoDestino({ tipo: 'Inhumación', lugar: 'Jardines Los Olivos' })).toBe('Inhumación — Jardines Los Olivos');
    expect(textoDestino({ tipo: 'Cremación', lugar: null })).toBe('Cremación');
    expect(textoDestino(null)).toBe('');
  });

  it('columnas ordenables en el orden de la tabla', () => {
    expect(COLUMNAS.map((c) => c.id)).toEqual([
      'ingreso', 'sede', 'sala', 'ser_querido', 'contrato', 'destino', 'gestion', 'visitas', 'asesor', 'resultado', 'estado', 'ventas'
    ]);
    expect(COLUMNAS.map((c) => c.label)).toEqual([
      'Ingreso', 'Sede', 'Sala', 'Ser querido', 'Contrato', 'Destino final', 'Gestión', 'Visitas', 'Asesor', 'Último resultado', 'Estado', 'Ventas'
    ]);
  });
});

describe('reporteSalas.filtrar', () => {
  const filas = [
    F(1),
    F(2, { sede: { id: 2, nombre: 'Sede Sur' }, gestion: 'sin_gestion' }),
    F(3, { sede: { id: 2, nombre: 'Sede Sur' }, destino_final: { tipo: 'Cremación', lugar: null } }),
    F(4, { destino_final: null, gestion: 'atendido' }),
    F(5, { sede: null, destino_final: { tipo: null, lugar: 'Sin tipo' } })
  ];

  it('sin filtros deja todas', () => {
    expect(ids(filtrar(filas, { sede: TODAS, gestion: TODAS, destino: TODAS }))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(filtrar(filas))).toEqual([1, 2, 3, 4, 5]);
  });

  it('por sede (el id llega como texto), por gestión y por destino', () => {
    expect(ids(filtrar(filas, { sede: '2' }))).toEqual([2, 3]);
    expect(ids(filtrar(filas, { gestion: 'sin_gestion' }))).toEqual([2]);
    expect(ids(filtrar(filas, { destino: 'Cremación' }))).toEqual([3]);
    expect(ids(filtrar(filas, { sede: '2', destino: 'Inhumación' }))).toEqual([2]);
  });

  it('Sin dato deja las que no tienen tipo de destino', () => {
    expect(ids(filtrar(filas, { destino: SIN_DATO }))).toEqual([4, 5]);
  });
});

describe('reporteSalas.ordenar', () => {
  it('por omisión, del ingreso más reciente al más antiguo; asc al revés; no cambia la lista recibida', () => {
    const filas = [F(2), F(3), F(1)];
    expect(ids(ordenar(filas))).toEqual([3, 2, 1]);
    expect(ids(ordenar(filas, 'ingreso', 'asc'))).toEqual([1, 2, 3]);
    expect(ids(filas)).toEqual([2, 3, 1]);
  });

  it('el texto se compara sin tildes ni mayúsculas, y los números dentro del texto como números', () => {
    const filas = [F(1, { ser_querido: 'carlos' }), F(2, { ser_querido: 'Álvaro' }), F(3, { ser_querido: 'beto' })];
    expect(ids(ordenar(filas, 'ser_querido', 'asc'))).toEqual([2, 3, 1]);
    const contratos = [F(1, { contrato: '1000' }), F(2, { contrato: '900' })];
    expect(ids(ordenar(contratos, 'contrato', 'asc'))).toEqual([2, 1]);
  });

  it('los vacíos van al final en los dos sentidos', () => {
    const filas = [F(1, { sede: null }), F(2, { sede: { id: 2, nombre: 'Sede Sur' } }), F(3, { sede: { id: 1, nombre: 'Sede Norte' } })];
    expect(ids(ordenar(filas, 'sede', 'asc'))).toEqual([3, 2, 1]);
    expect(ids(ordenar(filas, 'sede', 'desc'))).toEqual([2, 3, 1]);
  });

  it('gestión: Sin gestión < Atendido sin visita < Con visita', () => {
    const filas = [F(1), F(2, { gestion: 'sin_gestion' }), F(3, { gestion: 'atendido' })];
    expect(ids(ordenar(filas, 'gestion', 'asc'))).toEqual([2, 3, 1]);
  });

  it('destino: por tipo y luego por lugar', () => {
    const filas = [
      F(1, { destino_final: { tipo: 'Inhumación', lugar: 'Zona B' } }),
      F(2, { destino_final: { tipo: 'Cremación', lugar: 'Crematorio' } }),
      F(3, { destino_final: { tipo: 'Inhumación', lugar: 'Jardines' } }),
      F(4, { destino_final: null })
    ];
    expect(ids(ordenar(filas, 'destino', 'asc'))).toEqual([2, 3, 1, 4]);
  });

  it('ventas: por valor y luego por cantidad', () => {
    const filas = [
      F(1, { ventas: { cantidad: 1, total: 500 } }),
      F(2, { ventas: { cantidad: 2, total: 500 } }),
      F(3, { ventas: { cantidad: 0, total: 0 } })
    ];
    expect(ids(ordenar(filas, 'ventas', 'desc'))).toEqual([2, 1, 3]);
  });

  it('empates: ingreso más reciente primero y luego id mayor, en los dos sentidos', () => {
    const filas = [
      F(1, { sala: 'Sala 1', ingreso: '2026-12-01 10:00:00' }),
      F(2, { sala: 'Sala 1', ingreso: '2026-12-03 10:00:00' }),
      F(4, { sala: 'Sala 1', ingreso: '2026-12-03 10:00:00' })
    ];
    expect(ids(ordenar(filas, 'sala', 'asc'))).toEqual([4, 2, 1]);
    expect(ids(ordenar(filas, 'sala', 'desc'))).toEqual([4, 2, 1]);
  });

  it('visitas y asesor', () => {
    const filas = [F(1, { visitas: 3 }), F(2, { visitas: 0, asesores: [] }), F(3, { visitas: 1, asesores: ['Beto Paz'] })];
    expect(ids(ordenar(filas, 'visitas', 'asc'))).toEqual([2, 3, 1]);
    expect(ids(ordenar(filas, 'asesor', 'asc'))).toEqual([1, 3, 2]);
  });
});

describe('reporteSalas.totales', () => {
  it('cuenta estados, ventas y el porcentaje con visita, entero', () => {
    expect(totales([
      F(1, { ventas: { cantidad: 2, total: 3000000 } }),
      F(2, { gestion: 'atendido', ventas: { cantidad: 1, total: 500000 } }),
      F(3, { gestion: 'sin_gestion' })
    ])).toEqual({ servicios: 3, con_visita: 1, atendido: 1, sin_gestion: 1, ventas: 3, valor: 3500000, porcentaje: 33 });
  });

  it('sin filas el porcentaje es null', () => {
    expect(totales([])).toEqual({ servicios: 0, con_visita: 0, atendido: 0, sin_gestion: 0, ventas: 0, valor: 0, porcentaje: null });
  });
});

describe('reporteSalas.sedesDe', () => {
  it('sedes sin repetir, por nombre, con el id como texto', () => {
    expect(sedesDe([
      F(1, { sede: { id: 2, nombre: 'Sede Sur' } }), F(2), F(3, { sede: null }), F(4, { sede: { id: 2, nombre: 'Sede Sur' } })
    ])).toEqual([{ value: '1', label: 'Sede Norte' }, { value: '2', label: 'Sede Sur' }]);
  });
});
```

- [ ] **Step 2: Escribir las pruebas de `descargas.js`**

Crear `src/utils/__tests__/descargas.spec.js`:

```js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mensajeDeBlob, guardarArchivo } from '@/utils/descargas';

describe('mensajeDeBlob', () => {
  it('lee message o error de un JSON; si no es JSON, null', async () => {
    expect(await mensajeDeBlob(new Blob([JSON.stringify({ message: 'Sin acceso' })]))).toBe('Sin acceso');
    expect(await mensajeDeBlob(new Blob([JSON.stringify({ error: 'FORBIDDEN' })]))).toBe('FORBIDDEN');
    expect(await mensajeDeBlob(new Blob(['no es json']))).toBeNull();
  });
});

describe('guardarArchivo', () => {
  let click;
  const nombres = [];
  beforeEach(() => {
    nombres.length = 0;
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { nombres.push(this.download); });
  });
  afterEach(() => click.mockRestore());

  it('usa el nombre del Content-Disposition y libera la URL', () => {
    const data = new Blob(['x']);
    guardarArchivo({ data, headers: { 'content-disposition': 'attachment; filename="salas-velacion-2026-12-01-a-2026-12-10.xlsx"' } }, 'otro.xlsx');
    expect(URL.createObjectURL).toHaveBeenCalledWith(data);
    expect(nombres).toEqual(['salas-velacion-2026-12-01-a-2026-12-10.xlsx']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });

  it('sin Content-Disposition usa el nombre por defecto', () => {
    guardarArchivo({ data: new Blob(['x']), headers: {} }, 'por-defecto.xlsx');
    expect(nombres).toEqual(['por-defecto.xlsx']);
  });
});
```

- [ ] **Step 3: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/utils/__tests__/reporteSalas.spec.js src/utils/__tests__/descargas.spec.js`
Expected: FAIL — no existen `@/utils/reporteSalas` ni `@/utils/descargas`.

- [ ] **Step 4: Crear `src/utils/reporteSalas.js`**

```js
/**
 * utils/reporteSalas.js — reglas de la pestaña Salas de velación de Reportes de Prenecesidad
 * (spec 2026-12-10): filtrar, ordenar y totalizar las filas que manda el backend. Funciones
 * puras; el componente y el Excel (por los ids en orden) dependen de ellas.
 */
export const TODAS = 'todas';
export const SIN_DATO = 'sin_dato';
export const GESTIONES = [
  { value: 'con_visita',  label: 'Con visita' },
  { value: 'atendido',    label: 'Atendido sin visita' },
  { value: 'sin_gestion', label: 'Sin gestión' }
];
export const DESTINOS = ['Inhumación', 'Cremación', 'Traslado'];

export const etiquetaGestion = (codigo) => GESTIONES.find((g) => g.value === codigo)?.label || '';
/** 'Inhumación — Jardines Los Olivos', una sola de las dos partes, o '' sin destino. */
export const textoDestino = (d) => [d?.tipo, d?.lugar].filter(Boolean).join(' — ');

const RANGO_GESTION = { sin_gestion: 0, atendido: 1, con_visita: 2 };
const COLADOR = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const texto = (a, b) => COLADOR.compare(a, b);
const plano = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const numero = (a, b) => a - b;

/** Columnas ordenables, en el orden de la tabla. Un valor null, undefined o '' cuenta como vacío. */
export const COLUMNAS = [
  { id: 'ingreso',     label: 'Ingreso',          valor: (f) => f.ingreso,               comparar: plano },
  { id: 'sede',        label: 'Sede',             valor: (f) => f.sede?.nombre,          comparar: texto },
  { id: 'sala',        label: 'Sala',             valor: (f) => f.sala,                  comparar: texto },
  { id: 'ser_querido', label: 'Ser querido',      valor: (f) => f.ser_querido,           comparar: texto },
  { id: 'contrato',    label: 'Contrato',         valor: (f) => f.contrato,              comparar: texto },
  {
    id: 'destino', label: 'Destino final',
    valor: (f) => (textoDestino(f.destino_final) ? f.destino_final : null),
    comparar: (a, b) => texto(a.tipo || '', b.tipo || '') || texto(a.lugar || '', b.lugar || '')
  },
  { id: 'gestion',     label: 'Gestión',          valor: (f) => RANGO_GESTION[f.gestion], comparar: numero },
  { id: 'visitas',     label: 'Visitas',          valor: (f) => f.visitas,               comparar: numero },
  { id: 'asesor',      label: 'Asesor',           valor: (f) => (f.asesores || []).join(', '), comparar: texto },
  { id: 'resultado',   label: 'Último resultado', valor: (f) => f.ultimo_resultado,      comparar: texto },
  { id: 'estado',      label: 'Estado',           valor: (f) => f.estado?.nombre,        comparar: texto },
  {
    id: 'ventas', label: 'Ventas',
    valor: (f) => f.ventas,
    comparar: (a, b) => a.total - b.total || a.cantidad - b.cantidad
  }
];

const vacio = (v) => v === null || v === undefined || v === '';

/** filtros: { sede: TODAS o el id como texto, gestion: TODAS o un código, destino: TODAS, un tipo o SIN_DATO }. */
export function filtrar(filas, { sede = TODAS, gestion = TODAS, destino = TODAS } = {}) {
  return filas.filter((f) => {
    if (sede !== TODAS && String(f.sede?.id ?? '') !== String(sede)) return false;
    if (gestion !== TODAS && f.gestion !== gestion) return false;
    if (destino === SIN_DATO) return !f.destino_final?.tipo;
    return destino === TODAS || f.destino_final?.tipo === destino;
  });
}

// Empate: el ingreso más reciente primero y luego el id mayor, sea cual sea el sentido.
const desempate = (a, b) => plano(b.ingreso || '', a.ingreso || '') || b.homenaje_sala_id - a.homenaje_sala_id;

/** Copia ordenada por la columna (id de COLUMNAS) y el sentido ('asc' | 'desc'). Los vacíos van al final. */
export function ordenar(filas, columna = 'ingreso', sentido = 'desc') {
  const col = COLUMNAS.find((c) => c.id === columna) || COLUMNAS[0];
  const signo = sentido === 'asc' ? 1 : -1;
  return [...filas].sort((a, b) => {
    const va = col.valor(a);
    const vb = col.valor(b);
    if (vacio(va) !== vacio(vb)) return vacio(va) ? 1 : -1;
    if (vacio(va)) return desempate(a, b);
    return signo * col.comparar(va, vb) || desempate(a, b);
  });
}

/** Totales de las filas. porcentaje: con visita sobre servicios, entero; null sin servicios. */
export function totales(filas) {
  const t = { servicios: filas.length, con_visita: 0, atendido: 0, sin_gestion: 0, ventas: 0, valor: 0, porcentaje: null };
  for (const f of filas) {
    if (f.gestion === 'con_visita') t.con_visita += 1;
    else if (f.gestion === 'atendido') t.atendido += 1;
    else t.sin_gestion += 1;
    t.ventas += f.ventas?.cantidad || 0;
    t.valor += f.ventas?.total || 0;
  }
  if (t.servicios) t.porcentaje = Math.round((t.con_visita / t.servicios) * 100);
  return t;
}

/** Sedes que aparecen en las filas, sin repetir y por nombre, como opciones { value: id en texto, label }. */
export function sedesDe(filas) {
  const porId = new Map();
  for (const f of filas) {
    if (f.sede?.id != null) porId.set(String(f.sede.id), f.sede.nombre || 'Sin nombre');
  }
  return [...porId].map(([value, label]) => ({ value, label })).sort((a, b) => texto(a.label, b.label));
}
```

- [ ] **Step 5: Crear `src/utils/descargas.js`**

```js
/**
 * utils/descargas.js — guardar un archivo que llegó como Blob (axios con responseType 'blob')
 * y leer el mensaje de error que el backend manda dentro de un Blob.
 */

/** Mensaje de un error JSON que llegó como Blob, o null si no es JSON. */
export async function mensajeDeBlob(blob) {
  try {
    const j = JSON.parse(await blob.text());
    return j.message || j.error || null;
  } catch {
    return null;
  }
}

/** Guarda la respuesta con el nombre de su Content-Disposition o, si no trae, con porDefecto. */
export function guardarArchivo(respuesta, porDefecto) {
  const cd = respuesta.headers?.['content-disposition'] || '';
  const nombre = /filename="?([^";]+)"?/i.exec(cd)?.[1] || porDefecto;
  const url = URL.createObjectURL(respuesta.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}
```

- [ ] **Step 6: Usar `descargas.js` en `Presupuesto.vue`**

En `src/views/prenecesidad/Presupuesto.vue`:

1. Después de la línea `import { areaPrenec, cumplimiento, mesesOpciones } from '@/utils/presupuesto';` agregar:

```js
import { mensajeDeBlob, guardarArchivo } from '@/utils/descargas';
```

2. Borrar la función local `mensajeDeBlob` (las 6 líneas que empiezan en `async function mensajeDeBlob(blob) {`), dejando el comentario `// ── Plantilla ──`.

3. En `descargarPlantilla`, reemplazar estas líneas:

```js
    const cd = r.headers?.['content-disposition'] || '';
    const nombre = /filename="?([^";]+)"?/i.exec(cd)?.[1] || porDefecto;
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
```

por:

```js
    guardarArchivo(r, porDefecto);
```

- [ ] **Step 7: Agregar las llamadas a la API**

En `src/api/reportesApi.js`, cambiar la línea de `prenecDescartados` (la última del objeto) para que termine en coma y agregar después:

```js
  /** Salas de velación (spec 2026-12-10): { desde, hasta }. */
  prenecSalas:       (params = {}) => api.get('/reportes/prenec/salas', { params }).then(r => r.data),
  /** Excel de lo que se ve: { desde, hasta, ids } en el orden de la pantalla. Devuelve la respuesta de axios (Blob). */
  prenecSalasExcel:  (body) => api.post('/reportes/prenec/salas/excel', body, { responseType: 'blob' })
```

- [ ] **Step 8: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/utils/__tests__/reporteSalas.spec.js src/utils/__tests__/descargas.spec.js src/views/prenecesidad/__tests__/Presupuesto.spec.js`
Expected: PASS, todas (las de la plantilla del presupuesto siguen igual).

- [ ] **Step 9: Commit**

```bash
git add src/utils/reporteSalas.js src/utils/descargas.js src/utils/__tests__/reporteSalas.spec.js src/utils/__tests__/descargas.spec.js src/views/prenecesidad/Presupuesto.vue src/api/reportesApi.js
git commit -m "feat(crm): reglas del reporte de salas (filtrar, ordenar, totalizar) y descargas compartidas

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 5: GenFlow — componente `ReporteSalas.vue`

**Files:**
- Create: `src/components/reportes/ReporteSalas.vue`
- Test: `src/components/reportes/__tests__/ReporteSalas.spec.js`

**Interfaces:**
- Consumes: todo lo que produce la Tarea 4; `GestionesClienteModal` (props `open`, `prospId`, `cliente`; evento `close`); `BaseSelect` (props `modelValue`, `label`, `options` `[{ value, label }]`; su primera opción es un marcador deshabilitado); `BaseButton` (props `variant`, `size`, `loading`, `disabled`); `StatusPill` (props `label`, `colorHex`); `useToastStore().error(mensaje)`; `useApiError().extract(error)`.
- Produces: `<ReporteSalas :desde="AAAA-MM-DD" :hasta="AAAA-MM-DD" />`.

- [ ] **Step 1: Escribir las pruebas**

Crear `src/components/reportes/__tests__/ReporteSalas.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { prenecSalas: vi.fn(), prenecSalasExcel: vi.fn() } }));
vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import { gestionesApi } from '@/api/gestionesApi';
import { useToastStore } from '@/stores/useToastStore';
import { fmtCOP } from '@/utils/format';
import ReporteSalas from '@/components/reportes/ReporteSalas.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const FILA = (id, extra = {}) => ({
  homenaje_sala_id: id, ingreso: `2026-12-${String(id).padStart(2, '0')} 10:00:00`,
  sede: { id: 1, nombre: 'Sede Norte' }, sala: 'Sala 1', ser_querido: `Ser querido ${id}`, contrato: `${id}00`,
  destino_final: { tipo: 'Inhumación', lugar: 'Jardines Los Olivos' },
  gestion: 'con_visita', visitas: 1, asesores: ['Ana Ruiz'],
  cliente: { prosp_id: 400 + id, nombre: `Cliente ${id}`, ver_gestiones: true },
  ultimo_resultado: 'Interesado', estado: { nombre: 'Seguimiento', color: '#C9A227' },
  ventas: { cantidad: 0, total: 0 }, ...extra
});
const SIN_GESTION = { gestion: 'sin_gestion', visitas: 0, asesores: [], cliente: null, ultimo_resultado: null, estado: null };
const RESP = (filas, extra = {}) => ({
  success: true,
  data: { desde: '2026-12-01', hasta: '2026-12-10', erp_error: null, total: filas.length, filas, ...extra }
});
const vistas = (w) => w.findAll('[data-testid^="fila-sala-"]')
  .map((f) => Number(f.attributes('data-testid').replace('fila-sala-', '')));
const total = (w, id) => w.find(`[data-testid="total-${id}"]`).text();
const th = (w, id) => w.find(`[data-testid="orden-${id}"]`).element.closest('th');

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

let pinia;
function factory(props = {}) {
  pinia = createTestingPinia({ createSpy: vi.fn });
  return mount(ReporteSalas, {
    props: { desde: '2026-12-01', hasta: '2026-12-10', ...props },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
}

describe('ReporteSalas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gestionesApi.historial.mockResolvedValue({ data: { items: [], hasMore: false } });
  });

  it('pide el rango y pinta las filas del ingreso más reciente al más antiguo, con los totales', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(3, { ventas: { cantidad: 2, total: 3000000 } }),
      FILA(5, { gestion: 'atendido', visitas: 0 }),
      FILA(4, SIN_GESTION)
    ]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.prenecSalas).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-10' });
    expect(vistas(w)).toEqual([5, 4, 3]);
    expect(total(w, 'servicios')).toBe('3');
    expect(total(w, 'con_visita')).toBe('1');
    expect(total(w, 'atendido')).toBe('1');
    expect(total(w, 'sin_gestion')).toBe('1');
    expect(total(w, 'porcentaje')).toBe('33%');
    expect(total(w, 'ventas')).toBe(`2 ventas por ${fmtCOP(3000000)}`);
    expect(w.find('[data-testid="salas-mostrando"]').text()).toBe('Mostrando 3 de 3 servicios');
    expect(th(w, 'ingreso').getAttribute('aria-sort')).toBe('descending');
  });

  it('cada fila muestra destino, gestión, visitas, asesores y ventas', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(3, { visitas: 2, asesores: ['Beto Paz', 'Ana Ruiz'], ventas: { cantidad: 2, total: 3000000 } }),
      FILA(4, { ...SIN_GESTION, destino_final: null })
    ]));
    const w = factory();
    await flushPromises();
    const f3 = w.find('[data-testid="fila-sala-3"]');
    expect(f3.find('[data-testid="destino"]').text()).toBe('Inhumación — Jardines Los Olivos');
    expect(f3.find('[data-testid="gestion"]').text()).toBe('Con visita');
    expect(f3.find('[data-testid="visitas"]').text()).toBe('2');
    expect(f3.find('[data-testid="asesores"]').text()).toBe('Beto Paz, Ana Ruiz');
    expect(f3.find('[data-testid="ventas"]').text()).toContain(fmtCOP(3000000));
    expect(f3.find('[data-testid="ventas"]').text()).toContain('2 ventas');
    const f4 = w.find('[data-testid="fila-sala-4"]');
    expect(f4.find('[data-testid="destino"]').text()).toBe('—');
    expect(f4.find('[data-testid="gestion"]').text()).toBe('Sin gestión');
    expect(f4.find('[data-testid="asesores"]').text()).toBe('—');
    expect(f4.find('[data-testid="ventas"]').text()).toBe('—');
  });

  it('un clic en un encabezado ordena por esa columna y otro clic invierte el sentido', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(1, { ser_querido: 'Carlos' }), FILA(2, { ser_querido: 'álvaro' }), FILA(3, { ser_querido: 'Beto' })
    ]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="orden-ser_querido"]').trigger('click');
    expect(vistas(w)).toEqual([2, 3, 1]);
    expect(th(w, 'ser_querido').getAttribute('aria-sort')).toBe('ascending');
    expect(th(w, 'ingreso').getAttribute('aria-sort')).toBe('none');
    await w.find('[data-testid="orden-ser_querido"]').trigger('click');
    expect(vistas(w)).toEqual([1, 3, 2]);
    expect(th(w, 'ser_querido').getAttribute('aria-sort')).toBe('descending');
  });

  it('en pantallas angostas se ordena con el selector y el botón de sentido', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(1, { ser_querido: 'Carlos' }), FILA(2, { ser_querido: 'álvaro' }), FILA(3, { ser_querido: 'Beto' })
    ]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="orden-columna"] select').setValue('ser_querido');
    expect(vistas(w)).toEqual([1, 3, 2]); // conserva el sentido descendente
    await w.find('[data-testid="orden-sentido"]').trigger('click');
    expect(vistas(w)).toEqual([2, 3, 1]);
    expect(w.find('[data-testid="orden-sentido"]').text()).toBe('Ascendente');
  });

  it('los filtros dejan solo las filas que cumplen y recalculan los totales', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(1),
      FILA(2, { ...SIN_GESTION, sede: { id: 2, nombre: 'Sede Sur' } }),
      FILA(3, { sede: { id: 2, nombre: 'Sede Sur' }, destino_final: { tipo: 'Cremación', lugar: 'Crematorio' } })
    ]));
    const w = factory();
    await flushPromises();
    expect(w.findAll('[data-testid="filtro-sede"] option').slice(1).map((o) => o.text())).toEqual(['Todas', 'Sede Norte', 'Sede Sur']);
    await w.find('[data-testid="filtro-sede"] select').setValue('2');
    expect(vistas(w)).toEqual([3, 2]);
    expect(total(w, 'servicios')).toBe('2');
    await w.find('[data-testid="filtro-gestion"] select').setValue('sin_gestion');
    expect(vistas(w)).toEqual([2]);
    expect(total(w, 'porcentaje')).toBe('0%');
    await w.find('[data-testid="filtro-gestion"] select').setValue('todas');
    await w.find('[data-testid="filtro-destino"] select').setValue('Cremación');
    expect(vistas(w)).toEqual([3]);
    await w.find('[data-testid="filtro-sede"] select').setValue('1');
    expect(vistas(w)).toEqual([]);
    expect(w.find('[data-testid="salas-sin-coincidencias"]').text()).toBe('Ningún servicio coincide con los filtros');
    expect(total(w, 'porcentaje')).toBe('—');
  });

  it('muestra 50 filas, Ver más agrega 50 y un filtro vuelve a 50', async () => {
    const muchas = Array.from({ length: 120 }, (_, i) => FILA(i + 1, {
      ingreso: '2026-12-01 10:00:00', gestion: i < 60 ? 'con_visita' : 'atendido'
    }));
    reportesApi.prenecSalas.mockResolvedValue(RESP(muchas));
    const w = factory();
    await flushPromises();
    expect(vistas(w)).toHaveLength(50);
    expect(vistas(w)[0]).toBe(120);
    expect(w.find('[data-testid="salas-mostrando"]').text()).toBe('Mostrando 50 de 120 servicios');
    await w.find('[data-testid="btn-ver-mas"]').trigger('click');
    expect(vistas(w)).toHaveLength(100);
    await w.find('[data-testid="btn-ver-mas"]').trigger('click');
    expect(vistas(w)).toHaveLength(120);
    expect(w.find('[data-testid="btn-ver-mas"]').exists()).toBe(false);
    await w.find('[data-testid="filtro-gestion"] select').setValue('atendido');
    expect(vistas(w)).toHaveLength(50);
    expect(w.find('[data-testid="salas-mostrando"]').text()).toBe('Mostrando 50 de 60 servicios');
  });

  it('si el ERP no respondió avisa y esconde el filtro de destino', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([FILA(1, { destino_final: null })], { erp_error: 'No se pudieron leer los datos del ERP.' }));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="salas-erp-aviso"]').text()).toBe('No se pudo leer el destino final del ERP; esa columna sale vacía.');
    expect(w.find('[data-testid="filtro-destino"]').exists()).toBe(false);
  });

  it('Ver gestiones sale solo con ver_gestiones y abre el historial del cliente', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(1),
      FILA(2, { cliente: { prosp_id: 402, nombre: 'Cliente 2', ver_gestiones: false } }),
      FILA(3, SIN_GESTION)
    ]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="btn-gestiones-1"]').exists()).toBe(true);
    expect(w.find('[data-testid="btn-gestiones-2"]').exists()).toBe(false);
    expect(w.find('[data-testid="btn-gestiones-3"]').exists()).toBe(false);
    await w.find('[data-testid="btn-gestiones-1"]').trigger('click');
    expect(w.findComponent(GestionesClienteModal).props()).toMatchObject({ open: true, prospId: 401, cliente: 'Cliente 1' });
  });

  it('sin servicios muestra el vacío y deja el Excel deshabilitado', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="salas-vacio"]').text()).toBe('No hay servicios en sala en este rango');
    expect(w.find('[data-testid="btn-excel"]').attributes('disabled')).toBeDefined();
  });

  it('un error al cargar se puede reintentar', async () => {
    reportesApi.prenecSalas.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(RESP([FILA(1)]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="salas-error"]').exists()).toBe(true);
    await w.find('[data-testid="salas-reintentar"]').trigger('click');
    await flushPromises();
    expect(vistas(w)).toEqual([1]);
    expect(w.find('[data-testid="salas-error"]').exists()).toBe(false);
  });

  it('al cambiar el rango vuelve a pedir y descarta la respuesta vieja', async () => {
    const viejo = diferido();
    reportesApi.prenecSalas.mockReturnValueOnce(viejo.promise).mockResolvedValueOnce(RESP([FILA(7)]));
    const w = factory();
    await w.setProps({ desde: '2026-12-05' });
    await flushPromises();
    viejo.resolve(RESP([FILA(1)]));
    await flushPromises();
    expect(reportesApi.prenecSalas).toHaveBeenLastCalledWith({ desde: '2026-12-05', hasta: '2026-12-10' });
    expect(vistas(w)).toEqual([7]);
  });

  describe('Descargar Excel', () => {
    let click;
    const nombres = [];
    beforeEach(() => {
      nombres.length = 0;
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { nombres.push(this.download); });
    });
    afterEach(() => click.mockRestore());

    it('manda los ids de todas las filas filtradas en el orden actual y guarda el archivo', async () => {
      const filas = [
        ...Array.from({ length: 55 }, (_, i) => FILA(i + 1, { ingreso: '2026-12-01 10:00:00' })),
        FILA(56, SIN_GESTION), FILA(57, SIN_GESTION)
      ];
      reportesApi.prenecSalas.mockResolvedValue(RESP(filas));
      reportesApi.prenecSalasExcel.mockResolvedValue({
        data: new Blob(['x']),
        headers: { 'content-disposition': 'attachment; filename="salas-velacion-2026-12-01-a-2026-12-10.xlsx"' }
      });
      const w = factory();
      await flushPromises();
      await w.find('[data-testid="filtro-gestion"] select').setValue('con_visita');
      await w.find('[data-testid="orden-ser_querido"]').trigger('click');
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(reportesApi.prenecSalasExcel).toHaveBeenCalledWith({
        desde: '2026-12-01', hasta: '2026-12-10', ids: Array.from({ length: 55 }, (_, i) => i + 1)
      });
      expect(nombres).toEqual(['salas-velacion-2026-12-01-a-2026-12-10.xlsx']);
    });

    it('si falla muestra el mensaje del servidor y no descarga', async () => {
      reportesApi.prenecSalas.mockResolvedValue(RESP([FILA(1)]));
      reportesApi.prenecSalasExcel.mockRejectedValue({
        response: { data: new Blob([JSON.stringify({ message: 'Hay más de 2000 servicios en el rango; acórtalo' })], { type: 'application/json' }) }
      });
      const w = factory();
      await flushPromises();
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(useToastStore(pinia).error).toHaveBeenCalledWith('Hay más de 2000 servicios en el rango; acórtalo');
      expect(click).not.toHaveBeenCalled();
    });
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/components/reportes/__tests__/ReporteSalas.spec.js`
Expected: FAIL — no existe `@/components/reportes/ReporteSalas.vue`.

- [ ] **Step 3: Crear el componente**

Crear `src/components/reportes/ReporteSalas.vue`:

```vue
<script setup>
/**
 * ReporteSalas.vue — servicios que ingresaron a sala en el rango (spec 2026-12-10): si se
 * gestionaron, su destino final y las ventas que se les cuentan. Un solo pedido por rango;
 * filtros, orden, totales y páginas se hacen aquí (utils/reporteSalas). Tabla en pantallas
 * anchas y tarjetas en las angostas. El Excel lleva las filas filtradas en el orden actual.
 */
import { ref, computed, watch } from 'vue';
import { reportesApi } from '@/api/reportesApi';
import { useApiError } from '@/composables/useApiError';
import { useToastStore } from '@/stores/useToastStore';
import { fmtCOP, fmtFechaHora, fmtNumero } from '@/utils/format';
import { mensajeDeBlob, guardarArchivo } from '@/utils/descargas';
import {
  COLUMNAS, GESTIONES, DESTINOS, TODAS, SIN_DATO,
  etiquetaGestion, textoDestino, filtrar, ordenar, totales, sedesDe
} from '@/utils/reporteSalas';

import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import StatusPill from '@/components/common/StatusPill.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true }
});

const PAGINA = 50;
const OPC_GESTION = [{ value: TODAS, label: 'Todas' }, ...GESTIONES];
const OPC_DESTINO = [
  { value: TODAS, label: 'Todos' },
  ...DESTINOS.map((d) => ({ value: d, label: d })),
  { value: SIN_DATO, label: 'Sin dato' }
];
const OPC_ORDEN = COLUMNAS.map((c) => ({ value: c.id, label: c.label }));
const CLASE_GESTION = {
  con_visita: 'bg-green-100 text-green-800',
  atendido: 'bg-warning/15 text-text1',
  sin_gestion: 'bg-danger/10 text-danger'
};

const { extract } = useApiError();
const toast = useToastStore();

const datos = ref(null);      // respuesta del último rango pedido
const cargando = ref(false);
const error = ref(null);
const bajando = ref(false);
const sede = ref(TODAS);
const gestion = ref(TODAS);
const destino = ref(TODAS);
const columna = ref('ingreso');
const sentido = ref('desc');
const visibles = ref(PAGINA);
const viendo = ref(null);     // fila cuyo historial está abierto
let pedido = 0;               // solo se aplica la respuesta del último pedido

async function cargar() {
  const actual = ++pedido;
  datos.value = null;
  cargando.value = true;
  error.value = null;
  try {
    const r = (await reportesApi.prenecSalas({ desde: props.desde, hasta: props.hasta })).data;
    if (actual !== pedido) return;
    datos.value = r;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

// Al montarse y con cada cambio de rango. La sede vuelve a Todas: las sedes cambian con el rango.
watch(() => [props.desde, props.hasta], () => {
  sede.value = TODAS;
  cargar();
}, { immediate: true });

const filas = computed(() => datos.value?.filas || []);
const erpError = computed(() => !!datos.value?.erp_error);
const opcionesSede = computed(() => [{ value: TODAS, label: 'Todas' }, ...sedesDe(filas.value)]);
// Sin datos del ERP el filtro de destino se esconde y no se aplica.
const filtradas = computed(() => filtrar(filas.value, {
  sede: sede.value, gestion: gestion.value, destino: erpError.value ? TODAS : destino.value
}));
const ordenadas = computed(() => ordenar(filtradas.value, columna.value, sentido.value));
const mostradas = computed(() => ordenadas.value.slice(0, visibles.value));
const t = computed(() => totales(filtradas.value));
const kpis = computed(() => [
  { id: 'servicios',   label: 'Servicios',            valor: fmtNumero(t.value.servicios) },
  { id: 'con_visita',  label: 'Con visita',           valor: fmtNumero(t.value.con_visita) },
  { id: 'atendido',    label: 'Atendidos sin visita', valor: fmtNumero(t.value.atendido) },
  { id: 'sin_gestion', label: 'Sin gestión',          valor: fmtNumero(t.value.sin_gestion) },
  { id: 'porcentaje',  label: '% gestionado',         valor: t.value.porcentaje === null ? '—' : `${t.value.porcentaje}%` },
  {
    id: 'ventas', label: 'Ventas',
    valor: `${fmtNumero(t.value.ventas)} ${t.value.ventas === 1 ? 'venta' : 'ventas'} por ${fmtCOP(t.value.valor)}`
  }
]);

// Cambiar un filtro, el orden o el rango vuelve a las primeras 50 filas.
watch([sede, gestion, destino, columna, sentido, datos], () => { visibles.value = PAGINA; });

function ordenarPor(id) {
  if (columna.value === id) {
    sentido.value = sentido.value === 'asc' ? 'desc' : 'asc';
  } else {
    columna.value = id;
    sentido.value = 'asc';
  }
}
const invertir = () => { sentido.value = sentido.value === 'asc' ? 'desc' : 'asc'; };
const ariaSort = (id) => (columna.value !== id ? 'none' : (sentido.value === 'asc' ? 'ascending' : 'descending'));
const flecha = (id) => (columna.value !== id ? '' : (sentido.value === 'asc' ? '▲' : '▼'));

// El Excel usa el rango que se cargó, no el que esté escrito en los campos.
async function descargar() {
  const { desde, hasta } = datos.value;
  bajando.value = true;
  try {
    const r = await reportesApi.prenecSalasExcel({ desde, hasta, ids: ordenadas.value.map((f) => f.homenaje_sala_id) });
    if (r.data?.type?.includes('json')) {
      toast.error((await mensajeDeBlob(r.data)) || 'No se pudo descargar el Excel');
      return;
    }
    guardarArchivo(r, `salas-velacion-${desde}-a-${hasta}.xlsx`);
  } catch (e) {
    const data = e?.response?.data;
    const msg = data instanceof Blob ? await mensajeDeBlob(data) : null;
    toast.error(msg || extract(e));
  } finally {
    bajando.value = false;
  }
}
</script>

<template>
  <section>
    <p v-if="erpError" data-testid="salas-erp-aviso" role="status"
       class="mb-3 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">No se pudo leer el destino final del ERP; esa columna sale vacía.</p>

    <div class="flex flex-wrap items-end gap-3 mb-4">
      <BaseSelect v-model="sede" label="Sede" :options="opcionesSede" data-testid="filtro-sede" class="w-48" />
      <BaseSelect v-model="gestion" label="Gestión" :options="OPC_GESTION" data-testid="filtro-gestion" class="w-52" />
      <BaseSelect v-if="!erpError" v-model="destino" label="Destino final" :options="OPC_DESTINO"
                  data-testid="filtro-destino" class="w-48" />
      <BaseButton variant="secondary" size="sm" class="ml-auto" data-testid="btn-excel"
                  :loading="bajando" :disabled="!ordenadas.length" @click="descargar">Descargar Excel</BaseButton>
    </div>

    <dl v-if="datos" data-testid="salas-totales" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-4">
      <div v-for="k in kpis" :key="k.id" class="rounded-sv border border-text3/15 bg-white px-3 py-2">
        <dt class="text-xs text-text3">{{ k.label }}</dt>
        <dd :data-testid="`total-${k.id}`" class="text-base font-semibold text-text1">{{ k.valor }}</dd>
      </div>
    </dl>

    <p v-if="cargando" data-testid="salas-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="datos && !filas.length" data-testid="salas-vacio" class="text-sm text-text3">No hay servicios en sala en este rango</p>
    <p v-else-if="datos && !ordenadas.length" data-testid="salas-sin-coincidencias" class="text-sm text-text3">Ningún servicio coincide con los filtros</p>

    <template v-if="mostradas.length">
      <div class="md:hidden flex items-end gap-2 mb-2">
        <BaseSelect v-model="columna" label="Ordenar por" :options="OPC_ORDEN" data-testid="orden-columna" class="flex-1" />
        <BaseButton variant="secondary" size="sm" data-testid="orden-sentido" @click="invertir">{{ sentido === 'asc' ? 'Ascendente' : 'Descendente' }}</BaseButton>
      </div>

      <div class="hidden md:block overflow-x-auto rounded-sv border border-text3/15 bg-white">
        <table data-testid="salas-tabla" class="w-full min-w-[80rem] text-sm">
          <thead>
            <tr class="text-left text-xs font-semibold uppercase tracking-wide text-text3">
              <th v-for="c in COLUMNAS" :key="c.id" scope="col" :aria-sort="ariaSort(c.id)" class="px-3 py-2 whitespace-nowrap">
                <button type="button" :data-testid="`orden-${c.id}`"
                        class="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text1"
                        :class="columna === c.id ? 'text-text1' : ''" @click="ordenarPor(c.id)">
                  {{ c.label }}<span aria-hidden="true">{{ flecha(c.id) }}</span>
                </button>
              </th>
              <th scope="col" class="px-3 py-2"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-text3/10">
            <tr v-for="f in mostradas" :key="f.homenaje_sala_id" :data-testid="`fila-sala-${f.homenaje_sala_id}`" class="align-top">
              <td class="px-3 py-2 whitespace-nowrap text-text3">{{ fmtFechaHora(f.ingreso) }}</td>
              <td class="px-3 py-2">{{ f.sede?.nombre || '—' }}</td>
              <td class="px-3 py-2">{{ f.sala || '—' }}</td>
              <td class="px-3 py-2 font-semibold text-text1">{{ f.ser_querido || '—' }}</td>
              <td class="px-3 py-2">{{ f.contrato || '—' }}</td>
              <td class="px-3 py-2" data-testid="destino">{{ textoDestino(f.destino_final) || '—' }}</td>
              <td class="px-3 py-2">
                <span data-testid="gestion" class="inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
                      :class="CLASE_GESTION[f.gestion]">{{ etiquetaGestion(f.gestion) }}</span>
              </td>
              <td class="px-3 py-2" data-testid="visitas">{{ f.visitas }}</td>
              <td class="px-3 py-2" data-testid="asesores">{{ f.asesores.join(', ') || '—' }}</td>
              <td class="px-3 py-2">{{ f.ultimo_resultado || '—' }}</td>
              <td class="px-3 py-2">
                <StatusPill v-if="f.estado?.nombre" :label="f.estado.nombre" :color-hex="f.estado.color || undefined" />
                <span v-else>—</span>
              </td>
              <td class="px-3 py-2 whitespace-nowrap" data-testid="ventas">
                {{ f.ventas.total ? fmtCOP(f.ventas.total) : '—' }}
                <div v-if="f.ventas.cantidad > 1" class="text-xs text-text3">{{ f.ventas.cantidad }} ventas</div>
              </td>
              <td class="px-3 py-2">
                <BaseButton v-if="f.cliente?.ver_gestiones" variant="secondary" size="sm"
                            :data-testid="`btn-gestiones-${f.homenaje_sala_id}`" @click="viendo = f">Ver gestiones</BaseButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="md:hidden divide-y divide-text3/10 rounded-sv border border-text3/15 bg-white">
        <li v-for="f in mostradas" :key="f.homenaje_sala_id" :data-testid="`tarjeta-sala-${f.homenaje_sala_id}`"
            class="px-3 py-3 text-sm space-y-1">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-semibold text-text1">{{ f.ser_querido || '—' }}</div>
              <div class="text-xs text-text3">{{ fmtFechaHora(f.ingreso) }} · {{ [f.sede?.nombre, f.sala].filter(Boolean).join(' · ') || '—' }}</div>
            </div>
            <span class="inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
                  :class="CLASE_GESTION[f.gestion]">{{ etiquetaGestion(f.gestion) }}</span>
          </div>
          <div class="text-text2"><span class="text-text3">Contrato: </span>{{ f.contrato || '—' }}</div>
          <div class="text-text2"><span class="text-text3">Destino final: </span>{{ textoDestino(f.destino_final) || '—' }}</div>
          <div class="text-text2"><span class="text-text3">Visitas: </span>{{ f.visitas }} · {{ f.asesores.join(', ') || 'Sin asesor' }}</div>
          <div class="text-text2"><span class="text-text3">Último resultado: </span>{{ f.ultimo_resultado || '—' }}</div>
          <div class="flex flex-wrap items-center gap-2">
            <StatusPill v-if="f.estado?.nombre" :label="f.estado.nombre" :color-hex="f.estado.color || undefined" />
            <span class="text-text2"><span class="text-text3">Ventas: </span>{{ f.ventas.total ? fmtCOP(f.ventas.total) : '—' }}<template v-if="f.ventas.cantidad > 1"> ({{ f.ventas.cantidad }})</template></span>
          </div>
          <BaseButton v-if="f.cliente?.ver_gestiones" variant="secondary" size="sm" @click="viendo = f">Ver gestiones</BaseButton>
        </li>
      </ul>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-text3">
        <span data-testid="salas-mostrando">Mostrando {{ fmtNumero(mostradas.length) }} de {{ fmtNumero(ordenadas.length) }} servicios</span>
        <BaseButton v-if="mostradas.length < ordenadas.length" variant="ghost" size="sm" data-testid="btn-ver-mas"
                    @click="visibles += PAGINA">Ver más</BaseButton>
      </div>
    </template>

    <div v-if="error" data-testid="salas-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="salas-reintentar" :loading="cargando" @click="cargar">Reintentar</BaseButton>
    </div>

    <GestionesClienteModal :open="!!viendo" :prosp-id="viendo?.cliente?.prosp_id ?? null"
                           :cliente="viendo?.cliente?.nombre || ''" @close="viendo = null" />
  </section>
</template>
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/reportes/__tests__/ReporteSalas.spec.js`
Expected: PASS, todas.

- [ ] **Step 5: Commit**

```bash
git add src/components/reportes/ReporteSalas.vue src/components/reportes/__tests__/ReporteSalas.spec.js
git commit -m "feat(crm): reporte de salas de velación con filtros, orden por columnas, totales y Excel

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 6: GenFlow — pestaña "Salas de velación" y límite de 92 días

**Files:**
- Modify: `src/views/prenecesidad/ReportesPrenec.vue`
- Test: `src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`

**Interfaces:**
- Consumes: `<ReporteSalas :desde :hasta />` (Tarea 5).
- Produces: la pestaña `salas` con `data-testid="tab-salas"`.

- [ ] **Step 1: Escribir las pruebas**

En `src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`:

1. Después del `vi.mock` de `ReporteDescartados.vue`, agregar:

```js
vi.mock('@/components/reportes/ReporteSalas.vue', () => ({
  default: { name: 'ReporteSalas', props: ['desde', 'hasta'], template: '<div data-testid="rep-salas">{{ desde }}|{{ hasta }}</div>' }
}));
```

2. Dentro del `describe('ReportesPrenec', …)`, al final, agregar:

```js
  it('la pestaña Salas de velación monta solo ese reporte, con el mismo rango', async () => {
    const w = mount(ReportesPrenec);
    expect(w.find('[data-testid="tab-salas"]').text()).toBe('Salas de velación');
    await w.find('[data-testid="tab-salas"]').trigger('click');
    expect(hay(w, 'rep-nuevos')).toBe(false);
    expect(hay(w, 'rep-descartados')).toBe(false);
    expect(w.find('[data-testid="rep-salas"]').text()).toBe('2026-12-09|2026-12-09');
    expect(w.find('[data-testid="tab-salas"]').attributes('aria-selected')).toBe('true');
  });

  it('en Salas de velación un rango de 93 días avisa y no monta el reporte; uno de 92 sí', async () => {
    const w = mount(ReportesPrenec);
    await w.find('[data-testid="tab-salas"]').trigger('click');
    await w.find('[data-testid="rango-desde"] input').setValue('2026-09-08');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('En Salas de velación el rango no puede pasar de 92 días');
    expect(hay(w, 'rep-salas')).toBe(false);
    await w.find('[data-testid="rango-desde"] input').setValue('2026-09-09');
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-salas"]').text()).toBe('2026-09-09|2026-12-09');
  });

  it('el mismo rango de 93 días sirve en Clientes nuevos', async () => {
    const w = mount(ReportesPrenec);
    await w.find('[data-testid="rango-desde"] input').setValue('2026-09-08');
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe('2026-09-08|2026-12-09');
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`
Expected: FAIL — no existe `tab-salas`.

- [ ] **Step 3: Cambiar la vista**

En `src/views/prenecesidad/ReportesPrenec.vue`:

1. En el comentario de arriba, cambiar `clientes nuevos y descartados de un rango.` por `clientes nuevos, descartados y salas de velación (spec 2026-12-10) de un rango.`

2. Después de `import ReporteDescartados from '@/components/reportes/ReporteDescartados.vue';` agregar:

```js
import ReporteSalas from '@/components/reportes/ReporteSalas.vue';
```

3. Reemplazar `PESTANAS` por:

```js
const PESTANAS = [
  { id: 'nuevos',      label: 'Clientes nuevos' },
  { id: 'descartados', label: 'Descartados' },
  { id: 'salas',       label: 'Salas de velación' }
];
```

4. Reemplazar las líneas

```js
// Mismo límite que el backend: 366 días contando los dos extremos.
const MAX_DIAS = 366;
```

por:

```js
// Mismos límites que el backend, contando los dos extremos: 366 días; en Salas de velación, 92.
const MAX_DIAS = 366;
const MAX_DIAS_SALAS = 92;
```

5. En `aviso`, reemplazar la línea `if (dias > MAX_DIAS) return \`El rango no puede pasar de ${MAX_DIAS} días\`;` por:

```js
  if (tab.value === 'salas' && dias > MAX_DIAS_SALAS) return `En Salas de velación el rango no puede pasar de ${MAX_DIAS_SALAS} días`;
  if (dias > MAX_DIAS) return `El rango no puede pasar de ${MAX_DIAS} días`;
```

6. En el template, reemplazar

```html
      <ReporteNuevos v-if="tab === 'nuevos'" :desde="desde" :hasta="hasta" />
      <ReporteDescartados v-else :desde="desde" :hasta="hasta" />
```

por:

```html
      <ReporteNuevos v-if="tab === 'nuevos'" :desde="desde" :hasta="hasta" />
      <ReporteDescartados v-else-if="tab === 'descartados'" :desde="desde" :hasta="hasta" />
      <ReporteSalas v-else :desde="desde" :hasta="hasta" />
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`
Expected: PASS, todas.

- [ ] **Step 5: Correr toda la suite de GenFlow y el build**

Run: `npx vitest run 2>&1 | grep -E "Test Files|Tests " | tail -2`
Expected: todos los archivos y pruebas pasan.

Run: `npm run build 2>&1 | tail -3`
Expected: el build termina sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/views/prenecesidad/ReportesPrenec.vue src/views/prenecesidad/__tests__/ReportesPrenec.spec.js
git commit -m "feat(crm): pestaña Salas de velación en Reportes de Prenecesidad, con rango de hasta 92 días

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```
