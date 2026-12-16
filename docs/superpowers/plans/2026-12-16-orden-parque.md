# Número de orden de parque — plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDA: usar superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para implementar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** el cliente tiene un campo "N.º orden de parque" en sus datos comerciales, y la ficha muestra lo que el ERP Karingsoft tiene de esa orden: la orden, el lote o la bóveda, las exhumaciones, la cremación y los responsables.

**Arquitectura:**
- **Backend:**
  - Columna nueva `prosp_orden_parque`.
  - `karingsoft.ordenParque` lee las cinco partes en una sola petición al ERP.
  - `sv/services/ordenParque.deNumero` la envuelve con el tope de 10 s. El tope sale a un ayudante compartido, `sv/utils/conTope.js`, que también usa `datosServicio`.
  - Ruta nueva `GET /prospectos/:id/orden-parque`.
- **GenFlow:**
  - Campo en `EditarComercialModal` y fila en la tarjeta "Comercial".
  - Componente nuevo `OrdenParqueCliente.vue`, debajo de `OrdenServicioCliente`.

**Tecnología:**
- Backend: Express, Sequelize (MySQL), mssql (ERP), Joi y jest.
- GenFlow: Vue 3 `<script setup>`, Pinia, Tailwind, dayjs, Vitest y @vue/test-utils.

**Spec:** `docs/superpowers/specs/2026-12-16-orden-parque-design.md`, en el worktree de GenFlow.

## Restricciones globales

- **Dónde se trabaja:**
  - **Backend:** worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-orden-parque`, rama `feat/orden-parque`. Tareas 1 a 4.
  - **GenFlow:** worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-orden-parque`, rama `feat/orden-parque`. Tareas 5 y 6.
  - No cambiar de rama, no hacer push y no tocar `main` de ningún repo.
- **Nunca** conectarse a la base compartida ni al ERP:
  - nada de `server.js` ni `sequelize.sync`;
  - todas las pruebas simulan los modelos y `mssql`.
- **El número de orden de parque:**
  - se guarda y se consulta **tal como viene**, sin espacios alrededor;
  - nunca se agrega ni se quita el cero de adelante (`'024132'` y `'24132'` son órdenes distintas);
  - hasta 20 caracteres y sin espacios por dentro.
- **Consultas al ERP:**
  - el número va siempre como parámetro `@p_orden` `VarChar(20)`, nunca pegado al SQL;
  - solo `SELECT`;
  - las fechas salen como texto con `CONVERT(varchar(10), x, 23)`;
  - las órdenes de parque son `salas_ordenes` con `o.tipo = 1`.
- **No se leen ni se muestran:**
  - la causa del deceso, el certificado de defunción, padre, madre, estado civil, escolaridad, profesión ni ocupación;
  - los servicios (`salas_ordenes_detalle`) ni las operaciones (`salas_ordenes_operaciones`).
- **Los logs** llevan solo identificadores y conteos: ni números de orden, ni nombres, ni teléfonos.
- **Textos exactos de GenFlow:**
  - fila de la tarjeta: "Orden de parque";
  - campo: "N.º orden de parque";
  - ayuda: "Con el cero adelante, ej. 024132";
  - título de la tarjeta: "Orden de parque {número}";
  - no encontrada: "El ERP no tiene la orden de parque {número}. Revisa el número: las órdenes de parque llevan el cero adelante.";
  - carga: "Cargando…".
- **Estilo de código:**
  - en el backend, `src/h360/services/karingsoft.service.js` va **sin punto y coma**; el resto de `src/sv` y `tests/` va **con** punto y coma;
  - GenFlow va con punto y coma;
  - comentarios en español.
- **Commits:**
  - en español, con prefijo `feat(sv)` / `refactor(sv)` / `test(sv)` en el backend y `feat(crm)` en GenFlow;
  - cada uno termina con la firma del modelo que lo hace, por ejemplo `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- **Suites que ya fallan en `main` del backend** y no son regresiones:
  - `src/masajes/__tests__/adapters.n8n.test.js`
  - `src/masajes/__tests__/adapters.test.js`
  - `tests/afiliadoEmpresaAccess.test.js`
  - `tests/invitacion.service.test.js`
  - `test/grupoIndivII.test.js`
  - `tests/publicEventos.routes.test.js` y `tests/strictRateLimit.test.js` a veces fallan por tiempo.

## Ajustes al spec que hace este plan

Se anotan también en el spec, en el mismo commit que este plan.

1. **Validación al editar.** El número de salas (`prosp_orden_servicio`) ya se valida en el esquema Joi de `PUT /prospectos/:id` (`crm.validation.js`). Ese esquema quita los campos que no conoce (`stripUnknown`), así que `prosp_orden_parque` tiene que estar ahí de todos modos.
   - Se valida igual, con el mismo validador `ordenServicio`.
   - Un número con espacios por dentro o largo responde **422** ("Datos inválidos", con el campo en el detalle) antes de llegar al servicio.
   - El servicio solo convierte `''` en `null`.
   - No se agrega un `VALIDATION_ERROR` propio.
2. **Destino final de respaldo.** Si la orden no tiene `pdf.descripcion`, `o.inhumacion` se traduce con el mapa `DESTINO_FINAL` que ya existe en `karingsoft.service.js`: `'I'` → Inhumación, `'C'` → Cremación, `'T'` → Traslado. Es el mismo de la tarjeta de salas; no se usa el texto en mayúsculas de la consulta.
3. **Constantes del tope.** `conTope.js` guarda también las dos constantes del tope del ERP, que hoy están en `datosServicio.js`:
   - `TIEMPO_ERP_MS = 10000`;
   - `ERP_ERROR = 'No se pudieron leer los datos del ERP.'`.

## Archivos

**Backend** (`.wt/mantix-backend-orden-parque`):

| Archivo | Qué |
|---|---|
| `src/sv/migrations/034_prospecto_orden_parque.sql` | nuevo: columna `prosp_orden_parque` |
| `src/sv/models/Prospecto.js` | campo `prosp_orden_parque` |
| `src/sv/validations/crm.validation.js` | `prosp_orden_parque` en `prospectos.update` |
| `src/sv/services/prospectos.service.js` | editable, registro de cambios, `''` → `null`, `obtenerOrdenParque(id)` |
| `src/sv/utils/conTope.js` | nuevo: carrera contra el tope y las constantes del tope del ERP |
| `src/sv/services/datosServicio.js` | `leerErp` usa `conTope` |
| `src/h360/services/karingsoft.service.js` | `ordenParque(numero)` y `TOPE_PARQUE` |
| `src/sv/services/ordenParque.js` | nuevo: `deNumero(numero)` |
| `src/sv/controllers/prospectos.controller.js` | `ordenParque` |
| `src/sv/routes/prospectos.routes.js` | `GET /:id/orden-parque` |
| `tests/prospectoOrdenParque.datos.test.js` | nuevo |
| `tests/prospectosActualizar.service.test.js` | dos pruebas más |
| `tests/prospectosObtenerAlcance.test.js` | una prueba más |
| `tests/conTope.test.js` | nuevo |
| `src/h360/services/__tests__/karingsoft.parque.test.js` | nuevo |
| `tests/ordenParque.service.test.js` | nuevo |
| `tests/prospectosOrdenParque.routes.test.js` | nuevo |

**GenFlow** (`.wt/crm-frontend-orden-parque`):

| Archivo | Qué |
|---|---|
| `src/api/prospectosApi.js` | `ordenParque(id)` |
| `src/components/crm/EditarComercialModal.vue` | campo "N.º orden de parque" |
| `src/views/prenecesidad/FichaCliente.vue` | fila en "Comercial" y la tarjeta nueva |
| `src/components/crm/OrdenParqueCliente.vue` | nuevo |
| `src/components/crm/__tests__/EditarComercialModal.spec.js` | cuatro pruebas más |
| `src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js` | pruebas de la fila y de la tarjeta |
| `src/components/crm/__tests__/OrdenParqueCliente.spec.js` | nuevo |

---

### Tarea 1: El campo `prosp_orden_parque` (backend)

**Dónde:** worktree del backend.

**Archivos:**
- Crear: `src/sv/migrations/034_prospecto_orden_parque.sql`
- Modificar: `src/sv/models/Prospecto.js` (líneas 28-29), `src/sv/validations/crm.validation.js` (líneas 130-131), `src/sv/services/prospectos.service.js` (líneas 19-20, 294-298, 391-397, 680-681)
- Pruebas: crear `tests/prospectoOrdenParque.datos.test.js`; modificar `tests/prospectosActualizar.service.test.js` y `tests/prospectosObtenerAlcance.test.js`

**Interfaces:**
- Produce:
  - columna y atributo `prosp_orden_parque` (VARCHAR(20), puede ser null);
  - `prospectos.service.obtenerOrdenParque(id)` → la fila con `['prosp_id', 'prosp_asesor_id', 'prosp_grupo_id', 'prosp_area_id', 'prosp_orden_parque']`, o `null`;
  - `PUT /prospectos/:id` acepta `prosp_orden_parque` (texto recortado, `''` o `null`).

- [ ] **Paso 1: Escribir las pruebas que fallan**

Crear `tests/prospectoOrdenParque.datos.test.js`:

```js
/**
 * Número de orden de parque del cliente (spec 2026-12-16): columna, modelo y
 * validación al editar. Modelos simulados: nunca toca la base.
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
const express = require('express');
const request = require('supertest');
const { DataTypes } = require('sequelize');
const { prospectos: v } = require('../src/sv/validations/crm.validation');
const { validate } = require('../src/sv/middleware/validate');
const { escuchar, cerrarTodos } = require('./helpers/servidorLocal');

afterEach(cerrarTodos);

describe('columna y modelo', () => {
  test('la migración 034 agrega la columna al final de la tabla, solo si no existe', () => {
    const sql = fs.readFileSync(path.join(__dirname, '../src/sv/migrations/034_prospecto_orden_parque.sql'), 'utf8');
    expect(sql).toMatch(/TABLE_NAME = 'sv_crm_prospectos'/);
    expect(sql).toMatch(/COLUMN_NAME = 'prosp_orden_parque'/);
    expect(sql).toMatch(/'ALTER TABLE sv_crm_prospectos ADD COLUMN prosp_orden_parque VARCHAR\(20\) NULL'/);
    expect(sql).not.toMatch(/\bAFTER\b/);
    expect(sql).toMatch(/PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;/);
  });

  test('el modelo tiene prosp_orden_parque como VARCHAR(20)', () => {
    let attrs = null;
    const modelo = { belongsTo: jest.fn(), hasMany: jest.fn(), hasOne: jest.fn() };
    require('../src/sv/models/Prospecto')({ define: (_n, a) => { attrs = a; return modelo; } }, DataTypes);
    expect(attrs.prosp_orden_parque.type.toString()).toBe('VARCHAR(20)');
  });
});

describe('validación al editar', () => {
  const validar = (schema, datos) => schema.validate(datos, { abortEarly: false, stripUnknown: true });

  test.each([['024132', '024132'], [' 024132 ', '024132'], ['24132', '24132'], ['', ''], [null, null]])(
    'acepta %p y queda %p (el cero no se toca)', (valor, queda) => {
      const u = validar(v.update, { prosp_orden_parque: valor });
      expect(u.error).toBeUndefined();
      expect(u.value.prosp_orden_parque).toBe(queda);
    });

  test.each([['024 132'], ['X'.repeat(21)], [24132]])('rechaza %p', (valor) => {
    expect(validar(v.update, { prosp_orden_parque: valor }).error).toBeDefined();
  });

  test('crear un cliente no recibe el número de orden de parque', () => {
    const BASE = { prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 5, prosp_estado_id: 1 };
    const c = validar(v.create, { ...BASE, prosp_orden_parque: '024132' });
    expect(c.error).toBeUndefined();
    expect(c.value).not.toHaveProperty('prosp_orden_parque');
  });

  test('PUT con un número con espacios por dentro o largo responde 422; uno válido pasa recortado', async () => {
    const a = express();
    a.use(express.json());
    a.put('/x', validate(v.update), (req, res) => res.json(req.body));
    const servidor = await escuchar(a);

    const espacios = await request(servidor).put('/x').send({ prosp_orden_parque: '024 132' });
    expect(espacios.status).toBe(422);
    const largo = await request(servidor).put('/x').send({ prosp_orden_parque: 'X'.repeat(21) });
    expect(largo.status).toBe(422);
    const bueno = await request(servidor).put('/x').send({ prosp_orden_parque: ' 024132 ' });
    expect(bueno.status).toBe(200);
    expect(bueno.body).toEqual({ prosp_orden_parque: '024132' });
  });
});
```

En `tests/prospectosActualizar.service.test.js`, dentro de `describe('actualizar', ...)` y justo después de la prueba `'el mismo número de orden no deja registro'`, agregar:

```js
  test('el número de orden de parque se guarda tal cual, con el cero, y queda en el registro de cambios', async () => {
    await prospectos.actualizar(900, { prosp_orden_parque: '024132' }, 10);
    expect(p.update).toHaveBeenCalledWith({ prosp_orden_parque: '024132' }, { transaction: t });
    expect(filas()).toEqual([['prosp_orden_parque', null, '024132']]);
  });

  test('borrar el número de orden de parque lo deja en null', async () => {
    p.prosp_orden_parque = '024132';
    await prospectos.actualizar(900, { prosp_orden_parque: '' }, 10);
    expect(p.update).toHaveBeenCalledWith({ prosp_orden_parque: null }, { transaction: t });
    expect(filas()).toEqual([['prosp_orden_parque', '024132', null]]);
  });
```

En `tests/prospectosObtenerAlcance.test.js`:
- cambiar la línea del `require` del servicio por:

```js
const { obtenerAlcance, obtenerOrdenServicio, obtenerOrdenParque } = require('../src/sv/services/prospectos.service');
```

- agregar al final del archivo:

```js
test('obtenerOrdenParque carga los campos del alcance y el número de orden de parque, sin include', async () => {
  const fila = { prosp_id: 5, prosp_asesor_id: 10, prosp_grupo_id: 1, prosp_area_id: 1, prosp_orden_parque: '024132' };
  SvProspecto.findByPk.mockResolvedValue(fila);
  await expect(obtenerOrdenParque(5)).resolves.toBe(fila);
  expect(SvProspecto.findByPk).toHaveBeenCalledWith(5, {
    attributes: ['prosp_id', 'prosp_asesor_id', 'prosp_grupo_id', 'prosp_area_id', 'prosp_orden_parque']
  });
});
```

- [ ] **Paso 2: Correr las pruebas y ver que fallan**

Correr: `npx jest tests/prospectoOrdenParque.datos.test.js tests/prospectosActualizar.service.test.js tests/prospectosObtenerAlcance.test.js`
Esperado: FALLAN.
- Falta el archivo 034.
- `attrs.prosp_orden_parque` es undefined.
- El esquema quita el campo.
- `obtenerOrdenParque` no es función.

- [ ] **Paso 3: Crear la migración**

Crear `src/sv/migrations/034_prospecto_orden_parque.sql`:

```sql
-- =====================================================================
-- SerVentas CRM — Migración 034: número de orden de parque del cliente
-- sv_crm_prospectos.prosp_orden_parque: número de la orden de parque del ERP
-- Karingsoft (salas_ordenes con tipo = 1) que el asesor anota en los datos
-- comerciales. Lleva el cero adelante ('024132') y se guarda tal como viene.
-- VARCHAR(20), como orden_servicio en el ERP. Opcional y sin índice
-- (spec 2026-12-16).
-- Idempotente. Debe correr ANTES de desplegar el backend que la usa: el modelo
-- SvProspecto lee la columna en toda consulta de prospectos, y server.js
-- (sequelize.sync con alter: false) no agrega columnas a tablas existentes.
-- =====================================================================
SET NAMES utf8mb4;

SET @ex = (SELECT COUNT(*) FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'sv_crm_prospectos'
              AND COLUMN_NAME = 'prosp_orden_parque');
SET @sql = IF(@ex = 0,
  'ALTER TABLE sv_crm_prospectos ADD COLUMN prosp_orden_parque VARCHAR(20) NULL',
  'SELECT "prosp_orden_parque ya existe" AS info');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
```

- [ ] **Paso 4: Modelo**

En `src/sv/models/Prospecto.js`, reemplazar la línea de `prosp_dia_pago` (la última del objeto de atributos) por:

```js
    prosp_dia_pago:            { type: DataTypes.TINYINT.UNSIGNED }, // día del mes en que paga, 1 a 31 (migración 033)
    prosp_orden_parque:        { type: DataTypes.STRING(20) }  // orden de parque del ERP Karingsoft, con el cero adelante (migración 034)
```

- [ ] **Paso 5: Validación al editar**

En `src/sv/validations/crm.validation.js`, dentro de `prospectos.update`, reemplazar:

```js
    prosp_orden_servicio:     ordenServicio,
    prosp_dia_pago:           diaDelMes.allow(null)   // día de pago de cada mes (spec 2026-12-03)
  }).min(1),
```

por:

```js
    prosp_orden_servicio:     ordenServicio,
    prosp_dia_pago:           diaDelMes.allow(null),  // día de pago de cada mes (spec 2026-12-03)
    // Orden de parque del ERP: el mismo validador que la de salas; el cero de adelante no se toca (spec 2026-12-16)
    prosp_orden_parque:       ordenServicio
  }).min(1),
```

No tocar `prospectos.create`.

- [ ] **Paso 6: Servicio**

En `src/sv/services/prospectos.service.js`:

1. `CAMPOS_REGISTRADOS` (líneas 19-20) queda:

```js
const CAMPOS_REGISTRADOS = ['prosp_prioridad', 'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id',
                            'prosp_orden_servicio', 'prosp_dia_pago', 'prosp_orden_parque'];
```

2. Justo después de la función `obtenerOrdenServicio`, agregar:

```js
// Lo que necesita GET /prospectos/:id/orden-parque: los campos del alcance y el
// número de la orden de parque (spec 2026-12-16).
async function obtenerOrdenParque(id) {
  return SvProspecto.findByPk(id, {
    attributes: ['prosp_id', 'prosp_asesor_id', 'prosp_grupo_id', 'prosp_area_id', 'prosp_orden_parque']
  });
}
```

3. En `actualizar`, la lista `editables` y la limpieza quedan:

```js
  const editables = ['prosp_prox_gestion_fecha', 'prosp_prox_gestion_hora', 'prosp_prioridad',
                     'prosp_zona_pap', 'prosp_nota_inicial', 'prosp_punto_id', 'prosp_fuente_id',
                     'prosp_orden_servicio', 'prosp_dia_pago', 'prosp_orden_parque'];
  const data = {};
  for (const k of editables) if (payload[k] !== undefined) data[k] = payload[k];
  // Borrar un número de orden (de salas o de parque) lo deja en null, no en texto vacío.
  if (data.prosp_orden_servicio === '') data.prosp_orden_servicio = null;
  if (data.prosp_orden_parque === '') data.prosp_orden_parque = null;
```

4. En `module.exports`, agregar `obtenerOrdenParque` después de `obtenerOrdenServicio`:

```js
module.exports = {
  list, panelDia, agendaMes, obtenerCompleto, obtenerAlcance, obtenerOrdenServicio, obtenerOrdenParque, crear, actualizar, actualizarProductos,
  reasignar, reasignacionMasiva, prospectosPorAsesor,
  sinAsignar, contadorSinAsignar, buildScopeWhere
};
```

- [ ] **Paso 7: Correr las pruebas y ver que pasan**

Correr: `npx jest tests/prospectoOrdenParque.datos.test.js tests/prospectosActualizar.service.test.js tests/prospectosObtenerAlcance.test.js tests/prospectoOrdenServicio.datos.test.js`
Esperado: PASAN todas.

- [ ] **Paso 8: Commit**

```bash
git add src/sv/migrations/034_prospecto_orden_parque.sql src/sv/models/Prospecto.js src/sv/validations/crm.validation.js src/sv/services/prospectos.service.js tests/prospectoOrdenParque.datos.test.js tests/prospectosActualizar.service.test.js tests/prospectosObtenerAlcance.test.js
git commit -m "feat(sv): número de orden de parque del cliente (migración 034, modelo, validación y registro de cambios)

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Tarea 2: El tope del ERP en un ayudante compartido (backend)

**Dónde:** worktree del backend.

**Archivos:**
- Crear: `src/sv/utils/conTope.js`
- Modificar: `src/sv/services/datosServicio.js` (líneas 18-24 y la función `leerErp`, líneas 62-90)
- Pruebas: crear `tests/conTope.test.js`. `tests/datosServicio.test.js` **no se toca** y debe seguir pasando.

**Interfaces:**
- Produce, en `src/sv/utils/conTope.js`:
  - `conTope(promesa, ms)` →
    - `Promise<{ aTiempo: true, valor }>` si la promesa llega a tiempo;
    - `Promise<{ aTiempo: false }>` si se pasa del tope;
    - lanza el error de la promesa si falla antes del tope.
  - `TIEMPO_ERP_MS` (10000).
  - `ERP_ERROR` (`'No se pudieron leer los datos del ERP.'`).

- [ ] **Paso 1: Escribir la prueba que falla**

Crear `tests/conTope.test.js`:

```js
/**
 * conTope: la carrera de una lectura del ERP contra el tope de tiempo
 * (spec 2026-12-16). La usan datosServicio y ordenParque.
 */
