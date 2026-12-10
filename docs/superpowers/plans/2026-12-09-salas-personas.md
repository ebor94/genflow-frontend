# Salas: ser querido, contratante y solicitante — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En `/prenec/salas`, cada tarjeta muestra el ser querido y el contratante del ERP Karingsoft, y el solicitante de Homenajes360. "Atender contratante" crea el cliente con el contratante del ERP o, sin él, con el solicitante.

**Architecture:**
- La lista de homenajes sigue saliendo solo de H360.
- La consulta del ERP que ya llena las tarjetas (`GET /api/sv/salas/homenajes/servicios`) trae además el ser querido y el contratante.
- Al atender, el backend vuelve a leer el contratante en el ERP (`datosServicio.contratanteDe`) antes de abrir la transacción.
- En GenFlow, la regla de quién es quién vive en un solo lugar: `src/utils/personasSala.js`. La usan la tarjeta y la ventana de atender.

**Tech Stack:** Backend Express 4 + Sequelize 6 + `mssql` (ERP) con Jest y modelos simulados. GenFlow Vue 3 `<script setup>` + Pinia con Vitest, happy-dom y @vue/test-utils.

**Spec:** `docs/superpowers/specs/2026-12-09-salas-personas-design.md` (en el worktree de GenFlow).

## Global Constraints

- **Dónde se trabaja:**
  - Backend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-salas-personas`, rama `feat/salas-personas`, desde `origin/main` 3a271bf.
  - GenFlow: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-salas-personas`, rama `feat/salas-personas`, desde `main` 35f5bb1.
  - El checkout principal de `mantix-backend` es de otra sesión: no se toca.
- **Nada se conecta:**
  - Nunca se conecta al ERP ni a la base.
  - Nunca se arranca `server.js` ni `sequelize.sync`.
  - Las pruebas usan los dobles que ya traen los archivos de prueba.
- **Logs:** no llevan nombres ni teléfonos, solo identificadores. El log de atender termina en `origen=ERP` u `origen=H360`.
- **Regla de quién se atiende** (backend y GenFlow por igual):
  - Si el contratante del ERP tiene nombre (no vacío tras recortar), se atiende a él.
  - Si no, se atiende al contacto de H360 (`contratante_nombre` y `contratante_telefono` de la lista: el solicitante).
  - Nunca se completa el teléfono del contratante del ERP con el del solicitante.
- **Nombres que no cambian:** los campos `contratante_nombre` y `contratante_telefono` de la lista de homenajes conservan su nombre.
- **Textos de la interfaz, exactos:**
  - `Contratante:`
  - `Solicitante:`
  - `Cargando…`
  - `Sin datos del ERP`
  - `Sin nombre registrado`
  - `Sin teléfono registrado`
  - `Sin contratante en el ERP: se atiende al solicitante.`
  - `Nombre del contratante` / `Nombre del solicitante`
  - `Escribe el nombre y el teléfono del contratante` / `Escribe el nombre y el teléfono del solicitante`
  - `Completa los datos del contratante para crear el cliente.` / `Completa los datos del solicitante para crear el cliente.`
- **"Cargando…" en la línea Contratante:** aparece con la misma condición que el "Cargando datos del servicio…" de `DatosServicio`: `cargandoServicios && !servicios[h.id]`. Así, al recargar, una tarjeta que ya tenía datos los conserva.
- **Botón "Atender contratante":** `:disabled="cargandoServicios"`.
- **Estilo:** cada archivo conserva el suyo. `karingsoft.service.js` y `karingsoft.resumen.test.js` van **sin punto y coma**. `datosServicio.js`, `salas.service.js` y sus pruebas van **con punto y coma**.
- **Commits:**
  - Cada uno termina con la línea `Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>`, donde `<Modelo>` es el nombre del modelo que hace el commit (Haiku, Sonnet u Opus).
  - Sin push.
- **Fallas que ya estaban en el backend (no son de este trabajo):**
  - `src/masajes/__tests__/adapters.n8n.test.js`
  - `src/masajes/__tests__/adapters.test.js`
  - `tests/afiliadoEmpresaAccess.test.js`
  - `tests/invitacion.service.test.js`
  - `tests/publicEventos.routes.test.js` a veces se pasa del tiempo cuando corre en paralelo; solo, pasa.

---

## Archivos

| Repo | Archivo | Qué cambia |
|---|---|---|
| backend | `src/h360/services/karingsoft.service.js` | `consultaResumen` lee `ser_querido` (fallecido, misma expresión del R-56); `armarResumen` lo entrega; comentarios del contratante |
| backend | `src/h360/services/__tests__/karingsoft.resumen.test.js` | pruebas de `ser_querido` |
| backend | `src/sv/services/datosServicio.js` | Salas pide el contratante; `armar` entrega `ser_querido` y `contratante`; nueva `contratanteDe` |
| backend | `tests/datosServicio.test.js` | pruebas de lo anterior |
| backend | `src/sv/services/salas.service.js` | `atender` atiende al contratante del ERP o al solicitante; `clienteDe` agrega `nombre` |
| backend | `src/sv/services/homenajesSala.repo.js` | comentario: `contratante_*` es el solicitante |
| backend | `tests/salas.service.test.js` | pruebas de lo anterior |
| GenFlow | `src/utils/personasSala.js` (nuevo) | la regla de quién es quién |
| GenFlow | `src/utils/__tests__/personasSala.spec.js` (nuevo) | sus pruebas |
| GenFlow | `src/components/salas/AtenderContratanteModal.vue` | prop `servicio`; muestra a quien se atiende |
| GenFlow | `src/components/salas/__tests__/AtenderContratanteModal.spec.js` | pruebas |
| GenFlow | `src/components/salas/GestionesSalaModal.vue` | encabezado con `homenaje.cliente.nombre` |
| GenFlow | `src/components/salas/__tests__/GestionesSalaModal.spec.js` | pruebas |
| GenFlow | `src/views/prenecesidad/SalasVelacion.vue` | título, líneas Contratante y Solicitante, botón, prop a la ventana |
| GenFlow | `src/views/prenecesidad/__tests__/SalasVelacion.spec.js` | pruebas |

Orden: Tareas 1 → 2 → 3 (backend), luego 4 → 5 → 6 → 7 (GenFlow). La 5 va antes de la 7 porque la prueba de la tarjeta lee el prop `servicio` del stub de la ventana, y ese stub solo lo tiene si la ventana real lo declara.

---

### Task 1: ERP — el ser querido en el resumen de la orden

**Files:**
- Modify: `src/h360/services/karingsoft.service.js` (`consultaResumen` ~l. 789, `armarResumen` ~l. 819, JSDoc de `resumenServicios` ~l. 844)
- Test: `src/h360/services/__tests__/karingsoft.resumen.test.js`

(Rutas relativas al worktree del backend.)

**Interfaces:**
- Produces: cada orden de `karingsoft.resumenServicios(contratos, opciones)` trae siempre `ser_querido: string | null`, con o sin `{ conContratante: true }`. Lo demás no cambia.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `karingsoft.resumen.test.js`:

a) Debajo de la constante `LUGAR_DESTINO` (l. 49), agregar:

```js
// La expresión del nombre del fallecido, con los espacios colapsados. El resumen
// y la pantalla de duelo (R-56) deben usar exactamente esta.
const NOMBRE_FALLECIDO = "LTRIM(RTRIM( LTRIM(RTRIM(ISNULL(o.primer_apellido_fallecido,''))) + ' ' + LTRIM(RTRIM(ISNULL(o.segundo_apellido_fallecido,''))) + ' ' + LTRIM(RTRIM(ISNULL(o.nombres_fallecido,'')))))"
```

b) En `FILA` (l. 51-56), agregar `ser_querido: 'PEREZ GOMEZ LUIS',` antes de `...extra`:

```js
const FILA = (extra = {}) => ({
  orden_servicio: '42652', tipo_servicio: 'PLAN EXEQUIAL', convenio: 'COOMEVA',
  destino_codigo: 'I', observaciones: 'Llegan a las 3',
  exequia_lugar: 'PARROQUIA SAN JOSE', exequia_fecha: '2026-12-04', exequia_hora_cruda: '230PM',
  destino_lugar: 'JARDINES LOS OLIVOS', ser_querido: 'PEREZ GOMEZ LUIS', ...extra
})
```

c) En la prueba `'arma el resumen por contrato, sin espacios en la clave'` (l. 167-178), el objeto esperado agrega `ser_querido`:

```js
  test('arma el resumen por contrato, sin espacios en la clave', async () => {
    filas = [FILA({ orden_servicio: '42652  ' })]
    expect(await ks.resumenServicios(['42652'])).toEqual({
      '42652': {
        tipo_servicio: 'PLAN EXEQUIAL',
        convenio: 'COOMEVA',
        destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
        observaciones: 'Llegan a las 3',
        exequia: { fecha: '2026-12-04', hora: '2:30 PM', lugar: 'PARROQUIA SAN JOSE' },
        ser_querido: 'PEREZ GOMEZ LUIS',
      },
    })
  })
```

d) Al final del archivo, un `describe` nuevo:

```js
describe('resumenServicios: ser querido (spec 2026-12-09)', () => {
  test('lee el nombre del fallecido con la misma expresión de la pantalla de duelo', async () => {
    await ks.resumenServicios(['A-1'])
    expect(plano(consultas[0].sql)).toContain(`${NOMBRE_FALLECIDO} AS ser_querido`)
    consultas.length = 0
    await ks.resumenServicios(['A-1'], { conContratante: true })
    expect(plano(consultas[0].sql)).toContain(`${NOMBRE_FALLECIDO} AS ser_querido`)
    consultas.length = 0
    await ks.ordenesDelRango('2026-11-04', '2026-11-05')
    expect(plano(consultas[0].sql)).toContain(`${NOMBRE_FALLECIDO} AS nombre_ser_querido`)
  })

  test('entrega el ser querido con los espacios colapsados', async () => {
    filas = [FILA({ ser_querido: ' PEREZ  LUIS CARLOS ' })]
    const r = await ks.resumenServicios(['42652'])
    expect(r['42652'].ser_querido).toBe('PEREZ LUIS CARLOS')
  })

  test.each([[null], [''], ['   ']])('con %p el ser querido es null', async (valor) => {
    filas = [FILA({ ser_querido: valor })]
    const r = await ks.resumenServicios(['42652'])
    expect(r['42652'].ser_querido).toBeNull()
  })
})
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest src/h360/services/__tests__/karingsoft.resumen.test.js`
Expected: FAIL en `arma el resumen por contrato…`, `lee el nombre del fallecido…`, `entrega el ser querido…` y los tres `con … el ser querido es null`. Las demás pasan.

- [ ] **Step 3: Implementar**

En `karingsoft.service.js`:

a) En `consultaResumen`, la columna va justo después de `observaciones`. Así `AS destino_lugar` sigue pegado a las columnas del contratante, como exige la prueba que ya existe.

```js
SELECT o.orden_servicio,
       RTRIM(o.descripcion_tipos_servicio)       AS tipo_servicio,
       RTRIM(o.descripcion_convenio)             AS convenio,
       o.inhumacion                              AS destino_codigo,
       o.observaciones                           AS observaciones,
       ${NOMBRE_SQL} AS ser_querido,
       ex.tercero_nombre                         AS exequia_lugar,
```

(El resto de la consulta queda igual.)

b) En `armarResumen`, dentro del objeto `resumen`, después de `exequia`:

```js
    exequia:       exequia.fecha || exequia.hora || exequia.lugar ? exequia : null,
    // Sin segundo apellido quedan dos espacios en medio del nombre.
    ser_querido:   textoONull(String(fila.ser_querido ?? '').replace(/\s+/g, ' ')),
  }
```

c) En el JSDoc de `resumenServicios`, después del párrafo que empieza con "Devuelve un objeto con el contrato", agregar:

```
 * Cada orden trae ser_querido: el nombre del fallecido con la misma expresión
 * de la pantalla de duelo (NOMBRE_SQL), o null (spec 2026-12-09).
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest src/h360/services/__tests__/karingsoft.resumen.test.js src/h360/services/__tests__/karingsoft.duelo.test.js`
Expected: PASS, todas.

- [ ] **Step 5: Commit**

```bash
git add src/h360/services/karingsoft.service.js src/h360/services/__tests__/karingsoft.resumen.test.js
git commit -m "feat(h360): el resumen de la orden trae el nombre del ser querido

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `datosServicio` — Salas recibe ser querido y contratante; `contratanteDe` para atender

**Files:**
- Modify: `src/sv/services/datosServicio.js`
- Modify: `src/h360/services/karingsoft.service.js` (solo el comentario de `CONTRATANTE_COLUMNAS` ~l. 766-770 y una línea del JSDoc de `resumenServicios`)
- Test: `tests/datosServicio.test.js`

**Interfaces:**
- Consumes: `karingsoft.resumenServicios(contratos, { conContratante: true })`. Cada orden trae `ser_querido` (Task 1) y `contratante: { nombre, telefono } | null`.
- Produces:
  - `datosServicio.armar(homenajes)` → `{ erp_error, servicios }`. Cada `servicios[id]` trae lo de hoy (`tipo_servicio, convenio, destino_final, observaciones, exequias`) más `ser_querido: string|null` y `contratante: { nombre, telefono }|null`.
  - `datosServicio.contratanteDe(contrato: string|null)` → `Promise<{ nombre, telefono } | null>`. Nunca lanza.
  - `datosServicio.deContrato` no cambia.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/datosServicio.test.js`:

a) `VACIO` (l. 15) agrega los dos campos:

```js
const VACIO = {
  tipo_servicio: null, convenio: null, destino_final: null, observaciones: null, exequias: [],
  ser_querido: null, contratante: null
};
```

b) En `'copia la orden del ERP que corresponde a su contrato'` (l. 41-49), el esperado:

```js
    expect(r.servicios[55]).toEqual({
      tipo_servicio: 'PLAN EXEQUIAL', convenio: 'COOMEVA',
      destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
      observaciones: 'Llegan a las 3', exequias: [],
      ser_querido: null, contratante: null
    });
```

c) En `'pide exequias sin asistencias repetidas…'` (l. 91):

```js
    expect(ks.resumenServicios).toHaveBeenCalledWith(['C-55'], { conContratante: true });
```

d) Dentro de `describe('datosServicio.armar')`, después de `'copia la orden del ERP…'`:

```js
  test('cada homenaje trae el ser querido y el contratante de su orden (spec 2026-12-09)', async () => {
    ks.resumenServicios.mockResolvedValue({
      'C-55': ORDEN({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' } })
    });
    const r = await datosServicio.armar([H(55), H(56, { contrato: 'C-OTRO' })]);
    expect(r.servicios[55].ser_querido).toBe('PEREZ GOMEZ LUIS');
    expect(r.servicios[55].contratante).toEqual({ nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' });
    expect(r.servicios[56].ser_querido).toBeNull();
    expect(r.servicios[56].contratante).toBeNull();
  });
```

e) Dentro de `describe('datosServicio.deContrato')`, al final:

```js
  test('el servicio de la ficha no trae el ser querido ni el contratante de la orden', async () => {
    ks.resumenServicios.mockResolvedValue({ 42662: ORDEN({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE }) });
    const r = await datosServicio.deContrato('42662');
    expect(r.servicio).not.toHaveProperty('ser_querido');
    expect(r.servicio).not.toHaveProperty('contratante');
    expect(r.contratante).toEqual(CONTRATANTE);
  });
```

