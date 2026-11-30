# El asesor edita los datos del cliente — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el asesor corrija desde la ficha de Prenecesidad los datos personales, los comerciales y los productos de interés del cliente, y que cada cambio quede en una tabla de cambios.

**Architecture:** el backend reutiliza sus tres rutas:
- `PUT /personas/:id`: se le quita el requisito de supervisor, acepta nacimiento y género, y mueve el teléfono anterior al alterno;
- `PUT /prospectos/:id`: pasa a la regla única de alcance;
- `PUT /prospectos/:id/productos`: también pasa a la regla única de alcance.

Un servicio nuevo, `cambiosDatos`, escribe la tabla `sv_crm_cambios_datos` dentro de la transacción de cada cambio. GenFlow suma tres ventanas de edición, abiertas desde botones "✏️ Editar" en las tarjetas de la ficha.

**Tech Stack:**
- Backend: Express 4, Sequelize 6, MySQL 8, Joi 18 y Jest + supertest.
- Frontend: Vue 3 `<script setup>`, Pinia, Tailwind 3, Vitest, @vue/test-utils y @pinia/testing.

**Spec:** `docs/superpowers/specs/2026-11-30-editar-datos-cliente-design.md` (commit c5fd283).

## Global Constraints

- **Dónde se trabaja:**
  - Backend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-editar`, rama `feat/editar-datos-cliente`.
  - Frontend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-editar`, rama `feat/editar-datos-cliente`.
  - Los dos tienen `node_modules` enlazado. Nunca hacer push ni tocar otros checkouts, en especial `mantix-backend/` y `crm-frontend/`.
- **Commits:**
  - En español, con el prefijo `feat(sv):`, `fix(sv):` o `test(sv):` en el backend y `feat(prenec):` o `test(prenec):` en el frontend.
  - Terminan con la línea de coautor del modelo que escribe el commit (por ejemplo `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`).
- **TDD:** ver fallar cada prueba nueva antes del cambio y pasar después.
- **Backend: base que ya falla.** Estas 5 suites fallan desde antes y no se arreglan:
  - `test/grupoIndivII`
  - `tests/invitacion.service`
  - `src/masajes/__tests__/adapters`
  - `adapters.n8n`
  - `tests/afiliadoEmpresaAccess`

  `tests/strictRateLimit` y `tests/jornadaObligatoria.routes` fallan a veces.
- **Comandos de prueba:**
  - Backend, una suite: `npx jest tests/<archivo> --silent`.
  - Frontend, un archivo: `npx vitest run <ruta>`. Toda la suite: `npx vitest run`.
- **Tabla:** `sv_crm_cambios_datos`, columnas `cd_id`, `cd_entidad` (`'persona'` o `'prospecto'`), `cd_entidad_id`, `cd_campo`, `cd_antes`, `cd_despues`, `cd_usr_id` y `cd_created_at`.
- **Campos registrados de la persona**, en este orden:
  `persona_nombre`, `persona_apellido`, `persona_telefono_principal`, `persona_telefono_alterno`, `persona_email`, `persona_documento_tipo`, `persona_documento_num`, `persona_direccion`, `persona_barrio`, `persona_ciudad`, `persona_fecha_nacimiento`, `persona_genero`.
- **Campos registrados del prospecto:** `prosp_prioridad`, `prosp_zona_pap`, `prosp_nota_inicial`, `prosp_punto_id` (con `punto_nombre`) y `prosp_fuente_id` (con `fuente_nombre`). La próxima gestión no se registra.
- **Productos en el registro:** campo `productos`; `prod_codigo` ordenados, separados por `', '`, y el principal con `*` al final (`'PRE-CRT*, PRE-SOL-01'`).
- **Textos de GenFlow, exactos:**
  - `'Datos guardados'`
  - `'El número anterior quedará como alterno'`
  - `'Este cliente también está en <áreas separadas por ", ">; los cambios se verán allí.'`
  - `'Ese teléfono ya es de <nombre y apellido>'`
  - `'Sin productos de interés'`
  - `'✏️ Editar'`
  - `'Nombres requeridos'`
  - `'Teléfono principal requerido'`

---

## Estructura de archivos

**Backend** (`.wt/mantix-backend-editar`):

| Archivo | Responsabilidad |
|---|---|
| `src/sv/migrations/030_cambios_datos.sql` (nuevo) | Crea la tabla de cambios. Idempotente. |
| `src/sv/models/CambioDato.js` (nuevo) | Modelo `SvCambioDato`. |
| `src/sv/models/index.js` | Registra `SvCambioDato`. |
| `src/sv/services/cambiosDatos.service.js` (nuevo) | `registrarCambios` y `textoProductos`. |
| `src/sv/routes/personas.routes.js` | PUT sin requisito de nivel. |
| `src/sv/validations/crm.validation.js` | Nacimiento, género y ciudad vacía en `personas.update`. |
| `src/sv/controllers/personas.controller.js` | Pasa el usuario al servicio. |
| `src/sv/services/personas.service.js` | `actualizar` con transacción, teléfono → alterno y registro. |
| `src/sv/controllers/prospectos.controller.js` | `update` y `actualizarProductos` con `fueraDeAlcance`. |
| `src/sv/services/prospectos.service.js` | `actualizar` y `actualizarProductos` con registro. |

**Frontend** (`.wt/crm-frontend-editar`):

| Archivo | Responsabilidad |
|---|---|
| `src/components/crm/EditarPersonaModal.vue` (nuevo) | Datos personales. |
| `src/components/crm/EditarComercialModal.vue` (nuevo) | Fuente, punto, prioridad y nota inicial. |
| `src/components/crm/EditarProductosModal.vue` (nuevo) | Productos de interés con `SelectorProductos`. |
| `src/views/prenecesidad/FichaCliente.vue` | Botones "Editar", tarjeta de productos siempre visible y las tres ventanas. |

---

### Task 1: Tabla de cambios (migración, modelo y servicio)

**Files:**
- Create: `src/sv/migrations/030_cambios_datos.sql`
- Create: `src/sv/models/CambioDato.js`
- Modify: `src/sv/models/index.js`, en el bloque de modelos, después de `SvPresupuesto`
- Create: `src/sv/services/cambiosDatos.service.js`
- Test: `tests/cambiosDatos.service.test.js`

**Interfaces:**
- Produces:
  - `registrarCambios({ entidad, entidadId, usrId, campos, antes, despues, transaction }) → Promise<number>` (cuántas filas escribió).
  - `textoProductos(lista: Array<{ codigo: string, principal: boolean }>) → string`.
  - Modelo `SvCambioDato`.

- [ ] **Step 1: Write the failing test** — `tests/cambiosDatos.service.test.js`

```js
/**
 * Registro de cambios en los datos (sv_crm_cambios_datos). Sin base de datos:
 * el modelo se simula con jest.mock.
 */
jest.mock('../src/sv/models', () => ({ SvCambioDato: { bulkCreate: jest.fn() } }));

const { DataTypes } = require('sequelize');
const { SvCambioDato } = require('../src/sv/models');
const { registrarCambios, textoProductos } = require('../src/sv/services/cambiosDatos.service');

const t = { id: 'tx' };
beforeEach(() => jest.resetAllMocks());

describe('modelo SvCambioDato', () => {
  test('tabla, columnas, obligatorios y sin updatedAt', () => {
    let r = null;
    require('../src/sv/models/CambioDato')({ define: (nombre, attrs, opts) => { r = { nombre, attrs, opts }; return {}; } }, DataTypes);
    expect(r.nombre).toBe('SvCambioDato');
    expect(r.opts.tableName).toBe('sv_crm_cambios_datos');
    expect(r.opts.createdAt).toBe('cd_created_at');
    expect(r.opts.updatedAt).toBe(false);
    expect(Object.keys(r.attrs)).toEqual(['cd_id', 'cd_entidad', 'cd_entidad_id', 'cd_campo', 'cd_antes', 'cd_despues', 'cd_usr_id']);
    for (const k of ['cd_entidad', 'cd_entidad_id', 'cd_campo', 'cd_usr_id']) expect(r.attrs[k].allowNull).toBe(false);
    expect(r.attrs.cd_antes.type.key).toBe('TEXT');
    expect(r.attrs.cd_despues.type.key).toBe('TEXT');
  });
});

describe('registrarCambios', () => {
  const base = { entidad: 'persona', entidadId: 5, usrId: 10, transaction: t };

  test('una fila por campo cambiado, con el usuario y en la transacción', async () => {
    const n = await registrarCambios({
      ...base,
      campos: ['persona_nombre', 'persona_barrio', 'persona_ciudad'],
      antes:   { persona_nombre: 'ANA',       persona_barrio: 'Centro', persona_ciudad: 'Cucuta' },
      despues: { persona_nombre: 'ANA MARIA', persona_barrio: 'Centro', persona_ciudad: 'Cucuta' }
    });
    expect(n).toBe(1);
    expect(SvCambioDato.bulkCreate).toHaveBeenCalledWith([
      { cd_entidad: 'persona', cd_entidad_id: 5, cd_campo: 'persona_nombre', cd_antes: 'ANA', cd_despues: 'ANA MARIA', cd_usr_id: 10 }
    ], { transaction: t });
  });

  test('vacío, null y undefined cuentan igual: sin filas ni escritura', async () => {
    const n = await registrarCambios({
      ...base, campos: ['a', 'b', 'c'],
      antes: { a: null, b: '', c: undefined }, despues: { a: '', b: null }
    });
    expect(n).toBe(0);
    expect(SvCambioDato.bulkCreate).not.toHaveBeenCalled();
  });

  test('de vacío a valor guarda cd_antes null; de valor a vacío, cd_despues null', async () => {
    await registrarCambios({ ...base, campos: ['a', 'b'], antes: { a: null, b: 'x' }, despues: { a: 'y', b: '' } });
    const filas = SvCambioDato.bulkCreate.mock.calls[0][0];
    expect(filas.map((f) => [f.cd_campo, f.cd_antes, f.cd_despues])).toEqual([['a', null, 'y'], ['b', 'x', null]]);
  });

  test('el mismo valor como número y como texto no es cambio', async () => {
    const n = await registrarCambios({ ...base, campos: ['p'], antes: { p: 3 }, despues: { p: '3' } });
    expect(n).toBe(0);
  });

  test('solo mira los campos pedidos', async () => {
    const n = await registrarCambios({ ...base, campos: ['a'], antes: { a: 1, z: 1 }, despues: { a: 1, z: 2 } });
    expect(n).toBe(0);
  });

  test('si falla la escritura, propaga el error', async () => {
    SvCambioDato.bulkCreate.mockRejectedValue(new Error('db caída'));
    await expect(registrarCambios({ ...base, campos: ['a'], antes: { a: 1 }, despues: { a: 2 } })).rejects.toThrow('db caída');
  });
});

describe('textoProductos', () => {
  test('códigos ordenados, separados por coma y el principal con *', () => {
    expect(textoProductos([
      { codigo: 'PRE-SOL-01', principal: false },
      { codigo: 'PRE-CRT', principal: true }
    ])).toBe('PRE-CRT*, PRE-SOL-01');
  });

  test('lista vacía → texto vacío', () => {
    expect(textoProductos([])).toBe('');
  });

  test('no cambia la lista recibida', () => {
    const lista = [{ codigo: 'B', principal: false }, { codigo: 'A', principal: false }];
    textoProductos(lista);
    expect(lista.map((x) => x.codigo)).toEqual(['B', 'A']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest tests/cambiosDatos.service.test.js --silent`
Expected: FAIL with "Cannot find module '../src/sv/services/cambiosDatos.service'"

- [ ] **Step 3: Write the migration** — `src/sv/migrations/030_cambios_datos.sql`

```sql
-- =====================================================================
-- SerVentas CRM — Migración 030: registro de cambios en los datos
-- sv_crm_cambios_datos: una fila por campo que un usuario cambió en una
-- persona (datos personales) o en un prospecto (datos comerciales y
-- productos de interés). Nada se borra.
-- Idempotente. Debe correr ANTES de desplegar el backend que escribe en ella.
-- =====================================================================
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS sv_crm_cambios_datos (
  cd_id          INT          AUTO_INCREMENT PRIMARY KEY,
  cd_entidad     VARCHAR(10)  NOT NULL,   -- persona, prospecto
  cd_entidad_id  INT          NOT NULL,   -- persona_id o prosp_id
  cd_campo       VARCHAR(40)  NOT NULL,   -- nombre de la columna, o 'productos'
  cd_antes       TEXT         NULL,
  cd_despues     TEXT         NULL,
  cd_usr_id      INT          NOT NULL,
  cd_created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cd_entidad (cd_entidad, cd_entidad_id),
  CONSTRAINT fk_cd_usuario FOREIGN KEY (cd_usr_id) REFERENCES sv_org_usuarios(usr_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT 'SerVentas: cambios en los datos de personas y prospectos';
```

- [ ] **Step 4: Write the model** — `src/sv/models/CambioDato.js`

```js
// sv/models/CambioDato.js — sv_crm_cambios_datos (migración 030)
module.exports = (sequelize, DataTypes) => {
  const CambioDato = sequelize.define('SvCambioDato', {
    cd_id:         { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    cd_entidad:    { type: DataTypes.STRING(10), allowNull: false },   // persona, prospecto
    cd_entidad_id: { type: DataTypes.INTEGER, allowNull: false },      // persona_id o prosp_id
    cd_campo:      { type: DataTypes.STRING(40), allowNull: false },   // columna, o 'productos'
    cd_antes:      { type: DataTypes.TEXT },
    cd_despues:    { type: DataTypes.TEXT },
    cd_usr_id:     { type: DataTypes.INTEGER, allowNull: false }
  }, {
    tableName: 'sv_crm_cambios_datos',
    freezeTableName: true,
    timestamps: true,
    createdAt: 'cd_created_at',
    updatedAt: false
  });

  CambioDato.associate = (models) => {
    CambioDato.belongsTo(models.SvUsuario, { as: 'usuario', foreignKey: 'cd_usr_id' });
  };
  return CambioDato;
};
```