const { conTope, TIEMPO_ERP_MS, ERP_ERROR } = require('../src/sv/utils/conTope');

afterEach(() => jest.useRealTimers());

describe('conTope', () => {
  test('el tope del ERP es de 10 s y el aviso es el de siempre', () => {
    expect(TIEMPO_ERP_MS).toBe(10000);
    expect(ERP_ERROR).toBe('No se pudieron leer los datos del ERP.');
  });

  test('si la promesa llega a tiempo devuelve su valor y limpia el temporizador', async () => {
    jest.useFakeTimers();
    await expect(conTope(Promise.resolve({ a: 1 }), 10000)).resolves.toEqual({ aTiempo: true, valor: { a: 1 } });
    expect(jest.getTimerCount()).toBe(0);
  });

  test('antes del tope sigue esperando', async () => {
    jest.useFakeTimers();
    let listo = false;
    conTope(new Promise(() => {}), 10000).then(() => { listo = true; });
    await jest.advanceTimersByTimeAsync(9999);
    expect(listo).toBe(false);
  });

  test('si se pasa del tope devuelve aTiempo false', async () => {
    jest.useFakeTimers();
    const r = conTope(new Promise(() => {}), 10000);
    await jest.advanceTimersByTimeAsync(10000);
    await expect(r).resolves.toEqual({ aTiempo: false });
  });

  test('si la promesa falla antes del tope lanza ese error y limpia el temporizador', async () => {
    jest.useFakeTimers();
    await expect(conTope(Promise.reject(new Error('caída')), 10000)).rejects.toThrow('caída');
    expect(jest.getTimerCount()).toBe(0);
  });

  test('un rechazo tardío, ya vencido el tope, no queda sin atender', async () => {
    jest.useFakeTimers();
    const sinAtender = jest.fn();
    process.on('unhandledRejection', sinAtender);
    try {
      let rechazar;
      const lenta = new Promise((_, reject) => { rechazar = reject; });
      const r = conTope(lenta, 10000);
      await jest.advanceTimersByTimeAsync(10000);
      await expect(r).resolves.toEqual({ aTiempo: false });
      rechazar(new Error('tarde'));
      jest.useRealTimers();
      await new Promise((resolve) => setImmediate(resolve));
      await new Promise((resolve) => setImmediate(resolve));
      expect(sinAtender).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', sinAtender);
    }
  });
});
```

- [ ] **Paso 2: Correr la prueba y ver que falla**

Correr: `npx jest tests/conTope.test.js`
Esperado: FALLA con "Cannot find module '../src/sv/utils/conTope'".

- [ ] **Paso 3: Crear el ayudante**

Crear `src/sv/utils/conTope.js`:

```js
/**
 * sv/utils/conTope.js
 * Tope de tiempo de las lecturas del ERP Karingsoft. Lo usan datosServicio
 * (salas y orden de servicio) y ordenParque (spec 2026-12-16), para que el tope
 * no quede escrito dos veces.
 */

// GenFlow corta la petición a los 15 s. Si el ERP tarda más (conexión caída:
// ~15 s; consulta lenta: hasta 20 s), el navegador se rendiría antes de recibir
// el aviso. Con este tope el backend siempre alcanza a contestar con erp_error.
const TIEMPO_ERP_MS = 10000;
const ERP_ERROR = 'No se pudieron leer los datos del ERP.';
const TOPE = Symbol('tope');

/**
 * Espera la promesa hasta «ms» milisegundos.
 * - Si llega a tiempo: { aTiempo: true, valor }.
 * - Si se pasa: { aTiempo: false }. La promesa sigue corriendo; si después
 *   falla, ese error queda atendido y no tumba el proceso.
 * - Si falla antes del tope: lanza ese error.
 * Siempre limpia el temporizador.
 */
async function conTope(promesa, ms) {
  let temporizador;
  promesa.catch(() => {}); // si pierde la carrera y luego falla, no queda sin atender
  const tope = new Promise((resolve) => {
    temporizador = setTimeout(() => resolve(TOPE), ms);
  });
  try {
    const valor = await Promise.race([promesa, tope]);
    return valor === TOPE ? { aTiempo: false } : { aTiempo: true, valor };
  } finally {
    clearTimeout(temporizador);
  }
}

