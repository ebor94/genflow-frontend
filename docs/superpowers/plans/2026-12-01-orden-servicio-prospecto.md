# Número de orden (contrato) del prospecto — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Campo opcional "Número de orden (contrato)" en los datos comerciales del prospecto. La ficha muestra los datos de esa orden del ERP Karingsoft, como en `/prenec/salas`.

**Architecture:** La columna `sv_crm_prospectos.prosp_orden_servicio` es VARCHAR(20).
- Se escribe al crear y al editar el prospecto. Al atender desde Salas se copia el contrato del homenaje si estaba vacía.
- Una ruta nueva, `GET /api/sv/prospectos/:id/orden-servicio`, reutiliza la lectura del ERP de salas, con su tope de 10 s. Además trae el contratante (el cotizante de la orden) y las exequias de Homenajes360 de ese contrato.
- La ficha pide esa ruta después de cargar, con el componente nuevo `OrdenServicioCliente`. Ese componente reutiliza `DatosServicio`.

**Tech Stack:**
- Backend `mantix-backend`: Express 4, Sequelize 6 (MySQL), Joi 18, Jest y supertest. El ERP se lee con mssql, pero en las pruebas va simulado.
- GenFlow `crm-frontend`: Vue 3 `<script setup>`, Pinia, Vitest (happy-dom), @vue/test-utils y @pinia/testing.

**Spec:** `docs/superpowers/specs/2026-12-01-orden-servicio-prospecto-design.md` (commit 57febcd).

## Global Constraints

### Dónde se trabaja

- **Backend, tareas 1 a 5:** worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-orden-erp`, rama `feat/orden-servicio-prospecto`, desde origin/main d43d658.
- **GenFlow, tareas 6 y 7:** worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-orden-erp`, rama `feat/orden-servicio-prospecto`, desde main 50b9f52.
- `node_modules` ya está enlazado en los dos worktrees. No hay que instalar nada.

### Lo que nunca se hace

- No hacer push, no desplegar, no correr la migración. Todo eso lo hace el usuario.
- No arrancar `server.js` ni `sequelize.sync`, y no conectarse a la base compartida ni al ERP. Las pruebas usan solo dobles (`jest.mock`, `vi.mock`).
- No correr comandos que esperen entrada por la terminal: nada de `cat > archivo` sin heredoc cerrado, ni editores interactivos.

### Comandos

- **Pruebas del backend:** `npx jest <ruta>`, dentro del worktree del backend.
- **Pruebas de GenFlow:** `npx vitest run <ruta>`, dentro del worktree de GenFlow.

### Commits

- En español.
- Cada uno termina con la línea `Co-Authored-By:` **de tu propio modelo**, por ejemplo `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

### Valores fijos

- **Nombre de la columna y del campo en toda la pila:** `prosp_orden_servicio`, `VARCHAR(20)`.
- **Ruta nueva:** `GET /api/sv/prospectos/:id/orden-servicio`.
- **Textos exactos de la interfaz:**
  - "Número de orden (contrato)" (etiqueta del campo)
  - "Ej. 42662" (ejemplo del campo)
  - "N.º de orden" (fila de la ficha)
  - "Contrato {número}" (título de la tarjeta)
  - "Contratante:"
  - "Sin nombre registrado"
  - "No se pudieron leer los datos del ERP."
  - "No se pudieron cargar los datos de la orden."
  - "El ERP no tiene la orden {número}. Revisa el número."
  - "Reintentar"
- **Mensaje del ERP en el backend:** `'No se pudieron leer los datos del ERP.'` (la constante `ERP_ERROR` que ya existe).
- **Etiquetas de log:**
  - salas sigue con `[SALA_SERVICIOS]`;
  - la ficha del prospecto usa `[PROSPECTO_ORDEN]`.
  - Los logs nunca llevan nombres ni teléfonos.

### Salas no cambia

- `resumenServicios(contratos)` sin opciones arma exactamente el mismo SQL de hoy y devuelve el mismo resultado.
- `datosServicio.armar` sigue llamando `resumenServicios(contratos)` con un solo argumento.

### Datos de prueba

- Ficticios: `MARTA GOMEZ RUIZ`, `3001234567`, contratos `42662`, `C-9`.
- Nunca datos reales de clientes.

---

## Estructura de archivos

### Backend (`mantix-backend`)

| Archivo | Qué cambia |
|---|---|
| `src/sv/migrations/032_prospecto_orden_servicio.sql` | Nuevo. Agrega la columna de forma idempotente. |
| `src/sv/utils/ordenServicio.js` | Nuevo. Largo máximo, patrón sin espacios y `ordenServicioValida()`. |
| `src/sv/models/Prospecto.js` | Atributo `prosp_orden_servicio`. |
| `src/sv/validations/crm.validation.js` | Campo en `prospectos.create` y en `prospectos.update`. |
| `src/sv/services/prospectos.service.js` | `crear`, `actualizar` (con registro de cambios) y la función nueva `obtenerOrdenServicio`. |
| `src/sv/services/salas.service.js` | `atender` copia el contrato del homenaje. |
| `src/h360/services/karingsoft.service.js` | Opción `{ conContratante }` en `resumenServicios`. |
| `src/sv/services/homenajesSala.repo.js` | `asistenciasConContrato(contrato)`. |
| `src/sv/services/datosServicio.js` | `deContrato(contrato)`. `leerErp` recibe la lectura y su etiqueta. |
| `src/sv/controllers/prospectos.controller.js` | Manejador `ordenServicio`. |
| `src/sv/routes/prospectos.routes.js` | `GET /:id/orden-servicio`. |

### GenFlow (`crm-frontend`)

| Archivo | Qué cambia |
|---|---|
| `src/utils/ordenServicio.js` | Nuevo. `MAX_ORDEN_SERVICIO` y `limpiarOrden()`. |
| `src/api/prospectosApi.js` | `ordenServicio(id)`. |
| `src/components/crm/NuevoProspecto.vue` | Campo en "Datos comerciales". |
| `src/components/crm/EditarComercialModal.vue` | Campo en la edición. |
| `src/components/crm/OrdenServicioCliente.vue` | Nuevo. Tarjeta con los datos de la orden. |
| `src/views/prenecesidad/FichaCliente.vue` | Fila "N.º de orden" y la tarjeta. |

---

### Task 1: Columna, validación, crear y editar (backend)

**Files:**
- Create: `src/sv/migrations/032_prospecto_orden_servicio.sql`
- Create: `src/sv/utils/ordenServicio.js`
- Modify: `src/sv/models/Prospecto.js` (después de `prosp_sap_contrato_id`)
- Modify: `src/sv/validations/crm.validation.js` (`prospectos.create` y `prospectos.update`)
- Modify: `src/sv/services/prospectos.service.js` (`CAMPOS_REGISTRADOS`, `crear`, `actualizar`)
- Create: `tests/prospectoOrdenServicio.datos.test.js`
- Modify: `tests/prospectosActualizar.service.test.js`
- Modify: `tests/prospectosAlcance.routes.test.js`

**Interfaces:**
- Produces: `src/sv/utils/ordenServicio.js` exporta:
  - `MAX_ORDEN_SERVICIO` (`20`);
  - `SIN_ESPACIOS` (`/^\S+$/`);
  - `ordenServicioValida(valor) → string | null`: el texto sin espacios alrededor, o null si queda vacío, tiene espacios por dentro o pasa de 20 caracteres.
- Produces: `SvProspecto` tiene el atributo `prosp_orden_servicio` (`STRING(20)`).

- [ ] **Step 1: Escribir las pruebas nuevas (fallan)**

Crear `tests/prospectoOrdenServicio.datos.test.js`:

```js
/**
 * Número de orden (contrato) del prospecto (spec 2026-12-01): columna, modelo,
 * validación y creación. Modelos simulados: nunca toca la base.
 */
jest.mock('../src/sv/models', () => ({
  sequelize: { transaction: jest.fn() },
  SvProspecto: { create: jest.fn(), findByPk: jest.fn() },
  SvProspectoProducto: { create: jest.fn(), findAll: jest.fn(), destroy: jest.fn() },
  SvProducto: { findAll: jest.fn() },
  SvCambioDato: { bulkCreate: jest.fn() },
  SvEstado: { findByPk: jest.fn() },
  SvPersona: {}, SvUsuario: {}, SvFuente: {}, SvPunto: {},
  SvLista: {}, SvGestion: {}, SvResultado: {}, SvEmpresa: {}
}));
jest.mock('../src/sv/services/ventas.service', () => ({ areaRegistraVentas: jest.fn() }));

const fs = require('fs');
const path = require('path');
const { DataTypes } = require('sequelize');
const M = require('../src/sv/models');
const prospectos = require('../src/sv/services/prospectos.service');
const { prospectos: v } = require('../src/sv/validations/crm.validation');
const { MAX_ORDEN_SERVICIO, ordenServicioValida } = require('../src/sv/utils/ordenServicio');

const t = { commit: jest.fn(), rollback: jest.fn() };

beforeEach(() => {
  jest.resetAllMocks();
  M.sequelize.transaction.mockResolvedValue(t);
  M.SvProspecto.create.mockResolvedValue({ prosp_id: 900 });
  M.SvProspecto.findByPk.mockResolvedValue({ prosp_id: 900 });
  M.SvProspectoProducto.findAll.mockResolvedValue([]);
  M.SvProducto.findAll.mockResolvedValue([]);
  M.SvEstado.findByPk.mockResolvedValue({ estado_es_ganado: 0 });
});

describe('ordenServicioValida', () => {
  test('el largo máximo es el de orden_servicio en el ERP', () => {
    expect(MAX_ORDEN_SERVICIO).toBe(20);
  });

  test.each([
    ['42662', '42662'], ['  C-9 ', 'C-9'], ['X'.repeat(20), 'X'.repeat(20)]
  ])('%p → %p', (valor, limpio) => {
    expect(ordenServicioValida(valor)).toBe(limpio);
  });

  test.each([[null], [undefined], [''], ['   '], ['42 662'], ['X'.repeat(21)]])('%p no sirve → null', (valor) => {
    expect(ordenServicioValida(valor)).toBeNull();
  });
});

describe('columna y modelo', () => {
  test('la migración 032 agrega la columna solo si no existe', () => {
    const sql = fs.readFileSync(path.join(__dirname, '../src/sv/migrations/032_prospecto_orden_servicio.sql'), 'utf8');
    expect(sql).toMatch(/TABLE_NAME = 'sv_crm_prospectos'/);
    expect(sql).toMatch(/COLUMN_NAME = 'prosp_orden_servicio'/);
    expect(sql).toMatch(/ADD COLUMN prosp_orden_servicio VARCHAR\(20\) NULL AFTER prosp_sap_contrato_id/);
    expect(sql).toMatch(/PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;/);
  });

  test('el modelo tiene prosp_orden_servicio como VARCHAR(20)', () => {
    let attrs = null;
    const modelo = { belongsTo: jest.fn(), hasMany: jest.fn(), hasOne: jest.fn() };
    require('../src/sv/models/Prospecto')({ define: (_n, a) => { attrs = a; return modelo; } }, DataTypes);
    expect(attrs.prosp_orden_servicio.type.toString()).toBe('VARCHAR(20)');
  });
});

