# Motivo de no compra y día de pago — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Al descartar un cliente de Prenecesidad se anota el motivo de no compra, y al cerrar la venta, el día del mes en que el cliente paga. Los dos datos se ven en la ficha; el día también se corrige desde ella.

**Architecture:** La migración 033 agrega tres columnas:
- `gest_motivo_no_compra`, en la gestión, que es la historia;
- `prosp_motivo_no_compra`, en el cliente, que es el motivo actual;
- `prosp_dia_pago`, en el cliente.

En el backend, un servicio pequeño (`motivoNoCompra.service`) decide dentro de la transacción de `gestiones.crear` si el motivo aplica. Lo usan las gestiones normales y las de Salas. `ventas.registrarAlCerrar` exige y guarda el día. `prospectos.service` permite editar el día y no deja crear un cliente de Prenecesidad ya descartado. En GenFlow:
- "Registrar gestión" pide los dos campos;
- la ficha y el historial los muestran;
- "Editar datos comerciales" corrige el día;
- "Nuevo cliente" deja de ofrecer "Descartado" en Prenecesidad.

**Tech Stack:**
- Backend: Express 4, Sequelize 6, Joi 18, Jest.
- GenFlow: Vue 3 `<script setup>`, Pinia, Vitest (happy-dom), @vue/test-utils, @pinia/testing.

**Spec:** `docs/superpowers/specs/2026-12-03-motivo-no-compra-dia-pago-design.md` (commits 4182fdf y d4c9708).

## Global Constraints

- **Carpetas de trabajo**, ambas en la rama `feat/motivo-no-compra-dia-pago`:
  - Backend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-no-compra`
  - GenFlow: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-no-compra`
  - No se toca `main`, no se hace push y no se cambia de rama.
- **Nunca se toca la base compartida.** No se arranca `server.js`, no se corre `sequelize.sync`, no hay consultas a MySQL ni al ERP. Las pruebas simulan los modelos con `jest.mock`.
- **Motivos.** Se guardan estos códigos exactos, en este orden: `SITUACION_ECONOMICA`, `TRASLADO_RESTOS`, `COMPRA_EN_EL_MOMENTO`, `PROBLEMAS_FAMILIARES`, `OTRO`. Los nombres que se ven, en el mismo orden: "Situación económica", "Traslado de restos a otro cementerio", "Compra en el momento de realizar el proceso", "Problemas familiares", "Otro".
- **Cuándo se pide el motivo:** solo cuando el cliente es del área `PRENEC` (id 1 en GenFlow) y el estado nuevo tiene el código `DESCARTADO`. En producción ese estado es el 6 del grupo 1, Telemercadeo; el código ya se confirmó con una consulta.
- **Textos del backend** (`VALIDATION_ERROR`, HTTP 422):
  - "Escoge el motivo de no compra. Si no ves ese campo, recarga GenFlow"
  - "Con «Otro», escribe el motivo en el comentario"
  - "El motivo de no compra solo se registra al descartar un cliente de Prenecesidad"
  - "Escoge el día de pago. Si no ves ese campo, recarga GenFlow"
  - "Un cliente nuevo no puede quedar descartado: créalo y descártalo con una gestión para anotar el motivo"
- **Textos de GenFlow:**
  - Etiquetas: "Motivo de no compra", "Día de pago de cada mes", "Día de pago (cada mes)", "Día de pago" (fila de la ficha).
  - Avisos: "Escoge el motivo de no compra", "Escribe el motivo en el comentario", "Escoge el día de pago".
  - Valores mostrados: "Motivo: …" (ficha), "Motivo de no compra: …" (historial), "15 de cada mes".
- **Día de pago:** un entero de 1 a 31. Es obligatorio al cerrar la venta. En la edición puede quedar vacío (`null`).
- **Commits:** en español. Cada uno termina con la línea `Co-Authored-By` del modelo que lo escribe, con su propio nombre (por ejemplo `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`).
- **Suites que ya fallan en el backend antes de este trabajo:** `test/grupoIndivII`, `tests/invitacion.service`, `src/masajes/__tests__/adapters`, `adapters.n8n`, `tests/afiliadoEmpresaAccess`. A veces fallan también, sin relación con este trabajo: strictRateLimit, jornadaObligatoria.routes, eventosMulti.routes, usuariosAd.routes. Ninguna otra puede fallar.

---

## Task 1: Backend — migración 033, modelos, constantes y validación

**Files:**
- Create: `src/sv/migrations/033_motivo_no_compra_dia_pago.sql`
- Create: `src/sv/utils/motivosNoCompra.js`
- Modify: `src/sv/models/Gestion.js`
- Modify: `src/sv/models/Prospecto.js`
- Modify: `src/sv/validations/comunes.js`
- Modify: `src/sv/validations/crm.validation.js`
- Modify: `src/sv/validations/salas.validation.js`
- Modify: `src/sv/validations/ventas.validation.js`
- Test: `tests/motivoNoCompraDiaPago.datos.test.js`

Todas las rutas son relativas a la carpeta del backend.

**Interfaces:**
- Produces:
  - `src/sv/utils/motivosNoCompra.js` exporta `MOTIVOS_NO_COMPRA` (array con los 5 códigos), `MOTIVO_OTRO = 'OTRO'` y `ESTADO_DESCARTADO = 'DESCARTADO'`.
  - `src/sv/validations/comunes.js` exporta además `diaDelMes` (Joi, entero de 1 a 31) y `motivoNoCompra` (Joi: uno de los códigos, o `null`).
  - Campos validados:
    - `gestiones.create` y `salas.visita` aceptan `gest_motivo_no_compra`.
    - `ventas.venta` acepta `dia_pago`, opcional en Joi.
    - `prospectos.update` acepta `prosp_dia_pago` (1 a 31 o `null`).
  - Modelos:
    - `SvGestion.gest_motivo_no_compra`: `STRING(30)`.
    - `SvProspecto.prosp_motivo_no_compra`: `STRING(30)`.
    - `SvProspecto.prosp_dia_pago`: `TINYINT.UNSIGNED`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `tests/motivoNoCompraDiaPago.datos.test.js`:

```js
/**
 * Motivo de no compra y día de pago (spec 2026-12-03): migración 033, modelos,
 * constantes y validación. No toca la base.
 */
const fs = require('fs');
const path = require('path');
const { DataTypes } = require('sequelize');
const crm = require('../src/sv/validations/crm.validation');
const salas = require('../src/sv/validations/salas.validation');
const ventas = require('../src/sv/validations/ventas.validation');
const { MOTIVOS_NO_COMPRA, MOTIVO_OTRO, ESTADO_DESCARTADO } = require('../src/sv/utils/motivosNoCompra');

const valor = (schema, body) => schema.validate(body, { abortEarly: false, stripUnknown: true });
const ITEM = { prod_id: 1, cantidad: 1, precio_unitario: 8770000 };
const CLAVE = 'abcdefgh-1';

function atributos(factory) {
  let attrs = null;
  const modelo = { belongsTo: jest.fn(), hasMany: jest.fn(), hasOne: jest.fn(), beforeUpdate: jest.fn(), beforeDestroy: jest.fn() };
  factory({ define: (_n, a) => { attrs = a; return modelo; } }, DataTypes);
  return attrs;
}

describe('constantes', () => {
  test('los cinco motivos del spec, con Otro al final, y el código del estado Descartado', () => {
    expect(MOTIVOS_NO_COMPRA).toEqual(['SITUACION_ECONOMICA', 'TRASLADO_RESTOS', 'COMPRA_EN_EL_MOMENTO', 'PROBLEMAS_FAMILIARES', 'OTRO']);
    expect(MOTIVO_OTRO).toBe('OTRO');
    expect(ESTADO_DESCARTADO).toBe('DESCARTADO');
  });
});

describe('migración 033', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../src/sv/migrations/033_motivo_no_compra_dia_pago.sql'), 'utf8');

  test.each([
    ['sv_crm_gestiones', 'gest_motivo_no_compra', 'VARCHAR(30) NULL'],
    ['sv_crm_prospectos', 'prosp_motivo_no_compra', 'VARCHAR(30) NULL'],
    ['sv_crm_prospectos', 'prosp_dia_pago', 'TINYINT UNSIGNED NULL']
  ])('agrega %s.%s solo si no existe', (tabla, columna, tipo) => {
    expect(sql).toContain(`AND TABLE_NAME = '${tabla}'`);
    expect(sql).toContain(`AND COLUMN_NAME = '${columna}'`);
    expect(sql).toContain(`'ALTER TABLE ${tabla} ADD COLUMN ${columna} ${tipo}'`);
  });

  test('cada columna se agrega con su sentencia preparada', () => {
    expect(sql.match(/PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;/g)).toHaveLength(3);
  });
});

describe('modelos', () => {
  test('SvGestion guarda el motivo como VARCHAR(30)', () => {
    expect(atributos(require('../src/sv/models/Gestion')).gest_motivo_no_compra.type.toString()).toBe('VARCHAR(30)');
  });

  test('SvProspecto guarda el motivo actual y el día de pago', () => {
    const attrs = atributos(require('../src/sv/models/Prospecto'));
    expect(attrs.prosp_motivo_no_compra.type.toString()).toBe('VARCHAR(30)');
    expect(attrs.prosp_dia_pago.type.toString()).toBe('TINYINT UNSIGNED');
  });
});

describe('validación', () => {
  test.each(MOTIVOS_NO_COMPRA)('la gestión y la visita en sala aceptan %s', (m) => {
    expect(valor(crm.gestiones.create, { gest_prosp_id: 5, gest_motivo_no_compra: m }).value.gest_motivo_no_compra).toBe(m);
    expect(valor(salas.visita, { gest_resultado_id: 3, gest_motivo_no_compra: m }).value.gest_motivo_no_compra).toBe(m);
  });

  test('sin motivo o con null siguen válidas', () => {
    expect(valor(crm.gestiones.create, { gest_prosp_id: 5 }).error).toBeUndefined();
    expect(valor(crm.gestiones.create, { gest_prosp_id: 5, gest_motivo_no_compra: null }).error).toBeUndefined();
    expect(valor(salas.visita, { gest_resultado_id: 3, gest_motivo_no_compra: null }).error).toBeUndefined();
  });

  test.each([['otro código', 'CARO'], ['vacío', ''], ['en minúsculas', 'otro'], ['número', 1]])('rechazan un motivo %s', (_n, m) => {
    const g = valor(crm.gestiones.create, { gest_prosp_id: 5, gest_motivo_no_compra: m });
    const s = valor(salas.visita, { gest_resultado_id: 3, gest_motivo_no_compra: m });
    expect(g.error.details.map((d) => d.path.join('.'))).toEqual(['gest_motivo_no_compra']);
    expect(s.error.details.map((d) => d.path.join('.'))).toEqual(['gest_motivo_no_compra']);
  });

  test.each([1, 15, 31])('la venta acepta el día %p', (dia) => {
    const { error, value } = valor(ventas.venta, { clave: CLAVE, items: [ITEM], dia_pago: dia });
    expect(error).toBeUndefined();
    expect(value.dia_pago).toBe(dia);
  });

  test('la venta sin día pasa la validación: lo exige registrarAlCerrar con su aviso', () => {
    expect(valor(ventas.venta, { clave: CLAVE, items: [ITEM] }).error).toBeUndefined();
  });

  test.each([[0], [32], [15.5], [null], ['quince']])('la venta rechaza el día %p', (dia) => {
    const { error } = valor(ventas.venta, { clave: CLAVE, items: [ITEM], dia_pago: dia });
    expect(error.details.map((d) => d.path.join('.'))).toEqual(['dia_pago']);
  });

  test('editar el cliente acepta el día de 1 a 31 o null', () => {
    expect(valor(crm.prospectos.update, { prosp_dia_pago: 15 }).value.prosp_dia_pago).toBe(15);
    expect(valor(crm.prospectos.update, { prosp_dia_pago: null }).value.prosp_dia_pago).toBeNull();
    for (const dia of [0, 32, 2.5, 'quince']) {
      expect(valor(crm.prospectos.update, { prosp_dia_pago: dia }).error).toBeDefined();
    }
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx jest tests/motivoNoCompraDiaPago.datos.test.js`
Expected: FAIL. Al cargar, falta `Cannot find module '../src/sv/utils/motivosNoCompra'`.

- [ ] **Step 3: Crear las constantes**

