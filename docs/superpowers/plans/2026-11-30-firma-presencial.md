# Firma del cliente en las gestiones presenciales — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** en Prenecesidad, una gestión con canal Presencial solo se registra con la firma del cliente (constancia de la visita). La firma se ve después desde el historial.

**Architecture:**
- La firma (PNG como data URL y nombre de quien firma) viaja en `POST /api/sv/gestiones`.
- Se guarda en la misma transacción que la gestión, en la tabla nueva `sv_crm_gestiones_firmas` (migración 031).
- `reglasCanal(canal, areaId)` reemplaza a `canalPermitido` y decide si el canal vale y si exige firma.
- El historial solo trae nombre y fecha de la firma. La imagen se pide con `GET /api/sv/gestiones/:id/firma`.
- GenFlow suma un lienzo de firma (`FirmaCanvas.vue`), la sección en Registrar gestión y "Ver firma" en el historial.

**Tech Stack:**
- Backend: Express 4, Sequelize 6 (MySQL 8), Joi, Jest y supertest.
- Frontend: Vue 3 `<script setup>`, Pinia, Tailwind 3.4, dayjs (es), Vitest (happy-dom), @vue/test-utils y @pinia/testing.

**Spec:** `docs/superpowers/specs/2026-11-30-firma-presencial-design.md` (commit 8445767).

## Global Constraints

- **Backend:**
  - Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-firma`.
  - Rama: `feat/firma-presencial`, desde origin/main 070f4e5.
- **Frontend:**
  - Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-firma`.
  - Rama: `feat/firma-presencial`, desde main 90303b3.
- **Tabla y modelo:**
  - Tabla `sv_crm_gestiones_firmas`: `gf_gest_id BIGINT PK FK → sv_crm_gestiones.gest_id`, `gf_imagen MEDIUMTEXT NOT NULL`, `gf_nombre VARCHAR(150) NOT NULL`, `gf_created_at DATETIME`.
  - Modelo `SvGestionFirma`; asociación `SvGestion.hasOne(SvGestionFirma, { as: 'firma', foreignKey: 'gf_gest_id' })`.
- **Firma en la petición:** `firma: { imagen, nombre }`.
  - `imagen` empieza por `data:image/png;base64,`, tiene como máximo 300.000 caracteres y, al decodificarla, empieza con los bytes PNG `89 50 4E 47 0D 0A 1A 0A`.
  - `nombre` va recortado y tiene entre 2 y 150 caracteres.
- **`reglasCanal(canal, areaId) → { permitido, exigeFirma }`:**
  - Solo consulta el área (`SvArea.findByPk(areaId, { attributes: ['area_codigo'] })`) con `'whatsapp'` o `'presencial'`.
  - WhatsApp vale solo en `'PRENEC'`.
  - Presencial exige firma solo en `'PRENEC'`.
- **Mensajes exactos de la API:**
  - `El canal WhatsApp solo está disponible en Prenecesidad` (422 `VALIDATION_ERROR`);
  - `La gestión presencial en Prenecesidad requiere la firma del cliente` (422 `VALIDATION_ERROR`);
  - `Firma no encontrada` (404 `NOT_FOUND`).
- **Fecha de la firma:** texto `'YYYY-MM-DD HH:mm'`, que da MySQL con `DATE_FORMAT(gf_created_at, '%Y-%m-%d %H:%i')`.
- **Textos exactos de GenFlow:**
  - `✍️ Firma del cliente`
  - `Firmo como constancia de que {asesor} de Los Olivos me visitó hoy, {fecha}. Esta firma se guarda solo como constancia de la visita.`
  - `Nombre de quien firma`
  - `✍️ Firme aquí`
  - `✓ Firma registrada`
  - `Limpiar`
  - `Falta la firma del cliente`
  - `Escribe el nombre de quien firma`
  - `✍️ Firmada por {nombre}`
  - `Ver firma`
  - `Firma del cliente` (título de la ventana)
  - `Cargando firma…`
  - `No se pudo cargar la firma.`
  - `Firmada por {nombre} · {fecha}`
  - `aria-label="Recuadro para la firma del cliente"`
- **Valores en la constancia:**
  - `{asesor}` es `auth.nombreCompleto` pasado por `capitalizar`, de `useTelefono`.
  - `{fecha}` es `fmtFecha(new Date(), 'D [de] MMMM [de] YYYY')`, por ejemplo "30 de noviembre de 2026".
- **Lienzo:** resolución interna 600 × 200 y `touch-action: none`.
- **Datos personales:** ni la imagen ni el nombre de quien firma se escriben en el log.
- **Commits:** en español, terminados con la línea `Co-Authored-By` de tu propio modelo.
- **Nunca** hacer push ni tocar otros checkouts. Nunca conectarse a la base de producción.
- **Comandos de pruebas:**
  - Backend: `npx jest <archivos>`.
  - Frontend: `npx vitest run <archivos>`.
- **Suites del backend que ya fallaban antes:** `test/grupoIndivII`, `tests/invitacion.service`, `src/masajes/__tests__/adapters`, `adapters.n8n` y `tests/afiliadoEmpresaAccess`.
- **Suites intermitentes:** `tests/strictRateLimit`, `tests/jornadaObligatoria.routes`, `tests/eventosMulti.routes` y `tests/usuariosAd.routes`.

## Archivos

| Archivo | Qué hace |
|---|---|
| `mantix-backend/src/sv/migrations/031_gestiones_firmas.sql` (nuevo) | Tabla de firmas |
| `mantix-backend/src/sv/models/GestionFirma.js` (nuevo) | Modelo `SvGestionFirma` |
| `mantix-backend/src/sv/models/Gestion.js`, `src/sv/models/index.js` (modificar) | Registro y asociación |
| `mantix-backend/src/sv/validations/crm.validation.js` (modificar) | `firma` en `gestiones.create` |
| `mantix-backend/src/sv/services/gestiones.service.js` (modificar) | `reglasCanal`, firma en `crear`, `historial`, `firmaDe` |
| `mantix-backend/src/sv/controllers/gestiones.controller.js` (modificar) | Reglas en `create`; handler `firma` |
| `mantix-backend/src/sv/routes/gestiones.routes.js` (modificar) | `GET /:id/firma` |
| `crm-frontend/src/components/common/FirmaCanvas.vue` (nuevo) | Lienzo de firma |
| `crm-frontend/src/components/common/VerFirmaModal.vue` (nuevo) | Ventana que muestra una firma |
| `crm-frontend/src/components/crm/RegistrarGestion.vue` (modificar) | Sección "Firma del cliente" |
| `crm-frontend/src/components/common/HistorialItem.vue` (modificar) | "Firmada por" y "Ver firma" |
| `crm-frontend/src/composables/useTelefono.js` (modificar) | Exporta `capitalizar` |
| `crm-frontend/src/api/gestionesApi.js` (modificar) | `firma(id)` |

Constante de prueba común: el PNG de 1×1 en base64.

```
iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==
```

Un base64 válido que **no** es PNG (es el inicio de un GIF): `R0lGODlhAQABAAAAACw=`.

---

### Task 1: Backend — migración 031, modelo y validación de la firma

Worktree del backend.

**Files:**
- Create: `src/sv/migrations/031_gestiones_firmas.sql`
- Create: `src/sv/models/GestionFirma.js`
- Modify: `src/sv/models/Gestion.js` (`associate`, alrededor de la línea 35)
- Modify: `src/sv/models/index.js` (después de `SvCambioDato`, alrededor de la línea 64)
- Modify: `src/sv/validations/crm.validation.js` (cerca de los imports y en `gestiones.create`)
- Test: `tests/gestionesFirma.models.test.js` (nuevo), `tests/gestionesFirma.validation.test.js` (nuevo)

**Interfaces:**
- Produces:
  - el modelo `SvGestionFirma`, exportado por `src/sv/models`, con atributos `gf_gest_id` (BIGINT PK), `gf_imagen` y `gf_nombre`, y `createdAt: 'gf_created_at'`;
  - la asociación `SvGestion` → `firma`;
  - en `v.gestiones.create`, la clave opcional `firma: { imagen, nombre }`.

- [ ] **Step 1: Pruebas que fallan**

Create `tests/gestionesFirma.models.test.js`:

```js
const { DataTypes } = require('sequelize');

// Ejecuta la factory del modelo con un sequelize falso, sin abrir conexión a la base.
function cargar(factory) {
  let attrs = null;
  let opts = null;
  const modelo = { beforeUpdate: jest.fn(), beforeDestroy: jest.fn(), belongsTo: jest.fn(), hasOne: jest.fn() };
  const fakeSequelize = { define: (_nombre, a, o) => { attrs = a; opts = o; return modelo; } };
  factory(fakeSequelize, DataTypes);
  return { attrs, opts, modelo };
}

describe('modelo de la firma de la gestión', () => {
  test('SvGestionFirma apunta a sv_crm_gestiones_firmas con la gestión como llave', () => {
    const { attrs, opts } = cargar(require('../src/sv/models/GestionFirma'));
    expect(opts.tableName).toBe('sv_crm_gestiones_firmas');
    expect(attrs.gf_gest_id.primaryKey).toBe(true);
    expect(attrs.gf_gest_id.type.key).toBe('BIGINT');
    expect(attrs.gf_imagen.allowNull).toBe(false);
    expect(attrs.gf_nombre.allowNull).toBe(false);
    expect(attrs.gf_nombre.type.options.length).toBe(150);
    expect(opts.createdAt).toBe('gf_created_at');
    expect(opts.updatedAt).toBe(false);
  });

  test('la firma es inmutable, como la gestión', () => {
    const { modelo } = cargar(require('../src/sv/models/GestionFirma'));
    expect(modelo.beforeUpdate).toHaveBeenCalled();
    expect(modelo.beforeDestroy).toHaveBeenCalled();
    expect(() => modelo.beforeUpdate.mock.calls[0][0]()).toThrow();
    expect(() => modelo.beforeDestroy.mock.calls[0][0]()).toThrow();
  });

  test('la gestión tiene una firma con alias firma', () => {
    const { modelo } = cargar(require('../src/sv/models/Gestion'));
    const models = { SvProspecto: {}, SvUsuario: {}, SvResultado: {}, SvEstado: {}, SvGestionFirma: { nombre: 'firma' } };
    modelo.associate(models);
    expect(modelo.hasOne).toHaveBeenCalledWith(models.SvGestionFirma, { as: 'firma', foreignKey: 'gf_gest_id' });
  });

  test('la migración 031 crea la tabla con la llave foránea a la gestión', () => {
    const sql = require('fs').readFileSync(require('path').join(__dirname, '../src/sv/migrations/031_gestiones_firmas.sql'), 'utf8');
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS sv_crm_gestiones_firmas/);
    expect(sql).toMatch(/gf_gest_id\s+BIGINT\s+NOT NULL PRIMARY KEY/);
    expect(sql).toMatch(/gf_imagen\s+MEDIUMTEXT\s+NOT NULL/);
    expect(sql).toMatch(/gf_nombre\s+VARCHAR\(150\)\s+NOT NULL/);
    expect(sql).toMatch(/FOREIGN KEY \(gf_gest_id\) REFERENCES sv_crm_gestiones\(gest_id\)/);
  });
});
```

Create `tests/gestionesFirma.validation.test.js`:

```js
const v = require('../src/sv/validations/crm.validation');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const base = { gest_prosp_id: 1, gest_canal: 'presencial', gest_resultado_id: 3 };
const validar = (firma) => v.gestiones.create.validate({ ...base, firma }, { abortEarly: false, stripUnknown: true });

describe('validación de la firma en gestiones.create', () => {
  test('sin firma sigue siendo válida', () => {
    expect(v.gestiones.create.validate(base).error).toBeUndefined();
  });

  test('una firma PNG con nombre pasa, con el nombre recortado', () => {
    const { error, value } = validar({ imagen: PNG, nombre: '  Marta Gómez  ' });
    expect(error).toBeUndefined();
    expect(value.firma).toEqual({ imagen: PNG, nombre: 'Marta Gómez' });
  });

  test.each([
    ['sin el prefijo', PNG.replace('data:image/png;base64,', '')],
    ['con otro tipo', PNG.replace('image/png', 'image/jpeg')],
    ['con caracteres fuera de base64', 'data:image/png;base64,iVBOR$$w0KGgo='],
    ['un base64 válido que no es PNG', 'data:image/png;base64,R0lGODlhAQABAAAAACw='],
    ['de más de 300.000 caracteres', 'data:image/png;base64,' + 'A'.repeat(300000)]
  ])('rechaza la imagen %s', (_caso, imagen) => {
    const { error } = validar({ imagen, nombre: 'Marta' });
    expect(error).toBeDefined();
    expect(error.details.some((d) => d.path.join('.') === 'firma.imagen')).toBe(true);
  });

  test.each([['de 1 carácter', 'M'], ['de 151 caracteres', 'M'.repeat(151)], ['vacío', '   ']])('rechaza un nombre %s', (_caso, nombre) => {
    const { error } = validar({ imagen: PNG, nombre });
    expect(error).toBeDefined();
    expect(error.details.some((d) => d.path.join('.') === 'firma.nombre')).toBe(true);
  });

  test('la imagen y el nombre son obligatorios dentro de la firma', () => {
    const { error } = validar({});
    const campos = error.details.map((d) => d.path.join('.'));
    expect(campos).toEqual(expect.arrayContaining(['firma.imagen', 'firma.nombre']));
  });
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `npx jest tests/gestionesFirma.models.test.js tests/gestionesFirma.validation.test.js`
Expected: FAIL.
- No encuentra `../src/sv/models/GestionFirma` ni la migración.
- La validación descarta `firma` (`value.firma` undefined) y no reporta errores en `firma.*`.

- [ ] **Step 3: Migración**

Create `src/sv/migrations/031_gestiones_firmas.sql`:

```sql
-- =====================================================================
-- SerVentas CRM — Migración 031: firma del cliente en la gestión presencial
-- sv_crm_gestiones_firmas: una fila por gestión presencial de Prenecesidad,
-- con la firma del cliente (PNG como data URL) como constancia de la visita
-- y el nombre de quien firmó. Inmutable, como la gestión.
-- Idempotente. Debe correr ANTES de desplegar el backend que la lee: el
-- historial de gestiones la incluye y sin la tabla falla en todas las áreas.
-- =====================================================================
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS sv_crm_gestiones_firmas (
  gf_gest_id     BIGINT       NOT NULL PRIMARY KEY,
  gf_imagen      MEDIUMTEXT   NOT NULL,
  gf_nombre      VARCHAR(150) NOT NULL,
  gf_created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gf_gestion FOREIGN KEY (gf_gest_id) REFERENCES sv_crm_gestiones(gest_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT 'SerVentas: firma del cliente como constancia de la visita presencial (inmutable)';
```

- [ ] **Step 4: Modelo y asociación**

Create `src/sv/models/GestionFirma.js`:

```js
// sv/models/GestionFirma.js — sv_crm_gestiones_firmas (migración 031)
// Firma del cliente como constancia de una visita presencial. Inmutable, como la gestión.
module.exports = (sequelize, DataTypes) => {
  const GestionFirma = sequelize.define('SvGestionFirma', {
    gf_gest_id: { type: DataTypes.BIGINT, primaryKey: true },
    gf_imagen:  { type: DataTypes.TEXT('medium'), allowNull: false },   // PNG como data URL
    gf_nombre:  { type: DataTypes.STRING(150), allowNull: false }       // quien firmó
  }, {
    tableName: 'sv_crm_gestiones_firmas',
    freezeTableName: true,
    timestamps: true,
    createdAt: 'gf_created_at',
    updatedAt: false
  });

  GestionFirma.beforeUpdate(() => {
    throw new Error('Las firmas son INMUTABLES: no pueden cambiarse.');
  });
  GestionFirma.beforeDestroy(() => {
    throw new Error('Las firmas son INMUTABLES: no pueden eliminarse.');
  });

  GestionFirma.associate = (models) => {
    GestionFirma.belongsTo(models.SvGestion, { as: 'gestion', foreignKey: 'gf_gest_id' });
  };
  return GestionFirma;
};
```

En `src/sv/models/Gestion.js`, dentro de `Gestion.associate`, después de la línea de `estadoNuevo`, agrega:

```js
    Gestion.hasOne(models.SvGestionFirma, { as: 'firma', foreignKey: 'gf_gest_id' });
```

En `src/sv/models/index.js`, la última entrada del objeto pasa a ser:

```js
  // ─── Registro de cambios en los datos de personas y prospectos (migración 030) ───
  SvCambioDato:              require('./CambioDato')(sequelize, Sequelize.DataTypes),
  // ─── Firma del cliente en la gestión presencial (migración 031) ───
  SvGestionFirma:            require('./GestionFirma')(sequelize, Sequelize.DataTypes)
```

- [ ] **Step 5: Validación**

En `src/sv/validations/crm.validation.js`, después de `const ventas = require('./ventas.validation');`, agrega:

```js
// Firma del cliente en la gestión presencial (bloque 4): PNG como data URL. Se
// revisa que de verdad sea un PNG por sus primeros ocho bytes, no solo por el prefijo.
const FIRMA_PNG = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
const BYTES_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function esPng(valor, helpers) {
  const datos = Buffer.from(valor.slice(valor.indexOf(',') + 1), 'base64');
  return datos.subarray(0, 8).equals(BYTES_PNG) ? valor : helpers.error('any.invalid');
}
const firma = Joi.object({
  imagen: Joi.string().max(300000).pattern(FIRMA_PNG).custom(esPng).required(),
  nombre: Joi.string().trim().min(2).max(150).required()
});
```

En `gestiones.create`, después de `venta: ventas.venta   // …`, agrega la clave (no obligatoria):

```js
    firma:                firma    // presencial en Prenecesidad: la exige el controlador (reglasCanal)
```

Recuerda la coma en la línea anterior.

- [ ] **Step 6: Verificar que pasan**

Run: `npx jest tests/gestionesFirma.models.test.js tests/gestionesFirma.validation.test.js tests/gestiones.routes.test.js tests/validacionesFecha.test.js tests/salasVelacion.models.test.js`
Expected: PASS en todas.

- [ ] **Step 7: Commit**

```bash
git add src/sv/migrations/031_gestiones_firmas.sql src/sv/models/GestionFirma.js src/sv/models/Gestion.js src/sv/models/index.js src/sv/validations/crm.validation.js tests/gestionesFirma.models.test.js tests/gestionesFirma.validation.test.js
git commit -m "feat(sv): tabla, modelo y validación de la firma del cliente en la gestión presencial

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 2: Backend — `reglasCanal` y la firma obligatoria al registrar

Worktree del backend.

**Files:**
- Modify: `src/sv/services/gestiones.service.js` (constante y función al final, `module.exports`)
- Modify: `src/sv/controllers/gestiones.controller.js` (`create`)
- Test: `tests/gestiones.service.test.js`, `tests/gestiones.routes.test.js`, `tests/validacionesFecha.test.js`

**Interfaces:**
- Consumes (Task 1): `firma` validada en `req.body`.
- Produces:
  - `gestiones.reglasCanal(canal: string, areaId: number) → Promise<{ permitido: boolean, exigeFirma: boolean }>`.
  - `canalPermitido` deja de existir.
  - `create` llama `gestiones.crear(payload, usrId)`: el `payload` lleva `firma` solo cuando `exigeFirma`.

- [ ] **Step 1: Pruebas del servicio que fallan**

En `tests/gestiones.service.test.js`:
- La línea del require del servicio pasa a ser:

```js
const { crear, reglasCanal } = require('../src/sv/services/gestiones.service');
```

- Reemplaza el `describe('gestiones.service.canalPermitido', …)` completo por:

```js
describe('gestiones.service.reglasCanal', () => {
  test.each(['llamada', 'correo'])('%s vale en cualquier área, sin firma y sin consultar', async (canal) => {
    expect(await reglasCanal(canal, 2)).toEqual({ permitido: true, exigeFirma: false });
    expect(SvArea.findByPk).not.toHaveBeenCalled();
  });

  test('whatsapp vale en Prenecesidad', async () => {
    SvArea.findByPk.mockResolvedValue({ area_codigo: 'PRENEC' });
    expect(await reglasCanal('whatsapp', 1)).toEqual({ permitido: true, exigeFirma: false });
    expect(SvArea.findByPk).toHaveBeenCalledWith(1, { attributes: ['area_codigo'] });
  });

  test('whatsapp no vale en otra área ni en un área que no existe', async () => {
    SvArea.findByPk.mockResolvedValue({ area_codigo: 'PREV-EMP' });
    expect(await reglasCanal('whatsapp', 2)).toEqual({ permitido: false, exigeFirma: false });
    SvArea.findByPk.mockResolvedValue(null);
    expect(await reglasCanal('whatsapp', 99)).toEqual({ permitido: false, exigeFirma: false });
  });

  test('presencial en Prenecesidad exige firma', async () => {
    SvArea.findByPk.mockResolvedValue({ area_codigo: 'PRENEC' });
    expect(await reglasCanal('presencial', 1)).toEqual({ permitido: true, exigeFirma: true });
    expect(SvArea.findByPk).toHaveBeenCalledWith(1, { attributes: ['area_codigo'] });
  });

  test('presencial en otra área o en un área que no existe no exige firma', async () => {
    SvArea.findByPk.mockResolvedValue({ area_codigo: 'PREV-EMP' });
    expect(await reglasCanal('presencial', 2)).toEqual({ permitido: true, exigeFirma: false });
    SvArea.findByPk.mockResolvedValue(null);
    expect(await reglasCanal('presencial', 99)).toEqual({ permitido: true, exigeFirma: false });
  });
});
```

- [ ] **Step 2: Pruebas de la ruta que fallan**

En `tests/gestiones.routes.test.js`:
- El mock del servicio pasa a ser:

```js
jest.mock('../src/sv/services/gestiones.service', () => ({
  crear: jest.fn(), historial: jest.fn(), resumenDia: jest.fn(), reglasCanal: jest.fn(), firmaDe: jest.fn()
}));
```

- En el `beforeEach`, la línea `gestiones.canalPermitido.mockResolvedValue(true);` pasa a ser:

```js
  gestiones.reglasCanal.mockResolvedValue({ permitido: true, exigeFirma: false });
```

- En `describe('POST /api/sv/gestiones — canal WhatsApp', …)`:
  - `expect(gestiones.canalPermitido).toHaveBeenCalledWith('whatsapp', 1);` → `expect(gestiones.reglasCanal).toHaveBeenCalledWith('whatsapp', 1);`
  - `gestiones.canalPermitido.mockResolvedValue(false);` → `gestiones.reglasCanal.mockResolvedValue({ permitido: false, exigeFirma: false });`
  - `expect(gestiones.canalPermitido).not.toHaveBeenCalled();` → `expect(gestiones.reglasCanal).not.toHaveBeenCalled();`
  - `expect(gestiones.canalPermitido).toHaveBeenCalledWith('llamada', 1);` → `expect(gestiones.reglasCanal).toHaveBeenCalledWith('llamada', 1);`
- Después de `const GESTION = …` agrega:

```js
const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const FIRMA = { imagen: `data:image/png;base64,${PNG_1X1}`, nombre: 'Marta Gómez' };
const PRESENCIAL = { ...GESTION, gest_canal: 'presencial' };
```

- Al final del archivo agrega:

```js
describe('POST /api/sv/gestiones — firma de la visita presencial', () => {
  test('presencial que exige firma y no la trae → 422 con su mensaje y no registra', async () => {
    gestiones.reglasCanal.mockResolvedValue({ permitido: true, exigeFirma: true });
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send(PRESENCIAL);
    expect(r.status).toBe(422);
    expect(r.body).toEqual({
      success: false, error: 'VALIDATION_ERROR', message: 'La gestión presencial en Prenecesidad requiere la firma del cliente'
    });
    expect(gestiones.reglasCanal).toHaveBeenCalledWith('presencial', 1);
    expect(gestiones.crear).not.toHaveBeenCalled();
  });

  test('presencial que exige firma y la trae → 201 y el servicio recibe la firma', async () => {
    gestiones.reglasCanal.mockResolvedValue({ permitido: true, exigeFirma: true });
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send({ ...PRESENCIAL, firma: FIRMA });
    expect(r.status).toBe(201);
    expect(gestiones.crear).toHaveBeenCalledWith(expect.objectContaining({ gest_canal: 'presencial', firma: FIRMA }), 10);
  });

  test('una firma donde no se exige no llega al servicio', async () => {
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send({ ...GESTION, firma: FIRMA });
    expect(r.status).toBe(201);
    expect(gestiones.crear.mock.calls[0][0]).not.toHaveProperty('firma');
  });

  test('una imagen que no es PNG → 422 Datos inválidos sin consultar el prospecto', async () => {
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones')
      .send({ ...PRESENCIAL, firma: { imagen: 'data:image/png;base64,R0lGODlhAQABAAAAACw=', nombre: 'Marta' } });
    expect(r.status).toBe(422);
    expect(r.body.message).toBe('Datos inválidos');
    expect(prospectos.obtenerAlcance).not.toHaveBeenCalled();
    expect(gestiones.crear).not.toHaveBeenCalled();
  });

  test('fuera de alcance → 403 antes de mirar el canal y la firma', async () => {
    const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send({ ...PRESENCIAL, gest_prosp_id: 101 });
    expect(r.status).toBe(403);
    expect(gestiones.reglasCanal).not.toHaveBeenCalled();
    expect(gestiones.crear).not.toHaveBeenCalled();
  });
});
```

En `tests/validacionesFecha.test.js`, el mock del servicio de gestiones pasa a ser:

```js
jest.mock('../src/sv/services/gestiones.service', () => ({
  crear: jest.fn(), historial: jest.fn(), resumenDia: jest.fn(),
  reglasCanal: jest.fn().mockResolvedValue({ permitido: true, exigeFirma: false })
}));
```

Busca que no quede ninguna otra referencia: `grep -rn "canalPermitido" src tests` no debe imprimir nada al terminar la tarea.

- [ ] **Step 3: Verificar que fallan**

Run: `npx jest tests/gestiones.service.test.js tests/gestiones.routes.test.js tests/validacionesFecha.test.js`
Expected: FAIL.
- `reglasCanal is not a function` en el servicio.
- La ruta responde 500, porque el controlador sigue llamando `canalPermitido`, que el mock ya no trae.

- [ ] **Step 4: Implementar**

En `src/sv/services/gestiones.service.js`, reemplaza el bloque desde `const CANAL_WHATSAPP = 'whatsapp';` hasta el final por:

```js
const CANAL_WHATSAPP = 'whatsapp';
const CANAL_PRESENCIAL = 'presencial';

// Reglas por canal en el área del prospecto (spec 2026-11-30):
//  - WhatsApp solo vale en Prenecesidad.
//  - Presencial en Prenecesidad exige la firma del cliente como constancia de la visita.
// Los demás canales valen en todas las áreas y no consultan nada.
async function reglasCanal(canal, areaId) {
  if (canal !== CANAL_WHATSAPP && canal !== CANAL_PRESENCIAL) return { permitido: true, exigeFirma: false };
  const area = await SvArea.findByPk(areaId, { attributes: ['area_codigo'] });
  const esPrenec = area?.area_codigo === AREAS.PRENEC;
  if (canal === CANAL_WHATSAPP) return { permitido: esPrenec, exigeFirma: false };
  return { permitido: true, exigeFirma: esPrenec };
}

module.exports = { crear, historial, resumenDia, reglasCanal };
```

En `src/sv/controllers/gestiones.controller.js`, `create` pasa a ser:

```js
async function create(req, res, next) {
  try {
    // Registrar una venta exige el alcance de ventas: el director y el gerente, solo en sus áreas.
    const alcance = req.body.venta ? fueraDeAlcanceVentas : fueraDeAlcance;
    const p = await prospectoVisible(req, res, req.body.gest_prosp_id, alcance);
    if (!p) return;
    // Las reglas del canal se miran después del alcance, para no revelar el área de un prospecto ajeno.
    const reglas = await gestiones.reglasCanal(req.body.gest_canal, p.prosp_area_id);
    if (!reglas.permitido) {
      return fail(res, 422, ERROR_CODES.VALIDATION_ERROR, 'El canal WhatsApp solo está disponible en Prenecesidad');
    }
    const { firma, ...sinFirma } = req.body;
    if (reglas.exigeFirma && !firma) {
      return fail(res, 422, ERROR_CODES.VALIDATION_ERROR, 'La gestión presencial en Prenecesidad requiere la firma del cliente');
    }
    // Una firma donde no se pide no se guarda.
    const g = await gestiones.crear(reglas.exigeFirma ? req.body : sinFirma, req.user.usr_id);
    return created(res, g);
  } catch (e) {
    return next(e);
  }
}
```

- [ ] **Step 5: Verificar que pasan**

Run: `npx jest tests/gestiones.service.test.js tests/gestiones.routes.test.js tests/validacionesFecha.test.js tests/gestionesCitaPap.test.js tests/gestionesFirmaHoy.test.js tests/gestionesHomenaje.service.test.js tests/gestionesVenta.service.test.js tests/salas.service.test.js`
Expected: PASS en todas.

Run: `grep -rn "canalPermitido" src tests`
Expected: sin salida.

- [ ] **Step 6: Commit**

```bash
git add src/sv/services/gestiones.service.js src/sv/controllers/gestiones.controller.js tests/gestiones.service.test.js tests/gestiones.routes.test.js tests/validacionesFecha.test.js
git commit -m "feat(sv): la gestión presencial en Prenecesidad exige la firma del cliente

reglasCanal reemplaza a canalPermitido: dice si el canal vale en el área del
prospecto y si exige firma. Una firma donde no se pide no se guarda.

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 3: Backend — guardar, listar y leer la firma

Worktree del backend.

**Files:**
- Modify: `src/sv/services/gestiones.service.js` (imports, `crear`, `historial`, `firmaDe` nueva, `module.exports`)
- Modify: `src/sv/controllers/gestiones.controller.js` (handler `firma`, `module.exports`)
- Modify: `src/sv/routes/gestiones.routes.js`
- Test: `tests/gestiones.service.test.js`, `tests/gestiones.routes.test.js`

**Interfaces:**
- Consumes:
  - Task 1: el modelo `SvGestionFirma`.
  - Task 2: `create` pasa `firma` en el payload solo cuando la exige.
  - Task 2: `tests/gestiones.routes.test.js` ya tiene las constantes `PNG_1X1`, `FIRMA` (`{ imagen, nombre: 'Marta Gómez' }`) y `PRESENCIAL`, y el mock del servicio ya trae `reglasCanal` y `firmaDe`.
- Produces:
  - `gestiones.crear` guarda `payload.firma` en la misma transacción.
  - `gestiones.historial` trae `firma: { gf_nombre, gf_created_at } | null` en cada gestión.
  - `gestiones.firmaDe(gestId: number) → Promise<null | { gest_prosp_id: number, firma: null | { nombre: string, fecha: 'YYYY-MM-DD HH:mm', imagen: string } }>`.
  - La ruta `GET /api/sv/gestiones/:id/firma` responde `{ success: true, data: { nombre, fecha, imagen } }`.

- [ ] **Step 1: Pruebas del servicio que fallan**

En `tests/gestiones.service.test.js`:
- En el mock de modelos:
  - `SvGestion` pasa a ser `{ create: jest.fn(), findByPk: jest.fn(), findAndCountAll: jest.fn() }`;
  - agrega `SvGestionFirma: { create: jest.fn(), findByPk: jest.fn() },`.
- En el `beforeEach`, después de `SvGestion.findByPk.mockResolvedValue(…)`, agrega `SvGestionFirma.create.mockResolvedValue({});`. `jest.clearAllMocks()` no borra implementaciones: sin esta línea, un rechazo de una prueba quedaría para las siguientes.
- Las líneas de require pasan a ser:

```js
const { sequelize, SvGestion, SvArea, SvGestionFirma } = require('../src/sv/models');
const { crear, historial, reglasCanal, firmaDe } = require('../src/sv/services/gestiones.service');
```

- Al final del archivo agrega:

```js
const FIRMA = { imagen: 'data:image/png;base64,iVBORw0KGgo=', nombre: 'Marta Gómez' };

describe('gestiones.service.crear con firma', () => {
  test('guarda la firma con la misma transacción de la gestión', async () => {
    const t = await sequelize.transaction();
    await crear({ gest_prosp_id: 5, gest_canal: 'presencial', firma: FIRMA }, 7);
    expect(SvGestionFirma.create).toHaveBeenCalledWith(
      { gf_gest_id: 1, gf_imagen: FIRMA.imagen, gf_nombre: 'Marta Gómez' }, { transaction: t }
    );
    expect(t.commit).toHaveBeenCalled();
  });

  test('sin firma no crea ninguna', async () => {
    await crear({ gest_prosp_id: 5, gest_canal: 'llamada' }, 7);
    expect(SvGestionFirma.create).not.toHaveBeenCalled();
  });

  test('si la firma falla se deshace todo y el error sube', async () => {
    const t = await sequelize.transaction();
    SvGestionFirma.create.mockRejectedValue(new Error('falló la firma'));
    await expect(crear({ gest_prosp_id: 5, gest_canal: 'presencial', firma: FIRMA }, 7)).rejects.toThrow('falló la firma');
    expect(t.rollback).toHaveBeenCalled();
    expect(t.commit).not.toHaveBeenCalled();
  });
});

describe('gestiones.service.historial', () => {
  test('incluye la firma con nombre y fecha, sin la imagen', async () => {
    SvGestion.findAndCountAll.mockResolvedValue({ rows: [], count: 0 });
    await historial(5);
    const { include } = SvGestion.findAndCountAll.mock.calls[0][0];
    expect(include).toContainEqual({ model: SvGestionFirma, as: 'firma', attributes: ['gf_nombre', 'gf_created_at'] });
  });
});

describe('gestiones.service.firmaDe', () => {
  test('gestión que no existe → null, sin buscar la firma', async () => {
    SvGestion.findByPk.mockResolvedValue(null);
    expect(await firmaDe(99)).toBeNull();
    expect(SvGestionFirma.findByPk).not.toHaveBeenCalled();
  });

  test('gestión sin firma → firma null con el prospecto', async () => {
    SvGestion.findByPk.mockResolvedValue({ gest_id: 9, gest_prosp_id: 100 });
    SvGestionFirma.findByPk.mockResolvedValue(null);
    expect(await firmaDe(9)).toEqual({ gest_prosp_id: 100, firma: null });
  });

  test('con firma → nombre, fecha como texto e imagen', async () => {
    SvGestion.findByPk.mockResolvedValue({ gest_id: 9, gest_prosp_id: 100 });
    SvGestionFirma.findByPk.mockResolvedValue({ gf_nombre: 'Marta Gómez', gf_imagen: FIRMA.imagen, fecha: '2026-11-30 10:15' });
    expect(await firmaDe(9)).toEqual({
      gest_prosp_id: 100, firma: { nombre: 'Marta Gómez', fecha: '2026-11-30 10:15', imagen: FIRMA.imagen }
    });
    expect(SvGestion.findByPk).toHaveBeenCalledWith(9, { attributes: ['gest_id', 'gest_prosp_id'] });
    const [id, opts] = SvGestionFirma.findByPk.mock.calls[0];
    expect(id).toBe(9);
    expect(opts.raw).toBe(true);
    expect(JSON.stringify(opts.attributes)).toMatch(/DATE_FORMAT.*gf_created_at.*%Y-%m-%d %H:%i/);
  });
});
```

- [ ] **Step 2: Pruebas de la ruta que fallan**

En `tests/gestiones.routes.test.js`, al final del archivo agrega:

```js
describe('GET /api/sv/gestiones/:id/firma', () => {
  const NO_ENCONTRADA = { success: false, error: 'NOT_FOUND', message: 'Firma no encontrada' };

  test('id no numérico → 404 sin consultar', async () => {
    const r = await request(await app(ASESOR)).get('/api/sv/gestiones/abc/firma');
    expect(r.status).toBe(404);
    expect(r.body).toEqual(NO_ENCONTRADA);
    expect(gestiones.firmaDe).not.toHaveBeenCalled();
  });

  test('gestión que no existe → 404', async () => {
    gestiones.firmaDe.mockResolvedValue(null);
    const r = await request(await app(ASESOR)).get('/api/sv/gestiones/5/firma');
    expect(r.status).toBe(404);
    expect(r.body).toEqual(NO_ENCONTRADA);
    expect(gestiones.firmaDe).toHaveBeenCalledWith(5);
  });

  test('gestión de un prospecto fuera de alcance → 403 sin la imagen', async () => {
    gestiones.firmaDe.mockResolvedValue({ gest_prosp_id: 101, firma: { nombre: 'Marta Gómez', fecha: '2026-11-30 10:15', imagen: FIRMA.imagen } });
    const r = await request(await app(ASESOR)).get('/api/sv/gestiones/5/firma');
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: 'Fuera de tu alcance' });
  });

  test('gestión sin firma → 404', async () => {
    gestiones.firmaDe.mockResolvedValue({ gest_prosp_id: 100, firma: null });
    const r = await request(await app(ASESOR)).get('/api/sv/gestiones/5/firma');
    expect(r.status).toBe(404);
    expect(r.body).toEqual(NO_ENCONTRADA);
  });

  test('con firma → 200 con nombre, fecha e imagen', async () => {
    const firma = { nombre: 'Marta Gómez', fecha: '2026-11-30 10:15', imagen: FIRMA.imagen };
    gestiones.firmaDe.mockResolvedValue({ gest_prosp_id: 100, firma });
    const r = await request(await app(ASESOR)).get('/api/sv/gestiones/5/firma');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: firma });
  });

  test('un error del servicio llega al manejador de errores', async () => {
    gestiones.firmaDe.mockRejectedValue(new Error('db caída'));
    const r = await request(await app(ASESOR)).get('/api/sv/gestiones/5/firma');
    expect(r.status).toBe(500);
  });
});
```

- [ ] **Step 3: Verificar que fallan**

Run: `npx jest tests/gestiones.service.test.js tests/gestiones.routes.test.js`
Expected: FAIL.
- `historial` sin la firma en el `include`.
- `firmaDe is not a function`.
- La ruta responde 404 de Express para `/5/firma` (cuerpo distinto) y no llama `firmaDe`.

- [ ] **Step 4: Implementar el servicio**

En `src/sv/services/gestiones.service.js`:
- El require de modelos pasa a ser:

```js
const {
  sequelize, SvGestion, SvProspecto, SvResultado, SvEstado, SvUsuario, SvArea, SvGestionFirma
} = require('../models');
```

- En `crear`, justo después del `}, { transaction: t });` que cierra `SvGestion.create(...)`, agrega:

```js

    // Firma del cliente (visita presencial): misma transacción que la gestión; si falla, no queda ninguna.
    if (payload.firma) {
      await SvGestionFirma.create({
        gf_gest_id: gest.gest_id,
        gf_imagen:  payload.firma.imagen,
        gf_nombre:  payload.firma.nombre
      }, { transaction: t });
    }
```

- En `historial`, el `include` pasa a ser:

```js
    include: [
      { model: SvResultado, as: 'resultado' },
      { model: SvEstado,    as: 'estadoNuevo' },
      { model: SvUsuario,   as: 'asesor', attributes: ['usr_id', 'usr_nombre', 'usr_apellido'] },
      // Solo quién firmó y cuándo: la imagen se pide aparte (firmaDe).
      { model: SvGestionFirma, as: 'firma', attributes: ['gf_nombre', 'gf_created_at'] }
    ],
```

- Antes de `const CANAL_WHATSAPP` agrega:

```js
// Firma de una gestión, para mostrarla. null si la gestión no existe. La fecha sale como
// texto desde MySQL (hora de Bogotá de la sesión): un Date se correría al serializarse.
async function firmaDe(gestId) {
  const gest = await SvGestion.findByPk(gestId, { attributes: ['gest_id', 'gest_prosp_id'] });
  if (!gest) return null;
  const f = await SvGestionFirma.findByPk(gestId, {
    attributes: ['gf_nombre', 'gf_imagen', [fn('DATE_FORMAT', col('gf_created_at'), '%Y-%m-%d %H:%i'), 'fecha']],
    raw: true
  });
  return {
    gest_prosp_id: gest.gest_prosp_id,
    firma: f ? { nombre: f.gf_nombre, fecha: f.fecha, imagen: f.gf_imagen } : null
  };
}

```

- `module.exports = { crear, historial, resumenDia, reglasCanal, firmaDe };`

- [ ] **Step 5: Implementar el controlador y la ruta**

En `src/sv/controllers/gestiones.controller.js`, antes de `module.exports` agrega:

```js
function idGestion(req) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Firma de una gestión presencial. Mismo alcance que el historial: quien ve el
// historial del cliente ve sus firmas. La imagen solo sale después de ese control.
async function firma(req, res, next) {
  try {
    const id = idGestion(req);
    const r = id && await gestiones.firmaDe(id);
    if (!r) return fail(res, 404, ERROR_CODES.NOT_FOUND, 'Firma no encontrada');
    if (!(await prospectoVisible(req, res, r.gest_prosp_id))) return;
    if (!r.firma) return fail(res, 404, ERROR_CODES.NOT_FOUND, 'Firma no encontrada');
    return ok(res, r.firma);
  } catch (e) {
    return next(e);
  }
}
```

- `module.exports = { create, list, resumenDia, firma };`

En `src/sv/routes/gestiones.routes.js`, después de la línea de `/resumen-dia` agrega:

```js
router.get ('/:id/firma',   ctrl.firma);
```

- [ ] **Step 6: Verificar que pasan**

Run: `npx jest tests/gestiones.service.test.js tests/gestiones.routes.test.js tests/validacionesFecha.test.js tests/gestionesFirma.models.test.js tests/gestionesFirma.validation.test.js tests/gestionesCitaPap.test.js tests/gestionesFirmaHoy.test.js tests/gestionesHomenaje.service.test.js tests/gestionesVenta.service.test.js tests/salas.service.test.js`
Expected: PASS en todas.

Run una vez la suite completa: `npx jest 2>&1 | grep -E "^(FAIL|Tests:|Test Suites:)" | sort | uniq`
Expected: solo las suites de base o intermitentes de las Global Constraints.

- [ ] **Step 7: Commit**

```bash
git add src/sv/services/gestiones.service.js src/sv/controllers/gestiones.controller.js src/sv/routes/gestiones.routes.js tests/gestiones.service.test.js tests/gestiones.routes.test.js
git commit -m "feat(sv): la firma se guarda con la gestión y se consulta con GET /gestiones/:id/firma

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 4: GenFlow — lienzo de firma `FirmaCanvas.vue`

Worktree del frontend.

**Files:**
- Create: `src/components/common/FirmaCanvas.vue`
- Test: `src/components/common/__tests__/FirmaCanvas.spec.js`

**Interfaces:**
- Produces: el componente `FirmaCanvas`:
  - props `modelValue: String` (default `''`) y `alto: Number` (default 180);
  - emite `update:modelValue` con el PNG (data URL) al soltar cada trazo, o `''` al limpiar;
  - `data-testid`: `firme-aqui`, `firma-registrada` y `limpiar-firma`.

- [ ] **Step 1: Pruebas que fallan**

Create `src/components/common/__tests__/FirmaCanvas.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import FirmaCanvas from '@/components/common/FirmaCanvas.vue';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const original = {
  getContext: HTMLCanvasElement.prototype.getContext,
  toDataURL: HTMLCanvasElement.prototype.toDataURL
};
let ctx;

beforeEach(() => {
  ctx = { fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() };
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx);
  HTMLCanvasElement.prototype.toDataURL = vi.fn(() => PNG);
});
afterEach(() => { Object.assign(HTMLCanvasElement.prototype, original); });

async function trazo(w) {
  const c = w.find('canvas');
  await c.trigger('pointerdown', { clientX: 10, clientY: 10, pointerId: 1 });
  await c.trigger('pointermove', { clientX: 40, clientY: 30, pointerId: 1 });
  await c.trigger('pointerup', { pointerId: 1 });
}

describe('FirmaCanvas', () => {
  it('vacío dice Firme aquí, sin Firma registrada ni Limpiar', () => {
    const w = mount(FirmaCanvas);
    expect(w.find('[data-testid="firme-aqui"]').text()).toBe('✍️ Firme aquí');
    expect(w.find('[data-testid="firma-registrada"]').exists()).toBe(false);
    expect(w.find('[data-testid="limpiar-firma"]').exists()).toBe(false);
  });

  it('un trazo dibuja y emite el PNG al soltar', async () => {
    const w = mount(FirmaCanvas);
    await trazo(w);
    expect(ctx.lineTo).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();
    expect(HTMLCanvasElement.prototype.toDataURL).toHaveBeenCalledWith('image/png');
    expect(w.emitted('update:modelValue').at(-1)).toEqual([PNG]);
  });

  it('mover sin apoyar no dibuja ni emite', async () => {
    const w = mount(FirmaCanvas);
    await w.find('canvas').trigger('pointermove', { clientX: 40, clientY: 30, pointerId: 1 });
    await w.find('canvas').trigger('pointerup', { pointerId: 1 });
    expect(ctx.lineTo).not.toHaveBeenCalled();
    expect(w.emitted('update:modelValue')).toBeUndefined();
  });

  it('con firma muestra Firma registrada, y Limpiar borra el lienzo y emite vacío', async () => {
    const w = mount(FirmaCanvas, { props: { modelValue: PNG } });
    expect(w.find('[data-testid="firma-registrada"]').text()).toBe('✓ Firma registrada');
    expect(w.find('[data-testid="firme-aqui"]').exists()).toBe(false);
    ctx.fillRect.mockClear();
    await w.find('[data-testid="limpiar-firma"]').trigger('click');
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 600, 200);
    expect(w.emitted('update:modelValue').at(-1)).toEqual(['']);
  });

  it('si el padre pone el valor en vacío, el lienzo se borra', async () => {
    const w = mount(FirmaCanvas, { props: { modelValue: PNG } });
    ctx.fillRect.mockClear();
    await w.setProps({ modelValue: '' });
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 600, 200);
  });

  it('el lienzo tiene 600 × 200, la etiqueta accesible y no deja mover la página', () => {
    const w = mount(FirmaCanvas, { props: { alto: 160 } });
    const c = w.find('canvas');
    expect(c.attributes('width')).toBe('600');
    expect(c.attributes('height')).toBe('200');
    expect(c.attributes('aria-label')).toBe('Recuadro para la firma del cliente');
    expect(c.attributes('style')).toMatch(/touch-action:\s*none/);
    expect(c.attributes('style')).toMatch(/height:\s*160px/);
  });
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `npx vitest run src/components/common/__tests__/FirmaCanvas.spec.js`
Expected: FAIL, porque no encuentra el componente.

- [ ] **Step 3: Implementar**

Create `src/components/common/FirmaCanvas.vue`:

```vue
<script setup>
/**
 * FirmaCanvas.vue — recuadro para que el cliente firme con el dedo, un lápiz o el mouse
 * (spec 2026-11-30, bloque 4). Entrega la firma como PNG (data URL) por v-model al
 * soltar cada trazo; '' si está vacío. La resolución interna es fija (600 × 200) para
 * que el PNG sea pequeño sin importar el tamaño de la pantalla.
 */
import { ref, watch, onMounted } from 'vue';

const props = defineProps({
  modelValue: { type: String, default: '' },
  alto: { type: Number, default: 180 }
});
const emit = defineEmits(['update:modelValue']);

const ANCHO_INTERNO = 600;
const ALTO_INTERNO = 200;

const lienzo = ref(null);
let ctx = null;
let dibujando = false;

function borrar() {
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ANCHO_INTERNO, ALTO_INTERNO);
}

function preparar() {
  ctx = lienzo.value?.getContext('2d') || null;
  if (!ctx) return;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  borrar();
}

// De la posición en pantalla a la resolución interna del lienzo.
function punto(e) {
  const r = lienzo.value.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / (r.width || ANCHO_INTERNO)) * ANCHO_INTERNO,
    y: ((e.clientY - r.top) / (r.height || ALTO_INTERNO)) * ALTO_INTERNO
  };
}

function empezar(e) {
  if (!ctx) return;
  dibujando = true;
  try { lienzo.value.setPointerCapture(e.pointerId); } catch { /* sin captura, el trazo sigue igual */ }
  const { x, y } = punto(e);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 0.1, y + 0.1); // un toque deja un punto
  ctx.stroke();
}

function mover(e) {
  if (!dibujando) return;
  const { x, y } = punto(e);
  ctx.lineTo(x, y);
  ctx.stroke();
}

function terminar() {
  if (!dibujando) return;
  dibujando = false;
  emit('update:modelValue', lienzo.value.toDataURL('image/png'));
}

function limpiar() {
  borrar();
  emit('update:modelValue', '');
}

watch(() => props.modelValue, (valor) => { if (!valor) borrar(); });
onMounted(preparar);
</script>

<template>
  <div>
    <div class="flex items-center justify-between min-h-[1.25rem] mb-1">
      <span v-if="modelValue" data-testid="firma-registrada" class="text-xs font-semibold text-sage">✓ Firma registrada</span>
      <button v-if="modelValue" type="button" data-testid="limpiar-firma"
              class="text-xs text-danger hover:underline" @click="limpiar">Limpiar</button>
    </div>
    <div class="relative rounded-sv border-2 overflow-hidden"
         :class="modelValue ? 'border-sage' : 'border-dashed border-text3/40'">
      <canvas ref="lienzo" :width="ANCHO_INTERNO" :height="ALTO_INTERNO"
              aria-label="Recuadro para la firma del cliente"
              class="block w-full bg-white cursor-crosshair"
              :style="{ height: `${alto}px`, touchAction: 'none' }"
              @pointerdown.prevent="empezar" @pointermove.prevent="mover"
              @pointerup="terminar" @pointerleave="terminar" @pointercancel="terminar" />
      <div v-if="!modelValue" data-testid="firme-aqui"
           class="absolute inset-0 flex items-center justify-center pointer-events-none text-sm text-text3 select-none">✍️ Firme aquí</div>
    </div>
  </div>
</template>
```

- [ ] **Step 4: Verificar que pasan**

Run: `npx vitest run src/components/common/__tests__/FirmaCanvas.spec.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/common/FirmaCanvas.vue src/components/common/__tests__/FirmaCanvas.spec.js
git commit -m "feat(prenec): recuadro de firma para el cliente con dedo, lápiz o mouse

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 5: GenFlow — sección "Firma del cliente" en Registrar gestión

Worktree del frontend.

**Files:**
- Modify: `src/composables/useTelefono.js` (`return` final: exportar `capitalizar`)
- Modify: `src/components/crm/RegistrarGestion.vue`:
  - imports en las líneas 13-32;
  - después de `opcCanales`, alrededor de la línea 195;
  - `inicializar` en la línea 197;
  - `submit` en la línea 258;
  - template después de `BaseTextarea` del comentario, alrededor de la línea 367.
- Test: `src/components/crm/__tests__/RegistrarGestion.firma.spec.js` (nuevo)

**Interfaces:**
- Consumes (Task 4): `FirmaCanvas` (`v-model` con el PNG).
- Produces: con canal Presencial y un cliente de Prenecesidad, la gestión que se envía con `gestiones.registrar(gestion)` lleva `firma: { imagen, nombre }`. El backend (Tasks 1-3) la exige y la guarda.

- [ ] **Step 1: Pruebas que fallan**

Create `src/components/crm/__tests__/RegistrarGestion.firma.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { registrarVisita: vi.fn() } }));
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { actualizarProductos: vi.fn() } }));