Y en `src/sv/models/index.js`, reemplazar:

```js
  // ─── Presupuesto mensual por asesor y categoría (migración 028) ───
  SvPresupuesto:             require('./Presupuesto')(sequelize, Sequelize.DataTypes)
};
```

por:

```js
  // ─── Presupuesto mensual por asesor y categoría (migración 028) ───
  SvPresupuesto:             require('./Presupuesto')(sequelize, Sequelize.DataTypes),
  // ─── Registro de cambios en los datos de personas y prospectos (migración 030) ───
  SvCambioDato:              require('./CambioDato')(sequelize, Sequelize.DataTypes)
};
```

- [ ] **Step 5: Write the service** — `src/sv/services/cambiosDatos.service.js`

```js
/**
 * sv/services/cambiosDatos.service.js
 * Registro de cambios en los datos de personas y prospectos (sv_crm_cambios_datos,
 * migración 030). Lo usan personas.service y prospectos.service dentro de la
 * transacción del cambio: si el registro falla, el cambio tampoco queda.
 */
const { SvCambioDato } = require('../models');

// Vacío, null y undefined cuentan igual; números y fechas se comparan como texto.
function comoTexto(valor) {
  return valor === undefined || valor === null ? '' : String(valor);
}

/**
 * Escribe una fila por cada campo de `campos` cuyo valor difiere entre `antes` y
 * `despues`. Devuelve cuántas filas escribió (0 = no hubo cambios, no escribe).
 */
async function registrarCambios({ entidad, entidadId, usrId, campos, antes, despues, transaction }) {
  const filas = [];
  for (const campo of campos) {
    const a = comoTexto(antes[campo]);
    const d = comoTexto(despues[campo]);
    if (a === d) continue;
    filas.push({
      cd_entidad: entidad,
      cd_entidad_id: entidadId,
      cd_campo: campo,
      cd_antes: a || null,
      cd_despues: d || null,
      cd_usr_id: usrId
    });
  }
  if (filas.length) await SvCambioDato.bulkCreate(filas, { transaction });
  return filas.length;
}

/**
 * Productos de interés como texto para el registro: códigos ordenados, separados
 * por ', ', y el principal con '*' al final. No modifica la lista recibida.
 *   [{ codigo: 'PRE-SOL-01', principal: false }, { codigo: 'PRE-CRT', principal: true }] → 'PRE-CRT*, PRE-SOL-01'
 */
function textoProductos(lista) {
  return [...lista]
    .sort((x, y) => (x.codigo < y.codigo ? -1 : x.codigo > y.codigo ? 1 : 0))
    .map(({ codigo, principal }) => `${codigo}${principal ? '*' : ''}`)
    .join(', ');
}

module.exports = { registrarCambios, textoProductos };
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx jest tests/cambiosDatos.service.test.js --silent`
Expected: PASS (10 tests)

- [ ] **Step 7: Commit**

```bash
git add src/sv/migrations/030_cambios_datos.sql src/sv/models/CambioDato.js src/sv/models/index.js src/sv/services/cambiosDatos.service.js tests/cambiosDatos.service.test.js
git commit -m "feat(sv): tabla de cambios en los datos de personas y prospectos"
```

---

### Task 2: Datos personales: el asesor edita, teléfono anterior al alterno y registro

**Files:**
- Modify: `src/sv/routes/personas.routes.js`
- Modify: `src/sv/validations/crm.validation.js`, schema `personas.update`
- Modify: `src/sv/controllers/personas.controller.js`, función `update`
- Modify: `src/sv/services/personas.service.js`, `require` del principio y `actualizar`
- Test: `tests/personas.routes.test.js`, bloque `describe('PUT /:id: supervisión con relación'`
- Test: `tests/personas.service.test.js`, mock del principio y un `describe('actualizar')` nuevo
- Test: `tests/validacionesFecha.test.js`, una entrada nueva en `CAMPOS`

**Interfaces:**
- Consumes: `registrarCambios` de `src/sv/services/cambiosDatos.service.js` (Task 1).
- Produces: `personas.actualizar(id: number, payload: object, usrId: number) → Promise<SvPersona>`. Errores: `code` `NOT_FOUND`, `VALIDATION_ERROR` o `DUPLICATE_PHONE` (con `persona` y `prospectos_activos`).

- [ ] **Step 1: Write the failing route tests** — en `tests/personas.routes.test.js`, reemplazar el bloque completo `describe('PUT /:id: supervisión con relación', () => { ... });`, desde esa línea hasta su `});` antes de `describe('GET /:id/historial-completo`, por:

```js
describe('PUT /:id: cualquier nivel con relación', () => {
  const url = (id) => `/api/sv/personas/${id}`;
  const CUERPO = { persona_nombre: 'Ana María' };

  test('asesor con un prospecto propio de la persona → 200 y el servicio recibe su usuario', async () => {
    const r = await request(await app(ASESOR)).put(url(1)).send(CUERPO);
    expect(r.status).toBe(200);
    expect(personas.actualizar).toHaveBeenCalledWith(1, CUERPO, 10);
  });

  test('asesor sin prospectos propios de la persona → 403 y no escribe', async () => {
    const r = await request(await app(ASESOR)).put(url(2)).send(CUERPO);
    expect(r.status).toBe(403);
    expect(r.body).toEqual(SIN_RELACION);
    expect(personas.actualizar).not.toHaveBeenCalled();
  });

  test('asesor con relación y cuerpo inválido → 422', async () => {
    const r = await request(await app(ASESOR)).put(url(1)).send({ persona_genero: 'X' });
    expect(r.status).toBe(422);
    expect(personas.actualizar).not.toHaveBeenCalled();
  });

  test('asesor sin relación y cuerpo inválido → 403 antes de validar', async () => {
    const r = await request(await app(ASESOR)).put(url(2)).send({});
    expect(r.status).toBe(403);
    expect(r.body).toEqual(SIN_RELACION);
  });

  test('supervisor con un prospecto de la persona en su grupo → 200', async () => {
    const r = await request(await app(SUPERVISOR)).put(url(1)).send(CUERPO);
    expect(r.status).toBe(200);
    expect(personas.actualizar).toHaveBeenCalledWith(1, CUERPO, 20);
  });

  test('supervisor con prospectos de la persona solo en otro grupo → 403', async () => {
    const r = await request(await app(SUPERVISOR)).put(url(2)).send(CUERPO);
    expect(r.status).toBe(403);
    expect(r.body).toEqual(SIN_RELACION);
    expect(personas.actualizar).not.toHaveBeenCalled();
  });

  test('ADMIN_AREA con un prospecto de la persona en su área → 200', async () => {
    const r = await request(await app(ADMIN_AREA)).put(url(2)).send(CUERPO);
    expect(r.status).toBe(200);
  });

  test('GERENTE_GENERAL → 200 sin consultar la relación', async () => {
    const r = await request(await app(GERENTE)).put(url(3)).send(CUERPO);
    expect(r.status).toBe(200);
    expect(personas.alcancesDePersona).not.toHaveBeenCalled();
  });

  test('persona inexistente sin cross-área → 403, no 404', async () => {
    const r = await request(await app(SUPERVISOR)).put(url(999)).send(CUERPO);
    expect(r.status).toBe(403);
    expect(r.body).toEqual(SIN_RELACION);
  });

  test('id no numérico → 404 sin consultar', async () => {
    const r = await request(await app(SUPERVISOR)).put(url('abc')).send(CUERPO);
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ success: false, error: 'NOT_FOUND', message: 'Persona no encontrada' });
    expect(personas.alcancesDePersona).not.toHaveBeenCalled();
    expect(personas.actualizar).not.toHaveBeenCalled();
  });

  test('error al consultar la relación → 500 vía next(e)', async () => {
    personas.alcancesDePersona.mockRejectedValue(new Error('ECONNRESET'));
    const r = await request(await app(SUPERVISOR)).put(url(1)).send(CUERPO);
    expect(r.status).toBe(500);
    expect(personas.actualizar).not.toHaveBeenCalled();
  });

  test('error del servicio de datos → 500 vía next(e)', async () => {
    personas.actualizar.mockRejectedValue(new Error('ER_LOCK_WAIT_TIMEOUT'));
    const r = await request(await app(SUPERVISOR)).put(url(1)).send(CUERPO);
    expect(r.status).toBe(500);
  });

  test('con teléfono duplicado → 409 con la persona y sus prospectos', async () => {
    const e = Object.assign(new Error('DUPLICATE_PHONE'), {
      code: 'DUPLICATE_PHONE', persona: { persona_id: 5 }, prospectos_activos: [{ prosp_id: 500 }]
    });
    personas.actualizar.mockRejectedValue(e);
    const r = await request(await app(ASESOR)).put(url(1)).send({ persona_telefono_principal: '3001234567' });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({
      success: false, error: 'DUPLICATE_PHONE', message: 'Teléfono ya existe',
      errors: { persona: { persona_id: 5 }, prospectos_activos: [{ prosp_id: 500 }] }
    });
  });

  test('persona borrada entre la verificación y la escritura → 404', async () => {
    personas.actualizar.mockRejectedValue(Object.assign(new Error('Persona no encontrada'), { code: 'NOT_FOUND' }));
    const r = await request(await app(GERENTE)).put(url(1)).send(CUERPO);
    expect(r.status).toBe(404);
  });

  test('fecha de nacimiento futura → 422', async () => {
    const r = await request(await app(ASESOR)).put(url(1)).send({ persona_fecha_nacimiento: '2999-01-01' });
    expect(r.status).toBe(422);
    expect(personas.actualizar).not.toHaveBeenCalled();
  });

  test('nacimiento y género válidos llegan al servicio', async () => {
    const r = await request(await app(ASESOR)).put(url(1)).send({ persona_fecha_nacimiento: '1958-03-14', persona_genero: 'F' });
    expect(r.status).toBe(200);
    expect(personas.actualizar).toHaveBeenCalledWith(1, { persona_fecha_nacimiento: '1958-03-14', persona_genero: 'F' }, 10);
  });

  test('nacimiento, género y ciudad vacíos son válidos', async () => {
    const cuerpo = { persona_fecha_nacimiento: '', persona_genero: '', persona_ciudad: '' };
    const r = await request(await app(ASESOR)).put(url(1)).send(cuerpo);
    expect(r.status).toBe(200);
    expect(personas.actualizar).toHaveBeenCalledWith(1, cuerpo, 10);
  });
});
```

En `tests/validacionesFecha.test.js`, agregar esta entrada al final del arreglo `CAMPOS`, después de la de `eventosMulti.actualizarEvento`, con una coma antes:

```js
  ['crm.personas.update · persona_fecha_nacimiento', crm.personas.update, ['persona_fecha_nacimiento'],
    v => ({ persona_fecha_nacimiento: v }), true]
```

- [ ] **Step 2: Run route tests to verify they fail**

Run: `npx jest tests/personas.routes.test.js tests/validacionesFecha.test.js --silent`
Expected: FAIL. El asesor recibe 403 de nivel donde se espera 200 o 422, el servicio se llama sin el usuario, y `persona_fecha_nacimiento` no está en el schema.

- [ ] **Step 3: Route, validation and controller**

`src/sv/routes/personas.routes.js`: reemplazar el comentario del principio y la línea de PUT:

```js
/**
 * sv/routes/personas.routes.js
 * Montado en /api/sv/personas detrás de svAuth + svAreaGuard (routes/index.js).
 * Las rutas con :id exigen relación con la persona (ctrl.exigirRelacion). El
 * historial cross-área además exige nivel ≤ 3, igual que la pantalla del
 * frontend. PUT no exige nivel: el asesor corrige los datos de sus clientes
 * desde la ficha. La relación se verifica antes de validar el cuerpo.
 */
```

```js
router.put ('/:id',                    ctrl.exigirRelacion, validate(v.personas.update), ctrl.update);
```

`src/sv/validations/crm.validation.js`: debajo de `const { diaISO } = require('./comunes');`, agregar:

```js
const { hoyBogotaISO } = require('../utils/fechas');

// Fecha de nacimiento: día sin hora y no posterior a hoy en Colombia.
const diaNacimiento = diaISO.custom((dia, helpers) => (dia > hoyBogotaISO() ? helpers.error('any.invalid') : dia));
```

En `personas.update`, reemplazar la línea `persona_ciudad: Joi.string().max(80)` (la de `update`, no la de `create`, que tiene `.default('Cucuta')`) por:

```js
    persona_ciudad:             Joi.string().max(80).allow('', null),
    persona_fecha_nacimiento:   diaNacimiento.allow('', null),
    persona_genero:             Joi.string().valid('M', 'F', 'N').allow('', null)
```

`src/sv/controllers/personas.controller.js`: en `update`, la primera línea del `try` queda:

```js
    const persona = await personas.actualizar(req.personaId, req.body, req.user.usr_id);
```

- [ ] **Step 4: Run route tests to verify they pass**

Run: `npx jest tests/personas.routes.test.js tests/validacionesFecha.test.js --silent`
Expected: PASS

- [ ] **Step 5: Write the failing service tests** — en `tests/personas.service.test.js`, reemplazar el `jest.mock` del principio por:

```js
jest.mock('../src/sv/models', () => ({
  sequelize:   { transaction: jest.fn() },
  SvPersona:   { findByPk: jest.fn(), findOne: jest.fn(), create: jest.fn() },
  SvProspecto: { findAll: jest.fn() },
  SvGestion:   { findAll: jest.fn() },
  SvCambioDato: { bulkCreate: jest.fn() },
  SvArea: {}, SvGrupo: {}, SvEstado: {}, SvUsuario: {},
  SvResultado: {}, SvEmpresa: {}
}));
```