Crear `src/sv/utils/motivosNoCompra.js`:

```js
/**
 * sv/utils/motivosNoCompra.js — motivos de no compra al descartar un cliente de
 * Prenecesidad (spec 2026-12-03). Se guarda el código; los nombres que ve el asesor
 * están en GenFlow (src/utils/motivosNoCompra.js), en el mismo orden.
 */
const MOTIVO_OTRO = 'OTRO';

const MOTIVOS_NO_COMPRA = [
  'SITUACION_ECONOMICA',
  'TRASLADO_RESTOS',
  'COMPRA_EN_EL_MOMENTO',
  'PROBLEMAS_FAMILIARES',
  MOTIVO_OTRO
];

// Código del estado que pide el motivo (en producción, el 6 del grupo Telemercadeo).
const ESTADO_DESCARTADO = 'DESCARTADO';

module.exports = { MOTIVOS_NO_COMPRA, MOTIVO_OTRO, ESTADO_DESCARTADO };
```

- [ ] **Step 4: Crear la migración**

Crear `src/sv/migrations/033_motivo_no_compra_dia_pago.sql`:

```sql
-- =====================================================================
-- SerVentas CRM — Migración 033: motivo de no compra y día de pago
-- 1) sv_crm_gestiones.gest_motivo_no_compra: motivo que anotó la gestión que
--    descartó al cliente de Prenecesidad (código; los nombres están en GenFlow).
-- 2) sv_crm_prospectos.prosp_motivo_no_compra: motivo actual del cliente; vuelve
--    a NULL cuando una gestión lo pasa a otro estado.
-- 3) sv_crm_prospectos.prosp_dia_pago: día del mes (1 a 31) en que el cliente paga;
--    se fija al cerrar la venta y se corrige desde la ficha (spec 2026-12-03).
-- Las columnas van al final de cada tabla, que es la forma más liviana de agregarlas.
-- Idempotente. Debe correr ANTES de desplegar el backend que la usa: los modelos
-- leen las columnas en toda consulta, y server.js (sequelize.sync con alter: false)
-- no agrega columnas a tablas existentes.
-- =====================================================================
SET NAMES utf8mb4;

SET @ex = (SELECT COUNT(*) FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'sv_crm_gestiones'
              AND COLUMN_NAME = 'gest_motivo_no_compra');
SET @sql = IF(@ex = 0,
  'ALTER TABLE sv_crm_gestiones ADD COLUMN gest_motivo_no_compra VARCHAR(30) NULL',
  'SELECT "gest_motivo_no_compra ya existe" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ex = (SELECT COUNT(*) FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'sv_crm_prospectos'
              AND COLUMN_NAME = 'prosp_motivo_no_compra');
SET @sql = IF(@ex = 0,
  'ALTER TABLE sv_crm_prospectos ADD COLUMN prosp_motivo_no_compra VARCHAR(30) NULL',
  'SELECT "prosp_motivo_no_compra ya existe" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ex = (SELECT COUNT(*) FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'sv_crm_prospectos'
              AND COLUMN_NAME = 'prosp_dia_pago');
SET @sql = IF(@ex = 0,
  'ALTER TABLE sv_crm_prospectos ADD COLUMN prosp_dia_pago TINYINT UNSIGNED NULL',
  'SELECT "prosp_dia_pago ya existe" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Comprobación: deben salir las tres columnas.
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE()
   AND ((TABLE_NAME = 'sv_crm_gestiones' AND COLUMN_NAME = 'gest_motivo_no_compra')
     OR (TABLE_NAME = 'sv_crm_prospectos' AND COLUMN_NAME IN ('prosp_motivo_no_compra', 'prosp_dia_pago')));
```

- [ ] **Step 5: Agregar las columnas a los modelos**

En `src/sv/models/Gestion.js`, cambiar la última línea de atributos:

```js
    gest_homenaje_sala_id: { type: DataTypes.INTEGER }   // homenaje en sala de Homenajes360 (migración 023)
```

por:

```js
    gest_homenaje_sala_id: { type: DataTypes.INTEGER },  // homenaje en sala de Homenajes360 (migración 023)
    gest_motivo_no_compra: { type: DataTypes.STRING(30) } // código del motivo al descartar en Prenecesidad (migración 033)
```

En `src/sv/models/Prospecto.js`, cambiar:

```js
    prosp_orden_servicio:      { type: DataTypes.STRING(20) }   // orden de servicio del ERP Karingsoft (migración 032)
```

por:

```js
    prosp_orden_servicio:      { type: DataTypes.STRING(20) },  // orden de servicio del ERP Karingsoft (migración 032)
    prosp_motivo_no_compra:    { type: DataTypes.STRING(30) },  // motivo del descarte actual; null si no está descartado (migración 033)
    prosp_dia_pago:            { type: DataTypes.TINYINT.UNSIGNED } // día del mes en que paga, 1 a 31 (migración 033)
```

- [ ] **Step 6: Agregar las piezas Joi comunes**

Reemplazar todo `src/sv/validations/comunes.js` por:

```js
/** sv/validations/comunes.js — piezas Joi que comparten los schemas. */
const Joi = require('joi');

const { diaBogotaISO } = require('../utils/fechas');
const { MOTIVOS_NO_COMPRA } = require('../utils/motivosNoCompra');

/**
 * Día sin hora, como texto 'YYYY-MM-DD', para columnas DATEONLY. Joi.date() lo entrega como
 * medianoche UTC y Sequelize lo escribiría en la hora del servidor (Colombia): el día anterior.
 * Si llega con hora, es el día de Colombia.
 */
const diaISO = Joi.date().iso().custom((valor, { original }) =>
  (/T|\s/.test(String(original)) ? diaBogotaISO(valor) : valor.toISOString().slice(0, 10)));

// Día del mes en que el cliente paga (spec 2026-12-03).
const diaDelMes = Joi.number().integer().min(1).max(31);

// Motivo de no compra (spec 2026-12-03): uno de los códigos. Cuándo se pide lo decide
// motivoNoCompra.service.
const motivoNoCompra = Joi.string().valid(...MOTIVOS_NO_COMPRA).allow(null);

module.exports = { diaISO, diaDelMes, motivoNoCompra };
```

- [ ] **Step 7: Usarlas en los schemas**

En `src/sv/validations/crm.validation.js`:

1. Cambiar `const { diaISO } = require('./comunes');` por `const { diaISO, diaDelMes, motivoNoCompra } = require('./comunes');`.
2. En `gestiones.create`, debajo de `gest_comentario:      Joi.string().allow('', null),`, agregar:

```js
    gest_motivo_no_compra: motivoNoCompra,   // al descartar en Prenecesidad; ver motivoNoCompra.service
```

3. En `prospectos.update`, cambiar `prosp_orden_servicio:     ordenServicio` por:

```js
    prosp_orden_servicio:     ordenServicio,
    prosp_dia_pago:           diaDelMes.allow(null)   // día de pago de cada mes (spec 2026-12-03)
```

En `src/sv/validations/salas.validation.js`:

1. Cambiar `const { diaISO } = require('./comunes');` por `const { diaISO, motivoNoCompra } = require('./comunes');`.
2. En `visita`, debajo de `gest_comentario:      Joi.string().allow('', null),`, agregar:

```js
  gest_motivo_no_compra: motivoNoCompra,   // al descartar en Prenecesidad; ver motivoNoCompra.service
```

En `src/sv/validations/ventas.validation.js`:

1. Debajo de `const Joi = require('joi');`, agregar `const { diaDelMes } = require('./comunes');`.
2. Cambiar `venta:    Joi.object({ clave, items }),` por:

```js
  // dia_pago: día del mes en que paga. Joi solo revisa el rango; registrarAlCerrar lo exige
  // con un aviso que GenFlow sí muestra (spec 2026-12-03).
  venta:    Joi.object({ clave, items, dia_pago: diaDelMes }),
```

- [ ] **Step 8: Correr la prueba y ver que pasa**

Run: `npx jest tests/motivoNoCompraDiaPago.datos.test.js tests/ventas.models.test.js tests/gestionesFirma.validation.test.js tests/prospectoOrdenServicio.datos.test.js tests/validacionesFecha.test.js`
Expected: PASS, todas.

- [ ] **Step 9: Commit**

```bash
git add src/sv/migrations/033_motivo_no_compra_dia_pago.sql src/sv/utils/motivosNoCompra.js src/sv/models/Gestion.js src/sv/models/Prospecto.js src/sv/validations/comunes.js src/sv/validations/crm.validation.js src/sv/validations/salas.validation.js src/sv/validations/ventas.validation.js tests/motivoNoCompraDiaPago.datos.test.js
git commit -m "feat(sv): migración 033, modelos y validación del motivo de no compra y el día de pago

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

En la última línea va tu propio nombre de modelo, como dice Global Constraints.

---

## Task 2: Backend — reglas del motivo en la gestión, también desde Salas

**Files:**
- Create: `src/sv/services/motivoNoCompra.service.js`
- Modify: `src/sv/services/gestiones.service.js`, en la función `crear`
- Modify: `src/sv/services/salas.service.js`, en la llamada a `gestiones.crear` dentro de `registrarVisita`
- Test: `tests/motivoNoCompra.service.test.js` (nuevo)
- Test: `tests/gestionesMotivo.service.test.js` (nuevo)
- Test: `tests/salas.service.test.js`, se le agrega un caso

**Interfaces:**
- Consumes (Task 1):
  - `ESTADO_DESCARTADO` y `MOTIVO_OTRO`, de `src/sv/utils/motivosNoCompra.js`.
  - El campo validado `gest_motivo_no_compra`.
  - Las columnas `gest_motivo_no_compra` y `prosp_motivo_no_compra`.
- Produces: `motivoDeLaGestion({ motivo, comentario, estadoNuevo, prospId, transaction }) → Promise<string|null>`.
  - Devuelve el código que se guarda, o `null`.
  - Si no se cumple la regla, lanza un `Error` con `code: 'VALIDATION_ERROR'`.
  - Solo consulta la base cuando la gestión descarta o trae un motivo.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `tests/motivoNoCompra.service.test.js`:

```js
/** Reglas del motivo de no compra (spec 2026-12-03). Modelos simulados: nunca toca la base. */
jest.mock('../src/sv/models', () => ({
  SvProspecto: { findByPk: jest.fn() },
  SvArea: { findByPk: jest.fn() }
}));

const M = require('../src/sv/models');
const { motivoDeLaGestion } = require('../src/sv/services/motivoNoCompra.service');
const { MOTIVOS_NO_COMPRA } = require('../src/sv/utils/motivosNoCompra');

const t = { commit: jest.fn(), rollback: jest.fn() };
const DESCARTADO = { estado_id: 6, estado_codigo: 'DESCARTADO', estado_es_final: 1, estado_es_ganado: 0 };
const INTERESADO = { estado_id: 3, estado_codigo: 'INTERESADO', estado_es_final: 0, estado_es_ganado: 0 };
const regla = (extra = {}) => motivoDeLaGestion({
  motivo: null, comentario: null, estadoNuevo: DESCARTADO, prospId: 900, transaction: t, ...extra
});
const error = (p) => p.then(() => null, (e) => e);
const SOLO_PRENEC = 'El motivo de no compra solo se registra al descartar un cliente de Prenecesidad';

beforeEach(() => {
  jest.resetAllMocks();
  M.SvProspecto.findByPk.mockResolvedValue({ prosp_id: 900, prosp_area_id: 1 });
  M.SvArea.findByPk.mockImplementation(async (id) => ({ area_codigo: id === 1 ? 'PRENEC' : 'SVC' }));
});

describe('al descartar un cliente de Prenecesidad', () => {
  test.each(MOTIVOS_NO_COMPRA.filter((m) => m !== 'OTRO'))('con %s devuelve el motivo', async (m) => {
    expect(await regla({ motivo: m })).toBe(m);
  });

  test('lee el cliente y su área dentro de la transacción', async () => {
    await regla({ motivo: 'TRASLADO_RESTOS' });
    expect(M.SvProspecto.findByPk).toHaveBeenCalledWith(900, { transaction: t });
    expect(M.SvArea.findByPk).toHaveBeenCalledWith(1, { attributes: ['area_codigo'], transaction: t });
  });

  test('sin motivo → VALIDATION_ERROR con el aviso de recargar', async () => {
    const e = await error(regla());
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe('Escoge el motivo de no compra. Si no ves ese campo, recarga GenFlow');
  });

  test('«Otro» con comentario pasa', async () => {
    expect(await regla({ motivo: 'OTRO', comentario: 'Se muda a otra ciudad' })).toBe('OTRO');
  });

  test.each([[null], [undefined], [''], ['   ']])('«Otro» con comentario %p → VALIDATION_ERROR', async (comentario) => {
    const e = await error(regla({ motivo: 'OTRO', comentario }));
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe('Con «Otro», escribe el motivo en el comentario');
  });
});