module.exports = { conTope, TIEMPO_ERP_MS, ERP_ERROR };
```

- [ ] **Paso 4: `datosServicio` usa el ayudante**

En `src/sv/services/datosServicio.js`:

1. Reemplazar este bloque (líneas 18-24):

```js
const ERP_ERROR = 'No se pudieron leer los datos del ERP.';
// GenFlow corta la petición a los 15 s. Si el ERP tarda más (conexión caída:
// ~15 s; consulta lenta: hasta 20 s), el navegador se rendiría antes de recibir
// el aviso y perdería también las exequias de H360. Con este tope el backend
// siempre alcanza a contestar con erp_error.
const TIEMPO_ERP_MS = 10000;
const TOPE = Symbol('tope');
```

por:

```js
// El tope de 10 s y el aviso son los de todas las lecturas del ERP (sv/utils/conTope).
// Con el tope, el backend siempre contesta antes de que GenFlow se rinda, y no se
// pierden las exequias de H360.
const { conTope, TIEMPO_ERP_MS, ERP_ERROR } = require('../utils/conTope');
```

2. Reemplazar toda la función `leerErp` por:

```js
async function leerErp(contratos, { etiqueta, leer }) {
  if (!contratos.length) return { resumen: {}, error: null };
  if (!karingsoft.configurado()) {
    logger.warn(`${etiqueta} el ERP no está configurado (KS_HOST, KS_DATABASE, KS_USER)`);
    return { resumen: {}, error: ERP_ERROR };
  }
  const inicio = Date.now();
  try {
    const r = await conTope(leer(contratos), TIEMPO_ERP_MS);
    if (!r.aTiempo) {
      logger.error(`${etiqueta} el ERP no respondió en ${TIEMPO_ERP_MS / 1000} s`);
      return { resumen: {}, error: ERP_ERROR };
    }
    logger.info(`${etiqueta} erp n=${contratos.length} ms=${Date.now() - inicio}`);
    return { resumen: r.valor, error: null };
  } catch (err) {
    logger.error(`${etiqueta} no se pudieron leer los datos del ERP: ${err.message}`);
    return { resumen: {}, error: ERP_ERROR };
  }
}
```

Verificar con `grep -n "TOPE\b\|temporizador" src/sv/services/datosServicio.js` que no quedó ningún uso de `TOPE` ni de `temporizador` (debe salir vacío).

- [ ] **Paso 5: Correr las pruebas y ver que pasan**

Correr: `npx jest tests/conTope.test.js tests/datosServicio.test.js tests/prospectosOrdenServicio.routes.test.js`
Esperado: PASAN todas, sin cambiar `tests/datosServicio.test.js`.

- [ ] **Paso 6: Commit**

```bash
git add src/sv/utils/conTope.js src/sv/services/datosServicio.js tests/conTope.test.js
git commit -m "refactor(sv): el tope de 10 s de las lecturas del ERP pasa a un ayudante compartido

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Tarea 3: `karingsoft.ordenParque` (backend)

**Dónde:** worktree del backend.

**Archivos:**
- Modificar: `src/h360/services/karingsoft.service.js`. La sección nueva va justo antes de `module.exports` (línea 884), y se amplía el `module.exports`.
- Pruebas: crear `src/h360/services/__tests__/karingsoft.parque.test.js`

**Interfaces:**
- Consume, del mismo archivo:
  - `obtenerPool()`, `parametrosDe(funcion)`, `MAX_CONTRATO` (20);
  - `textoONull(valor)`, `DESTINO_FINAL` (`{ I: 'Inhumación', C: 'Cremación', T: 'Traslado' }`).
- Produce: `karingsoft.ordenParque(numero)`, que devuelve:
  - `Promise<{ encontrada: false }>`, o
  - `Promise<{ encontrada: true, orden, lotes, exhumaciones, cremaciones, responsables }>`, con estas formas (todos los textos recortados, `''` → `null`):
    - `orden`: `{ fecha, sede, tipo_servicio, entidad, convenio, titular: { nombre, telefono } | null, ser_querido: { nombre, parentesco, fecha_fallecimiento } | null, destino_final, ubicacion, contrato, propietario, vendedor }`
    - cada lote: `{ vinculo: 'orden' | 'cedula', ubicacion, acomodacion, fecha, servicio, inicia, termina, propietario, contrato }`
    - cada exhumación: `{ fecha, procedimiento, observaciones }`
    - cada cremación: `{ fecha, destino_cenizas, nombres_reclama_cenizas, fecha_reclama_cenizas }`
    - cada responsable: `{ nombre, telefono, parentesco, email }`
  - Las fechas son texto `'YYYY-MM-DD'` o `null`.
- Produce también `TOPE_PARQUE` (20).

- [ ] **Paso 1: Escribir la prueba que falla**

Crear `src/h360/services/__tests__/karingsoft.parque.test.js`:

```js
// src/h360/services/__tests__/karingsoft.parque.test.js
// ordenParque: la orden de parque que el asesor anota en el cliente de GenFlow
// (spec 2026-12-16). Se prueba por lo que arma y por lo que ata, con un doble
// de mssql que devuelve varios recordsets: el ERP es de producción y de otro
// sistema, así que nunca se conecta.

const consultas = []
let conjuntos = []
// Igual que el driver real, un parámetro más largo que su VarChar(n) revienta.
const requestDoble = () => {
  const r = { params: {}, tipos: {} }
  r.input = (nombre, tipo, valor) => { r.params[nombre] = valor; r.tipos[nombre] = tipo; return r }
  r.query = sql => {
    for (const [nombre, tipo] of Object.entries(r.tipos)) {
      if (tipo.max !== undefined && String(r.params[nombre]).length > tipo.max)
        throw new Error(`Parameter ("@${nombre}"): Data type 0xA7 has an invalid data length or metadata length.`)
    }
    consultas.push({ sql, params: r.params, tipos: r.tipos })
    return { recordsets: conjuntos, recordset: conjuntos[0] ?? [] }
  }
  return r
}

jest.mock('mssql', () => ({
  connect: jest.fn(async () => ({ request: requestDoble })),
  VarChar: max => ({ nombre: 'VarChar', max }), Date: 'Date', NVarChar: () => ({ nombre: 'NVarChar' }),
}))

const ks = require('../karingsoft.service')

const plano = sql => sql.replace(/\s+/g, ' ')

const CABECERA = {
  fecha: '2026-12-14', sede: ' PARQUE CEMENTERIO ', tipo_servicio: 'INHUMACION CUERPO', entidad: 'PARTICULAR',
  convenio: '  ', titular_nombre: 'MARTA GOMEZ RUIZ   ', titular_telefono: '3001234567 ', parentesco: 'PADRE',
  ser_querido: 'JUAN GOMEZ PEREZ', fecha_fallecimiento: '2026-12-12', destino_final: 'INHUMACION CUERPO',
  inhumacion: 'I', ubicacion: 'B-12', contrato: 'C-77', propietario: 'MARTA GOMEZ RUIZ', vendedor: 'ANA TORRES ',
}
const LOTE = {
  vinculo: 'orden', ubicacion: 'B-12', acomodacion: 'PRIMER NIVEL', fecha: '2026-12-15', servicio: 'INHUMACION',
  inicia: '2026-12-15', termina: '2030-12-15', nombres_propietario: 'MARTA GOMEZ RUIZ', numero_contrato: ' ', contrato: 'C-77',
}
const EXHUMACION = { fecha: '2031-01-15', procedimiento: 'TRASLADO A OSARIO', observaciones: ' Con la familia ' }
const CREMACION = { fecha: '2026-12-16', destino_cenizas: 'OSARIO 4', nombres_reclama_cenizas: 'LUIS GOMEZ', fecha_reclama_cenizas: '2026-12-18' }
const RESPONSABLE = { nombres_responsable: 'LUIS GOMEZ ', telefonos_responsable: '3109876543', parentesco: 'HIJO', email: '' }

beforeEach(() => {
  consultas.length = 0
  conjuntos = []
  process.env.KS_HOST = 'x'; process.env.KS_DATABASE = 'y'; process.env.KS_USER = 'z'
})

describe('ordenParque', () => {
  test('el número va como parámetro VarChar(20), recortado y con el cero, nunca pegado al SQL', async () => {
    await ks.ordenParque(' 024132 ')
    expect(consultas).toHaveLength(1)
    expect(consultas[0].params).toEqual({ p_orden: '024132' })
    expect(consultas[0].tipos.p_orden).toEqual({ nombre: 'VarChar', max: 20 })
    expect(consultas[0].sql).not.toMatch(/024132/)
    expect([...new Set(consultas[0].sql.match(/@p_\w+/g))]).toEqual(['@p_orden'])
  })

  test('solo lee: cinco SELECT en una sola petición', async () => {
    await ks.ordenParque('024132')
    const sql = consultas[0].sql
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|ALTER|DROP|EXEC)\b/i)
    const sentencias = sql.split(';').map(s => s.trim()).filter(Boolean)
    expect(sentencias).toHaveLength(5)
    for (const s of sentencias) expect(s).toMatch(/^SELECT\b/i)
  })

  test('el encabezado es la orden de parque (tipo = 1) y cada lista trae como máximo 20 filas', async () => {
    await ks.ordenParque('024132')
    const sql = plano(consultas[0].sql)
    expect(sql).toContain('WHERE o.orden_servicio = @p_orden AND o.tipo = 1 ORDER BY o.fecha')
    expect(sql.match(/SELECT TOP 1 /g)).toHaveLength(1)
    expect(sql.match(/SELECT TOP 20 /g)).toHaveLength(4)
    expect(ks.TOPE_PARQUE).toBe(20)
  })

  test('el lote se busca por la orden y, por cédula, con IN sobre la orden de parque', async () => {
    await ks.ordenParque('024132')
    const sql = plano(consultas[0].sql)
    expect(sql).toContain('WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden OR l.id_fallecido IN (SELECT o.id_fallecido FROM salas_ordenes o WHERE o.orden_servicio = @p_orden AND o.tipo = 1 AND o.id_fallecido > 0)')
    expect(sql).toContain("CASE WHEN l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden THEN 'orden' ELSE 'cedula' END AS vinculo")
  })

  test('exhumaciones, cremación y responsables con los WHERE de la consulta del usuario', async () => {
    await ks.ordenParque('024132')
    const sql = plano(consultas[0].sql)
    expect(sql).toContain('e.procedicmiento_seguir AS procedimiento')
    expect(sql).toContain('WHERE e.orden_servicio_parque = @p_orden OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden)')
    expect(sql).toContain('WHERE c.orden_servicio = @p_orden OR c.orden_servicio_parque = @p_orden')
    expect(sql).toContain('FROM salas_ordenes_responsables r WHERE r.orden_servicio = @p_orden ORDER BY r.nombres_responsable')
  })

  test('las fechas salen como texto desde SQL', async () => {
    await ks.ordenParque('024132')
    const sql = plano(consultas[0].sql)
    for (const col of ['o.fecha', 'o.fecha_fallecimiento', 'l.fecha', 'l.inicia', 'l.termina', 'e.fecha', 'c.fecha', 'c.fecha_reclama_cenizas'])
      expect(sql).toContain(`CONVERT(varchar(10), ${col}, 23)`)
  })

  test('no lee los datos delicados, ni los servicios, ni las operaciones', async () => {
    await ks.ordenParque('024132')
    expect(consultas[0].sql).not.toMatch(/causa_deceso|certificado_defuncion|padre_fallecido|madre_fallecido|estado_civil|escolaridad|profesion|ocupacion_fallecido|salas_ordenes_detalle|salas_ordenes_operaciones/i)
  })

  test('arma las cinco partes con los textos recortados y los vacíos en null', async () => {
    conjuntos = [[CABECERA], [LOTE], [EXHUMACION], [CREMACION], [RESPONSABLE]]
    await expect(ks.ordenParque('024132')).resolves.toEqual({
      encontrada: true,
      orden: {
        fecha: '2026-12-14', sede: 'PARQUE CEMENTERIO', tipo_servicio: 'INHUMACION CUERPO', entidad: 'PARTICULAR', convenio: null,
        titular: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' },
        ser_querido: { nombre: 'JUAN GOMEZ PEREZ', parentesco: 'PADRE', fecha_fallecimiento: '2026-12-12' },
        destino_final: 'INHUMACION CUERPO', ubicacion: 'B-12', contrato: 'C-77', propietario: 'MARTA GOMEZ RUIZ', vendedor: 'ANA TORRES',
      },
      lotes: [{
        vinculo: 'orden', ubicacion: 'B-12', acomodacion: 'PRIMER NIVEL', fecha: '2026-12-15', servicio: 'INHUMACION',
        inicia: '2026-12-15', termina: '2030-12-15', propietario: 'MARTA GOMEZ RUIZ', contrato: 'C-77',
      }],
      exhumaciones: [{ fecha: '2031-01-15', procedimiento: 'TRASLADO A OSARIO', observaciones: 'Con la familia' }],
      cremaciones: [{ fecha: '2026-12-16', destino_cenizas: 'OSARIO 4', nombres_reclama_cenizas: 'LUIS GOMEZ', fecha_reclama_cenizas: '2026-12-18' }],
      responsables: [{ nombre: 'LUIS GOMEZ', telefono: '3109876543', parentesco: 'HIJO', email: null }],
    })
  })

  test('el contrato del lote es numero_contrato y, si no hay, contrato; el vínculo puede ser por cédula', async () => {
    conjuntos = [[CABECERA], [{ ...LOTE, numero_contrato: 'N-1' }, { ...LOTE, vinculo: 'cedula', numero_contrato: null }], [], [], []]
    const r = await ks.ordenParque('024132')
    expect(r.lotes.map(l => [l.vinculo, l.contrato])).toEqual([['orden', 'N-1'], ['cedula', 'C-77']])
  })

  test('sin descripción del destino final se usa el código de inhumación traducido', async () => {
    conjuntos = [[{ ...CABECERA, destino_final: null, inhumacion: 'C' }], [], [], [], []]
    expect((await ks.ordenParque('024132')).orden.destino_final).toBe('Cremación')
    conjuntos = [[{ ...CABECERA, destino_final: ' ', inhumacion: null }], [], [], [], []]
    expect((await ks.ordenParque('024132')).orden.destino_final).toBeNull()
  })

  test('sin datos del titular ni del ser querido quedan en null', async () => {
    conjuntos = [[{ ...CABECERA, titular_nombre: null, titular_telefono: ' ', ser_querido: '', parentesco: null, fecha_fallecimiento: null }], [], [], [], []]
    const r = await ks.ordenParque('024132')
    expect(r.orden.titular).toBeNull()
    expect(r.orden.ser_querido).toBeNull()
  })

  test('sin encabezado la orden no está, aunque haya otras filas', async () => {
    conjuntos = [[], [LOTE], [], [], [RESPONSABLE]]
    await expect(ks.ordenParque('024132')).resolves.toEqual({ encontrada: false })
  })

  test.each([[null], [undefined], [''], ['   '], ['024 132'], ['X'.repeat(21)]])('el número %p no sirve: no la encuentra y no pide la conexión', async (numero) => {
    delete process.env.KS_HOST   // si pidiera la conexión, obtenerPool lanzaría
    await expect(ks.ordenParque(numero)).resolves.toEqual({ encontrada: false })
    expect(consultas).toHaveLength(0)
  })
})
```

