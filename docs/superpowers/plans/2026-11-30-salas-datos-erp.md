# Datos del servicio en las salas de velación — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que cada tarjeta de `/prenec/salas` muestre convenio, tipo de servicio, exequias, destino final y observaciones, leídos de H360 y del ERP Karingsoft, sin frenar la lista ni romperla si el ERP falla.

**Architecture:**
- El backend suma una ruta `GET /api/sv/salas/homenajes/servicios`.
- La ruta junta las exequias de H360 (misma base MySQL) con un resumen de la orden del ERP (SQL Server). El resumen sale de una sola consulta nueva en `h360/services/karingsoft.service.js`.
- GenFlow pide esa ruta después de la lista y pinta los datos con un componente nuevo, `DatosServicio.vue`.
- Nada escribe y no hay migración.

**Tech Stack:**
- Backend: Express 4, Sequelize 6 (MySQL 8), mssql (lazy), Jest y supertest.
- Frontend: Vue 3 `<script setup>`, Tailwind 3.4, dayjs (locale es), Vitest y @vue/test-utils.

**Spec:** `docs/superpowers/specs/2026-11-30-salas-datos-erp-design.md` (commit e5ea525).

## Global Constraints

- **Backend:**
  - Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-salas-erp`.
  - Rama: `feat/salas-datos-erp`, desde origin/main 8866a60.
- **Frontend:**
  - Worktree: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-salas-erp`.
  - Rama: `feat/salas-datos-erp`, desde main eb46ea6.
- **Solo lectura:**
  - Ningún `INSERT`, `UPDATE`, `DELETE`, `MERGE` ni `ALTER` en el ERP, en las tablas de H360 ni en las de sv.
  - No hay migración.
- **Nunca** conectarse al ERP ni a la base de producción, nunca arrancar `server.js` y nunca correr `sequelize.sync` contra la base compartida. Las pruebas usan dobles.
- **Textos exactos de la API:**
  - `erp_error` vale `null` o `'No se pudieron leer los datos del ERP.'`.
  - Destino: `I` → `Inhumación`, `C` → `Cremación`, `T` → `Traslado`; otro código no vacío pasa tal cual.
  - Tipo de exequia de H360: `EXEQUIA` → `Exequia`, `CEREMONIA` → `Ceremonia`; otro valor pasa tal cual. La del ERP siempre es `Exequia`.
- **Textos exactos de la pantalla:**
  - `Cargando datos del servicio…` (con el carácter `…`)
  - `Sin datos del servicio`
  - `Convenio:`, `Tipo de servicio:`, `Exequias:`, `Destino final:`, `Observaciones:`
  - `(ERP)`
  - `Ver más` / `Ver menos`
  - `No se pudieron leer los datos del ERP. Las exequias de H360 sí se muestran.`
  - `No se pudieron cargar los datos del servicio.`
  - `Reintentar`
- **Separadores:**
  - ` · ` entre las partes de una exequia;
  - ` — ` entre el tipo y el lugar del destino.
- **Forma de la respuesta:** `data = { erp_error, servicios: { '<homenaje_id>': { tipo_servicio, convenio, destino_final: { tipo, lugar } | null, observaciones, exequias: [{ origen, tipo, fecha, hora, lugar }] } } }`.
  - Los textos vacíos van en `null`.
  - `hora` es `''` cuando no hay hora.
  - La fecha va en `YYYY-MM-DD` o `null`.
- **Commits:** en español, uno o más por tarea, terminados con la línea `Co-Authored-By` de tu propio modelo.
- **Nunca** hacer push ni tocar otros checkouts.
- **Comandos de pruebas:**
  - Backend: `npx jest <archivos>` desde el worktree del backend.
  - Frontend: `npx vitest run <archivos>` desde el worktree del frontend.
- **Suites del backend que ya fallaban antes** y no se deben arreglar aquí: `test/grupoIndivII`, `tests/invitacion.service`, `src/masajes/__tests__/adapters`, `adapters.n8n` y `tests/afiliadoEmpresaAccess`.
- **Suites intermitentes:** `tests/strictRateLimit`, `tests/jornadaObligatoria.routes` y `tests/eventosMulti.routes`.

## Archivos

| Archivo | Qué hace |
|---|---|
| `mantix-backend/src/h360/services/karingsoft.service.js` (modificar) | `LUGAR_DESTINO_FINAL` compartida con la licencia; `resumenServicios(contratos)` y `TOPE_RESUMEN` |
| `mantix-backend/src/h360/services/__tests__/karingsoft.resumen.test.js` (nuevo) | Pruebas de la consulta al ERP con el doble de mssql |
| `mantix-backend/src/sv/services/homenajesSala.repo.js` (modificar) | `h.asistencia_id` en el SELECT; `exequiasDe(asistenciaIds)` |
| `mantix-backend/src/sv/services/datosServicio.js` (nuevo) | `armar(homenajes)`: junta las exequias de H360 con el resumen del ERP |
| `mantix-backend/tests/datosServicio.test.js` (nuevo) | Pruebas de `armar` |
| `mantix-backend/src/sv/services/salas.service.js` (modificar) | `servicios(user)` |
| `mantix-backend/src/sv/controllers/salas.controller.js` (modificar) | Handler `servicios` |
| `mantix-backend/src/sv/routes/salas.routes.js` (modificar) | `GET /homenajes/servicios`, antes de `/homenajes/:id` |
| `crm-frontend/src/components/salas/DatosServicio.vue` (nuevo) | Pinta los datos de un servicio |
| `crm-frontend/src/api/salasApi.js` (modificar) | `servicios()` |
| `crm-frontend/src/views/prenecesidad/SalasVelacion.vue` (modificar) | Segunda petición, aviso y `DatosServicio` en cada tarjeta |

---

### Task 1: Lectura del ERP — `resumenServicios` en `karingsoft.service.js`

**Files:**
- Modify: `src/h360/services/karingsoft.service.js`:
  - la constante nueva va antes de la licencia;
  - la licencia cambia en las líneas 408-411;
  - el código nuevo va al final, antes de `module.exports`.
- Create: `src/h360/services/__tests__/karingsoft.resumen.test.js`

**Interfaces:**
- Consumes (ya existen en el mismo archivo): `obtenerPool()`, `parametrosDe(funcion)` (`texto(param, campo, max, valor)`, `atarA(peticion)`), `MAX_CONTRATO` (20), `normalizarHora(cruda)`, `malUso` de `../utils/errores`.
- Produces:
  - `resumenServicios(contratos: any[]) → Promise<{ [contrato: string]: { tipo_servicio: string|null, convenio: string|null, destino_final: { tipo: string|null, lugar: string|null } | null, observaciones: string|null, exequia: { fecha: string|null, hora: string, lugar: string|null } | null } }>`
  - `TOPE_RESUMEN = 200`, exportado.

- [ ] **Step 1: Anotar la huella de la consulta de la licencia antes de tocar nada**

Run (desde el worktree del backend):
```bash
node -e "
const Module=require('module');const orig=Module._load;let sqlSeen=null;
Module._load=function(r,...a){ if(r==='mssql') return { connect: async()=>({request:()=>{const q={input(){return q},query(s){sqlSeen=s;return {recordset:[]}}};return q}}), VarChar:m=>({max:m}) }; return orig.call(this,r,...a)};
process.env.KS_HOST='x';process.env.KS_DATABASE='y';process.env.KS_USER='z';
const ks=require('./src/h360/services/karingsoft.service');
ks.licenciaInhumacion('123').then(()=>{console.log(require('crypto').createHash('sha256').update(sqlSeen).digest('hex'), sqlSeen.length)})"
```
Expected: `2d486ed1d787c79c864a38032740a0119c634565bb6688cb5c0a63bc37fb64be 4931`

- [ ] **Step 2: Escribir las pruebas que fallan**

Create `src/h360/services/__tests__/karingsoft.resumen.test.js`:

```js
// src/h360/services/__tests__/karingsoft.resumen.test.js
// resumenServicios: el resumen de la orden que pide la pantalla de salas de
// Prenecesidad (GenFlow). Se prueba por lo que arma y por lo que ata, con el
// mismo doble de mssql que karingsoft.duelo.test.js: el ERP es de producción y
// de otro sistema, así que nunca se conecta.

const consultas = []
let filas = []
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
    return { recordset: filas }
  }
  return r
}

jest.mock('mssql', () => ({
  connect: jest.fn(async () => ({ request: requestDoble })),
  VarChar: max => ({ nombre: 'VarChar', max }), Date: 'Date', NVarChar: () => ({ nombre: 'NVarChar' }),
}))

const ks = require('../karingsoft.service')

beforeEach(() => {
  consultas.length = 0
  filas = []
  process.env.KS_HOST = 'x'; process.env.KS_DATABASE = 'y'; process.env.KS_USER = 'z'
})

const plano = sql => sql.replace(/\s+/g, ' ')
// La consulta tiene WHERE dentro de los OUTER APPLY; el filtro de la orden es el último.
const whereExterior = sql => plano(sql).split(/\bWHERE\b/).pop()
const nombresEnSql = sql => [...new Set(sql.match(/@p_\w+/g) ?? [])].map(p => p.slice(1)).sort()
const nombresAtados = params => Object.keys(params).sort()
const rechazo = async promesa => {
  try { await promesa } catch (e) { return e }
  throw new Error('se esperaba que la promesa se rechazara y se resolvió')
}

// La expresión del lugar del destino final, con los espacios colapsados. La
// licencia de inhumación y el resumen deben usar exactamente esta.
const LUGAR_DESTINO = "CASE WHEN df.servicio_desc LIKE '%Olivos%' THEN 'JARDINES LOS OLIVOS' WHEN df.servicio_desc LIKE '%Esperanza%' THEN 'JARDINES LA ESPERANZA' WHEN df.servicio_desc LIKE '%Pamplona%' THEN 'JARDINES DE PAMPLONA' ELSE ISNULL(df.tercero_nombre, df.servicio_desc) END"

const FILA = (extra = {}) => ({
  orden_servicio: '42652', tipo_servicio: 'PLAN EXEQUIAL', convenio: 'COOMEVA',
  destino_codigo: 'I', observaciones: 'Llegan a las 3',
  exequia_lugar: 'PARROQUIA SAN JOSE', exequia_fecha: '2026-12-04', exequia_hora_cruda: '230PM',
  destino_lugar: 'JARDINES LOS OLIVOS', ...extra
})

describe('resumenServicios: qué contratos consulta', () => {
  test('sin contratos válidos devuelve {} y no pide la conexión', async () => {
    delete process.env.KS_HOST            // si pidiera la conexión, lanzaría «no está configurada»
    expect(await ks.resumenServicios([])).toEqual({})
    expect(await ks.resumenServicios([null, undefined, '', '   ', 'X'.repeat(21)])).toEqual({})
    expect(await ks.resumenServicios(undefined)).toEqual({})
    expect(consultas).toHaveLength(0)
  })

  test('recorta, descarta vacíos y repetidos y ata un VarChar(20) por contrato', async () => {
    await ks.resumenServicios(['A-1', ' A-2 ', 'A-1', '', 'B'.repeat(20)])
    const { sql, params, tipos } = consultas[0]
    expect(params).toEqual({ p_c0: 'A-1', p_c1: 'A-2', p_c2: 'B'.repeat(20) })
    for (const nombre of Object.keys(params)) expect(tipos[nombre]).toEqual({ nombre: 'VarChar', max: 20 })
    expect(nombresEnSql(sql)).toEqual(nombresAtados(params))
  })

  test('un contrato de más de 20 caracteres se descarta sin tumbar a los demás', async () => {
    await ks.resumenServicios(['X'.repeat(21), 'A-1'])
    expect(consultas[0].params).toEqual({ p_c0: 'A-1' })
  })

  test('filtra la orden de servicio (tipo_documento 50) por la lista de contratos', async () => {
    await ks.resumenServicios(['A-1', 'A-2'])
    const where = whereExterior(consultas[0].sql)
    expect(where).toMatch(/o\.tipo_documento = 50/)
    expect(where).toMatch(/o\.orden_servicio IN \(@p_c0, @p_c1\)/)
    expect(plano(consultas[0].sql)).toMatch(/FROM salas_ordenes_view o/)
  })

  test('hace una sola consulta para todos los contratos', async () => {
    await ks.resumenServicios(['A-1', 'A-2', 'A-3'])
    expect(consultas).toHaveLength(1)
  })

  test('admite hasta TOPE_RESUMEN contratos', async () => {
    expect(ks.TOPE_RESUMEN).toBe(200)
    await ks.resumenServicios(Array.from({ length: 200 }, (_, i) => `C-${i}`))
    expect(Object.keys(consultas[0].params)).toHaveLength(200)
  })

  test('con más de TOPE_RESUMEN contratos lanza un error 400 antes de consultar', async () => {
    const err = await rechazo(ks.resumenServicios(Array.from({ length: 201 }, (_, i) => `C-${i}`)))
    expect(err.status).toBe(400)
    expect(err.message).toMatch(/resumenServicios/)
    expect(consultas).toHaveLength(0)
  })
})

describe('resumenServicios: qué lee del ERP', () => {
  test('solo lee', async () => {
    await ks.resumenServicios(['A-1'])
    expect(consultas[0].sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|ALTER)\b/i)
    expect(consultas[0].sql).toMatch(/^\s*SELECT\b/i)
  })

  test('la exequia es el servicio 170 y el destino es categoría 4 sin el 104', async () => {
    await ks.resumenServicios(['A-1'])
    const sql = plano(consultas[0].sql)
    expect(sql).toMatch(/d\.servicio = '170'/)
    expect(sql).toMatch(/s\.servicio_categoria = 4 AND d\.servicio <> '104'/)
    expect(sql).toMatch(/ORDER BY CASE WHEN t\.nombre IS NOT NULL THEN 0 ELSE 1 END, d\.contador\) df/)
  })

  // Una fecha que sale como Date se serializa en UTC y en Bogotá cae el día anterior.
  test('la fecha de la exequia sale como texto YYYY-MM-DD y la hora es lo que va antes del guion', async () => {
    await ks.resumenServicios(['A-1'])
    const sql = plano(consultas[0].sql)
    expect(sql).toMatch(/CONVERT\(varchar\(10\), ex\.fecha, 23\) AS exequia_fecha/)
    expect(sql).toMatch(/CHARINDEX\('-', ex\.observacion\)/)
  })

  test('el lugar del destino usa la misma expresión que la licencia de inhumación', async () => {
    await ks.resumenServicios(['A-1'])
    expect(plano(consultas[0].sql)).toContain(`${LUGAR_DESTINO}) AS destino_lugar`)
    consultas.length = 0
    await ks.licenciaInhumacion('42652')
    expect(plano(consultas[0].sql)).toContain(`UPPER(${LUGAR_DESTINO}) + ' / ' +`)
  })
})

describe('resumenServicios: cómo entrega cada orden', () => {
  test('arma el resumen por contrato, sin espacios en la clave', async () => {
    filas = [FILA({ orden_servicio: '42652  ' })]
    expect(await ks.resumenServicios(['42652'])).toEqual({
      '42652': {
        tipo_servicio: 'PLAN EXEQUIAL',
        convenio: 'COOMEVA',
        destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
        observaciones: 'Llegan a las 3',
        exequia: { fecha: '2026-12-04', hora: '2:30 PM', lugar: 'PARROQUIA SAN JOSE' },
      },
    })
  })

  test.each([
    ['I', 'Inhumación'], ['C', 'Cremación'], ['T', 'Traslado'], [' C ', 'Cremación'], ['X', 'X'],
  ])('el código de destino %p se muestra como %p', async (codigo, tipo) => {
    filas = [FILA({ destino_codigo: codigo })]
    const r = await ks.resumenServicios(['42652'])
    expect(r['42652'].destino_final.tipo).toBe(tipo)
  })

  test('el destino sin tipo ni lugar es null, y con una sola parte la conserva', async () => {
    filas = [FILA({ orden_servicio: 'A', destino_codigo: '  ', destino_lugar: null }),
             FILA({ orden_servicio: 'B', destino_codigo: null, destino_lugar: 'JARDINES DE PAMPLONA' }),
             FILA({ orden_servicio: 'C', destino_codigo: 'C', destino_lugar: '' })]
    const r = await ks.resumenServicios(['A', 'B', 'C'])
    expect(r.A.destino_final).toBeNull()
    expect(r.B.destino_final).toEqual({ tipo: null, lugar: 'JARDINES DE PAMPLONA' })
    expect(r.C.destino_final).toEqual({ tipo: 'Cremación', lugar: null })
  })

  test('sin servicio 170 la exequia es null', async () => {
    filas = [FILA({ exequia_lugar: null, exequia_fecha: null, exequia_hora_cruda: null })]
    const r = await ks.resumenServicios(['42652'])
    expect(r['42652'].exequia).toBeNull()
  })

  test('una exequia sin hora entrega hora vacía', async () => {
    filas = [FILA({ exequia_hora_cruda: '' })]
    const r = await ks.resumenServicios(['42652'])
    expect(r['42652'].exequia).toEqual({ fecha: '2026-12-04', hora: '', lugar: 'PARROQUIA SAN JOSE' })
  })

  test('los textos vacíos o con solo espacios salen como null', async () => {
    filas = [FILA({ tipo_servicio: '   ', convenio: '', observaciones: '' })]
    const r = await ks.resumenServicios(['42652'])
    expect(r['42652'].tipo_servicio).toBeNull()
    expect(r['42652'].convenio).toBeNull()
    expect(r['42652'].observaciones).toBeNull()
  })

  test('si el ERP devuelve dos filas del mismo contrato, vale la primera', async () => {
    filas = [FILA({ convenio: 'PRIMERO' }), FILA({ convenio: 'SEGUNDO' })]
    const r = await ks.resumenServicios(['42652'])
    expect(r['42652'].convenio).toBe('PRIMERO')
  })

  test('un contrato que el ERP no conoce no aparece', async () => {
    filas = [FILA()]
    const r = await ks.resumenServicios(['42652', '99999'])
    expect(Object.keys(r)).toEqual(['42652'])
  })
})
```

- [ ] **Step 3: Verificar que fallan**

Run: `npx jest src/h360/services/__tests__/karingsoft.resumen.test.js`
Expected: FAIL. Fallan con `ks.resumenServicios is not a function`, con `TOPE_RESUMEN` undefined, y en la prueba del lugar porque la licencia no tiene la expresión con ese formato.

- [ ] **Step 4: Sacar la expresión del lugar a una constante y usarla en la licencia**

En `src/h360/services/karingsoft.service.js`, inserta esto **justo encima** del bloque de comentario que empieza con ` * ═══ Licencia de inhumación DANE (forma D631)` (alrededor de la línea 342):