y la línea `const { SvProspecto } = require('../src/sv/models');` por:

```js
const { sequelize, SvPersona, SvProspecto, SvCambioDato } = require('../src/sv/models');
```

Agregar al final del archivo:

```js
describe('actualizar', () => {
  const t = { commit: jest.fn(), rollback: jest.fn() };

  // Persona guardada: principal 3001112233, sin alterno.
  function guardada(extra = {}) {
    const p = {
      persona_id: 1, persona_nombre: 'ANA RUIZ', persona_apellido: null,
      persona_telefono_principal: '3001112233', persona_telefono_norm: '3001112233', persona_telefono_alterno: null,
      persona_email: null, persona_documento_tipo: null, persona_documento_num: null,
      persona_direccion: null, persona_barrio: null, persona_ciudad: 'Cucuta',
      persona_fecha_nacimiento: null, persona_genero: null, ...extra
    };
    p.update = jest.fn(async (d) => Object.assign(p, d));
    return p;
  }

  let p;
  beforeEach(() => {
    jest.resetAllMocks();
    sequelize.transaction.mockResolvedValue(t);
    p = guardada();
    SvPersona.findByPk.mockResolvedValue(p);
    SvPersona.findOne.mockResolvedValue(null);
    SvProspecto.findAll.mockResolvedValue([]);
  });

  const datosGuardados = () => p.update.mock.calls[0][0];

  test('lee la persona con bloqueo dentro de la transacción y devuelve la persona', async () => {
    const r = await personas.actualizar(1, { persona_barrio: 'Centro' }, 10);
    expect(SvPersona.findByPk).toHaveBeenCalledWith(1, { transaction: t, lock: true });
    expect(p.update).toHaveBeenCalledWith({ persona_barrio: 'Centro' }, { transaction: t });
    expect(t.commit).toHaveBeenCalledTimes(1);
    expect(r).toBe(p);
  });

  test('solo guarda los campos de la persona', async () => {
    await personas.actualizar(1, { persona_barrio: 'Centro', persona_id: 99, persona_telefono_norm: 'x' }, 10);
    expect(datosGuardados()).toEqual({ persona_barrio: 'Centro' });
  });

  test('cambia el principal: el anterior pasa al alterno vacío', async () => {
    await personas.actualizar(1, { persona_telefono_principal: '3004445566' }, 10);
    expect(datosGuardados()).toEqual({
      persona_telefono_principal: '3004445566',
      persona_telefono_norm: '3004445566',
      persona_telefono_alterno: '3001112233'
    });
  });

  test('intercambio: el nuevo principal era el alterno, que recibe el anterior', async () => {
    p = guardada({ persona_telefono_alterno: '3004445566' });
    SvPersona.findByPk.mockResolvedValue(p);
    await personas.actualizar(1, { persona_telefono_principal: '300 444 5566' }, 10);
    expect(datosGuardados()).toEqual({
      persona_telefono_principal: '300 444 5566',
      persona_telefono_norm: '3004445566',
      persona_telefono_alterno: '3001112233'
    });
  });

  test('un alterno con otro número no se toca', async () => {
    p = guardada({ persona_telefono_alterno: '3107778899' });
    SvPersona.findByPk.mockResolvedValue(p);
    await personas.actualizar(1, { persona_telefono_principal: '3004445566' }, 10);
    expect(datosGuardados()).not.toHaveProperty('persona_telefono_alterno');
  });

  test('el alterno que llega vacío en el cuerpo recibe el anterior', async () => {
    p = guardada({ persona_telefono_alterno: '3107778899' });
    SvPersona.findByPk.mockResolvedValue(p);
    await personas.actualizar(1, { persona_telefono_principal: '3004445566', persona_telefono_alterno: '' }, 10);
    expect(datosGuardados().persona_telefono_alterno).toBe('3001112233');
  });

  test('un cambio solo de formato no mueve el alterno ni busca duplicados', async () => {
    await personas.actualizar(1, { persona_telefono_principal: '300 111 2233' }, 10);
    expect(datosGuardados()).toEqual({ persona_telefono_principal: '300 111 2233' });
    expect(SvPersona.findOne).not.toHaveBeenCalled();
  });

  test('número de otra persona → DUPLICATE_PHONE, sin guardar y revertido', async () => {
    SvPersona.findOne.mockResolvedValue({ persona_id: 2, persona_nombre: 'JORGE' });
    SvProspecto.findAll.mockResolvedValue([{ prosp_id: 7 }]);
    const e = await personas.actualizar(1, { persona_telefono_principal: '3004445566' }, 10).catch((x) => x);
    expect(e.code).toBe('DUPLICATE_PHONE');
    expect(e.persona).toEqual({ persona_id: 2, persona_nombre: 'JORGE' });
    expect(e.prospectos_activos).toEqual([{ prosp_id: 7 }]);
    expect(SvPersona.findOne.mock.calls[0][0]).toEqual({ where: { persona_telefono_norm: '3004445566' }, transaction: t });
    expect(p.update).not.toHaveBeenCalled();
    expect(t.rollback).toHaveBeenCalledTimes(1);
    expect(t.commit).not.toHaveBeenCalled();
  });

  test('teléfono inválido → VALIDATION_ERROR', async () => {
    const e = await personas.actualizar(1, { persona_telefono_principal: '12-34' }, 10).catch((x) => x);
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(t.rollback).toHaveBeenCalledTimes(1);
  });

  test('nacimiento y género vacíos se guardan como null', async () => {
    p = guardada({ persona_fecha_nacimiento: '1958-03-14', persona_genero: 'F' });
    SvPersona.findByPk.mockResolvedValue(p);
    await personas.actualizar(1, { persona_fecha_nacimiento: '', persona_genero: '' }, 10);
    expect(datosGuardados()).toEqual({ persona_fecha_nacimiento: null, persona_genero: null });
  });

  test('registra una fila por campo cambiado, con el usuario, en la transacción', async () => {
    await personas.actualizar(1, { persona_nombre: 'ANA MARIA RUIZ', persona_telefono_principal: '3004445566' }, 10);
    expect(SvCambioDato.bulkCreate).toHaveBeenCalledWith([
      { cd_entidad: 'persona', cd_entidad_id: 1, cd_campo: 'persona_nombre', cd_antes: 'ANA RUIZ', cd_despues: 'ANA MARIA RUIZ', cd_usr_id: 10 },
      { cd_entidad: 'persona', cd_entidad_id: 1, cd_campo: 'persona_telefono_principal', cd_antes: '3001112233', cd_despues: '3004445566', cd_usr_id: 10 },
      { cd_entidad: 'persona', cd_entidad_id: 1, cd_campo: 'persona_telefono_alterno', cd_antes: null, cd_despues: '3001112233', cd_usr_id: 10 }
    ], { transaction: t });
  });

  test('sin cambios reales no escribe registro y confirma', async () => {
    await personas.actualizar(1, { persona_nombre: 'ANA RUIZ', persona_barrio: '' }, 10);
    expect(SvCambioDato.bulkCreate).not.toHaveBeenCalled();
    expect(t.commit).toHaveBeenCalledTimes(1);
  });

  test('si falla el registro, el cambio se revierte', async () => {
    SvCambioDato.bulkCreate.mockRejectedValue(new Error('db caída'));
    await expect(personas.actualizar(1, { persona_nombre: 'OTRA' }, 10)).rejects.toThrow('db caída');
    expect(t.rollback).toHaveBeenCalledTimes(1);
    expect(t.commit).not.toHaveBeenCalled();
  });

  test('persona inexistente → NOT_FOUND y revertido', async () => {
    SvPersona.findByPk.mockResolvedValue(null);
    const e = await personas.actualizar(999, { persona_nombre: 'X' }, 10).catch((x) => x);
    expect(e.code).toBe('NOT_FOUND');
    expect(t.rollback).toHaveBeenCalledTimes(1);
  });
});
```

El `beforeEach` del principio del archivo no cambia. El de `describe('actualizar')` corre después de él, solo para ese bloque, y arma sus propios mocks.

- [ ] **Step 6: Run service tests to verify they fail**

Run: `npx jest tests/personas.service.test.js --silent`
Expected: FAIL. `findByPk` se llama sin transacción, no se mueve el alterno y no se escribe el registro.

- [ ] **Step 7: Implement the service** — `src/sv/services/personas.service.js`

Reemplazar el `require` de modelos y teléfono del principio por:

```js
const {
  sequelize, SvPersona, SvProspecto, SvGestion, SvArea, SvGrupo, SvEstado,
  SvUsuario, SvResultado, SvEmpresa
} = require('../models');
const { normalizar, esValido } = require('../utils/telefono');
const { registrarCambios } = require('./cambiosDatos.service');

// Campos que se editan por PUT /personas/:id y que quedan en el registro de cambios.
// persona_telefono_norm no está: se deriva del principal.
const CAMPOS_PERSONA = [
  'persona_nombre', 'persona_apellido', 'persona_telefono_principal', 'persona_telefono_alterno',
  'persona_email', 'persona_documento_tipo', 'persona_documento_num', 'persona_direccion',
  'persona_barrio', 'persona_ciudad', 'persona_fecha_nacimiento', 'persona_genero'
];

const vacio = (v) => v === undefined || v === null || String(v).trim() === '';
```

Reemplazar la función `actualizar` completa por:

```js
/**
 * Actualiza los datos de la persona y registra cada campo que cambió, todo en una
 * transacción. Si cambia el número normalizado del principal, se valida, se revisa
 * que no sea de otra persona (DUPLICATE_PHONE) y el número anterior pasa al alterno
 * cuando este queda vacío o es el mismo número nuevo (intercambio).
 */
async function actualizar(id, payload, usrId) {
  const t = await sequelize.transaction();
  try {
    const persona = await SvPersona.findByPk(id, { transaction: t, lock: true });
    if (!persona) { const e = new Error('Persona no encontrada'); e.code = 'NOT_FOUND'; throw e; }

    const datos = {};
    for (const k of CAMPOS_PERSONA) if (payload[k] !== undefined) datos[k] = payload[k];
    for (const k of ['persona_fecha_nacimiento', 'persona_genero']) if (datos[k] === '') datos[k] = null;

    if (datos.persona_telefono_principal !== undefined) {
      const norm = normalizar(datos.persona_telefono_principal);
      if (norm !== persona.persona_telefono_norm) {
        if (!norm || !esValido(datos.persona_telefono_principal)) {
          const e = new Error('Teléfono inválido'); e.code = 'VALIDATION_ERROR'; throw e;
        }
        const otra = await SvPersona.findOne({ where: { persona_telefono_norm: norm }, transaction: t });
        if (otra && otra.persona_id !== id) {
          throw new DuplicateError(otra, await prospectosActivos(otra.persona_id));
        }
        datos.persona_telefono_norm = norm;
        const alterno = datos.persona_telefono_alterno !== undefined
          ? datos.persona_telefono_alterno
          : persona.persona_telefono_alterno;
        if (vacio(alterno) || normalizar(alterno) === norm) {
          datos.persona_telefono_alterno = persona.persona_telefono_principal;
        }
      }
    }

    const antes = Object.fromEntries(CAMPOS_PERSONA.map((k) => [k, persona[k]]));
    await persona.update(datos, { transaction: t });
    await registrarCambios({
      entidad: 'persona', entidadId: id, usrId, campos: CAMPOS_PERSONA,
      antes, despues: { ...antes, ...datos }, transaction: t
    });
    await t.commit();
    return persona;
  } catch (e) {
    await t.rollback();
    throw e;
  }
}
```

Actualizar el comentario del principio del archivo: agregar debajo de `El UNIQUE real es sobre persona_telefono_norm.` la línea ` * actualizar registra cada cambio en sv_crm_cambios_datos (cambiosDatos.service).`

- [ ] **Step 8: Run tests to verify they pass**

Run: `npx jest tests/personas.service.test.js tests/personas.routes.test.js tests/validacionesFecha.test.js tests/cambiosDatos.service.test.js --silent`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add src/sv/routes/personas.routes.js src/sv/validations/crm.validation.js src/sv/controllers/personas.controller.js src/sv/services/personas.service.js tests/personas.routes.test.js tests/personas.service.test.js tests/validacionesFecha.test.js
git commit -m "feat(sv): el asesor edita los datos de sus clientes; el teléfono anterior pasa al alterno y cada cambio queda registrado"
```

---

### Task 3: Datos comerciales y productos: regla única de alcance y registro

**Files:**
- Modify: `src/sv/controllers/prospectos.controller.js`, funciones `update` y `actualizarProductos`
- Modify: `src/sv/services/prospectos.service.js`, `require` del principio, `actualizar` y `actualizarProductos`
- Create test: `tests/prospectosAlcance.routes.test.js`
- Create test: `tests/prospectosActualizar.service.test.js`
- Modify test: `tests/prospectosProductos.routes.test.js` (alcance con `obtenerAlcance` y el usuario en la llamada)
- Modify test: `tests/prospectosProductos.service.test.js` (mock `SvCambioDato`, códigos de producto y una aserción)
- Modify test: `tests/validacionesFecha.test.js` (la llamada a `actualizar` recibe el usuario)

**Interfaces:**
- Consumes:
  - `registrarCambios` y `textoProductos` de `cambiosDatos.service` (Task 1);
  - `prospectos.obtenerAlcance(id)`, que ya existe y devuelve `{ prosp_id, prosp_asesor_id, prosp_grupo_id, prosp_area_id }` o `null`;
  - `fueraDeAlcance(user, scope, prospecto)` de `src/sv/utils/alcanceProspecto.js`, que ya existe y ya se importa en el controlador.
- Produces:
  - `prospectos.actualizar(id, payload, usrId) → Promise<prospecto completo>`;
  - `prospectos.actualizarProductos(prospId, productos, usrId) → Promise<prospecto completo>`.

- [ ] **Step 1: Write the failing route tests** — `tests/prospectosAlcance.routes.test.js`

```js
/**
 * PUT /prospectos/:id y PUT /prospectos/:id/productos con la regla única de
 * alcance (utils/alcanceProspecto) y el svAreaGuard real. Servicio simulado.
 */
jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));
jest.mock('../src/sv/services/prospectos.service');

const express = require('express');
const request = require('supertest');
const prospectos = require('../src/sv/services/prospectos.service');
const { svAreaGuard } = require('../src/sv/middleware/svAreaGuard');
const { capturarAsync } = require('../src/sv/utils/capturarAsync');
const { svErrorHandler } = require('../src/sv/middleware/svErrorHandler');
const { escuchar, cerrarTodos } = require('./helpers/servidorLocal');

// Área 1, grupo 1. rol_nivel como en sv_org_roles.
const ASESOR     = { usr_id: 10, usr_area_id: 1, usr_grupo_id: 1, rol: { rol_codigo: 'ASESOR', rol_nivel: 4 } };
const SUPERVISOR = { usr_id: 20, usr_area_id: 1, usr_grupo_id: 1, gruposExtra: [], rol: { rol_codigo: 'SUPERVISOR', rol_nivel: 3 } };

// 100: del asesor 10 en el grupo 1. 200: de otro asesor, en el grupo 2 de la misma área.
const ALCANCES = {
  100: { prosp_id: 100, prosp_asesor_id: 10, prosp_grupo_id: 1, prosp_area_id: 1 },
  200: { prosp_id: 200, prosp_asesor_id: 30, prosp_grupo_id: 2, prosp_area_id: 1 }
};

function app(user) {
  const router = express.Router();
  router.use('/prospectos', require('../src/sv/routes/prospectos.routes'));
  capturarAsync(router);
  router.use(svErrorHandler);
  const a = express();
  a.use(express.json());
  a.use((req, res, next) => { req.user = user; next(); });
  a.use(svAreaGuard);
  a.use('/api/sv', router);
  return escuchar(a);
}

beforeEach(() => {
  jest.resetAllMocks();
  prospectos.obtenerAlcance.mockImplementation(async (id) => ALCANCES[id] || null);
  prospectos.actualizar.mockImplementation(async (id) => ({ prosp_id: id }));
  prospectos.actualizarProductos.mockImplementation(async (id) => ({ prosp_id: id }));
});
afterEach(cerrarTodos);

describe('PUT /prospectos/:id', () => {
  const put = async (user, id, body = { prosp_prioridad: 2 }) =>
    request(await app(user)).put(`/api/sv/prospectos/${id}`).send(body);

  test('asesor con su prospecto → 200 y el servicio recibe su usuario', async () => {
    const r = await put(ASESOR, 100);
    expect(r.status).toBe(200);
    expect(prospectos.actualizar).toHaveBeenCalledWith(100, { prosp_prioridad: 2 }, 10);
  });

  test('asesor con un prospecto ajeno → 403 sin escribir', async () => {
    const r = await put(ASESOR, 200);
    expect(r.status).toBe(403);
    expect(prospectos.actualizar).not.toHaveBeenCalled();
  });

  test('supervisor con un prospecto de su grupo → 200', async () => {
    const r = await put(SUPERVISOR, 100);
    expect(r.status).toBe(200);
    expect(prospectos.actualizar).toHaveBeenCalledWith(100, { prosp_prioridad: 2 }, 20);
  });

  test('supervisor con un prospecto de otro grupo → 403 sin escribir', async () => {
    const r = await put(SUPERVISOR, 200);
    expect(r.status).toBe(403);
    expect(r.body.message).toBe('Fuera de tu grupo');
    expect(prospectos.actualizar).not.toHaveBeenCalled();
  });

  test('prospecto inexistente → 404', async () => {
    const r = await put(ASESOR, 999);
    expect(r.status).toBe(404);
  });

  test('error del servicio → 500', async () => {
    prospectos.actualizar.mockRejectedValue(new Error('ER_LOCK_WAIT_TIMEOUT'));
    const r = await put(ASESOR, 100);
    expect(r.status).toBe(500);
  });
});