- [ ] **Paso 2: Correr la prueba y ver que falla**

Correr: `npx jest src/h360/services/__tests__/karingsoft.parque.test.js`
Esperado: FALLA con "ks.ordenParque is not a function".

- [ ] **Paso 3: Implementar**

En `src/h360/services/karingsoft.service.js`, justo antes de `module.exports`, agregar (sin punto y coma, como el resto del archivo):

```js
/* ── Orden de parque del cliente de GenFlow (spec 2026-12-16) ──────────────── */

/* Las órdenes de parque viven en salas_ordenes con tipo = 1 y su número lleva
   cero adelante ('024132'); '24132', sin el cero, es otra orden, de salas
   (tipo = 0). Por eso el número se compara tal cual: no se agrega ni se quita
   el cero.

   Una sola petición con cinco consultas sobre el mismo @p_orden; se leen los
   recordsets en este orden: encabezado, lote o bóveda, exhumaciones, cremación
   y responsables. Los JOIN y los WHERE son los de la consulta que pasó el
   usuario. Solo se leen los datos útiles para vender: ni la causa del deceso,
   ni el certificado, ni padre, madre, estado civil, escolaridad, profesión u
   ocupación, ni los servicios ni las operaciones de la orden. Cada lista trae
   como máximo TOPE_PARQUE filas. */
const TOPE_PARQUE = 20

const CONSULTA_PARQUE = `
  SELECT TOP 1
         CONVERT(varchar(10), o.fecha, 23)               AS fecha,
         cc.descripcion                                  AS sede,
         ts.descripcion                                  AS tipo_servicio,
         pe.descripcion                                  AS entidad,
         pcv.descripcion                                 AS convenio,
         RTRIM(tt.nombre)                                AS titular_nombre,
         tt.telefonos                                    AS titular_telefono,
         pa.descripcion                                  AS parentesco,
         LTRIM(RTRIM(
           LTRIM(RTRIM(ISNULL(o.nombres_fallecido,''))) + ' ' +
           LTRIM(RTRIM(ISNULL(o.primer_apellido_fallecido,''))) + ' ' +
           LTRIM(RTRIM(ISNULL(o.segundo_apellido_fallecido,'')))))  AS ser_querido,
         CONVERT(varchar(10), o.fecha_fallecimiento, 23) AS fecha_fallecimiento,
         pdf.descripcion                                 AS destino_final,
         o.inhumacion                                    AS inhumacion,
         o.ubicacion                                     AS ubicacion,
         o.contrato                                      AS contrato,
         o.nombres_propietario                           AS propietario,
         RTRIM(tv.nombre)                                AS vendedor
    FROM salas_ordenes o
    LEFT JOIN centro_costos cc            ON cc.compania = o.compania AND cc.centro_costo = o.centro_costo
    LEFT JOIN tipos_servicio ts           ON ts.tipo_servicio = o.tipo_servicio
    LEFT JOIN parque_entidades pe         ON pe.entidad = o.entidad
    LEFT JOIN parque_convenios pcv        ON pcv.convenio = o.convenio
    LEFT JOIN terceros tt                 ON tt.compania = o.compania AND tt.tercero = o.id_titular
    LEFT JOIN terceros tv                 ON tv.compania = o.compania AND tv.tercero = o.vendedor
    LEFT JOIN parentescos pa              ON pa.parentesco = o.parentesco
    LEFT JOIN parque_destinos_finales pdf ON pdf.destino_final = o.destino_final
   WHERE o.orden_servicio = @p_orden AND o.tipo = 1
   ORDER BY o.fecha;

  SELECT TOP ${TOPE_PARQUE}
         CASE WHEN l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden
              THEN 'orden' ELSE 'cedula' END             AS vinculo,
         l.ubicacion                                     AS ubicacion,
         l.acomodacion                                   AS acomodacion,
         CONVERT(varchar(10), l.fecha, 23)               AS fecha,
         l.servicio                                      AS servicio,
         CONVERT(varchar(10), l.inicia, 23)              AS inicia,
         CONVERT(varchar(10), l.termina, 23)             AS termina,
         l.nombres_propietario                           AS nombres_propietario,
         l.numero_contrato                               AS numero_contrato,
         l.contrato                                      AS contrato
    FROM lotes_usos l
   WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden
      OR l.id_fallecido IN (SELECT o.id_fallecido FROM salas_ordenes o
                             WHERE o.orden_servicio = @p_orden AND o.tipo = 1 AND o.id_fallecido > 0)
   ORDER BY l.fecha;

  SELECT TOP ${TOPE_PARQUE}
         CONVERT(varchar(10), e.fecha, 23)               AS fecha,
         e.procedicmiento_seguir AS procedimiento,
         e.observaciones                                 AS observaciones
    FROM lotes_usos_exumaciones e
   WHERE e.orden_servicio_parque = @p_orden
      OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l
                           WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden)
   ORDER BY e.fecha;

  SELECT TOP ${TOPE_PARQUE}
         CONVERT(varchar(10), c.fecha, 23)               AS fecha,
         c.destino_cenizas                               AS destino_cenizas,
         c.nombres_reclama_cenizas                       AS nombres_reclama_cenizas,
         CONVERT(varchar(10), c.fecha_reclama_cenizas, 23) AS fecha_reclama_cenizas
    FROM parque_ordenes_cremacion c
   WHERE c.orden_servicio = @p_orden OR c.orden_servicio_parque = @p_orden
   ORDER BY c.fecha;

  SELECT TOP ${TOPE_PARQUE}
         r.nombres_responsable                           AS nombres_responsable,
         r.telefonos_responsable                         AS telefonos_responsable,
         r.parentesco                                    AS parentesco,
         r.email                                         AS email
    FROM salas_ordenes_responsables r
   WHERE r.orden_servicio = @p_orden
   ORDER BY r.nombres_responsable;`

/* El número que vale la pena preguntar: sin espacios alrededor, sin espacios
   por dentro y que quepa en el VarChar(20) de orden_servicio. */
function numeroParque(numero) {
  const t = String(numero ?? '').trim()
  return t && t.length <= MAX_CONTRATO && !/\s/.test(t) ? t : null
}

function armarOrdenParque(f) {
  const titular = { nombre: textoONull(f.titular_nombre), telefono: textoONull(f.titular_telefono) }
  const serQuerido = {
    nombre: textoONull(f.ser_querido),
    parentesco: textoONull(f.parentesco),
    fecha_fallecimiento: textoONull(f.fecha_fallecimiento),
  }
  const codigo = textoONull(f.inhumacion)
  return {
    fecha: textoONull(f.fecha),
    sede: textoONull(f.sede),
    tipo_servicio: textoONull(f.tipo_servicio),
    entidad: textoONull(f.entidad),
    convenio: textoONull(f.convenio),
    titular: titular.nombre || titular.telefono ? titular : null,
    ser_querido: serQuerido.nombre || serQuerido.parentesco || serQuerido.fecha_fallecimiento ? serQuerido : null,
    // Sin descripción del destino, el código de la orden con el mismo mapa de la tarjeta de salas.
    destino_final: textoONull(f.destino_final) || (codigo ? (DESTINO_FINAL[codigo] || codigo) : null),
    ubicacion: textoONull(f.ubicacion),
    contrato: textoONull(f.contrato),
    propietario: textoONull(f.propietario),
    vendedor: textoONull(f.vendedor),
  }
}

function armarLoteParque(f) {
  return {
    vinculo: f.vinculo === 'cedula' ? 'cedula' : 'orden',
    ubicacion: textoONull(f.ubicacion),
    acomodacion: textoONull(f.acomodacion),
    fecha: textoONull(f.fecha),
    servicio: textoONull(f.servicio),
    inicia: textoONull(f.inicia),
    termina: textoONull(f.termina),
    propietario: textoONull(f.nombres_propietario),
    contrato: textoONull(f.numero_contrato) || textoONull(f.contrato),
  }
}

/**
 * La orden de parque con su lote o bóveda, exhumaciones, cremación y
 * responsables. Devuelve { encontrada: false } si el ERP no la tiene o si el
 * número no sirve (en ese caso, sin pedir la conexión).
 */
async function ordenParque(numero) {
  const orden = numeroParque(numero)
  if (!orden) return { encontrada: false }

  const p = parametrosDe('ordenParque')
  p.texto('p_orden', 'numero', MAX_CONTRATO, orden)
  const pool = await obtenerPool()
  const r = await p.atarA(pool.request()).query(CONSULTA_PARQUE)

  const [cabecera = [], lotes = [], exhumaciones = [], cremaciones = [], responsables = []] = r.recordsets ?? []
  if (!cabecera.length) return { encontrada: false }
  return {
    encontrada: true,
    orden: armarOrdenParque(cabecera[0]),
    lotes: lotes.map(armarLoteParque),
    exhumaciones: exhumaciones.map(f => ({
      fecha: textoONull(f.fecha),
      procedimiento: textoONull(f.procedimiento),
      observaciones: textoONull(f.observaciones),
    })),
    cremaciones: cremaciones.map(f => ({
      fecha: textoONull(f.fecha),
      destino_cenizas: textoONull(f.destino_cenizas),
      nombres_reclama_cenizas: textoONull(f.nombres_reclama_cenizas),
      fecha_reclama_cenizas: textoONull(f.fecha_reclama_cenizas),
    })),
    responsables: responsables.map(f => ({
      nombre: textoONull(f.nombres_responsable),
      telefono: textoONull(f.telefonos_responsable),
      parentesco: textoONull(f.parentesco),
      email: textoONull(f.email),
    })),
  }
}
```

Y el `module.exports` queda:

```js
module.exports = { formatoR13, itemsR34, licenciaInhumacion, ordenServicio,
  ordenesDelRango, buscarOrdenes, TOPE_BUSQUEDA, normalizarHora, configurado, ETIQUETA_GRUPO,
  resumenServicios, TOPE_RESUMEN, ordenParque, TOPE_PARQUE }
```

Nota: la línea `e.procedicmiento_seguir AS procedimiento` va con un solo espacio antes y después de `AS`, porque la prueba la busca así. `procedicmiento` se escribe así en el ERP: no corregirlo.

- [ ] **Paso 4: Correr las pruebas y ver que pasan**

Correr: `npx jest src/h360/services/__tests__/`
Esperado: PASAN todas, las nuevas y las que ya existían.

- [ ] **Paso 5: Commit**