```js
/* Lugar del destino final de una orden: los cementerios propios por su nombre
   fijo y si no, el proveedor o el nombre del servicio. Lo usan la licencia de
   inhumación y el resumen de las salas de Prenecesidad; las dos consultas
   exponen el servicio de destino como «df», con las columnas servicio_desc y
   tercero_nombre. Es una sola constante para que las dos digan lo mismo. */
const LUGAR_DESTINO_FINAL = `CASE WHEN df.servicio_desc LIKE '%Olivos%'    THEN 'JARDINES LOS OLIVOS'
               WHEN df.servicio_desc LIKE '%Esperanza%' THEN 'JARDINES LA ESPERANZA'
               WHEN df.servicio_desc LIKE '%Pamplona%'  THEN 'JARDINES DE PAMPLONA'
               ELSE ISNULL(df.tercero_nombre, df.servicio_desc) END`

```

En `CONSULTA_LICENCIA`, reemplaza estas cuatro líneas:

```
    UPPER(CASE WHEN df.servicio_desc LIKE '%Olivos%'    THEN 'JARDINES LOS OLIVOS'
               WHEN df.servicio_desc LIKE '%Esperanza%' THEN 'JARDINES LA ESPERANZA'
               WHEN df.servicio_desc LIKE '%Pamplona%'  THEN 'JARDINES DE PAMPLONA'
               ELSE ISNULL(df.tercero_nombre, df.servicio_desc) END)
```

por esta:

```
    UPPER(${LUGAR_DESTINO_FINAL})
```

La línea siguiente (`      + ' / ' +`) y todo lo demás quedan igual.

- [ ] **Step 5: Confirmar que la licencia manda exactamente el mismo SQL**

Corre otra vez el comando del Step 1.
Expected: la misma salida, `2d486ed1d787c79c864a38032740a0119c634565bb6688cb5c0a63bc37fb64be 4931`. Si cambia, la constante no quedó idéntica a las cuatro líneas originales (espacios incluidos): corrígela antes de seguir.

- [ ] **Step 6: Agregar `resumenServicios`**

Al final del archivo, justo antes de `module.exports`, agrega:

```js
/* ── Salas de velación de Prenecesidad (GenFlow): resumen del servicio ────── */

/* Tope de contratos de resumenServicios: el LIMIT de la lista de homenajes en
   curso de sv (homenajesSala.repo.listarEnCurso). Es una constante, nunca un
   valor que llegue de fuera. */
const TOPE_RESUMEN = 200

const DESTINO_FINAL = { I: 'Inhumación', C: 'Cremación', T: 'Traslado' }

function textoONull(valor) {
  const t = String(valor ?? '').trim()
  return t || null
}

/* Los contratos que vale la pena preguntar: sin espacios, sin vacíos, sin
   repetidos y que quepan en el VarChar(20) de orden_servicio. Uno más largo no
   puede ser una orden del ERP: se descarta para que no tumbe la lectura de los
   demás (parametrosDe lanzaría por él). */
function contratosValidos(contratos) {
  const vistos = new Set()
  for (const c of contratos ?? []) {
    const t = String(c ?? '').trim()
    if (t && t.length <= MAX_CONTRATO) vistos.add(t)
  }
  return [...vistos]
}

/* La orden (tipo_documento 50) de cada contrato, con su primera exequia (el
   servicio 170, como en el R-34) y el servicio de destino final elegido como
   en la licencia de inhumación. Las fechas salen como texto: un Date se
   serializaría en UTC y en Bogotá caería el día anterior. */
function consultaResumen(parametros) {
  return `
SELECT o.orden_servicio,
       RTRIM(o.descripcion_tipos_servicio)       AS tipo_servicio,
       RTRIM(o.descripcion_convenio)             AS convenio,
       o.inhumacion                              AS destino_codigo,
       LTRIM(RTRIM(ISNULL(o.observaciones, ''))) AS observaciones,
       ex.tercero_nombre                         AS exequia_lugar,
       CONVERT(varchar(10), ex.fecha, 23)        AS exequia_fecha,
       LTRIM(RTRIM(CASE WHEN CHARINDEX('-', ex.observacion) > 0
                        THEN LEFT(ex.observacion, CHARINDEX('-', ex.observacion) - 1)
                        ELSE ex.observacion END)) AS exequia_hora_cruda,
       RTRIM(${LUGAR_DESTINO_FINAL}) AS destino_lugar
  FROM salas_ordenes_view o
  OUTER APPLY (SELECT TOP 1 d.fecha, d.observacion, RTRIM(t.nombre) AS tercero_nombre
                 FROM salas_ordenes_detalle d
                 LEFT JOIN terceros t ON t.compania = 1 AND CAST(t.tercero AS varchar(30)) = d.tercero
                WHERE d.orden_servicio = o.orden_servicio AND d.servicio = '170'
                ORDER BY d.fecha, d.contador) ex
  OUTER APPLY (SELECT TOP 1 s.descripcion AS servicio_desc, RTRIM(t.nombre) AS tercero_nombre
                 FROM salas_ordenes_detalle d
                 JOIN salas_servicios s ON CAST(s.servicio AS varchar(30)) = d.servicio
                 LEFT JOIN terceros t ON t.compania = 1 AND CAST(t.tercero AS varchar(30)) = d.tercero
                WHERE d.orden_servicio = o.orden_servicio
                  AND s.servicio_categoria = 4 AND d.servicio <> '104'
                ORDER BY CASE WHEN t.nombre IS NOT NULL THEN 0 ELSE 1 END, d.contador) df
 WHERE o.tipo_documento = 50
   AND o.orden_servicio IN (${parametros})`
}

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

/**
 * Resumen de la orden de servicio de cada contrato, para las tarjetas de las
 * salas de velación de Prenecesidad: tipo de servicio, convenio, destino final,
 * observaciones y la exequia que registró el ERP. Una sola consulta para todos.
 *
 * Devuelve un objeto con el contrato (sin espacios) como clave; un contrato
 * que el ERP no conoce no aparece. Sin contratos válidos devuelve {} sin pedir
 * la conexión. Con más de TOPE_RESUMEN lanza malUso (400) antes de conectar.
 */
async function resumenServicios(contratos) {
  const validos = contratosValidos(contratos)
  if (!validos.length) return {}
  if (validos.length > TOPE_RESUMEN)
    throw malUso(`resumenServicios: admite como máximo ${TOPE_RESUMEN} contratos y llegaron ${validos.length}`)

  const p = parametrosDe('resumenServicios')
  validos.forEach((c, i) => p.texto(`p_c${i}`, 'contrato', MAX_CONTRATO, c))
  const pool = await obtenerPool()
  const r = await p.atarA(pool.request())
    .query(consultaResumen(validos.map((_, i) => `@p_c${i}`).join(', ')))

  const resumen = {}
  for (const fila of r.recordset) {
    const contrato = String(fila.orden_servicio ?? '').trim()
    if (!contrato || resumen[contrato]) continue      // dos filas del mismo contrato: vale la primera
    resumen[contrato] = armarResumen(fila)
  }
  return resumen
}

```

Cambia `module.exports` a:

```js
module.exports = { formatoR13, itemsR34, licenciaInhumacion, ordenServicio,
  ordenesDelRango, buscarOrdenes, TOPE_BUSQUEDA, normalizarHora, configurado, ETIQUETA_GRUPO,
  resumenServicios, TOPE_RESUMEN }
```

- [ ] **Step 7: Verificar que pasan, junto con las pruebas que ya existían del ERP**

Run: `npx jest src/h360/services/__tests__/karingsoft.resumen.test.js src/h360/services/__tests__/karingsoft.duelo.test.js src/h360/services/__tests__/duelo.service.test.js`
Expected: PASS en las tres.

Corre otra vez el comando del Step 1. Expected: la misma huella de la licencia.

- [ ] **Step 8: Commit**

```bash
git add src/h360/services/karingsoft.service.js src/h360/services/__tests__/karingsoft.resumen.test.js
git commit -m "feat(h360): resumen de la orden del ERP para las salas de Prenecesidad

resumenServicios lee en una sola consulta el tipo de servicio, el convenio,
el destino final, las observaciones y la exequia de varios contratos. El
lugar del destino pasa a una constante que comparte con la licencia, cuyo
SQL queda igual.

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 2: Exequias de H360 y armado de los datos del servicio

**Files:**
- Modify: `src/sv/services/homenajesSala.repo.js`
- Create: `src/sv/services/datosServicio.js`
- Test: `tests/homenajesSala.repo.test.js` (modificar), `tests/datosServicio.test.js` (nuevo)

**Interfaces:**
- Consumes (Task 1): `karingsoft.resumenServicios(contratos)`, cuya salida es `{ [contrato]: { tipo_servicio, convenio, destino_final, observaciones, exequia: { fecha, hora, lugar } | null } }`. También `karingsoft.configurado()` y `karingsoft.normalizarHora(cruda)`, que ya existen. El módulo es `src/h360/services/karingsoft.service.js`.
- Produces:
  - `repo.exequiasDe(asistenciaIds: number[]) → Promise<Array<{ asistencia_id, tipo, fecha: 'YYYY-MM-DD'|null, hora: 'HH:MM'|null, lugar, parroquia }>>`.
  - Los homenajes de `repo.listarEnCurso()` y `repo.obtener()` traen además `asistencia_id`.
  - `datosServicio.armar(homenajes) → Promise<{ erp_error: null | 'No se pudieron leer los datos del ERP.', servicios: { [homenajeId]: { tipo_servicio, convenio, destino_final, observaciones, exequias: [{ origen, tipo, fecha, hora, lugar }] } } }>`.

- [ ] **Step 1: Pruebas del repositorio que fallan**

En `tests/homenajesSala.repo.test.js`:

Agrega estos tres tests dentro del `describe('homenajesSala.repo', …)`, después del de `obtener`:

```js
  test('el SELECT de homenajes trae asistencia_id', async () => {
    sequelize.query.mockResolvedValue([]);
    await repo.listarEnCurso();
    expect(sequelize.query.mock.calls[0][0]).toMatch(/h\.asistencia_id/);
  });

  test('exequiasDe sin asistencias devuelve [] sin consultar', async () => {
    expect(await repo.exequiasDe([])).toEqual([]);
    expect(sequelize.query).not.toHaveBeenCalled();
  });

  test('exequiasDe excluye las canceladas, da fecha y hora como texto y ordena por fecha y hora', async () => {
    sequelize.query.mockResolvedValue([{ asistencia_id: 3 }]);
    expect(await repo.exequiasDe([3, 4])).toEqual([{ asistencia_id: 3 }]);
    const [sql, opts] = sequelize.query.mock.calls[0];
    const plano = sql.replace(/\s+/g, ' ');
    expect(plano).toMatch(/FROM exequias e/);
    expect(plano).toMatch(/e\.asistencia_id IN \(:ids\)/);
    expect(plano).toMatch(/e\.estado <> :cancelada/);
    expect(plano).toMatch(/DATE_FORMAT\(e\.fecha, '%Y-%m-%d'\) AS fecha/);
    expect(plano).toMatch(/TIME_FORMAT\(e\.hora, '%H:%i'\) AS hora/);
    expect(plano).toMatch(/e\.lugar, e\.parroquia/);
    expect(plano).toMatch(/ORDER BY e\.fecha IS NULL, e\.fecha, e\.hora IS NULL, e\.hora, e\.id/);
    expect(opts.replacements).toEqual({ ids: [3, 4], cancelada: 'CANCELADA' });
    expect(opts.type).toBe('SELECT');
  });