import { useConfigStore } from '@/stores/useConfigStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useGestionesStore } from '@/stores/useGestionesStore';
import { useToastStore } from '@/stores/useToastStore';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const AREAS = [{ area_id: 1, area_codigo: 'PRENEC' }, { area_id: 2, area_codigo: 'PREV-EMP' }];
const FirmaStub = { name: 'FirmaCanvasStub', props: ['modelValue'], emits: ['update:modelValue'], template: '<div data-testid="firma-stub" />' };
const prospecto = (areaId) => ({
  prosp_id: 900, prosp_area_id: areaId, prosp_grupo_id: 1,
  persona: { persona_nombre: 'MARTA GOMEZ', persona_telefono_principal: '3001234567' }, productos: []
});

let pinia;
async function abrir(areaId = 1, extra = {}) {
  pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).usuario = { usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS', areas_accesibles: AREAS };
  useConfigStore(pinia).actual = {
    productos: [], estados: [],
    resultados: [{ resultado_id: 3, resultado_grupo_id: 1, resultado_activo: 1, resultado_orden: 1, resultado_nombre: 'Interesado', resultado_requiere_fecha: 0 }]
  };
  const w = mount(RegistrarGestion, {
    props: { open: false, prospecto: prospecto(areaId), ...extra },
    global: { plugins: [pinia], stubs: { teleport: true, FirmaCanvas: FirmaStub } }
  });
  await w.setProps({ open: true });
  return w;
}
const selectCanal = (w) => w.findAll('select')[0];
const firmar = (w, valor = PNG) => w.findComponent({ name: 'FirmaCanvasStub' }).vm.$emit('update:modelValue', valor);
const nombre = (w) => w.find('[data-testid="seccion-firma"] input');
async function registrar(w) {
  await w.findAll('select')[1].setValue('3');
  await w.findAll('button').find((b) => b.text().trim() === 'Registrar').trigger('click');
  await flushPromises();
}

