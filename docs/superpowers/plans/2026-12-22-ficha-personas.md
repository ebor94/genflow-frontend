# Ser querido, contratante y solicitante en la orden, y exhumaciones por cédula — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La tarjeta "Contrato N" de la ficha del cliente muestra el ser querido, el contratante y el solicitante, y la tarjeta de la orden de parque muestra también las exhumaciones de los lotes hallados por cédula, con la marca "por cédula".

**Architecture:** En el backend, `datosServicio.deContrato` agrega `ser_querido` (del resumen del ERP que ya se lee) y `solicitante` (contacto de la asistencia de H360, con una consulta nueva del repo), y la ruta sin número los devuelve en `null`. `karingsoft.ordenParque` amplía el WHERE de exhumaciones a los lotes por cédula y devuelve `vinculo`. En GenFlow, `OrdenServicioCliente` pinta las dos líneas nuevas y `OrdenParqueCliente` la marca en las exhumaciones.

**Tech Stack:** Backend Express + Sequelize (MySQL) + mssql, pruebas jest. GenFlow Vue 3 `<script setup>` + Tailwind + dayjs, pruebas Vitest + @vue/test-utils.

Spec: `docs/superpowers/specs/2026-12-22-ficha-personas-design.md` (GenFlow, commit 2b5ef4b).

## Global Constraints

- **Worktrees y ramas:** backend `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-ficha-personas` (rama `feat/ficha-personas` desde origin/main 1004d9c); GenFlow `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-ficha-personas` (rama `feat/ficha-personas` desde main d37535f). `node_modules` es un enlace: no correr `npm install`. No push, no tocar `main`, no cambiar de rama.
- **Nunca** arrancar `server.js`, ni `sequelize.sync`, ni conectarse a la base compartida o al ERP. Las pruebas simulan todo.
- **Quién es quién:** ser querido y contratante salen del ERP; el solicitante, del contacto de la asistencia de H360 (`asistencias.nombre_contacto`, `asistencias.telefono_contacto`), la más reciente (mayor `id`) con nombre o teléfono. **Nunca se mezclan el ERP y H360.**
- `servicio` de `deContrato` no cambia (no trae `ser_querido`, `contratante` ni `solicitante`): `DatosServicio` y las tarjetas de Salas quedan igual.
- **Logs:** solo identificadores y conteos. Ni nombres, ni teléfonos, ni números de orden.
- **ERP:** una sola petición, solo SELECT, `@p_orden` VarChar(20) como único parámetro, `TOP 20` en las listas, nada de campos delicados nuevos.
- **Textos exactos de GenFlow:** "Ser querido:", "Solicitante:", "Sin nombre registrado", "por cédula".
- **data-testid nuevos:** `orden-ser-querido`, `orden-solicitante`, `exhumacion-por-cedula`, `exhumacion-texto`.
- **Estilo:** `src/sv` y `tests/` con punto y coma; `src/h360/services/karingsoft.service.js` y su prueba `__tests__/karingsoft.parque.test.js` **sin** punto y coma. Comentarios en español.
- **Commits:** mensaje en español con el prefijo del plan, terminado en la línea `Co-Authored-By:` del modelo que hace el commit (Haiku: `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`).
- **Fallas de base del backend** (no son regresiones; no tocarlas): `src/masajes/__tests__/adapters.n8n.test.js`, `src/masajes/__tests__/adapters.test.js`, `tests/afiliadoEmpresaAccess.test.js`, `tests/invitacion.service.test.js`, `test/grupoIndivII.test.js`, `src/trk/__tests__/servidor.test.js`; intermitentes `tests/publicEventos.routes.test.js` y `tests/strictRateLimit.test.js`. No correr `servidor.test.js` sola: carga `server.js`.

---

## Tarea 1 (backend): ser querido y solicitante en la respuesta de la orden

**Files:**
- Modify: `src/sv/services/homenajesSala.repo.js` (función nueva y export)
- Modify: `src/sv/services/datosServicio.js` (`deContrato` y su comentario)
- Modify: `src/sv/controllers/prospectos.controller.js` (respuesta sin número en `ordenServicio`)
- Test: `tests/homenajesSala.repo.test.js`, `tests/datosServicio.test.js`, `tests/prospectosOrdenServicio.routes.test.js`