```

En el test `'las consultas solo leen'`, agrega `await repo.exequiasDe([1]);` después de `await repo.obtener(1);`.

- [ ] **Step 2: Verificar que fallan**

Run: `npx jest tests/homenajesSala.repo.test.js`
Expected: FAIL. Falla con `repo.exequiasDe is not a function` y porque el SELECT no trae `h.asistencia_id`.

- [ ] **Step 3: Implementar en el repositorio**

En `src/sv/services/homenajesSala.repo.js`:

- `SELECT_HOMENAJE` pasa a ser:

```js
const SELECT_HOMENAJE = `
  SELECT h.id, h.asistencia_id, h.estado, h.created_at AS registrado_at,
         sv.nombre AS sala_nombre, s.nombre AS sede_nombre,
         a.codigo AS asistencia_codigo, a.nombre_ser_querido, a.contrato,
         a.nombre_contacto AS contratante_nombre, a.telefono_contacto AS contratante_telefono
    FROM homenajes_sala h
    LEFT JOIN asistencias a     ON a.id  = h.asistencia_id
    LEFT JOIN salas_velacion sv ON sv.id = h.sala_id
    LEFT JOIN sedes s           ON s.id  = sv.sede_id`;
```

- Debajo de `const ESTADO_FINALIZADO = 'FINALIZADO';` agrega `const EXEQUIA_CANCELADA = 'CANCELADA';`.
- Antes de `function estaEnCurso` agrega:

```js
// Exequias de Homenajes360 de esas asistencias, sin las canceladas. La fecha y
// la hora salen como texto desde MySQL: con el typeCast de config/database.js
// un DATE llegaría como Date y se correría de día al serializarse.
async function exequiasDe(asistenciaIds) {
  if (!asistenciaIds.length) return [];
  return sequelize.query(
    `SELECT e.asistencia_id, e.tipo,
            DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha,
            TIME_FORMAT(e.hora, '%H:%i')     AS hora,
            e.lugar, e.parroquia
       FROM exequias e
      WHERE e.asistencia_id IN (:ids)
        AND e.estado <> :cancelada
      ORDER BY e.fecha IS NULL, e.fecha, e.hora IS NULL, e.hora, e.id`,
    { replacements: { ids: asistenciaIds, cancelada: EXEQUIA_CANCELADA }, type: QueryTypes.SELECT }
  );
}
```

- `module.exports = { listarEnCurso, obtener, exequiasDe, estaEnCurso };`

- [ ] **Step 4: Verificar que pasan**

Run: `npx jest tests/homenajesSala.repo.test.js`
Expected: PASS.

- [ ] **Step 5: Pruebas de `armar` que fallan**

Create `tests/datosServicio.test.js`:

```js
jest.mock('../src/sv/services/homenajesSala.repo', () => ({ exequiasDe: jest.fn() }));
jest.mock('../src/h360/services/karingsoft.service', () => ({
  ...jest.requireActual('../src/h360/services/karingsoft.service'),
  configurado: jest.fn(),
  resumenServicios: jest.fn()
}));
jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const repo = require('../src/sv/services/homenajesSala.repo');
const ks = require('../src/h360/services/karingsoft.service');
const logger = require('../src/utils/logger');
const datosServicio = require('../src/sv/services/datosServicio');

const ERP_ERROR = 'No se pudieron leer los datos del ERP.';
const VACIO = { tipo_servicio: null, convenio: null, destino_final: null, observaciones: null, exequias: [] };
const H = (id, extra = {}) => ({ id, asistencia_id: id * 10, contrato: `C-${id}`, ...extra });
const ORDEN = (extra = {}) => ({
  tipo_servicio: 'PLAN EXEQUIAL', convenio: 'COOMEVA',
  destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
  observaciones: 'Llegan a las 3', exequia: null, ...extra
});
const EXQ = (extra = {}) => ({
  asistencia_id: 550, tipo: 'EXEQUIA', fecha: '2026-12-04', hora: '14:30',
  lugar: 'Calle 10', parroquia: 'Parroquia San José', ...extra
});

beforeEach(() => {
  jest.resetAllMocks();
  ks.configurado.mockReturnValue(true);
  ks.resumenServicios.mockResolvedValue({});
  repo.exequiasDe.mockResolvedValue([]);
});