describe('RegistrarGestion: firma del cliente en la visita presencial', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 30, 10, 0, 0)); });
  afterEach(() => { vi.useRealTimers(); });

  it('con Presencial y un cliente de Prenecesidad muestra la constancia y el nombre del cliente', async () => {
    const w = await abrir(1);
    expect(w.find('[data-testid="seccion-firma"]').exists()).toBe(false);
    await selectCanal(w).setValue('presencial');
    expect(w.find('[data-testid="seccion-firma"]').text()).toContain('✍️ Firma del cliente');
    expect(w.find('[data-testid="texto-constancia"]').text()).toBe(
      'Firmo como constancia de que Carmen Contreras de Los Olivos me visitó hoy, 30 de noviembre de 2026. Esta firma se guarda solo como constancia de la visita.'
    );
    expect(w.findComponent({ name: 'FirmaCanvasStub' }).props('modelValue')).toBe('');
    expect(nombre(w).element.value).toBe('Marta Gomez');
  });

  it('no se pide con Llamada, ni en otra área, ni en el modo sala', async () => {
    const w1 = await abrir(1);
    await selectCanal(w1).setValue('llamada');
    expect(w1.find('[data-testid="seccion-firma"]').exists()).toBe(false);
    const w2 = await abrir(2);
    await selectCanal(w2).setValue('presencial');
    expect(w2.find('[data-testid="seccion-firma"]').exists()).toBe(false);
    const w3 = await abrir(1, { homenajeSalaId: 55 });
    expect(w3.find('[data-testid="seccion-firma"]').exists()).toBe(false);
  });

  it('sin firma avisa y no registra', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    await registrar(w);
    expect(useToastStore(pinia).warning).toHaveBeenCalledWith('Falta la firma del cliente');
    expect(useGestionesStore(pinia).registrar).not.toHaveBeenCalled();
  });

  it('sin nombre de quien firma avisa y no registra', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await nombre(w).setValue('  ');
    await registrar(w);
    expect(useToastStore(pinia).warning).toHaveBeenCalledWith('Escribe el nombre de quien firma');
    expect(useGestionesStore(pinia).registrar).not.toHaveBeenCalled();
  });

  it('con firma registra la gestión con la firma y el nombre recortado', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await nombre(w).setValue('  Luis Gómez ');
    await registrar(w);
    expect(useGestionesStore(pinia).registrar).toHaveBeenCalledWith(expect.objectContaining({
      gest_prosp_id: 900, gest_canal: 'presencial', firma: { imagen: PNG, nombre: 'Luis Gómez' }
    }));
  });

  it('si después de firmar cambia a Llamada, no envía la firma', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await selectCanal(w).setValue('llamada');
    await registrar(w);
    const enviada = useGestionesStore(pinia).registrar.mock.calls[0][0];
    expect(enviada.gest_canal).toBe('llamada');
    expect(enviada).not.toHaveProperty('firma');
  });

  it('al volver a abrir la ventana la firma queda vacía y el nombre vuelve al del cliente', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await nombre(w).setValue('Otra persona');
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await selectCanal(w).setValue('presencial');
    expect(w.findComponent({ name: 'FirmaCanvasStub' }).props('modelValue')).toBe('');
    expect(nombre(w).element.value).toBe('Marta Gomez');
  });
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `npx vitest run src/components/crm/__tests__/RegistrarGestion.firma.spec.js`
Expected: FAIL, porque la sección `seccion-firma` no existe.