describe('validación', () => {
  const BASE = { prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 5, prosp_estado_id: 1 };
  const validar = (schema, datos) => schema.validate(datos, { abortEarly: false, stripUnknown: true });

  test.each([['42662', '42662'], [' 42662 ', '42662'], ['', ''], [null, null]])(
    'acepta %p al crear y al editar', (valor, queda) => {
      const c = validar(v.create, { ...BASE, prosp_orden_servicio: valor });
      const u = validar(v.update, { prosp_orden_servicio: valor });
      expect(c.error).toBeUndefined();
      expect(c.value.prosp_orden_servicio).toBe(queda);
      expect(u.error).toBeUndefined();
      expect(u.value.prosp_orden_servicio).toBe(queda);
    });

  test.each([['42 662'], ['X'.repeat(21)], [42662]])('rechaza %p al crear y al editar', (valor) => {
    expect(validar(v.create, { ...BASE, prosp_orden_servicio: valor }).error).toBeDefined();
    expect(validar(v.update, { prosp_orden_servicio: valor }).error).toBeDefined();
  });
});

describe('crear', () => {
  const BASE = { prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 5, prosp_estado_id: 1 };

  test('guarda el número de orden', async () => {
    await prospectos.crear({ ...BASE, prosp_orden_servicio: '42662' }, 7);
    expect(M.SvProspecto.create.mock.calls[0][0].prosp_orden_servicio).toBe('42662');
  });

  test.each([[''], [null], [undefined]])('sin número (%p) guarda null', async (valor) => {
    await prospectos.crear({ ...BASE, prosp_orden_servicio: valor }, 7);
    expect(M.SvProspecto.create.mock.calls[0][0].prosp_orden_servicio).toBeNull();
  });
});
```

En `tests/prospectosActualizar.service.test.js`, agregar dentro de `describe('actualizar', ...)`, antes de `test('si falla el registro, ...`:

```js
  test('el número de orden se guarda y queda en el registro de cambios', async () => {
    await prospectos.actualizar(900, { prosp_orden_servicio: '42662' }, 10);
    expect(p.update).toHaveBeenCalledWith({ prosp_orden_servicio: '42662' }, { transaction: t });
    expect(filas()).toEqual([['prosp_orden_servicio', null, '42662']]);
  });

  test('borrar el número de orden lo deja en null', async () => {
    p.prosp_orden_servicio = '42662';
    await prospectos.actualizar(900, { prosp_orden_servicio: '' }, 10);
    expect(p.update).toHaveBeenCalledWith({ prosp_orden_servicio: null }, { transaction: t });
    expect(filas()).toEqual([['prosp_orden_servicio', '42662', null]]);
  });

  test('el mismo número de orden no deja registro', async () => {
    p.prosp_orden_servicio = '42662';
    await prospectos.actualizar(900, { prosp_orden_servicio: '42662' }, 10);
    expect(M.SvCambioDato.bulkCreate).not.toHaveBeenCalled();
  });
```

En `tests/prospectosAlcance.routes.test.js`, agregar dentro de `describe('PUT /prospectos/:id', ...)`, después de las pruebas que ya tiene. `put` y `ASESOR` ya están definidos en el archivo.

```js
  test('el número de orden llega limpio al servicio', async () => {
    const r = await put(ASESOR, 100, { prosp_orden_servicio: ' 42662 ' });
    expect(r.status).toBe(200);
    expect(prospectos.actualizar).toHaveBeenCalledWith(100, { prosp_orden_servicio: '42662' }, 10);
  });

  test('un número de orden con espacios por dentro → 422 sin escribir', async () => {
    const r = await put(ASESOR, 100, { prosp_orden_servicio: '42 662' });
    expect(r.status).toBe(422);
    expect(prospectos.actualizar).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/prospectoOrdenServicio.datos.test.js tests/prospectosActualizar.service.test.js tests/prospectosAlcance.routes.test.js`

Expected: FAIL.
- Primero falla con `Cannot find module '../src/sv/utils/ordenServicio'`.
- Al comentar ese require, fallan la migración que no existe, el atributo del modelo, la validación, `crear` y `actualizar`.

- [ ] **Step 3: Crear la migración**

Crear `src/sv/migrations/032_prospecto_orden_servicio.sql`:

```sql
-- =====================================================================
-- SerVentas CRM — Migración 032: número de orden (contrato) del prospecto
-- sv_crm_prospectos.prosp_orden_servicio: número de la orden de servicio del
-- ERP Karingsoft que el asesor anota en los datos comerciales, o que se copia
-- del homenaje al atender desde Salas. VARCHAR(20), como orden_servicio en el
-- ERP. Opcional y sin índice: no se busca por él (spec 2026-12-01).
-- Idempotente. Debe correr ANTES de desplegar el backend que la usa: el modelo
-- SvProspecto lee la columna en toda consulta de prospectos, y server.js
-- (sequelize.sync con alter: false) no agrega columnas a tablas existentes.
-- =====================================================================
SET NAMES utf8mb4;

SET @ex = (SELECT COUNT(*) FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'sv_crm_prospectos'
              AND COLUMN_NAME = 'prosp_orden_servicio');
SET @sql = IF(@ex = 0,
  'ALTER TABLE sv_crm_prospectos ADD COLUMN prosp_orden_servicio VARCHAR(20) NULL AFTER prosp_sap_contrato_id',
  'SELECT "prosp_orden_servicio ya existe" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
```

- [ ] **Step 4: Crear la utilidad**

Crear `src/sv/utils/ordenServicio.js`:

```js
/**
 * sv/utils/ordenServicio.js
 * Número de la orden de servicio del ERP Karingsoft que se guarda en el
 * prospecto (prosp_orden_servicio, spec 2026-12-01). Tiene el mismo largo que
 * orden_servicio en el ERP (MAX_CONTRATO en karingsoft.service) y no lleva espacios.
 */
const MAX_ORDEN_SERVICIO = 20;
const SIN_ESPACIOS = /^\S+$/;

// El número sin espacios alrededor, o null si no sirve: vacío, con espacios por
// dentro o más largo que la columna.
function ordenServicioValida(valor) {
  const texto = String(valor ?? '').trim();
  return texto && texto.length <= MAX_ORDEN_SERVICIO && SIN_ESPACIOS.test(texto) ? texto : null;
}

module.exports = { MAX_ORDEN_SERVICIO, SIN_ESPACIOS, ordenServicioValida };
```

- [ ] **Step 5: Modelo**

En `src/sv/models/Prospecto.js`, reemplazar la línea:

```js
    prosp_sap_contrato_id:     { type: DataTypes.STRING(50) }
```

por:

```js
    prosp_sap_contrato_id:     { type: DataTypes.STRING(50) },
    prosp_orden_servicio:      { type: DataTypes.STRING(20) }   // orden de servicio del ERP Karingsoft (migración 032)
```

- [ ] **Step 6: Validación**

En `src/sv/validations/crm.validation.js`:

1. Después de `const ventas = require('./ventas.validation');`, agregar:

```js
const { MAX_ORDEN_SERVICIO, SIN_ESPACIOS } = require('../utils/ordenServicio');

// Número de la orden de servicio del ERP (spec 2026-12-01): opcional, sin espacios por dentro.
const ordenServicio = Joi.string().trim().max(MAX_ORDEN_SERVICIO).pattern(SIN_ESPACIOS).allow('', null);
```

2. En `prospectos.create`, después de `prosp_nota_inicial: Joi.string().allow('', null),`, agregar la línea:

```js
    prosp_orden_servicio: ordenServicio,
```

3. En `prospectos.update`, después de `prosp_fuente_id:          Joi.number().integer().allow(null)`, agregar una coma al final de esa línea y luego la línea:

```js
    prosp_orden_servicio:     ordenServicio
```

- [ ] **Step 7: Servicio**

En `src/sv/services/prospectos.service.js`:

1. Reemplazar:

```js
const CAMPOS_REGISTRADOS = ['prosp_prioridad', 'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id'];
```

por:

```js
const CAMPOS_REGISTRADOS = ['prosp_prioridad', 'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id',
                            'prosp_orden_servicio'];
```

2. En `crear`, dentro de `const data = { ... }`, reemplazar:

```js
      prosp_nota_inicial: payload.prosp_nota_inicial || null
    };
```

por:

```js
      prosp_nota_inicial: payload.prosp_nota_inicial || null,
      prosp_orden_servicio: payload.prosp_orden_servicio || null
    };
```

3. En `actualizar`, reemplazar:

```js
  const editables = ['prosp_prox_gestion_fecha', 'prosp_prox_gestion_hora', 'prosp_prioridad',
                     'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id'];
  const data = {};
  for (const k of editables) if (payload[k] !== undefined) data[k] = payload[k];
```

por:

```js
  const editables = ['prosp_prox_gestion_fecha', 'prosp_prox_gestion_hora', 'prosp_prioridad',
                     'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id',
                     'prosp_orden_servicio'];
  const data = {};
  for (const k of editables) if (payload[k] !== undefined) data[k] = payload[k];
  // Borrar el número de orden lo deja en null, no en texto vacío.
  if (data.prosp_orden_servicio === '') data.prosp_orden_servicio = null;
```

- [ ] **Step 8: Correr las pruebas y ver que pasan**

Run: `npx jest tests/prospectoOrdenServicio.datos.test.js tests/prospectosActualizar.service.test.js tests/prospectosAlcance.routes.test.js tests/prospectosProductos.service.test.js tests/validacionesFecha.test.js tests/cambiosDatos.service.test.js`

Expected: PASS, todas.

- [ ] **Step 9: Commit**

```bash
git add src/sv/migrations/032_prospecto_orden_servicio.sql src/sv/utils/ordenServicio.js src/sv/models/Prospecto.js \
  src/sv/validations/crm.validation.js src/sv/services/prospectos.service.js \
  tests/prospectoOrdenServicio.datos.test.js tests/prospectosActualizar.service.test.js tests/prospectosAlcance.routes.test.js
git commit -m "feat(sv): número de orden (contrato) en los datos comerciales del prospecto

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 2: Al atender desde Salas se copia el contrato (backend)

**Files:**
- Modify: `src/sv/services/salas.service.js` (imports y `atender`)
- Modify: `tests/salas.service.test.js`

**Interfaces:**
- Consumes:
  - `ordenServicioValida(valor) → string | null`, de `src/sv/utils/ordenServicio.js` (Task 1);
  - `registrarCambios({ entidad, entidadId, usrId, campos, antes, despues, transaction })`, de `src/sv/services/cambiosDatos.service.js` (ya existe);
  - `SvProspecto.prosp_orden_servicio` (Task 1).
- Produces: nada nuevo para otras tareas.

- [ ] **Step 1: Ajustar los dobles y escribir las pruebas (fallan)**

En `tests/salas.service.test.js`:

1. En el `jest.mock('../src/sv/models', ...)`, reemplazar:

```js
  SvProspecto: { findOne: jest.fn(), findByPk: jest.fn(), create: jest.fn() },
```

por:

```js
  SvProspecto: { findOne: jest.fn(), findByPk: jest.fn(), create: jest.fn(), update: jest.fn() },
```

2. Después de `jest.mock('../src/sv/services/datosServicio', () => ({ armar: jest.fn() }));`, agregar:

```js
jest.mock('../src/sv/services/cambiosDatos.service', () => ({ registrarCambios: jest.fn() }));
```

3. En la prueba `'cliente nuevo: crea persona, prospecto y vínculo'`, reemplazar la expectativa de `SvProspecto.create`:

```js
    expect(M.SvProspecto.create).toHaveBeenCalledWith({
      prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_asesor_id: 7,
      prosp_estado_id: 11, prosp_fuente_id: 40
    }, { transaction: t });
```

por (H(55) trae `contrato: 'C-9'`):

```js
    expect(M.SvProspecto.create).toHaveBeenCalledWith({
      prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_asesor_id: 7,
      prosp_estado_id: 11, prosp_fuente_id: 40, prosp_orden_servicio: 'C-9'
    }, { transaction: t });
```

4. En la prueba `'con vínculo existente lo devuelve sin crear nada'`, agregar al final, después de `expect(M.sequelize.transaction).not.toHaveBeenCalled();`:

```js
    expect(M.SvProspecto.update).not.toHaveBeenCalled();
```

5. Dentro de `describe('atender', ...)`, antes de `test('el log lleva solo identificadores', ...`, agregar:

```js
  describe('número de orden del prospecto (spec 2026-12-01)', () => {
    const { registrarCambios } = require('../src/sv/services/cambiosDatos.service');
    const personas = require('../src/sv/services/personas.service');

    test('prospecto activo sin número: copia el contrato del homenaje y lo registra', async () => {
      personas.buscarPorTelefono.mockResolvedValue({ persona_id: 500 });
      M.SvProspecto.findOne.mockResolvedValue({ prosp_id: 901, prosp_orden_servicio: null });
      M.SvProspecto.findByPk.mockResolvedValue(prospectoCompleto(901, 8));

      await salas.atender(55, ASESOR, {});

      expect(M.SvProspecto.update).toHaveBeenCalledWith(
        { prosp_orden_servicio: 'C-9' }, { where: { prosp_id: 901 }, transaction: t });
      expect(registrarCambios).toHaveBeenCalledWith({
        entidad: 'prospecto', entidadId: 901, usrId: 7, campos: ['prosp_orden_servicio'],
        antes: { prosp_orden_servicio: null }, despues: { prosp_orden_servicio: 'C-9' }, transaction: t
      });
      expect(t.commit).toHaveBeenCalled();
    });

    test('el contrato se copia sin espacios alrededor', async () => {
      repo.obtener.mockResolvedValue(H(55, { contrato: ' 42662 ' }));
      personas.buscarPorTelefono.mockResolvedValue({ persona_id: 500 });
      M.SvProspecto.findOne.mockResolvedValue(null);
      M.SvProspecto.create.mockResolvedValue({ prosp_id: 905 });
      M.SvProspecto.findByPk.mockResolvedValue(prospectoCompleto(905, 7));
      await salas.atender(55, ASESOR, {});
      expect(M.SvProspecto.create.mock.calls[0][0].prosp_orden_servicio).toBe('42662');
    });

    test('prospecto activo que ya tenía número: no lo cambia', async () => {
      personas.buscarPorTelefono.mockResolvedValue({ persona_id: 500 });
      M.SvProspecto.findOne.mockResolvedValue({ prosp_id: 901, prosp_orden_servicio: '41000' });
      M.SvProspecto.findByPk.mockResolvedValue(prospectoCompleto(901, 8));
      await salas.atender(55, ASESOR, {});
      expect(M.SvProspecto.update).not.toHaveBeenCalled();
      expect(registrarCambios).not.toHaveBeenCalled();
    });

    test.each([[null], ['   '], ['C 9'], ['X'.repeat(21)]])(
      'contrato %p en el homenaje: el prospecto nuevo queda sin número', async (contrato) => {
        repo.obtener.mockResolvedValue(H(55, { contrato }));
        personas.buscarPorTelefono.mockResolvedValue({ persona_id: 500 });
        M.SvProspecto.findOne.mockResolvedValue(null);
        M.SvProspecto.create.mockResolvedValue({ prosp_id: 905 });
        M.SvProspecto.findByPk.mockResolvedValue(prospectoCompleto(905, 7));
        await salas.atender(55, ASESOR, {});
        expect(M.SvProspecto.create.mock.calls[0][0].prosp_orden_servicio).toBeNull();
      });

    test.each([[null], ['   '], ['C 9'], ['X'.repeat(21)]])(
      'contrato %p en el homenaje: el prospecto activo no se toca', async (contrato) => {
        repo.obtener.mockResolvedValue(H(55, { contrato }));
        personas.buscarPorTelefono.mockResolvedValue({ persona_id: 500 });
        M.SvProspecto.findOne.mockResolvedValue({ prosp_id: 901, prosp_orden_servicio: null });
        M.SvProspecto.findByPk.mockResolvedValue(prospectoCompleto(901, 8));
        await salas.atender(55, ASESOR, {});
        expect(M.SvProspecto.update).not.toHaveBeenCalled();
        expect(registrarCambios).not.toHaveBeenCalled();
      });
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/salas.service.test.js`

Expected: FAIL.
- `'cliente nuevo: ...'` falla: falta `prosp_orden_servicio: 'C-9'`.
- Las pruebas nuevas fallan: `update` no se llama y `prosp_orden_servicio` es `undefined`.

- [ ] **Step 3: Implementar**

En `src/sv/services/salas.service.js`:

1. Después de `const { primerTelefonoValido, formatearNombre } = require('../utils/contratante');`, agregar:

```js
const { ordenServicioValida } = require('../utils/ordenServicio');
```

2. Después de `const ventas = require('./ventas.service');`, agregar:

```js
const { registrarCambios } = require('./cambiosDatos.service');
```

3. En `atender`, reemplazar:

```js
  const persona = await personaPorTelefono(telefono, nombre);
```

por:

```js
  const persona = await personaPorTelefono(telefono, nombre);
  // El contrato del homenaje es el número de orden del ERP: llena el del prospecto
  // solo si estaba vacío (spec 2026-12-01).
  const orden = ordenServicioValida(h.contrato);
```

4. En `atender`, reemplazar:

```js
    if (activo) {
      prospId = activo.prosp_id;
    } else {
```

por:

```js
    if (activo) {
      prospId = activo.prosp_id;
      if (orden && !activo.prosp_orden_servicio) {
        await SvProspecto.update({ prosp_orden_servicio: orden }, { where: { prosp_id: prospId }, transaction: t });
        await registrarCambios({
          entidad: 'prospecto', entidadId: prospId, usrId: user.usr_id, campos: ['prosp_orden_servicio'],
          antes: { prosp_orden_servicio: activo.prosp_orden_servicio ?? null },
          despues: { prosp_orden_servicio: orden },
          transaction: t
        });
      }
    } else {
```

5. En el `SvProspecto.create({ ... })` de `atender`, reemplazar:

```js
        prosp_fuente_id: cat.fuenteId
      }, { transaction: t });
```

por:

```js
        prosp_fuente_id: cat.fuenteId,
        prosp_orden_servicio: orden
      }, { transaction: t });
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest tests/salas.service.test.js tests/salas.routes.test.js`

Expected: PASS, todas. Las pruebas que ya existían también pasan, incluidas la del COMMIT fallido, la del choque de clave única y la del log.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/salas.service.js tests/salas.service.test.js
git commit -m "feat(sv): al atender desde Salas el contrato del homenaje llena el número de orden vacío

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 3: El ERP entrega el contratante de la orden (backend)

**Files:**
- Modify: `src/h360/services/karingsoft.service.js` (bloque "Salas de velación de Prenecesidad": `consultaResumen`, `armarResumen`, `resumenServicios`)
- Modify: `src/h360/services/__tests__/karingsoft.resumen.test.js`

**Interfaces:**
- Produces: `resumenServicios(contratos, { conContratante = false } = {})`.
  - Sin la opción, devuelve lo mismo de hoy.
  - Con `conContratante: true`, cada orden trae además `contratante: { nombre: string|null, telefono: string|null } | null`. Es null si los dos están vacíos.

- [ ] **Step 1: Escribir las pruebas (fallan)**

En `src/h360/services/__tests__/karingsoft.resumen.test.js`, agregar al final del archivo:

```js
describe('resumenServicios: contratante de la orden (ficha del prospecto)', () => {
  test('sin la opción, la consulta no lee el cotizante y la orden no trae contratante', async () => {
    filas = [FILA()]
    const r = await ks.resumenServicios(['42652'])
    expect(consultas[0].sql).not.toMatch(/cotizante|salas_ordenes so\b|\bct\./)
    expect(r['42652']).not.toHaveProperty('contratante')
  })

  test('con la opción, lee el cotizante de salas_ordenes con las expresiones del R-34', async () => {
    await ks.resumenServicios(['42652'], { conContratante: true })
    const sql = plano(consultas[0].sql)
    expect(sql).toMatch(/OUTER APPLY \(SELECT TOP 1 .* FROM salas_ordenes so WHERE so\.orden_servicio = o\.orden_servicio\) ct/)
    expect(sql).toMatch(/ISNULL\(so\.nombres_cotizante, ''\).*ISNULL\(so\.primer_apellido_cotizante, ''\).*ISNULL\(so\.segundo_apellido_cotizante, ''\)/)
    expect(sql).toContain("COALESCE(NULLIF(RTRIM(so.telefonos_cotizante), ''), NULLIF(RTRIM(so.telefono_servicio), ''), NULLIF(RTRIM(so.telefonos_reclama), ''), '')")
    expect(sql).toMatch(/AS destino_lugar, ct\.contratante, ct\.contratante_telefono FROM salas_ordenes_view o/)
  })

  test('con la opción el filtro de la orden sigue siendo el último WHERE, y solo lee', async () => {
    await ks.resumenServicios(['A-1', 'A-2'], { conContratante: true })
    const where = whereExterior(consultas[0].sql)
    expect(where).toMatch(/o\.tipo_documento = 50/)
    expect(where).toMatch(/o\.orden_servicio IN \(@p_c0, @p_c1\)/)
    expect(consultas[0].sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|ALTER)\b/i)
    expect(nombresEnSql(consultas[0].sql)).toEqual(nombresAtados(consultas[0].params))
  })

  test('entrega el contratante con los espacios colapsados', async () => {
    filas = [FILA({ contratante: 'MARTA  GOMEZ RUIZ ', contratante_telefono: ' 3001234567 ' })]
    const r = await ks.resumenServicios(['42652'], { conContratante: true })
    expect(r['42652'].contratante).toEqual({ nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' })
    expect(r['42652'].convenio).toBe('COOMEVA')
  })

  test('sin nombre ni teléfono el contratante es null; con uno solo conserva ese', async () => {
    filas = [FILA({ orden_servicio: 'A', contratante: '  ', contratante_telefono: '' }),
             FILA({ orden_servicio: 'B', contratante: null, contratante_telefono: '3001234567' })]
    const r = await ks.resumenServicios(['A', 'B'], { conContratante: true })
    expect(r.A.contratante).toBeNull()
    expect(r.B.contratante).toEqual({ nombre: null, telefono: '3001234567' })
  })
})
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest src/h360/services/__tests__/karingsoft.resumen.test.js`

Expected: FAIL en tres pruebas: "con la opción, lee el cotizante…", "entrega el contratante…" y "sin nombre ni teléfono…". El SQL no tiene `ct` y la orden no trae `contratante`.
- La primera prueba del bloque y la del último WHERE ya pasan: la opción se ignora y la consulta es la de siempre.
- Todas las anteriores también pasan.

- [ ] **Step 3: Implementar**

En `src/h360/services/karingsoft.service.js`:

1. Justo antes de `function consultaResumen(parametros) {` y de su comentario `/* La orden (tipo_documento 50) de cada contrato, ...`, agregar:

```js
/* El contratante de la orden, solo para la ficha del prospecto (spec
   2026-12-01): el cotizante de salas_ordenes, con las mismas expresiones de la
   cabecera del R-34 (CONSULTA_R34_CABECERA), que en producción ya se comprobó
   contra el formato impreso. Como el R-34, toma la primera fila del contrato.
   Salas no lo pide: sin esta opción la consulta es la de siempre. */
const CONTRATANTE_COLUMNAS = `,
       ct.contratante, ct.contratante_telefono`
const CONTRATANTE_APPLY = `
  OUTER APPLY (SELECT TOP 1
                 LTRIM(RTRIM(
                   LTRIM(RTRIM(ISNULL(so.nombres_cotizante, ''))) + ' ' +
                   LTRIM(RTRIM(ISNULL(so.primer_apellido_cotizante, ''))) + ' ' +
                   LTRIM(RTRIM(ISNULL(so.segundo_apellido_cotizante, ''))))) AS contratante,
                 LTRIM(RTRIM(COALESCE(NULLIF(RTRIM(so.telefonos_cotizante), ''),
                                      NULLIF(RTRIM(so.telefono_servicio), ''),
                                      NULLIF(RTRIM(so.telefonos_reclama), ''), ''))) AS contratante_telefono
                 FROM salas_ordenes so
                WHERE so.orden_servicio = o.orden_servicio) ct`
```

2. Cambiar la firma y dos líneas de `consultaResumen`.
   - Firma. Reemplazar:

```js
function consultaResumen(parametros) {
```

por:

```js
function consultaResumen(parametros, conContratante = false) {
```

   - Columnas. Dentro del template de `consultaResumen`, reemplazar:

```js
       RTRIM(${LUGAR_DESTINO_FINAL}) AS destino_lugar
  FROM salas_ordenes_view o
```

por:

```js
       RTRIM(${LUGAR_DESTINO_FINAL}) AS destino_lugar${conContratante ? CONTRATANTE_COLUMNAS : ''}
  FROM salas_ordenes_view o
```

   - OUTER APPLY. Reemplazar:

```js
                ORDER BY CASE WHEN t.nombre IS NOT NULL THEN 0 ELSE 1 END, d.contador) df
 WHERE o.tipo_documento = 50
```

por:

```js
                ORDER BY CASE WHEN t.nombre IS NOT NULL THEN 0 ELSE 1 END, d.contador) df${conContratante ? CONTRATANTE_APPLY : ''}
 WHERE o.tipo_documento = 50
```

   Sin la opción, las dos interpolaciones agregan `''`, así que el texto queda idéntico al de hoy.

3. Reemplazar `armarResumen` completa:

```js
function armarResumen(fila) {
  const codigo = textoONull(fila.destino_codigo)
  const tipo = codigo ? (DESTINO_FINAL[codigo] || codigo) : null
  const lugar = textoONull(fila.destino_lugar)
  const exequia = {
    fecha: textoONull(fila.exequia_fecha),
    hora:  normalizarHora(fila.exequia_hora_cruda),
    lugar: textoONull(fila.exequia_lugar),
  }
  return {
    tipo_servicio: textoONull(fila.tipo_servicio),
    convenio:      textoONull(fila.convenio),
    destino_final: tipo || lugar ? { tipo, lugar } : null,
    observaciones: textoONull(fila.observaciones),
    exequia:       exequia.fecha || exequia.hora || exequia.lugar ? exequia : null,
  }
}
```

por:

```js
function armarResumen(fila, conContratante = false) {
  const codigo = textoONull(fila.destino_codigo)
  const tipo = codigo ? (DESTINO_FINAL[codigo] || codigo) : null
  const lugar = textoONull(fila.destino_lugar)
  const exequia = {
    fecha: textoONull(fila.exequia_fecha),
    hora:  normalizarHora(fila.exequia_hora_cruda),
    lugar: textoONull(fila.exequia_lugar),
  }
  const resumen = {
    tipo_servicio: textoONull(fila.tipo_servicio),
    convenio:      textoONull(fila.convenio),
    destino_final: tipo || lugar ? { tipo, lugar } : null,
    observaciones: textoONull(fila.observaciones),
    exequia:       exequia.fecha || exequia.hora || exequia.lugar ? exequia : null,
  }
  if (conContratante) {
    // Sin segundo apellido quedan dos espacios en medio del nombre (como en el R-34).
    const nombre = textoONull(String(fila.contratante ?? '').replace(/\s+/g, ' '))
    const telefono = textoONull(fila.contratante_telefono)
    resumen.contratante = nombre || telefono ? { nombre, telefono } : null
  }
  return resumen
}
```

4. En `resumenServicios`, cambiar firma, consulta y armado.
   - Comentario y firma. Reemplazar:

```js
 * la conexión. Con más de TOPE_RESUMEN lanza malUso (400) antes de conectar.
 */
async function resumenServicios(contratos) {
```

por:

```js
 * la conexión. Con más de TOPE_RESUMEN lanza malUso (400) antes de conectar.
 *
 * Con { conContratante: true } (ficha del prospecto, spec 2026-12-01) cada
 * orden trae además contratante: { nombre, telefono } o null.
 */
async function resumenServicios(contratos, { conContratante = false } = {}) {
```

   - Consulta. Reemplazar:

```js
    .query(consultaResumen(validos.map((_, i) => `@p_c${i}`).join(', ')))
```

por:

```js
    .query(consultaResumen(validos.map((_, i) => `@p_c${i}`).join(', '), conContratante))
```

   - Armado. Reemplazar:

```js
    resumen[contrato] = armarResumen(fila)
```

por:

```js
    resumen[contrato] = armarResumen(fila, conContratante)
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest src/h360/services/__tests__/karingsoft.resumen.test.js src/h360/services/__tests__/karingsoft.duelo.test.js tests/datosServicio.test.js`

Expected: PASS, todas. Las de salas siguen igual.

- [ ] **Step 5: Commit**

```bash
git add src/h360/services/karingsoft.service.js src/h360/services/__tests__/karingsoft.resumen.test.js
git commit -m "feat(h360): el resumen de la orden puede traer el contratante del ERP

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 4: Datos del servicio de un contrato (backend)

**Files:**
- Modify: `src/sv/services/homenajesSala.repo.js` (función nueva `asistenciasConContrato` y su export)
- Modify: `src/sv/services/datosServicio.js` (archivo completo abajo)
- Modify: `tests/homenajesSala.repo.test.js`
- Modify: `tests/datosServicio.test.js`

**Interfaces:**
- Consumes: `karingsoft.resumenServicios(contratos, { conContratante: true })` (Task 3).
- Produces:
  - `repo.asistenciasConContrato(contrato: string) → Promise<number[]>`.
  - `datosServicio.deContrato(contrato: string) → Promise<{ erp_error, encontrada, servicio, contratante }>`:
    - `erp_error`: `null | 'No se pudieron leer los datos del ERP.'`;
    - `encontrada`: `true | false | null` (null cuando el ERP falló);
    - `servicio`: `{ tipo_servicio, convenio, destino_final, observaciones, exequias }`;
    - `contratante`: `{ nombre, telefono } | null`.
  - `contrato` llega ya limpio, sin espacios.

- [ ] **Step 1: Escribir las pruebas (fallan)**

En `tests/homenajesSala.repo.test.js`, agregar dentro de `describe('homenajesSala.repo', ...)`:

```js
  test('asistenciasConContrato devuelve los ids de las asistencias con ese contrato', async () => {
    sequelize.query.mockResolvedValue([{ id: 550 }, { id: 551 }]);
    expect(await repo.asistenciasConContrato('42662')).toEqual([550, 551]);
    const [sql, opts] = sequelize.query.mock.calls[0];
    expect(sql).toMatch(/SELECT a\.id FROM asistencias a WHERE a\.contrato = :contrato/);
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/i);
    expect(opts.replacements).toEqual({ contrato: '42662' });
    expect(opts.type).toBe('SELECT');
  });
```

En `tests/datosServicio.test.js`:

1. Reemplazar:

```js
jest.mock('../src/sv/services/homenajesSala.repo', () => ({ exequiasDe: jest.fn() }));
```

por:

```js
jest.mock('../src/sv/services/homenajesSala.repo', () => ({ exequiasDe: jest.fn(), asistenciasConContrato: jest.fn() }));
```

2. En el `beforeEach` de arriba, después de `repo.exequiasDe.mockResolvedValue([]);`, agregar:

```js
  repo.asistenciasConContrato.mockResolvedValue([]);
```

3. Agregar al final del archivo:

```js
describe('datosServicio.deContrato', () => {
  const CONTRATANTE = { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' };

  test('orden conocida: datos del ERP, contratante y encontrada', async () => {
    ks.resumenServicios.mockResolvedValue({ 42662: ORDEN({ contratante: CONTRATANTE }) });
    const r = await datosServicio.deContrato('42662');
    expect(ks.resumenServicios).toHaveBeenCalledWith(['42662'], { conContratante: true });
    expect(r).toEqual({
      erp_error: null,
      encontrada: true,
      contratante: CONTRATANTE,
      servicio: {
        tipo_servicio: 'PLAN EXEQUIAL', convenio: 'COOMEVA',
        destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
        observaciones: 'Llegan a las 3', exequias: []
      }
    });
  });

  test('las exequias de H360 son las de las asistencias con ese contrato y van primero', async () => {
    repo.asistenciasConContrato.mockResolvedValue([550, 551]);
    repo.exequiasDe.mockResolvedValue([EXQ()]);
    ks.resumenServicios.mockResolvedValue({ 42662: ORDEN({ exequia: { fecha: '2026-12-04', hora: '9:00 AM', lugar: 'OTRA' } }) });
    const r = await datosServicio.deContrato('42662');
    expect(repo.asistenciasConContrato).toHaveBeenCalledWith('42662');
    expect(repo.exequiasDe).toHaveBeenCalledWith([550, 551]);
    expect(r.servicio.exequias).toEqual([
      { origen: 'H360', tipo: 'Exequia', fecha: '2026-12-04', hora: '2:30 PM', lugar: 'Parroquia San José' }
    ]);
  });

  test('sin exequias en H360 usa la del ERP', async () => {
    ks.resumenServicios.mockResolvedValue({
      42662: ORDEN({ exequia: { fecha: '2026-12-04', hora: '2:30 PM', lugar: 'PARROQUIA SAN JOSE' } })
    });
    const r = await datosServicio.deContrato('42662');
    expect(r.servicio.exequias).toEqual([
      { origen: 'ERP', tipo: 'Exequia', fecha: '2026-12-04', hora: '2:30 PM', lugar: 'PARROQUIA SAN JOSE' }
    ]);
  });

  test('orden que el ERP no conoce: encontrada false, sin contratante, y las exequias de H360 igual', async () => {
    repo.asistenciasConContrato.mockResolvedValue([550]);
    repo.exequiasDe.mockResolvedValue([EXQ()]);
    const r = await datosServicio.deContrato('42662');
    expect(r.erp_error).toBeNull();
    expect(r.encontrada).toBe(false);
    expect(r.contratante).toBeNull();
    expect(r.servicio.convenio).toBeNull();
    expect(r.servicio.exequias).toHaveLength(1);
  });

  test('si el ERP falla: erp_error, encontrada null y el log con la etiqueta de la ficha', async () => {
    ks.resumenServicios.mockRejectedValue(new Error('Failed to connect to x:1433 in 15000ms'));
    repo.asistenciasConContrato.mockResolvedValue([550]);
    repo.exequiasDe.mockResolvedValue([EXQ()]);
    const r = await datosServicio.deContrato('42662');
    expect(r.erp_error).toBe(ERP_ERROR);
    expect(r.encontrada).toBeNull();
    expect(r.contratante).toBeNull();
    expect(r.servicio.exequias[0].origen).toBe('H360');
    expect(logger.error).toHaveBeenCalledWith(expect.stringMatching(/^\[PROSPECTO_ORDEN\] no se pudieron leer los datos del ERP: /));
  });

  test('con el ERP sin configurar: erp_error y encontrada null', async () => {
    ks.configurado.mockReturnValue(false);
    const r = await datosServicio.deContrato('42662');
    expect(r).toMatchObject({ erp_error: ERP_ERROR, encontrada: null, contratante: null });
    expect(ks.resumenServicios).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/^\[PROSPECTO_ORDEN\] el ERP no está configurado/));
  });

  test('el log lleva solo el tamaño y los ms, nunca el contratante', async () => {
    ks.resumenServicios.mockResolvedValue({ 42662: ORDEN({ contratante: CONTRATANTE }) });
    await datosServicio.deContrato('42662');
    expect(logger.info).toHaveBeenCalledWith(expect.stringMatching(/^\[PROSPECTO_ORDEN\] erp n=1 ms=\d+$/));
    const todo = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls, logger.error.mock.calls]);
    expect(todo).not.toMatch(/MARTA|3001234567/);
  });

  test('si falla la lectura de asistencias de H360, el error sube', async () => {
    repo.asistenciasConContrato.mockRejectedValue(new Error('db caída'));
    await expect(datosServicio.deContrato('42662')).rejects.toThrow('db caída');
  });

  test('si el ERP no responde en 10 s: erp_error y encontrada null', async () => {
    jest.useFakeTimers();
    try {
      ks.resumenServicios.mockReturnValue(new Promise(() => {}));
      const pendiente = datosServicio.deContrato('42662');
      await jest.advanceTimersByTimeAsync(10000);
      const r = await pendiente;
      expect(r.erp_error).toBe(ERP_ERROR);
      expect(r.encontrada).toBeNull();
      expect(logger.error).toHaveBeenCalledWith('[PROSPECTO_ORDEN] el ERP no respondió en 10 s');
    } finally {
      jest.useRealTimers();
    }
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/homenajesSala.repo.test.js tests/datosServicio.test.js`

Expected: FAIL. Fallan con `repo.asistenciasConContrato is not a function` y `datosServicio.deContrato is not a function`. Las pruebas de `armar` siguen pasando.

- [ ] **Step 3: Implementar el repositorio**

En `src/sv/services/homenajesSala.repo.js`:

1. Antes de `function estaEnCurso(fila) {`, agregar:

```js
// Ids de las asistencias de Homenajes360 con ese contrato (el número de la
// orden del ERP), para las exequias de la ficha del prospecto (spec 2026-12-01).
async function asistenciasConContrato(contrato) {
  const filas = await sequelize.query(
    'SELECT a.id FROM asistencias a WHERE a.contrato = :contrato ORDER BY a.id',
    { replacements: { contrato }, type: QueryTypes.SELECT }
  );
  return filas.map((f) => f.id);
}
```

2. Reemplazar:

```js
module.exports = { listarEnCurso, obtener, exequiasDe, estaEnCurso };
```

por:

```js
module.exports = { listarEnCurso, obtener, exequiasDe, asistenciasConContrato, estaEnCurso };
```

- [ ] **Step 4: Implementar el servicio**

Reemplazar todo el contenido de `src/sv/services/datosServicio.js` por:

```js
/**
 * sv/services/datosServicio.js
 * Datos del servicio de una orden: plan, exequias, destino final y
 * observaciones. Junta las exequias de Homenajes360 (misma base) con la orden
 * del ERP Karingsoft. Solo lee. Lo usan:
 *   - la pantalla de salas de Prenecesidad: armar (spec 2026-11-30);
 *   - la ficha del prospecto con número de orden: deContrato (spec 2026-12-01).
 *
 * Si el ERP no responde, la pantalla igual sirve: erp_error lo avisa y las
 * exequias de H360 se entregan. Un error de la base propia sí sube.
 */
const repo = require('./homenajesSala.repo');
const karingsoft = require('../../h360/services/karingsoft.service');
const logger = require('../../utils/logger');

const ERP_ERROR = 'No se pudieron leer los datos del ERP.';
// GenFlow corta la petición a los 15 s. Si el ERP tarda más (conexión caída:
// ~15 s; consulta lenta: hasta 20 s), el navegador se rendiría antes de recibir
// el aviso y perdería también las exequias de H360. Con este tope el backend
// siempre alcanza a contestar con erp_error.
const TIEMPO_ERP_MS = 10000;
const TOPE = Symbol('tope');
const TIPO_EXEQUIA = { EXEQUIA: 'Exequia', CEREMONIA: 'Ceremonia' };

// Cómo lee el ERP cada pantalla. Salas pide el resumen de siempre; la ficha del
// prospecto pide además el contratante de la orden. La etiqueta va en los logs.
const LECTURA_SALAS = {
  etiqueta: '[SALA_SERVICIOS]',
  leer: (contratos) => karingsoft.resumenServicios(contratos)
};
const LECTURA_PROSPECTO = {
  etiqueta: '[PROSPECTO_ORDEN]',
  leer: (contratos) => karingsoft.resumenServicios(contratos, { conContratante: true })
};

function textoONull(valor) {
  const t = String(valor ?? '').trim();
  return t || null;
}

function exequiaH360(e) {
  return {
    origen: 'H360',
    tipo: TIPO_EXEQUIA[e.tipo] || e.tipo,
    fecha: e.fecha || null,
    hora: karingsoft.normalizarHora(e.hora),
    lugar: textoONull(e.parroquia) || textoONull(e.lugar)
  };
}

async function leerErp(contratos, { etiqueta, leer }) {
  if (!contratos.length) return { resumen: {}, error: null };
  if (!karingsoft.configurado()) {
    logger.warn(`${etiqueta} el ERP no está configurado (KS_HOST, KS_DATABASE, KS_USER)`);
    return { resumen: {}, error: ERP_ERROR };
  }
  const inicio = Date.now();
  let temporizador;
  const lectura = leer(contratos);
  lectura.catch(() => {}); // si pierde la carrera y luego falla, no queda sin atender
  const tope = new Promise((resolve) => {
    temporizador = setTimeout(() => resolve(TOPE), TIEMPO_ERP_MS);
  });
  try {
    const resumen = await Promise.race([lectura, tope]);
    if (resumen === TOPE) {
      logger.error(`${etiqueta} el ERP no respondió en ${TIEMPO_ERP_MS / 1000} s`);
      return { resumen: {}, error: ERP_ERROR };
    }
    logger.info(`${etiqueta} erp n=${contratos.length} ms=${Date.now() - inicio}`);
    return { resumen, error: null };
  } catch (err) {
    logger.error(`${etiqueta} no se pudieron leer los datos del ERP: ${err.message}`);
    return { resumen: {}, error: ERP_ERROR };
  } finally {
    clearTimeout(temporizador);
  }
}

// Los datos del servicio de una orden: los del ERP, y las exequias de H360 o,
// si H360 no tiene ninguna, la exequia del ERP.
function servicioDe(orden, propias) {
  const delErp = orden?.exequia ? [{ origen: 'ERP', tipo: 'Exequia', ...orden.exequia }] : [];
  return {
    tipo_servicio: orden?.tipo_servicio ?? null,
    convenio: orden?.convenio ?? null,
    destino_final: orden?.destino_final ?? null,
    observaciones: orden?.observaciones ?? null,
    exequias: propias.length ? propias : delErp
  };
}

async function armar(homenajes) {
  const asistencias = [...new Set(homenajes.map((h) => h.asistencia_id).filter((id) => id != null))];
  const contratos = [...new Set(homenajes.map((h) => textoONull(h.contrato)).filter(Boolean))];
  const [exequias, erp] = await Promise.all([repo.exequiasDe(asistencias), leerErp(contratos, LECTURA_SALAS)]);

  const exequiasPor = new Map();
  for (const e of exequias) {
    const lista = exequiasPor.get(e.asistencia_id) || [];
    lista.push(exequiaH360(e));
    exequiasPor.set(e.asistencia_id, lista);
  }

  const servicios = {};
  for (const h of homenajes) {
    const contrato = textoONull(h.contrato);
    const orden = (contrato && erp.resumen[contrato]) || null;
    servicios[h.id] = servicioDe(orden, exequiasPor.get(h.asistencia_id) || []);
  }
  return { erp_error: erp.error, servicios };
}

/**
 * Datos del servicio de la orden que el asesor anotó en el prospecto, con las
 * mismas reglas que las tarjetas de salas, más el contratante de la orden en el
 * ERP. `contrato` llega limpio (utils/ordenServicio). `encontrada` dice si el
 * ERP conoce la orden; es null cuando el ERP no respondió.
 */
async function deContrato(contrato) {
  const [exequias, erp] = await Promise.all([
    repo.asistenciasConContrato(contrato).then((ids) => repo.exequiasDe(ids)),
    leerErp([contrato], LECTURA_PROSPECTO)
  ]);
  const orden = erp.resumen[contrato] || null;
  return {
    erp_error: erp.error,
    encontrada: erp.error ? null : !!orden,
    servicio: servicioDe(orden, exequias.map(exequiaH360)),
    contratante: orden?.contratante ?? null
  };
}

module.exports = { armar, deContrato };
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx jest tests/homenajesSala.repo.test.js tests/datosServicio.test.js tests/salas.service.test.js tests/salas.routes.test.js`

Expected: PASS, todas. La prueba de `armar` que pide `resumenServicios` con `['C-55']` sigue pasando: salas lo llama con un solo argumento.

- [ ] **Step 6: Commit**

```bash
git add src/sv/services/homenajesSala.repo.js src/sv/services/datosServicio.js tests/homenajesSala.repo.test.js tests/datosServicio.test.js
git commit -m "feat(sv): datos del servicio de un contrato para la ficha del prospecto

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 5: Ruta GET /prospectos/:id/orden-servicio (backend)

**Files:**
- Modify: `src/sv/services/prospectos.service.js` (función nueva `obtenerOrdenServicio` y su export)
- Modify: `src/sv/controllers/prospectos.controller.js` (imports, `ordenServicio` y su export)
- Modify: `src/sv/routes/prospectos.routes.js`
- Modify: `tests/prospectosObtenerAlcance.test.js`
- Create: `tests/prospectosOrdenServicio.routes.test.js`

**Interfaces:**
- Consumes:
  - `ordenServicioValida` (Task 1);
  - `datosServicio.deContrato(contrato)` (Task 4);
  - `fueraDeAlcance(user, scope, prospecto)`, de `src/sv/utils/alcanceProspecto.js` (ya existe).
- Produces:
  - `prospectos.obtenerOrdenServicio(id) → SvProspecto | null`, con `prosp_id`, `prosp_asesor_id`, `prosp_grupo_id`, `prosp_area_id` y `prosp_orden_servicio`.
  - La ruta responde `{ success: true, data: { contrato, encontrada, erp_error, servicio, contratante } }`, que usa GenFlow (Task 7).

- [ ] **Step 1: Escribir las pruebas (fallan)**

En `tests/prospectosObtenerAlcance.test.js`:

1. Reemplazar:

```js
const { obtenerAlcance } = require('../src/sv/services/prospectos.service');
```

por:

```js
const { obtenerAlcance, obtenerOrdenServicio } = require('../src/sv/services/prospectos.service');
```

2. Agregar al final:

```js
test('obtenerOrdenServicio carga los campos del alcance y el número de orden, sin include', async () => {
  const fila = { prosp_id: 5, prosp_asesor_id: 10, prosp_grupo_id: 1, prosp_area_id: 1, prosp_orden_servicio: '42662' };
  SvProspecto.findByPk.mockResolvedValue(fila);
  await expect(obtenerOrdenServicio(5)).resolves.toBe(fila);
  expect(SvProspecto.findByPk).toHaveBeenCalledWith(5, {
    attributes: ['prosp_id', 'prosp_asesor_id', 'prosp_grupo_id', 'prosp_area_id', 'prosp_orden_servicio']
  });
});
```

Crear `tests/prospectosOrdenServicio.routes.test.js`:

```js
/**
 * GET /prospectos/:id/orden-servicio (spec 2026-12-01): datos de la orden del
 * ERP que el asesor anotó en el prospecto. Mismo alcance que la ficha, con el
 * svAreaGuard real. Servicios simulados: no toca la base ni el ERP.
 */
jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));
jest.mock('../src/sv/services/prospectos.service');
jest.mock('../src/sv/services/datosServicio', () => ({ armar: jest.fn(), deContrato: jest.fn() }));

const express = require('express');
const request = require('supertest');
const prospectos = require('../src/sv/services/prospectos.service');
const datosServicio = require('../src/sv/services/datosServicio');
const { svAreaGuard } = require('../src/sv/middleware/svAreaGuard');
const { capturarAsync } = require('../src/sv/utils/capturarAsync');
const { svErrorHandler } = require('../src/sv/middleware/svErrorHandler');
const { escuchar, cerrarTodos } = require('./helpers/servidorLocal');

const ASESOR     = { usr_id: 10, usr_area_id: 1, usr_grupo_id: 1, rol: { rol_codigo: 'ASESOR', rol_nivel: 4 } };
const SUPERVISOR = { usr_id: 20, usr_area_id: 1, usr_grupo_id: 1, gruposExtra: [], rol: { rol_codigo: 'SUPERVISOR', rol_nivel: 3 } };

// 100 a 102: del asesor 10, grupo 1. 200: de otro asesor, en el grupo 2 de la misma área.
const FILAS = {
  100: { prosp_id: 100, prosp_asesor_id: 10, prosp_grupo_id: 1, prosp_area_id: 1, prosp_orden_servicio: '42662' },
  101: { prosp_id: 101, prosp_asesor_id: 10, prosp_grupo_id: 1, prosp_area_id: 1, prosp_orden_servicio: null },
  102: { prosp_id: 102, prosp_asesor_id: 10, prosp_grupo_id: 1, prosp_area_id: 1, prosp_orden_servicio: ' 42662 ' },
  200: { prosp_id: 200, prosp_asesor_id: 30, prosp_grupo_id: 2, prosp_area_id: 1, prosp_orden_servicio: '42662' }
};
const DATOS = {
  erp_error: null, encontrada: true,
  servicio: { tipo_servicio: 'Completos', convenio: 'Planes Integral', destino_final: null, observaciones: null, exequias: [] },
  contratante: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' }
};
const SIN_ORDEN = { contrato: null, encontrada: null, erp_error: null, servicio: null, contratante: null };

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
const get = async (user, id) => request(await app(user)).get(`/api/sv/prospectos/${id}/orden-servicio`);

beforeEach(() => {
  jest.resetAllMocks();
  prospectos.obtenerOrdenServicio.mockImplementation(async (id) => FILAS[id] || null);
  datosServicio.deContrato.mockResolvedValue(DATOS);
});
afterEach(cerrarTodos);

describe('GET /prospectos/:id/orden-servicio', () => {
  test('asesor con su prospecto y número de orden → 200 con los datos de la orden', async () => {
    const r = await get(ASESOR, 100);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: { contrato: '42662', ...DATOS } });
    expect(prospectos.obtenerOrdenServicio).toHaveBeenCalledWith(100);
    expect(datosServicio.deContrato).toHaveBeenCalledWith('42662');
  });

  test('sin número de orden → 200 con todo en null y sin consultar H360 ni el ERP', async () => {
    const r = await get(ASESOR, 101);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: SIN_ORDEN });
    expect(datosServicio.deContrato).not.toHaveBeenCalled();
  });

  test('el número guardado con espacios alrededor se consulta limpio', async () => {
    const r = await get(ASESOR, 102);
    expect(r.body.data.contrato).toBe('42662');
    expect(datosServicio.deContrato).toHaveBeenCalledWith('42662');
  });

  test('asesor con un prospecto ajeno → 403 sin consultar', async () => {
    const r = await get(ASESOR, 200);
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('FORBIDDEN');
    expect(datosServicio.deContrato).not.toHaveBeenCalled();
  });

  test('supervisor con un prospecto de otro grupo → 403', async () => {
    const r = await get(SUPERVISOR, 200);
    expect(r.status).toBe(403);
    expect(datosServicio.deContrato).not.toHaveBeenCalled();
  });

  test('prospecto que no existe → 404', async () => {
    const r = await get(ASESOR, 999);
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ success: false, error: 'NOT_FOUND', message: 'Prospecto no encontrado' });
  });

  test.each([['abc'], ['1e3'], ['0']])('id %p → 404 sin consultar', async (id) => {
    const r = await get(ASESOR, id);
    expect(r.status).toBe(404);
    expect(prospectos.obtenerOrdenServicio).not.toHaveBeenCalled();
  });

  test('un error inesperado → 500', async () => {
    datosServicio.deContrato.mockRejectedValue(new Error('db caída'));
    const r = await get(ASESOR, 100);
    expect(r.status).toBe(500);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/prospectosObtenerAlcance.test.js tests/prospectosOrdenServicio.routes.test.js`

Expected: FAIL.
- `obtenerOrdenServicio is not a function`.
- La ruta responde 404 (Express no la conoce) o `prospectos.obtenerOrdenServicio` es `undefined` en el automock.

- [ ] **Step 3: Implementar el servicio**

En `src/sv/services/prospectos.service.js`:

1. Después de la función `obtenerAlcance` (termina en `}` después de `attributes: ['prosp_id', 'prosp_asesor_id', 'prosp_grupo_id', 'prosp_area_id']`), agregar:

```js

// Lo que necesita GET /prospectos/:id/orden-servicio: los campos del alcance y
// el número de orden. obtenerAlcance no se toca: lo usan gestiones y ventas.
async function obtenerOrdenServicio(id) {
  return SvProspecto.findByPk(id, {
    attributes: ['prosp_id', 'prosp_asesor_id', 'prosp_grupo_id', 'prosp_area_id', 'prosp_orden_servicio']
  });
}
```

2. En `module.exports`, reemplazar:

```js
  list, panelDia, agendaMes, obtenerCompleto, obtenerAlcance, crear, actualizar, actualizarProductos,
```

por:

```js
  list, panelDia, agendaMes, obtenerCompleto, obtenerAlcance, obtenerOrdenServicio, crear, actualizar, actualizarProductos,
```

- [ ] **Step 4: Implementar el controlador**

En `src/sv/controllers/prospectos.controller.js`:

1. Después de `const { fueraDeAlcance } = require('../utils/alcanceProspecto');`, agregar:

```js
const { ordenServicioValida } = require('../utils/ordenServicio');
const datosServicio = require('../services/datosServicio');
```

2. Después de la función `getOne` (antes de `async function create`), agregar. Antes de pegarla, confirmar con `grep -n "idDe" src/sv/controllers/prospectos.controller.js` que no exista ya un `idDe` en el archivo; si existe, usar ese y no declarar otro.

```js
// Solo cifras: parseInt acepta '12abc' y Number acepta '1e3' o ' 40'.
const idDe = (req) => {
  const id = /^\d{1,10}$/.test(req.params.id) ? Number(req.params.id) : 0;
  return id > 0 ? id : null;
};

// GET /prospectos/:id/orden-servicio — datos de la orden del ERP que el asesor
// anotó en el prospecto (spec 2026-12-01). Mismo alcance que la ficha. Solo lee.
async function ordenServicio(req, res, next) {
  try {
    const id = idDe(req);
    const p = id ? await prospectos.obtenerOrdenServicio(id) : null;
    if (!p) return fail(res, 404, ERROR_CODES.NOT_FOUND, 'Prospecto no encontrado');

    const motivo = fueraDeAlcance(req.user, req.scope, p);
    if (motivo) return fail(res, 403, ERROR_CODES.FORBIDDEN, motivo);

    const contrato = ordenServicioValida(p.prosp_orden_servicio);
    if (!contrato) {
      return ok(res, { contrato: null, encontrada: null, erp_error: null, servicio: null, contratante: null });
    }
    return ok(res, { contrato, ...(await datosServicio.deContrato(contrato)) });
  } catch (e) {
    return next(e);
  }
}
```

3. En `module.exports`, reemplazar:

```js
  list, panelDia, agendaMes, getOne, create, update, actualizarProductos,
```

por:

```js
  list, panelDia, agendaMes, getOne, ordenServicio, create, update, actualizarProductos,
```

- [ ] **Step 5: Implementar la ruta**

En `src/sv/routes/prospectos.routes.js`, después de la línea:

```js
router.get  ('/:id/ventas',          ventas.listarDeProspecto);                    // ventas del cliente
```

agregar:

```js
router.get  ('/:id/orden-servicio',  ctrl.ordenServicio);                          // datos de la orden del ERP
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx jest tests/prospectosObtenerAlcance.test.js tests/prospectosOrdenServicio.routes.test.js tests/prospectosGetOne.test.js tests/prospectosAlcance.routes.test.js`

Expected: PASS, todas.

- [ ] **Step 7: Correr toda la suite del backend**

Run: `npx jest 2>&1 | grep -E "^(FAIL|Tests:|Test Suites:)"`

Expected:
- Solo pueden fallar las cinco suites que ya fallaban antes de este trabajo:
  - `test/grupoIndivII.test.js`
  - `tests/invitacion.service.test.js`
  - `src/masajes/__tests__/adapters.test.js`
  - `src/masajes/__tests__/adapters.n8n.test.js`
  - `tests/afiliadoEmpresaAccess.test.js`
- A veces fallan solas `tests/strictRateLimit`, `tests/jornadaObligatoria.routes`, `tests/eventosMulti.routes` o `tests/usuariosAd.routes`. Si falla otra, correrla sola. Si falla sola, arreglar antes del commit.

- [ ] **Step 8: Commit**

```bash
git add src/sv/services/prospectos.service.js src/sv/controllers/prospectos.controller.js src/sv/routes/prospectos.routes.js \
  tests/prospectosObtenerAlcance.test.js tests/prospectosOrdenServicio.routes.test.js
git commit -m "feat(sv): GET /prospectos/:id/orden-servicio con los datos de la orden del ERP

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 6: El campo en Nuevo prospecto y en Editar datos comerciales (GenFlow)

**Files:**
- Create: `src/utils/ordenServicio.js`
- Modify: `src/api/prospectosApi.js`
- Modify: `src/components/crm/NuevoProspecto.vue`
- Modify: `src/components/crm/EditarComercialModal.vue`
- Create: `src/components/crm/__tests__/NuevoProspecto.orden.spec.js`
- Modify: `src/components/crm/__tests__/EditarComercialModal.spec.js`

**Interfaces:**
- Produces:
  - `src/utils/ordenServicio.js` exporta `MAX_ORDEN_SERVICIO` (`20`) y `limpiarOrden(texto) → string`, que quita todos los espacios.
  - `prospectosApi.ordenServicio(id)` → `GET /prospectos/${id}/orden-servicio` y devuelve `r.data`, es decir `{ success, data }`.
  - Los dos formularios envían `prosp_orden_servicio`.

- [ ] **Step 1: Escribir las pruebas (fallan)**

Crear `src/components/crm/__tests__/NuevoProspecto.orden.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/personasApi', () => ({ personasApi: { buscar: vi.fn(), create: vi.fn() } }));

import { personasApi } from '@/api/personasApi';
import { useConfigStore } from '@/stores/useConfigStore';
import { useProspectosStore } from '@/stores/useProspectosStore';
import NuevoProspecto from '@/components/crm/NuevoProspecto.vue';

async function enPaso2() {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useConfigStore(pinia).actual = {
    productos: [], fuentes: [], puntos: [],
    estados: [{ estado_id: 11, estado_grupo_id: 1, estado_activo: 1, estado_orden: 1, estado_nombre: 'Nuevo', estado_es_ganado: 0 }]
  };
  personasApi.buscar.mockRejectedValue({ response: { status: 404 } });
  const w = mount(NuevoProspecto, {
    props: { open: false, areaId: 1, grupoId: 1 },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  await w.setProps({ open: true });
  await w.find('input').setValue('3001234567');
  await w.findAll('button').find((b) => b.text().trim() === 'Validar teléfono').trigger('click');
  await flushPromises();
  return { w, store: useProspectosStore(pinia) };
}

async function crear(w, store) {
  personasApi.create.mockResolvedValue({ data: { persona_id: 500 } });
  store.crear.mockResolvedValue({ prosp_id: 900 });
  const nombre = w.findAll('input').find((i) => i.element.value === '' && i.attributes('type') !== 'email');
  await nombre.setValue('Marta');
  await w.findAll('button').find((b) => b.text().trim() === 'Crear prospecto').trigger('click');
  await flushPromises();
  return store.crear.mock.calls[0][0];
}

describe('NuevoProspecto: número de orden (contrato)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('el campo está en Datos comerciales, es opcional, con el ejemplo y hasta 20 caracteres', async () => {
    const { w } = await enPaso2();
    const campo = w.get('[data-testid="campo-orden"]');
    expect(w.get('label[for="nuevo-prospecto-orden"]').text()).toBe('Número de orden (contrato)');
    expect(campo.attributes('placeholder')).toBe('Ej. 42662');
    expect(campo.attributes('maxlength')).toBe('20');
    expect(campo.attributes('required')).toBeUndefined();
  });

  it('envía el número sin espacios', async () => {
    const { w, store } = await enPaso2();
    await w.get('[data-testid="campo-orden"]').setValue(' 42 662 ');
    const payload = await crear(w, store);
    expect(payload.prosp_orden_servicio).toBe('42662');
  });

  it('sin número no lo envía', async () => {
    const { w, store } = await enPaso2();
    const payload = await crear(w, store);
    expect(payload.prosp_orden_servicio).toBeUndefined();
  });
});
```

En `src/components/crm/__tests__/EditarComercialModal.spec.js`, agregar dentro de `describe('EditarComercialModal', ...)`, antes de `it('error: aviso y sigue abierta', ...`:

```js
  it('abre con el número de orden actual y el campo admite hasta 20 caracteres', () => {
    const { w } = montar({ ...PROSP, prosp_orden_servicio: '42662' });
    expect(sel(w, 'campo-orden').element.value).toBe('42662');
    expect(sel(w, 'campo-orden').attributes('maxlength')).toBe('20');
    expect(sel(w, 'campo-orden').attributes('placeholder')).toBe('Ej. 42662');
    expect(w.get('label[for="editar-comercial-orden"]').text()).toBe('Número de orden (contrato)');
  });

  it('el número de orden se envía sin espacios', async () => {
    const { w, store } = montar();
    await sel(w, 'campo-orden').setValue(' 42 662 ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_orden_servicio: '42662' });
  });

  it('borrar el número de orden lo envía como null', async () => {
    const { w, store } = montar({ ...PROSP, prosp_orden_servicio: '42662' });
    await sel(w, 'campo-orden').setValue('   ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_orden_servicio: null });
  });

  it('el mismo número con espacios no cuenta como cambio', async () => {
    const { w, store } = montar({ ...PROSP, prosp_orden_servicio: '42662' });
    await sel(w, 'campo-orden').setValue(' 42662');
    await guardar(w);
    expect(store.actualizar).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/components/crm/__tests__/NuevoProspecto.orden.spec.js src/components/crm/__tests__/EditarComercialModal.spec.js`

Expected: FAIL. No existe `[data-testid="campo-orden"]`.

- [ ] **Step 3: Utilidad y API**

Crear `src/utils/ordenServicio.js`:

```js
// Número de la orden de servicio del ERP Karingsoft que se anota en el prospecto
// (spec 2026-12-01): hasta 20 caracteres, como en el ERP, y sin espacios.
export const MAX_ORDEN_SERVICIO = 20;

// Quita todos los espacios: el ERP no los usa y el backend rechaza el número con espacios.
export const limpiarOrden = (texto) => String(texto ?? '').replace(/\s+/g, '');
```

En `src/api/prospectosApi.js`, después de la línea de `actualizarProductos`, agregar:

```js
  // Datos de la orden del ERP que el asesor anotó en el prospecto (spec 2026-12-01)
  ordenServicio: (id) => api.get(`/prospectos/${id}/orden-servicio`).then(r => r.data),
```

- [ ] **Step 4: NuevoProspecto**

En `src/components/crm/NuevoProspecto.vue`:

1. Después de `import { tieneTipos } from '@/utils/catalogoProductos';`, agregar:

```js
import { MAX_ORDEN_SERVICIO, limpiarOrden } from '@/utils/ordenServicio';
```

2. En el estado inicial, reemplazar:

```js
  prosp_prioridad: 3,
  prosp_nota_inicial: '',
  productos: []
});
```

por:

```js
  prosp_prioridad: 3,
  prosp_nota_inicial: '',
  prosp_orden_servicio: '',
  productos: []
});
```

3. En el `watch(() => props.open, ...)`, reemplazar:

```js
    prospecto.value = { prosp_fuente_id: '', prosp_punto_id: '', prosp_estado_id: '',
      prosp_prioridad: 3, prosp_nota_inicial: '', productos: [] };
```

por:

```js
    prospecto.value = { prosp_fuente_id: '', prosp_punto_id: '', prosp_estado_id: '',
      prosp_prioridad: 3, prosp_nota_inicial: '', prosp_orden_servicio: '', productos: [] };
```

4. En el `payload` de `crear()`, reemplazar:

```js
      prosp_nota_inicial: prospecto.value.prosp_nota_inicial || null,
```

por:

```js
      prosp_nota_inicial: prospecto.value.prosp_nota_inicial || null,
      prosp_orden_servicio: limpiarOrden(prospecto.value.prosp_orden_servicio) || undefined,
```

5. En el template de "🎯 Datos comerciales", reemplazar:

```html
          <BaseSelect v-model="prospecto.prosp_prioridad" label="Prioridad (1-5)" :options="[1,2,3,4,5].map(n=>({value:n,label:String(n)}))" />
        </div>
```

por:

```html
          <BaseSelect v-model="prospecto.prosp_prioridad" label="Prioridad (1-5)" :options="[1,2,3,4,5].map(n=>({value:n,label:String(n)}))" />
          <div>
            <label class="sv-label" for="nuevo-prospecto-orden">Número de orden (contrato)</label>
            <input id="nuevo-prospecto-orden" v-model="prospecto.prosp_orden_servicio" data-testid="campo-orden"
                   class="sv-input" :maxlength="MAX_ORDEN_SERVICIO" placeholder="Ej. 42662" autocomplete="off" />
          </div>
        </div>
```

- [ ] **Step 5: EditarComercialModal**

En `src/components/crm/EditarComercialModal.vue`:

1. En el comentario del archivo, reemplazar:

```js
 * EditarComercialModal — fuente, punto, prioridad y nota inicial del prospecto.
```

por:

```js
 * EditarComercialModal — fuente, punto, prioridad, número de orden (contrato) y
 * nota inicial del prospecto.
```

2. Después de `import { useApiError } from '@/composables/useApiError';`, agregar:

```js
import { MAX_ORDEN_SERVICIO, limpiarOrden } from '@/utils/ordenServicio';
```

3. En `inicial(p)`, reemplazar:

```js
    prosp_prioridad:    String(p?.prosp_prioridad ?? 3),
    prosp_nota_inicial: p?.prosp_nota_inicial ?? ''
  };
```

por:

```js
    prosp_prioridad:    String(p?.prosp_prioridad ?? 3),
    prosp_orden_servicio: p?.prosp_orden_servicio ?? '',
    prosp_nota_inicial: p?.prosp_nota_inicial ?? ''
  };
```

4. En `cambios`, reemplazar:

```js
  if (f.prosp_prioridad !== base.prosp_prioridad) c.prosp_prioridad = Number(f.prosp_prioridad);
```

por:

```js
  if (f.prosp_prioridad !== base.prosp_prioridad) c.prosp_prioridad = Number(f.prosp_prioridad);
  const orden = limpiarOrden(f.prosp_orden_servicio);
  if (orden !== limpiarOrden(base.prosp_orden_servicio)) c.prosp_orden_servicio = orden || null;
```

5. En el template, reemplazar:

```html
      <BaseSelect v-model="form.prosp_prioridad" label="Prioridad (1-5)" :options="OPC_PRIORIDAD" data-testid="campo-prioridad" />
    </div>
```

por:

```html
      <BaseSelect v-model="form.prosp_prioridad" label="Prioridad (1-5)" :options="OPC_PRIORIDAD" data-testid="campo-prioridad" />
      <div>
        <label class="sv-label" for="editar-comercial-orden">Número de orden (contrato)</label>
        <input id="editar-comercial-orden" v-model="form.prosp_orden_servicio" data-testid="campo-orden"
               class="sv-input" :maxlength="MAX_ORDEN_SERVICIO" placeholder="Ej. 42662" autocomplete="off" />
      </div>
    </div>
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/crm/__tests__/NuevoProspecto.orden.spec.js src/components/crm/__tests__/EditarComercialModal.spec.js src/components/crm/__tests__/NuevoProspecto.productos.spec.js src/views/prenecesidad/__tests__/FichaCliente.editar.spec.js`

Expected: PASS, todas.

- [ ] **Step 7: Commit**

```bash
git add src/utils/ordenServicio.js src/api/prospectosApi.js src/components/crm/NuevoProspecto.vue src/components/crm/EditarComercialModal.vue \
  src/components/crm/__tests__/NuevoProspecto.orden.spec.js src/components/crm/__tests__/EditarComercialModal.spec.js
git commit -m "feat(crm): campo número de orden (contrato) al crear y al editar el prospecto

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 7: Datos de la orden en la ficha del cliente (GenFlow)

**Files:**
- Create: `src/components/crm/OrdenServicioCliente.vue`
- Modify: `src/views/prenecesidad/FichaCliente.vue`
- Create: `src/components/crm/__tests__/OrdenServicioCliente.spec.js`
- Create: `src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`

**Interfaces:**
- Consumes:
  - `prospectosApi.ordenServicio(id)` (Task 6), que resuelve a `{ success, data: { contrato, encontrada, erp_error, servicio, contratante } }` (Task 5);
  - `DatosServicio` (`src/components/salas/DatosServicio.vue`, ya existe, sin cambios), con props `servicio` (Object|null) y `cargando` (Boolean).
- Produces: `<OrdenServicioCliente :prosp-id="Number" :contrato="String" />`.

- [ ] **Step 1: Escribir las pruebas (fallan)**

Crear `src/components/crm/__tests__/OrdenServicioCliente.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { ordenServicio: vi.fn() } }));