```bash
git add src/h360/services/karingsoft.service.js src/h360/services/__tests__/karingsoft.parque.test.js
git commit -m "feat(sv): lectura de la orden de parque del ERP (orden, lote, exhumaciones, cremación y responsables)

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Tarea 4: Servicio `ordenParque.deNumero` y ruta `GET /prospectos/:id/orden-parque` (backend)

**Dónde:** worktree del backend.

**Archivos:**
- Crear: `src/sv/services/ordenParque.js`
- Modificar: `src/sv/controllers/prospectos.controller.js` (imports, la función nueva después de `ordenServicio` y `module.exports`) y `src/sv/routes/prospectos.routes.js` (después de la línea de `orden-servicio`)
- Pruebas: crear `tests/ordenParque.service.test.js` y `tests/prospectosOrdenParque.routes.test.js`

**Interfaces:**
- Consume:
  - `karingsoft.configurado()` y `karingsoft.ordenParque(numero)` (Tarea 3);
  - `conTope`, `TIEMPO_ERP_MS` y `ERP_ERROR` (Tarea 2);
  - `prospectos.obtenerOrdenParque(id)` (Tarea 1);
  - `ordenServicioValida(valor)` de `src/sv/utils/ordenServicio.js`, que ya existe: devuelve el texto recortado, o `null` si está vacío, tiene espacios por dentro o pasa de 20 caracteres.
- Produce:
  - `ordenParque.deNumero(numero)` → `{ encontrada: true|false|null, erp_error: string|null, orden, lotes, exhumaciones, cremaciones, responsables }`. Con `erp_error`, `encontrada` es `null` y las listas van vacías.
  - `GET /api/sv/prospectos/:id/orden-parque` → `{ success: true, data: { numero, encontrada, erp_error, orden, lotes, exhumaciones, cremaciones, responsables } }`.

- [ ] **Paso 1: Escribir las pruebas que fallan**

Crear `tests/ordenParque.service.test.js`:

```js
/**
 * ordenParque.deNumero (spec 2026-12-16): la orden de parque del ERP con el
 * tope de 10 s. ERP y logger simulados: nunca se conecta.
 */
jest.mock('../src/h360/services/karingsoft.service', () => ({ configurado: jest.fn(), ordenParque: jest.fn() }));
jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const ks = require('../src/h360/services/karingsoft.service');
const logger = require('../src/utils/logger');
const { deNumero } = require('../src/sv/services/ordenParque');

const ERP_ERROR = 'No se pudieron leer los datos del ERP.';
const VACIAS = { orden: null, lotes: [], exhumaciones: [], cremaciones: [], responsables: [] };
const LEIDA = {
  encontrada: true,
  orden: { sede: 'PARQUE CEMENTERIO', titular: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' } },
  lotes: [{ vinculo: 'orden', ubicacion: 'B-12' }],
  exhumaciones: [{ fecha: '2031-01-15', procedimiento: null, observaciones: null }],
  cremaciones: [],
  responsables: [{ nombre: 'LUIS GOMEZ', telefono: '3109876543', parentesco: 'HIJO', email: null }]
};

beforeEach(() => {
  jest.resetAllMocks();
  ks.configurado.mockReturnValue(true);
});
afterEach(() => jest.useRealTimers());

test('orden encontrada: las cinco partes y sin erp_error', async () => {
  ks.ordenParque.mockResolvedValue(LEIDA);
  await expect(deNumero('024132')).resolves.toEqual({ ...LEIDA, erp_error: null });
  expect(ks.ordenParque).toHaveBeenCalledWith('024132');
});

test('orden no encontrada: encontrada false, sin erp_error y sin datos', async () => {
  ks.ordenParque.mockResolvedValue({ encontrada: false });
  await expect(deNumero('024132')).resolves.toEqual({ encontrada: false, erp_error: null, ...VACIAS });
});

test('ERP sin configurar: erp_error, aviso en el log y sin consultar', async () => {
  ks.configurado.mockReturnValue(false);
  await expect(deNumero('024132')).resolves.toEqual({ encontrada: null, erp_error: ERP_ERROR, ...VACIAS });
  expect(ks.ordenParque).not.toHaveBeenCalled();
  expect(logger.warn).toHaveBeenCalledWith('[ORDEN_PARQUE] el ERP no está configurado (KS_HOST, KS_DATABASE, KS_USER)');
});

test('si el ERP falla: erp_error y el motivo en el log', async () => {
  ks.ordenParque.mockRejectedValue(new Error('conexión rechazada'));
  await expect(deNumero('024132')).resolves.toEqual({ encontrada: null, erp_error: ERP_ERROR, ...VACIAS });
  expect(logger.error).toHaveBeenCalledWith('[ORDEN_PARQUE] no se pudieron leer los datos del ERP: conexión rechazada');
});

test('si el ERP no responde en 10 s: erp_error y aviso de tope', async () => {
  jest.useFakeTimers();
  ks.ordenParque.mockReturnValue(new Promise(() => {}));
  const pendiente = deNumero('024132');
  await jest.advanceTimersByTimeAsync(10000);
  await expect(pendiente).resolves.toEqual({ encontrada: null, erp_error: ERP_ERROR, ...VACIAS });
  expect(logger.error).toHaveBeenCalledWith('[ORDEN_PARQUE] el ERP no respondió en 10 s');
});

test('a tiempo, el log lleva solo los ms: ni número, ni nombres, ni teléfonos', async () => {
  ks.ordenParque.mockResolvedValue(LEIDA);
  await deNumero('024132');
  expect(logger.info).toHaveBeenCalledWith(expect.stringMatching(/^\[ORDEN_PARQUE\] erp ms=\d+$/));
  const todo = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls, logger.error.mock.calls]);
  expect(todo).not.toMatch(/024132|MARTA|3001234567|LUIS|3109876543/);
});
```

Crear `tests/prospectosOrdenParque.routes.test.js`:

```js
/**
 * GET /prospectos/:id/orden-parque (spec 2026-12-16): datos de la orden de
 * parque del ERP que el asesor anotó en el cliente. Mismo alcance que la ficha,
 * con el svAreaGuard real. Servicios simulados: no toca la base ni el ERP.
 */
jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));
jest.mock('../src/sv/services/prospectos.service');
jest.mock('../src/sv/services/datosServicio', () => ({ armar: jest.fn(), deContrato: jest.fn() }));
jest.mock('../src/sv/services/ordenParque', () => ({ deNumero: jest.fn() }));

const express = require('express');
const request = require('supertest');
const logger = require('../src/utils/logger');
const prospectos = require('../src/sv/services/prospectos.service');
const ordenParque = require('../src/sv/services/ordenParque');
const { svAreaGuard } = require('../src/sv/middleware/svAreaGuard');
const { capturarAsync } = require('../src/sv/utils/capturarAsync');
const { svErrorHandler } = require('../src/sv/middleware/svErrorHandler');
const { escuchar, cerrarTodos } = require('./helpers/servidorLocal');

const ASESOR     = { usr_id: 10, usr_area_id: 1, usr_grupo_id: 1, rol: { rol_codigo: 'ASESOR', rol_nivel: 4 } };
const SUPERVISOR = { usr_id: 20, usr_area_id: 1, usr_grupo_id: 1, gruposExtra: [], rol: { rol_codigo: 'SUPERVISOR', rol_nivel: 3 } };

// 100 a 103: del asesor 10, grupo 1. 200: de otro asesor, en el grupo 2 de la misma área.
const FILA = (id, numero, extra = {}) => ({ prosp_id: id, prosp_asesor_id: 10, prosp_grupo_id: 1, prosp_area_id: 1, prosp_orden_parque: numero, ...extra });
const FILAS = {
  100: FILA(100, '024132'),
  101: FILA(101, null),
  102: FILA(102, ' 024132 '),
  103: FILA(103, '024 132'),
  200: FILA(200, '024132', { prosp_asesor_id: 30, prosp_grupo_id: 2 })
};
const DATOS = {
  encontrada: true, erp_error: null,
  orden: {
    fecha: '2026-12-14', sede: 'PARQUE CEMENTERIO', tipo_servicio: null, entidad: null, convenio: null,
    titular: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' }, ser_querido: null, destino_final: 'Inhumación',
    ubicacion: 'B-12', contrato: null, propietario: null, vendedor: null
  },
  lotes: [{ vinculo: 'orden', ubicacion: 'B-12', acomodacion: null, fecha: '2026-12-15', servicio: null, inicia: null, termina: null, propietario: null, contrato: null }],
  exhumaciones: [], cremaciones: [],
  responsables: [{ nombre: 'LUIS GOMEZ', telefono: '3109876543', parentesco: 'HIJO', email: null }]
};
const SIN_ORDEN = { numero: null, encontrada: null, erp_error: null, orden: null, lotes: [], exhumaciones: [], cremaciones: [], responsables: [] };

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
const get = async (user, id) => request(await app(user)).get(`/api/sv/prospectos/${id}/orden-parque`);

beforeEach(() => {
  jest.resetAllMocks();
  prospectos.obtenerOrdenParque.mockImplementation(async (id) => FILAS[id] || null);
  ordenParque.deNumero.mockResolvedValue(DATOS);
});
afterEach(cerrarTodos);

describe('GET /prospectos/:id/orden-parque', () => {
  test('asesor con su cliente y número de orden de parque → 200 con los datos de la orden', async () => {
    const r = await get(ASESOR, 100);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: { numero: '024132', ...DATOS } });
    expect(prospectos.obtenerOrdenParque).toHaveBeenCalledWith(100);
    expect(ordenParque.deNumero).toHaveBeenCalledWith('024132');
    expect(logger.info).toHaveBeenCalledWith('[PROSPECTO_ORDEN_PARQUE] prosp_id=100 usr_id=10 encontrada=true');
  });

  test('el rastro no lleva número de orden, nombres ni teléfonos', async () => {
    await get(ASESOR, 100);
    expect(JSON.stringify(logger.info.mock.calls)).not.toMatch(/024132|MARTA|3001234567|LUIS|3109876543/);
  });

  test('si el ERP falla (encontrada null) responde el aviso y el rastro lo dice', async () => {
    const FALLA = { encontrada: null, erp_error: 'No se pudieron leer los datos del ERP.', orden: null, lotes: [], exhumaciones: [], cremaciones: [], responsables: [] };
    ordenParque.deNumero.mockResolvedValue(FALLA);
    const r = await get(ASESOR, 100);
    expect(r.body).toEqual({ success: true, data: { numero: '024132', ...FALLA } });
    expect(logger.info).toHaveBeenCalledWith('[PROSPECTO_ORDEN_PARQUE] prosp_id=100 usr_id=10 encontrada=null');
  });

  test('sin número de orden de parque → 200 con todo vacío y sin consultar el ERP', async () => {
    const r = await get(ASESOR, 101);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: SIN_ORDEN });
    expect(ordenParque.deNumero).not.toHaveBeenCalled();
  });

  test('un número guardado con espacios por dentro no se consulta', async () => {
    const r = await get(ASESOR, 103);
    expect(r.body).toEqual({ success: true, data: SIN_ORDEN });
    expect(ordenParque.deNumero).not.toHaveBeenCalled();
  });

  test('el número guardado con espacios alrededor se consulta limpio y con el cero', async () => {
    const r = await get(ASESOR, 102);
    expect(r.body.data.numero).toBe('024132');
    expect(ordenParque.deNumero).toHaveBeenCalledWith('024132');
  });

  test.each([['sin número', 101], ['número inválido', 103], ['fuera de alcance', 200], ['no existe', 999]])('sin rastro cuando no se lee la orden: %s', async (_n, id) => {
    await get(ASESOR, id);
    expect(logger.info).not.toHaveBeenCalledWith(expect.stringContaining('[PROSPECTO_ORDEN_PARQUE]'));
  });

  test('asesor con un cliente ajeno → 403 sin consultar', async () => {
    const r = await get(ASESOR, 200);
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('FORBIDDEN');
    expect(ordenParque.deNumero).not.toHaveBeenCalled();
  });

  test('supervisor con un cliente de otro grupo → 403', async () => {
    const r = await get(SUPERVISOR, 200);
    expect(r.status).toBe(403);
    expect(ordenParque.deNumero).not.toHaveBeenCalled();
  });

  test('cliente que no existe → 404', async () => {
    const r = await get(ASESOR, 999);
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ success: false, error: 'NOT_FOUND', message: 'Prospecto no encontrado' });
  });

  test.each([['abc'], ['1e3'], ['0']])('id %p → 404 sin consultar', async (id) => {
    const r = await get(ASESOR, id);
    expect(r.status).toBe(404);
    expect(prospectos.obtenerOrdenParque).not.toHaveBeenCalled();
  });

  test('un error inesperado → 500', async () => {
    ordenParque.deNumero.mockRejectedValue(new Error('db caída'));
    const r = await get(ASESOR, 100);
    expect(r.status).toBe(500);
  });
});
```

- [ ] **Paso 2: Correr las pruebas y ver que fallan**

Correr: `npx jest tests/ordenParque.service.test.js tests/prospectosOrdenParque.routes.test.js`
Esperado: FALLAN.
- El servicio: "Cannot find module '../src/sv/services/ordenParque'".
- La ruta: 404 en lugar de 200.

- [ ] **Paso 3: Crear el servicio**

Crear `src/sv/services/ordenParque.js`:

```js
/**
 * sv/services/ordenParque.js
 * Datos de la orden de parque del ERP que el asesor anota en el cliente
 * (spec 2026-12-16): la orden, el lote o la bóveda, las exhumaciones, la
 * cremación y los responsables. Nunca lanza por el ERP: si no está
 * configurado, falla o pasa el tope, devuelve erp_error y deja el motivo en el
 * log. El log no lleva el número ni datos personales.
 */