- [ ] **Step 3: Implementar**

`src/composables/useTelefono.js`: el `return` final pasa a ser:

```js
  return { normalizar, esValido, formato, linkTel, waLink, saludoWhatsapp, primerNombre, capitalizar };
```

`src/components/crm/RegistrarGestion.vue`:
- Después de `import { useApiError } from '@/composables/useApiError';` agrega:

```js
import { useTelefono } from '@/composables/useTelefono';
```

- Después de `import ProductosVendidos from '@/components/crm/ProductosVendidos.vue';` agrega:

```js
import FirmaCanvas from '@/components/common/FirmaCanvas.vue';
```

- Después de `const { notify, extract } = useApiError();` agrega:

```js
const { capitalizar } = useTelefono();
```

- Justo después del `computed` `opcCanales` (antes de `function inicializar()`), agrega:

```js
// ─── Firma del cliente en la visita presencial (spec 2026-11-30, bloque 4) ───
// Solo en Prenecesidad y con el canal Presencial: es la constancia de la visita. El
// backend aplica la misma regla y rechaza la gestión sin firma.
const pideFirma = computed(() => esDePrenec.value && !modoSala.value && form.value.gest_canal === 'presencial');

function firmaVacia() {
  return { imagen: '', nombre: capitalizar(props.prospecto?.persona?.persona_nombre) };
}
const firma = ref(firmaVacia());

const constancia = computed(() => ({
  asesor: capitalizar(auth.nombreCompleto),
  fecha: fmtFecha(new Date(), 'D [de] MMMM [de] YYYY')
}));
```