describe('cuando no aplica', () => {
  test('sin descartar y sin motivo devuelve null sin consultar la base', async () => {
    expect(await regla({ estadoNuevo: INTERESADO })).toBeNull();
    expect(await regla({ estadoNuevo: null })).toBeNull();
    expect(M.SvProspecto.findByPk).not.toHaveBeenCalled();
    expect(M.SvArea.findByPk).not.toHaveBeenCalled();
  });

  test.each([['a otro estado', INTERESADO], ['sin cambio de estado', null]])('un motivo %s se rechaza sin consultar la base', async (_n, estadoNuevo) => {
    const e = await error(regla({ estadoNuevo, motivo: 'SITUACION_ECONOMICA' }));
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe(SOLO_PRENEC);
    expect(M.SvProspecto.findByPk).not.toHaveBeenCalled();
  });

  test('descartar en otra área no pide motivo', async () => {
    M.SvProspecto.findByPk.mockResolvedValue({ prosp_id: 901, prosp_area_id: 4 });
    expect(await regla()).toBeNull();
  });

  test('descartar en otra área con motivo se rechaza', async () => {
    M.SvProspecto.findByPk.mockResolvedValue({ prosp_id: 901, prosp_area_id: 4 });
    const e = await error(regla({ motivo: 'OTRO', comentario: 'x' }));
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe(SOLO_PRENEC);
  });

  test('si el cliente no existe, no pide motivo ni consulta el área', async () => {
    M.SvProspecto.findByPk.mockResolvedValue(null);
    expect(await regla()).toBeNull();
    expect(M.SvArea.findByPk).not.toHaveBeenCalled();
  });
});
```

Crear `tests/gestionesMotivo.service.test.js`:

```js
/** gestiones.crear + motivo de no compra (spec 2026-12-03): la regla corre antes de crear la gestión. */
jest.mock('../src/utils/logger', () => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn() }));
jest.mock('../src/sv/services/recuperacionAuto.service', () => ({ intentarRecuperacion: jest.fn() }));
jest.mock('../src/sv/services/ventas.service', () => ({ registrarAlCerrar: jest.fn() }));
jest.mock('../src/sv/services/motivoNoCompra.service', () => ({ motivoDeLaGestion: jest.fn() }));
jest.mock('../src/sv/models', () => ({
  sequelize: { transaction: jest.fn() },
  SvGestion: { create: jest.fn(), findByPk: jest.fn() },
  SvProspecto: { findByPk: jest.fn(), update: jest.fn() },
  SvEstado: { findByPk: jest.fn() },
  SvResultado: {}, SvUsuario: {}
}));

const M = require('../src/sv/models');
const motivoNoCompra = require('../src/sv/services/motivoNoCompra.service');
const { crear } = require('../src/sv/services/gestiones.service');

const t = { commit: jest.fn(), rollback: jest.fn() };
const DESCARTADO = { estado_id: 6, estado_codigo: 'DESCARTADO', estado_es_final: 1, estado_es_ganado: 0 };
const INTERESADO = { estado_id: 3, estado_codigo: 'INTERESADO', estado_es_final: 0, estado_es_ganado: 0 };

beforeEach(() => {
  jest.resetAllMocks();
  M.sequelize.transaction.mockResolvedValue(t);
  M.SvGestion.create.mockResolvedValue({ gest_id: 77 });
  M.SvGestion.findByPk.mockResolvedValue({ gest_id: 77, dataValues: {} });
  M.SvProspecto.findByPk.mockResolvedValue({ prosp_id: 9, prosp_area_id: 1, prosp_prox_gestion_fecha: null });
  M.SvEstado.findByPk.mockImplementation(async (id) => (id === 6 ? DESCARTADO : INTERESADO));
  motivoNoCompra.motivoDeLaGestion.mockResolvedValue(null);
});

const creada = () => M.SvGestion.create.mock.calls[0][0];
const actualizado = () => M.SvProspecto.update.mock.calls[0]?.[0] ?? {};

test('pasa a la regla el motivo, el comentario, el estado nuevo y el cliente, en la transacción', async () => {
  await crear({ gest_prosp_id: 9, gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'OTRO', gest_comentario: 'Se va del país' }, 7);
  expect(motivoNoCompra.motivoDeLaGestion).toHaveBeenCalledWith({
    motivo: 'OTRO', comentario: 'Se va del país', estadoNuevo: DESCARTADO, prospId: 9, transaction: t
  });
  expect(M.SvEstado.findByPk).toHaveBeenCalledWith(6, { transaction: t });
});

test('la regla se consulta antes de crear la gestión', async () => {
  await crear({ gest_prosp_id: 9, gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'OTRO', gest_comentario: 'x' }, 7);
  expect(motivoNoCompra.motivoDeLaGestion.mock.invocationCallOrder[0])
    .toBeLessThan(M.SvGestion.create.mock.invocationCallOrder[0]);
});

test('el motivo queda en la gestión y en el cliente', async () => {
  motivoNoCompra.motivoDeLaGestion.mockResolvedValue('SITUACION_ECONOMICA');
  await crear({ gest_prosp_id: 9, gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'SITUACION_ECONOMICA' }, 7);
  expect(creada().gest_motivo_no_compra).toBe('SITUACION_ECONOMICA');
  expect(actualizado()).toMatchObject({ prosp_estado_id: 6, prosp_motivo_no_compra: 'SITUACION_ECONOMICA' });
  expect(t.commit).toHaveBeenCalledTimes(1);
});

test('pasar a otro estado borra el motivo del cliente', async () => {
  await crear({ gest_prosp_id: 9, gest_estado_nuevo_id: 3 }, 7);
  expect(creada().gest_motivo_no_compra).toBeNull();
  expect(actualizado()).toMatchObject({ prosp_estado_id: 3, prosp_motivo_no_compra: null });
});

test('sin cambio de estado no lee estados ni toca el motivo del cliente', async () => {
  await crear({ gest_prosp_id: 9, gest_prox_fecha: '2026-12-10' }, 7);
  expect(M.SvEstado.findByPk).not.toHaveBeenCalled();
  expect(motivoNoCompra.motivoDeLaGestion.mock.calls[0][0].estadoNuevo).toBeNull();
  expect(actualizado()).not.toHaveProperty('prosp_motivo_no_compra');
});

test('un motivo vacío llega a la regla como null', async () => {
  await crear({ gest_prosp_id: 9, gest_estado_nuevo_id: 3, gest_motivo_no_compra: '' }, 7);
  expect(motivoNoCompra.motivoDeLaGestion.mock.calls[0][0].motivo).toBeNull();
});