**Interfaces:**
- Produces: `repo.solicitanteDeContrato(contrato: string) → Promise<{ nombre_contacto, telefono_contacto } | null>`.
- Produces: `datosServicio.deContrato(contrato) → { erp_error, encontrada, servicio, ser_querido: string|null, contratante, solicitante: { nombre: string|null, telefono: string|null } | null }`.
- Produces: `GET /prospectos/:id/orden-servicio` → `{ success: true, data: { contrato, encontrada, erp_error, servicio, ser_querido, contratante, solicitante } }`; sin número: todo en `null`.

- [ ] **Step 1: Pruebas que fallan — repo**

En `tests/homenajesSala.repo.test.js`, dentro del `describe('homenajesSala.repo', …)`, después de la prueba `asistenciasConContrato devuelve los ids…`, agregar:

```js
  test('solicitanteDeContrato toma la asistencia más reciente del contrato con nombre o teléfono', async () => {
    sequelize.query.mockResolvedValue([{ nombre_contacto: 'ANA RUIZ', telefono_contacto: '3001112233' }]);
    expect(await repo.solicitanteDeContrato('42662')).toEqual({ nombre_contacto: 'ANA RUIZ', telefono_contacto: '3001112233' });
    const [sql, opts] = sequelize.query.mock.calls[0];
    const plano = sql.replace(/\s+/g, ' ');
    expect(plano).toMatch(/SELECT a\.nombre_contacto, a\.telefono_contacto FROM asistencias a/);
    expect(plano).toMatch(/WHERE a\.contrato = :contrato/);
    expect(plano).toMatch(/TRIM\(COALESCE\(a\.nombre_contacto, ''\)\) <> '' OR TRIM\(COALESCE\(a\.telefono_contacto, ''\)\) <> ''/);
    expect(plano).toMatch(/ORDER BY a\.id DESC LIMIT 1/);
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/i);
    expect(opts).toEqual({ replacements: { contrato: '42662' }, type: 'SELECT' });
  });

  test('solicitanteDeContrato sin asistencias con datos devuelve null', async () => {
    sequelize.query.mockResolvedValue([]);
    expect(await repo.solicitanteDeContrato('42662')).toBeNull();
  });
```

- [ ] **Step 2: Pruebas que fallan — datosServicio**

En `tests/datosServicio.test.js`:

1. La primera línea pasa a simular también la función nueva:

```js
jest.mock('../src/sv/services/homenajesSala.repo', () => ({ exequiasDe: jest.fn(), asistenciasConContrato: jest.fn(), solicitanteDeContrato: jest.fn() }));
```

2. En el `beforeEach` de arriba, después de `repo.asistenciasConContrato.mockResolvedValue([]);`, agregar:

```js
  repo.solicitanteDeContrato.mockResolvedValue(null);
```

3. En `describe('datosServicio.deContrato', …)`, la prueba `orden conocida: datos del ERP, contratante y encontrada` pasa a esperar los dos campos nuevos. Reemplazar su `expect(r).toEqual({ … })` por:

```js
    expect(r).toEqual({
      erp_error: null,
      encontrada: true,
      ser_querido: null,
      contratante: CONTRATANTE,
      solicitante: null,
      servicio: {
        tipo_servicio: 'PLAN EXEQUIAL', convenio: 'COOMEVA',
        destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
        observaciones: 'Llegan a las 3', exequias: []
      }
    });
```

4. Reemplazar la prueba `el servicio de la ficha no trae el ser querido ni el contratante de la orden` (la última del `describe`) por:

```js
  test('el servicio de la ficha no trae el ser querido, ni el contratante, ni el solicitante', async () => {
    ks.resumenServicios.mockResolvedValue({ 42662: ORDEN({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE }) });
    repo.solicitanteDeContrato.mockResolvedValue({ nombre_contacto: 'ANA RUIZ', telefono_contacto: '3001112233' });
    const r = await datosServicio.deContrato('42662');
    expect(r.servicio).not.toHaveProperty('ser_querido');
    expect(r.servicio).not.toHaveProperty('contratante');
    expect(r.servicio).not.toHaveProperty('solicitante');
    expect(r.contratante).toEqual(CONTRATANTE);
  });

  test('ser querido del ERP y solicitante de la asistencia de H360 (spec 2026-12-22)', async () => {
    ks.resumenServicios.mockResolvedValue({ 42662: ORDEN({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE }) });
    repo.solicitanteDeContrato.mockResolvedValue({ nombre_contacto: '  ANA   RUIZ ', telefono_contacto: ' 3001112233 ' });
    const r = await datosServicio.deContrato('42662');
    expect(repo.solicitanteDeContrato).toHaveBeenCalledWith('42662');
    expect(r.ser_querido).toBe('PEREZ GOMEZ LUIS');
    expect(r.contratante).toEqual(CONTRATANTE);
    expect(r.solicitante).toEqual({ nombre: 'ANA RUIZ', telefono: '3001112233' });
  });

  test('el solicitante sale aunque el ERP no conozca la orden o falle', async () => {
    repo.solicitanteDeContrato.mockResolvedValue({ nombre_contacto: 'ANA RUIZ', telefono_contacto: null });
    const noConoce = await datosServicio.deContrato('42662');
    expect(noConoce).toMatchObject({
      encontrada: false, ser_querido: null, contratante: null, solicitante: { nombre: 'ANA RUIZ', telefono: null }
    });
    ks.resumenServicios.mockRejectedValue(new Error('Failed to connect'));
    const caido = await datosServicio.deContrato('42662');
    expect(caido).toMatchObject({
      erp_error: ERP_ERROR, encontrada: null, ser_querido: null, contratante: null, solicitante: { nombre: 'ANA RUIZ', telefono: null }
    });
  });

  test('solicitante con solo teléfono: nombre null; sin datos: null', async () => {
    repo.solicitanteDeContrato.mockResolvedValue({ nombre_contacto: '   ', telefono_contacto: '3001112233' });
    expect((await datosServicio.deContrato('42662')).solicitante).toEqual({ nombre: null, telefono: '3001112233' });
    repo.solicitanteDeContrato.mockResolvedValue({ nombre_contacto: ' ', telefono_contacto: null });
    expect((await datosServicio.deContrato('42662')).solicitante).toBeNull();
    repo.solicitanteDeContrato.mockResolvedValue(null);
    expect((await datosServicio.deContrato('42662')).solicitante).toBeNull();
  });

  test('si falla la lectura del solicitante en H360, el error sube', async () => {
    repo.solicitanteDeContrato.mockRejectedValue(new Error('db caída'));
    await expect(datosServicio.deContrato('42662')).rejects.toThrow('db caída');
  });

  test('el log no lleva el ser querido ni el solicitante', async () => {
    ks.resumenServicios.mockResolvedValue({ 42662: ORDEN({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE }) });
    repo.solicitanteDeContrato.mockResolvedValue({ nombre_contacto: 'ANA RUIZ', telefono_contacto: '3001112233' });
    await datosServicio.deContrato('42662');
    const todo = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls, logger.error.mock.calls]);
    expect(todo).not.toMatch(/PEREZ|ANA RUIZ|3001112233/);
  });
```

- [ ] **Step 3: Pruebas que fallan — ruta**

En `tests/prospectosOrdenServicio.routes.test.js`:

1. `DATOS` pasa a traer los dos campos nuevos (el controlador los deja pasar tal cual):

```js
const DATOS = {
  erp_error: null, encontrada: true,
  servicio: { tipo_servicio: 'Completos', convenio: 'Planes Integral', destino_final: null, observaciones: null, exequias: [] },
  ser_querido: 'PEREZ GOMEZ LUIS',
  contratante: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' },
  solicitante: { nombre: 'ANA RUIZ', telefono: '3001112233' }
};
const SIN_ORDEN = { contrato: null, encontrada: null, erp_error: null, servicio: null, ser_querido: null, contratante: null, solicitante: null };
```