- En `inicializar()`, después de `form.value = formVacio();` agrega:

```js
  firma.value = firmaVacia();
```

- En `submit()`, después del bloque `if (cierra.value) { … }` de validación y antes de `// Lo que se envía se decide aquí…`, agrega:

```js
  if (pideFirma.value) {
    if (!firma.value.imagen) { toast.warning('Falta la firma del cliente'); return; }
    if (firma.value.nombre.trim().length < 2) { toast.warning('Escribe el nombre de quien firma'); return; }
  }
```

- En `submit()`, justo después del objeto `const gestion = { … };` agrega:

```js
  if (pideFirma.value) gestion.firma = { imagen: firma.value.imagen, nombre: firma.value.nombre.trim() };
```

- En el template, justo después de `<BaseTextarea v-model="form.gest_comentario" label="Comentario / observaciones" rows="3" />`, agrega:

```vue
      <div v-if="pideFirma" data-testid="seccion-firma" class="space-y-2 border-t border-text3/10 pt-3">
        <div class="text-sm font-semibold text-text1">✍️ Firma del cliente</div>
        <p data-testid="texto-constancia" class="text-sm text-text2">
          Firmo como constancia de que <strong>{{ constancia.asesor }}</strong> de Los Olivos me visitó hoy, <strong>{{ constancia.fecha }}</strong>. Esta firma se guarda solo como constancia de la visita.
        </p>
        <FirmaCanvas v-model="firma.imagen" />
        <BaseInput v-model="firma.nombre" label="Nombre de quien firma" autocomplete="off" />
      </div>
```

- [ ] **Step 4: Verificar que pasan, con las demás pruebas de la ventana**

Run: `npx vitest run src/components/crm/__tests__/RegistrarGestion.firma.spec.js src/components/crm/__tests__/RegistrarGestion.canal.spec.js src/components/crm/__tests__/RegistrarGestion.productos.spec.js src/components/crm/__tests__/RegistrarGestion.sala.spec.js src/components/crm/__tests__/RegistrarGestion.venta.spec.js`
Expected: PASS en todas.

- [ ] **Step 5: Commit**

```bash
git add src/composables/useTelefono.js src/components/crm/RegistrarGestion.vue src/components/crm/__tests__/RegistrarGestion.firma.spec.js
git commit -m "feat(prenec): firma del cliente obligatoria al registrar una gestión presencial

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 6: GenFlow — "Firmada por" y "Ver firma" en el historial

Worktree del frontend.

**Files:**
- Modify: `src/api/gestionesApi.js`
- Create: `src/components/common/VerFirmaModal.vue`
- Modify: `src/components/common/HistorialItem.vue`
- Test: `src/components/common/__tests__/VerFirmaModal.spec.js` (nuevo), `src/components/common/__tests__/HistorialItem.spec.js`

**Interfaces:**
- Consumes (API, Task 3):
  - Cada gestión del historial trae `firma: { gf_nombre, gf_created_at } | null`.
  - `GET /gestiones/:id/firma` responde `{ success: true, data: { nombre, fecha: 'YYYY-MM-DD HH:mm', imagen } }`.
- Produces:
  - `gestionesApi.firma(id) → Promise<{ success, data: { nombre, fecha, imagen } }>`;
  - el componente `VerFirmaModal` (props `open: Boolean`, `gestId: Number|String`; emite `close`).

- [ ] **Step 1: Pruebas que fallan**

Create `src/components/common/__tests__/VerFirmaModal.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { firma: vi.fn() } }));

import { gestionesApi } from '@/api/gestionesApi';
import VerFirmaModal from '@/components/common/VerFirmaModal.vue';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const montar = (props = {}) => mount(VerFirmaModal, { props: { open: true, gestId: 77, ...props }, global: { stubs: { teleport: true } } });