test('si la regla rechaza, no se crea la gestión y se revierte', async () => {
  const e = Object.assign(new Error('Escoge el motivo de no compra. Si no ves ese campo, recarga GenFlow'), { code: 'VALIDATION_ERROR' });
  motivoNoCompra.motivoDeLaGestion.mockRejectedValue(e);
  await expect(crear({ gest_prosp_id: 9, gest_estado_nuevo_id: 6 }, 7)).rejects.toBe(e);
  expect(M.SvGestion.create).not.toHaveBeenCalled();
  expect(M.SvProspecto.update).not.toHaveBeenCalled();
  expect(t.rollback).toHaveBeenCalledTimes(1);
  expect(t.commit).not.toHaveBeenCalled();
});
```

En `tests/salas.service.test.js`, dentro de `describe('registrarVisita', …)`, justo después del test `'crea la gestión con visita_sala, el homenaje y el asesor de la sesión'` y antes de `describe('cerrar el contrato', …)`, agregar:

```js
  test('pasa el motivo de no compra a la gestión', async () => {
    const gestiones = require('../src/sv/services/gestiones.service');
    M.SvEstado.findOne.mockResolvedValue({ estado_id: 6, estado_es_ganado: 0 });
    await salas.registrarVisita(57, ASESOR, { ...BODY, gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'PROBLEMAS_FAMILIARES' });
    expect(gestiones.crear.mock.calls[0][0]).toEqual(expect.objectContaining({
      gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'PROBLEMAS_FAMILIARES'
    }));
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/motivoNoCompra.service.test.js tests/gestionesMotivo.service.test.js tests/salas.service.test.js`
Expected: FAIL. Falta el módulo `motivoNoCompra.service`; `gestiones.crear` no lleva el motivo; Salas no lo pasa.

- [ ] **Step 3: Crear el servicio de la regla**

Crear `src/sv/services/motivoNoCompra.service.js`:

```js
/**
 * sv/services/motivoNoCompra.service.js — motivo de no compra (spec 2026-12-03).
 * Se pide solo al pasar un cliente de Prenecesidad al estado DESCARTADO, y con «Otro»
 * el comentario es obligatorio. Corre dentro de la transacción de la gestión: si la
 * regla no se cumple, no queda nada. Los errores llevan code y los responde svErrorHandler.
 */
const { SvProspecto, SvArea } = require('../models');
const { AREAS } = require('../config/constants');
const { ESTADO_DESCARTADO, MOTIVO_OTRO } = require('../utils/motivosNoCompra');

const invalida = (mensaje) => Object.assign(new Error(mensaje), { code: 'VALIDATION_ERROR' });

async function esDePrenec(prospId, transaction) {
  const prospecto = await SvProspecto.findByPk(prospId, { transaction });
  if (!prospecto) return false;
  const area = await SvArea.findByPk(prospecto.prosp_area_id, { attributes: ['area_codigo'], transaction });
  return area?.area_codigo === AREAS.PRENEC;
}

/**
 * Devuelve el motivo que se guarda en la gestión, o null si no aplica.
 * Solo consulta la base cuando la gestión descarta o trae un motivo.
 */
async function motivoDeLaGestion({ motivo, comentario, estadoNuevo, prospId, transaction }) {
  const descarta = estadoNuevo?.estado_codigo === ESTADO_DESCARTADO;
  if (!descarta && !motivo) return null;
  const aplica = descarta && await esDePrenec(prospId, transaction);
  if (!aplica) {
    if (motivo) throw invalida('El motivo de no compra solo se registra al descartar un cliente de Prenecesidad');
    return null;
  }
  if (!motivo) throw invalida('Escoge el motivo de no compra. Si no ves ese campo, recarga GenFlow');
  if (motivo === MOTIVO_OTRO && !String(comentario ?? '').trim()) {
    throw invalida('Con «Otro», escribe el motivo en el comentario');
  }
  return motivo;
}

module.exports = { motivoDeLaGestion };
```

- [ ] **Step 4: Usarlo en `gestiones.crear`**

En `src/sv/services/gestiones.service.js`:

1. Debajo de `const ventas = require('./ventas.service');`, agregar `const motivoNoCompra = require('./motivoNoCompra.service');`.
2. En `crear`, reemplazar desde `  try {` (la primera línea dentro de la función) hasta la llamada a `SvGestion.create` incluida:

```js
  try {
    gest = await SvGestion.create({
      gest_prosp_id:        payload.gest_prosp_id,
      gest_asesor_id:       asesorId, // siempre quien registra; el payload no decide el autor
      gest_resultado_id:    payload.gest_resultado_id || null,
      gest_estado_nuevo_id: payload.gest_estado_nuevo_id || null,
      gest_canal:           payload.gest_canal || 'llamada',
      gest_comentario:      payload.gest_comentario || null,
      gest_duracion_seg:    payload.gest_duracion_seg || null,
      gest_prox_fecha:      payload.gest_prox_fecha || null,
      gest_prox_hora:       payload.gest_prox_hora  || null,
      gest_ubicacion_lat:   payload.gest_ubicacion_lat || null,
      gest_ubicacion_lng:   payload.gest_ubicacion_lng || null,
      gest_homenaje_sala_id: payload.gest_homenaje_sala_id || null,
      gest_fecha_hora:      payload.gest_fecha_hora || new Date()
    }, { transaction: t });
```

por:

```js
  try {
    // El estado nuevo se lee antes de crear la gestión: decide si lleva motivo de no compra.
    const estadoNuevoAdvance = payload.gest_estado_nuevo_id
      ? await SvEstado.findByPk(payload.gest_estado_nuevo_id, { transaction: t })
      : null;
    // Motivo de no compra (spec 2026-12-03): solo al descartar en Prenecesidad. Si la regla
    // no se cumple, lanza VALIDATION_ERROR y la transacción se revierte.
    const motivo = await motivoNoCompra.motivoDeLaGestion({
      motivo: payload.gest_motivo_no_compra || null,
      comentario: payload.gest_comentario,
      estadoNuevo: estadoNuevoAdvance,
      prospId: payload.gest_prosp_id,
      transaction: t
    });

    gest = await SvGestion.create({
      gest_prosp_id:        payload.gest_prosp_id,
      gest_asesor_id:       asesorId, // siempre quien registra; el payload no decide el autor
      gest_resultado_id:    payload.gest_resultado_id || null,
      gest_estado_nuevo_id: payload.gest_estado_nuevo_id || null,
      gest_canal:           payload.gest_canal || 'llamada',
      gest_comentario:      payload.gest_comentario || null,
      gest_duracion_seg:    payload.gest_duracion_seg || null,
      gest_prox_fecha:      payload.gest_prox_fecha || null,
      gest_prox_hora:       payload.gest_prox_hora  || null,
      gest_ubicacion_lat:   payload.gest_ubicacion_lat || null,
      gest_ubicacion_lng:   payload.gest_ubicacion_lng || null,
      gest_homenaje_sala_id: payload.gest_homenaje_sala_id || null,
      gest_motivo_no_compra: motivo,
      gest_fecha_hora:      payload.gest_fecha_hora || new Date()
    }, { transaction: t });
```

3. Cambiar:

```js
    const prospUpdate = {};
    if (payload.gest_estado_nuevo_id) prospUpdate.prosp_estado_id = payload.gest_estado_nuevo_id;
```

por:

```js
    const prospUpdate = {};
    if (payload.gest_estado_nuevo_id) {
      prospUpdate.prosp_estado_id = payload.gest_estado_nuevo_id;
      // Motivo actual del cliente: el de este descarte, o ninguno si pasa a otro estado.
      prospUpdate.prosp_motivo_no_compra = motivo;
    }
```

4. Ahora el estado nuevo ya se leyó arriba. Cambiar:

```js
    let estadoNuevoAdvance = null;
    if (payload.gest_estado_nuevo_id) {
      estadoNuevoAdvance = await SvEstado.findByPk(payload.gest_estado_nuevo_id, { transaction: t });
      if (estadoNuevoAdvance?.estado_es_final) {
        const prospActual = await SvProspecto.findByPk(payload.gest_prosp_id, { transaction: t });
        const fechaFirma = require('../utils/fechas').diaBogotaISO(payload.gest_fecha_hora || new Date());
        const proxActual = require('../utils/fechas').aISO(prospActual?.prosp_prox_gestion_fecha);
        if (proxActual && proxActual > fechaFirma) {
          prospUpdate.prosp_prox_gestion_fecha = fechaFirma;
          prospUpdate.prosp_prox_gestion_hora  = null;
        }
      }
    }
```

por:

```js
    if (estadoNuevoAdvance?.estado_es_final) {
      const prospActual = await SvProspecto.findByPk(payload.gest_prosp_id, { transaction: t });
      const fechaFirma = require('../utils/fechas').diaBogotaISO(payload.gest_fecha_hora || new Date());
      const proxActual = require('../utils/fechas').aISO(prospActual?.prosp_prox_gestion_fecha);
      if (proxActual && proxActual > fechaFirma) {
        prospUpdate.prosp_prox_gestion_fecha = fechaFirma;
        prospUpdate.prosp_prox_gestion_hora  = null;
      }
    }
```

El resto de `crear` queda igual: venta, recuperación, commit y lectura final siguen usando `estadoNuevoAdvance`. Deja intacto el comentario que precede a ese bloque ("Si el cambio es a un estado FINAL…").

- [ ] **Step 5: Pasar el motivo desde Salas**

En `src/sv/services/salas.service.js`, en `registrarVisita`, dentro del objeto que se pasa a `gestiones.crear`, cambiar:

```js
    gest_prox_hora: body.gest_prox_hora || null,
    venta: body.venta
```

por:

```js
    gest_prox_hora: body.gest_prox_hora || null,
    gest_motivo_no_compra: body.gest_motivo_no_compra,
    venta: body.venta
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx jest tests/motivoNoCompra.service.test.js tests/gestionesMotivo.service.test.js tests/salas.service.test.js tests/gestiones.service.test.js tests/gestionesVenta.service.test.js tests/gestionesCitaPap.test.js tests/gestionesFirmaHoy.test.js tests/gestionesHomenaje.service.test.js tests/gestiones.routes.test.js tests/salas.routes.test.js`
Expected: PASS, todas.

- [ ] **Step 7: Commit**

```bash
git add src/sv/services/motivoNoCompra.service.js src/sv/services/gestiones.service.js src/sv/services/salas.service.js tests/motivoNoCompra.service.test.js tests/gestionesMotivo.service.test.js tests/salas.service.test.js
git commit -m "feat(sv): descartar en Prenecesidad exige el motivo de no compra y lo guarda en la gestión y el cliente

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 3: Backend — día de pago al cerrar y al editar; el cliente nuevo no nace descartado

**Files:**
- Modify: `src/sv/services/ventas.service.js`, en `registrarAlCerrar` y los imports
- Modify: `src/sv/services/prospectos.service.js`: imports, `CAMPOS_REGISTRADOS`, `crear`, `actualizar`
- Modify: `tests/ventas.service.test.js`
- Test: `tests/prospectosNoCompraDiaPago.service.test.js` (nuevo)

**Interfaces:**
- Consumes (Task 1):
  - `ESTADO_DESCARTADO`.
  - `venta.dia_pago`, validado de 1 a 31 cuando viene.
  - `prosp_dia_pago` en `prospectos.update` y en el modelo.
- Consumes, ya existentes:
  - `registrarCambios({ entidad, entidadId, usrId, campos, antes, despues, transaction })`, de `src/sv/services/cambiosDatos.service.js`. Escribe solo los campos que cambiaron.
  - `AREAS.PRENEC === 'PRENEC'`, de `src/sv/config/constants.js`.
- Produces:
  - `registrarAlCerrar` exige `venta.dia_pago`, lo guarda en `sv_crm_prospectos.prosp_dia_pago` y registra el cambio.
  - `prospectos.actualizar` acepta y registra `prosp_dia_pago`.
  - `prospectos.crear` rechaza `DESCARTADO` en PRENEC.

- [ ] **Step 1: Ajustar las pruebas de ventas y escribir las nuevas (fallan)**

En `tests/ventas.service.test.js`:

1. En el `jest.mock('../src/sv/models', …)`, debajo de la línea de `SvProspectoProducto`, agregar estas dos líneas. El `registrarCambios` real escribe en `SvCambioDato` solo si el valor cambió; por eso no se simula el servicio, sino el modelo.

```js
  SvProspecto: { update: jest.fn() },
  SvCambioDato: { bulkCreate: jest.fn() },
```

2. Cada venta válida lleva ahora el día. Agregar `dia_pago: 15` en tres lugares:
   - en `cerrar`, dentro de `describe('registrarAlCerrar')`: `venta: { clave: CLAVE, items: ITEMS, dia_pago: 15 }`;
   - en el test `'el precio ofrecido sale del interés; …'`: `venta: { clave: CLAVE, items: [...ITEMS, { prod_id: 12, cantidad: 1, precio_unitario: 900000, vi_precio_ofrecido: 5 }], dia_pago: 15 }`;
   - en el test `'el error es el mismo de registrarAlCerrar'`, en `describe('yaRegistrada')`: `venta: { clave: CLAVE, items: ITEMS, dia_pago: 15 }`.
3. Al final de `describe('registrarAlCerrar', …)`, antes de su `});`, agregar:

```js
  test('guarda el día de pago en el cliente y deja el cambio en el registro, en la transacción', async () => {
    await cerrar({ prospecto: { ...PROSPECTO, prosp_dia_pago: 5 } });
    expect(M.SvProspecto.update).toHaveBeenCalledWith({ prosp_dia_pago: 15 }, { where: { prosp_id: 900 }, transaction: t });
    expect(M.SvCambioDato.bulkCreate).toHaveBeenCalledWith([{
      cd_entidad: 'prospecto', cd_entidad_id: 900, cd_campo: 'prosp_dia_pago', cd_antes: '5', cd_despues: '15', cd_usr_id: 7
    }], { transaction: t });
  });

  test('el primer día también queda en el registro, a nombre de quien registra la venta', async () => {
    await cerrar({ usuarioId: 3 });
    expect(M.SvCambioDato.bulkCreate.mock.calls[0][0]).toEqual([
      expect.objectContaining({ cd_campo: 'prosp_dia_pago', cd_antes: null, cd_despues: '15', cd_usr_id: 3 })
    ]);
  });

  test('cerrar de nuevo con el mismo día no deja registro', async () => {
    await cerrar({ prospecto: { ...PROSPECTO, prosp_dia_pago: 15 } });
    expect(M.SvProspecto.update).toHaveBeenCalledTimes(1);
    expect(M.SvCambioDato.bulkCreate).not.toHaveBeenCalled();
  });

  test('sin día de pago → VALIDATION_ERROR con el aviso de recargar, y no guarda nada', async () => {
    const e = await error(cerrar({ venta: { clave: CLAVE, items: ITEMS } }));
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe('Escoge el día de pago. Si no ves ese campo, recarga GenFlow');
    expect(M.SvVenta.create).not.toHaveBeenCalled();
    expect(M.SvProspecto.update).not.toHaveBeenCalled();
  });

  test('si la venta no se guarda, el día tampoco', async () => {
    M.SvVenta.create.mockRejectedValue(new Error('db caída'));
    await error(cerrar());
    expect(M.SvProspecto.update).not.toHaveBeenCalled();
    expect(M.SvCambioDato.bulkCreate).not.toHaveBeenCalled();
  });
```

Crear `tests/prospectosNoCompraDiaPago.service.test.js`:

```js
/**
 * prospectos.service (spec 2026-12-03): en Prenecesidad un cliente no nace descartado,
 * y el día de pago se edita con registro de cambios. Modelos simulados: nunca toca la base.
 */
jest.mock('../src/sv/models', () => ({
  sequelize: { transaction: jest.fn() },
  SvProspecto: { create: jest.fn(), findByPk: jest.fn() },
  SvProspectoProducto: { create: jest.fn(), findAll: jest.fn(), destroy: jest.fn() },
  SvProducto: { findAll: jest.fn() },
  SvCambioDato: { bulkCreate: jest.fn() },
  SvEstado: { findByPk: jest.fn() },
  SvArea: { findByPk: jest.fn() },
  SvPunto: { findByPk: jest.fn() },
  SvFuente: { findByPk: jest.fn() },
  SvPersona: {}, SvUsuario: {}, SvLista: {}, SvGestion: {}, SvResultado: {}, SvEmpresa: {}
}));
jest.mock('../src/sv/services/ventas.service', () => ({ areaRegistraVentas: jest.fn() }));

const M = require('../src/sv/models');
const prospectos = require('../src/sv/services/prospectos.service');

const t = { commit: jest.fn(), rollback: jest.fn() };

beforeEach(() => {
  jest.resetAllMocks();
  M.sequelize.transaction.mockResolvedValue(t);
  M.SvProspecto.create.mockResolvedValue({ prosp_id: 900 });
  M.SvProspecto.findByPk.mockResolvedValue({ prosp_id: 900 });
  M.SvProspectoProducto.findAll.mockResolvedValue([]);
  M.SvProducto.findAll.mockResolvedValue([]);
  M.SvArea.findByPk.mockImplementation(async (id) => ({ area_codigo: id === 1 ? 'PRENEC' : 'SVC' }));
});

describe('crear', () => {
  const BASE = { prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 5, prosp_estado_id: 6 };
  const DESCARTADO = { estado_es_ganado: 0, estado_codigo: 'DESCARTADO' };

  test('en Prenecesidad un cliente no nace descartado: VALIDATION_ERROR y sin transacción', async () => {
    M.SvEstado.findByPk.mockResolvedValue(DESCARTADO);
    const e = await prospectos.crear(BASE, 7).catch((x) => x);
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe('Un cliente nuevo no puede quedar descartado: créalo y descártalo con una gestión para anotar el motivo');
    expect(M.SvEstado.findByPk).toHaveBeenCalledWith(6, { attributes: ['estado_es_ganado', 'estado_codigo'] });
    expect(M.SvArea.findByPk).toHaveBeenCalledWith(1, { attributes: ['area_codigo'] });
    expect(M.sequelize.transaction).not.toHaveBeenCalled();
    expect(M.SvProspecto.create).not.toHaveBeenCalled();
  });

  test('en otra área sí puede nacer descartado', async () => {
    M.SvEstado.findByPk.mockResolvedValue(DESCARTADO);
    await prospectos.crear({ ...BASE, prosp_area_id: 4, prosp_grupo_id: 4 }, 7);
    expect(M.SvProspecto.create).toHaveBeenCalledTimes(1);
  });

  test('los demás estados no consultan el área', async () => {
    M.SvEstado.findByPk.mockResolvedValue({ estado_es_ganado: 0, estado_codigo: 'NUEVO' });
    await prospectos.crear({ ...BASE, prosp_estado_id: 1 }, 7);
    expect(M.SvArea.findByPk).not.toHaveBeenCalled();
    expect(M.SvProspecto.create).toHaveBeenCalledTimes(1);
  });
});

describe('actualizar: día de pago', () => {
  let p;
  beforeEach(() => {
    p = { prosp_id: 900, prosp_prioridad: 3, prosp_dia_pago: null, update: jest.fn(async () => {}) };
    // Con lock: la lectura para escribir. Sin lock: obtenerCompleto al final.
    M.SvProspecto.findByPk.mockImplementation(async (id, opts) => (opts?.lock ? p : { prosp_id: id, completo: true }));
  });
  const filas = () => M.SvCambioDato.bulkCreate.mock.calls[0][0].map((f) => [f.cd_campo, f.cd_antes, f.cd_despues]);

  test('guarda el día y lo deja en el registro de cambios', async () => {
    await prospectos.actualizar(900, { prosp_dia_pago: 15 }, 10);
    expect(p.update).toHaveBeenCalledWith({ prosp_dia_pago: 15 }, { transaction: t });
    expect(filas()).toEqual([['prosp_dia_pago', null, '15']]);
  });

  test('vaciarlo lo deja en null y también se registra', async () => {
    p.prosp_dia_pago = 15;
    await prospectos.actualizar(900, { prosp_dia_pago: null }, 10);
    expect(p.update).toHaveBeenCalledWith({ prosp_dia_pago: null }, { transaction: t });
    expect(filas()).toEqual([['prosp_dia_pago', '15', null]]);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/ventas.service.test.js tests/prospectosNoCompraDiaPago.service.test.js`
Expected: FAIL. Las pruebas nuevas de día y de descarte fallan; las existentes de ventas siguen pasando.

- [ ] **Step 3: Exigir y guardar el día al cerrar**

En `src/sv/services/ventas.service.js`:

1. En el `require('../models')`, agregar `SvProspecto`:

```js
const {
  sequelize, SvVenta, SvVentaItem, SvVentaCambio, SvProducto, SvProspectoProducto, SvUsuario, SvProspecto
} = require('../models');
```

2. Debajo de `const { hoyBogotaISO } = require('../utils/fechas');`, agregar:

```js
const { registrarCambios } = require('./cambiosDatos.service');
```

3. Antes de `async function registrarAlCerrar(`, agregar:

```js
// El día de pago es del cliente (spec 2026-12-03): se guarda en el prospecto, y el cambio
// queda en el registro de cambios a nombre de quien registra la venta.
async function guardarDiaPago(prospecto, dia, usuarioId, transaction) {
  await SvProspecto.update({ prosp_dia_pago: dia }, { where: { prosp_id: prospecto.prosp_id }, transaction });
  await registrarCambios({
    entidad: 'prospecto', entidadId: prospecto.prosp_id, usrId: usuarioId, campos: ['prosp_dia_pago'],
    antes: { prosp_dia_pago: prospecto.prosp_dia_pago }, despues: { prosp_dia_pago: dia }, transaction
  });
}
```

4. En `registrarAlCerrar`, cambiar:

```js
  const { porId, total } = await validarItems(venta.items, prospecto.prosp_area_id, transaction);
```

por:

```js
  const { porId, total } = await validarItems(venta.items, prospecto.prosp_area_id, transaction);
  // GenFlow ya lo exige; este aviso es para quien tenga abierta una versión vieja.
  if (!venta.dia_pago) throw invalida('Escoge el día de pago. Si no ves ese campo, recarga GenFlow');
```

5. En la misma función, cambiar:

```js
  await SvVentaItem.bulkCreate(filasDe(v.venta_id, venta.items, ofrecido), { transaction });
  return v;
```

por:

```js
  await SvVentaItem.bulkCreate(filasDe(v.venta_id, venta.items, ofrecido), { transaction });
  await guardarDiaPago(prospecto, venta.dia_pago, usuarioId, transaction);
  return v;
```

- [ ] **Step 4: Editar el día y no crear clientes descartados**

En `src/sv/services/prospectos.service.js`:

1. En el `require('../models')`, agregar `SvArea`:

```js
const {
  sequelize, SvProspecto, SvProspectoProducto, SvProducto, SvPersona, SvUsuario, SvEstado,
  SvFuente, SvPunto, SvLista, SvGestion, SvResultado, SvEmpresa, SvArea
} = require('../models');
```

2. Debajo de `const { registrarCambios, textoProductos } = require('./cambiosDatos.service');`, agregar:

```js
const { AREAS } = require('../config/constants');
const { ESTADO_DESCARTADO } = require('../utils/motivosNoCompra');
```

3. Cambiar la constante:

```js
const CAMPOS_REGISTRADOS = ['prosp_prioridad', 'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id',
                            'prosp_orden_servicio'];
```

por:

```js
const CAMPOS_REGISTRADOS = ['prosp_prioridad', 'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id',
                            'prosp_orden_servicio', 'prosp_dia_pago'];
```

4. Antes de `async function crear(payload, asesorId) {`, agregar:

```js
async function areaEsPrenec(areaId) {
  const area = await SvArea.findByPk(areaId, { attributes: ['area_codigo'] });
  return area?.area_codigo === AREAS.PRENEC;
}
```

5. Al principio de `crear`, cambiar:

```js
  const estado = await SvEstado.findByPk(payload.prosp_estado_id, { attributes: ['estado_es_ganado'] });
  if (estado?.estado_es_ganado && await ventas.areaRegistraVentas(payload.prosp_area_id)) {
    const e = new Error('Un cliente nuevo no puede quedar cerrado: créalo y cierra el contrato con una gestión');
    e.code = 'VALIDATION_ERROR';
    throw e;
  }
```

por:

```js
  const estado = await SvEstado.findByPk(payload.prosp_estado_id, { attributes: ['estado_es_ganado', 'estado_codigo'] });
  if (estado?.estado_es_ganado && await ventas.areaRegistraVentas(payload.prosp_area_id)) {
    const e = new Error('Un cliente nuevo no puede quedar cerrado: créalo y cierra el contrato con una gestión');
    e.code = 'VALIDATION_ERROR';
    throw e;
  }
  // En Prenecesidad, descartar pide el motivo de no compra, que se anota con una gestión (spec 2026-12-03).
  if (estado?.estado_codigo === ESTADO_DESCARTADO && await areaEsPrenec(payload.prosp_area_id)) {
    const e = new Error('Un cliente nuevo no puede quedar descartado: créalo y descártalo con una gestión para anotar el motivo');
    e.code = 'VALIDATION_ERROR';
    throw e;
  }
```

6. En `actualizar`, cambiar:

```js
  const editables = ['prosp_prox_gestion_fecha', 'prosp_prox_gestion_hora', 'prosp_prioridad',
                     'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id',
                     'prosp_orden_servicio'];
```

por:

```js
  const editables = ['prosp_prox_gestion_fecha', 'prosp_prox_gestion_hora', 'prosp_prioridad',
                     'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id',
                     'prosp_orden_servicio', 'prosp_dia_pago'];
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx jest tests/ventas.service.test.js tests/prospectosNoCompraDiaPago.service.test.js tests/prospectosActualizar.service.test.js tests/prospectosProductos.service.test.js tests/prospectoOrdenServicio.datos.test.js tests/ventas.routes.test.js tests/gestionesVenta.service.test.js tests/salas.service.test.js`
Expected: PASS, todas.

- [ ] **Step 6: Suite completa del backend**

Run: `npx jest 2>&1 | tail -40`
Expected: solo fallan las suites listadas en Global Constraints. Si falla cualquier otra, se arregla antes del commit.

- [ ] **Step 7: Commit**

```bash
git add src/sv/services/ventas.service.js src/sv/services/prospectos.service.js tests/ventas.service.test.js tests/prospectosNoCompraDiaPago.service.test.js
git commit -m "feat(sv): el cierre de venta guarda el día de pago del cliente y un cliente nuevo no nace descartado

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 4: GenFlow — motivo de no compra en "Registrar gestión"

Todas las rutas son relativas a la carpeta de GenFlow.

**Files:**
- Create: `src/utils/motivosNoCompra.js`
- Create: `src/utils/__tests__/motivosNoCompra.spec.js`
- Modify: `src/components/crm/RegistrarGestion.vue`
- Create: `src/components/crm/__tests__/RegistrarGestion.motivo.spec.js`

**Interfaces:**
- Consumes: el backend de las Tasks 1 y 2 acepta `gest_motivo_no_compra` en `POST /gestiones` y en la visita de Salas.
- Produces: `src/utils/motivosNoCompra.js` exporta:
  - `MOTIVOS_NO_COMPRA`: `[{ codigo, nombre }]`, cinco, en el orden de Global Constraints;
  - `MOTIVO_OTRO = 'OTRO'`;
  - `ESTADO_DESCARTADO = 'DESCARTADO'`;
  - `nombreMotivoNoCompra(codigo) → string`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `src/utils/__tests__/motivosNoCompra.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import { MOTIVOS_NO_COMPRA, MOTIVO_OTRO, ESTADO_DESCARTADO, nombreMotivoNoCompra } from '@/utils/motivosNoCompra';

describe('motivosNoCompra', () => {
  it('son los cinco del backend, en orden, con Otro al final', () => {
    expect(MOTIVOS_NO_COMPRA.map((m) => m.codigo)).toEqual([
      'SITUACION_ECONOMICA', 'TRASLADO_RESTOS', 'COMPRA_EN_EL_MOMENTO', 'PROBLEMAS_FAMILIARES', 'OTRO'
    ]);
    expect(MOTIVO_OTRO).toBe('OTRO');
    expect(ESTADO_DESCARTADO).toBe('DESCARTADO');
  });

  it('da el nombre de cada código', () => {
    expect(MOTIVOS_NO_COMPRA.map((m) => nombreMotivoNoCompra(m.codigo))).toEqual([
      'Situación económica', 'Traslado de restos a otro cementerio',
      'Compra en el momento de realizar el proceso', 'Problemas familiares', 'Otro'
    ]);
  });

  it('un código desconocido se muestra tal cual, y sin código no hay nombre', () => {
    expect(nombreMotivoNoCompra('NUEVO_MOTIVO')).toBe('NUEVO_MOTIVO');
    expect(nombreMotivoNoCompra(null)).toBe('');
  });
});
```

Crear `src/components/crm/__tests__/RegistrarGestion.motivo.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { registrarVisita: vi.fn() } }));
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { actualizarProductos: vi.fn() } }));
vi.mock('@/api/ventasApi', () => ({ ventasApi: { deProspecto: vi.fn(async () => ({ data: [] })) } }));