f) Al final del archivo, un `describe` nuevo:

```js
describe('datosServicio.contratanteDe (spec 2026-12-09)', () => {
  const CONTRATANTE = { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' };

  test('devuelve el contratante de la orden y pide el resumen con el contratante', async () => {
    ks.resumenServicios.mockResolvedValue({ 'C-9': ORDEN({ contratante: CONTRATANTE }) });
    expect(await datosServicio.contratanteDe(' C-9 ')).toEqual(CONTRATANTE);
    expect(ks.resumenServicios).toHaveBeenCalledWith(['C-9'], { conContratante: true });
    expect(logger.info).toHaveBeenCalledWith(expect.stringMatching(/^\[SALA_ATENDER\] erp n=1 ms=\d+$/));
  });

  test('orden sin contratante o que el ERP no conoce: null', async () => {
    ks.resumenServicios
      .mockResolvedValueOnce({ 'C-9': ORDEN({ contratante: null }) })
      .mockResolvedValueOnce({});
    expect(await datosServicio.contratanteDe('C-9')).toBeNull();
    expect(await datosServicio.contratanteDe('C-9')).toBeNull();
  });

  test.each([[null], [undefined], [''], ['   ']])('sin contrato (%p) devuelve null sin leer el ERP', async (contrato) => {
    expect(await datosServicio.contratanteDe(contrato)).toBeNull();
    expect(ks.resumenServicios).not.toHaveBeenCalled();
  });

  test('con el ERP sin configurar devuelve null y avisa con su etiqueta', async () => {
    ks.configurado.mockReturnValue(false);
    expect(await datosServicio.contratanteDe('C-9')).toBeNull();
    expect(ks.resumenServicios).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/^\[SALA_ATENDER\] el ERP no está configurado/));
  });

  test('si el ERP falla devuelve null sin lanzar', async () => {
    ks.resumenServicios.mockRejectedValue(new Error('Failed to connect to x:1433 in 15000ms'));
    expect(await datosServicio.contratanteDe('C-9')).toBeNull();
    expect(logger.error).toHaveBeenCalledWith(expect.stringMatching(/^\[SALA_ATENDER\] no se pudieron leer los datos del ERP: /));
  });

  test('si el ERP no responde en 10 s devuelve null', async () => {
    jest.useFakeTimers();
    try {
      ks.resumenServicios.mockReturnValue(new Promise(() => {}));
      const pendiente = datosServicio.contratanteDe('C-9');
      await jest.advanceTimersByTimeAsync(10000);
      expect(await pendiente).toBeNull();
      expect(logger.error).toHaveBeenCalledWith('[SALA_ATENDER] el ERP no respondió en 10 s');
    } finally {
      jest.useRealTimers();
    }
  });

  test('el log no lleva el contratante', async () => {
    ks.resumenServicios.mockResolvedValue({ 'C-9': ORDEN({ contratante: CONTRATANTE }) });
    await datosServicio.contratanteDe('C-9');
    const todo = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls, logger.error.mock.calls]);
    expect(todo).not.toMatch(/MARTA|3001234567/);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/datosServicio.test.js`
Expected:
- FAIL: `una entrada por homenaje…`, `copia la orden del ERP…`, `cada homenaje trae el ser querido…`, `pide exequias sin asistencias…` y todas las de `contratanteDe` (`datosServicio.contratanteDe is not a function`).
- PASS: `el servicio de la ficha no trae…`, que solo resguarda lo que ya existe.

- [ ] **Step 3: Implementar**

En `src/sv/services/datosServicio.js`:

a) Cabecera del archivo: la lista de usos queda así:

```js
 * del ERP Karingsoft. Solo lee. Lo usan:
 *   - la pantalla de salas de Prenecesidad: armar (spec 2026-11-30 y 2026-12-09);
 *   - la ficha del prospecto con número de orden: deContrato (spec 2026-12-01);
 *   - atender una sala: contratanteDe (spec 2026-12-09).
```

b) Las lecturas (reemplazan el comentario y las dos constantes actuales):

```js
// Cómo lee el ERP cada uso. Todos piden el resumen con el contratante de la
// orden (el cotizante); la etiqueta va en los logs.
const LECTURA_SALAS = {
  etiqueta: '[SALA_SERVICIOS]',
  leer: (contratos) => karingsoft.resumenServicios(contratos, { conContratante: true })
};
const LECTURA_PROSPECTO = {
  etiqueta: '[PROSPECTO_ORDEN]',
  leer: (contratos) => karingsoft.resumenServicios(contratos, { conContratante: true })
};
const LECTURA_ATENDER = {
  etiqueta: '[SALA_ATENDER]',
  leer: (contratos) => karingsoft.resumenServicios(contratos, { conContratante: true })
};
```

c) En `armar`, el ciclo final:

```js
  const servicios = {};
  for (const h of homenajes) {
    const contrato = textoONull(h.contrato);
    const orden = (contrato && erp.resumen[contrato]) || null;
    servicios[h.id] = {
      ...servicioDe(orden, exequiasPor.get(h.asistencia_id) || []),
      // Quiénes según el ERP (spec 2026-12-09): el fallecido y el cotizante.
      ser_querido: orden?.ser_querido ?? null,
      contratante: orden?.contratante ?? null
    };
  }
  return { erp_error: erp.error, servicios };
```

d) Después de `deContrato`, la función nueva:

```js
/**
 * El contratante de la orden en el ERP (el cotizante), para atender una sala
 * (spec 2026-12-09). Devuelve { nombre, telefono } o null. Nunca lanza: si el
 * ERP no está configurado, falla o pasa el tope, devuelve null y leerErp deja
 * el motivo en el log. Sin contrato no consulta el ERP.
 */
async function contratanteDe(contrato) {
  const limpio = textoONull(contrato);
  if (!limpio) return null;
  const erp = await leerErp([limpio], LECTURA_ATENDER);
  return erp.resumen[limpio]?.contratante ?? null;
}

module.exports = { armar, deContrato, contratanteDe };
```

(Reemplaza el `module.exports` actual.)

En `src/h360/services/karingsoft.service.js`:

e) El comentario encima de `CONTRATANTE_COLUMNAS` queda así:

```js
/* El contratante de la orden: el cotizante de salas_ordenes, con las mismas
   expresiones de la cabecera del R-34 (CONSULTA_R34_CABECERA), que en
   producción ya se comprobó contra el formato impreso. Como el R-34, toma la
   primera fila del contrato. Lo piden la ficha del prospecto (spec 2026-12-01)
   y la pantalla de salas, también al atender (spec 2026-12-09). Sin la opción
   la consulta no lo lee. */
```