const karingsoft = require('../../h360/services/karingsoft.service');
const logger = require('../../utils/logger');
const { conTope, TIEMPO_ERP_MS, ERP_ERROR } = require('../utils/conTope');

const ETIQUETA = '[ORDEN_PARQUE]';

// Sin datos de la orden: no se encontró (encontrada false) o no se pudo leer (erp_error).
const sinDatos = (encontrada, erpError) => ({
  encontrada, erp_error: erpError, orden: null, lotes: [], exhumaciones: [], cremaciones: [], responsables: []
});

async function deNumero(numero) {
  if (!karingsoft.configurado()) {
    logger.warn(`${ETIQUETA} el ERP no está configurado (KS_HOST, KS_DATABASE, KS_USER)`);
    return sinDatos(null, ERP_ERROR);
  }
  const inicio = Date.now();
  try {
    const r = await conTope(karingsoft.ordenParque(numero), TIEMPO_ERP_MS);
    if (!r.aTiempo) {
      logger.error(`${ETIQUETA} el ERP no respondió en ${TIEMPO_ERP_MS / 1000} s`);
      return sinDatos(null, ERP_ERROR);
    }
    logger.info(`${ETIQUETA} erp ms=${Date.now() - inicio}`);
    if (!r.valor.encontrada) return sinDatos(false, null);
    const { orden, lotes, exhumaciones, cremaciones, responsables } = r.valor;
    return { encontrada: true, erp_error: null, orden, lotes, exhumaciones, cremaciones, responsables };
  } catch (err) {
    logger.error(`${ETIQUETA} no se pudieron leer los datos del ERP: ${err.message}`);
    return sinDatos(null, ERP_ERROR);
  }
}

module.exports = { deNumero };
```

- [ ] **Paso 4: Controlador**

En `src/sv/controllers/prospectos.controller.js`:

1. Después de `const datosServicio = require('../services/datosServicio');`, agregar:

```js
const ordenParqueErp = require('../services/ordenParque');
```

2. Justo después de la función `ordenServicio` (antes de `async function create`), agregar:

```js
// Respuesta sin número de orden de parque (o con uno que no sirve): no se consulta el ERP.
const SIN_ORDEN_PARQUE = Object.freeze({
  numero: null, encontrada: null, erp_error: null, orden: null,
  lotes: [], exhumaciones: [], cremaciones: [], responsables: []
});

// GET /prospectos/:id/orden-parque — datos de la orden de parque del ERP que el
// asesor anotó en el cliente (spec 2026-12-16). Mismo alcance que la ficha. Solo lee.
async function ordenParque(req, res, next) {
  try {
    const id = idDe(req);
    const p = id ? await prospectos.obtenerOrdenParque(id) : null;
    if (!p) return fail(res, 404, ERROR_CODES.NOT_FOUND, 'Prospecto no encontrado');

    const motivo = fueraDeAlcance(req.user, req.scope, p);
    if (motivo) return fail(res, 403, ERROR_CODES.FORBIDDEN, motivo);

    // Mismo criterio que la orden de salas: hasta 20 caracteres y sin espacios; el cero no se toca.
    const numero = ordenServicioValida(p.prosp_orden_parque);
    if (!numero) return ok(res, { ...SIN_ORDEN_PARQUE });
    const datos = await ordenParqueErp.deNumero(numero);
    // Deja rastro de quién consultó una orden de parque del ERP (solo identificadores).
    logger.info(`[PROSPECTO_ORDEN_PARQUE] prosp_id=${p.prosp_id} usr_id=${req.user.usr_id} encontrada=${datos.encontrada}`);
    return ok(res, { numero, ...datos });
  } catch (e) {
    return next(e);
  }
}
```

3. En `module.exports`, agregar `ordenParque` después de `ordenServicio`:

```js
module.exports = {
  list, panelDia, agendaMes, getOne, ordenServicio, ordenParque, create, update, actualizarProductos,
  reasignar, porAsesor, reasignacionMasiva,
  sinAsignar, sinAsignarCount, asignar
};
```

- [ ] **Paso 5: Ruta**

En `src/sv/routes/prospectos.routes.js`, justo después de `router.get('/:id/orden-servicio', ctrl.ordenServicio);`, agregar:

```js
router.get('/:id/orden-parque', ctrl.ordenParque);
```

- [ ] **Paso 6: Correr las pruebas y ver que pasan**

Correr: `npx jest tests/ordenParque.service.test.js tests/prospectosOrdenParque.routes.test.js tests/prospectosOrdenServicio.routes.test.js tests/prospectosAlcance.routes.test.js`
Esperado: PASAN todas.

- [ ] **Paso 7: Suite completa del backend**

Correr: `npx jest 2>&1 | tail -40`
Esperado: solo fallan las suites listadas en "Restricciones globales". Si falla otra, revisarla antes de seguir: correrla sola y, si falla, comparar contra `origin/main` (c698821) en un worktree temporal.

- [ ] **Paso 8: Commit**

```bash
git add src/sv/services/ordenParque.js src/sv/controllers/prospectos.controller.js src/sv/routes/prospectos.routes.js tests/ordenParque.service.test.js tests/prospectosOrdenParque.routes.test.js
git commit -m "feat(sv): GET /prospectos/:id/orden-parque con los datos de la orden de parque del ERP

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Tarea 5: Campo "N.º orden de parque" en la ficha (GenFlow)

**Dónde:** worktree de GenFlow.

**Archivos:**
- Modificar:
  - `src/api/prospectosApi.js` (después de la línea 12);
  - `src/components/crm/EditarComercialModal.vue` (comentario de arriba, `inicial`, `cambios` y la plantilla);
  - `src/views/prenecesidad/FichaCliente.vue` (tarjeta "Comercial", después de la fila `dato-orden`).
- Pruebas: modificar `src/components/crm/__tests__/EditarComercialModal.spec.js` y `src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`.

**Interfaces:**
- Consume:
  - `PUT /prospectos/:id` acepta `prosp_orden_parque` (Tarea 1);
  - `GET /prospectos/:id/orden-parque` (Tarea 4);
  - `MAX_ORDEN_SERVICIO` (20) y `limpiarOrden(texto)` de `src/utils/ordenServicio.js`, que ya existen. `limpiarOrden` quita todos los espacios.
- Produce: `prospectosApi.ordenParque(id)`, que devuelve el cuerpo de la respuesta: `{ success, data: { numero, encontrada, erp_error, orden, lotes, exhumaciones, cremaciones, responsables } }`.

- [ ] **Paso 1: Escribir las pruebas que fallan**

En `src/components/crm/__tests__/EditarComercialModal.spec.js`, dentro de `describe('EditarComercialModal', ...)` y justo después de la prueba `'el mismo número con espacios no cuenta como cambio'`, agregar:

```js
  it('el número de orden de parque abre con el actual, admite 20 caracteres y lleva la ayuda del cero', () => {
    const { w } = montar({ ...PROSP, prosp_orden_parque: '024132' });
    expect(sel(w, 'campo-orden-parque').element.value).toBe('024132');
    expect(sel(w, 'campo-orden-parque').attributes('maxlength')).toBe('20');
    expect(w.get('label[for="editar-comercial-orden-parque"]').text()).toBe('N.º orden de parque');
    expect(sel(w, 'ayuda-orden-parque').text()).toBe('Con el cero adelante, ej. 024132');
    expect(sel(w, 'campo-orden-parque').attributes('aria-describedby')).toBe('editar-comercial-orden-parque-ayuda');
  });

  it('el número de orden de parque se envía sin espacios y con el cero', async () => {
    const { w, store } = montar();
    await sel(w, 'campo-orden-parque').setValue(' 024 132 ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_orden_parque: '024132' });
  });

  it('borrar el número de orden de parque lo envía como null', async () => {
    const { w, store } = montar({ ...PROSP, prosp_orden_parque: '024132' });
    await sel(w, 'campo-orden-parque').setValue('   ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_orden_parque: null });
  });

  it('el mismo número de orden de parque con espacios no cuenta como cambio', async () => {
    const { w, store } = montar({ ...PROSP, prosp_orden_parque: '024132' });
    await sel(w, 'campo-orden-parque').setValue(' 024132 ');
    await guardar(w);
    expect(store.actualizar).not.toHaveBeenCalled();
  });
```

En `src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`, agregar al final del archivo:

```js
describe('FichaCliente: número de orden de parque', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sin número no hay fila de orden de parque', async () => {
    const w = await montar();
    expect(w.find('[data-testid="dato-orden-parque"]').exists()).toBe(false);
  });

  it('con número muestra la fila "Orden de parque" en Comercial', async () => {
    const w = await montar({ prosp_orden_parque: '024132' });
    expect(w.get('[data-testid="dato-orden-parque"] dt').text()).toBe('Orden de parque');
    expect(w.get('[data-testid="dato-orden-parque"] dd').text()).toBe('024132');
  });
});
```

- [ ] **Paso 2: Correr las pruebas y ver que fallan**

Correr: `npx vitest run src/components/crm/__tests__/EditarComercialModal.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`
Esperado: FALLAN, porque no existen `campo-orden-parque` ni `dato-orden-parque`.

- [ ] **Paso 3: API**

En `src/api/prospectosApi.js`, después de la línea de `ordenServicio`, agregar:

```js
  // Datos de la orden de parque del ERP que el asesor anotó en el cliente (spec 2026-12-16)
  ordenParque: (id) => api.get(`/prospectos/${id}/orden-parque`).then(r => r.data),
```

- [ ] **Paso 4: Modal**

En `src/components/crm/EditarComercialModal.vue`:

1. El comentario de arriba (líneas 3-4) queda:

```js
 * EditarComercialModal — fuente, punto, prioridad, número de orden (contrato), número de orden
 * de parque, día de pago y nota inicial del prospecto.
```

2. `inicial(p)` queda:

```js
function inicial(p) {
  return {
    prosp_fuente_id:    p?.prosp_fuente_id == null ? '' : String(p.prosp_fuente_id),
    prosp_punto_id:     p?.prosp_punto_id == null ? '' : String(p.prosp_punto_id),
    prosp_prioridad:    String(p?.prosp_prioridad ?? 3),
    prosp_orden_servicio: p?.prosp_orden_servicio ?? '',
    prosp_orden_parque: p?.prosp_orden_parque ?? '',
    prosp_dia_pago:     p?.prosp_dia_pago == null ? '' : String(p.prosp_dia_pago),
    prosp_nota_inicial: p?.prosp_nota_inicial ?? ''
  };
}
```

3. En `cambios`, justo después de las dos líneas del número de orden (`const orden = ...` y su `if`), agregar:

```js
  // La orden de parque lleva el cero adelante: se limpia de espacios y se envía tal cual (spec 2026-12-16).
  const parque = limpiarOrden(f.prosp_orden_parque);
  if (parque !== limpiarOrden(base.prosp_orden_parque)) c.prosp_orden_parque = parque || null;
```

4. En la plantilla, justo después del `<div>` del campo `campo-orden` (el que cierra después del `<input id="editar-comercial-orden" ...>`), agregar:

```html
      <div>
        <label class="sv-label" for="editar-comercial-orden-parque">N.º orden de parque</label>
        <input id="editar-comercial-orden-parque" v-model="form.prosp_orden_parque" data-testid="campo-orden-parque"
               class="sv-input" :maxlength="MAX_ORDEN_SERVICIO" autocomplete="off"
               aria-describedby="editar-comercial-orden-parque-ayuda" />
        <p id="editar-comercial-orden-parque-ayuda" data-testid="ayuda-orden-parque" class="text-xs text-text3 mt-1">
          Con el cero adelante, ej. 024132
        </p>
      </div>
```

- [ ] **Paso 5: Fila en la tarjeta "Comercial"**

En `src/views/prenecesidad/FichaCliente.vue`, justo después de la fila `data-testid="dato-orden"`, agregar:

```html
            <div v-if="p.prosp_orden_parque" class="flex" data-testid="dato-orden-parque"><dt class="text-text3 w-28">Orden de parque</dt><dd>{{ p.prosp_orden_parque }}</dd></div>
```

- [ ] **Paso 6: Correr las pruebas y ver que pasan**

Correr: `npx vitest run src/components/crm/__tests__/EditarComercialModal.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`
Esperado: PASAN todas.

- [ ] **Paso 7: Commit**