2. En la prueba `el rastro no lleva número de contrato, nombre ni teléfono`, el regex pasa a:

```js
    expect(JSON.stringify(logger.info.mock.calls)).not.toMatch(/42662|MARTA|3001234567|PEREZ|ANA RUIZ|3001112233/);
```

- [ ] **Step 4: Ver que fallan**

Run: `npx jest tests/homenajesSala.repo.test.js tests/datosServicio.test.js tests/prospectosOrdenServicio.routes.test.js`
Expected: FAIL — `repo.solicitanteDeContrato is not a function` en el repo; en `deContrato` faltan `ser_querido`/`solicitante`; la respuesta sin número de la ruta no trae `ser_querido` ni `solicitante`.

- [ ] **Step 5: Implementar — repo**

En `src/sv/services/homenajesSala.repo.js`, después de `asistenciasConContrato`, agregar:

```js
// Contacto de la asistencia más reciente de Homenajes360 con ese contrato que tenga
// nombre o teléfono: el solicitante de la tarjeta de la orden en la ficha del cliente
// (spec 2026-12-22). Devuelve la fila o null.
async function solicitanteDeContrato(contrato) {
  const filas = await sequelize.query(
    `SELECT a.nombre_contacto, a.telefono_contacto
       FROM asistencias a
      WHERE a.contrato = :contrato
        AND (TRIM(COALESCE(a.nombre_contacto, '')) <> '' OR TRIM(COALESCE(a.telefono_contacto, '')) <> '')
      ORDER BY a.id DESC
      LIMIT 1`,
    { replacements: { contrato }, type: QueryTypes.SELECT }
  );
  return filas[0] || null;
}
```

Y el export queda:

```js
module.exports = { listarEnCurso, obtener, exequiasDe, asistenciasConContrato, solicitanteDeContrato, registradosEntre, estaEnCurso };
```

- [ ] **Step 6: Implementar — datosServicio**

En `src/sv/services/datosServicio.js`, reemplazar el comentario y la función `deContrato` completos por:

```js
// El contacto de la asistencia de H360 (el solicitante) como { nombre, telefono }:
// recortados, el nombre sin espacios repetidos; null si no queda ningún dato.
function solicitanteDe(fila) {
  const nombre = textoONull(String(fila?.nombre_contacto ?? '').replace(/\s+/g, ' '));
  const telefono = textoONull(fila?.telefono_contacto);
  return nombre || telefono ? { nombre, telefono } : null;
}

/**
 * Datos del servicio de la orden que el asesor anotó en el prospecto, con las
 * mismas reglas que las tarjetas de salas, y quiénes (spec 2026-12-22): el ser
 * querido y el contratante de la orden en el ERP, y el solicitante (contacto de
 * la asistencia en H360). Nunca se mezclan. `contrato` llega limpio
 * (utils/ordenServicio). `encontrada` dice si el ERP conoce la orden; es null
 * cuando el ERP no respondió.
 */
async function deContrato(contrato) {
  const [exequias, erp, contacto] = await Promise.all([
    repo.asistenciasConContrato(contrato).then((ids) => repo.exequiasDe(ids)),
    leerErp([contrato], LECTURA_PROSPECTO),
    repo.solicitanteDeContrato(contrato)
  ]);
  const orden = erp.resumen[contrato] || null;
  return {
    erp_error: erp.error,
    encontrada: erp.error ? null : !!orden,
    servicio: servicioDe(orden, exequias.map(exequiaH360)),
    ser_querido: orden?.ser_querido ?? null,
    contratante: orden?.contratante ?? null,
    solicitante: solicitanteDe(contacto)
  };
}
```

`textoONull`, `servicioDe`, `exequiaH360`, `leerErp` y `LECTURA_PROSPECTO` ya existen en el archivo. El `module.exports` no cambia.

- [ ] **Step 7: Implementar — controlador**

En `src/sv/controllers/prospectos.controller.js`, función `ordenServicio`, la respuesta sin número queda:

```js
      return ok(res, { contrato: null, encontrada: null, erp_error: null, servicio: null, ser_querido: null, contratante: null, solicitante: null });
```