import { salasApi } from '@/api/salasApi';
import { useConfigStore } from '@/stores/useConfigStore';
import { useGestionesStore } from '@/stores/useGestionesStore';
import { useToastStore } from '@/stores/useToastStore';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';

const ESTADOS = [
  { estado_id: 3, estado_grupo_id: 1, estado_activo: 1, estado_orden: 3, estado_codigo: 'INTERESADO', estado_nombre: 'Interesado', estado_es_ganado: 0 },
  { estado_id: 6, estado_grupo_id: 1, estado_activo: 1, estado_orden: 6, estado_codigo: 'DESCARTADO', estado_nombre: 'Descartado', estado_es_ganado: 0 },
  { estado_id: 46, estado_grupo_id: 4, estado_activo: 1, estado_orden: 6, estado_codigo: 'DESCARTADO', estado_nombre: 'Descartado', estado_es_ganado: 0 }
];
const RESULTADOS = [
  { resultado_id: 4, resultado_codigo: 'NO_INTERESADO', resultado_grupo_id: 1, resultado_activo: 1, resultado_orden: 4, resultado_nombre: 'No interesado' },
  { resultado_id: 44, resultado_codigo: 'NO_INTERESADO', resultado_grupo_id: 4, resultado_activo: 1, resultado_orden: 4, resultado_nombre: 'No interesado' }
];
const PRENEC = {
  prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, productos: [],
  persona: { persona_nombre: 'Marta', persona_telefono_principal: '3001234567' }
};
const SVC = { ...PRENEC, prosp_id: 901, prosp_area_id: 4, prosp_grupo_id: 4 };