describe('datosServicio.armar', () => {
  test('una entrada por homenaje; sin datos, campos en null y sin exequias', async () => {
    const r = await datosServicio.armar([H(55, { contrato: null, asistencia_id: null })]);
    expect(r).toEqual({ erp_error: null, servicios: { 55: VACIO } });
  });

  test('copia la orden del ERP que corresponde a su contrato', async () => {
    ks.resumenServicios.mockResolvedValue({ 'C-55': ORDEN() });
    const r = await datosServicio.armar([H(55)]);
    expect(r.servicios[55]).toEqual({
      tipo_servicio: 'PLAN EXEQUIAL', convenio: 'COOMEVA',
      destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
      observaciones: 'Llegan a las 3', exequias: []
    });
  });

  test('las exequias de H360 van primero, en su orden, y la del ERP no se agrega', async () => {
    repo.exequiasDe.mockResolvedValue([
      EXQ(),
      EXQ({ tipo: 'CEREMONIA', fecha: '2026-12-05', hora: null, parroquia: null, lugar: 'Capilla del cementerio' })
    ]);
    ks.resumenServicios.mockResolvedValue({ 'C-55': ORDEN({ exequia: { fecha: '2026-12-04', hora: '9:00 AM', lugar: 'OTRA' } }) });
    const r = await datosServicio.armar([H(55)]);
    expect(r.servicios[55].exequias).toEqual([
      { origen: 'H360', tipo: 'Exequia', fecha: '2026-12-04', hora: '2:30 PM', lugar: 'Parroquia San José' },
      { origen: 'H360', tipo: 'Ceremonia', fecha: '2026-12-05', hora: '', lugar: 'Capilla del cementerio' }
    ]);
  });

  test('sin exequias en H360 usa la del ERP', async () => {
    ks.resumenServicios.mockResolvedValue({
      'C-55': ORDEN({ exequia: { fecha: '2026-12-04', hora: '2:30 PM', lugar: 'PARROQUIA SAN JOSE' } })
    });
    const r = await datosServicio.armar([H(55)]);
    expect(r.servicios[55].exequias).toEqual([
      { origen: 'ERP', tipo: 'Exequia', fecha: '2026-12-04', hora: '2:30 PM', lugar: 'PARROQUIA SAN JOSE' }
    ]);
  });

  test('un tipo desconocido de H360 pasa tal cual y sin parroquia queda el lugar', async () => {
    repo.exequiasDe.mockResolvedValue([EXQ({ tipo: 'MISA', parroquia: '  ', lugar: 'Capilla', hora: '09:00' })]);
    const r = await datosServicio.armar([H(55)]);
    expect(r.servicios[55].exequias[0]).toEqual({
      origen: 'H360', tipo: 'MISA', fecha: '2026-12-04', hora: '9:00 AM', lugar: 'Capilla'
    });
  });

  test('pide exequias sin asistencias repetidas ni nulas y al ERP solo los contratos que hay', async () => {
    ks.resumenServicios.mockResolvedValue({ 'C-55': ORDEN() });
    const r = await datosServicio.armar([
      H(55, { asistencia_id: 550, contrato: ' C-55 ' }),
      H(56, { asistencia_id: 550, contrato: 'C-55' }),
      H(57, { asistencia_id: null, contrato: null }),
      H(58, { asistencia_id: 580, contrato: '  ' })
    ]);
    expect(repo.exequiasDe).toHaveBeenCalledWith([550, 580]);
    expect(ks.resumenServicios).toHaveBeenCalledWith(['C-55']);
    expect(r.servicios[55].convenio).toBe('COOMEVA');
    expect(r.servicios[57]).toEqual(VACIO);
  });

  test('sin contratos no llama al ERP ni marca error, aunque no esté configurado', async () => {
    ks.configurado.mockReturnValue(false);
    const r = await datosServicio.armar([H(55, { contrato: null })]);
    expect(r.erp_error).toBeNull();
    expect(ks.resumenServicios).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  test('con el ERP sin configurar: erp_error, aviso en el log y las exequias de H360 igual', async () => {
    ks.configurado.mockReturnValue(false);
    repo.exequiasDe.mockResolvedValue([EXQ()]);
    const r = await datosServicio.armar([H(55)]);
    expect(r.erp_error).toBe(ERP_ERROR);
    expect(ks.resumenServicios).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(r.servicios[55].exequias).toHaveLength(1);
    expect(r.servicios[55].exequias[0].origen).toBe('H360');
    expect(r.servicios[55].convenio).toBeNull();
  });

  test('si el ERP falla: erp_error, el error en el log y las exequias de H360 igual', async () => {
    ks.resumenServicios.mockRejectedValue(new Error('Failed to connect to x:1433 in 15000ms'));
    repo.exequiasDe.mockResolvedValue([EXQ()]);
    const r = await datosServicio.armar([H(55)]);
    expect(r.erp_error).toBe(ERP_ERROR);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('Failed to connect to x:1433 in 15000ms'));
    expect(r.servicios[55].exequias[0].origen).toBe('H360');
    expect(r.servicios[55].tipo_servicio).toBeNull();
  });

  test('si falla la lectura de exequias de H360, el error sube', async () => {
    repo.exequiasDe.mockRejectedValue(new Error('db caída'));
    await expect(datosServicio.armar([H(55)])).rejects.toThrow('db caída');
  });

  test('sin homenajes devuelve servicios vacíos sin consultar', async () => {
    expect(await datosServicio.armar([])).toEqual({ erp_error: null, servicios: {} });
    expect(ks.resumenServicios).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 6: Verificar que fallan**

Run: `npx jest tests/datosServicio.test.js`
Expected: FAIL con `Cannot find module '../src/sv/services/datosServicio'`.

- [ ] **Step 7: Implementar `datosServicio.js`**

Create `src/sv/services/datosServicio.js`:

```js
/**
 * sv/services/datosServicio.js
 * Datos del servicio de cada homenaje en sala para la pantalla de salas de
 * Prenecesidad (spec 2026-11-30): plan, exequias, destino final y
 * observaciones. Junta las exequias de Homenajes360 (misma base) con la orden
 * del ERP Karingsoft. Solo lee.
 *
 * Si el ERP no responde, la pantalla igual sirve: erp_error lo avisa y las
 * exequias de H360 se entregan. Un error de la base propia sí sube.
 */
const repo = require('./homenajesSala.repo');
const karingsoft = require('../../h360/services/karingsoft.service');
const logger = require('../../utils/logger');

const ERP_ERROR = 'No se pudieron leer los datos del ERP.';
const TIPO_EXEQUIA = { EXEQUIA: 'Exequia', CEREMONIA: 'Ceremonia' };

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

async function leerErp(contratos) {
  if (!contratos.length) return { resumen: {}, error: null };
  if (!karingsoft.configurado()) {
    logger.warn('[SALA_SERVICIOS] el ERP no está configurado (KS_HOST, KS_DATABASE, KS_USER)');
    return { resumen: {}, error: ERP_ERROR };
  }
  try {
    return { resumen: await karingsoft.resumenServicios(contratos), error: null };
  } catch (err) {
    logger.error('[SALA_SERVICIOS] no se pudieron leer los datos del ERP: ' + err.message);
    return { resumen: {}, error: ERP_ERROR };
  }
}

async function armar(homenajes) {
  const asistencias = [...new Set(homenajes.map((h) => h.asistencia_id).filter((id) => id != null))];
  const contratos = [...new Set(homenajes.map((h) => textoONull(h.contrato)).filter(Boolean))];
  const [exequias, erp] = await Promise.all([repo.exequiasDe(asistencias), leerErp(contratos)]);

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
    const propias = exequiasPor.get(h.asistencia_id) || [];
    const delErp = orden?.exequia ? [{ origen: 'ERP', tipo: 'Exequia', ...orden.exequia }] : [];
    servicios[h.id] = {
      tipo_servicio: orden?.tipo_servicio ?? null,
      convenio: orden?.convenio ?? null,
      destino_final: orden?.destino_final ?? null,
      observaciones: orden?.observaciones ?? null,
      exequias: propias.length ? propias : delErp
    };
  }
  return { erp_error: erp.error, servicios };
}

module.exports = { armar };
```

- [ ] **Step 8: Verificar que pasan**

Run: `npx jest tests/datosServicio.test.js tests/homenajesSala.repo.test.js tests/salas.service.test.js`
Expected: PASS en las tres (`salas.service.test.js` todavía no cambia y debe seguir en verde).

- [ ] **Step 9: Commit**

```bash
git add src/sv/services/homenajesSala.repo.js src/sv/services/datosServicio.js tests/homenajesSala.repo.test.js tests/datosServicio.test.js
git commit -m "feat(sv): datos del servicio de los homenajes en sala con exequias de H360 y orden del ERP

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 3: Ruta `GET /api/sv/salas/homenajes/servicios`

**Files:**
- Modify: `src/sv/services/salas.service.js`:
  - los requires van arriba;
  - la función nueva va después de `listar`, alrededor de la línea 123;
  - el `module.exports` está en la línea 309.
- Modify: `src/sv/controllers/salas.controller.js` (el handler nuevo va después de `listar`; el `module.exports` está en la línea 54).
- Modify: `src/sv/routes/salas.routes.js`
- Test: `tests/salas.service.test.js`, `tests/salas.routes.test.js`

**Interfaces:**
- Consumes (Task 2): `datosServicio.armar(homenajes)`, en `src/sv/services/datosServicio.js`.
- Produces:
  - `salas.servicios(user) → Promise<{ erp_error, servicios }>`.
  - La ruta `GET /api/sv/salas/homenajes/servicios` responde `{ success: true, data: { erp_error, servicios } }`.

- [ ] **Step 1: Pruebas del servicio que fallan**

En `tests/salas.service.test.js`:
- Después del `jest.mock('../src/sv/services/gestiones.service', …)` agrega:

```js
jest.mock('../src/sv/services/datosServicio', () => ({ armar: jest.fn() }));
```

- Después de `const repo = require('../src/sv/services/homenajesSala.repo');` agrega:

```js
const datosServicio = require('../src/sv/services/datosServicio');
```

- Después del `describe('listar', …)` completo, agrega:

```js
describe('servicios', () => {
  test('403 fuera de Prenecesidad sin leer homenajes ni el ERP', async () => {
    await esperarError(salas.servicios(AJENO), 'FORBIDDEN', 403);
    expect(repo.listarEnCurso).not.toHaveBeenCalled();
    expect(datosServicio.armar).not.toHaveBeenCalled();
  });

  test('arma los datos de los homenajes en curso', async () => {
    const lista = [H(55), H(56)];
    const datos = { erp_error: null, servicios: { 55: {}, 56: {} } };
    repo.listarEnCurso.mockResolvedValue(lista);
    datosServicio.armar.mockResolvedValue(datos);
    expect(await salas.servicios(ASESOR)).toBe(datos);
    expect(datosServicio.armar).toHaveBeenCalledWith(lista);
  });

  test('el supervisor también los ve', async () => {
    repo.listarEnCurso.mockResolvedValue([]);
    datosServicio.armar.mockResolvedValue({ erp_error: null, servicios: {} });
    expect(await salas.servicios(SUPERVISOR)).toEqual({ erp_error: null, servicios: {} });
  });
});
```

- [ ] **Step 2: Pruebas de la ruta que fallan**

En `tests/salas.routes.test.js`:
- El mock del servicio pasa a ser:

```js
jest.mock('../src/sv/services/salas.service', () => ({
  listar: jest.fn(), obtener: jest.fn(), servicios: jest.fn(), atender: jest.fn(), registrarVisita: jest.fn()
}));
```

- Después del test `'GET /homenajes devuelve la lista del servicio'` agrega:

```js
  test('GET /homenajes/servicios llega a servicios y no a /homenajes/:id', async () => {
    const datos = { erp_error: null, servicios: { 55: { convenio: 'COOMEVA' } } };
    salas.servicios.mockResolvedValue(datos);
    const r = await request(app()).get('/api/sv/salas/homenajes/servicios');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: datos });
    expect(salas.servicios).toHaveBeenCalledWith(ASESOR);
    expect(salas.obtener).not.toHaveBeenCalled();
  });

  test('GET /homenajes/servicios responde un SalaError con su código', async () => {
    salas.servicios.mockRejectedValue(new SalaError('FORBIDDEN', 403, 'Fuera de tu área'));
    const r = await request(app()).get('/api/sv/salas/homenajes/servicios');
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: 'Fuera de tu área' });
  });
```

- [ ] **Step 3: Verificar que fallan**

Run: `npx jest tests/salas.service.test.js tests/salas.routes.test.js`
Expected: FAIL.
- El servicio falla con `salas.servicios is not a function`.
- La ruta responde 404 `HOMENAJE_NO_ENCONTRADO`, porque hoy `/homenajes/:id` atrapa "servicios".

- [ ] **Step 4: Implementar**

`src/sv/services/salas.service.js`:
- Después de `const repo = require('./homenajesSala.repo');` agrega:

```js
const datosServicio = require('./datosServicio');
```

- Después de la función `listar` agrega:

```js
// Datos del servicio (plan, exequias, destino final y observaciones) de los
// mismos homenajes en curso de listar, con el mismo permiso.
async function servicios(user) {
  const cat = await catalogos();
  exigirAcceso(user, cat);
  return datosServicio.armar(await repo.listarEnCurso());
}
```

- `module.exports = { listar, obtener, servicios, atender, registrarVisita, SalaError };`

`src/sv/controllers/salas.controller.js`:
- Después de `listar` agrega:

```js
async function servicios(req, res, next) {
  try {
    return ok(res, await salas.servicios(req.user));
  } catch (e) { return responderError(e, res, next); }
}
```

- `module.exports = { listar, obtener, servicios, atender, registrarVisita };`

`src/sv/routes/salas.routes.js`: las rutas quedan así. La nueva va antes de `/homenajes/:id`, porque si no Express la toma como un id:

```js
router.get ('/homenajes',             ctrl.listar);
// Antes de /homenajes/:id: si no, Express la toma como el homenaje "servicios".
router.get ('/homenajes/servicios',   ctrl.servicios);
router.get ('/homenajes/:id',         ctrl.obtener);
router.post('/homenajes/:id/atender', validate(v.atender), ctrl.atender);
router.post('/homenajes/:id/visitas', validate(v.visita),  ctrl.registrarVisita);
```

- [ ] **Step 5: Verificar que pasan**

Run: `npx jest tests/salas.service.test.js tests/salas.routes.test.js tests/datosServicio.test.js tests/homenajesSala.repo.test.js src/h360/services/__tests__/karingsoft.resumen.test.js`
Expected: PASS en todas.

- [ ] **Step 6: Commit**

```bash
git add src/sv/services/salas.service.js src/sv/controllers/salas.controller.js src/sv/routes/salas.routes.js tests/salas.service.test.js tests/salas.routes.test.js
git commit -m "feat(sv): ruta GET /salas/homenajes/servicios con los datos del servicio de cada homenaje

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 4: Componente `DatosServicio.vue`

Worktree del frontend.

**Files:**
- Create: `src/components/salas/DatosServicio.vue`
- Test: `src/components/salas/__tests__/DatosServicio.spec.js`

**Interfaces:**
- Consumes: el objeto de un servicio con la forma de la API: `{ tipo_servicio, convenio, destino_final: { tipo, lugar } | null, observaciones, exequias: [{ origen: 'H360'|'ERP', tipo, fecha: 'YYYY-MM-DD'|null, hora: string, lugar }] }`.
- Produces: el componente `DatosServicio`, con props `servicio: Object|null` (default `null`) y `cargando: Boolean` (default `false`). No emite eventos. Sus `data-testid` son `servicio-cargando`, `datos-servicio`, `servicio-convenio`, `servicio-tipo`, `servicio-exequias`, `servicio-destino`, `servicio-observaciones` y `ver-mas`.

- [ ] **Step 1: Pruebas que fallan**

Create `src/components/salas/__tests__/DatosServicio.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DatosServicio from '@/components/salas/DatosServicio.vue';

const VACIO = { tipo_servicio: null, convenio: null, destino_final: null, observaciones: null, exequias: [] };
const COMPLETO = {
  tipo_servicio: 'PLAN EXEQUIAL',
  convenio: 'COOMEVA',
  destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
  observaciones: 'Llegan a las 3',
  exequias: [{ origen: 'H360', tipo: 'Exequia', fecha: '2026-11-30', hora: '2:30 PM', lugar: 'Parroquia San José' }]
};
const EXQ = (extra = {}) => ({ origen: 'H360', tipo: 'Exequia', fecha: '2026-11-30', hora: '2:30 PM', lugar: 'Parroquia San José', ...extra });
const montar = (props) => mount(DatosServicio, { props });
const texto = (w, id) => w.find(`[data-testid="${id}"]`).text();

describe('DatosServicio', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 30, 10, 0, 0)); });
  afterEach(() => { vi.useRealTimers(); });

  it('muestra cada dato con su etiqueta', () => {
    const w = montar({ servicio: COMPLETO });
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: COOMEVA');
    expect(texto(w, 'servicio-tipo')).toBe('Tipo de servicio: PLAN EXEQUIAL');
    expect(texto(w, 'servicio-exequias')).toBe('Exequias: Exequia · hoy · 2:30 PM · Parroquia San José');
    expect(texto(w, 'servicio-destino')).toBe('Destino final: Inhumación — JARDINES LOS OLIVOS');
    expect(texto(w, 'servicio-observaciones')).toContain('Observaciones: Llegan a las 3');
  });

  it('oculta las filas sin dato', () => {
    const w = montar({ servicio: { ...VACIO, convenio: 'COOMEVA' } });
    expect(w.find('[data-testid="servicio-convenio"]').exists()).toBe(true);
    for (const id of ['servicio-tipo', 'servicio-exequias', 'servicio-destino', 'servicio-observaciones']) {
      expect(w.find(`[data-testid="${id}"]`).exists()).toBe(false);
    }
    expect(w.text()).not.toContain('Sin datos del servicio');
  });

  it('un servicio sin ningún dato dice Sin datos del servicio', () => {
    const w = montar({ servicio: VACIO });
    expect(texto(w, 'datos-servicio')).toBe('Sin datos del servicio');
  });

  it('sin servicio y sin cargar no muestra nada', () => {
    const w = montar({ servicio: null });
    expect(w.text()).toBe('');
    expect(w.find('[data-testid="datos-servicio"]').exists()).toBe(false);
  });

  it('cargando y sin servicio dice Cargando datos del servicio…', () => {
    const w = montar({ servicio: null, cargando: true });
    expect(texto(w, 'servicio-cargando')).toBe('Cargando datos del servicio…');
  });

  it('cargando con datos anteriores sigue mostrando los datos', () => {
    const w = montar({ servicio: COMPLETO, cargando: true });
    expect(w.find('[data-testid="servicio-cargando"]').exists()).toBe(false);
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: COOMEVA');
  });

  it('la fecha dice hoy, mañana o la fecha corta', () => {
    const w = montar({ servicio: { ...VACIO, exequias: [
      EXQ({ fecha: '2026-11-30' }), EXQ({ fecha: '2026-12-01' }), EXQ({ fecha: '2026-12-04' })
    ] } });
    const lineas = w.findAll('[data-testid="servicio-exequias"] li').map((li) => li.text());
    expect(lineas).toEqual([
      'Exequia · hoy · 2:30 PM · Parroquia San José',
      'Exequia · mañana · 2:30 PM · Parroquia San José',
      'Exequia · vie. 4 dic · 2:30 PM · Parroquia San José'
    ]);
  });

  it('marca (ERP) las exequias que vienen del ERP y omite las partes vacías', () => {
    const w = montar({ servicio: { ...VACIO, exequias: [
      EXQ({ origen: 'ERP', fecha: null, hora: '', lugar: 'PARROQUIA SAN JOSE' })
    ] } });
    expect(w.find('[data-testid="servicio-exequias"] li').text()).toBe('Exequia · PARROQUIA SAN JOSE (ERP)');
  });

  it('el destino con una sola parte muestra la que haya', () => {
    expect(texto(montar({ servicio: { ...VACIO, destino_final: { tipo: 'Cremación', lugar: null } } }), 'servicio-destino'))
      .toBe('Destino final: Cremación');
    expect(texto(montar({ servicio: { ...VACIO, destino_final: { tipo: null, lugar: 'JARDINES DE PAMPLONA' } } }), 'servicio-destino'))
      .toBe('Destino final: JARDINES DE PAMPLONA');
  });

  it('las observaciones largas se recortan y Ver más / Ver menos cambia aria-expanded', async () => {
    const w = montar({ servicio: { ...VACIO, observaciones: 'x'.repeat(161) } });
    const parrafo = () => w.find('[data-testid="servicio-observaciones"] p');
    const boton = () => w.find('[data-testid="ver-mas"]');
    expect(parrafo().classes()).toContain('line-clamp-3');
    expect(parrafo().classes()).toContain('whitespace-pre-line');
    expect(boton().text()).toBe('Ver más');
    expect(boton().attributes('aria-expanded')).toBe('false');
    await boton().trigger('click');
    expect(boton().text()).toBe('Ver menos');
    expect(boton().attributes('aria-expanded')).toBe('true');
    expect(parrafo().classes()).not.toContain('line-clamp-3');
  });

  it('más de 3 líneas también cuenta como largo', () => {
    const w = montar({ servicio: { ...VACIO, observaciones: 'a\nb\nc\nd' } });
    expect(w.find('[data-testid="ver-mas"]').exists()).toBe(true);
  });

  it('un texto corto no lleva Ver más ni recorte', () => {
    const w = montar({ servicio: { ...VACIO, observaciones: 'x'.repeat(160) } });
    expect(w.find('[data-testid="ver-mas"]').exists()).toBe(false);
    expect(w.find('[data-testid="servicio-observaciones"] p').classes()).not.toContain('line-clamp-3');
  });
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `npx vitest run src/components/salas/__tests__/DatosServicio.spec.js`
Expected: FAIL, porque no se encuentra el componente.

- [ ] **Step 3: Implementar**

Create `src/components/salas/DatosServicio.vue`:

```vue
<script setup>
/**
 * DatosServicio.vue — plan, exequias, destino final y observaciones de un
 * homenaje en sala (spec 2026-11-30, bloque 3). Solo muestra: los datos llegan
 * de GET /sv/salas/homenajes/servicios. Sin servicio y sin cargar no pinta
 * nada: en ese caso la pantalla ya muestra el aviso de la falla.
 */
import { ref, computed } from 'vue';
import dayjs from 'dayjs';
import 'dayjs/locale/es';

const props = defineProps({
  servicio: { type: Object, default: null },
  cargando: { type: Boolean, default: false }
});

const LARGO_OBSERVACIONES = 160;
const LINEAS_OBSERVACIONES = 3;

const abierto = ref(false);

function fechaCorta(fecha) {
  if (!fecha) return '';
  const dia = dayjs(fecha);
  const hoy = dayjs();
  if (dia.isSame(hoy, 'day')) return 'hoy';
  if (dia.isSame(hoy.add(1, 'day'), 'day')) return 'mañana';
  return dia.locale('es').format('ddd D MMM');
}

function lineaExequia(e) {
  const linea = [e.tipo, fechaCorta(e.fecha), e.hora, e.lugar].filter(Boolean).join(' · ');
  return e.origen === 'ERP' ? `${linea} (ERP)` : linea;
}

const exequias = computed(() => (props.servicio?.exequias || []).map(lineaExequia));

const destino = computed(() => {
  const d = props.servicio?.destino_final;
  return d ? [d.tipo, d.lugar].filter(Boolean).join(' — ') : '';
});

const observacionLarga = computed(() => {
  const t = props.servicio?.observaciones || '';
  return t.length > LARGO_OBSERVACIONES || t.split('\n').length > LINEAS_OBSERVACIONES;
});

const vacio = computed(() => {
  const s = props.servicio;
  return !s.convenio && !s.tipo_servicio && !exequias.value.length && !destino.value && !s.observaciones;
});
</script>

<template>
  <p v-if="cargando && !servicio" data-testid="servicio-cargando" class="text-xs text-text3 italic">
    Cargando datos del servicio…
  </p>
  <div v-else-if="servicio" data-testid="datos-servicio" class="text-xs text-text2 space-y-1">
    <p v-if="vacio" class="text-text3">Sin datos del servicio</p>
    <template v-else>
      <div v-if="servicio.convenio" data-testid="servicio-convenio">
        <span class="text-text3">Convenio:</span> {{ servicio.convenio }}
      </div>
      <div v-if="servicio.tipo_servicio" data-testid="servicio-tipo">
        <span class="text-text3">Tipo de servicio:</span> {{ servicio.tipo_servicio }}
      </div>
      <div v-if="exequias.length" data-testid="servicio-exequias">
        <span class="text-text3">Exequias:</span>
        <ul class="space-y-0.5">
          <li v-for="(linea, i) in exequias" :key="i">{{ linea }}</li>
        </ul>
      </div>
      <div v-if="destino" data-testid="servicio-destino">
        <span class="text-text3">Destino final:</span> {{ destino }}
      </div>
      <div v-if="servicio.observaciones" data-testid="servicio-observaciones">
        <span class="text-text3">Observaciones:</span>
        <p class="whitespace-pre-line break-words" :class="{ 'line-clamp-3': observacionLarga && !abierto }">{{ servicio.observaciones }}</p>
        <button v-if="observacionLarga" type="button" data-testid="ver-mas"
                class="text-sage font-semibold"
                :aria-expanded="abierto ? 'true' : 'false'"
                @click="abierto = !abierto">{{ abierto ? 'Ver menos' : 'Ver más' }}</button>
      </div>
    </template>
  </div>
</template>
```

- [ ] **Step 4: Verificar que pasan**

Run: `npx vitest run src/components/salas/__tests__/DatosServicio.spec.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/salas/DatosServicio.vue src/components/salas/__tests__/DatosServicio.spec.js
git commit -m "feat(prenec): componente con los datos del servicio de un homenaje en sala

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 5: Pantalla de salas — segunda petición, aviso y datos en cada tarjeta

Worktree del frontend.

**Files:**
- Modify: `src/api/salasApi.js`
- Modify: `src/views/prenecesidad/SalasVelacion.vue`
- Test: `src/views/prenecesidad/__tests__/SalasVelacion.spec.js`

**Interfaces:**
- Consumes (Task 4): `DatosServicio` desde `@/components/salas/DatosServicio.vue`, con props `servicio` y `cargando`.
- Consumes (API, Task 3): `GET /salas/homenajes/servicios`, que responde `{ success: true, data: { erp_error, servicios } }`.
- Produces: `salasApi.servicios() → Promise<{ success, data: { erp_error, servicios } }>`.

- [ ] **Step 1: Pruebas que fallan**

En `src/views/prenecesidad/__tests__/SalasVelacion.spec.js`:

- El mock de la API pasa a ser:

```js
vi.mock('@/api/salasApi', () => ({ salasApi: { listar: vi.fn(), atender: vi.fn(), servicios: vi.fn() } }));
```

- Después de `import AtenderContratanteModal from '@/components/salas/AtenderContratanteModal.vue';` agrega:

```js
import { useToastStore } from '@/stores/useToastStore';
```

- Después de la función `factory()` agrega:

```js
const SERVICIO = (extra = {}) => ({ tipo_servicio: null, convenio: null, destino_final: null, observaciones: null, exequias: [], ...extra });
const RESP = (servicios, erpError = null) => ({ success: true, data: { erp_error: erpError, servicios } });
function diferido() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const recargar = (w) => w.findAll('button').find((b) => b.text() === 'Recargar').trigger('click');
```

- El `beforeEach` pasa a ser:

```js
  beforeEach(() => {
    vi.clearAllMocks();
    salasApi.listar.mockResolvedValue({ success: true, data: LISTA });
    salasApi.servicios.mockResolvedValue(RESP({}));
  });
```

- Al final del `describe('SalasVelacion', …)` agrega:

```js
  it('pide los datos del servicio después de la lista y los pone en la tarjeta', async () => {
    salasApi.servicios.mockResolvedValue(RESP({ 55: SERVICIO({ convenio: 'COOMEVA', tipo_servicio: 'PLAN EXEQUIAL' }) }));
    const w = factory();
    await flushPromises();
    expect(salasApi.listar.mock.invocationCallOrder[0]).toBeLessThan(salasApi.servicios.mock.invocationCallOrder[0]);
    const tarjeta = w.find('[data-testid="homenaje-55"]');
    expect(tarjeta.find('[data-testid="datos-servicio"]').exists()).toBe(true);
    expect(tarjeta.text()).toContain('Convenio: COOMEVA');
    expect(tarjeta.text()).toContain('Tipo de servicio: PLAN EXEQUIAL');
    const html = tarjeta.html();
    expect(html.indexOf('Contrato C-9')).toBeLessThan(html.indexOf('datos-servicio'));
    expect(html.indexOf('datos-servicio')).toBeLessThan(html.indexOf('Contratante:'));
    expect(w.find('[data-testid="aviso-servicios"]').exists()).toBe(false);
  });

  it('si la lista falla no pide los datos del servicio', async () => {
    salasApi.listar.mockRejectedValue(new Error('500'));
    factory();
    await flushPromises();
    expect(salasApi.servicios).not.toHaveBeenCalled();
  });

  it('mientras llegan, las tarjetas dicen Cargando datos del servicio…', async () => {
    const pendiente = diferido();
    salasApi.servicios.mockReturnValueOnce(pendiente.promise);
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Cargando datos del servicio…');
    expect(w.find('[data-testid="homenaje-57"]').text()).toContain('Cargando datos del servicio…');
    pendiente.resolve(RESP({ 55: SERVICIO({ convenio: 'COOMEVA' }) }));
    await flushPromises();
    expect(w.text()).not.toContain('Cargando datos del servicio…');
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Convenio: COOMEVA');
  });

  it('al recargar, una tarjeta que ya tenía datos los conserva mientras llegan los nuevos', async () => {
    const pendiente = diferido();
    salasApi.servicios
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ convenio: 'COOMEVA' }) }))
      .mockReturnValueOnce(pendiente.promise);
    const w = factory();
    await flushPromises();
    await recargar(w);
    await flushPromises();
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Convenio: COOMEVA');
    expect(w.find('[data-testid="homenaje-55"]').text()).not.toContain('Cargando datos del servicio…');
    expect(w.find('[data-testid="homenaje-57"]').text()).toContain('Cargando datos del servicio…');
    pendiente.resolve(RESP({}));
    await flushPromises();
  });

  it('una respuesta vieja no pisa a la nueva', async () => {
    const vieja = diferido();
    const nueva = diferido();
    salasApi.servicios.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
    const w = factory();
    await flushPromises();
    await recargar(w);
    await flushPromises();
    expect(salasApi.servicios).toHaveBeenCalledTimes(2);
    nueva.resolve(RESP({ 55: SERVICIO({ convenio: 'NUEVO' }) }));
    await flushPromises();
    vieja.resolve(RESP({ 55: SERVICIO({ convenio: 'VIEJO' }) }, 'No se pudieron leer los datos del ERP.'));
    await flushPromises();
    const tarjeta = w.find('[data-testid="homenaje-55"]').text();
    expect(tarjeta).toContain('Convenio: NUEVO');
    expect(tarjeta).not.toContain('VIEJO');
    expect(w.find('[data-testid="aviso-servicios"]').exists()).toBe(false);
  });

  it('con erp_error muestra un solo aviso arriba y Reintentar pide solo los datos del servicio', async () => {
    salasApi.servicios
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ exequias: [
        { origen: 'H360', tipo: 'Exequia', fecha: null, hora: '2:30 PM', lugar: 'Parroquia San José' }
      ] }) }, 'No se pudieron leer los datos del ERP.'))
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ convenio: 'COOMEVA' }) }));
    const w = factory();
    await flushPromises();
    const avisos = w.findAll('[data-testid="aviso-servicios"]');
    expect(avisos).toHaveLength(1);
    expect(avisos[0].attributes('role')).toBe('status');
    expect(avisos[0].text()).toContain('No se pudieron leer los datos del ERP. Las exequias de H360 sí se muestran.');
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Exequia · 2:30 PM · Parroquia San José');
    await w.find('[data-testid="reintentar-servicios"]').trigger('click');
    await flushPromises();
    expect(salasApi.listar).toHaveBeenCalledTimes(1);
    expect(salasApi.servicios).toHaveBeenCalledTimes(2);
    expect(w.find('[data-testid="aviso-servicios"]').exists()).toBe(false);
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Convenio: COOMEVA');
  });

  it('si la petición falla entera muestra su aviso, sin toast, y conserva los datos anteriores', async () => {
    salasApi.servicios
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ convenio: 'COOMEVA' }) }))
      .mockRejectedValueOnce(new Error('Network Error'));
    const w = factory();
    await flushPromises();
    await recargar(w);
    await flushPromises();
    expect(w.find('[data-testid="aviso-servicios"]').text()).toContain('No se pudieron cargar los datos del servicio.');
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Convenio: COOMEVA');
    const toast = useToastStore();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('con el aviso visible, atender, abrir ficha y registrar visita siguen funcionando', async () => {
    salasApi.servicios.mockResolvedValue(RESP({}, 'No se pudieron leer los datos del ERP.'));
    salasApi.atender.mockResolvedValue({ success: true, data: {
      prosp_id: 901, prosp_area_id: 1, prosp_grupo_id: 1, es_mio: false, creado: false,
      persona_nombre: 'Marta Gomez', persona_telefono: '3001234567',
      resumen: { duenio_nombre: 'Carmen Contreras', estado_nombre: 'Contactado', prox_gestion_fecha: null, ultima_gestion: null }
    } });
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="aviso-servicios"]').exists()).toBe(true);
    await w.find('[data-testid="btn-atender-55"]').trigger('click');
    expect(w.findComponent(AtenderContratanteModal).props('open')).toBe(true);
    await w.find('[data-testid="btn-ficha-56"]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 900 }, query: { homenaje: 56 } });
    await w.find('[data-testid="btn-visita-57"]').trigger('click');
    await flushPromises();
    expect(w.findComponent(RegistrarGestion).props('open')).toBe(true);
  });
```

- [ ] **Step 2: Verificar que fallan**

Run: `npx vitest run src/views/prenecesidad/__tests__/SalasVelacion.spec.js`
Expected: FAIL en los tests nuevos. Los que ya existían siguen en verde.

- [ ] **Step 3: API**

En `src/api/salasApi.js`, agrega después de `listar`:

```js
  servicios:       ()            => api.get('/salas/homenajes/servicios').then(r => r.data),
```

- [ ] **Step 4: Pantalla**

En `src/views/prenecesidad/SalasVelacion.vue`:

- El comentario del encabezado pasa a ser:

```js
/**
 * SalasVelacion.vue — homenajes en curso en las salas de velación (Homenajes360)
 * para que los asesores de Prenecesidad atiendan al contratante y registren visitas.
 * Cada tarjeta muestra además los datos del servicio (plan, exequias, destino
 * final y observaciones), que llegan en una segunda petición: la lista no los espera.
 */
```

- Después de `import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';` agrega:

```js
import DatosServicio from '@/components/salas/DatosServicio.vue';
```

- Después de `const CODIGOS_RECARGA = …;` agrega:

```js
const AVISO_ERP = 'No se pudieron leer los datos del ERP. Las exequias de H360 sí se muestran.';
const AVISO_FALLA = 'No se pudieron cargar los datos del servicio.';
```

- Después de `const visita = ref(null); …` agrega:

```js
const servicios = ref({});          // datos del servicio por id de homenaje
const cargandoServicios = ref(false);
const avisoServicios = ref(null);
let pedidoServicios = 0;            // solo se aplica la respuesta de la última petición
```

- `cargar()` pasa a ser (más abajo va `cargarServicios()`):

```js
async function cargar() {
  cargando.value = true;
  try {
    homenajes.value = (await salasApi.listar()).data || [];
  } catch (e) {
    notify(e);
    return;
  } finally {
    cargando.value = false;
  }
  cargarServicios();
}

// Los datos anteriores se quedan hasta que llegan los nuevos: así una recarga
// después de atender no hace parpadear las tarjetas. Sin toast: el aviso de
// arriba dice qué pasó y deja reintentar.
async function cargarServicios() {
  const pedido = ++pedidoServicios;
  cargandoServicios.value = true;
  try {
    const { erp_error: erpError, servicios: datos } = (await salasApi.servicios()).data;
    if (pedido !== pedidoServicios) return;
    servicios.value = datos || {};
    avisoServicios.value = erpError ? AVISO_ERP : null;
  } catch {
    if (pedido !== pedidoServicios) return;
    avisoServicios.value = AVISO_FALLA;
  } finally {
    if (pedido === pedidoServicios) cargandoServicios.value = false;
  }
}
```

- En el template, entre el bloque del encabezado (el `div` con el título y el botón "Recargar") y el `<EmptyState …>`, agrega:

```vue
    <div v-if="avisoServicios" data-testid="aviso-servicios" role="status"
         class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ avisoServicios }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="reintentar-servicios"
                  :loading="cargandoServicios" @click="cargarServicios">Reintentar</BaseButton>
    </div>
```

- En la tarjeta, justo después de la línea `<div v-if="h.contrato" class="text-xs text-text3">Contrato {{ h.contrato }}</div>`, agrega:

```vue
        <DatosServicio :servicio="servicios[h.id] || null" :cargando="cargandoServicios" />
```

Lo demás del archivo no cambia.

- [ ] **Step 5: Verificar que pasan**

Run: `npx vitest run src/views/prenecesidad/__tests__/SalasVelacion.spec.js src/components/salas/__tests__/DatosServicio.spec.js`
Expected: PASS en las dos.

Run: `npx vitest run` y `npm run build`
Expected: toda la suite en verde y el build sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/api/salasApi.js src/views/prenecesidad/SalasVelacion.vue src/views/prenecesidad/__tests__/SalasVelacion.spec.js
git commit -m "feat(prenec): datos del servicio en las tarjetas de salas de velación

La lista sale como antes y los datos del servicio llegan en una segunda
petición. Si el ERP falla, un solo aviso arriba deja reintentar y las
tarjetas siguen sirviendo para atender.

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 6: Verificación completa (la hace el controlador, no un subagente)

- [ ] **Step 1: Suites completas**
  - Backend: `npx jest 2>&1 | tail -40` en el worktree del backend. Solo pueden fallar las suites de base o las intermitentes de las Global Constraints.
  - Frontend: `npx vitest run` y `npm run build` en el worktree del frontend.
- [ ] **Step 2: Huella de la licencia**
  - El comando del Step 1 de la Task 1 debe dar `2d486ed1d787c79c864a38032740a0119c634565bb6688cb5c0a63bc37fb64be 4931`.
- [ ] **Step 3: Docker**
  - Base: `mysql:8.0` en `127.0.0.1:33064`, con `--tmpfs /var/lib/mysql`, `MYSQL_ROOT_PASSWORD=prueba-local` y `MYSQL_DATABASE=serfuweb`.
  - Tablas:
    - las de sv, sincronizadas con `SET GLOBAL FOREIGN_KEY_CHECKS=0`;
    - las de H360 que se leen: `sedes`, `salas_velacion`, `asistencias` (con `nombre_contacto` y `telefono_contacto`), `homenajes_sala` y `exequias`, esta última con `tipo`, `fecha DATE`, `hora TIME`, `lugar`, `parroquia` y `estado`.
  - Datos:
    - catálogos de Prenecesidad y un asesor;
    - tres homenajes: dos en curso (uno con contrato y otro sin contrato) y uno `FINALIZADO`;
    - exequias:
      - una `CANCELADA`;
      - una `CEREMONIA` sin hora y con parroquia;
      - dos `EXEQUIA`, con horas `14:30:00` y `09:00:00`, en días distintos y cargadas en desorden.
  - Se llama a `salas.service.servicios(asesor)` con `KS_*` vacías. Se espera:
    - dos entradas, sin el homenaje finalizado;
    - `erp_error` igual a `'No se pudieron leer los datos del ERP.'`;
    - las exequias de H360 ordenadas por fecha y hora, con la `CANCELADA` excluida;
    - la fecha como `'YYYY-MM-DD'` y las horas como `'2:30 PM'` y `'9:00 AM'`;
    - `hora: ''` y la parroquia como lugar en la ceremonia.
  - Se llama con un usuario de otra área. Se espera 403 `FORBIDDEN`.
  - Al terminar: `docker rm -fv`.
- [ ] **Step 4: Consulta del ERP para el usuario (opcional)**
  - Se deja en el scratchpad `salas-erp/consulta_erp.sql`: la consulta de `consultaResumen` con `DECLARE @p_c0 varchar(20) = '<contrato>';` al inicio.
  - Se entrega solo si el usuario tiene un cliente SQL con lectura al ERP.
- [ ] **Step 5: Revisión final de toda la rama**
  - La revisión final la hace el revisor de código.
  - Después se pasa a la publicación con el sí del usuario. El orden es backend (`deploy-mantix`) y después GenFlow, como dice la sección 4 del spec.