- [ ] **Step 8: Ver que pasan**

Run: `npx jest tests/homenajesSala.repo.test.js tests/datosServicio.test.js tests/prospectosOrdenServicio.routes.test.js tests/conTope.test.js`
Expected: PASS, las 4 suites, sin avisos.

- [ ] **Step 9: Commit**

```bash
git add src/sv/services/homenajesSala.repo.js src/sv/services/datosServicio.js src/sv/controllers/prospectos.controller.js tests/homenajesSala.repo.test.js tests/datosServicio.test.js tests/prospectosOrdenServicio.routes.test.js
git commit -m "feat(sv): la orden de la ficha devuelve el ser querido del ERP y el solicitante de H360

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 2 (backend): exhumaciones de los lotes por cédula, con su vínculo

**Files:**
- Modify: `src/h360/services/karingsoft.service.js` (consulta de exhumaciones dentro de `CONSULTA_PARQUE`, y el mapeo de `exhumaciones` en `ordenParque`)
- Test: `src/h360/services/__tests__/karingsoft.parque.test.js`

**Interfaces:**
- Produces: cada exhumación de `karingsoft.ordenParque(numero)` pasa a `{ vinculo: 'orden' | 'cedula', fecha, procedimiento, observaciones }`.

- [ ] **Step 1: Pruebas que fallan**

En `src/h360/services/__tests__/karingsoft.parque.test.js` (sin punto y coma):

1. La constante `EXHUMACION` pasa a:

```js
const EXHUMACION = { vinculo: 'orden', fecha: '2031-01-15', procedimiento: 'TRASLADO A OSARIO', observaciones: ' Con la familia ' }
```

2. En la prueba `exhumaciones, cremación y responsables con los WHERE de la consulta del usuario`, reemplazar la línea

```js
    expect(sql).toContain('WHERE e.orden_servicio_parque = @p_orden OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden)')
```

por:

```js
    expect(sql).toContain('WHERE e.orden_servicio_parque = @p_orden OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden OR l.id_fallecido IN (SELECT o.id_fallecido FROM salas_ordenes o WHERE o.orden_servicio = @p_orden AND o.tipo = 1 AND o.id_fallecido > 0)) ORDER BY e.fecha')
    expect(sql).toContain("CASE WHEN e.orden_servicio_parque = @p_orden OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden) THEN 'orden' ELSE 'cedula' END AS vinculo")
```

3. En la prueba `arma las cinco partes con los textos recortados y los vacíos en null`, la línea esperada de exhumaciones pasa a:

```js
      exhumaciones: [{ vinculo: 'orden', fecha: '2031-01-15', procedimiento: 'TRASLADO A OSARIO', observaciones: 'Con la familia' }],
```

4. Agregar, después de la prueba `el contrato del lote es numero_contrato y, si no hay, contrato; el vínculo puede ser por cédula`:

```js
  test('la exhumación de un lote por cédula sale con vínculo cedula; cualquier otro valor es orden', async () => {
    conjuntos = [[CABECERA], [], [EXHUMACION, { ...EXHUMACION, vinculo: 'cedula' }, { ...EXHUMACION, vinculo: null }], [], []]
    const r = await ks.ordenParque('024132')
    expect(r.exhumaciones.map(e => e.vinculo)).toEqual(['orden', 'cedula', 'orden'])
  })
```

- [ ] **Step 2: Ver que fallan**

Run: `npx jest src/h360/services/__tests__/karingsoft.parque.test.js`
Expected: FAIL — el WHERE nuevo y la columna `vinculo` no están en el SQL; las exhumaciones no traen `vinculo`.

- [ ] **Step 3: Implementar — SQL**

En `src/h360/services/karingsoft.service.js`, dentro de `CONSULTA_PARQUE`, reemplazar la consulta de exhumaciones completa:

```sql
  SELECT TOP ${TOPE_PARQUE}
         CONVERT(varchar(10), e.fecha, 23)               AS fecha,
         e.procedicmiento_seguir AS procedimiento,
         e.observaciones                                 AS observaciones
    FROM lotes_usos_exumaciones e
   WHERE e.orden_servicio_parque = @p_orden
      OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l
                           WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden)
   ORDER BY e.fecha;