async function abrir(props = {}) {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useConfigStore(pinia).actual = { productos: [], estados: ESTADOS, resultados: RESULTADOS };
  const w = mount(RegistrarGestion, {
    props: { open: false, prospecto: PRENEC, ...props },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  await w.setProps({ open: true });
  return { w, gestiones: useGestionesStore(pinia), toast: useToastStore(pinia) };
}
// Selects sin data-testid: canal (fuera de sala), resultado y estado.
const selects = (w) => w.findAll('select').filter((s) => !s.attributes('data-testid'));
async function descartar(w, resultadoId = '4', estadoId = '6') {
  await selects(w).at(-2).setValue(resultadoId);
  await selects(w).at(-1).setValue(estadoId);
  await flushPromises();
}
async function registrar(w) {
  await w.findAll('button').find((b) => b.text().trim() === 'Registrar').trigger('click');
  await flushPromises();
}
const motivo = (w) => w.find('[data-testid="campo-motivo"]');

describe('RegistrarGestion: motivo de no compra', () => {
  beforeEach(() => vi.clearAllMocks());

  it('aparece al pasar a Descartado en Prenecesidad, con las cinco opciones', async () => {
    const { w } = await abrir();
    expect(motivo(w).exists()).toBe(false);
    await descartar(w);
    expect(motivo(w).findAll('option').map((o) => o.text())).toEqual([
      'Seleccione...', 'Situación económica', 'Traslado de restos a otro cementerio',
      'Compra en el momento de realizar el proceso', 'Problemas familiares', 'Otro'
    ]);
    expect(w.get('label[for="registrar-motivo"]').text()).toContain('Motivo de no compra');
  });

  it('no aparece con otro estado ni en otra área', async () => {
    const { w } = await abrir();
    await descartar(w, '4', '3');
    expect(motivo(w).exists()).toBe(false);
    const otra = (await abrir({ prospecto: SVC })).w;
    await descartar(otra, '44', '46');
    expect(motivo(otra).exists()).toBe(false);
  });

  it('sin motivo avisa y no envía', async () => {
    const { w, gestiones, toast } = await abrir();
    await descartar(w);
    await registrar(w);
    expect(toast.warning).toHaveBeenCalledWith('Escoge el motivo de no compra');
    expect(gestiones.registrar).not.toHaveBeenCalled();
  });

  it('envía el motivo con la gestión', async () => {
    const { w, gestiones } = await abrir();
    gestiones.registrar.mockResolvedValue({ gest_id: 1 });
    await descartar(w);
    await motivo(w).setValue('TRASLADO_RESTOS');
    await registrar(w);
    expect(gestiones.registrar.mock.calls[0][0]).toEqual(expect.objectContaining({
      gest_prosp_id: 900, gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'TRASLADO_RESTOS'
    }));
  });

  it('con «Otro» el comentario es obligatorio y lo indica', async () => {
    const { w, gestiones, toast } = await abrir();
    gestiones.registrar.mockResolvedValue({ gest_id: 1 });
    await descartar(w);
    expect(w.find('[data-testid="aviso-otro"]').exists()).toBe(false);
    await motivo(w).setValue('OTRO');
    expect(w.get('[data-testid="aviso-otro"]').text()).toBe('Escribe el motivo en el comentario');
    await w.get('textarea').setValue('   ');
    await registrar(w);
    expect(toast.warning).toHaveBeenCalledWith('Escribe el motivo en el comentario');
    expect(gestiones.registrar).not.toHaveBeenCalled();
    await w.get('textarea').setValue('Se muda a otra ciudad');
    await registrar(w);
    expect(gestiones.registrar.mock.calls[0][0]).toEqual(expect.objectContaining({
      gest_motivo_no_compra: 'OTRO', gest_comentario: 'Se muda a otra ciudad'
    }));
  });

  it('las demás gestiones no llevan motivo', async () => {
    const { w, gestiones } = await abrir();
    gestiones.registrar.mockResolvedValue({ gest_id: 1 });
    await descartar(w, '4', '3');
    await registrar(w);
    expect(gestiones.registrar.mock.calls[0][0]).not.toHaveProperty('gest_motivo_no_compra');
  });

  it('cambiar de estado borra el motivo elegido', async () => {
    const { w } = await abrir();
    await descartar(w);
    await motivo(w).setValue('PROBLEMAS_FAMILIARES');
    await selects(w).at(-1).setValue('3');
    await selects(w).at(-1).setValue('6');
    expect(motivo(w).element.value).toBe('');
  });

  it('al abrir de nuevo no queda el motivo anterior', async () => {
    const { w } = await abrir();
    await descartar(w);
    await motivo(w).setValue('PROBLEMAS_FAMILIARES');
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await descartar(w);
    expect(motivo(w).element.value).toBe('');
  });

  it('en sala también lo envía', async () => {
    salasApi.registrarVisita.mockResolvedValue({ data: { gest_id: 2 } });
    const { w } = await abrir({ homenajeSalaId: 55 });
    await descartar(w);
    await motivo(w).setValue('SITUACION_ECONOMICA');
    await registrar(w);
    expect(salasApi.registrarVisita.mock.calls[0][1]).toEqual(expect.objectContaining({
      gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'SITUACION_ECONOMICA'
    }));
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/utils/__tests__/motivosNoCompra.spec.js src/components/crm/__tests__/RegistrarGestion.motivo.spec.js`
Expected: FAIL. No existe `@/utils/motivosNoCompra` y no hay campo de motivo.

- [ ] **Step 3: Crear las constantes**

Crear `src/utils/motivosNoCompra.js`:

```js
/**
 * Motivos de no compra al descartar un cliente de Prenecesidad (spec 2026-12-03).
 * Los códigos son los del backend (src/sv/utils/motivosNoCompra.js), en el mismo orden.
 */
export const ESTADO_DESCARTADO = 'DESCARTADO';
export const MOTIVO_OTRO = 'OTRO';

export const MOTIVOS_NO_COMPRA = [
  { codigo: 'SITUACION_ECONOMICA', nombre: 'Situación económica' },
  { codigo: 'TRASLADO_RESTOS', nombre: 'Traslado de restos a otro cementerio' },
  { codigo: 'COMPRA_EN_EL_MOMENTO', nombre: 'Compra en el momento de realizar el proceso' },
  { codigo: 'PROBLEMAS_FAMILIARES', nombre: 'Problemas familiares' },
  { codigo: MOTIVO_OTRO, nombre: 'Otro' }
];

/** Nombre del motivo; un código que GenFlow no conoce se muestra tal cual. */
export function nombreMotivoNoCompra(codigo) {
  return MOTIVOS_NO_COMPRA.find((m) => m.codigo === codigo)?.nombre || codigo || '';
}
```

- [ ] **Step 4: Pedir el motivo en el formulario**

En `src/components/crm/RegistrarGestion.vue`:

1. Debajo de `import { fmtCOP, fmtFecha, fmtFechaHora } from '@/utils/format';`, agregar:

```js
import { MOTIVOS_NO_COMPRA, MOTIVO_OTRO, ESTADO_DESCARTADO } from '@/utils/motivosNoCompra';
```

2. En `formVacio()`, debajo de `gest_estado_nuevo_id: '',`, agregar `gest_motivo_no_compra: '',`.
3. Debajo del bloque `watch(pideFirma, (visible) => { if (!visible) firma.value.imagen = ''; });`, agregar:

```js
// ─── Motivo de no compra al descartar (spec 2026-12-03) ───
// Solo en Prenecesidad y al pasar a Descartado. Con «Otro», el comentario es obligatorio.
// El backend aplica las mismas reglas.
const pideMotivo = computed(() =>
  (esDePrenec.value || props.prospecto?.prosp_area_id === AREAS.PRENEC)
  && estadosDelGrupo.value.find(e => e.estado_id === parseInt(form.value.gest_estado_nuevo_id))?.estado_codigo === ESTADO_DESCARTADO);
const comentarioObligatorio = computed(() => pideMotivo.value && form.value.gest_motivo_no_compra === MOTIVO_OTRO);
// Si cambia el estado, el motivo elegido no se arrastra.
watch(() => form.value.gest_estado_nuevo_id, () => { form.value.gest_motivo_no_compra = ''; });
```

4. En `submit()`, inmediatamente después del bloque `if (requiereFecha.value && !form.value.gest_prox_fecha) { … }`, agregar:

```js
  if (pideMotivo.value) {
    if (!form.value.gest_motivo_no_compra) { toast.warning('Escoge el motivo de no compra'); return; }
    if (comentarioObligatorio.value && !String(form.value.gest_comentario || '').trim()) {
      toast.warning('Escribe el motivo en el comentario'); return;
    }
  }
```

5. En `submit()`, debajo de la línea `if (cierra.value) base.venta = …;`, agregar:

```js
  if (pideMotivo.value) base.gest_motivo_no_compra = form.value.gest_motivo_no_compra;
```

6. En el template, inmediatamente después del `<BaseSelect v-model="form.gest_estado_nuevo_id" … />` (que ocupa dos líneas y termina en `@update:model-value="estadoAutomatico = null" />`), agregar:

```html
      <div v-if="pideMotivo">
        <label class="sv-label" for="registrar-motivo">Motivo de no compra<span class="text-danger ml-0.5">*</span></label>
        <select id="registrar-motivo" v-model="form.gest_motivo_no_compra" data-testid="campo-motivo" class="sv-input">
          <option value="" disabled>Seleccione...</option>
          <option v-for="m in MOTIVOS_NO_COMPRA" :key="m.codigo" :value="m.codigo">{{ m.nombre }}</option>
        </select>
      </div>
```

7. En el template, cambiar:

```html
      <BaseTextarea v-model="form.gest_comentario" label="Comentario / observaciones" rows="3" />
```

por:

```html
      <BaseTextarea v-model="form.gest_comentario" label="Comentario / observaciones" rows="3"
                    :required="comentarioObligatorio" />
      <p v-if="comentarioObligatorio" data-testid="aviso-otro" class="text-xs text-warning -mt-2">Escribe el motivo en el comentario</p>
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/utils/__tests__/motivosNoCompra.spec.js src/components/crm/__tests__/RegistrarGestion.motivo.spec.js src/components/crm/__tests__/RegistrarGestion.venta.spec.js src/components/crm/__tests__/RegistrarGestion.canal.spec.js src/components/crm/__tests__/RegistrarGestion.firma.spec.js src/components/crm/__tests__/RegistrarGestion.sala.spec.js src/components/crm/__tests__/RegistrarGestion.productos.spec.js`
Expected: PASS, todas.

- [ ] **Step 6: Commit**

```bash
git add src/utils/motivosNoCompra.js src/utils/__tests__/motivosNoCompra.spec.js src/components/crm/RegistrarGestion.vue src/components/crm/__tests__/RegistrarGestion.motivo.spec.js
git commit -m "feat(crm): al descartar en Prenecesidad, Registrar gestión pide el motivo de no compra

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 5: GenFlow — día de pago al cerrar la venta

**Files:**
- Create: `src/utils/diaPago.js`
- Create: `src/utils/__tests__/diaPago.spec.js`
- Modify: `src/components/crm/RegistrarGestion.vue`
- Modify: `src/components/crm/__tests__/RegistrarGestion.venta.spec.js`

**Interfaces:**
- Consumes: el backend de las Tasks 1 y 3 acepta `venta.dia_pago` (1 a 31) y lo exige al cerrar. El prospecto trae `prosp_dia_pago` (número o `null`).
- Produces: `src/utils/diaPago.js` exporta `DIAS_DEL_MES` (`[1, …, 31]`) y `textoDiaPago(dia) → string`, que devuelve `'15 de cada mes'`, o `''` sin día.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `src/utils/__tests__/diaPago.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import { DIAS_DEL_MES, textoDiaPago } from '@/utils/diaPago';

describe('diaPago', () => {
  it('los días van del 1 al 31', () => {
    expect(DIAS_DEL_MES).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
  });

  it('el texto dice el día de cada mes; sin día no hay texto', () => {
    expect(textoDiaPago(15)).toBe('15 de cada mes');
    expect(textoDiaPago(null)).toBe('');
  });
});
```

En `src/components/crm/__tests__/RegistrarGestion.venta.spec.js`:

1. Cambiar el helper `cerrarContrato` por:

```js
async function cerrarContrato(w) {
  await resultado(w).setValue('3');
  await estado(w).setValue('15');
  // El día de pago es obligatorio al cerrar; en un área sin venta el campo no existe.
  const dia = w.find('[data-testid="campo-dia-pago"]');
  if (dia.exists()) await dia.setValue('15');
  await flushPromises();
}
```

2. En el test `'envía la venta con la gestión'`, cambiar la venta esperada a:

```js
      gest_prosp_id: 900, gest_estado_nuevo_id: 15, venta: { clave: expect.any(String), items: [{ prod_id: 2, cantidad: 2, precio_unitario: 8000000 }], dia_pago: 15 }
```

3. En el test `'en sala, el dueño cierra con su venta'`, cambiar la expectativa a:

```js
    expect(salasApi.registrarVisita.mock.calls[0][1].venta).toEqual({ clave: expect.any(String), items: [{ prod_id: 2, cantidad: 1, precio_unitario: 8000000 }], dia_pago: 15 });
```

4. Al final de `describe('RegistrarGestion: cerrar el contrato', …)`, antes de su `});`, agregar:

```js
  it('pide el día de pago de cada mes, del 1 al 31', async () => {
    const { w } = await abrir();
    await resultado(w).setValue('3');
    await estado(w).setValue('15');
    const dia = w.get('[data-testid="campo-dia-pago"]');
    expect(w.get('label[for="registrar-dia-pago"]').text()).toContain('Día de pago de cada mes');
    expect(dia.findAll('option').map((o) => o.text())).toEqual(['Seleccione...', ...Array.from({ length: 31 }, (_, i) => String(i + 1))]);
    expect(dia.element.value).toBe('');
  });

  it('sin día avisa y no envía', async () => {
    const { w, gestiones, toast } = await abrir();
    await resultado(w).setValue('3');
    await estado(w).setValue('15');
    await registrar(w);
    expect(toast.warning).toHaveBeenCalledWith('Escoge el día de pago');
    expect(gestiones.registrar).not.toHaveBeenCalled();
  });

  it('trae el día que el cliente ya tiene', async () => {
    const { w, gestiones } = await abrir({ prospecto: { ...PROSPECTO, prosp_dia_pago: 20 } });
    gestiones.registrar.mockResolvedValue({ gest_id: 1 });
    await resultado(w).setValue('3');
    await estado(w).setValue('15');
    expect(w.get('[data-testid="campo-dia-pago"]').element.value).toBe('20');
    await registrar(w);
    expect(gestiones.registrar.mock.calls[0][0].venta.dia_pago).toBe(20);
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/utils/__tests__/diaPago.spec.js src/components/crm/__tests__/RegistrarGestion.venta.spec.js`
Expected: FAIL. No existe `@/utils/diaPago`, no hay campo de día y la venta no lleva `dia_pago`.

- [ ] **Step 3: Crear la utilidad**

Crear `src/utils/diaPago.js`:

```js
/**
 * Día de pago (spec 2026-12-03): el día del mes, de 1 a 31, en que el cliente paga.
 * Se escoge al cerrar la venta y se corrige en Editar datos comerciales.
 */
export const DIAS_DEL_MES = Array.from({ length: 31 }, (_, i) => i + 1);

/** "15 de cada mes"; sin día, texto vacío. */
export function textoDiaPago(dia) {
  return dia ? `${dia} de cada mes` : '';
}
```

- [ ] **Step 4: Pedir el día en la venta**

En `src/components/crm/RegistrarGestion.vue`:

1. Debajo de la línea del import de `@/utils/motivosNoCompra` (de la Task 4), agregar:

```js
import { DIAS_DEL_MES } from '@/utils/diaPago';
```

2. Debajo de `const ventasPrevias = ref([]); …`, agregar:

```js
const diaPago = ref(''); // día del mes en que paga: obligatorio al cerrar (spec 2026-12-03)
```

3. En `inicializar()`, debajo de `ventasPrevias.value = [];`, agregar:

```js
  diaPago.value = props.prospecto?.prosp_dia_pago ? String(props.prospecto.prosp_dia_pago) : '';
```

4. En `submit()`, cambiar:

```js
  if (cierra.value) {
    const falta = errorVenta(lineasVenta.value);
    if (falta) { toast.warning(falta); return; }
  }
```

por:

```js
  if (cierra.value) {
    const falta = errorVenta(lineasVenta.value);
    if (falta) { toast.warning(falta); return; }
    if (!diaPago.value) { toast.warning('Escoge el día de pago'); return; }
  }
```

5. En `submit()`, cambiar:

```js
  if (cierra.value) base.venta = { clave: claveVenta.value, items: itemsVenta(lineasVenta.value) };
```

por:

```js
  if (cierra.value) base.venta = { clave: claveVenta.value, items: itemsVenta(lineasVenta.value), dia_pago: Number(diaPago.value) };
```

6. En el template, en la sección `data-testid="venta"`, inmediatamente después del `<ProductosVendidos … />` (que ocupa dos líneas y termina en `:por-definir="porDefinir(productosSel, productosDisponibles)" />`), agregar:

```html
        <div>
          <label class="sv-label" for="registrar-dia-pago">Día de pago de cada mes<span class="text-danger ml-0.5">*</span></label>
          <select id="registrar-dia-pago" v-model="diaPago" data-testid="campo-dia-pago" class="sv-input">
            <option value="" disabled>Seleccione...</option>
            <option v-for="d in DIAS_DEL_MES" :key="d" :value="String(d)">{{ d }}</option>
          </select>
        </div>
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/utils/__tests__/diaPago.spec.js src/components/crm/__tests__/RegistrarGestion.venta.spec.js src/components/crm/__tests__/RegistrarGestion.motivo.spec.js src/components/crm/__tests__/RegistrarGestion.sala.spec.js src/components/crm/__tests__/RegistrarGestion.canal.spec.js src/components/crm/__tests__/RegistrarGestion.firma.spec.js src/components/crm/__tests__/RegistrarGestion.productos.spec.js`
Expected: PASS, todas.

- [ ] **Step 6: Commit**

```bash
git add src/utils/diaPago.js src/utils/__tests__/diaPago.spec.js src/components/crm/RegistrarGestion.vue src/components/crm/__tests__/RegistrarGestion.venta.spec.js
git commit -m "feat(crm): al cerrar la venta se escoge el día de pago de cada mes

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 6: GenFlow — la ficha y el historial muestran el motivo y el día

**Files:**
- Modify: `src/views/prenecesidad/FichaCliente.vue`
- Modify: `src/components/common/HistorialItem.vue`
- Create: `src/views/prenecesidad/__tests__/FichaCliente.noCompra.spec.js`
- Modify: `src/components/common/__tests__/HistorialItem.spec.js`

**Interfaces:**
- Consumes:
  - De la Task 4: `nombreMotivoNoCompra`, de `@/utils/motivosNoCompra`.
  - De la Task 5: `textoDiaPago`, de `@/utils/diaPago`.
  - Del backend: el prospecto trae `prosp_motivo_no_compra` y `prosp_dia_pago`, y cada gestión del historial trae `gest_motivo_no_compra`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `src/views/prenecesidad/__tests__/FichaCliente.noCompra.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '900' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  RouterLink: { template: '<a><slot /></a>' }
}));
vi.mock('@/api/salasApi', () => ({ salasApi: { obtener: vi.fn() } }));
vi.mock('@/api/personasApi', () => ({ personasApi: { prospectosActivos: vi.fn(async () => ({ data: [] })) } }));
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { ordenServicio: vi.fn() } }));