f) En el JSDoc de `resumenServicios`, la línea `Con { conContratante: true } (ficha del prospecto, spec 2026-12-01) cada` pasa a `Con { conContratante: true } (ficha del prospecto y salas) cada`.

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest tests/datosServicio.test.js src/h360/services/__tests__/karingsoft.resumen.test.js tests/prospectoOrdenServicio.datos.test.js tests/prospectosOrdenServicio.routes.test.js tests/salas.routes.test.js`
Expected: PASS, todas.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/datosServicio.js src/h360/services/karingsoft.service.js tests/datosServicio.test.js
git commit -m "feat(sv): Salas recibe el ser querido y el contratante del ERP

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Atender al contratante del ERP o al solicitante; nombre del cliente vinculado

**Files:**
- Modify: `src/sv/services/salas.service.js` (cabecera, `clienteDe` ~l. 70-79, `armar` ~l. 85-94, `atender` ~l. 212-284)
- Modify: `src/sv/services/homenajesSala.repo.js` (comentario sobre `SELECT_HOMENAJE`)
- Test: `tests/salas.service.test.js`

**Interfaces:**
- Consumes: `datosServicio.contratanteDe(contrato)` → `Promise<{ nombre, telefono } | null>` (Task 2).
- Produces:
  - Cada item de `salas.listar` / `salas.obtener` trae `cliente` como `{ prosp_id, nombre: string|null, es_mio, duenio_nombre, estado_nombre }` o `null`.
  - `salas.atender` mantiene su firma y su respuesta.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `tests/salas.service.test.js`:

a) El doble de `datosServicio` (l. 23):

```js
jest.mock('../src/sv/services/datosServicio', () => ({ armar: jest.fn(), contratanteDe: jest.fn() }));
```

b) En `'arma cliente, visitas y puede_atender'` (l. 94-121):
- El prospecto 900 del primer vínculo agrega `persona: { persona_nombre: 'Marta', persona_apellido: 'Gomez' }`. El 901 queda sin persona.
- Cambian las dos expectativas de `cliente`.
- Se agrega la revisión del include.

```js
    M.SvSalaContratante.findAll.mockResolvedValue([
      { sc_homenaje_sala_id: 56, sc_prosp_id: 900,
        prospecto: { prosp_id: 900, prosp_asesor_id: 7, persona: { persona_nombre: 'Marta', persona_apellido: 'Gomez' },
          asesor: { usr_nombre: 'Denis', usr_apellido: 'Moreno' }, estado: { estado_nombre: 'Interesado' } } },
      { sc_homenaje_sala_id: 57, sc_prosp_id: 901,
        prospecto: { prosp_id: 901, prosp_asesor_id: 8, asesor: { usr_nombre: 'Carmen', usr_apellido: 'Contreras' }, estado: { estado_nombre: 'Contactado' } } }
    ]);
```

```js
    expect(b.cliente).toEqual({ prosp_id: 900, nombre: 'Marta Gomez', es_mio: true, duenio_nombre: 'Denis Moreno', estado_nombre: 'Interesado' });
    expect(c.cliente).toEqual({ prosp_id: 901, nombre: null, es_mio: false, duenio_nombre: 'Carmen Contreras', estado_nombre: 'Contactado' });
```

y al final de esa prueba:

```js
    const consultaVinculos = M.SvSalaContratante.findAll.mock.calls[0][0];
    expect(consultaVinculos.include[0].include).toContainEqual(
      { model: M.SvPersona, as: 'persona', attributes: ['persona_nombre', 'persona_apellido'] });
```

c) En el `beforeEach` de `describe('atender')` (l. 203-210), agregar al final:

```js
    datosServicio.contratanteDe.mockResolvedValue(null);
```

d) En `'el log lleva solo identificadores'` (l. 502-513), la línea esperada:

```js
    expect(linea).toBe('[SALA_ATENDER] homenaje_sala_id=55 prosp_id=905 usr_id=7 creado=true origen=H360');