describe('PUT /prospectos/:id/productos', () => {
  const PRODUCTOS = [{ prod_id: 10, es_principal: true, nota: null }];
  const put = async (user, id) =>
    request(await app(user)).put(`/api/sv/prospectos/${id}/productos`).send({ productos: PRODUCTOS });

  test('asesor con su prospecto → 200 y el servicio recibe su usuario', async () => {
    const r = await put(ASESOR, 100);
    expect(r.status).toBe(200);
    expect(prospectos.actualizarProductos).toHaveBeenCalledWith(100, PRODUCTOS, 10);
  });

  test('supervisor con un prospecto de otro grupo → 403 sin escribir', async () => {
    const r = await put(SUPERVISOR, 200);
    expect(r.status).toBe(403);
    expect(prospectos.actualizarProductos).not.toHaveBeenCalled();
  });

  test('prospecto inexistente → 404', async () => {
    const r = await put(ASESOR, 999);
    expect(r.status).toBe(404);
  });

  test('VALIDATION_ERROR del servicio → 422', async () => {
    prospectos.actualizarProductos.mockRejectedValue(Object.assign(new Error('Solo puede haber un producto principal'), { code: 'VALIDATION_ERROR' }));
    const r = await put(ASESOR, 100);
    expect(r.status).toBe(422);
  });

  test('error del servicio → 500', async () => {
    prospectos.actualizarProductos.mockRejectedValue(new Error('db caída'));
    const r = await put(ASESOR, 100);
    expect(r.status).toBe(500);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest tests/prospectosAlcance.routes.test.js --silent`
Expected: FAIL. El supervisor con un prospecto de otro grupo recibe 200, el servicio no recibe el usuario, y el 404 depende de `obtenerCompleto`, que el mock no define.

- [ ] **Step 3: Implement the controller** — `src/sv/controllers/prospectos.controller.js`. Reemplazar las funciones `update` y `actualizarProductos` completas por:

```js
// PUT /prospectos/:id — datos comerciales y próxima gestión. Regla única de alcance.
async function update(req, res, next) {
  try {
    const id = parseInt(req.params.id);
    const alcance = await prospectos.obtenerAlcance(id);
    if (!alcance) return fail(res, 404, ERROR_CODES.NOT_FOUND, 'Prospecto no encontrado');
    const motivo = fueraDeAlcance(req.user, req.scope, alcance);
    if (motivo) return fail(res, 403, ERROR_CODES.FORBIDDEN, motivo);

    const actualizado = await prospectos.actualizar(id, req.body, req.user.usr_id);
    return ok(res, actualizado);
  } catch (e) {
    if (e.code === 'NOT_FOUND') return fail(res, 404, ERROR_CODES.NOT_FOUND, e.message);
    return next(e);
  }
}

// PUT /prospectos/:id/productos — reemplaza la lista de productos de interés. Regla única de alcance.
async function actualizarProductos(req, res, next) {
  try {
    const id = parseInt(req.params.id);
    const alcance = await prospectos.obtenerAlcance(id);
    if (!alcance) return fail(res, 404, ERROR_CODES.NOT_FOUND, 'Prospecto no encontrado');
    const motivo = fueraDeAlcance(req.user, req.scope, alcance);
    if (motivo) return fail(res, 403, ERROR_CODES.FORBIDDEN, motivo);

    const r = await prospectos.actualizarProductos(id, req.body.productos || [], req.user.usr_id);
    return ok(res, r);
  } catch (err) {
    if (err.code === 'NOT_FOUND')        return fail(res, 404, ERROR_CODES.NOT_FOUND, err.message);
    if (err.code === 'VALIDATION_ERROR') return fail(res, 422, ERROR_CODES.VALIDATION_ERROR, err.message);
    return next(err);
  }
}
```

Adaptar las pruebas que ya existen:
- **`tests/prospectosProductos.routes.test.js`:**
  - En `app()`, `req.scope = {};` pasa a `req.scope = { asesorId: 1 };`.
  - En `beforeEach`, la línea `prospectos.obtenerCompleto.mockResolvedValue({ prosp_id: 900, prosp_asesor_id: 1 });` pasa a `prospectos.obtenerAlcance.mockResolvedValue({ prosp_id: 900, prosp_asesor_id: 1, prosp_grupo_id: 1, prosp_area_id: 1 });`.
  - Las dos expectativas `toHaveBeenCalledWith(900, [...])` agregan el usuario: `toHaveBeenCalledWith(900, [{ prod_id: 10, es_principal: true, nota: null }], 1)` y `toHaveBeenCalledWith(900, [], 1)`.
- **`tests/validacionesFecha.test.js`:** `expect(prospectos.actualizar).toHaveBeenCalledWith(5, { prosp_prox_gestion_fecha: '2026-11-28' });` pasa a `expect(prospectos.actualizar).toHaveBeenCalledWith(5, { prosp_prox_gestion_fecha: '2026-11-28' }, 10);`.

- [ ] **Step 4: Run to verify the routes pass**

Run: `npx jest tests/prospectosAlcance.routes.test.js tests/prospectosProductos.routes.test.js tests/validacionesFecha.test.js --silent`
Expected: PASS

- [ ] **Step 5: Write the failing service tests** — `tests/prospectosActualizar.service.test.js`

```js
/**
 * prospectos.service.actualizar: datos comerciales con registro de cambios.
 * Modelos simulados con jest.mock: nunca toca la base.
 */
jest.mock('../src/sv/models', () => ({
  sequelize: { transaction: jest.fn() },
  SvProspecto: { findByPk: jest.fn() },
  SvPunto: { findByPk: jest.fn() },
  SvFuente: { findByPk: jest.fn() },
  SvCambioDato: { bulkCreate: jest.fn() },
  SvProspectoProducto: {}, SvProducto: {}, SvPersona: {}, SvUsuario: {}, SvEstado: {},
  SvLista: {}, SvGestion: {}, SvResultado: {}, SvEmpresa: {}
}));
jest.mock('../src/sv/services/ventas.service', () => ({ areaRegistraVentas: jest.fn() }));

const M = require('../src/sv/models');
const prospectos = require('../src/sv/services/prospectos.service');

const t = { commit: jest.fn(), rollback: jest.fn() };
const PUNTOS = { 1: 'Gran Colombia', 2: 'Telemercadeo' };
const FUENTES = { 3: 'Referido' };

let p;
beforeEach(() => {
  jest.resetAllMocks();
  M.sequelize.transaction.mockResolvedValue(t);
  p = {
    prosp_id: 900, prosp_prioridad: 3, prosp_zona_pap: null, prosp_nota_inicial: 'Llamar en la tarde',
    prosp_punto_id: 1, prosp_fuente_id: null, prosp_prox_gestion_fecha: null,
    update: jest.fn(async () => {})
  };
  // Con lock: la lectura para escribir. Sin lock: obtenerCompleto al final.
  M.SvProspecto.findByPk.mockImplementation(async (id, opts) => (opts?.lock ? (id === 900 ? p : null) : { prosp_id: id, completo: true }));
  M.SvPunto.findByPk.mockImplementation(async (id) => (PUNTOS[id] ? { punto_nombre: PUNTOS[id] } : null));
  M.SvFuente.findByPk.mockImplementation(async (id) => (FUENTES[id] ? { fuente_nombre: FUENTES[id] } : null));
});

const filas = () => M.SvCambioDato.bulkCreate.mock.calls[0][0].map((f) => [f.cd_campo, f.cd_antes, f.cd_despues]);

describe('actualizar', () => {
  test('lee con bloqueo en la transacción, guarda solo los editables y devuelve la ficha completa', async () => {
    const r = await prospectos.actualizar(900, { prosp_prioridad: 2, prosp_estado_id: 9 }, 10);
    expect(M.SvProspecto.findByPk).toHaveBeenCalledWith(900, { transaction: t, lock: true });
    expect(p.update).toHaveBeenCalledWith({ prosp_prioridad: 2 }, { transaction: t });
    expect(t.commit).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ prosp_id: 900, completo: true });
  });

  test('registra prioridad y nota con el usuario, en la transacción', async () => {
    await prospectos.actualizar(900, { prosp_prioridad: 2, prosp_nota_inicial: 'Llamar en la mañana' }, 10);
    expect(M.SvCambioDato.bulkCreate).toHaveBeenCalledWith([
      { cd_entidad: 'prospecto', cd_entidad_id: 900, cd_campo: 'prosp_prioridad', cd_antes: '3', cd_despues: '2', cd_usr_id: 10 },
      { cd_entidad: 'prospecto', cd_entidad_id: 900, cd_campo: 'prosp_nota_inicial', cd_antes: 'Llamar en la tarde', cd_despues: 'Llamar en la mañana', cd_usr_id: 10 }
    ], { transaction: t });
  });

  test('punto y fuente se registran con su nombre', async () => {
    await prospectos.actualizar(900, { prosp_punto_id: 2, prosp_fuente_id: 3 }, 10);
    expect(filas()).toEqual([
      ['prosp_punto_id', 'Gran Colombia', 'Telemercadeo'],
      ['prosp_fuente_id', null, 'Referido']
    ]);
    expect(M.SvPunto.findByPk).toHaveBeenCalledWith(2, { attributes: ['punto_nombre'], transaction: t });
  });

  test('quitar el punto deja cd_despues en null', async () => {
    await prospectos.actualizar(900, { prosp_punto_id: null }, 10);
    expect(filas()).toEqual([['prosp_punto_id', 'Gran Colombia', null]]);
  });

  test('sin cambio de punto ni fuente no busca sus nombres', async () => {
    await prospectos.actualizar(900, { prosp_punto_id: 1, prosp_prioridad: 1 }, 10);
    expect(M.SvPunto.findByPk).not.toHaveBeenCalled();
    expect(M.SvFuente.findByPk).not.toHaveBeenCalled();
  });

  test('cambiar la próxima gestión guarda pero no deja registro', async () => {
    await prospectos.actualizar(900, { prosp_prox_gestion_fecha: '2026-12-01', prosp_prox_gestion_hora: '10:00' }, 10);
    expect(p.update).toHaveBeenCalledWith({ prosp_prox_gestion_fecha: '2026-12-01', prosp_prox_gestion_hora: '10:00' }, { transaction: t });
    expect(M.SvCambioDato.bulkCreate).not.toHaveBeenCalled();
    expect(t.commit).toHaveBeenCalledTimes(1);
  });

  test('si falla el registro, el cambio se revierte', async () => {
    M.SvCambioDato.bulkCreate.mockRejectedValue(new Error('db caída'));
    await expect(prospectos.actualizar(900, { prosp_prioridad: 1 }, 10)).rejects.toThrow('db caída');
    expect(t.rollback).toHaveBeenCalledTimes(1);
    expect(t.commit).not.toHaveBeenCalled();
  });

  test('prospecto inexistente → NOT_FOUND y revertido', async () => {
    const e = await prospectos.actualizar(999, { prosp_prioridad: 1 }, 10).catch((x) => x);
    expect(e.code).toBe('NOT_FOUND');
    expect(t.rollback).toHaveBeenCalledTimes(1);
  });
});
```

En `tests/prospectosProductos.service.test.js`:

1. En el `jest.mock` de modelos, agregar `SvCambioDato: { bulkCreate: jest.fn() },` después de `SvProducto: { findAll: jest.fn() },`.
2. Debajo de `const GENERICOS = new Set([13]); // "por definir" con precio escrito`, agregar `const CODIGOS = { 10: 'PRE-SOL-01', 11: 'PRE-CRT', 12: 'PRE-EXL', 13: 'PRE-CLM', 14: 'PRE-OSR' };`.
3. En el `beforeEach`, cada fila que devuelve `M.SvProducto.findAll` suma `prod_codigo: CODIGOS[id]`:

```js
  M.SvProducto.findAll.mockImplementation(async ({ where }) =>
    where.prod_id[Op.in].filter((id) => id in PRECIOS).map((id) => ({ prod_id: id, prod_precio_base: PRECIOS[id], prod_es_generico: GENERICOS.has(id) ? 1 : 0, prod_codigo: CODIGOS[id] })));
```

4. En la prueba `'conserva el precio ofrecido de los que siguen: solo cambia principal y nota'`, la línea `expect(M.SvProducto.findAll).not.toHaveBeenCalled();` pasa a:

```js
    // No consulta precios. La consulta de códigos para el registro de cambios no cuenta.
    expect(M.SvProducto.findAll.mock.calls.filter(([o]) => o.attributes.includes('prod_precio_base'))).toEqual([]);
```

5. Al final del `describe('actualizarProductos', ...)`, antes de su `});`, agregar:

```js
  test('registra los productos antes y después con su código y el principal', async () => {
    M.SvProspectoProducto.findAll.mockResolvedValue([{ ...fila(1, 10, '5000000.00'), pp_es_principal: 1 }]);
    await prospectos.actualizarProductos(900, [{ prod_id: 11, es_principal: true }, { prod_id: 10 }], 7);
    expect(M.SvCambioDato.bulkCreate).toHaveBeenCalledWith([
      { cd_entidad: 'prospecto', cd_entidad_id: 900, cd_campo: 'productos', cd_antes: 'PRE-SOL-01*', cd_despues: 'PRE-CRT*, PRE-SOL-01', cd_usr_id: 7 }
    ], { transaction: t });
    const consulta = M.SvProducto.findAll.mock.calls.find(([o]) => o.attributes.includes('prod_codigo'))[0];
    expect(consulta.where.prod_id[Op.in].sort()).toEqual([10, 11]);
    expect(consulta.transaction).toBe(t);
  });

  test('mismos productos y mismo principal (aunque cambie la nota): sin registro ni consulta de códigos', async () => {
    M.SvProspectoProducto.findAll.mockResolvedValue([{ ...fila(1, 10, '5000000.00'), pp_es_principal: 1 }]);
    await prospectos.actualizarProductos(900, [{ prod_id: 10, es_principal: true, nota: 'otra' }], 7);
    expect(M.SvCambioDato.bulkCreate).not.toHaveBeenCalled();
    expect(M.SvProducto.findAll).not.toHaveBeenCalled();
  });

  test('si falla el registro, revierte', async () => {
    M.SvCambioDato.bulkCreate.mockRejectedValue(new Error('db caída'));
    await expect(prospectos.actualizarProductos(900, [{ prod_id: 10 }], 7)).rejects.toThrow('db caída');
    expect(t.rollback).toHaveBeenCalledTimes(1);
    expect(t.commit).not.toHaveBeenCalled();
  });
```

- [ ] **Step 6: Run to verify they fail**

Run: `npx jest tests/prospectosActualizar.service.test.js tests/prospectosProductos.service.test.js --silent`
Expected: FAIL. `findByPk` se llama sin transacción ni bloqueo, y no se escribe el registro.

- [ ] **Step 7: Implement the service** — `src/sv/services/prospectos.service.js`

Debajo de `const ventas = require('./ventas.service');`, agregar:

```js
const { registrarCambios, textoProductos } = require('./cambiosDatos.service');

// Datos del prospecto que quedan en el registro de cambios. La próxima gestión no:
// ya deja rastro en las gestiones y cambia con cada agendamiento.
const CAMPOS_REGISTRADOS = ['prosp_prioridad', 'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id'];

// Punto y fuente se registran con su nombre, no con el id.
const CON_NOMBRE = [
  ['prosp_punto_id',  SvPunto,  'punto_nombre'],
  ['prosp_fuente_id', SvFuente, 'fuente_nombre']
];

async function nombreDe(Modelo, atributo, id, transaction) {
  if (id === undefined || id === null || id === '') return null;
  const fila = await Modelo.findByPk(id, { attributes: [atributo], transaction });
  return fila ? fila[atributo] : String(id);
}

// Productos de interés para comparar: ids ordenados y el principal con '*'.
const firmaProductos = (lista) => lista.map((x) => `${x.prod_id}${x.principal ? '*' : ''}`).sort().join(',');

async function codigosDeProductos(prodIds, transaction) {
  if (!prodIds.length) return new Map();
  const filas = await SvProducto.findAll({
    where: { prod_id: { [Op.in]: prodIds } },
    attributes: ['prod_id', 'prod_codigo'],
    transaction
  });
  return new Map(filas.map((f) => [f.prod_id, f.prod_codigo]));
}
```

Reemplazar la función `actualizar` completa por:

```js
async function actualizar(id, payload, usrId) {
  // Solo campos editables vía PUT (no usar para cambiar estado — eso va por gestiones)
  const editables = ['prosp_prox_gestion_fecha', 'prosp_prox_gestion_hora', 'prosp_prioridad',
                     'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id'];
  const data = {};
  for (const k of editables) if (payload[k] !== undefined) data[k] = payload[k];

  const t = await sequelize.transaction();
  try {
    const p = await SvProspecto.findByPk(id, { transaction: t, lock: true });
    if (!p) { const e = new Error('Prospecto no encontrado'); e.code = 'NOT_FOUND'; throw e; }

    const antes = Object.fromEntries(CAMPOS_REGISTRADOS.map((k) => [k, p[k]]));
    const despues = { ...antes };
    for (const k of CAMPOS_REGISTRADOS) if (data[k] !== undefined) despues[k] = data[k];

    await p.update(data, { transaction: t });

    for (const [campo, Modelo, atributo] of CON_NOMBRE) {
      if (String(antes[campo] ?? '') === String(despues[campo] ?? '')) continue;
      antes[campo] = await nombreDe(Modelo, atributo, antes[campo], t);
      despues[campo] = await nombreDe(Modelo, atributo, despues[campo], t);
    }
    await registrarCambios({
      entidad: 'prospecto', entidadId: id, usrId, campos: CAMPOS_REGISTRADOS, antes, despues, transaction: t
    });
    await t.commit();
  } catch (e) {
    await t.rollback();
    throw e;
  }
  return obtenerCompleto(id);
}
```

En `actualizarProductos`:
- La firma pasa a `async function actualizarProductos(prospId, productos = [], usrId) {`.
- Dentro del `try`, después del `for (const i of intereses) { ... }` y antes de `await t.commit();`, agregar:

```js
    // Registro de cambios: solo si cambió el conjunto de productos o el principal.
    const antesLista = actuales.map((a) => ({ prod_id: a.pp_prod_id, principal: !!a.pp_es_principal }));
    const despuesLista = intereses.map((i) => ({ prod_id: i.prod_id, principal: !!i.es_principal }));
    if (firmaProductos(antesLista) !== firmaProductos(despuesLista)) {
      const ids = [...new Set([...antesLista, ...despuesLista].map((x) => x.prod_id))];
      const codigos = await codigosDeProductos(ids, t);
      const comoTexto = (lista) => textoProductos(lista.map((x) => ({
        codigo: codigos.get(x.prod_id) ?? String(x.prod_id), principal: x.principal
      })));
      await registrarCambios({
        entidad: 'prospecto', entidadId: prospId, usrId, campos: ['productos'],
        antes: { productos: comoTexto(antesLista) }, despues: { productos: comoTexto(despuesLista) },
        transaction: t
      });
    }
```

- [ ] **Step 8: Run to verify they pass, then the whole backend suite**

Run: `npx jest tests/prospectosActualizar.service.test.js tests/prospectosProductos.service.test.js tests/prospectosAlcance.routes.test.js tests/prospectosProductos.routes.test.js tests/validacionesFecha.test.js --silent`
Expected: PASS

Run: `npx jest --silent 2>&1 | tail -40`
Expected: solo fallan las 5 suites de la base, y a veces las 2 que fallan de vez en cuando (Global Constraints). Si falla otra suite porque su mock de `../src/sv/models` no tiene `sequelize` o `SvCambioDato` y ahora llama a `actualizar` o `actualizarProductos`, agrega esas piezas a su mock como en el Step 5 y reporta qué archivo tocaste.

- [ ] **Step 9: Commit**

```bash
git add src/sv/controllers/prospectos.controller.js src/sv/services/prospectos.service.js tests/prospectosAlcance.routes.test.js tests/prospectosActualizar.service.test.js tests/prospectosProductos.routes.test.js tests/prospectosProductos.service.test.js tests/validacionesFecha.test.js
git commit -m "feat(sv): datos comerciales y productos con la regla única de alcance y registro de cambios"
```

---

### Task 4: Ventana de datos personales (`EditarPersonaModal`)

**Files:**
- Create: `src/components/crm/EditarPersonaModal.vue`
- Test: `src/components/crm/__tests__/EditarPersonaModal.spec.js`

**Interfaces:**
- Consumes:
  - `personasApi.update(id, data)` de `src/api/personasApi.js` (ya existe, `PUT /personas/:id`);
  - `useTelefono().normalizar` de `src/composables/useTelefono.js`;
  - `useToastStore()` (`success`, `warning` y `error`) y `useApiError().notify`.
- Produces: componente con props `open: Boolean` (requerido), `persona: Object` (requerido) y `otrasAreas: string[]` (por defecto `[]`); emite `update:open` y `guardado`.

- [ ] **Step 1: Write the failing test** — `src/components/crm/__tests__/EditarPersonaModal.spec.js`

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/personasApi', () => ({ personasApi: { update: vi.fn() } }));

import { personasApi } from '@/api/personasApi';
import { useToastStore } from '@/stores/useToastStore';
import BaseInput from '@/components/ui/BaseInput.vue';
import EditarPersonaModal from '@/components/crm/EditarPersonaModal.vue';

enableAutoUnmount(afterEach);

const PERSONA = {
  persona_id: 500, persona_nombre: 'MARTA', persona_apellido: 'GOMEZ',
  persona_telefono_principal: '3001234567', persona_telefono_alterno: null,
  persona_email: null, persona_documento_tipo: 'CC', persona_documento_num: '1090123456',
  persona_direccion: null, persona_barrio: 'Centro', persona_ciudad: 'Cucuta',
  persona_fecha_nacimiento: '1958-03-14', persona_genero: 'F'
};

function montar(props = {}) {
  return mount(EditarPersonaModal, {
    props: { open: true, persona: PERSONA, ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}
const campo = (w, label) => w.findAllComponents(BaseInput).find((c) => c.props('label') === label).find('input');
const guardar = async (w) => { await w.get('[data-testid="guardar"]').trigger('click'); await flushPromises(); };

beforeEach(() => {
  personasApi.update.mockReset();
  personasApi.update.mockResolvedValue({ data: {} });
});

describe('EditarPersonaModal', () => {
  it('abre con los datos actuales', () => {
    const w = montar();
    expect(campo(w, 'Nombres').element.value).toBe('MARTA');
    expect(campo(w, 'Teléfono principal').element.value).toBe('3001234567');
    expect(campo(w, 'Teléfono alterno').element.value).toBe('');
    expect(w.get('[data-testid="campo-documento-tipo"]').element.value).toBe('CC');
    expect(w.get('[data-testid="campo-nacimiento"]').element.value).toBe('1958-03-14');
    expect(w.get('[data-testid="campo-genero"]').element.value).toBe('F');
  });

  it('envía solo los campos que cambiaron, avisa y se cierra', async () => {
    const w = montar();
    await campo(w, 'Barrio').setValue('La Riviera');
    await w.get('[data-testid="campo-genero"]').setValue('');
    await guardar(w);
    expect(personasApi.update).toHaveBeenCalledWith(500, { persona_barrio: 'La Riviera', persona_genero: '' });
    expect(useToastStore().success).toHaveBeenCalledWith('Datos guardados');
    expect(w.emitted('guardado')).toHaveLength(1);
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('recorta los espacios y no cuenta como cambio un valor igual con espacios', async () => {
    const w = montar();
    await campo(w, 'Nombres').setValue('  MARTA  ');
    await campo(w, 'Barrio').setValue(' La Riviera ');
    await guardar(w);
    expect(personasApi.update).toHaveBeenCalledWith(500, { persona_barrio: 'La Riviera' });
  });

  it('sin cambios se cierra sin llamar al backend', async () => {
    const w = montar();
    await guardar(w);
    expect(personasApi.update).not.toHaveBeenCalled();
    expect(w.emitted('update:open')).toEqual([[false]]);
    expect(w.emitted('guardado')).toBeUndefined();
  });

  it('nombres vacíos: aviso y no guarda', async () => {
    const w = montar();
    await campo(w, 'Nombres').setValue(' ');
    await guardar(w);
    expect(useToastStore().warning).toHaveBeenCalledWith('Nombres requeridos');
    expect(personasApi.update).not.toHaveBeenCalled();
  });

  it('teléfono principal vacío: aviso y no guarda', async () => {
    const w = montar();
    await campo(w, 'Teléfono principal').setValue('');
    await guardar(w);
    expect(useToastStore().warning).toHaveBeenCalledWith('Teléfono principal requerido');
    expect(personasApi.update).not.toHaveBeenCalled();
  });

  it('teléfono de otra persona: mensaje en la ventana, sin toast y sigue abierta', async () => {
    personasApi.update.mockRejectedValue({ response: { status: 409, data: {
      error: 'DUPLICATE_PHONE', errors: { persona: { persona_nombre: 'JORGE', persona_apellido: 'PEREZ' } }
    } } });
    const w = montar();
    await campo(w, 'Teléfono principal').setValue('3009998877');
    await guardar(w);
    expect(w.get('[data-testid="error-duplicado"]').text()).toBe('Ese teléfono ya es de JORGE PEREZ');
    expect(useToastStore().error).not.toHaveBeenCalled();
    expect(w.emitted('update:open')).toBeUndefined();
  });

  it('otro error: aviso de error y sigue abierta con lo escrito', async () => {
    personasApi.update.mockRejectedValue({ response: { data: { message: 'Datos inválidos' } } });
    const w = montar();
    await campo(w, 'Email').setValue('marta@');
    await guardar(w);
    expect(useToastStore().error).toHaveBeenCalledWith('Datos inválidos');
    expect(w.emitted('update:open')).toBeUndefined();
    expect(campo(w, 'Email').element.value).toBe('marta@');
  });

  it('mientras guarda no envía dos veces', async () => {
    personasApi.update.mockReturnValue(new Promise(() => {}));
    const w = montar();
    await campo(w, 'Barrio').setValue('La Riviera');
    await w.get('[data-testid="guardar"]').trigger('click');
    await w.get('[data-testid="guardar"]').trigger('click');
    expect(personasApi.update).toHaveBeenCalledTimes(1);
  });

  describe('aviso del alterno', () => {
    const aviso = (w) => w.find('[data-testid="aviso-alterno"]');

    it('aparece al cambiar el principal con el alterno vacío', async () => {
      const w = montar();
      expect(aviso(w).exists()).toBe(false);
      await campo(w, 'Teléfono principal').setValue('3009998877');
      expect(aviso(w).text()).toBe('El número anterior quedará como alterno');
    });

    it('no aparece si el alterno tiene otro número', async () => {
      const w = montar({ persona: { ...PERSONA, persona_telefono_alterno: '3105556677' } });
      await campo(w, 'Teléfono principal').setValue('3009998877');
      expect(aviso(w).exists()).toBe(false);
    });

    it('aparece si el nuevo principal es el alterno (intercambio)', async () => {
      const w = montar({ persona: { ...PERSONA, persona_telefono_alterno: '3105556677' } });
      await campo(w, 'Teléfono principal').setValue('310 555 6677');
      expect(aviso(w).exists()).toBe(true);
    });

    it('no aparece si el principal solo cambió de formato', async () => {
      const w = montar();
      await campo(w, 'Teléfono principal').setValue('300 123 4567');
      expect(aviso(w).exists()).toBe(false);
    });
  });

  it('avisa en qué otras áreas está el cliente', () => {
    const w = montar({ otrasAreas: ['Servicio al cliente', 'PAP'] });
    expect(w.get('[data-testid="aviso-otras-areas"]').text())
      .toBe('Este cliente también está en Servicio al cliente, PAP; los cambios se verán allí.');
    expect(montar().find('[data-testid="aviso-otras-areas"]').exists()).toBe(false);
  });

  it('la fecha de nacimiento no admite días futuros', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T10:00:00'));
    const w = montar();
    expect(w.get('[data-testid="campo-nacimiento"]').attributes('max')).toBe('2026-11-30');
    vi.useRealTimers();
  });

  it('al reabrir descarta lo escrito y el mensaje de duplicado', async () => {
    personasApi.update.mockRejectedValue({ response: { data: { error: 'DUPLICATE_PHONE', errors: { persona: { persona_nombre: 'JORGE' } } } } });
    const w = montar();
    await campo(w, 'Teléfono principal').setValue('3009998877');
    await guardar(w);
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    expect(campo(w, 'Teléfono principal').element.value).toBe('3001234567');
    expect(w.find('[data-testid="error-duplicado"]').exists()).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/crm/__tests__/EditarPersonaModal.spec.js`
Expected: FAIL with "Failed to resolve import "@/components/crm/EditarPersonaModal.vue""

- [ ] **Step 3: Write the component** — `src/components/crm/EditarPersonaModal.vue`

```vue
<script setup>
/**
 * EditarPersonaModal — el asesor corrige los datos personales del cliente.
 *
 *   <EditarPersonaModal v-model:open="show" :persona="persona" :otras-areas="['PAP']" @guardado="cargar" />
 *
 * Envía solo los campos que cambiaron (PUT /personas/:id). El backend pasa el principal
 * anterior al alterno cuando este queda vacío o es el número nuevo, y registra cada
 * cambio. La persona es compartida entre áreas: el aviso lo recuerda.
 */
import { ref, computed, watch } from 'vue';
import dayjs from 'dayjs';
import { personasApi } from '@/api/personasApi';
import { useTelefono } from '@/composables/useTelefono';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  open:       { type: Boolean, required: true },
  persona:    { type: Object,  required: true },
  otrasAreas: { type: Array,   default: () => [] }
});
const emit = defineEmits(['update:open', 'guardado']);

const toast = useToastStore();
const { notify } = useApiError();
const { normalizar } = useTelefono();

const CAMPOS = [
  'persona_nombre', 'persona_apellido', 'persona_telefono_principal', 'persona_telefono_alterno',
  'persona_email', 'persona_documento_tipo', 'persona_documento_num', 'persona_direccion',
  'persona_barrio', 'persona_ciudad', 'persona_fecha_nacimiento', 'persona_genero'
];
const TIPOS_DOC = ['CC', 'CE', 'PAS', 'TI', 'NIT'];
const hoy = dayjs().format('YYYY-MM-DD');

const form = ref({});
const loading = ref(false);
const duplicado = ref('');

// Los datos como texto: null se ve vacío. La fecha va al campo date como día.
function inicial(p) {
  const f = {};
  for (const k of CAMPOS) f[k] = p?.[k] == null ? '' : String(p[k]);
  f.persona_fecha_nacimiento = f.persona_fecha_nacimiento.slice(0, 10);
  return f;
}

watch(() => props.open, (v) => {
  if (!v) return;
  form.value = inicial(props.persona);
  duplicado.value = '';
}, { immediate: true });

const cambios = computed(() => {
  const base = inicial(props.persona);
  const c = {};
  for (const k of CAMPOS) {
    const valor = (form.value[k] ?? '').trim();
    if (valor !== base[k].trim()) c[k] = valor;
  }
  return c;
});

// El backend pasa el principal anterior al alterno si este queda vacío o es el número nuevo.
const avisoAlterno = computed(() => {
  const nuevo = normalizar(form.value.persona_telefono_principal);
  if (!nuevo || nuevo === normalizar(props.persona?.persona_telefono_principal)) return false;
  const alterno = (form.value.persona_telefono_alterno ?? '').trim();
  return !alterno || normalizar(alterno) === nuevo;
});

function cerrar() { emit('update:open', false); }

async function guardar() {
  if (loading.value) return;
  if ((form.value.persona_nombre ?? '').trim().length < 2) { toast.warning('Nombres requeridos'); return; }
  if (!(form.value.persona_telefono_principal ?? '').trim()) { toast.warning('Teléfono principal requerido'); return; }
  const c = cambios.value;
  if (!Object.keys(c).length) { cerrar(); return; }

  loading.value = true;
  duplicado.value = '';
  try {
    await personasApi.update(props.persona.persona_id, c);
    toast.success('Datos guardados');
    emit('guardado');
    cerrar();
  } catch (e) {
    if (e?.response?.data?.error === 'DUPLICATE_PHONE') {
      const otra = e.response.data.errors?.persona || {};
      duplicado.value = `Ese teléfono ya es de ${[otra.persona_nombre, otra.persona_apellido].filter(Boolean).join(' ')}`.trim();
    } else {
      notify(e);
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" title="Editar datos del cliente" max-width="max-w-2xl" @close="cerrar">
    <p v-if="otrasAreas.length" data-testid="aviso-otras-areas"
       class="mb-3 p-3 rounded border-l-4 border-gold bg-gold/5 text-sm text-text2">
      Este cliente también está en {{ otrasAreas.join(', ') }}; los cambios se verán allí.
    </p>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <BaseInput v-model="form.persona_nombre" label="Nombres" required />
      <BaseInput v-model="form.persona_apellido" label="Apellidos" />
      <div>
        <BaseInput v-model="form.persona_telefono_principal" label="Teléfono principal" required inputmode="tel" />
        <p v-if="avisoAlterno" data-testid="aviso-alterno" class="mt-1 text-xs text-text3">El número anterior quedará como alterno</p>
        <p v-if="duplicado" data-testid="error-duplicado" class="mt-1 text-xs text-danger">{{ duplicado }}</p>
      </div>
      <BaseInput v-model="form.persona_telefono_alterno" label="Teléfono alterno" inputmode="tel" />
      <BaseInput v-model="form.persona_email" label="Email" type="email" />
      <div>
        <label class="sv-label" for="editar-persona-doc-tipo">Tipo de documento</label>
        <select id="editar-persona-doc-tipo" v-model="form.persona_documento_tipo" data-testid="campo-documento-tipo" class="sv-input">
          <option value="">Sin dato</option>
          <option v-for="t in TIPOS_DOC" :key="t" :value="t">{{ t }}</option>
        </select>
      </div>
      <BaseInput v-model="form.persona_documento_num" label="Número de documento" />
      <BaseInput v-model="form.persona_ciudad" label="Ciudad" />
      <BaseInput v-model="form.persona_direccion" label="Dirección" class="sm:col-span-2" />
      <BaseInput v-model="form.persona_barrio" label="Barrio" />
      <div>
        <label class="sv-label" for="editar-persona-nacimiento">Fecha de nacimiento</label>
        <input id="editar-persona-nacimiento" v-model="form.persona_fecha_nacimiento" type="date" :max="hoy"
               data-testid="campo-nacimiento" class="sv-input" />
      </div>
      <div>
        <label class="sv-label" for="editar-persona-genero">Género</label>
        <select id="editar-persona-genero" v-model="form.persona_genero" data-testid="campo-genero" class="sv-input">
          <option value="">Sin dato</option>
          <option value="M">Masculino</option>
          <option value="F">Femenino</option>
          <option value="N">No informa</option>
        </select>
      </div>
    </div>

    <template #footer>
      <BaseButton variant="secondary" @click="cerrar">Cancelar</BaseButton>
      <BaseButton variant="primary" :loading="loading" data-testid="guardar" @click="guardar">Guardar</BaseButton>
    </template>
  </BaseModal>
</template>
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/crm/__tests__/EditarPersonaModal.spec.js`
Expected: PASS (16 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/crm/EditarPersonaModal.vue src/components/crm/__tests__/EditarPersonaModal.spec.js
git commit -m "feat(prenec): ventana para que el asesor corrija los datos personales del cliente"
```

---

### Task 5: Ventanas de datos comerciales y de productos

**Files:**
- Create: `src/components/crm/EditarComercialModal.vue`
- Create: `src/components/crm/EditarProductosModal.vue`
- Test: `src/components/crm/__tests__/EditarComercialModal.spec.js`
- Test: `src/components/crm/__tests__/EditarProductosModal.spec.js`

**Interfaces:**
- Consumes:
  - `useProspectosStore().actualizar(id, data)` (ya existe; `PUT /prospectos/:id` y refresca `activo`);
  - `prospectosApi.actualizarProductos(id, productos)` (ya existe);
  - `useConfigStore().actual.fuentes` (`fuente_id`, `fuente_nombre`, `fuente_activa`) y `.puntos` (`punto_id`, `punto_codigo`, `punto_nombre`, `punto_activo`);
  - `SelectorProductos` (props `modelValue: [{ prod_id, es_principal, nota }]`, `productos` y `actuales`).
- Produces:
  - `EditarComercialModal`: props `open` y `prospecto`;
  - `EditarProductosModal`: props `open`, `prospecto` y `productos` (catálogo del área, por defecto `[]`);
  - las dos emiten `update:open` y `guardado`.

- [ ] **Step 1: Write the failing tests**

`src/components/crm/__tests__/EditarComercialModal.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useProspectosStore } from '@/stores/useProspectosStore';
import { useConfigStore } from '@/stores/useConfigStore';
import { useToastStore } from '@/stores/useToastStore';
import EditarComercialModal from '@/components/crm/EditarComercialModal.vue';

enableAutoUnmount(afterEach);

const FUENTES = [
  { fuente_id: 4, fuente_nombre: 'Referido', fuente_activa: 1 },
  { fuente_id: 5, fuente_nombre: 'Encuestas', fuente_activa: 1 },
  { fuente_id: 6, fuente_nombre: 'Vieja', fuente_activa: 0 }
];
const PUNTOS = [
  { punto_id: 2, punto_codigo: 'GC', punto_nombre: 'Gran Colombia', punto_activo: 1 },
  { punto_id: 7, punto_codigo: 'TELE', punto_nombre: 'Telemercadeo', punto_activo: 1 },
  { punto_id: 8, punto_codigo: 'OLD', punto_nombre: 'Cerrado', punto_activo: 0 }
];
const PROSP = {
  prosp_id: 900, prosp_fuente_id: 4, prosp_punto_id: 2, prosp_prioridad: 3,
  prosp_nota_inicial: 'Llamar en la tarde',
  punto: { punto_id: 2, punto_codigo: 'GC', punto_nombre: 'Gran Colombia' },
  fuente: { fuente_id: 4, fuente_nombre: 'Referido' }
};

function montar(prospecto = PROSP) {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useConfigStore().actual = { fuentes: FUENTES, puntos: PUNTOS };
  const w = mount(EditarComercialModal, {
    props: { open: true, prospecto },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  return { w, store: useProspectosStore(), toast: useToastStore() };
}
const sel = (w, id) => w.get(`[data-testid="${id}"]`);
const textos = (w, id) => sel(w, id).findAll('option').map((o) => o.text());
const guardar = async (w) => { await w.get('[data-testid="guardar"]').trigger('click'); await flushPromises(); };

describe('EditarComercialModal', () => {
  it('abre con los valores actuales', () => {
    const { w } = montar();
    expect(sel(w, 'campo-fuente').element.value).toBe('4');
    expect(sel(w, 'campo-punto').element.value).toBe('2');
    expect(w.get('[data-testid="campo-prioridad"] select').element.value).toBe('3');
    expect(w.get('[data-testid="campo-nota"] textarea').element.value).toBe('Llamar en la tarde');
  });

  it('ofrece las fuentes y los puntos activos del área, y la opción de dejarlos vacíos', () => {
    const { w } = montar();
    expect(textos(w, 'campo-fuente')).toEqual(['Sin fuente', 'Referido', 'Encuestas']);
    expect(textos(w, 'campo-punto')).toEqual(['Sin punto', 'GC — Gran Colombia', 'TELE — Telemercadeo']);
  });

  it('un punto que ya tenía y no está en la lista sigue como opción', () => {
    const { w } = montar({ ...PROSP, prosp_punto_id: 9, punto: { punto_id: 9, punto_codigo: 'PARQUE', punto_nombre: 'Parque' } });
    expect(textos(w, 'campo-punto')).toContain('PARQUE — Parque');
    expect(sel(w, 'campo-punto').element.value).toBe('9');
  });

  it('envía solo lo que cambió, con números y null', async () => {
    const { w, store, toast } = montar();
    await sel(w, 'campo-punto').setValue('');
    await w.get('[data-testid="campo-prioridad"] select').setValue('2');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_punto_id: null, prosp_prioridad: 2 });
    expect(toast.success).toHaveBeenCalledWith('Datos guardados');
    expect(w.emitted('guardado')).toHaveLength(1);
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('cambiar la fuente la envía como número', async () => {
    const { w, store } = montar();
    await sel(w, 'campo-fuente').setValue('5');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_fuente_id: 5 });
  });

  it('la nota se envía sin espacios sobrantes', async () => {
    const { w, store } = montar();
    await w.get('[data-testid="campo-nota"] textarea').setValue('  Llamar en la mañana ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_nota_inicial: 'Llamar en la mañana' });
  });

  it('sin cambios se cierra sin llamar al backend', async () => {
    const { w, store } = montar();
    await guardar(w);
    expect(store.actualizar).not.toHaveBeenCalled();
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('error: aviso y sigue abierta', async () => {
    const { w, store, toast } = montar();
    store.actualizar.mockRejectedValue({ response: { data: { message: 'Fuera de tu grupo' } } });
    await w.get('[data-testid="campo-prioridad"] select').setValue('1');
    await guardar(w);
    expect(toast.error).toHaveBeenCalledWith('Fuera de tu grupo');
    expect(w.emitted('update:open')).toBeUndefined();
  });
});
```

`src/components/crm/__tests__/EditarProductosModal.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { actualizarProductos: vi.fn() } }));

import { prospectosApi } from '@/api/prospectosApi';
import { useToastStore } from '@/stores/useToastStore';
import SelectorProductos from '@/components/crm/SelectorProductos.vue';
import EditarProductosModal from '@/components/crm/EditarProductosModal.vue';

enableAutoUnmount(afterEach);

const ACTUALES = [
  { pp_id: 1, pp_prod_id: 10, pp_es_principal: 1, pp_nota: null, producto: { prod_id: 10, prod_nombre: 'Servicio' } },
  { pp_id: 2, pp_prod_id: 11, pp_es_principal: 0, pp_nota: 'para la mamá', producto: { prod_id: 11, prod_nombre: 'Cremación' } }
];
const CATALOGO = [{ prod_id: 10 }, { prod_id: 11 }, { prod_id: 12 }];
const PROSP = { prosp_id: 900, productos: ACTUALES };

function montar(prospecto = PROSP) {
  return mount(EditarProductosModal, {
    props: { open: true, prospecto, productos: CATALOGO },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true, SelectorProductos: true } }
  });
}
const selector = (w) => w.findComponent(SelectorProductos);
const guardar = async (w) => { await w.get('[data-testid="guardar"]').trigger('click'); await flushPromises(); };

beforeEach(() => {
  prospectosApi.actualizarProductos.mockReset();
  prospectosApi.actualizarProductos.mockResolvedValue({ data: {} });
});

describe('EditarProductosModal', () => {
  it('el selector arranca con los productos actuales, el catálogo y las filas guardadas', () => {
    const w = montar();
    expect(selector(w).props('modelValue')).toEqual([
      { prod_id: 10, es_principal: true, nota: null },
      { prod_id: 11, es_principal: false, nota: 'para la mamá' }
    ]);
    expect(selector(w).props('productos')).toEqual(CATALOGO);
    expect(selector(w).props('actuales')).toEqual(ACTUALES);
  });

  it('sin productos arranca vacío', () => {
    const w = montar({ prosp_id: 900 });
    expect(selector(w).props('modelValue')).toEqual([]);
  });

  it('envía la lista nueva, avisa y se cierra', async () => {
    const w = montar();
    const nueva = [{ prod_id: 12, es_principal: true, nota: null }];
    await selector(w).vm.$emit('update:modelValue', nueva);
    await guardar(w);
    expect(prospectosApi.actualizarProductos).toHaveBeenCalledWith(900, nueva);
    expect(useToastStore().success).toHaveBeenCalledWith('Datos guardados');
    expect(w.emitted('guardado')).toHaveLength(1);
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('la misma lista en otro orden no llama al backend', async () => {
    const w = montar();
    await selector(w).vm.$emit('update:modelValue', [
      { prod_id: 11, es_principal: false, nota: 'para la mamá' },
      { prod_id: 10, es_principal: true, nota: null }
    ]);
    await guardar(w);
    expect(prospectosApi.actualizarProductos).not.toHaveBeenCalled();
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('cambiar solo el principal sí guarda', async () => {
    const w = montar();
    await selector(w).vm.$emit('update:modelValue', [
      { prod_id: 10, es_principal: false, nota: null },
      { prod_id: 11, es_principal: true, nota: 'para la mamá' }
    ]);
    await guardar(w);
    expect(prospectosApi.actualizarProductos).toHaveBeenCalledTimes(1);
  });

  it('error: aviso y sigue abierta', async () => {
    prospectosApi.actualizarProductos.mockRejectedValue({ response: { data: { message: 'Solo puede haber un producto principal' } } });
    const w = montar();
    await selector(w).vm.$emit('update:modelValue', []);
    await guardar(w);
    expect(useToastStore().error).toHaveBeenCalledWith('Solo puede haber un producto principal');
    expect(w.emitted('update:open')).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/crm/__tests__/EditarComercialModal.spec.js src/components/crm/__tests__/EditarProductosModal.spec.js`
Expected: FAIL with "Failed to resolve import" for both components

- [ ] **Step 3: Write `src/components/crm/EditarComercialModal.vue`**

```vue
<script setup>
/**
 * EditarComercialModal — fuente, punto, prioridad y nota inicial del prospecto.
 *
 *   <EditarComercialModal v-model:open="show" :prospecto="p" @guardado="cargar" />
 *
 * Envía solo lo que cambió con useProspectosStore().actualizar (PUT /prospectos/:id),
 * que además refresca la ficha activa. Los puntos son los del área (config.actual.puntos:
 * en Prenecesidad incluye Telemercadeo). Fuente o punto vacío se envía como null.
 */
import { ref, computed, watch } from 'vue';
import { useProspectosStore } from '@/stores/useProspectosStore';
import { useConfigStore } from '@/stores/useConfigStore';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  open:      { type: Boolean, required: true },
  prospecto: { type: Object,  required: true }
});
const emit = defineEmits(['update:open', 'guardado']);

const store = useProspectosStore();
const config = useConfigStore();
const toast = useToastStore();
const { notify } = useApiError();

const form = ref({});
const loading = ref(false);

const OPC_PRIORIDAD = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }));

// Si el prospecto tiene una fuente o un punto que ya no está en la lista, se agrega
// al principio para que se vea y no se pierda al guardar otros datos.
function conActual(opciones, id, etiqueta) {
  if (id == null || opciones.some((o) => o.value === String(id))) return opciones;
  return [{ value: String(id), label: etiqueta }, ...opciones];
}

const opcFuentes = computed(() => conActual(
  (config.actual?.fuentes || []).filter((f) => f.fuente_activa)
    .map((f) => ({ value: String(f.fuente_id), label: f.fuente_nombre })),
  props.prospecto?.prosp_fuente_id,
  props.prospecto?.fuente?.fuente_nombre || `Fuente ${props.prospecto?.prosp_fuente_id}`
));

const opcPuntos = computed(() => conActual(
  (config.actual?.puntos || []).filter((p) => p.punto_activo)
    .map((p) => ({ value: String(p.punto_id), label: `${p.punto_codigo} — ${p.punto_nombre}` })),
  props.prospecto?.prosp_punto_id,
  props.prospecto?.punto ? `${props.prospecto.punto.punto_codigo} — ${props.prospecto.punto.punto_nombre}` : `Punto ${props.prospecto?.prosp_punto_id}`
));

function inicial(p) {
  return {
    prosp_fuente_id:    p?.prosp_fuente_id == null ? '' : String(p.prosp_fuente_id),
    prosp_punto_id:     p?.prosp_punto_id == null ? '' : String(p.prosp_punto_id),
    prosp_prioridad:    String(p?.prosp_prioridad ?? 3),
    prosp_nota_inicial: p?.prosp_nota_inicial ?? ''
  };
}

watch(() => props.open, (v) => {
  if (v) form.value = inicial(props.prospecto);
}, { immediate: true });

const cambios = computed(() => {
  const base = inicial(props.prospecto);
  const f = form.value;
  const c = {};
  if (f.prosp_fuente_id !== base.prosp_fuente_id) c.prosp_fuente_id = f.prosp_fuente_id ? Number(f.prosp_fuente_id) : null;
  if (f.prosp_punto_id !== base.prosp_punto_id) c.prosp_punto_id = f.prosp_punto_id ? Number(f.prosp_punto_id) : null;
  if (f.prosp_prioridad !== base.prosp_prioridad) c.prosp_prioridad = Number(f.prosp_prioridad);
  const nota = (f.prosp_nota_inicial ?? '').trim();
  if (nota !== base.prosp_nota_inicial.trim()) c.prosp_nota_inicial = nota;
  return c;
});

function cerrar() { emit('update:open', false); }

async function guardar() {
  if (loading.value) return;
  const c = cambios.value;
  if (!Object.keys(c).length) { cerrar(); return; }
  loading.value = true;
  try {
    await store.actualizar(props.prospecto.prosp_id, c);
    toast.success('Datos guardados');
    emit('guardado');
    cerrar();
  } catch (e) {
    notify(e);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" title="Editar datos comerciales" @close="cerrar">
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label class="sv-label" for="editar-comercial-fuente">Fuente</label>
        <select id="editar-comercial-fuente" v-model="form.prosp_fuente_id" data-testid="campo-fuente" class="sv-input">
          <option value="">Sin fuente</option>
          <option v-for="o in opcFuentes" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </div>
      <div>
        <label class="sv-label" for="editar-comercial-punto">Punto</label>
        <select id="editar-comercial-punto" v-model="form.prosp_punto_id" data-testid="campo-punto" class="sv-input">
          <option value="">Sin punto</option>
          <option v-for="o in opcPuntos" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </div>
      <BaseSelect v-model="form.prosp_prioridad" label="Prioridad (1-5)" :options="OPC_PRIORIDAD" data-testid="campo-prioridad" />
    </div>
    <BaseTextarea v-model="form.prosp_nota_inicial" label="Nota inicial" class="mt-3" data-testid="campo-nota" />

    <template #footer>
      <BaseButton variant="secondary" @click="cerrar">Cancelar</BaseButton>
      <BaseButton variant="primary" :loading="loading" data-testid="guardar" @click="guardar">Guardar</BaseButton>
    </template>
  </BaseModal>
</template>
```

- [ ] **Step 4: Write `src/components/crm/EditarProductosModal.vue`**

```vue
<script setup>
/**
 * EditarProductosModal — los productos de interés del prospecto.
 *
 *   <EditarProductosModal v-model:open="show" :prospecto="p" :productos="productosArea" @guardado="cargar" />
 *
 * Usa SelectorProductos, el mismo del alta. Guarda con PUT /prospectos/:id/productos,
 * que conserva el precio ofrecido de los que siguen. Si la lista no cambió
 * (productos, principal y notas), se cierra sin llamar al backend.
 */
import { ref, watch } from 'vue';
import { prospectosApi } from '@/api/prospectosApi';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import SelectorProductos from '@/components/crm/SelectorProductos.vue';

const props = defineProps({
  open:      { type: Boolean, required: true },
  prospecto: { type: Object,  required: true },
  productos: { type: Array,   default: () => [] }
});
const emit = defineEmits(['update:open', 'guardado']);

const toast = useToastStore();
const { notify } = useApiError();

const lista = ref([]);
const loading = ref(false);

function inicial(p) {
  return (p?.productos || []).map((pp) => ({
    prod_id: pp.pp_prod_id, es_principal: !!pp.pp_es_principal, nota: pp.pp_nota ?? null
  }));
}

// Para comparar sin importar el orden.
const firma = (l) => JSON.stringify(l.map((x) => [Number(x.prod_id), !!x.es_principal, x.nota || ''])
  .sort((a, b) => a[0] - b[0]));

watch(() => props.open, (v) => {
  if (v) lista.value = inicial(props.prospecto);
}, { immediate: true });

function cerrar() { emit('update:open', false); }

async function guardar() {
  if (loading.value) return;
  if (firma(lista.value) === firma(inicial(props.prospecto))) { cerrar(); return; }
  loading.value = true;
  try {
    await prospectosApi.actualizarProductos(props.prospecto.prosp_id, lista.value);
    toast.success('Datos guardados');
    emit('guardado');
    cerrar();
  } catch (e) {
    notify(e);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" title="Editar productos de interés" max-width="max-w-2xl" @close="cerrar">
    <SelectorProductos v-model="lista" :productos="productos" :actuales="prospecto.productos || []" />

    <template #footer>
      <BaseButton variant="secondary" @click="cerrar">Cancelar</BaseButton>
      <BaseButton variant="primary" :loading="loading" data-testid="guardar" @click="guardar">Guardar</BaseButton>
    </template>
  </BaseModal>
</template>
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/components/crm/__tests__/EditarComercialModal.spec.js src/components/crm/__tests__/EditarProductosModal.spec.js`
Expected: PASS (14 tests)

- [ ] **Step 6: Commit**

```bash
git add src/components/crm/EditarComercialModal.vue src/components/crm/EditarProductosModal.vue src/components/crm/__tests__/EditarComercialModal.spec.js src/components/crm/__tests__/EditarProductosModal.spec.js
git commit -m "feat(prenec): ventanas para corregir los datos comerciales y los productos de interés"
```

---

### Task 6: Ficha: botones "Editar" y las tres ventanas

**Files:**
- Modify: `src/views/prenecesidad/FichaCliente.vue`
- Test: `src/views/prenecesidad/__tests__/FichaCliente.editar.spec.js`

**Interfaces:**
- Consumes: `EditarPersonaModal` (Task 4); `EditarComercialModal` y `EditarProductosModal` (Task 5). Props y eventos como en sus bloques Interfaces.
- Produces: nada que usen otras tareas.

- [ ] **Step 1: Write the failing test** — `src/views/prenecesidad/__tests__/FichaCliente.editar.spec.js`

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '900' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  RouterLink: { template: '<a><slot /></a>' }
}));
vi.mock('@/api/salasApi', () => ({ salasApi: { obtener: vi.fn() } }));
vi.mock('@/api/personasApi', () => ({ personasApi: { prospectosActivos: vi.fn(async () => ({ data: [] })) } }));

import { personasApi } from '@/api/personasApi';
import { useProspectosStore } from '@/stores/useProspectosStore';
import { useConfigStore } from '@/stores/useConfigStore';
import FichaCliente from '@/views/prenecesidad/FichaCliente.vue';
import EditarPersonaModal from '@/components/crm/EditarPersonaModal.vue';
import EditarComercialModal from '@/components/crm/EditarComercialModal.vue';
import EditarProductosModal from '@/components/crm/EditarProductosModal.vue';

enableAutoUnmount(afterEach);

const PERSONA = { persona_id: 500, persona_nombre: 'Marta', persona_telefono_principal: '3001234567' };

async function montar({ productos = [], catalogo = [] } = {}) {
  const activo = {
    prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_prioridad: 3, productos,
    persona: PERSONA, asesor: {}, estado: { estado_nombre: 'Nuevo' }
  };
  const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { activo } } });
  useConfigStore().actual = { productos: catalogo };
  const w = mount(FichaCliente, {
    global: {
      plugins: [pinia],
      stubs: { teleport: true, RegistrarGestion: true, AgendarProximaModal: true, ReasignarProspectoModal: true,
        ProspectosCrossArea: true, QuickActionRow: true, HistorialItem: true, VentasCliente: true,
        EditarPersonaModal: true, EditarComercialModal: true, EditarProductosModal: true }
    }
  });
  await flushPromises();
  return w;
}

describe('FichaCliente: editar datos', () => {
  it.each([
    ['editar-contacto', EditarPersonaModal],
    ['editar-comercial', EditarComercialModal],
    ['editar-productos', EditarProductosModal]
  ])('el botón %s abre su ventana', async (testid, Ventana) => {
    const w = await montar();
    expect(w.get(`[data-testid="${testid}"]`).text()).toBe('✏️ Editar');
    expect(w.findComponent(Ventana).props('open')).toBe(false);
    await w.get(`[data-testid="${testid}"]`).trigger('click');
    expect(w.findComponent(Ventana).props('open')).toBe(true);
  });

  it('la ventana de datos personales recibe la persona y las otras áreas, sin repetir ni la propia', async () => {
    personasApi.prospectosActivos.mockResolvedValueOnce({ data: [
      { prosp_id: 900, prosp_area_id: 1, area: { area_nombre: 'Prenecesidad' } },
      { prosp_id: 901, prosp_area_id: 2, area: { area_nombre: 'Servicio al cliente' } },
      { prosp_id: 902, prosp_area_id: 2, area: { area_nombre: 'Servicio al cliente' } },
      { prosp_id: 903, prosp_area_id: 3, area: { area_nombre: 'PAP' } }
    ] });
    const w = await montar();
    const v = w.findComponent(EditarPersonaModal);
    expect(v.props('persona')).toEqual(PERSONA);
    expect(v.props('otrasAreas')).toEqual(['Servicio al cliente', 'PAP']);
  });

  it('la ventana de productos recibe el catálogo activo del área', async () => {
    const w = await montar({ catalogo: [
      { prod_id: 10, prod_area_id: 1, prod_activo: 1 },
      { prod_id: 11, prod_area_id: 1, prod_activo: 0 },
      { prod_id: 20, prod_area_id: 2, prod_activo: 1 }
    ] });
    expect(w.findComponent(EditarProductosModal).props('productos').map((x) => x.prod_id)).toEqual([10]);
  });

  it('sin productos la tarjeta se muestra y dice "Sin productos de interés"', async () => {
    const w = await montar();
    expect(w.get('[data-testid="sin-productos"]').text()).toBe('Sin productos de interés');
    expect(w.find('[data-testid="editar-productos"]').exists()).toBe(true);
  });

  it('con productos no muestra el texto de vacío', async () => {
    const w = await montar({ productos: [{ pp_id: 1, pp_prod_id: 10, pp_es_principal: 1, producto: { prod_nombre: 'Servicio' } }] });
    expect(w.find('[data-testid="sin-productos"]').exists()).toBe(false);
    expect(w.findAll('[data-testid="interes"]')).toHaveLength(1);
  });

  it.each([EditarPersonaModal, EditarComercialModal, EditarProductosModal])('al guardar una ventana la ficha recarga', async (Ventana) => {
    const w = await montar();
    const store = useProspectosStore();
    const antes = store.fetchOne.mock.calls.length;
    w.findComponent(Ventana).vm.$emit('guardado');
    await flushPromises();
    expect(store.fetchOne.mock.calls.length).toBe(antes + 1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/views/prenecesidad/__tests__/FichaCliente.editar.spec.js`
Expected: FAIL. No existen los botones `editar-*` ni las ventanas en la ficha.

- [ ] **Step 3: Modify `src/views/prenecesidad/FichaCliente.vue`**

**Imports.** Debajo de `import ReasignarProspectoModal from '@/components/crm/ReasignarProspectoModal.vue';`:

```js
import EditarPersonaModal from '@/components/crm/EditarPersonaModal.vue';
import EditarComercialModal from '@/components/crm/EditarComercialModal.vue';
import EditarProductosModal from '@/components/crm/EditarProductosModal.vue';
```

**Estado.** Debajo de `const showReasignar = ref(false);`:

```js
const showEditarPersona = ref(false);
const showEditarComercial = ref(false);
const showEditarProductos = ref(false);
```

**Otras áreas.** Debajo de `const versionVentas = ref(0);`:

```js
// Otras áreas donde el cliente tiene prospectos activos: aviso al editar sus datos personales.
const otrasAreas = computed(() => [...new Set(otrosProspectos.value
  .filter((o) => o.prosp_area_id !== p.value?.prosp_area_id)
  .map((o) => o.area?.area_nombre)
  .filter(Boolean))]);
```

**Título de Contacto.** En la tarjeta Contacto, reemplazar `<h3 class="text-xs text-text3 uppercase tracking-wide mb-2">Contacto</h3>` por:

```html
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-xs text-text3 uppercase tracking-wide">Contacto</h3>
            <button v-if="persona" type="button" data-testid="editar-contacto" aria-label="Editar datos de contacto"
                    class="text-xs text-gold hover:text-gold-bright font-semibold" @click="showEditarPersona = true">✏️ Editar</button>
          </div>
```

**Título de Comercial.** En la tarjeta Comercial, reemplazar `<h3 class="text-xs text-text3 uppercase tracking-wide mb-2">Comercial</h3>` por:

```html
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-xs text-text3 uppercase tracking-wide">Comercial</h3>
            <button type="button" data-testid="editar-comercial" aria-label="Editar datos comerciales"
                    class="text-xs text-gold hover:text-gold-bright font-semibold" @click="showEditarComercial = true">✏️ Editar</button>
          </div>
```

**Tarjeta de productos.** Reemplazar la sección completa, desde `<!-- Productos -->` hasta su `</section>`, por:

```html
      <!-- Productos -->
      <section class="sv-card p-4 mb-4">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs text-text3 uppercase tracking-wide">Productos de interés</h3>
          <button type="button" data-testid="editar-productos" aria-label="Editar productos de interés"
                  class="text-xs text-gold hover:text-gold-bright font-semibold" @click="showEditarProductos = true">✏️ Editar</button>
        </div>
        <div v-if="p.productos?.length" class="flex flex-wrap gap-2">
          <span v-for="pp in p.productos" :key="pp.pp_id" data-testid="interes"
                class="px-3 py-1 text-xs rounded-full bg-gold/10 text-gold border border-gold/30 font-semibold">
            <span v-if="pp.pp_es_principal">⭐</span>
            {{ pp.producto?.prod_nombre }}
            <span v-if="detalleInteres(pp)" class="font-normal">· {{ detalleInteres(pp) }}</span>
          </span>
        </div>
        <p v-else data-testid="sin-productos" class="text-sm text-text3">Sin productos de interés</p>
      </section>
```

**Ventanas.** Debajo de `<ReasignarProspectoModal :open="showReasignar" ... />`, antes de `</template>`:

```html
      <EditarPersonaModal v-if="persona" v-model:open="showEditarPersona" :persona="persona"
                          :otras-areas="otrasAreas" @guardado="cargar" />
      <EditarComercialModal v-model:open="showEditarComercial" :prospecto="p" @guardado="cargar" />
      <EditarProductosModal v-model:open="showEditarProductos" :prospecto="p" :productos="productosArea"
                            @guardado="cargar" />
```

- [ ] **Step 4: Run the ficha tests and the whole suite**

Run: `npx vitest run src/views/prenecesidad/__tests__/`
Expected: PASS, el archivo nuevo y los `FichaCliente.*.spec.js` que ya existen.

Run: `npx vitest run`
Expected: PASS; todo en verde.

Run: `npm run build`
Expected: compila sin errores.

- [ ] **Step 5: Commit**

```bash
git add src/views/prenecesidad/FichaCliente.vue src/views/prenecesidad/__tests__/FichaCliente.editar.spec.js
git commit -m "feat(prenec): botones Editar en la ficha para datos personales, comerciales y productos"
```

---

### Task 7: Verificación local (la hace el controlador, no un subagente)

- [ ] **Migración en Docker (MySQL 8):**
  - Una tabla `sv_org_usuarios(usr_id INT PRIMARY KEY)` mínima.
  - Correr la `030` dos veces: la segunda no da error.
  - Insertar una fila con un usuario que existe; una con un usuario que no existe falla por la FK.
  - Comprobar el índice `idx_cd_entidad` en `information_schema.STATISTICS`.
  - Después, `docker rm -fv`.
- [ ] **Servicios contra Docker** (como `ajustes/bootstrap.js` del bloque anterior):
  - Sincronizar solo los modelos que se usan: `SvUsuario`, `SvPersona`, `SvProspecto`, `SvPunto`, `SvFuente`, `SvProducto`, `SvProspectoProducto` y `SvCambioDato`. Sin claves foráneas globales.
  - `personas.actualizar` con cambio de principal: el alterno recibe el anterior y la tabla tiene sus filas.
  - `prospectos.actualizar` con punto: la fila lleva el nombre del punto.
  - `actualizarProductos`: la fila tiene los códigos y el `*`.
  - Un duplicado de teléfono no deja filas.
- [ ] **Backend:** `npx jest --silent` completo; solo fallan las suites de la base.
- [ ] **Frontend:** `npx vitest run` y `npm run build` en verde.
- [ ] Preparar para Workbench `1_antes.sql`, `2_migracion_030.sql` (con `USE serfuweb;` y `SET SESSION lock_wait_timeout = 5;`) y `3_despues.sql` en el scratchpad `wb030/`.