describe('VerFirmaModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la firma y mientras tanto dice Cargando firma…', async () => {
    gestionesApi.firma.mockReturnValue(new Promise(() => {}));
    const w = montar();
    await flushPromises();
    expect(gestionesApi.firma).toHaveBeenCalledWith(77);
    expect(w.find('[data-testid="firma-cargando"]').text()).toBe('Cargando firma…');
  });

  it('muestra la imagen con el nombre y la fecha', async () => {
    gestionesApi.firma.mockResolvedValue({ success: true, data: { nombre: 'Marta Gómez', fecha: '2026-11-30 10:15', imagen: PNG } });
    const w = montar();
    await flushPromises();
    const img = w.find('img');
    expect(img.attributes('src')).toBe(PNG);
    expect(img.attributes('alt')).toBe('Firma de Marta Gómez');
    expect(w.find('[data-testid="firma-pie"]').text()).toBe('Firmada por Marta Gómez · 30 nov 2026 · 10:15');
  });

  it('si falla dice No se pudo cargar la firma.', async () => {
    gestionesApi.firma.mockRejectedValue(new Error('403'));
    const w = montar();
    await flushPromises();
    expect(w.find('[data-testid="firma-error"]').text()).toBe('No se pudo cargar la firma.');
    expect(w.find('img').exists()).toBe(false);
  });

  it('cerrada no pide nada', async () => {
    montar({ open: false });
    await flushPromises();
    expect(gestionesApi.firma).not.toHaveBeenCalled();
  });
});
```

En `src/components/common/__tests__/HistorialItem.spec.js`, dentro del `describe`, al final, agrega:

```js
  it('una gestión con firma dice quién firmó y abre la firma con Ver firma', async () => {
    const w = mount(HistorialItem, {
      props: { gestion: { ...base, gest_id: 77, gest_canal: 'presencial', firma: { gf_nombre: 'Marta Gómez', gf_created_at: '2026-11-30T10:15:00' } } },
      global: { stubs: { VerFirmaModal: true } }
    });
    expect(w.find('[data-testid="firmada-por"]').text()).toBe('✍️ Firmada por Marta Gómez');
    const modal = w.findComponent({ name: 'VerFirmaModal' });
    expect(modal.props('open')).toBe(false);
    expect(modal.props('gestId')).toBe(77);
    await w.find('[data-testid="ver-firma"]').trigger('click');
    expect(w.findComponent({ name: 'VerFirmaModal' }).props('open')).toBe(true);
  });

  it('una gestión sin firma no muestra nada de la firma', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'presencial', firma: null } } });
    expect(w.find('[data-testid="firmada-por"]').exists()).toBe(false);
    expect(w.find('[data-testid="ver-firma"]').exists()).toBe(false);
  });
```

- [ ] **Step 2: Verificar que fallan**

Run: `npx vitest run src/components/common/__tests__/VerFirmaModal.spec.js src/components/common/__tests__/HistorialItem.spec.js`
Expected: FAIL.
- No encuentra `VerFirmaModal.vue`.
- `HistorialItem` no tiene `firmada-por`.

- [ ] **Step 3: Implementar**

`src/api/gestionesApi.js`: agrega después de `resumenDia`:

```js
  firma:       (id) => api.get(`/gestiones/${id}/firma`).then(r => r.data),
```

Ajusta las comas: `resumenDia` ahora lleva coma al final.

Create `src/components/common/VerFirmaModal.vue`:

```vue
<script setup>
/**
 * VerFirmaModal.vue — muestra la firma del cliente de una gestión presencial
 * (spec 2026-11-30, bloque 4). La imagen se pide al abrir: el historial solo trae
 * quién firmó y cuándo.
 */
import { ref, watch } from 'vue';
import { gestionesApi } from '@/api/gestionesApi';
import { fmtFechaHora } from '@/utils/format';
import BaseModal from '@/components/ui/BaseModal.vue';

const props = defineProps({
  open: { type: Boolean, required: true },
  gestId: { type: [Number, String], required: true }
});
const emit = defineEmits(['close']);

const estado = ref('cargando'); // cargando | lista | error
const firma = ref(null);
let pedido = 0; // solo se aplica la respuesta de la última apertura

async function cargar() {
  const mio = ++pedido;
  estado.value = 'cargando';
  firma.value = null;
  try {
    const r = await gestionesApi.firma(props.gestId);
    if (mio !== pedido) return;
    firma.value = r.data;
    estado.value = 'lista';
  } catch {
    if (mio !== pedido) return;
    estado.value = 'error';
  }
}

watch(() => props.open, (abierta) => { if (abierta) cargar(); }, { immediate: true });
</script>

<template>
  <BaseModal :open="open" title="Firma del cliente" max-width="max-w-md" cierra-afuera @close="emit('close')">
    <p v-if="estado === 'cargando'" data-testid="firma-cargando" class="text-sm text-text3">Cargando firma…</p>
    <p v-else-if="estado === 'error'" data-testid="firma-error" role="alert" class="text-sm text-danger">No se pudo cargar la firma.</p>
    <figure v-else class="space-y-2">
      <img :src="firma.imagen" :alt="`Firma de ${firma.nombre}`" class="w-full bg-white border border-text3/20 rounded-sv" />
      <figcaption data-testid="firma-pie" class="text-sm text-text2">Firmada por {{ firma.nombre }} · {{ fmtFechaHora(firma.fecha) }}</figcaption>
    </figure>
  </BaseModal>
</template>
```

`src/components/common/HistorialItem.vue`:
- `import { computed } from 'vue';` pasa a ser `import { ref, computed } from 'vue';`.
- Después de `import { iconoCanal } from '@/utils/canales';` agrega:

```js
import VerFirmaModal from '@/components/common/VerFirmaModal.vue';
```

- Después de `const icono = computed(…);` agrega:

```js
const verFirma = ref(false);
```

- En el template, antes del `</div>` que cierra la raíz (después del `div` con "por {asesor}…"), agrega:

```vue
    <div v-if="gestion.firma" class="text-xs text-text3 mt-1 flex flex-wrap items-center gap-2">
      <span data-testid="firmada-por">✍️ Firmada por {{ gestion.firma.gf_nombre }}</span>
      <button type="button" data-testid="ver-firma" class="text-sage font-semibold hover:underline"
              @click="verFirma = true">Ver firma</button>
    </div>
    <VerFirmaModal v-if="gestion.firma" :open="verFirma" :gest-id="gestion.gest_id" @close="verFirma = false" />
```

- [ ] **Step 4: Verificar que pasan**

Run: `npx vitest run src/components/common/__tests__/VerFirmaModal.spec.js src/components/common/__tests__/HistorialItem.spec.js`
Expected: PASS.

Run: `npx vitest run` y `npm run build`
Expected: toda la suite en verde y el build sin errores.

- [ ] **Step 5: Commit**

```bash
git add src/api/gestionesApi.js src/components/common/VerFirmaModal.vue src/components/common/HistorialItem.vue src/components/common/__tests__/VerFirmaModal.spec.js src/components/common/__tests__/HistorialItem.spec.js
git commit -m "feat(prenec): el historial dice quién firmó la visita y deja ver la firma

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 7: Verificación (la hace el controlador, no un subagente)

- [ ] **Step 1: Suites completas**
  - Backend: `npx jest 2>&1 | grep -E "^(FAIL|Tests:|Test Suites:)" | sort | uniq`. Solo pueden fallar las suites de base o las intermitentes.
  - Frontend: `npx vitest run` y `npm run build`.
- [ ] **Step 2: Docker**
  - Base: `mysql:8.0` en `127.0.0.1:33065`, con `--tmpfs`.
  - Las tablas de sv se sincronizan con `FOREIGN_KEY_CHECKS=0`, sin `sv_crm_gestiones_firmas`.
  - Se corre `031_gestiones_firmas.sql` dos veces. No debe dar error y la llave foránea `fk_gf_gestion` debe existir.
  - Con el servicio real:
    - `crear` con firma deja la gestión y la firma;
    - `crear` con `firma.nombre` nulo falla y no deja ni gestión ni firma;
    - `historial` trae `firma` con nombre y fecha, sin `gf_imagen`;
    - `firmaDe` devuelve la fecha como `'YYYY-MM-DD HH:mm'`.
  - Al terminar: `docker rm -fv`.
- [ ] **Step 3: Lienzo a 375 px**
  - Una página local de prueba que monta solo `FirmaCanvas` (Vite con el alias `@` hacia el worktree, en el scratchpad), abierta en el navegador interno a 375 px.
  - Se firma con el mouse y se comprueba que no hay desborde horizontal y que el PNG mide menos de 50 KB.
- [ ] **Step 4: Archivos para Workbench**
  - En el scratchpad `wb031/`:
    - `1_antes.sql`: muestra si la tabla existe y cuántas gestiones hay;
    - `2_migracion_031.sql`, con `USE serfuweb;` al inicio;
    - `3_despues.sql`: muestra la tabla, sus columnas y la llave foránea.
- [ ] **Step 5: Revisión final de toda la rama**
  - La revisión final la hace el revisor de código.
  - Después se pasa a la publicación con el sí del usuario. El orden es obligatorio: 031 → backend → GenFlow.