import FichaCliente from '@/views/prenecesidad/FichaCliente.vue';

enableAutoUnmount(afterEach);

async function montar(extraProspecto = {}) {
  const activo = {
    prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_prioridad: 3, productos: [],
    persona: { persona_nombre: 'Marta', persona_telefono_principal: '3001234567' },
    asesor: {}, estado: { estado_nombre: 'Nuevo' }, ...extraProspecto
  };
  const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { activo } } });
  const w = mount(FichaCliente, {
    global: {
      plugins: [pinia],
      stubs: { teleport: true, RegistrarGestion: true, AgendarProximaModal: true, ReasignarProspectoModal: true,
        ProspectosCrossArea: true, QuickActionRow: true, HistorialItem: true, VentasCliente: true }
    }
  });
  await flushPromises();
  return w;
}

describe('FichaCliente: motivo de no compra y día de pago', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sin motivo ni día no muestra ninguno de los dos', async () => {
    const w = await montar();
    expect(w.find('[data-testid="motivo-no-compra"]').exists()).toBe(false);
    expect(w.find('[data-testid="dato-dia-pago"]').exists()).toBe(false);
  });

  it('el cliente descartado muestra el motivo junto al estado', async () => {
    const w = await montar({ estado: { estado_nombre: 'Descartado' }, prosp_motivo_no_compra: 'TRASLADO_RESTOS' });
    expect(w.get('[data-testid="motivo-no-compra"]').text()).toBe('Motivo: Traslado de restos a otro cementerio');
  });

  it('el día de pago va en Comercial', async () => {
    const w = await montar({ prosp_dia_pago: 15 });
    expect(w.get('[data-testid="dato-dia-pago"] dt').text()).toBe('Día de pago');
    expect(w.get('[data-testid="dato-dia-pago"] dd').text()).toBe('15 de cada mes');
  });
});
```

En `src/components/common/__tests__/HistorialItem.spec.js`, al final de `describe('HistorialItem', …)` y antes de su `});`, agregar:

```js
  it('una gestión que descartó muestra el motivo de no compra', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada', gest_motivo_no_compra: 'SITUACION_ECONOMICA' } } });
    expect(w.get('[data-testid="motivo-no-compra"]').text()).toBe('Motivo de no compra: Situación económica');
  });

  it('las demás gestiones no muestran motivo', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada' } } });
    expect(w.find('[data-testid="motivo-no-compra"]').exists()).toBe(false);
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/views/prenecesidad/__tests__/FichaCliente.noCompra.spec.js src/components/common/__tests__/HistorialItem.spec.js`
Expected: FAIL. No aparecen el motivo ni el día.

- [ ] **Step 3: Mostrarlos en la ficha**

En `src/views/prenecesidad/FichaCliente.vue`:

1. Debajo de `import { fmtFecha, fmtNacimiento } from '@/utils/format';`, agregar:

```js
import { nombreMotivoNoCompra } from '@/utils/motivosNoCompra';
import { textoDiaPago } from '@/utils/diaPago';
```

2. En el template, debajo de la línea `<StatusPill v-if="p.estado" … />`, agregar:

```html
            <span v-if="p.prosp_motivo_no_compra" data-testid="motivo-no-compra" class="text-xs text-text3">Motivo: {{ nombreMotivoNoCompra(p.prosp_motivo_no_compra) }}</span>
```

3. En el bloque Comercial, debajo de la línea `<div v-if="p.prosp_orden_servicio" class="flex" data-testid="dato-orden">…</div>`, agregar:

```html
            <div v-if="p.prosp_dia_pago" class="flex" data-testid="dato-dia-pago"><dt class="text-text3 w-28">Día de pago</dt><dd>{{ textoDiaPago(p.prosp_dia_pago) }}</dd></div>
```

- [ ] **Step 4: Mostrarlo en el historial**

En `src/components/common/HistorialItem.vue`:

1. Debajo de `import { iconoCanal } from '@/utils/canales';`, agregar:

```js
import { nombreMotivoNoCompra } from '@/utils/motivosNoCompra';
```

2. En el template, debajo de la línea `<p v-if="gestion.gest_comentario" …>{{ gestion.gest_comentario }}</p>`, agregar:

```html
    <p v-if="gestion.gest_motivo_no_compra" data-testid="motivo-no-compra" class="text-xs text-text2 mt-1">Motivo de no compra: {{ nombreMotivoNoCompra(gestion.gest_motivo_no_compra) }}</p>
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/views/prenecesidad/__tests__ src/components/common/__tests__/HistorialItem.spec.js`
Expected: PASS, todas, también las demás pruebas de la ficha.

- [ ] **Step 6: Commit**

```bash
git add src/views/prenecesidad/FichaCliente.vue src/components/common/HistorialItem.vue src/views/prenecesidad/__tests__/FichaCliente.noCompra.spec.js src/components/common/__tests__/HistorialItem.spec.js
git commit -m "feat(crm): la ficha muestra el motivo de no compra y el día de pago, y el historial el motivo

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Task 7: GenFlow — corregir el día desde la ficha y no crear clientes descartados

**Files:**
- Modify: `src/components/crm/EditarComercialModal.vue`
- Modify: `src/components/crm/NuevoProspecto.vue`
- Modify: `src/components/crm/__tests__/EditarComercialModal.spec.js`
- Create: `src/components/crm/__tests__/NuevoProspecto.descartado.spec.js`

**Interfaces:**
- Consumes:
  - De la Task 5: `DIAS_DEL_MES`.
  - De la Task 4: `ESTADO_DESCARTADO`.
  - `AREAS.PRENEC === 1`, de `@/utils/areasIds`.
  - Del backend (Task 3): `PUT /prospectos/:id` acepta `prosp_dia_pago`.
  - El prospecto de la ficha trae `estado.estado_es_ganado` y `prosp_area_id`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `src/components/crm/__tests__/EditarComercialModal.spec.js`, al final de `describe('EditarComercialModal', …)` y antes de su `});`, agregar:

```js
  it('sin venta cerrada ni día no muestra el día de pago', () => {
    const { w } = montar({ ...PROSP, prosp_area_id: 1, estado: { estado_es_ganado: 0 } });
    expect(w.find('[data-testid="campo-dia-pago"]').exists()).toBe(false);
  });

  it('con la venta cerrada en Prenecesidad lo muestra vacío, con los días del 1 al 31', () => {
    const { w } = montar({ ...PROSP, prosp_area_id: 1, estado: { estado_es_ganado: 1 } });
    expect(w.get('label[for="editar-comercial-dia-pago"]').text()).toBe('Día de pago (cada mes)');
    expect(sel(w, 'campo-dia-pago').element.value).toBe('');
    expect(textos(w, 'campo-dia-pago')).toEqual(['Sin día', ...Array.from({ length: 31 }, (_, i) => String(i + 1))]);
  });

  it('en otra área con venta cerrada no lo muestra', () => {
    const { w } = montar({ ...PROSP, prosp_area_id: 2, estado: { estado_es_ganado: 1 } });
    expect(w.find('[data-testid="campo-dia-pago"]').exists()).toBe(false);
  });

  it('si el cliente ya tiene día, lo muestra y envía el cambio como número', async () => {
    const { w, store } = montar({ ...PROSP, prosp_dia_pago: 15 });
    expect(sel(w, 'campo-dia-pago').element.value).toBe('15');
    await sel(w, 'campo-dia-pago').setValue('20');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_dia_pago: 20 });
  });

  it('dejarlo sin día envía null', async () => {
    const { w, store } = montar({ ...PROSP, prosp_dia_pago: 15 });
    await sel(w, 'campo-dia-pago').setValue('');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_dia_pago: null });
  });
```

Crear `src/components/crm/__tests__/NuevoProspecto.descartado.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/personasApi', () => ({ personasApi: { buscar: vi.fn(), create: vi.fn() } }));

import { personasApi } from '@/api/personasApi';
import { useConfigStore } from '@/stores/useConfigStore';
import NuevoProspecto from '@/components/crm/NuevoProspecto.vue';

const ESTADOS = [
  { estado_id: 1, estado_grupo_id: 1, estado_activo: 1, estado_orden: 1, estado_codigo: 'NUEVO', estado_nombre: 'Nuevo', estado_es_ganado: 0 },
  { estado_id: 6, estado_grupo_id: 1, estado_activo: 1, estado_orden: 6, estado_codigo: 'DESCARTADO', estado_nombre: 'Descartado', estado_es_ganado: 0 },
  { estado_id: 41, estado_grupo_id: 4, estado_activo: 1, estado_orden: 1, estado_codigo: 'NUEVO', estado_nombre: 'Nuevo', estado_es_ganado: 0 },
  { estado_id: 46, estado_grupo_id: 4, estado_activo: 1, estado_orden: 6, estado_codigo: 'DESCARTADO', estado_nombre: 'Descartado', estado_es_ganado: 0 }
];

async function enPaso2(areaId, grupoId) {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useConfigStore(pinia).actual = { productos: [], fuentes: [], puntos: [], estados: ESTADOS };
  personasApi.buscar.mockRejectedValue({ response: { status: 404 } });
  const w = mount(NuevoProspecto, {
    props: { open: false, areaId, grupoId },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  await w.setProps({ open: true });
  await w.find('input').setValue('3001234567');
  await w.findAll('button').find((b) => b.text().trim() === 'Validar teléfono').trigger('click');
  await flushPromises();
  return w;
}
// Opciones del select que acompaña a la etiqueta "Estado inicial".
const estadosIniciales = (w) => [...w.findAll('label').find((l) => l.text().includes('Estado inicial'))
  .element.parentElement.querySelectorAll('select option')].map((o) => o.textContent.trim());

describe('NuevoProspecto: estado inicial Descartado', () => {
  beforeEach(() => vi.clearAllMocks());

  it('en Prenecesidad no se ofrece: se descarta con una gestión', async () => {
    const w = await enPaso2(1, 1);
    expect(estadosIniciales(w)).toContain('Nuevo');
    expect(estadosIniciales(w)).not.toContain('Descartado');
  });

  it('en otra área sigue disponible', async () => {
    const w = await enPaso2(4, 4);
    expect(estadosIniciales(w)).toContain('Descartado');
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/components/crm/__tests__/EditarComercialModal.spec.js src/components/crm/__tests__/NuevoProspecto.descartado.spec.js`
Expected: FAIL. No hay campo de día y Prenecesidad ofrece "Descartado".

- [ ] **Step 3: El día en "Editar datos comerciales"**

En `src/components/crm/EditarComercialModal.vue`:

1. En el comentario de arriba, cambiar `* EditarComercialModal — fuente, punto, prioridad, número de orden (contrato) y` por `* EditarComercialModal — fuente, punto, prioridad, número de orden (contrato), día de pago y`.
2. Debajo de `import { MAX_ORDEN_SERVICIO, limpiarOrden } from '@/utils/ordenServicio';`, agregar:

```js
import { AREAS } from '@/utils/areasIds';
import { DIAS_DEL_MES } from '@/utils/diaPago';
```

3. En `inicial(p)`, debajo de `prosp_orden_servicio: p?.prosp_orden_servicio ?? '',`, agregar:

```js
    prosp_dia_pago:     p?.prosp_dia_pago == null ? '' : String(p.prosp_dia_pago),
```

4. Debajo de la función `inicial`, antes de `watch(() => props.open, …)`, agregar:

```js
// El día de pago se fija al cerrar la venta (spec 2026-12-03) y aquí se corrige. Aparece si el
// cliente ya tiene uno, o si es de Prenecesidad con la venta cerrada.
const muestraDiaPago = computed(() => props.prospecto?.prosp_dia_pago != null
  || (props.prospecto?.prosp_area_id === AREAS.PRENEC && !!props.prospecto?.estado?.estado_es_ganado));
```

5. En `cambios`, debajo de la línea `if (orden !== limpiarOrden(base.prosp_orden_servicio)) c.prosp_orden_servicio = orden || null;`, agregar:

```js
  if (f.prosp_dia_pago !== base.prosp_dia_pago) c.prosp_dia_pago = f.prosp_dia_pago ? Number(f.prosp_dia_pago) : null;
```

6. En el template, dentro del `<div class="grid …">`, después del `<div>` del número de orden (el que contiene `id="editar-comercial-orden"`), agregar:

```html
      <div v-if="muestraDiaPago">
        <label class="sv-label" for="editar-comercial-dia-pago">Día de pago (cada mes)</label>
        <select id="editar-comercial-dia-pago" v-model="form.prosp_dia_pago" data-testid="campo-dia-pago" class="sv-input">
          <option value="">Sin día</option>
          <option v-for="d in DIAS_DEL_MES" :key="d" :value="String(d)">{{ d }}</option>
        </select>
      </div>
```

- [ ] **Step 4: Sin "Descartado" al crear el cliente en Prenecesidad**

En `src/components/crm/NuevoProspecto.vue`:

1. Debajo de `import { MAX_ORDEN_SERVICIO, limpiarOrden } from '@/utils/ordenServicio';`, agregar:

```js
import { AREAS } from '@/utils/areasIds';
import { ESTADO_DESCARTADO } from '@/utils/motivosNoCompra';
```

2. En `opcEstadosIniciales`, debajo de la línea `.filter(e => !(conTipos.value && e.estado_es_ganado))`, agregar:

```js
  // En Prenecesidad, descartar pide el motivo de no compra: se hace con una gestión (spec 2026-12-03).
  .filter(e => !(Number(areaIdEffective.value) === AREAS.PRENEC && e.estado_codigo === ESTADO_DESCARTADO))
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/crm/__tests__/EditarComercialModal.spec.js src/components/crm/__tests__/NuevoProspecto.descartado.spec.js src/components/crm/__tests__/NuevoProspecto.orden.spec.js src/components/crm/__tests__/NuevoProspecto.productos.spec.js src/views/prenecesidad/__tests__`
Expected: PASS, todas.

- [ ] **Step 6: Suite completa y build de prueba**

Run: `npx vitest run 2>&1 | tail -15`
Expected: todas pasan, sin fallos.

Run: `npx vite build --outDir "$(mktemp -d)" --emptyOutDir 2>&1 | tail -5`
Expected: termina con "built in …", sin errores.

- [ ] **Step 7: Commit**

```bash
git add src/components/crm/EditarComercialModal.vue src/components/crm/NuevoProspecto.vue src/components/crm/__tests__/EditarComercialModal.spec.js src/components/crm/__tests__/NuevoProspecto.descartado.spec.js
git commit -m "feat(crm): el día de pago se corrige en Editar datos comerciales y en Prenecesidad no se crea un cliente descartado

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Publicación (la hace el controlador con el usuario; no es una tarea de subagente)

Cada paso lleva el sí explícito del usuario. Es el mismo orden del spec.

1. **Migración 033.** El controlador le entrega al usuario la migración como archivo, con `USE serfuweb;` al principio, y el bloque `LC_ALL=en_US.UTF-8 pbcopy < "<ruta>"`. El usuario la corre en Workbench y la comprobación final debe mostrar las tres columnas.
2. **Backend.**
   - Comprobar `git merge-base --is-ancestor origin/main HEAD` en la rama del backend. Si `origin/main` avanzó, rebasar primero y correr la suite.
   - Hacer `git push origin HEAD:main`.
   - El usuario corre `ssh -t bortega@192.9.17.30 'bash -lic deploy-mantix'`.
3. **GenFlow.** Seguir el procedimiento de siempre:
   - ff-merge de la rama a `main` y push;
   - `npm run build`;
   - `cmp public/.htaccess /Volumes/AppServ/www/genflow/.htaccess`;
   - respaldo con `rsync -a` en `~/respaldos/genflow-YYYYMMDD-HHMM/`;
   - `~/respaldos/herramientas/publicar-genflow.sh <dist>` en segundo plano;
   - comparar tamaños de `assets/*.js` y el shasum del index en `http://192.9.17.11/genflow/` y `https://losolivoscucuta.com/genflow/`.
4. **Reversión, si hace falta:** primero GenFlow (desde el respaldo) y después el backend.