```

e) Dentro de `describe('atender')`, antes de `'el log lleva solo identificadores'`, un `describe` nuevo:

```js
  describe('a quién atiende (spec 2026-12-09)', () => {
    const personas = require('../src/sv/services/personas.service');
    const logger = require('../src/utils/logger');
    const lineaLog = () => logger.info.mock.calls.map((c) => c[0]).find((l) => l.includes('SALA_ATENDER'));

    beforeEach(() => {
      personas.buscarPorTelefono.mockResolvedValue(null);
      personas.crear.mockResolvedValue({ persona_id: 500 });
      M.SvProspecto.findOne.mockResolvedValue(null);
      M.SvProspecto.create.mockResolvedValue({ prosp_id: 905 });
      M.SvProspecto.findByPk.mockResolvedValue(prospectoCompleto(905, 7));
    });

    test('con el contratante del ERP completo crea el cliente con él', async () => {
      datosServicio.contratanteDe.mockResolvedValue({ nombre: 'JUAN  RUIZ PEREZ', telefono: '310 987 6543' });
      await salas.atender(55, ASESOR, {});
      expect(datosServicio.contratanteDe).toHaveBeenCalledWith('C-9');
      expect(personas.crear).toHaveBeenCalledWith({ persona_nombre: 'Juan Ruiz Perez', persona_telefono_principal: '3109876543' });
      expect(lineaLog()).toBe('[SALA_ATENDER] homenaje_sala_id=55 prosp_id=905 usr_id=7 creado=true origen=ERP');
    });

    test('sin contratante en el ERP crea el cliente con el solicitante de H360', async () => {
      await salas.atender(55, ASESOR, {});
      expect(personas.crear).toHaveBeenCalledWith({ persona_nombre: 'Marta Gomez', persona_telefono_principal: '3001234567' });
      expect(lineaLog()).toMatch(/ origen=H360$/);
    });

    test('un contratante del ERP sin nombre cuenta como sin contratante', async () => {
      datosServicio.contratanteDe.mockResolvedValue({ nombre: '  ', telefono: '3109876543' });
      await salas.atender(55, ASESOR, {});
      expect(personas.crear).toHaveBeenCalledWith({ persona_nombre: 'Marta Gomez', persona_telefono_principal: '3001234567' });
    });

    test('contratante del ERP sin teléfono válido: 422 aunque el solicitante tenga uno', async () => {
      datosServicio.contratanteDe.mockResolvedValue({ nombre: 'JUAN RUIZ', telefono: 'no tiene' });
      await esperarError(salas.atender(55, ASESOR, {}), 'TELEFONO_REQUERIDO', 422);
      expect(personas.buscarPorTelefono).not.toHaveBeenCalled();
      expect(personas.crear).not.toHaveBeenCalled();
    });

    test('contratante del ERP sin teléfono más el teléfono escrito: nombre del ERP y teléfono escrito', async () => {
      datosServicio.contratanteDe.mockResolvedValue({ nombre: 'JUAN RUIZ', telefono: null });
      await salas.atender(55, ASESOR, { nombre: 'Otro Nombre', telefono: '312 555 0101' });
      expect(personas.crear).toHaveBeenCalledWith({ persona_nombre: 'Juan Ruiz', persona_telefono_principal: '3125550101' });
    });

    test('lee el ERP antes de abrir la transacción', async () => {
      datosServicio.contratanteDe.mockResolvedValue({ nombre: 'JUAN RUIZ', telefono: '3109876543' });
      await salas.atender(55, ASESOR, {});
      expect(datosServicio.contratanteDe.mock.invocationCallOrder[0])
        .toBeLessThan(M.sequelize.transaction.mock.invocationCallOrder[0]);
    });

    test('con vínculo existente no lee el ERP', async () => {
      M.SvSalaContratante.findOne.mockResolvedValue({ sc_homenaje_sala_id: 55, sc_prosp_id: 901 });
      M.SvProspecto.findByPk.mockResolvedValue(prospectoCompleto(901, 8));
      await salas.atender(55, ASESOR, {});
      expect(datosServicio.contratanteDe).not.toHaveBeenCalled();
    });

    test('el log no lleva el nombre ni el teléfono del ERP', async () => {
      datosServicio.contratanteDe.mockResolvedValue({ nombre: 'JUAN RUIZ', telefono: '3109876543' });
      await salas.atender(55, ASESOR, {});
      expect(JSON.stringify(logger.info.mock.calls)).not.toMatch(/juan|3109876543/i);
    });
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/salas.service.test.js`
Expected:
- FAIL:
  - `arma cliente, visitas y puede_atender`;
  - `el log lleva solo identificadores`;
  - `con el contratante del ERP completo…`;
  - `sin contratante en el ERP…` (por el log);
  - `contratante del ERP sin teléfono válido…`;
  - `contratante del ERP sin teléfono más el teléfono escrito…`;
  - `lee el ERP antes de abrir la transacción`.
- PASS: `un contratante del ERP sin nombre…`, `con vínculo existente no lee el ERP` y `el log no lleva el nombre…`, que solo resguardan.

- [ ] **Step 3: Implementar**

En `src/sv/services/salas.service.js`:

a) La cabecera del archivo:

```js
/**
 * sv/services/salas.service.js
 * Visitas de Prenecesidad en salas de velación (spec 2026-11-18).
 * Lee los homenajes en curso de Homenajes360 y vincula con un cliente de
 * Prenecesidad al contratante de la orden en el ERP o, sin él, al solicitante
 * de la asistencia (spec 2026-12-09).
 */
```

b) Reemplazar `clienteDe`. Va con una función nueva arriba:

```js
function nombrePersona(persona) {
  const nombre = [persona?.persona_nombre, persona?.persona_apellido].filter(Boolean).join(' ').trim();
  return nombre || null;
}

// nombre: la persona que de verdad quedó vinculada (la ventana de gestiones lo muestra).
function clienteDe(vinculo, user) {
  const p = vinculo?.prospecto;
  if (!p) return null;
  return {
    prosp_id: p.prosp_id,
    nombre: nombrePersona(p.persona),
    es_mio: p.prosp_asesor_id === user.usr_id,
    duenio_nombre: nombreDe(p.asesor),
    estado_nombre: p.estado?.estado_nombre || null
  };
}
```

c) En `armar`, el include del prospecto de los vínculos:

```js
        include: [
          { model: SvPersona, as: 'persona', attributes: ['persona_nombre', 'persona_apellido'] },
          { model: SvUsuario, as: 'asesor', attributes: ['usr_nombre', 'usr_apellido'] },
          { model: SvEstado,  as: 'estado', attributes: ['estado_nombre'] }
        ]
```

d) En `atender`, el bloque desde la búsqueda del teléfono hasta `personaPorTelefono` queda así:

```js
  const existente = await SvSalaContratante.findOne({ where: { sc_homenaje_sala_id: homenajeId } });
  if (existente) return respuestaVinculo(existente.sc_prosp_id, user, false);

  // A quién se atiende (spec 2026-12-09): al contratante de la orden en el ERP (el
  // cotizante) y, si el ERP no responde o no lo tiene, al contacto de la asistencia
  // en H360 (el solicitante). Nunca se mezclan: el teléfono del solicitante no
  // completa al contratante, que es otra persona. Se lee antes de la transacción
  // para no retener bloqueos mientras el ERP contesta (tope de 10 s).
  const delErp = await datosServicio.contratanteDe(h.contrato);
  const aAtender = formatearNombre(delErp?.nombre)
    ? { nombre: delErp.nombre, telefono: delErp.telefono, origen: 'ERP' }
    : { nombre: h.contratante_nombre, telefono: h.contratante_telefono, origen: 'H360' };

  const telefono = primerTelefonoValido(aAtender.telefono) || primerTelefonoValido(body.telefono);
  if (!telefono) throw new SalaError('TELEFONO_REQUERIDO', 422, 'Escribe un teléfono válido del contratante');
  const nombre = formatearNombre(aAtender.nombre) || formatearNombre(body.nombre);
  if (!nombre) throw new SalaError('NOMBRE_REQUERIDO', 422, 'Escribe el nombre del contratante');

  const persona = await personaPorTelefono(telefono, nombre);
```

(El resto de `atender` no cambia, salvo el log.)

e) El log de éxito de `atender`:

```js
  logger.info(`[SALA_ATENDER] homenaje_sala_id=${homenajeId} prosp_id=${prospId} usr_id=${user.usr_id} creado=${creado} origen=${aAtender.origen}`);
```

En `src/sv/services/homenajesSala.repo.js`:

f) Justo encima de `const SELECT_HOMENAJE = `:

```js
// contratante_nombre y contratante_telefono son el contacto de la asistencia: quien
// pidió el servicio en H360. Desde la spec 2026-12-09 GenFlow lo muestra como
// "Solicitante"; el contratante del contrato sale del ERP (datosServicio).
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest tests/salas.service.test.js tests/salas.routes.test.js tests/homenajesSala.repo.test.js tests/datosServicio.test.js`
Expected: PASS, todas.

- [ ] **Step 5: Correr la suite completa del backend**

Run: `npx jest 2>&1 | grep -E "^(FAIL|Tests:|Test Suites:)"`
Expected: solo fallan los archivos de la lista de Global Constraints. Si `publicEventos.routes.test.js` falla, correrlo solo (`npx jest tests/publicEventos.routes.test.js`): debe pasar.

- [ ] **Step 6: Commit**

```bash
git add src/sv/services/salas.service.js src/sv/services/homenajesSala.repo.js tests/salas.service.test.js
git commit -m "feat(sv): atender una sala crea el cliente con el contratante del ERP

Si el ERP no responde o no lo tiene, usa al solicitante de H360. La lista
de salas trae además el nombre del cliente vinculado.

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 4: GenFlow — la regla de quién es quién (`personasSala`)

(Rutas relativas al worktree de GenFlow.)

**Files:**
- Create: `src/utils/personasSala.js`
- Test: `src/utils/__tests__/personasSala.spec.js`

**Interfaces:**
- Produces: `personasSala(h, servicio)`:
  - `h`: item de `GET /sv/salas/homenajes`, o `null`.
  - `servicio`: item de `GET /sv/salas/homenajes/servicios`, o `null`.
  - Devuelve:

    ```
    {
      serQuerido: string|null,
      contratante: { nombre: string, telefono: string|null } | null,
      solicitante: { nombre: string|null, telefono: string|null } | null,
      aAtender: { nombre: string|null, telefono: string|null, origen: 'ERP'|'H360' }
    }
    ```

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `src/utils/__tests__/personasSala.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import { personasSala } from '@/utils/personasSala';

const H = (extra = {}) => ({
  id: 55, nombre_ser_querido: 'Luis Pérez', contratante_nombre: 'MARTA GOMEZ', contratante_telefono: '3001234567', ...extra
});
const CONTRATANTE = { nombre: 'JUAN RUIZ PEREZ', telefono: '3109876543' };

describe('personasSala', () => {
  it('con datos del ERP: ser querido y contratante del ERP, solicitante de H360, se atiende al contratante', () => {
    expect(personasSala(H(), { ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE })).toEqual({
      serQuerido: 'PEREZ GOMEZ LUIS',
      contratante: CONTRATANTE,
      solicitante: { nombre: 'MARTA GOMEZ', telefono: '3001234567' },
      aAtender: { ...CONTRATANTE, origen: 'ERP' }
    });
  });

  it('sin datos del ERP: ser querido de H360, sin contratante, se atiende al solicitante', () => {
    expect(personasSala(H(), null)).toEqual({
      serQuerido: 'Luis Pérez',
      contratante: null,
      solicitante: { nombre: 'MARTA GOMEZ', telefono: '3001234567' },
      aAtender: { nombre: 'MARTA GOMEZ', telefono: '3001234567', origen: 'H360' }
    });
  });

  it('un contratante del ERP sin nombre cuenta como sin contratante', () => {
    const r = personasSala(H(), { contratante: { nombre: '  ', telefono: '3109876543' } });
    expect(r.contratante).toBeNull();
    expect(r.aAtender).toEqual({ nombre: 'MARTA GOMEZ', telefono: '3001234567', origen: 'H360' });
  });

  it('un contratante del ERP sin teléfono se atiende igual, sin tomar el teléfono del solicitante', () => {
    const r = personasSala(H(), { contratante: { nombre: 'JUAN RUIZ', telefono: null } });
    expect(r.contratante).toEqual({ nombre: 'JUAN RUIZ', telefono: null });
    expect(r.aAtender).toEqual({ nombre: 'JUAN RUIZ', telefono: null, origen: 'ERP' });
  });

  it('el ser querido del ERP vacío cae al de H360, y sin ninguno es null', () => {
    expect(personasSala(H(), { ser_querido: null }).serQuerido).toBe('Luis Pérez');
    expect(personasSala(H({ nombre_ser_querido: '  ' }), { ser_querido: '' }).serQuerido).toBeNull();
  });

  it('sin nombre ni teléfono del contacto no hay solicitante; con uno solo lo conserva', () => {
    expect(personasSala(H({ contratante_nombre: null, contratante_telefono: '' }), null).solicitante).toBeNull();
    expect(personasSala(H({ contratante_nombre: ' ', contratante_telefono: '3001234567' }), null).solicitante)
      .toEqual({ nombre: null, telefono: '3001234567' });
  });

  it('sin homenaje ni servicio no falla', () => {
    expect(personasSala(null, null)).toEqual({
      serQuerido: null, contratante: null, solicitante: null,
      aAtender: { nombre: null, telefono: null, origen: 'H360' }
    });
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/utils/__tests__/personasSala.spec.js`
Expected: FAIL. No se puede resolver `@/utils/personasSala`.

- [ ] **Step 3: Implementar**

Crear `src/utils/personasSala.js`:

```js
/**
 * personasSala.js — quiénes aparecen en la tarjeta de una sala de velación
 * (spec 2026-12-09). Junta el homenaje de H360 (item de GET /sv/salas/homenajes)
 * con sus datos del ERP (item de GET /sv/salas/homenajes/servicios):
 *   - ser querido: el fallecido del ERP o, sin él, el de H360;
 *   - contratante: el cotizante del ERP, si tiene nombre;
 *   - solicitante: el contacto de la asistencia en H360 (contratante_* de la lista).
 * La persona a atender sigue la misma regla del backend (salas.service.atender):
 * el contratante del ERP si tiene nombre; si no, el solicitante. Nunca se mezclan.
 */
function textoONull(valor) {
  const t = String(valor ?? '').trim();
  return t || null;
}

export function personasSala(h, servicio) {
  const delErp = servicio?.contratante;
  const contratante = textoONull(delErp?.nombre)
    ? { nombre: textoONull(delErp.nombre), telefono: textoONull(delErp.telefono) }
    : null;
  const nombreSolicitante = textoONull(h?.contratante_nombre);
  const telefonoSolicitante = textoONull(h?.contratante_telefono);
  const solicitante = nombreSolicitante || telefonoSolicitante
    ? { nombre: nombreSolicitante, telefono: telefonoSolicitante }
    : null;
  return {
    serQuerido: textoONull(servicio?.ser_querido) || textoONull(h?.nombre_ser_querido),
    contratante,
    solicitante,
    aAtender: contratante
      ? { ...contratante, origen: 'ERP' }
      : { nombre: nombreSolicitante, telefono: telefonoSolicitante, origen: 'H360' }
  };
}
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/utils/__tests__/personasSala.spec.js`
Expected: PASS (7).

- [ ] **Step 5: Commit**

```bash
git add src/utils/personasSala.js src/utils/__tests__/personasSala.spec.js
git commit -m "feat(crm): regla de ser querido, contratante y solicitante de una sala

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 5: GenFlow — la ventana de atender muestra a quien se va a atender

**Files:**
- Modify: `src/components/salas/AtenderContratanteModal.vue`
- Test: `src/components/salas/__tests__/AtenderContratanteModal.spec.js`

**Interfaces:**
- Consumes: `personasSala(h, servicio)` de `@/utils/personasSala` (Task 4).
- Produces: un prop nuevo, `servicio: { type: Object, default: null }`, con los datos del ERP de ese homenaje. Lo pasa la Task 7.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `AtenderContratanteModal.spec.js`:

a) Importar el store de toasts, después del import del componente:

```js
import { useToastStore } from '@/stores/useToastStore';
```

b) `factory` acepta `servicio`:

```js
function factory(homenaje, servicio = null) {
  return mount(AtenderContratanteModal, {
    props: { open: true, homenaje, servicio },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}
```

c) Debajo de `H`:

```js
const CONTRATANTE = { nombre: 'JUAN RUIZ PEREZ', telefono: '3109876543' };
const SERVICIO = (extra = {}) => ({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE, ...extra });
```

d) Pruebas nuevas, al final del `describe`:

```js
  it('con contratante en el ERP lo muestra como Contratante, con el ser querido del ERP y sin nota', async () => {
    const w = factory(H(), SERVICIO());
    const persona = w.find('[data-testid="persona-a-atender"]');
    expect(persona.text()).toContain('Contratante');
    expect(persona.text()).toContain('JUAN RUIZ PEREZ');
    expect(persona.text()).toContain('3109876543');
    expect(w.text()).not.toContain('MARTA GOMEZ');
    expect(w.text()).toContain('Homenaje de PEREZ GOMEZ LUIS');
    expect(w.find('[data-testid="nota-solicitante"]').exists()).toBe(false);
    expect(w.find('[data-testid="campos-contratante"]').exists()).toBe(false);
  });

  it('sin contratante en el ERP muestra al solicitante con la nota', async () => {
    const w = factory(H(), SERVICIO({ contratante: null }));
    const persona = w.find('[data-testid="persona-a-atender"]');
    expect(persona.text()).toContain('Solicitante');
    expect(persona.text()).toContain('MARTA GOMEZ');
    expect(w.find('[data-testid="nota-solicitante"]').text()).toBe('Sin contratante en el ERP: se atiende al solicitante.');
  });

  it('contratante del ERP sin teléfono: pide los datos con su nombre, sin el teléfono del solicitante', async () => {
    salasApi.atender.mockResolvedValue({ success: true, data: { prosp_id: 905, es_mio: true } });
    const w = factory(H(), SERVICIO({ contratante: { nombre: 'JUAN RUIZ PEREZ', telefono: null } }));
    const campos = w.find('[data-testid="campos-contratante"]');
    expect(campos.exists()).toBe(true);
    expect(campos.text()).toContain('Completa los datos del contratante para crear el cliente.');
    expect(campos.text()).toContain('Nombre del contratante');
    const [nombre, telefono] = w.findAll('[data-testid="campos-contratante"] input');
    expect(nombre.element.value).toBe('JUAN RUIZ PEREZ');
    expect(telefono.element.value).toBe('');
    await telefono.setValue('312 555 0101');
    await confirmar(w);
    expect(salasApi.atender).toHaveBeenCalledWith(55, { nombre: 'JUAN RUIZ PEREZ', telefono: '312 555 0101' });
  });

  it('al pedir los datos del solicitante, los textos dicen solicitante', async () => {
    const w = factory(H({ contratante_telefono: '' }));
    const campos = w.find('[data-testid="campos-contratante"]');
    expect(campos.text()).toContain('Completa los datos del solicitante para crear el cliente.');
    expect(campos.text()).toContain('Nombre del solicitante');
    await confirmar(w);
    expect(salasApi.atender).not.toHaveBeenCalled();
    expect(useToastStore().warning).toHaveBeenCalledWith('Escribe el nombre y el teléfono del solicitante');
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/components/salas/__tests__/AtenderContratanteModal.spec.js`
Expected: FAIL las 4 nuevas. Pasan las 4 que ya estaban.

- [ ] **Step 3: Implementar**

En `AtenderContratanteModal.vue`:

a) El comentario de cabecera:

```js
/**
 * AtenderContratanteModal.vue — confirma la atención de un homenaje en sala: se
 * atiende al contratante del ERP o, sin él, al solicitante de H360, con la misma
 * regla del backend (utils/personasSala, spec 2026-12-09).
 * Props: open, homenaje (item de GET /sv/salas/homenajes), servicio (sus datos del
 *        ERP, item de GET /sv/salas/homenajes/servicios)
 * Emit: close, atendido (respuesta de POST …/atender), cerrado (el homenaje ya no está en curso)
 * La validez del teléfono la decide el backend; si responde 422, se piden los datos.
 */
```

b) Import, junto a los demás:

```js
import { personasSala } from '@/utils/personasSala';
```

c) Props:

```js
const props = defineProps({
  open: { type: Boolean, required: true },
  homenaje: { type: Object, default: null },
  servicio: { type: Object, default: null }
});
```

d) Reemplazar `faltanDatos` y el `watch` por esto. `mostrarCampos` queda igual.

```js
const personas = computed(() => personasSala(props.homenaje, props.servicio));
const aAtender = computed(() => personas.value.aAtender);
const rol = computed(() => (aAtender.value.origen === 'ERP' ? 'contratante' : 'solicitante'));
const faltanDatos = computed(() => !aAtender.value.nombre || !aAtender.value.telefono);
const mostrarCampos = computed(() => faltanDatos.value || pedirDatos.value);

watch(() => props.open, (abierto) => {
  if (!abierto) return;
  nombre.value = aAtender.value.nombre || '';
  telefono.value = aAtender.value.telefono || '';
  pedirDatos.value = false;
}, { immediate: true });
```

e) En `confirmar`, el aviso:

```js
    toast.warning(`Escribe el nombre y el teléfono del ${rol.value}`);
```

f) En el template, el bloque dentro de `<div v-if="homenaje" class="space-y-3">`:

```html
      <div class="text-xs text-text3">{{ homenaje.sala_nombre }} · {{ homenaje.sede_nombre }}</div>
      <div class="text-sm">Homenaje de <strong>{{ personas.serQuerido || '—' }}</strong></div>

      <div data-testid="persona-a-atender" class="sv-card p-3">
        <div class="text-xs text-text3">{{ rol === 'contratante' ? 'Contratante' : 'Solicitante' }}</div>
        <div class="font-semibold text-text1">{{ aAtender.nombre || 'Sin nombre registrado' }}</div>
        <div class="text-sm text-text2">{{ aAtender.telefono || 'Sin teléfono registrado' }}</div>
      </div>
      <p v-if="aAtender.origen === 'H360'" data-testid="nota-solicitante" class="text-xs text-text3">
        Sin contratante en el ERP: se atiende al solicitante.
      </p>

      <div v-if="mostrarCampos" data-testid="campos-contratante" class="space-y-3">
        <p class="text-xs text-warning">Completa los datos del {{ rol }} para crear el cliente.</p>
        <BaseInput v-model="nombre" :label="`Nombre del ${rol}`" required />
        <BaseInput v-model="telefono" label="Teléfono" type="tel" required />
      </div>
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/salas/__tests__/AtenderContratanteModal.spec.js src/utils/__tests__/personasSala.spec.js`
Expected: PASS, todas.

- [ ] **Step 5: Commit**

```bash
git add src/components/salas/AtenderContratanteModal.vue src/components/salas/__tests__/AtenderContratanteModal.spec.js
git commit -m "feat(crm): la ventana de atender muestra al contratante del ERP o al solicitante

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 6: GenFlow — la ventana de gestiones muestra al cliente vinculado

**Files:**
- Modify: `src/components/salas/GestionesSalaModal.vue` (comentario de cabecera y l. 83-85)
- Test: `src/components/salas/__tests__/GestionesSalaModal.spec.js`

**Interfaces:**
- Consumes: `homenaje.cliente.nombre` (`string|null`), que entrega el backend de la Task 3.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `GestionesSalaModal.spec.js`:

a) `HOMENAJE` (l. 13):

```js
const HOMENAJE = { id: 57, contratante_nombre: 'MARTA GOMEZ', cliente: { prosp_id: 901, nombre: 'Juan Ruiz' } };
```

b) En `'al abrir pide la página 1…'` (l. 45):

```js
    expect(w.find('[data-testid="gestiones-cliente"]').text()).toBe('Juan Ruiz');
```

c) La prueba `'sin nombre del contratante dice "Sin nombre registrado"'` (l. 53-58) se reemplaza por:

```js
  it('sin nombre del cliente dice "Sin nombre registrado"', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([G(1)]));
    const w = factory({ homenaje: { id: 57, contratante_nombre: 'MARTA GOMEZ', cliente: { prosp_id: 901, nombre: null } } });
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cliente"]').text()).toBe('Sin nombre registrado');
  });
```

d) En `'al pasar a otra sala descarta la respuesta de la anterior'` (l. 170):

```js
    await w.setProps({ homenaje: { id: 58, contratante_nombre: 'JUAN RUIZ', cliente: { prosp_id: 902, nombre: 'Ana Rojas' } } });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/components/salas/__tests__/GestionesSalaModal.spec.js`
Expected: FAIL en `al abrir pide la página 1…` y `sin nombre del cliente…` (no existe `gestiones-cliente`).

- [ ] **Step 3: Implementar**

En `GestionesSalaModal.vue`:

a) Al final del comentario de cabecera, antes de ` */`, agregar:

```
 * El encabezado muestra al cliente vinculado (homenaje.cliente.nombre), que puede
 * no ser el contratante ni el solicitante actuales (spec 2026-12-09).
```

b) El encabezado:

```html
      <div data-testid="gestiones-cliente" class="font-semibold text-text1">
        {{ homenaje.cliente?.nombre || 'Sin nombre registrado' }}
      </div>
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/salas/__tests__/GestionesSalaModal.spec.js`
Expected: PASS, todas.

- [ ] **Step 5: Commit**

```bash
git add src/components/salas/GestionesSalaModal.vue src/components/salas/__tests__/GestionesSalaModal.spec.js
git commit -m "feat(crm): la ventana de gestiones de una sala muestra al cliente vinculado

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 7: GenFlow — la tarjeta muestra ser querido, contratante y solicitante

**Files:**
- Modify: `src/views/prenecesidad/SalasVelacion.vue`
- Test: `src/views/prenecesidad/__tests__/SalasVelacion.spec.js`

**Interfaces:**
- Consumes:
  - `personasSala(h, servicio)` (Task 4).
  - El prop `servicio` de `AtenderContratanteModal` (Task 5).
  - `servicios[h.id].ser_querido` y `servicios[h.id].contratante` (backend, Task 2).

- [ ] **Step 1: Escribir las pruebas que fallan**

En `SalasVelacion.spec.js`, al final del archivo (fuera del `describe` existente):

```js
const CONTRATANTE = { nombre: 'JUAN RUIZ PEREZ', telefono: '3109876543' };
const texto = (w, testid) => w.find(`[data-testid="${testid}"]`).text().replace(/\s+/g, ' ');