```bash
git add src/api/prospectosApi.js src/components/crm/EditarComercialModal.vue src/views/prenecesidad/FichaCliente.vue src/components/crm/__tests__/EditarComercialModal.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js
git commit -m "feat(crm): campo N.º orden de parque en los datos comerciales del cliente

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Tarea 6: Tarjeta `OrdenParqueCliente` en la ficha (GenFlow)

**Dónde:** worktree de GenFlow.

**Archivos:**
- Crear: `src/components/crm/OrdenParqueCliente.vue`
- Modificar: `src/views/prenecesidad/FichaCliente.vue` (import después del de `OrdenServicioCliente`, línea 31, y la tarjeta después de `<OrdenServicioCliente ... />`, línea 228)
- Pruebas: crear `src/components/crm/__tests__/OrdenParqueCliente.spec.js`; modificar `src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`

**Interfaces:**
- Consume:
  - `prospectosApi.ordenParque(id)` (Tarea 5);
  - la forma de `data` de la Tarea 4, con `orden`, lotes, exhumaciones, cremaciones y responsables como en la Tarea 3;
  - `fmtFecha(d)` de `src/utils/format.js`: `'2026-12-14'` → `'14 dic 2026'`, y `null` → `'—'`;
  - `BaseButton` de `src/components/ui/BaseButton.vue`.
- Produce: `<OrdenParqueCliente :prosp-id="Number" :numero="String" />`.

- [ ] **Paso 1: Escribir las pruebas que fallan**

Crear `src/components/crm/__tests__/OrdenParqueCliente.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { ordenParque: vi.fn() } }));

import { prospectosApi } from '@/api/prospectosApi';
import OrdenParqueCliente from '@/components/crm/OrdenParqueCliente.vue';

enableAutoUnmount(afterEach);

const ORDEN = {
  fecha: '2026-12-14', sede: 'PARQUE CEMENTERIO', tipo_servicio: 'INHUMACION CUERPO', entidad: 'PARTICULAR',
  convenio: 'PLAN FAMILIAR', titular: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' },
  ser_querido: { nombre: 'JUAN GOMEZ PEREZ', parentesco: 'PADRE', fecha_fallecimiento: '2026-12-12' },
  destino_final: 'INHUMACION CUERPO', ubicacion: 'B-12', contrato: 'C-77', propietario: 'MARTA GOMEZ RUIZ', vendedor: 'ANA TORRES'
};
const LOTE = {
  vinculo: 'orden', ubicacion: 'B-12', acomodacion: 'PRIMER NIVEL', fecha: '2026-12-15', servicio: 'INHUMACION',
  inicia: '2026-12-15', termina: '2030-12-15', propietario: 'MARTA GOMEZ RUIZ', contrato: 'C-77'
};
const EXHUMACION = { fecha: '2031-01-15', procedimiento: 'TRASLADO A OSARIO', observaciones: 'Con la familia' };
const CREMACION = { fecha: '2026-12-16', destino_cenizas: 'OSARIO 4', nombres_reclama_cenizas: 'LUIS GOMEZ', fecha_reclama_cenizas: '2026-12-18' };
const RESPONSABLE = { nombre: 'LUIS GOMEZ', telefono: '3109876543', parentesco: 'HIJO', email: 'luis@correo.com' };
const VACIA = { orden: null, lotes: [], exhumaciones: [], cremaciones: [], responsables: [] };
const ERP_ERROR = 'No se pudieron leer los datos del ERP.';

const RESP = (extra = {}) => ({
  success: true,
  data: {
    numero: '024132', encontrada: true, erp_error: null, orden: ORDEN, lotes: [LOTE], exhumaciones: [EXHUMACION],
    cremaciones: [CREMACION], responsables: [RESPONSABLE], ...extra
  }
});
const montar = (props = {}) => mount(OrdenParqueCliente, { props: { prospId: 900, numero: '024132', ...props } });
const hay = (w, id) => w.find(`[data-testid="${id}"]`).exists();
const texto = (w, id) => w.get(`[data-testid="${id}"]`).text();
const dato = (w, clave) => w.get(`[data-testid="parque-${clave}"] dd`).text();

describe('OrdenParqueCliente', () => {
  beforeEach(() => vi.clearAllMocks());

  it('mientras carga muestra el título y "Cargando…"', async () => {
    prospectosApi.ordenParque.mockReturnValue(new Promise(() => {}));
    const w = montar();
    await w.vm.$nextTick();
    expect(texto(w, 'parque-titulo')).toBe('Orden de parque 024132');
    expect(texto(w, 'parque-cargando')).toBe('Cargando…');
    expect(prospectosApi.ordenParque).toHaveBeenCalledWith(900);
  });

  it('con todos los datos muestra los cinco bloques', async () => {
    prospectosApi.ordenParque.mockResolvedValue(RESP());
    const w = montar();
    await flushPromises();
    expect(hay(w, 'parque-cargando')).toBe(false);
    expect(w.findAll('h4').map((h) => h.text())).toEqual(['Orden', 'Lote o bóveda', 'Exhumaciones', 'Cremación', 'Responsables']);
    expect(w.findAll('[data-testid="parque-orden"] dt').map((d) => d.text())).toEqual([
      'Fecha', 'Sede', 'Tipo de servicio', 'Entidad', 'Convenio', 'Titular', 'Ser querido',
      'Destino final', 'Ubicación', 'Contrato', 'Propietario', 'Vendedor'
    ]);
    expect(dato(w, 'fecha')).toBe('14 dic 2026');
    expect(dato(w, 'sede')).toBe('PARQUE CEMENTERIO');
    expect(dato(w, 'tipo')).toBe('INHUMACION CUERPO');
    expect(dato(w, 'entidad')).toBe('PARTICULAR');
    expect(dato(w, 'convenio')).toBe('PLAN FAMILIAR');
    expect(dato(w, 'titular')).toBe('MARTA GOMEZ RUIZ · 3001234567');
    expect(dato(w, 'ser-querido')).toBe('JUAN GOMEZ PEREZ · PADRE · falleció el 12 dic 2026');
    expect(dato(w, 'destino')).toBe('INHUMACION CUERPO');
    expect(dato(w, 'ubicacion')).toBe('B-12');
    expect(dato(w, 'contrato')).toBe('C-77');
    expect(dato(w, 'propietario')).toBe('MARTA GOMEZ RUIZ');
    expect(dato(w, 'vendedor')).toBe('ANA TORRES');
    expect(texto(w, 'lote-texto')).toBe(
      'B-12 · PRIMER NIVEL · 15 dic 2026 · INHUMACION · Vigencia: 15 dic 2026 – 15 dic 2030 · Propietario: MARTA GOMEZ RUIZ · Contrato C-77'
    );
    expect(hay(w, 'lote-por-cedula')).toBe(false);
    expect(texto(w, 'parque-exhumacion')).toBe('15 ene 2031 · TRASLADO A OSARIO · Con la familia');
    expect(texto(w, 'parque-cremacion')).toBe('16 dic 2026 · Cenizas: OSARIO 4 · Reclamadas por LUIS GOMEZ el 18 dic 2026');
    expect(texto(w, 'parque-responsable')).toBe('LUIS GOMEZ · 3109876543 · HIJO · luis@correo.com');
    expect(hay(w, 'aviso-parque')).toBe(false);
    expect(hay(w, 'parque-no-encontrada')).toBe(false);
  });

  it('solo muestra los bloques y los datos que tienen valor', async () => {
    const soloSede = { ...Object.fromEntries(Object.keys(ORDEN).map((k) => [k, null])), sede: 'PARQUE CEMENTERIO' };
    prospectosApi.ordenParque.mockResolvedValue(RESP({ orden: soloSede, lotes: [], exhumaciones: [], cremaciones: [] }));
    const w = montar();
    await flushPromises();
    expect(w.findAll('[data-testid="parque-orden"] dt').map((d) => d.text())).toEqual(['Sede']);
    expect(hay(w, 'parque-lotes')).toBe(false);
    expect(hay(w, 'parque-exhumaciones')).toBe(false);
    expect(hay(w, 'parque-cremaciones')).toBe(false);
    expect(hay(w, 'parque-responsables')).toBe(true);
  });

  it('las partes vacías de una fila no salen, y sin nombre dice "Sin nombre registrado"', async () => {
    prospectosApi.ordenParque.mockResolvedValue(RESP({
      orden: { ...ORDEN, titular: { nombre: null, telefono: '3001234567' }, ser_querido: null },
      lotes: [{ ...LOTE, acomodacion: null, servicio: null, inicia: null, termina: '2030-12-15', propietario: null }],
      cremaciones: [{ ...CREMACION, destino_cenizas: null, nombres_reclama_cenizas: null }],
      responsables: [{ nombre: null, telefono: '3109876543', parentesco: null, email: null }]
    }));
    const w = montar();
    await flushPromises();
    expect(dato(w, 'titular')).toBe('Sin nombre registrado · 3001234567');
    expect(hay(w, 'parque-ser-querido')).toBe(false);
    expect(texto(w, 'lote-texto')).toBe('B-12 · 15 dic 2026 · Vigencia: — – 15 dic 2030 · Contrato C-77');
    expect(texto(w, 'parque-cremacion')).toBe('16 dic 2026 · Reclamadas el 18 dic 2026');
    expect(texto(w, 'parque-responsable')).toBe('Sin nombre registrado · 3109876543');
  });

  it('el lote vinculado por cédula lleva la marca "por cédula"', async () => {
    prospectosApi.ordenParque.mockResolvedValue(RESP({ lotes: [LOTE, { ...LOTE, vinculo: 'cedula', ubicacion: 'C-3' }] }));
    const w = montar();
    await flushPromises();
    const filas = w.findAll('[data-testid="parque-lote"]');
    expect(filas).toHaveLength(2);
    expect(filas[0].find('[data-testid="lote-por-cedula"]').exists()).toBe(false);
    expect(filas[1].get('[data-testid="lote-por-cedula"]').text()).toBe('por cédula');
    expect(filas[1].get('[data-testid="lote-texto"]').text()).toMatch(/^C-3 · /);
  });

  it('si el ERP no tiene la orden lo dice, con la pista del cero adelante', async () => {
    prospectosApi.ordenParque.mockResolvedValue({ success: true, data: { numero: '024132', encontrada: false, erp_error: null, ...VACIA } });
    const w = montar();
    await flushPromises();
    expect(texto(w, 'parque-no-encontrada')).toBe(
      'El ERP no tiene la orden de parque 024132. Revisa el número: las órdenes de parque llevan el cero adelante.'
    );
    expect(hay(w, 'parque-orden')).toBe(false);
    expect(hay(w, 'aviso-parque')).toBe(false);
  });

  it('con erp_error avisa; Reintentar vuelve a pedir y deja el aviso hasta la respuesta nueva', async () => {
    prospectosApi.ordenParque.mockResolvedValueOnce({ success: true, data: { numero: '024132', encontrada: null, erp_error: ERP_ERROR, ...VACIA } });
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-parque-texto')).toBe(ERP_ERROR);
    expect(hay(w, 'parque-no-encontrada')).toBe(false);

    let responder;
    prospectosApi.ordenParque.mockReturnValueOnce(new Promise((r) => { responder = r; }));
    await w.get('[data-testid="reintentar-parque"]').trigger('click');
    expect(prospectosApi.ordenParque).toHaveBeenCalledTimes(2);
    expect(hay(w, 'aviso-parque')).toBe(true);

    responder(RESP());
    await flushPromises();
    expect(hay(w, 'aviso-parque')).toBe(false);
    expect(dato(w, 'sede')).toBe('PARQUE CEMENTERIO');
  });

  it('si la petición falla avisa que no se pudieron cargar los datos', async () => {
    prospectosApi.ordenParque.mockRejectedValue(new Error('red'));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-parque-texto')).toBe('No se pudieron cargar los datos de la orden de parque.');
    expect(hay(w, 'parque-cargando')).toBe(false);
  });

  it('otro número u otro cliente vuelve a pedir y borra lo anterior', async () => {
    prospectosApi.ordenParque.mockResolvedValueOnce(RESP());
    const w = montar();
    await flushPromises();
    expect(hay(w, 'parque-orden')).toBe(true);

    prospectosApi.ordenParque.mockReturnValueOnce(new Promise(() => {}));
    await w.setProps({ numero: '024133' });
    expect(prospectosApi.ordenParque).toHaveBeenCalledTimes(2);
    expect(texto(w, 'parque-titulo')).toBe('Orden de parque 024133');
    expect(hay(w, 'parque-orden')).toBe(false);
    expect(hay(w, 'parque-cargando')).toBe(true);

    prospectosApi.ordenParque.mockReturnValueOnce(new Promise(() => {}));
    await w.setProps({ prospId: 901 });
    expect(prospectosApi.ordenParque).toHaveBeenLastCalledWith(901);
  });

  it('una respuesta vieja no pisa la nueva', async () => {
    let viejaResponde;
    prospectosApi.ordenParque.mockReturnValueOnce(new Promise((r) => { viejaResponde = r; }));
    const w = montar();
    prospectosApi.ordenParque.mockResolvedValueOnce(RESP({ orden: { ...ORDEN, sede: 'SEDE NUEVA' } }));
    await w.setProps({ numero: '024133' });
    await flushPromises();
    viejaResponde(RESP({ orden: { ...ORDEN, sede: 'SEDE VIEJA' } }));
    await flushPromises();
    expect(dato(w, 'sede')).toBe('SEDE NUEVA');
  });
});
```

En `src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`:

1. La línea del mock de `prospectosApi` queda:

```js
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { ordenServicio: vi.fn(), ordenParque: vi.fn() } }));
```

2. En `describe('FichaCliente: número de orden de parque', ...)` (de la Tarea 5):
   - reemplazar su `beforeEach` por:

```js
  beforeEach(() => {
    vi.clearAllMocks();
    prospectosApi.ordenParque.mockResolvedValue({
      success: true,
      data: { numero: '024132', encontrada: true, erp_error: null, orden: { sede: 'PARQUE CEMENTERIO' },
        lotes: [], exhumaciones: [], cremaciones: [], responsables: [] }
    });
    prospectosApi.ordenServicio.mockResolvedValue({
      success: true,
      data: { contrato: '42662', encontrada: true, erp_error: null, contratante: null,
        servicio: { tipo_servicio: null, convenio: 'Planes Integral', destino_final: null, observaciones: null, exequias: [] } }
    });
  });