import { prospectosApi } from '@/api/prospectosApi';
import OrdenServicioCliente from '@/components/crm/OrdenServicioCliente.vue';

enableAutoUnmount(afterEach);

const VACIO = { tipo_servicio: null, convenio: null, destino_final: null, observaciones: null, exequias: [] };
const SERVICIO = {
  tipo_servicio: 'Completos', convenio: 'Planes Integral',
  destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
  observaciones: 'Llegan a las 3', exequias: []
};
const EXQ = { origen: 'H360', tipo: 'Exequia', fecha: '2026-12-02', hora: '2:30 PM', lugar: 'Parroquia San José' };
const RESP = (extra = {}) => ({
  success: true,
  data: {
    contrato: '42662', encontrada: true, erp_error: null, servicio: SERVICIO,
    contratante: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' }, ...extra
  }
});
const montar = (props = {}) => mount(OrdenServicioCliente, { props: { prospId: 900, contrato: '42662', ...props } });
const hay = (w, id) => w.find(`[data-testid="${id}"]`).exists();
const texto = (w, id) => w.get(`[data-testid="${id}"]`).text();

describe('OrdenServicioCliente', () => {
  beforeEach(() => vi.clearAllMocks());

  it('muestra el contrato, los datos del servicio y el contratante', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP());
    const w = montar();
    await flushPromises();
    expect(prospectosApi.ordenServicio).toHaveBeenCalledWith(900);
    expect(texto(w, 'orden-titulo')).toBe('Contrato 42662');
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: Planes Integral');
    expect(texto(w, 'servicio-tipo')).toBe('Tipo de servicio: Completos');
    expect(texto(w, 'servicio-destino')).toBe('Destino final: Inhumación — JARDINES LOS OLIVOS');
    expect(texto(w, 'orden-contratante')).toBe('Contratante: MARTA GOMEZ RUIZ · 3001234567');
    expect(hay(w, 'aviso-orden')).toBe(false);
    expect(hay(w, 'orden-no-encontrada')).toBe(false);
  });

  it('mientras carga muestra el aviso de carga del servicio', async () => {
    prospectosApi.ordenServicio.mockReturnValue(new Promise(() => {}));
    const w = montar();
    await w.vm.$nextTick();
    expect(hay(w, 'servicio-cargando')).toBe(true);
  });

  it('contratante sin nombre dice "Sin nombre registrado"; sin contratante no hay línea', async () => {
    prospectosApi.ordenServicio.mockResolvedValueOnce(RESP({ contratante: { nombre: null, telefono: '3001234567' } }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'orden-contratante')).toBe('Contratante: Sin nombre registrado · 3001234567');

    prospectosApi.ordenServicio.mockResolvedValueOnce(RESP({ contratante: null }));
    const w2 = montar();
    await flushPromises();
    expect(hay(w2, 'orden-contratante')).toBe(false);
  });

  it('si el ERP falla: aviso, las exequias de H360, y Reintentar vuelve a pedir', async () => {
    prospectosApi.ordenServicio
      .mockResolvedValueOnce(RESP({ erp_error: 'No se pudieron leer los datos del ERP.', encontrada: null, contratante: null, servicio: { ...VACIO, exequias: [EXQ] } }))
      .mockResolvedValueOnce(RESP());
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-orden')).toContain('No se pudieron leer los datos del ERP.');
    expect(hay(w, 'servicio-exequias')).toBe(true);
    expect(hay(w, 'orden-no-encontrada')).toBe(false);

    await w.get('[data-testid="reintentar-orden"]').trigger('click');
    await flushPromises();
    expect(prospectosApi.ordenServicio).toHaveBeenCalledTimes(2);
    expect(hay(w, 'aviso-orden')).toBe(false);
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: Planes Integral');
  });

  it('si la petición falla: aviso de falla con Reintentar', async () => {
    prospectosApi.ordenServicio.mockRejectedValue(new Error('Network Error'));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-orden')).toContain('No se pudieron cargar los datos de la orden.');
    expect(hay(w, 'reintentar-orden')).toBe(true);
  });

  it('orden que el ERP no conoce: lo dice y no muestra datos vacíos', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP({ encontrada: false, contratante: null, servicio: VACIO }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'orden-no-encontrada')).toBe('El ERP no tiene la orden 42662. Revisa el número.');
    expect(hay(w, 'datos-servicio')).toBe(false);
  });

  it('orden que el ERP no conoce pero con exequias en H360: las muestra', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP({ encontrada: false, contratante: null, servicio: { ...VACIO, exequias: [EXQ] } }));
    const w = montar();
    await flushPromises();
    expect(hay(w, 'orden-no-encontrada')).toBe(true);
    expect(hay(w, 'servicio-exequias')).toBe(true);
  });

  it('vuelve a pedir cuando cambia el número y descarta la respuesta vieja', async () => {
    let resolverVieja;
    prospectosApi.ordenServicio
      .mockReturnValueOnce(new Promise((r) => { resolverVieja = r; }))
      .mockResolvedValueOnce(RESP({ contrato: '50000', servicio: { ...SERVICIO, convenio: 'NUEVO' } }));
    const w = montar();
    await w.setProps({ contrato: '50000' });
    await flushPromises();
    resolverVieja(RESP());
    await flushPromises();
    expect(prospectosApi.ordenServicio).toHaveBeenCalledTimes(2);
    expect(texto(w, 'orden-titulo')).toBe('Contrato 50000');
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: NUEVO');
  });
});
```

Crear `src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`:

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

import { prospectosApi } from '@/api/prospectosApi';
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

describe('FichaCliente: número de orden (contrato)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prospectosApi.ordenServicio.mockResolvedValue({
      success: true,
      data: { contrato: '42662', encontrada: true, erp_error: null, contratante: null,
        servicio: { tipo_servicio: null, convenio: 'Planes Integral', destino_final: null, observaciones: null, exequias: [] } }
    });
  });

  it('sin número no hay fila ni tarjeta, y no se pide nada', async () => {
    const w = await montar();
    expect(w.find('[data-testid="dato-orden"]').exists()).toBe(false);
    expect(w.find('[data-testid="orden-servicio"]').exists()).toBe(false);
    expect(prospectosApi.ordenServicio).not.toHaveBeenCalled();
  });

  it('con número muestra la fila en Comercial y la tarjeta con los datos de la orden', async () => {
    const w = await montar({ prosp_orden_servicio: '42662' });
    expect(w.get('[data-testid="dato-orden"] dt').text()).toBe('N.º de orden');
    expect(w.get('[data-testid="dato-orden"] dd').text()).toBe('42662');
    expect(w.get('[data-testid="orden-titulo"]').text()).toBe('Contrato 42662');
    expect(w.get('[data-testid="servicio-convenio"]').text()).toBe('Convenio: Planes Integral');
    expect(prospectosApi.ordenServicio).toHaveBeenCalledWith(900);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/components/crm/__tests__/OrdenServicioCliente.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`