describe('SalasVelacion: ser querido, contratante y solicitante (spec 2026-12-09)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    salasApi.listar.mockResolvedValue({ success: true, data: LISTA });
    salasApi.servicios.mockResolvedValue(RESP({}));
  });

  it('con datos del ERP: ser querido y contratante del ERP, solicitante de H360, en ese orden', async () => {
    salasApi.servicios.mockResolvedValue(RESP({ 55: SERVICIO({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE }) }));
    const w = factory();
    await flushPromises();
    const tarjeta = w.find('[data-testid="homenaje-55"]');
    expect(tarjeta.text()).toContain('PEREZ GOMEZ LUIS');
    expect(tarjeta.text()).not.toContain('Luis Pérez');
    expect(texto(w, 'contratante-55')).toBe('Contratante: JUAN RUIZ PEREZ · 3109876543');
    expect(texto(w, 'solicitante-55')).toBe('Solicitante: MARTA GOMEZ · 3001234567');
    const html = tarjeta.html();
    expect(html.indexOf('datos-servicio')).toBeLessThan(html.indexOf('contratante-55'));
    expect(html.indexOf('contratante-55')).toBeLessThan(html.indexOf('solicitante-55'));
  });

  it('sin datos del ERP: ser querido de H360 y "Sin datos del ERP"', async () => {
    salasApi.servicios.mockResolvedValue(RESP({ 55: SERVICIO() }, 'No se pudieron leer los datos del ERP.'));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Luis Pérez');
    expect(texto(w, 'contratante-55')).toBe('Contratante: Sin datos del ERP');
    expect(texto(w, 'contratante-57')).toBe('Contratante: Sin datos del ERP');
  });

  it('el solicitante sin nombre dice "Sin nombre registrado" y sin teléfono no lo muestra', async () => {
    salasApi.listar.mockResolvedValue({ success: true, data: [H(55, { contratante_nombre: null, contratante_telefono: '' })] });
    const w = factory();
    await flushPromises();
    expect(texto(w, 'solicitante-55')).toBe('Solicitante: Sin nombre registrado');
  });

  it('mientras llegan los datos del ERP: "Cargando…" y Atender deshabilitado; al llegar se habilita', async () => {
    const pendiente = diferido();
    salasApi.servicios.mockReturnValueOnce(pendiente.promise);
    const w = factory();
    await flushPromises();
    expect(texto(w, 'contratante-55')).toBe('Contratante: Cargando…');
    expect(w.find('[data-testid="btn-atender-55"]').attributes('disabled')).toBeDefined();
    pendiente.resolve(RESP({ 55: SERVICIO({ contratante: CONTRATANTE }) }));
    await flushPromises();
    expect(texto(w, 'contratante-55')).toBe('Contratante: JUAN RUIZ PEREZ · 3109876543');
    expect(w.find('[data-testid="btn-atender-55"]').attributes('disabled')).toBeUndefined();
  });

  it('al recargar, el contratante que ya estaba se conserva mientras llegan los nuevos datos', async () => {
    const pendiente = diferido();
    salasApi.servicios
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ contratante: CONTRATANTE }) }))
      .mockReturnValueOnce(pendiente.promise);
    const w = factory();
    await flushPromises();
    await recargar(w);
    await flushPromises();
    expect(texto(w, 'contratante-55')).toBe('Contratante: JUAN RUIZ PEREZ · 3109876543');
    expect(texto(w, 'contratante-57')).toBe('Contratante: Cargando…');
    pendiente.resolve(RESP({}));
    await flushPromises();
  });

  it('la ventana de atender recibe los datos del ERP de ese homenaje', async () => {
    const servicio = SERVICIO({ contratante: CONTRATANTE });
    salasApi.servicios.mockResolvedValue(RESP({ 55: servicio }));
    const w = factory();
    await flushPromises();
    const modal = w.findComponent(AtenderContratanteModal);
    expect(modal.props('servicio')).toBeNull();
    await w.find('[data-testid="btn-atender-55"]').trigger('click');
    expect(modal.props('servicio')).toEqual(servicio);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/views/prenecesidad/__tests__/SalasVelacion.spec.js`
Expected: FAIL las 6 nuevas. Pasan las que ya estaban.

- [ ] **Step 3: Implementar**

En `SalasVelacion.vue`:

a) El comentario de cabecera:

```js
/**
 * SalasVelacion.vue — homenajes en curso en las salas de velación (Homenajes360)
 * para que los asesores de Prenecesidad atiendan al contratante y registren visitas.
 * Cada tarjeta muestra además los datos del servicio (plan, exequias, destino
 * final y observaciones), que llegan en una segunda petición: la lista no los espera.
 * El ser querido y el contratante salen de esa segunda petición (ERP) y el
 * solicitante, de la lista (H360): utils/personasSala, spec 2026-12-09.
 */
```

b) Imports: `computed` se suma al de vue, y entra `personasSala`:

```js
import { ref, computed, onMounted } from 'vue';
```

```js
import { personasSala } from '@/utils/personasSala';
```

c) Después de `let pedidoServicios = 0;`:

```js
// Ser querido, contratante y solicitante de cada tarjeta (spec 2026-12-09).
const personasPor = computed(() => Object.fromEntries(
  homenajes.value.map((h) => [h.id, personasSala(h, servicios.value[h.id] || null)])
));

// "Cargando…" con la misma condición que DatosServicio: al recargar, una tarjeta
// que ya tenía datos los conserva.
function textoContratante(h) {
  const { contratante } = personasPor.value[h.id];
  if (contratante) return contratante.nombre;
  return cargandoServicios.value && !servicios.value[h.id] ? 'Cargando…' : 'Sin datos del ERP';
}
```

d) En la tarjeta, el título y la antigua línea "Contratante:" se reemplazan por esto. "Contrato …" y `DatosServicio` quedan donde están.

```html
        <div class="font-semibold text-text1">{{ personasPor[h.id].serQuerido || '—' }}</div>
        <div v-if="h.contrato" class="text-xs text-text3">Contrato {{ h.contrato }}</div>
        <DatosServicio :servicio="servicios[h.id] || null" :cargando="cargandoServicios" />
        <div :data-testid="`contratante-${h.id}`" class="text-sm">
          <span class="text-text3">Contratante:</span>
          {{ textoContratante(h) }}
          <span v-if="personasPor[h.id].contratante?.telefono" class="text-text3">· {{ personasPor[h.id].contratante.telefono }}</span>
        </div>
        <div :data-testid="`solicitante-${h.id}`" class="text-sm">
          <span class="text-text3">Solicitante:</span>
          {{ personasPor[h.id].solicitante?.nombre || 'Sin nombre registrado' }}
          <span v-if="personasPor[h.id].solicitante?.telefono" class="text-text3">· {{ personasPor[h.id].solicitante.telefono }}</span>
        </div>
```

e) El botón de atender:

```html
            <BaseButton v-if="!h.cliente" :data-testid="`btn-atender-${h.id}`"
                        variant="primary" size="sm" :disabled="cargandoServicios"
                        @click="atendiendo = h">Atender contratante</BaseButton>
```

f) La ventana de atender:

```html
    <AtenderContratanteModal :open="!!atendiendo" :homenaje="atendiendo"
                             :servicio="atendiendo ? servicios[atendiendo.id] || null : null"
                             @close="atendiendo = null"
                             @atendido="(data) => onAtendido(atendiendo, data)"
                             @cerrado="onCerrado" />
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/views/prenecesidad/__tests__/SalasVelacion.spec.js`
Expected: PASS, todas.

- [ ] **Step 5: Suite completa y build de GenFlow**

Run: `npx vitest run 2>&1 | grep -E "Test Files|Tests "`
Expected: todo pasa (había 99 archivos y 877 pruebas; se suman las nuevas).

Run: `npm run build 2>&1 | grep -E "error|files generated"`
Expected: `files generated`, sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/views/prenecesidad/SalasVelacion.vue src/views/prenecesidad/__tests__/SalasVelacion.spec.js
git commit -m "feat(crm): la tarjeta de sala muestra ser querido, contratante y solicitante

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

## Después del plan (con el usuario)

Nada de esto lo hacen los subagentes:

1. **Integración del backend:** `feat/salas-personas` → `main` y push, solo con el sí del usuario. El usuario corre `deploy-mantix`.
2. **Integración de GenFlow:** `feat/salas-personas` → `main`, push y publicación con `publicar-genflow.sh`, justo después del backend y con el sí del usuario.
3. **Prueba real** (la hace el usuario con una sala en curso):
   - el ser querido;
   - el contratante, comparado con el R-34 de la misma orden;
   - el solicitante;
   - atender una sala.