```

por:

```sql
  SELECT TOP ${TOPE_PARQUE}
         CASE WHEN e.orden_servicio_parque = @p_orden
                OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l
                                     WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden)
              THEN 'orden' ELSE 'cedula' END             AS vinculo,
         CONVERT(varchar(10), e.fecha, 23)               AS fecha,
         e.procedicmiento_seguir AS procedimiento,
         e.observaciones                                 AS observaciones
    FROM lotes_usos_exumaciones e
   WHERE e.orden_servicio_parque = @p_orden
      OR e.activo_uso IN (SELECT l.activo_uso FROM lotes_usos l
                           WHERE l.orden_servicio = @p_orden OR l.orden_servicio_parque = @p_orden
                              OR l.id_fallecido IN (SELECT o.id_fallecido FROM salas_ordenes o
                                                     WHERE o.orden_servicio = @p_orden AND o.tipo = 1 AND o.id_fallecido > 0))
   ORDER BY e.fecha;
```

`procedicmiento_seguir` y `lotes_usos_exumaciones` van con la ortografía del ERP: no corregirlas.

- [ ] **Step 4: Implementar — mapeo**

En `ordenParque`, el mapeo de exhumaciones queda (sin punto y coma):

```js
    exhumaciones: exhumaciones.map(f => ({
      vinculo: f.vinculo === 'cedula' ? 'cedula' : 'orden',
      fecha: textoONull(f.fecha),
      procedimiento: textoONull(f.procedimiento),
      observaciones: textoONull(f.observaciones),
    })),
```

Si el comentario de `CONSULTA_PARQUE` describe las exhumaciones como "solo por número de orden", ajustarlo a "por número de orden o por la cédula del fallecido (spec 2026-12-22)".

- [ ] **Step 5: Ver que pasan**

Run: `npx jest src/h360/services/__tests__/`
Expected: PASS, todas las suites del servicio del ERP.

- [ ] **Step 6: Suite completa del backend**

Run: `npx jest 2>&1 | tail -40`
Expected: solo fallan las suites de base de las restricciones globales (y, a veces, las dos intermitentes). Cualquier otra que falle se corre sola; si sigue fallando, se reporta sin tocar código ajeno.

- [ ] **Step 7: Commit**

```bash
git add src/h360/services/karingsoft.service.js src/h360/services/__tests__/karingsoft.parque.test.js
git commit -m "feat(sv): la orden de parque trae también las exhumaciones de los lotes por cédula, con su vínculo

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 3 (GenFlow): ser querido y solicitante en la tarjeta "Contrato N"

**Files:**
- Modify: `src/components/crm/OrdenServicioCliente.vue`
- Test: `src/components/crm/__tests__/OrdenServicioCliente.spec.js`

**Interfaces:**
- Consumes: `prospectosApi.ordenServicio(id)` → `{ success, data: { contrato, encontrada, erp_error, servicio, ser_querido: string|null, contratante, solicitante: { nombre, telefono } | null } }` (Tarea 1).

- [ ] **Step 1: Pruebas que fallan**

En `src/components/crm/__tests__/OrdenServicioCliente.spec.js`, dentro del `describe('OrdenServicioCliente', …)`, después de la prueba `contratante sin nombre dice "Sin nombre registrado"; sin contratante no hay línea`, agregar:

```js
  it('muestra el ser querido bajo el título y el solicitante después del contratante (spec 2026-12-22)', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP({
      ser_querido: 'PEREZ GOMEZ LUIS', solicitante: { nombre: 'ANA RUIZ', telefono: '3001112233' }
    }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'orden-ser-querido')).toBe('Ser querido: PEREZ GOMEZ LUIS');
    expect(texto(w, 'orden-solicitante')).toBe('Solicitante: ANA RUIZ · 3001112233');
    const html = w.html();
    const pos = (id) => html.indexOf(`data-testid="${id}"`);
    expect(pos('orden-titulo')).toBeLessThan(pos('orden-ser-querido'));
    expect(pos('orden-ser-querido')).toBeLessThan(pos('servicio-convenio'));
    expect(pos('servicio-convenio')).toBeLessThan(pos('orden-contratante'));
    expect(pos('orden-contratante')).toBeLessThan(pos('orden-solicitante'));
  });

  it('solicitante sin nombre dice "Sin nombre registrado"; sin ser querido ni solicitante no hay líneas', async () => {
    prospectosApi.ordenServicio.mockResolvedValueOnce(RESP({ solicitante: { nombre: null, telefono: '3001112233' } }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'orden-solicitante')).toBe('Solicitante: Sin nombre registrado · 3001112233');
    expect(hay(w, 'orden-ser-querido')).toBe(false);

    prospectosApi.ordenServicio.mockResolvedValueOnce(RESP({ ser_querido: null, solicitante: null }));
    const w2 = montar();
    await flushPromises();
    expect(hay(w2, 'orden-ser-querido')).toBe(false);
    expect(hay(w2, 'orden-solicitante')).toBe(false);
  });

  it('con el ERP caído sale el solicitante de H360, sin ser querido ni contratante', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP({
      erp_error: 'No se pudieron leer los datos del ERP.', encontrada: null, servicio: { ...VACIO },
      ser_querido: null, contratante: null, solicitante: { nombre: 'ANA RUIZ', telefono: null }
    }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-orden')).toContain('No se pudieron leer los datos del ERP.');
    expect(texto(w, 'orden-solicitante')).toBe('Solicitante: ANA RUIZ');
    expect(hay(w, 'orden-ser-querido')).toBe(false);
    expect(hay(w, 'orden-contratante')).toBe(false);
  });
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/components/crm/__tests__/OrdenServicioCliente.spec.js`
Expected: FAIL — no existen `orden-ser-querido` ni `orden-solicitante`.

- [ ] **Step 3: Implementar**

En `src/components/crm/OrdenServicioCliente.vue`:

1. En el comentario de arriba, la primera frase pasa a:

```js
 * OrdenServicioCliente.vue — datos de la orden de servicio del ERP que el asesor
 * anotó en el prospecto (spec 2026-12-01): los mismos de las tarjetas de salas
 * (DatosServicio), el ser querido y el contratante de la orden, y el solicitante
 * de H360 (spec 2026-12-22).
```

2. En el `<template>`, entre el `<p v-if="noEncontrada" …>…</p>` y `<DatosServicio …/>`, agregar:

```html
    <div v-if="datos?.ser_querido" data-testid="orden-ser-querido" class="text-sm mb-1">
      <span class="text-text3">Ser querido:</span> {{ datos.ser_querido }}
    </div>
```

3. Después del `<div v-if="datos?.contratante" data-testid="orden-contratante" …>…</div>`, agregar:

```html
    <div v-if="datos?.solicitante" data-testid="orden-solicitante" class="text-sm mt-1">
      <span class="text-text3">Solicitante:</span>
      {{ datos.solicitante.nombre || 'Sin nombre registrado' }}
      <span v-if="datos.solicitante.telefono" class="text-text3">· {{ datos.solicitante.telefono }}</span>
    </div>
```

- [ ] **Step 4: Ver que pasan**

Run: `npx vitest run src/components/crm/__tests__/OrdenServicioCliente.spec.js src/views/prenecesidad/__tests__/FichaCliente.orden.spec.js`
Expected: PASS, sin avisos de Vue.

- [ ] **Step 5: Commit**