Expected: FAIL.
- `OrdenServicioCliente.vue` no existe: falla la resolución del import.
- En la ficha, no existe `dato-orden`.

- [ ] **Step 3: Crear el componente**

Crear `src/components/crm/OrdenServicioCliente.vue`:

```vue
<script setup>
/**
 * OrdenServicioCliente.vue — datos de la orden de servicio del ERP que el asesor
 * anotó en el prospecto (spec 2026-12-01): los mismos de las tarjetas de salas
 * (DatosServicio) y el contratante de la orden.
 *
 *   <OrdenServicioCliente :prosp-id="p.prosp_id" :contrato="p.prosp_orden_servicio" />
 *
 * Pide GET /prospectos/:id/orden-servicio al montarse y cada vez que cambia el
 * número. Si algo falla, avisa y deja reintentar: el resto de la ficha sigue igual.
 */
import { ref, computed, watch } from 'vue';
import { prospectosApi } from '@/api/prospectosApi';
import DatosServicio from '@/components/salas/DatosServicio.vue';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  prospId:  { type: Number, required: true },
  contrato: { type: String, required: true }
});

const AVISO_ERP = 'No se pudieron leer los datos del ERP.';
const AVISO_FALLA = 'No se pudieron cargar los datos de la orden.';

const datos = ref(null);
const cargando = ref(false);
const aviso = ref(null);
let pedido = 0;   // solo se aplica la respuesta de la última petición

// Reintentar conserva lo que ya se ve (por ejemplo, las exequias de H360) hasta
// que llega la respuesta nueva.
async function cargar() {
  const este = ++pedido;
  cargando.value = true;
  try {
    const r = (await prospectosApi.ordenServicio(props.prospId)).data;
    if (este !== pedido) return;
    datos.value = r || null;
    aviso.value = r?.erp_error ? AVISO_ERP : null;
  } catch {
    if (este !== pedido) return;
    aviso.value = AVISO_FALLA;
  } finally {
    if (este === pedido) cargando.value = false;
  }
}

// Otro cliente u otro número: lo anterior ya no vale.
watch(() => [props.prospId, props.contrato], () => {
  datos.value = null;
  aviso.value = null;
  cargar();
}, { immediate: true });

const noEncontrada = computed(() => datos.value?.encontrada === false);
// Si el ERP no conoce la orden, solo se muestran datos si H360 tiene exequias.
const mostrarServicio = computed(() => !noEncontrada.value || !!datos.value?.servicio?.exequias?.length);
</script>

<template>
  <section class="sv-card p-4 mb-4" data-testid="orden-servicio">
    <h3 data-testid="orden-titulo" class="text-xs text-text3 uppercase tracking-wide mb-2">Contrato {{ contrato }}</h3>

    <div v-if="aviso" data-testid="aviso-orden" role="status"
         class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ aviso }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="reintentar-orden"
                  :loading="cargando" @click="cargar">Reintentar</BaseButton>
    </div>

    <p v-if="noEncontrada" data-testid="orden-no-encontrada" class="text-sm text-text2 mb-2">
      El ERP no tiene la orden {{ contrato }}. Revisa el número.
    </p>

    <DatosServicio v-if="mostrarServicio" :servicio="datos?.servicio || null" :cargando="cargando" />

    <div v-if="datos?.contratante" data-testid="orden-contratante" class="text-sm mt-1">
      <span class="text-text3">Contratante:</span>
      {{ datos.contratante.nombre || 'Sin nombre registrado' }}
      <span v-if="datos.contratante.telefono" class="text-text3">· {{ datos.contratante.telefono }}</span>
    </div>
  </section>
</template>
```