```

   - y agregar al final de ese `describe`:

```js
  it('sin número no hay tarjeta de orden de parque y no se pide nada', async () => {
    const w = await montar();
    expect(w.find('[data-testid="orden-parque"]').exists()).toBe(false);
    expect(prospectosApi.ordenParque).not.toHaveBeenCalled();
  });

  it('con número muestra la tarjeta con los datos de la orden de parque', async () => {
    const w = await montar({ prosp_orden_parque: '024132' });
    expect(w.get('[data-testid="parque-titulo"]').text()).toBe('Orden de parque 024132');
    expect(w.get('[data-testid="parque-sede"] dd').text()).toBe('PARQUE CEMENTERIO');
    expect(prospectosApi.ordenParque).toHaveBeenCalledWith(900);
  });

  it('con los dos números la tarjeta de parque va debajo de la de salas', async () => {
    const w = await montar({ prosp_orden_servicio: '42662', prosp_orden_parque: '024132' });
    const html = w.html();
    expect(html.indexOf('data-testid="orden-servicio"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-testid="orden-servicio"')).toBeLessThan(html.indexOf('data-testid="orden-parque"'));
  });
```

- [ ] **Paso 2: Correr las pruebas y ver que fallan**

Correr: `npx vitest run src/components/crm/__tests__/OrdenParqueCliente.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`
Esperado: FALLAN.
- No existe `OrdenParqueCliente.vue`.
- La ficha no muestra `orden-parque`.

- [ ] **Paso 3: Crear el componente**

Crear `src/components/crm/OrdenParqueCliente.vue`:

```vue
<script setup>
/**
 * OrdenParqueCliente.vue — datos de la orden de parque del ERP que el asesor
 * anotó en el cliente (spec 2026-12-16): la orden, el lote o la bóveda, las
 * exhumaciones, la cremación y los responsables.
 *
 *   <OrdenParqueCliente :prosp-id="p.prosp_id" :numero="p.prosp_orden_parque" />
 *
 * Pide GET /prospectos/:id/orden-parque al montarse y cada vez que cambia el
 * cliente o el número. Si algo falla, avisa y deja reintentar: el resto de la
 * ficha sigue igual. Cada bloque sale solo si tiene datos, y en cada uno solo
 * los datos con valor.
 */
import { ref, computed, watch } from 'vue';
import { prospectosApi } from '@/api/prospectosApi';
import { fmtFecha } from '@/utils/format';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  prospId: { type: Number, required: true },
  numero:  { type: String, required: true }
});

const AVISO_ERP = 'No se pudieron leer los datos del ERP.';
const AVISO_FALLA = 'No se pudieron cargar los datos de la orden de parque.';
const SIN_NOMBRE = 'Sin nombre registrado';

const datos = ref(null);
const cargando = ref(false);
const aviso = ref(null);
let pedido = 0;   // solo se aplica la respuesta de la última petición

// Reintentar conserva lo que ya se ve hasta que llega la respuesta nueva.
async function cargar() {
  const este = ++pedido;
  cargando.value = true;
  try {
    const r = (await prospectosApi.ordenParque(props.prospId)).data;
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
watch(() => [props.prospId, props.numero], () => {
  datos.value = null;
  aviso.value = null;
  cargar();
}, { immediate: true });

const noEncontrada = computed(() => datos.value?.encontrada === false);

// Las fechas llegan del ERP como 'YYYY-MM-DD'.
const fecha = (d) => (d ? fmtFecha(d) : null);
// Une las partes que tienen valor; null si ninguna tiene.
const unir = (...partes) => partes.filter(Boolean).join(' · ') || null;

// Datos de la orden, en este orden y solo los que tienen valor.
const datosOrden = computed(() => {
  const o = datos.value?.orden;
  if (!o) return [];
  const t = o.titular;
  const s = o.ser_querido;
  return [
    { clave: 'fecha', etiqueta: 'Fecha', valor: fecha(o.fecha) },
    { clave: 'sede', etiqueta: 'Sede', valor: o.sede },
    { clave: 'tipo', etiqueta: 'Tipo de servicio', valor: o.tipo_servicio },
    { clave: 'entidad', etiqueta: 'Entidad', valor: o.entidad },
    { clave: 'convenio', etiqueta: 'Convenio', valor: o.convenio },
    { clave: 'titular', etiqueta: 'Titular', valor: t ? unir(t.nombre || SIN_NOMBRE, t.telefono) : null },
    {
      clave: 'ser-querido', etiqueta: 'Ser querido',
      valor: s ? unir(s.nombre || SIN_NOMBRE, s.parentesco, s.fecha_fallecimiento && `falleció el ${fmtFecha(s.fecha_fallecimiento)}`) : null
    },
    { clave: 'destino', etiqueta: 'Destino final', valor: o.destino_final },
    { clave: 'ubicacion', etiqueta: 'Ubicación', valor: o.ubicacion },
    { clave: 'contrato', etiqueta: 'Contrato', valor: o.contrato },
    { clave: 'propietario', etiqueta: 'Propietario', valor: o.propietario },
    { clave: 'vendedor', etiqueta: 'Vendedor', valor: o.vendedor }
  ].filter((d) => d.valor);
});

function vigencia(l) {
  if (!l.inicia && !l.termina) return null;
  return `Vigencia: ${fecha(l.inicia) || '—'} – ${fecha(l.termina) || '—'}`;
}

const lotes = computed(() => (datos.value?.lotes || [])
  .map((l) => ({
    porCedula: l.vinculo === 'cedula',
    texto: unir(l.ubicacion, l.acomodacion, fecha(l.fecha), l.servicio, vigencia(l),
      l.propietario && `Propietario: ${l.propietario}`, l.contrato && `Contrato ${l.contrato}`)
  }))
  .filter((l) => l.texto));

const exhumaciones = computed(() => (datos.value?.exhumaciones || [])
  .map((e) => unir(fecha(e.fecha), e.procedimiento, e.observaciones))
  .filter(Boolean));

function reclamo(c) {
  const quien = c.nombres_reclama_cenizas ? ` por ${c.nombres_reclama_cenizas}` : '';
  const cuando = c.fecha_reclama_cenizas ? ` el ${fmtFecha(c.fecha_reclama_cenizas)}` : '';
  return quien || cuando ? `Reclamadas${quien}${cuando}` : null;
}

const cremaciones = computed(() => (datos.value?.cremaciones || [])
  .map((c) => unir(fecha(c.fecha), c.destino_cenizas && `Cenizas: ${c.destino_cenizas}`, reclamo(c)))
  .filter(Boolean));

const responsables = computed(() => (datos.value?.responsables || [])
  .filter((r) => r.nombre || r.telefono || r.parentesco || r.email)
  .map((r) => unir(r.nombre || SIN_NOMBRE, r.telefono, r.parentesco, r.email)));
</script>

<template>
  <section class="sv-card p-4 mb-4" data-testid="orden-parque">
    <h3 data-testid="parque-titulo" class="text-xs text-text3 uppercase tracking-wide mb-2">Orden de parque {{ numero }}</h3>

    <div v-if="aviso" data-testid="aviso-parque" role="status"
         class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span data-testid="aviso-parque-texto">{{ aviso }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="reintentar-parque"
                  :loading="cargando" @click="cargar">Reintentar</BaseButton>
    </div>

    <p v-if="cargando && !datos" data-testid="parque-cargando" class="text-xs text-text3 italic">Cargando…</p>

    <p v-if="noEncontrada" data-testid="parque-no-encontrada" class="text-sm text-text2">
      El ERP no tiene la orden de parque {{ numero }}. Revisa el número: las órdenes de parque llevan el cero adelante.
    </p>

    <div class="space-y-3">
      <div v-if="datosOrden.length" data-testid="parque-orden">
        <h4 class="text-xs font-semibold text-text2 mb-1">Orden</h4>
        <dl class="text-sm space-y-1">
          <div v-for="d in datosOrden" :key="d.clave" class="flex gap-2" :data-testid="`parque-${d.clave}`">
            <dt class="text-text3 w-32 shrink-0">{{ d.etiqueta }}</dt>
            <dd class="min-w-0 break-words">{{ d.valor }}</dd>
          </div>
        </dl>
      </div>

      <div v-if="lotes.length" data-testid="parque-lotes">
        <h4 class="text-xs font-semibold text-text2 mb-1">Lote o bóveda</h4>
        <ul class="text-sm space-y-1">
          <li v-for="(l, i) in lotes" :key="i" data-testid="parque-lote" class="break-words">
            <span v-if="l.porCedula" data-testid="lote-por-cedula"
                  class="mr-1 rounded-full bg-gold/10 px-2 py-0.5 text-xs font-semibold text-gold">por cédula</span>
            <span data-testid="lote-texto">{{ l.texto }}</span>
          </li>
        </ul>
      </div>

      <div v-if="exhumaciones.length" data-testid="parque-exhumaciones">
        <h4 class="text-xs font-semibold text-text2 mb-1">Exhumaciones</h4>
        <ul class="text-sm space-y-1">
          <li v-for="(e, i) in exhumaciones" :key="i" data-testid="parque-exhumacion" class="break-words">{{ e }}</li>
        </ul>
      </div>

      <div v-if="cremaciones.length" data-testid="parque-cremaciones">
        <h4 class="text-xs font-semibold text-text2 mb-1">Cremación</h4>
        <ul class="text-sm space-y-1">
          <li v-for="(c, i) in cremaciones" :key="i" data-testid="parque-cremacion" class="break-words">{{ c }}</li>
        </ul>
      </div>

      <div v-if="responsables.length" data-testid="parque-responsables">
        <h4 class="text-xs font-semibold text-text2 mb-1">Responsables</h4>
        <ul class="text-sm space-y-1">
          <li v-for="(r, i) in responsables" :key="i" data-testid="parque-responsable" class="break-words">{{ r }}</li>
        </ul>
      </div>
    </div>
  </section>
</template>
```

- [ ] **Paso 4: Ponerlo en la ficha**

En `src/views/prenecesidad/FichaCliente.vue`:

1. Después de `import OrdenServicioCliente from '@/components/crm/OrdenServicioCliente.vue';`, agregar:

```js
import OrdenParqueCliente from '@/components/crm/OrdenParqueCliente.vue';
```

2. Justo después de `<OrdenServicioCliente v-if="p.prosp_orden_servicio" :prosp-id="p.prosp_id" :contrato="p.prosp_orden_servicio" />`, agregar:

```html

      <!-- Orden de parque del ERP (spec 2026-12-16) -->
      <OrdenParqueCliente v-if="p.prosp_orden_parque" :prosp-id="p.prosp_id" :numero="p.prosp_orden_parque" />
```

- [ ] **Paso 5: Correr las pruebas y ver que pasan**

Correr: `npx vitest run src/components/crm/__tests__/OrdenParqueCliente.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js src/components/crm/__tests__/OrdenServicioCliente.spec.js`
Esperado: PASAN todas.

- [ ] **Paso 6: Suite completa y build de GenFlow**

Correr: `npx vitest run 2>&1 | tail -15` y después `npm run build 2>&1 | tail -5`.
Esperado: todas las pruebas pasan y el build termina con código 0.

- [ ] **Paso 7: Commit**

```bash
git add src/components/crm/OrdenParqueCliente.vue src/views/prenecesidad/FichaCliente.vue src/components/crm/__tests__/OrdenParqueCliente.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js
git commit -m "feat(crm): la ficha del cliente muestra la orden de parque del ERP

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Después de las tareas

1. Revisión final de las dos ramas (Opus).
2. Publicación, en el orden del spec y con el sí del usuario en cada paso:
   1. migración 034 en Workbench;
   2. push del backend a `origin/main` desde su rama;
   3. `deploy-mantix`;
   4. mezclar, subir y publicar GenFlow.
3. Primera prueba real: la orden `024132`, comparada con lo que muestra el ERP.