```bash
git add src/components/crm/OrdenServicioCliente.vue src/components/crm/__tests__/OrdenServicioCliente.spec.js
git commit -m "feat(crm): la tarjeta de la orden muestra el ser querido y el solicitante

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 4 (GenFlow): marca "por cédula" en las exhumaciones de la orden de parque

**Files:**
- Modify: `src/components/crm/OrdenParqueCliente.vue` (computed `exhumaciones` y su lista)
- Test: `src/components/crm/__tests__/OrdenParqueCliente.spec.js`

**Interfaces:**
- Consumes: cada exhumación de `GET /prospectos/:id/orden-parque` → `{ vinculo: 'orden' | 'cedula', fecha, procedimiento, observaciones }` (Tarea 2).

- [ ] **Step 1: Pruebas que fallan**

En `src/components/crm/__tests__/OrdenParqueCliente.spec.js`:

1. La constante `EXHUMACION` pasa a:

```js
const EXHUMACION = { vinculo: 'orden', fecha: '2031-01-15', procedimiento: 'TRASLADO A OSARIO', observaciones: 'Con la familia' };
```

2. Después de la prueba `el lote vinculado por cédula lleva la marca "por cédula"`, agregar:

```js
  it('la exhumación de un lote hallado por cédula lleva la marca "por cédula"', async () => {
    prospectosApi.ordenParque.mockResolvedValue(RESP({
      exhumaciones: [EXHUMACION, { ...EXHUMACION, vinculo: 'cedula', fecha: '2019-06-05', procedimiento: 'EXHUMACION' }]
    }));
    const w = montar();
    await flushPromises();
    const filas = w.findAll('[data-testid="parque-exhumacion"]');
    expect(filas).toHaveLength(2);
    expect(filas[0].find('[data-testid="exhumacion-por-cedula"]').exists()).toBe(false);
    expect(filas[0].get('[data-testid="exhumacion-texto"]').text()).toBe('15 ene 2031 · TRASLADO A OSARIO · Con la familia');
    expect(filas[1].get('[data-testid="exhumacion-por-cedula"]').text()).toBe('por cédula');
    expect(filas[1].get('[data-testid="exhumacion-texto"]').text()).toBe('05 jun 2019 · EXHUMACION · Con la familia');
  });
```

- [ ] **Step 2: Ver que fallan**

Run: `npx vitest run src/components/crm/__tests__/OrdenParqueCliente.spec.js`
Expected: FAIL — no existen `exhumacion-por-cedula` ni `exhumacion-texto`.

- [ ] **Step 3: Implementar**

En `src/components/crm/OrdenParqueCliente.vue`:

1. El computed `exhumaciones` queda:

```js
const exhumaciones = computed(() => (datos.value?.exhumaciones || [])
  .map((e) => ({
    porCedula: e.vinculo === 'cedula',
    texto: unir(fecha(e.fecha), e.procedimiento, e.observaciones)
  }))
  .filter((e) => e.texto));
```

2. En el `<template>`, el `<li>` de exhumaciones queda:

```html
          <li v-for="(e, i) in exhumaciones" :key="i" data-testid="parque-exhumacion" class="break-words">
            <span v-if="e.porCedula" data-testid="exhumacion-por-cedula"
                  class="mr-1 rounded-full bg-gold/10 px-2 py-0.5 text-xs font-semibold text-gold">por cédula</span>
            <span data-testid="exhumacion-texto">{{ e.texto }}</span>
          </li>
```

- [ ] **Step 4: Ver que pasan**

Run: `npx vitest run src/components/crm/__tests__/OrdenParqueCliente.spec.js`
Expected: PASS.

- [ ] **Step 5: Suite completa y build**

Run: `npx vitest run 2>&1 | tail -15` y luego `npm run build 2>&1 | tail -5`
Expected: todas las pruebas pasan y el build termina sin error. No publicar nada; no agregar `dist/` al commit.

- [ ] **Step 6: Commit**

```bash
git add src/components/crm/OrdenParqueCliente.vue src/components/crm/__tests__/OrdenParqueCliente.spec.js
git commit -m "feat(crm): las exhumaciones de lotes por cédula llevan la marca por cédula

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Publicación (después de la revisión final, cada paso con el sí del usuario)

1. Push del backend: `git push origin feat/ficha-personas:main` desde el worktree del backend, comprobando antes que es avance rápido sobre origin/main.
2. El usuario corre deploy-mantix.
3. GenFlow: mezclar `feat/ficha-personas` en `main` (avance rápido), pruebas y build, push, respaldo y `publicar-genflow.sh`, comprobación de `assets/*.js` y `sw.js` por web.