- [ ] **Step 4: Integrarlo en la ficha**

En `src/views/prenecesidad/FichaCliente.vue`:

1. Después de `import EditarProductosModal from '@/components/crm/EditarProductosModal.vue';`, agregar:

```js
import OrdenServicioCliente from '@/components/crm/OrdenServicioCliente.vue';
```

2. En la tarjeta "Comercial", reemplazar:

```html
            <div class="flex"><dt class="text-text3 w-28">Prioridad</dt><dd>{{ p.prosp_prioridad }} / 5</dd></div>
```

por:

```html
            <div class="flex"><dt class="text-text3 w-28">Prioridad</dt><dd>{{ p.prosp_prioridad }} / 5</dd></div>
            <div v-if="p.prosp_orden_servicio" class="flex" data-testid="dato-orden"><dt class="text-text3 w-28">N.º de orden</dt><dd>{{ p.prosp_orden_servicio }}</dd></div>
```

3. Reemplazar:

```html
      <!-- Productos -->
      <section class="sv-card p-4 mb-4">
```

por:

```html
      <!-- Orden de servicio del ERP (spec 2026-12-01) -->
      <OrdenServicioCliente v-if="p.prosp_orden_servicio" :prosp-id="p.prosp_id" :contrato="p.prosp_orden_servicio" />

      <!-- Productos -->
      <section class="sv-card p-4 mb-4">
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/crm/__tests__/OrdenServicioCliente.spec.js src/views/prenecesidad/__tests__/ src/components/salas/__tests__/DatosServicio.spec.js`

Expected: PASS, todas. Las demás pruebas de la ficha siguen igual: sus prospectos no traen número de orden.

- [ ] **Step 6: Correr toda la suite y el build**

Run: `npx vitest run 2>&1 | tail -5 && npm run build 2>&1 | tail -3`

Expected:
- Todas las pruebas pasan. Hoy son 744, más las nuevas.
- El build termina sin errores.

- [ ] **Step 7: Commit**

```bash
git add src/components/crm/OrdenServicioCliente.vue src/views/prenecesidad/FichaCliente.vue \
  src/components/crm/__tests__/OrdenServicioCliente.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js
git commit -m "feat(crm): la ficha muestra los datos de la orden del ERP del número anotado

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

## Publicación (la hace el usuario, con su sí en cada paso; no es tarea de los subagentes)

1. **Migración 032 en Workbench**, con `USE serfuweb;`.
2. **Backend.** Push de la rama a `origin/main`, revisando antes que sea ancestro. Luego `deploy-mantix`.
3. **GenFlow.** `merge --ff-only` a main, push, build, respaldo y `publicar-genflow.sh`.

**Reversión:** primero GenFlow y después el backend. La columna se puede quedar.
