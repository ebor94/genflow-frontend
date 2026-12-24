# Contratante y solicitante de la orden según KaringSoft — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la ficha del cliente y Salas de velación muestren como contratante al TITULAR de la orden y como solicitante al bloque SOLICITANTE de KaringSoft, y que "Atender contratante" siga esa misma regla.

**Architecture:** En el backend, `karingsoft.resumenServicios` con la opción `conPersonas` lee el titular (`salas_ordenes.id_titular` → `terceros`) como `contratante` y los campos `*_cotizante` como `solicitante`. `datosServicio` los entrega a las tarjetas de Salas, a la ficha (con el contacto de H360 como respaldo del solicitante) y a `atender` (`personasDe`). `atender` sigue la cadena contratante → solicitante del ERP → contacto de H360, con un tercer origen `'ERP_SOLICITANTE'`. En GenFlow, `personasSala` aplica la misma cadena y la ventana de atender muestra la nota también para el solicitante del ERP. La ficha no cambia de código.

**Tech Stack:** Backend Express + Joi + `mssql` (ERP, simulado en las pruebas), pruebas jest + supertest. GenFlow Vue 3 `<script setup>` + Pinia, pruebas Vitest + happy-dom + @vue/test-utils + @pinia/testing.

Spec: `docs/superpowers/specs/2026-12-24-contratante-titular-design.md` (GenFlow, commit 41bd071).

## Global Constraints

- **Worktrees y ramas:** backend `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-contratante-titular` (rama `fix/contratante-titular` desde origin/main 8ceb61d); GenFlow `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-contratante-titular` (rama `fix/contratante-titular`, base main b3302ca). `node_modules` es un enlace: no correr `npm install`. No push, no tocar `main`, no cambiar de rama.
- **Nunca** arrancar `server.js`, ni `sequelize.sync`, ni conectarse a ninguna base ni al ERP. Las pruebas simulan `mssql`, los modelos y las consultas.
- **Quién es quién:**
  - **Ser querido:** el fallecido de la orden en el ERP. Sin cambio.
  - **Contratante:** el titular de la orden: `terceros.nombre` y `terceros.telefonos` del tercero `salas_ordenes.id_titular`, con el JOIN `ti.compania = so.compania AND ti.tercero = so.id_titular`.
  - **Solicitante:** el bloque SOLICITANTE de la orden en el ERP, con las expresiones de hoy del cotizante (nombre: `nombres_cotizante + primer_apellido_cotizante + segundo_apellido_cotizante`; teléfono: `telefonos_cotizante`, si está vacío `telefono_servicio`, si está vacío `telefonos_reclama`). Si el ERP no tiene solicitante, no responde o no conoce la orden, el contacto de la asistencia en H360, como hoy.
- **Nunca se mezclan.** Cada persona sale entera de una sola fuente. El teléfono de una persona no completa a otra.
- **Nombres:** la opción de `resumenServicios` es `conPersonas` (antes `conContratante`). Las claves son `contratante` y `solicitante`, cada una `{ nombre, telefono }` o `null`. `datosServicio.contratanteDe` se reemplaza por `datosServicio.personasDe(contrato)` → `{ contratante, solicitante }`.
- **Orígenes al atender:** `'ERP'` (contratante del ERP), `'ERP_SOLICITANTE'` (solicitante del ERP), `'H360'` (contacto de H360). El rol es `contratante` solo con `'ERP'` y `solicitante` con los otros dos.
- **Textos exactos de la ventana de atender:** etiqueta "Contratante" (origen `'ERP'`) o "Solicitante" (los otros dos); nota "Sin contratante en el ERP: se atiende al solicitante." (`data-testid="nota-solicitante"`) con cualquier origen distinto de `'ERP'`.
- **Logs:** solo identificadores y orígenes; nunca nombres ni teléfonos.
- **Datos en las pruebas:** nombres y teléfonos inventados, nunca los de contratos reales.
- **No cambian:** el formato R-34 (`CONSULTA_R34_CABECERA` y su comentario), el reporte de salas (`LECTURA_REPORTE`, sin opción), la pantalla de la ficha (`OrdenServicioCliente.vue`: solo su comentario de cabecera) y las líneas de las tarjetas de Salas. Sin migración.
- **Estilo:** `src/h360/services/karingsoft.service.js` y sus pruebas van **sin** punto y coma; los archivos de `src/sv/`, `tests/` y GenFlow van **con** punto y coma. Comentarios en español.
- **Commits:** mensaje en español con el prefijo del plan, terminado en `Co-Authored-By:` del modelo que hace el commit (Haiku: `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`).
- **Suite completa del backend:** `npx jest --testPathIgnorePatterns=/node_modules/ '--testPathIgnorePatterns=\.int\.test\.js$' --testPathIgnorePatterns=src/trk/__tests__/servidor.test.js`. Pasar los tres patrones: el de línea de comandos reemplaza al de package.json, y sin `\.int\.test\.js$` corren las pruebas de integración. Fallas de base (no son regresiones; no tocarlas): `src/masajes/__tests__/adapters.n8n.test.js`, `src/masajes/__tests__/adapters.test.js`, `tests/afiliadoEmpresaAccess.test.js`, `tests/invitacion.service.test.js`, `test/grupoIndivII.test.js`; intermitentes `tests/publicEventos.routes.test.js` y `tests/strictRateLimit.test.js`. Nunca correr `src/trk/__tests__/servidor.test.js`.

---

## Tarea 1 (backend): el ERP entrega el titular como contratante y el bloque SOLICITANTE como solicitante

**Files:**
- Modify: `src/h360/services/karingsoft.service.js` (bloque `CONTRATANTE_COLUMNAS`/`CONTRATANTE_APPLY` y su comentario, ~líneas 766-788; `consultaResumen`; `armarResumen`; comentario y firma de `resumenServicios`)
- Modify: `src/h360/services/__tests__/karingsoft.resumen.test.js` (describe del contratante, ~líneas 236-276, y la prueba del ser querido, ~línea 283)

**Interfaces:**
- Produces: `karingsoft.resumenServicios(contratos, { conPersonas = false } = {})`. Con `conPersonas: true`, cada orden trae además `contratante: { nombre, telefono } | null` (el titular) y `solicitante: { nombre, telefono } | null` (el bloque SOLICITANTE). Sin la opción, no trae ninguna de las dos claves. La Tarea 2 lo llama con `{ conPersonas: true }`.

- [ ] **Step 1: Pruebas que fallan**

En `src/h360/services/__tests__/karingsoft.resumen.test.js`, reemplazar el `describe('resumenServicios: contratante de la orden (ficha del prospecto)', …)` completo por:

```js
describe('resumenServicios: contratante y solicitante de la orden (spec 2026-12-24)', () => {
  test('sin la opción, la consulta no lee ni el titular ni el bloque SOLICITANTE', async () => {
    filas = [FILA()]
    const r = await ks.resumenServicios(['42652'])
    expect(consultas[0].sql).not.toMatch(/cotizante|id_titular|salas_ordenes so\b|\bpe\./)
    expect(r['42652']).not.toHaveProperty('contratante')
    expect(r['42652']).not.toHaveProperty('solicitante')
  })

  test('con la opción, el contratante es el titular: el tercero de salas_ordenes.id_titular', async () => {
    await ks.resumenServicios(['42652'], { conPersonas: true })
    const sql = plano(consultas[0].sql)
    expect(sql).toMatch(/OUTER APPLY \(SELECT TOP 1 .* FROM salas_ordenes so LEFT JOIN terceros ti ON ti\.compania = so\.compania AND ti\.tercero = so\.id_titular WHERE so\.orden_servicio = o\.orden_servicio\) pe/)
    expect(sql).toContain('RTRIM(ti.nombre) AS contratante,')
    expect(sql).toContain('ti.telefonos AS contratante_telefono,')
  })

  test('con la opción, el solicitante es el bloque SOLICITANTE (*_cotizante) con las expresiones del R-34', async () => {
    await ks.resumenServicios(['42652'], { conPersonas: true })
    const sql = plano(consultas[0].sql)
    expect(sql).toMatch(/ISNULL\(so\.nombres_cotizante, ''\).*ISNULL\(so\.primer_apellido_cotizante, ''\).*ISNULL\(so\.segundo_apellido_cotizante, ''\)\)\)\)\) AS solicitante,/)
    expect(sql).toContain("COALESCE(NULLIF(RTRIM(so.telefonos_cotizante), ''), NULLIF(RTRIM(so.telefono_servicio), ''), NULLIF(RTRIM(so.telefonos_reclama), ''), ''))) AS solicitante_telefono")
    expect(sql).toMatch(/AS destino_lugar, pe\.contratante, pe\.contratante_telefono, pe\.solicitante, pe\.solicitante_telefono FROM salas_ordenes_view o/)
  })

  test('con la opción el filtro de la orden sigue siendo el último WHERE, y solo lee', async () => {
    await ks.resumenServicios(['A-1', 'A-2'], { conPersonas: true })
    const where = whereExterior(consultas[0].sql)
    expect(where).toMatch(/o\.tipo_documento = 50/)
    expect(where).toMatch(/o\.orden_servicio IN \(@p_c0, @p_c1\)/)
    expect(consultas[0].sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|ALTER)\b/i)
    expect(nombresEnSql(consultas[0].sql)).toEqual(nombresAtados(consultas[0].params))
  })

  test('entrega el contratante y el solicitante recortados y con los espacios colapsados', async () => {
    filas = [FILA({
      contratante: 'GOMEZ  RUIZ MARTA ', contratante_telefono: ' 3001234567 ',
      solicitante: ' ANA  PEREZ ', solicitante_telefono: ' 3112223344  3005556677 '
    })]
    const r = await ks.resumenServicios(['42652'], { conPersonas: true })
    expect(r['42652'].contratante).toEqual({ nombre: 'GOMEZ RUIZ MARTA', telefono: '3001234567' })
    expect(r['42652'].solicitante).toEqual({ nombre: 'ANA PEREZ', telefono: '3112223344  3005556677' })
    expect(r['42652'].convenio).toBe('COOMEVA')
  })

  test('sin nombre ni teléfono cada persona es null; con uno solo conserva ese', async () => {
    filas = [
      FILA({ orden_servicio: 'A', contratante: null, contratante_telefono: null, solicitante: '  ', solicitante_telefono: '' }),
      FILA({ orden_servicio: 'B', contratante: null, contratante_telefono: '3001234567', solicitante: 'ANA PEREZ', solicitante_telefono: null })
    ]
    const r = await ks.resumenServicios(['A', 'B'], { conPersonas: true })
    expect(r.A.contratante).toBeNull()
    expect(r.A.solicitante).toBeNull()
    expect(r.B.contratante).toEqual({ nombre: null, telefono: '3001234567' })
    expect(r.B.solicitante).toEqual({ nombre: 'ANA PEREZ', telefono: null })
  })
})
```

En el mismo archivo, en `describe('resumenServicios: ser querido (spec 2026-12-09)', …)`, cambiar la línea:

```js
    await ks.resumenServicios(['A-1'], { conContratante: true })
```

por:

```js
    await ks.resumenServicios(['A-1'], { conPersonas: true })
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest src/h360/services/__tests__/karingsoft.resumen.test.js`
Expected: FAIL. Fallan las pruebas nuevas del titular, del solicitante y de las personas. La consulta todavía usa `ct.contratante` y el cotizante como contratante, y la opción `conPersonas` no existe.

- [ ] **Step 3: Implementación**

En `src/h360/services/karingsoft.service.js`, reemplazar desde el comentario `/* El contratante de la orden: el cotizante de salas_ordenes, con las mismas` hasta el final de `CONTRATANTE_APPLY` (la línea que termina en `WHERE so.orden_servicio = o.orden_servicio) ct\``) por:

```js
/* Quiénes de la orden (spec 2026-12-24), con la primera fila del contrato en
   salas_ordenes, como el R-34:
   - el contratante es el TITULAR: el tercero de salas_ordenes.id_titular, con su
     nombre y sus teléfonos de terceros. Es el mismo JOIN de la orden de parque,
     que sale de la consulta que pasó el usuario. Los teléfonos salen crudos, como
     en la orden de parque, y se recortan en armarResumen;
   - el solicitante es el bloque SOLICITANTE de la orden en KaringSoft: los campos
     *_cotizante, con las mismas expresiones de la cabecera del R-34.
   Lo piden la ficha del prospecto y la pantalla de salas, también al atender. Sin
   la opción la consulta no lee ninguno de los dos. */
const PERSONAS_COLUMNAS = `,
       pe.contratante, pe.contratante_telefono, pe.solicitante, pe.solicitante_telefono`
const PERSONAS_APPLY = `
  OUTER APPLY (SELECT TOP 1
                 RTRIM(ti.nombre) AS contratante,
                 ti.telefonos AS contratante_telefono,
                 LTRIM(RTRIM(
                   LTRIM(RTRIM(ISNULL(so.nombres_cotizante, ''))) + ' ' +
                   LTRIM(RTRIM(ISNULL(so.primer_apellido_cotizante, ''))) + ' ' +
                   LTRIM(RTRIM(ISNULL(so.segundo_apellido_cotizante, ''))))) AS solicitante,
                 LTRIM(RTRIM(COALESCE(NULLIF(RTRIM(so.telefonos_cotizante), ''),
                                      NULLIF(RTRIM(so.telefono_servicio), ''),
                                      NULLIF(RTRIM(so.telefonos_reclama), ''), ''))) AS solicitante_telefono
                 FROM salas_ordenes so
                 LEFT JOIN terceros ti ON ti.compania = so.compania AND ti.tercero = so.id_titular
                WHERE so.orden_servicio = o.orden_servicio) pe`
```

En `consultaResumen`, cambiar la firma y las dos interpolaciones:

```js
function consultaResumen(parametros, conPersonas = false) {
```

```js
       RTRIM(${LUGAR_DESTINO_FINAL}) AS destino_lugar${conPersonas ? PERSONAS_COLUMNAS : ''}
```

```js
                ORDER BY CASE WHEN t.nombre IS NOT NULL THEN 0 ELSE 1 END, d.contador) df${conPersonas ? PERSONAS_APPLY : ''}
```

Justo antes de `function armarResumen(`, agregar:

```js
/* Una persona de la orden como { nombre, telefono }: recortados y el nombre con
   los espacios repetidos reducidos a uno (sin segundo apellido quedan dos en
   medio); null si los dos quedan vacíos. */
function personaDe(nombre, telefono) {
  const n = textoONull(String(nombre ?? '').replace(/\s+/g, ' '))
  const t = textoONull(telefono)
  return n || t ? { nombre: n, telefono: t } : null
}
```

En `armarResumen`, cambiar la firma a `function armarResumen(fila, conPersonas = false) {` y reemplazar el bloque `if (conContratante) { … }` completo por:

```js
  if (conPersonas) {
    resumen.contratante = personaDe(fila.contratante, fila.contratante_telefono)
    resumen.solicitante = personaDe(fila.solicitante, fila.solicitante_telefono)
  }
```

En el comentario de `resumenServicios`, reemplazar el párrafo:

```js
 * Con { conContratante: true } (ficha del prospecto y salas) cada
 * orden trae además contratante: { nombre, telefono } o null.
```

por:

```js
 * Con { conPersonas: true } (ficha del prospecto y salas) cada orden trae además
 * contratante (el titular) y solicitante (el bloque SOLICITANTE), cada uno
 * { nombre, telefono } o null (spec 2026-12-24).
```

Y en la función, cambiar la firma y las dos llamadas:

```js
async function resumenServicios(contratos, { conPersonas = false } = {}) {
```

```js
    .query(consultaResumen(validos.map((_, i) => `@p_c${i}`).join(', '), conPersonas))
```

```js
    resumen[contrato] = armarResumen(fila, conPersonas)
```

Comprobar que no queda ningún `conContratante` ni `CONTRATANTE_` en el archivo:

Run: `grep -n "conContratante\|CONTRATANTE_" src/h360/services/karingsoft.service.js`
Expected: sin salida.

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest src/h360/services/__tests__/`
Expected: PASS, todos los archivos de pruebas de `karingsoft` (resumen, duelo, parque, R-34 y los demás).

- [ ] **Step 5: Commit**

```bash
git add src/h360/services/karingsoft.service.js src/h360/services/__tests__/karingsoft.resumen.test.js
git commit -m "fix(h360): el resumen de la orden trae el titular como contratante y el bloque SOLICITANTE como solicitante

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 2 (backend): Salas, la ficha y atender reciben las dos personas del ERP

**Files:**
- Modify: `src/sv/services/datosServicio.js` (comentario de cabecera, `LECTURA_*`, `armar`, comentario y retorno de `deContrato`, `contratanteDe` → `personasDe`, `module.exports`)
- Modify: `tests/datosServicio.test.js`

**Interfaces:**
- Consumes: `karingsoft.resumenServicios(contratos, { conPersonas: true })` de la Tarea 1. Cada orden trae `contratante` y `solicitante` como `{ nombre, telefono } | null`.
- Produces:
  - `datosServicio.armar(homenajes)`: cada `servicios[id]` trae además `solicitante` (del ERP o `null`).
  - `datosServicio.deContrato(contrato)`: mismas claves de hoy. `solicitante` es el del ERP si existe; si no, el contacto de H360.
  - `datosServicio.personasDe(contrato)` → `Promise<{ contratante, solicitante }>`, cada uno `{ nombre, telefono } | null`. Nunca lanza.
  - `contratanteDe` deja de existir. La Tarea 3 cambia su único llamador (`salas.service.atender`) a `personasDe`. Hasta esa tarea, `salas.service` todavía llama a `contratanteDe`: sus pruebas lo simulan y siguen pasando.

- [ ] **Step 1: Pruebas que fallan**

En `tests/datosServicio.test.js`:

1. En la constante `VACIO`, cambiar `ser_querido: null, contratante: null` por `ser_querido: null, contratante: null, solicitante: null`.
2. En la prueba `'copia la orden del ERP que corresponde a su contrato'`, en el objeto esperado, cambiar `ser_querido: null, contratante: null` por `ser_querido: null, contratante: null, solicitante: null`.
3. Reemplazar la prueba `'cada homenaje trae el ser querido y el contratante de su orden (spec 2026-12-09)'` completa por:

```js
  test('cada homenaje trae el ser querido, el contratante y el solicitante de su orden (spec 2026-12-24)', async () => {
    ks.resumenServicios.mockResolvedValue({
      'C-55': ORDEN({
        ser_querido: 'PEREZ GOMEZ LUIS',
        contratante: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' },
        solicitante: { nombre: 'ANA RUIZ', telefono: '3001112233' }
      })
    });
    const r = await datosServicio.armar([H(55), H(56, { contrato: 'C-OTRO' })]);
    expect(r.servicios[55].ser_querido).toBe('PEREZ GOMEZ LUIS');
    expect(r.servicios[55].contratante).toEqual({ nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' });
    expect(r.servicios[55].solicitante).toEqual({ nombre: 'ANA RUIZ', telefono: '3001112233' });
    expect(r.servicios[56].ser_querido).toBeNull();
    expect(r.servicios[56].contratante).toBeNull();
    expect(r.servicios[56].solicitante).toBeNull();
  });
```

4. Cambiar las dos líneas `toHaveBeenCalledWith([…], { conContratante: true })`, la de `armar` (`['C-55']`) y la de `deContrato` (`['42662']`), a `{ conPersonas: true }`.
5. En `describe('datosServicio.deContrato', …)`, reemplazar la prueba `'ser querido del ERP y solicitante de la asistencia de H360 (spec 2026-12-22)'` completa por estas dos:

```js
  test('sin solicitante en el ERP, el solicitante es el contacto de la asistencia de H360', async () => {
    ks.resumenServicios.mockResolvedValue({ 42662: ORDEN({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE, solicitante: null }) });
    repo.solicitanteDeContrato.mockResolvedValue({ nombre_contacto: '  ANA   RUIZ ', telefono_contacto: ' 3001112233 ' });
    const r = await datosServicio.deContrato('42662');
    expect(repo.solicitanteDeContrato).toHaveBeenCalledWith('42662');
    expect(r.ser_querido).toBe('PEREZ GOMEZ LUIS');
    expect(r.contratante).toEqual(CONTRATANTE);
    expect(r.solicitante).toEqual({ nombre: 'ANA RUIZ', telefono: '3001112233' });
  });

  test('el solicitante del ERP va antes que el contacto de H360 (spec 2026-12-24)', async () => {
    ks.resumenServicios.mockResolvedValue({
      42662: ORDEN({ contratante: CONTRATANTE, solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' } })
    });
    repo.solicitanteDeContrato.mockResolvedValue({ nombre_contacto: 'ANA RUIZ', telefono_contacto: '3001112233' });
    const r = await datosServicio.deContrato('42662');
    expect(r.contratante).toEqual(CONTRATANTE);
    expect(r.solicitante).toEqual({ nombre: 'LUZ PEREZ', telefono: '3205556677' });
  });
```

6. En la prueba `'el log no lleva el ser querido ni el solicitante'` (de `deContrato`), cambiar el mock del ERP y la expresión por:

```js
    ks.resumenServicios.mockResolvedValue({
      42662: ORDEN({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE, solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' } })
    });
```

```js
    expect(todo).not.toMatch(/PEREZ|ANA RUIZ|3001112233|3205556677/);
```

7. Reemplazar el `describe('datosServicio.contratanteDe (spec 2026-12-09)', …)` completo por:

```js
describe('datosServicio.personasDe (spec 2026-12-24)', () => {
  const CONTRATANTE = { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' };
  const SOLICITANTE = { nombre: 'LUZ PEREZ', telefono: '3205556677' };
  const NINGUNO = { contratante: null, solicitante: null };

  test('devuelve el contratante y el solicitante de la orden y pide el resumen con las personas', async () => {
    ks.resumenServicios.mockResolvedValue({ 'C-9': ORDEN({ contratante: CONTRATANTE, solicitante: SOLICITANTE }) });
    expect(await datosServicio.personasDe(' C-9 ')).toEqual({ contratante: CONTRATANTE, solicitante: SOLICITANTE });
    expect(ks.resumenServicios).toHaveBeenCalledWith(['C-9'], { conPersonas: true });
    expect(logger.info).toHaveBeenCalledWith(expect.stringMatching(/^\[SALA_ATENDER\] erp n=1 ms=\d+$/));
  });

  test('orden sin personas o que el ERP no conoce: las dos en null', async () => {
    ks.resumenServicios
      .mockResolvedValueOnce({ 'C-9': ORDEN({ contratante: null, solicitante: null }) })
      .mockResolvedValueOnce({ 'C-9': ORDEN() })
      .mockResolvedValueOnce({});
    expect(await datosServicio.personasDe('C-9')).toEqual(NINGUNO);
    expect(await datosServicio.personasDe('C-9')).toEqual(NINGUNO);
    expect(await datosServicio.personasDe('C-9')).toEqual(NINGUNO);
  });

  test.each([[null], [undefined], [''], ['   ']])('sin contrato (%p) devuelve las dos en null sin leer el ERP', async (contrato) => {
    expect(await datosServicio.personasDe(contrato)).toEqual(NINGUNO);
    expect(ks.resumenServicios).not.toHaveBeenCalled();
  });

  test('con el ERP sin configurar devuelve las dos en null y avisa con su etiqueta', async () => {
    ks.configurado.mockReturnValue(false);
    expect(await datosServicio.personasDe('C-9')).toEqual(NINGUNO);
    expect(ks.resumenServicios).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/^\[SALA_ATENDER\] el ERP no está configurado/));
  });

  test('si el ERP falla devuelve las dos en null sin lanzar', async () => {
    ks.resumenServicios.mockRejectedValue(new Error('Failed to connect to x:1433 in 15000ms'));
    expect(await datosServicio.personasDe('C-9')).toEqual(NINGUNO);
    expect(logger.error).toHaveBeenCalledWith(expect.stringMatching(/^\[SALA_ATENDER\] no se pudieron leer los datos del ERP: /));
  });

  test('si el ERP no responde en 10 s devuelve las dos en null', async () => {
    jest.useFakeTimers();
    try {
      ks.resumenServicios.mockReturnValue(new Promise(() => {}));
      const pendiente = datosServicio.personasDe('C-9');
      await jest.advanceTimersByTimeAsync(10000);
      expect(await pendiente).toEqual(NINGUNO);
      expect(logger.error).toHaveBeenCalledWith('[SALA_ATENDER] el ERP no respondió en 10 s');
    } finally {
      jest.useRealTimers();
    }
  });

  test('el log no lleva el contratante ni el solicitante', async () => {
    ks.resumenServicios.mockResolvedValue({ 'C-9': ORDEN({ contratante: CONTRATANTE, solicitante: SOLICITANTE }) });
    await datosServicio.personasDe('C-9');
    const todo = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls, logger.error.mock.calls]);
    expect(todo).not.toMatch(/MARTA|LUZ|3001234567|3205556677/);
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/datosServicio.test.js`
Expected: FAIL. `armar` no trae `solicitante`; el ERP se pide con `conContratante`; la ficha no usa el solicitante del ERP; `personasDe` no existe.

- [ ] **Step 3: Implementación**

En `src/sv/services/datosServicio.js`:

1. En el comentario de cabecera, cambiar la línea ` *   - atender una sala: contratanteDe (spec 2026-12-09);` por:

```js
 *   - atender una sala: personasDe (spec 2026-12-09 y 2026-12-24);
```

2. Reemplazar el comentario y las tres lecturas con personas:

```js
// Cómo lee el ERP cada uso. Salas, la ficha y atender piden el resumen con las
// personas de la orden: el contratante (el titular) y el solicitante (el bloque
// SOLICITANTE), spec 2026-12-24. La etiqueta va en los logs.
const LECTURA_SALAS = {
  etiqueta: '[SALA_SERVICIOS]',
  leer: (contratos) => karingsoft.resumenServicios(contratos, { conPersonas: true })
};
const LECTURA_PROSPECTO = {
  etiqueta: '[PROSPECTO_ORDEN]',
  leer: (contratos) => karingsoft.resumenServicios(contratos, { conPersonas: true })
};
const LECTURA_ATENDER = {
  etiqueta: '[SALA_ATENDER]',
  leer: (contratos) => karingsoft.resumenServicios(contratos, { conPersonas: true })
};
```

`LECTURA_REPORTE` no cambia.

3. En `armar`, reemplazar el comentario y las dos claves de personas por:

```js
      // Quiénes según el ERP (spec 2026-12-09 y 2026-12-24): el fallecido, el
      // titular (contratante) y el bloque SOLICITANTE.
      ser_querido: orden?.ser_querido ?? null,
      contratante: orden?.contratante ?? null,
      solicitante: orden?.solicitante ?? null
```

4. Reemplazar el comentario JSDoc de `deContrato` por:

```js
/**
 * Datos del servicio de la orden que el asesor anotó en el prospecto, con las
 * mismas reglas que las tarjetas de salas, y quiénes (spec 2026-12-24): el ser
 * querido y el contratante (el titular) de la orden en el ERP, y el solicitante:
 * el bloque SOLICITANTE de la orden en el ERP o, si el ERP no lo tiene, no
 * responde o no conoce la orden, el contacto de la asistencia en H360. Cada
 * persona sale entera de una sola fuente. `contrato` llega limpio
 * (utils/ordenServicio). `encontrada` dice si el ERP conoce la orden; es null
 * cuando el ERP no respondió.
 */
```

Y en su `return`, cambiar `solicitante: solicitanteDe(contacto)` por:

```js
    solicitante: orden?.solicitante ?? solicitanteDe(contacto)
```

5. Reemplazar `contratanteDe` (su JSDoc y la función) por:

```js
/**
 * El contratante (el titular) y el solicitante (el bloque SOLICITANTE) de la orden
 * en el ERP, para atender una sala (spec 2026-12-24). Devuelve
 * { contratante, solicitante }, cada uno { nombre, telefono } o null. Nunca lanza:
 * si el ERP no está configurado, falla o pasa el tope, devuelve los dos en null y
 * leerErp deja el motivo en el log. Sin contrato no consulta el ERP.
 */
async function personasDe(contrato) {
  const limpio = textoONull(contrato);
  if (!limpio) return { contratante: null, solicitante: null };
  const erp = await leerErp([limpio], LECTURA_ATENDER);
  const orden = erp.resumen[limpio];
  return { contratante: orden?.contratante ?? null, solicitante: orden?.solicitante ?? null };
}
```

6. Cambiar el export por:

```js
module.exports = { armar, deContrato, personasDe, destinosDe };
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest tests/datosServicio.test.js tests/prospectosOrdenServicio.routes.test.js tests/prospectoOrdenServicio.datos.test.js`
Expected: PASS.

Run: `grep -rn "contratanteDe\|conContratante" src/sv/services/datosServicio.js tests/datosServicio.test.js`
Expected: sin salida.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/datosServicio.js tests/datosServicio.test.js
git commit -m "fix(sv): salas, la ficha y atender reciben el contratante (titular) y el solicitante del ERP

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 3 (backend): atender sigue la cadena contratante → solicitante del ERP → contacto de H360

**Files:**
- Modify: `src/sv/services/salas.service.js` (función nueva `aQuienAtender` antes de `async function atender(`; bloque de "A quién se atiende" dentro de `atender`, ~líneas 229-237)
- Modify: `src/sv/validations/salas.validation.js` (`origen` de `atender`)
- Modify: `tests/salas.service.test.js`
- Modify: `tests/salas.routes.test.js`

**Interfaces:**
- Consumes: `datosServicio.personasDe(contrato)` → `Promise<{ contratante, solicitante }>` de la Tarea 2.
- Produces: `salas.atender(homenajeId, user, body)` acepta `body.origen` ∈ `'ERP' | 'ERP_SOLICITANTE' | 'H360'` y deja en el log `origen=` uno de esos tres valores. GenFlow (Tareas 4 y 5) manda `'ERP_SOLICITANTE'`.

- [ ] **Step 1: Pruebas que fallan**

1. Pasar las pruebas de `tests/salas.service.test.js` de `contratanteDe` a `personasDe`. Correr desde la raíz del worktree del backend:

```bash
perl -0pi -e '
  s/datosServicio\.contratanteDe\.mockResolvedValue\(null\)/datosServicio.personasDe.mockResolvedValue({ contratante: null, solicitante: null })/g;
  s/datosServicio\.contratanteDe\.mockResolvedValue\((\{[^}]*\})\)/datosServicio.personasDe.mockResolvedValue({ contratante: $1, solicitante: null })/g;
  s/datosServicio\.contratanteDe/datosServicio.personasDe/g;
  s/contratanteDe: jest\.fn\(\)/personasDe: jest.fn()/g;
' tests/salas.service.test.js
grep -c "contratanteDe" tests/salas.service.test.js
```

Expected: el `grep -c` imprime `0`.

2. En `describe('a quién atiende (spec 2026-12-09)', …)`, después de la prueba `'un contratante del ERP sin nombre cuenta como sin contratante'`, agregar:

```js
    test('sin contratante en el ERP atiende al solicitante del ERP antes que al de H360 (spec 2026-12-24)', async () => {
      datosServicio.personasDe.mockResolvedValue({ contratante: null, solicitante: { nombre: 'LUZ  PEREZ', telefono: '320 555 6677' } });
      await salas.atender(55, ASESOR, {});
      expect(personas.crear).toHaveBeenCalledWith({ persona_nombre: 'Luz Perez', persona_telefono_principal: '3205556677' });
      expect(lineaLog()).toMatch(/ origen=ERP_SOLICITANTE$/);
    });

    test('con contratante y solicitante en el ERP atiende al contratante', async () => {
      datosServicio.personasDe.mockResolvedValue({
        contratante: { nombre: 'JUAN RUIZ', telefono: '3109876543' },
        solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' }
      });
      await salas.atender(55, ASESOR, {});
      expect(personas.crear).toHaveBeenCalledWith({ persona_nombre: 'Juan Ruiz', persona_telefono_principal: '3109876543' });
      expect(lineaLog()).toMatch(/ origen=ERP$/);
    });

    test('un contratante del ERP sin nombre pasa al solicitante del ERP', async () => {
      datosServicio.personasDe.mockResolvedValue({
        contratante: { nombre: '  ', telefono: '3109876543' },
        solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' }
      });
      await salas.atender(55, ASESOR, {});
      expect(personas.crear).toHaveBeenCalledWith({ persona_nombre: 'Luz Perez', persona_telefono_principal: '3205556677' });
      expect(lineaLog()).toMatch(/ origen=ERP_SOLICITANTE$/);
    });

    test('solicitante del ERP sin teléfono válido: 422 aunque el contacto de H360 tenga uno', async () => {
      datosServicio.personasDe.mockResolvedValue({ contratante: null, solicitante: { nombre: 'LUZ PEREZ', telefono: null } });
      await esperarError(salas.atender(55, ASESOR, {}), 'TELEFONO_REQUERIDO', 422);
      expect(personas.buscarPorTelefono).not.toHaveBeenCalled();
      expect(personas.crear).not.toHaveBeenCalled();
    });
```

3. En `describe('lo escrito solo completa a la persona que la pantalla mostró', …)`, después de la prueba `'caso espejo: la pantalla mostró al ERP y ahora el ERP no lo tiene'`, agregar:

```js
      test('la pantalla mostró al contacto de H360 y ahora el ERP tiene solicitante: 409 PERSONA_CAMBIO', async () => {
        datosServicio.personasDe.mockResolvedValue({ contratante: null, solicitante: { nombre: 'LUZ PEREZ', telefono: null } });
        await esperarError(
          salas.atender(55, ASESOR, { nombre: 'MARTA GOMEZ', telefono: '3001234567', origen: 'H360' }),
          'PERSONA_CAMBIO', 409);
        expect(personas.crear).not.toHaveBeenCalled();
        expect(M.sequelize.transaction).not.toHaveBeenCalled();
      });

      test('la pantalla mostró al solicitante del ERP y ahora el ERP tiene contratante: 409 PERSONA_CAMBIO', async () => {
        datosServicio.personasDe.mockResolvedValue({
          contratante: { nombre: 'JUAN RUIZ', telefono: null },
          solicitante: { nombre: 'LUZ PEREZ', telefono: null }
        });
        await esperarError(
          salas.atender(55, ASESOR, { telefono: '3001234567', origen: 'ERP_SOLICITANTE' }),
          'PERSONA_CAMBIO', 409);
        expect(personas.crear).not.toHaveBeenCalled();
        expect(M.sequelize.transaction).not.toHaveBeenCalled();
      });

      test('mismo origen ERP_SOLICITANTE con el teléfono escrito: nombre del ERP y teléfono escrito', async () => {
        datosServicio.personasDe.mockResolvedValue({ contratante: null, solicitante: { nombre: 'LUZ PEREZ', telefono: null } });
        await salas.atender(55, ASESOR, { telefono: '312 555 0101', origen: 'ERP_SOLICITANTE' });
        expect(personas.crear).toHaveBeenCalledWith({ persona_nombre: 'Luz Perez', persona_telefono_principal: '3125550101' });
        expect(lineaLog()).toMatch(/ origen=ERP_SOLICITANTE$/);
      });
```

4. En `tests/salas.routes.test.js`, después de la prueba `'POST atender deja pasar el origen que mostró la pantalla'`, agregar:

```js
  test('POST atender deja pasar el origen ERP_SOLICITANTE (spec 2026-12-24)', async () => {
    salas.atender.mockResolvedValue({ prosp_id: 905 });
    const r = await request(app()).post('/api/sv/salas/homenajes/55/atender')
      .send({ telefono: '3125550101', origen: 'ERP_SOLICITANTE' });
    expect(r.status).toBe(200);
    expect(salas.atender).toHaveBeenCalledWith(55, ASESOR, { telefono: '3125550101', origen: 'ERP_SOLICITANTE' });
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/salas.service.test.js tests/salas.routes.test.js`
Expected: FAIL. `salas.service` todavía llama a `datosServicio.contratanteDe`, que ya no está en el mock (`TypeError: datosServicio.contratanteDe is not a function`), y la validación rechaza `'ERP_SOLICITANTE'` con 422.

- [ ] **Step 3: Implementación**

En `src/sv/services/salas.service.js`, justo antes de `async function atender(`, agregar:

```js
// A quién se atiende al abrir una sala (spec 2026-12-24), en este orden: el
// contratante de la orden en el ERP (el titular), si tiene nombre; si no, el
// solicitante del ERP (el bloque SOLICITANTE); si no, el contacto de la asistencia
// en H360. Cada persona sale entera de una fuente: el teléfono de una no completa a otra.
function aQuienAtender({ contratante, solicitante }, h) {
  if (formatearNombre(contratante?.nombre)) {
    return { nombre: contratante.nombre, telefono: contratante.telefono, origen: 'ERP' };
  }
  if (solicitante) {
    return { nombre: solicitante.nombre, telefono: solicitante.telefono, origen: 'ERP_SOLICITANTE' };
  }
  return { nombre: h.contratante_nombre, telefono: h.contratante_telefono, origen: 'H360' };
}
```

Dentro de `atender`, reemplazar el bloque:

```js
  // A quién se atiende (spec 2026-12-09): al contratante de la orden en el ERP (el
  // cotizante) y, si el ERP no responde o no lo tiene, al contacto de la asistencia
  // en H360 (el solicitante). Nunca se mezclan: el teléfono del solicitante no
  // completa al contratante, que es otra persona. Se lee antes de la transacción
  // para no retener bloqueos mientras el ERP contesta (tope de 10 s).
  const delErp = await datosServicio.contratanteDe(h.contrato);
  const aAtender = formatearNombre(delErp?.nombre)
    ? { nombre: delErp.nombre, telefono: delErp.telefono, origen: 'ERP' }
    : { nombre: h.contratante_nombre, telefono: h.contratante_telefono, origen: 'H360' };
```

por:

```js
  // A quién se atiende: ver aQuienAtender. Se lee antes de la transacción para no
  // retener bloqueos mientras el ERP contesta (tope de 10 s).
  const aAtender = aQuienAtender(await datosServicio.personasDe(h.contrato), h);
```

El resto de `atender` (verificación de origen con 409 `PERSONA_CAMBIO`, `rol`, teléfono, nombre y log) no cambia.

En `src/sv/validations/salas.validation.js`, cambiar la línea de `origen` por:

```js
  origen:   Joi.string().valid('ERP', 'ERP_SOLICITANTE', 'H360')   // a quién mostró la pantalla; ver salas.service.atender
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx jest tests/salas.service.test.js tests/salas.routes.test.js tests/datosServicio.test.js src/h360/services/__tests__/karingsoft.resumen.test.js`
Expected: PASS.

Run: `grep -rn "contratanteDe\|conContratante" src tests test`
Expected: sin salida.

Run la suite completa del backend (comando de las Restricciones globales).
Expected: solo fallan las suites de base listadas (y, si fallan, las intermitentes). Ninguna otra.

- [ ] **Step 5: Commit**

```bash
git add src/sv/services/salas.service.js src/sv/validations/salas.validation.js tests/salas.service.test.js tests/salas.routes.test.js
git commit -m "fix(sv): atender sigue la cadena contratante (titular), solicitante del ERP y contacto de H360

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 4 (GenFlow): las tarjetas de Salas usan el solicitante del ERP y la misma cadena para atender

**Files:**
- Modify: `src/utils/personasSala.js`
- Modify: `src/utils/__tests__/personasSala.spec.js`
- Modify: `src/views/prenecesidad/SalasVelacion.vue` (solo el comentario de cabecera, líneas 7-8)
- Modify: `src/views/prenecesidad/__tests__/SalasVelacion.spec.js`

**Interfaces:**
- Consumes: cada item de `GET /sv/salas/homenajes/servicios` trae `contratante` y `solicitante`, cada uno `{ nombre, telefono } | null` (Tareas 1-2). El homenaje de `GET /sv/salas/homenajes` trae `contratante_nombre` y `contratante_telefono` (el contacto de H360).
- Produces: `personasSala(h, servicio)` → `{ serQuerido, contratante, solicitante, aAtender }`, con `aAtender.origen` ∈ `'ERP' | 'ERP_SOLICITANTE' | 'H360'`. La Tarea 5 usa `aAtender.origen` en la ventana de atender.

- [ ] **Step 1: Pruebas que fallan**

En `src/utils/__tests__/personasSala.spec.js`, antes de la prueba `'sin homenaje ni servicio no falla'`, agregar:

```js
  it('el solicitante del ERP va antes que el contacto de H360 (spec 2026-12-24)', () => {
    const r = personasSala(H(), { contratante: CONTRATANTE, solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' } });
    expect(r.solicitante).toEqual({ nombre: 'LUZ PEREZ', telefono: '3205556677' });
    expect(r.aAtender).toEqual({ ...CONTRATANTE, origen: 'ERP' });
  });

  it('sin contratante se atiende al solicitante del ERP con origen ERP_SOLICITANTE', () => {
    const r = personasSala(H(), { contratante: null, solicitante: { nombre: ' LUZ PEREZ ', telefono: null } });
    expect(r.solicitante).toEqual({ nombre: 'LUZ PEREZ', telefono: null });
    expect(r.aAtender).toEqual({ nombre: 'LUZ PEREZ', telefono: null, origen: 'ERP_SOLICITANTE' });
  });

  it('un contratante del ERP sin nombre pasa al solicitante del ERP', () => {
    const r = personasSala(H(), {
      contratante: { nombre: ' ', telefono: '3109876543' },
      solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' }
    });
    expect(r.contratante).toBeNull();
    expect(r.aAtender).toEqual({ nombre: 'LUZ PEREZ', telefono: '3205556677', origen: 'ERP_SOLICITANTE' });
  });

  it('un solicitante del ERP sin nombre ni teléfono cuenta como sin solicitante: se usa el de H360', () => {
    const r = personasSala(H(), { contratante: null, solicitante: { nombre: '  ', telefono: '' } });
    expect(r.solicitante).toEqual({ nombre: 'MARTA GOMEZ', telefono: '3001234567' });
    expect(r.aAtender).toEqual({ nombre: 'MARTA GOMEZ', telefono: '3001234567', origen: 'H360' });
  });
```

En `src/views/prenecesidad/__tests__/SalasVelacion.spec.js`, dentro de `describe('SalasVelacion: ser querido, contratante y solicitante (spec 2026-12-09)', …)`, después de la prueba `'con datos del ERP: ser querido y contratante del ERP, solicitante de H360, en ese orden'`, agregar:

```js
  it('el solicitante del ERP va antes que el contacto de H360 (spec 2026-12-24)', async () => {
    salasApi.servicios.mockResolvedValue(RESP({
      55: SERVICIO({ contratante: CONTRATANTE, solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' } })
    }));
    const w = factory();
    await flushPromises();
    expect(texto(w, 'contratante-55')).toBe('Contratante: JUAN RUIZ PEREZ · 3109876543');
    expect(texto(w, 'solicitante-55')).toBe('Solicitante: LUZ PEREZ · 3205556677');
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/utils/__tests__/personasSala.spec.js src/views/prenecesidad/__tests__/SalasVelacion.spec.js`
Expected: FAIL. El solicitante sale siempre del contacto de H360 y no existe el origen `'ERP_SOLICITANTE'`.

- [ ] **Step 3: Implementación**

Reemplazar el contenido completo de `src/utils/personasSala.js` por:

```js
/**
 * personasSala.js — quiénes aparecen en la tarjeta de una sala de velación
 * (spec 2026-12-09 y 2026-12-24). Junta el homenaje de H360 (item de GET
 * /sv/salas/homenajes) con sus datos del ERP (item de GET /sv/salas/homenajes/servicios):
 *   - ser querido: el fallecido del ERP o, sin él, el de H360;
 *   - contratante: el titular de la orden en el ERP, si tiene nombre;
 *   - solicitante: el bloque SOLICITANTE de la orden en el ERP, si tiene nombre o
 *     teléfono; si no, el contacto de la asistencia en H360 (contratante_* de la lista).
 * La persona a atender sigue la misma regla del backend (salas.service.atender): el
 * contratante (origen 'ERP'); si no, el solicitante del ERP ('ERP_SOLICITANTE'); si
 * no, el contacto de H360 ('H360'). Nunca se mezclan.
 */
function textoONull(valor) {
  const t = String(valor ?? '').trim();
  return t || null;
}

// { nombre, telefono } recortados, o null si los dos quedan vacíos.
function persona(nombre, telefono) {
  const n = textoONull(nombre);
  const t = textoONull(telefono);
  return n || t ? { nombre: n, telefono: t } : null;
}

export function personasSala(h, servicio) {
  const delErp = servicio?.contratante;
  const contratante = textoONull(delErp?.nombre)
    ? { nombre: textoONull(delErp.nombre), telefono: textoONull(delErp.telefono) }
    : null;
  const solicitanteErp = persona(servicio?.solicitante?.nombre, servicio?.solicitante?.telefono);
  const solicitanteH360 = persona(h?.contratante_nombre, h?.contratante_telefono);

  let aAtender;
  if (contratante) aAtender = { ...contratante, origen: 'ERP' };
  else if (solicitanteErp) aAtender = { ...solicitanteErp, origen: 'ERP_SOLICITANTE' };
  else aAtender = { nombre: textoONull(h?.contratante_nombre), telefono: textoONull(h?.contratante_telefono), origen: 'H360' };

  return {
    serQuerido: textoONull(servicio?.ser_querido) || textoONull(h?.nombre_ser_querido),
    contratante,
    solicitante: solicitanteErp || solicitanteH360,
    aAtender
  };
}
```

En `src/views/prenecesidad/SalasVelacion.vue`, en el comentario de cabecera, reemplazar las líneas:

```js
 * El ser querido y el contratante salen de esa segunda petición (ERP) y el
 * solicitante, de la lista (H360): utils/personasSala, spec 2026-12-09.
```

por:

```js
 * El ser querido, el contratante (el titular) y el solicitante salen de esa segunda
 * petición (ERP); si el ERP no tiene solicitante, sale el contacto de la lista
 * (H360): utils/personasSala, spec 2026-12-09 y 2026-12-24.
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/utils/__tests__/personasSala.spec.js src/views/prenecesidad/__tests__/SalasVelacion.spec.js src/components/salas/__tests__/AtenderContratanteModal.spec.js`
Expected: PASS (las pruebas de la ventana de atender que ya existen siguen pasando).

- [ ] **Step 5: Commit**

```bash
git add src/utils/personasSala.js src/utils/__tests__/personasSala.spec.js src/views/prenecesidad/SalasVelacion.vue src/views/prenecesidad/__tests__/SalasVelacion.spec.js
git commit -m "fix(crm): las salas muestran el solicitante del ERP y atienden con la misma cadena del backend

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Tarea 5 (GenFlow): la ventana de atender muestra la nota también para el solicitante del ERP

**Files:**
- Modify: `src/components/salas/AtenderContratanteModal.vue` (comentario de cabecera y `v-if` de la nota)
- Modify: `src/components/salas/__tests__/AtenderContratanteModal.spec.js`
- Modify: `src/components/crm/OrdenServicioCliente.vue` (solo el comentario de cabecera)

**Interfaces:**
- Consumes: `personasSala(h, servicio).aAtender.origen` ∈ `'ERP' | 'ERP_SOLICITANTE' | 'H360'` (Tarea 4). El backend acepta `'ERP_SOLICITANTE'` en `POST …/atender` (Tarea 3).
- Produces: nada nuevo para otras tareas.

- [ ] **Step 1: Pruebas que fallan**

En `src/components/salas/__tests__/AtenderContratanteModal.spec.js`, después de la prueba `'sin contratante en el ERP muestra al solicitante con la nota'`, agregar:

```js
  it('sin contratante y con solicitante del ERP: lo muestra como Solicitante, con la nota (spec 2026-12-24)', async () => {
    const w = factory(H(), SERVICIO({ contratante: null, solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' } }));
    const persona = w.find('[data-testid="persona-a-atender"]');
    expect(persona.text()).toContain('Solicitante');
    expect(persona.text()).toContain('LUZ PEREZ');
    expect(persona.text()).toContain('3205556677');
    expect(w.text()).not.toContain('MARTA GOMEZ');
    expect(w.find('[data-testid="nota-solicitante"]').text()).toBe('Sin contratante en el ERP: se atiende al solicitante.');
  });

  it('solicitante del ERP sin teléfono: pide los datos del solicitante y manda el origen ERP_SOLICITANTE', async () => {
    salasApi.atender.mockResolvedValue({ success: true, data: { prosp_id: 905, es_mio: true } });
    const w = factory(H(), SERVICIO({ contratante: null, solicitante: { nombre: 'LUZ PEREZ', telefono: null } }));
    const campos = w.find('[data-testid="campos-contratante"]');
    expect(campos.text()).toContain('Completa los datos del solicitante para crear el cliente.');
    const [nombre, telefono] = w.findAll('[data-testid="campos-contratante"] input');
    expect(nombre.element.value).toBe('LUZ PEREZ');
    expect(telefono.element.value).toBe('');
    await telefono.setValue('312 555 0101');
    await confirmar(w);
    expect(salasApi.atender).toHaveBeenCalledWith(55, { nombre: 'LUZ PEREZ', telefono: '312 555 0101', origen: 'ERP_SOLICITANTE' });
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/components/salas/__tests__/AtenderContratanteModal.spec.js`
Expected: FAIL en `'sin contratante y con solicitante del ERP…'`: la nota solo sale con origen `'H360'`.

- [ ] **Step 3: Implementación**

En `src/components/salas/AtenderContratanteModal.vue`:

1. Reemplazar el comentario de cabecera completo (de `/**` a ` */`) por:

```js
/**
 * AtenderContratanteModal.vue — confirma la atención de un homenaje en sala: se
 * atiende al contratante del ERP (el titular) o, sin él, al solicitante (el del ERP
 * o, sin él, el de H360), con la misma regla del backend (utils/personasSala, spec
 * 2026-12-09 y 2026-12-24).
 * Props: open, homenaje (item de GET /sv/salas/homenajes), servicio (sus datos del
 *        ERP, item de GET /sv/salas/homenajes/servicios)
 * Emit: close, atendido (respuesta de POST …/atender), cerrado (el homenaje ya no está en curso)
 * La validez del teléfono la decide el backend; si responde 422, se piden los datos.
 * Al escribir datos se manda también el origen ('ERP' | 'ERP_SOLICITANTE' | 'H360') de
 * la persona mostrada: lo escrito solo completa a esa persona. Si el backend responde
 * PERSONA_CAMBIO (el ERP contestó distinto), se emite cerrado para recargar la pantalla.
 */
```

2. En el template, cambiar la línea:

```html
      <p v-if="aAtender.origen === 'H360'" data-testid="nota-solicitante" class="text-xs text-text3">
```

por:

```html
      <p v-if="aAtender.origen !== 'ERP'" data-testid="nota-solicitante" class="text-xs text-text3">
```

En `src/components/crm/OrdenServicioCliente.vue`, en el comentario de cabecera, reemplazar las líneas:

```js
 * OrdenServicioCliente.vue — datos de la orden de servicio del ERP que el asesor
 * anotó en el prospecto (spec 2026-12-01): los mismos de las tarjetas de salas
 * (DatosServicio), el ser querido y el contratante de la orden, y el solicitante
 * de H360 (spec 2026-12-22).
```

por:

```js
 * OrdenServicioCliente.vue — datos de la orden de servicio del ERP que el asesor
 * anotó en el prospecto (spec 2026-12-01): los mismos de las tarjetas de salas
 * (DatosServicio), el ser querido y el contratante (el titular) de la orden, y el
 * solicitante: el del ERP o, si el ERP no lo tiene, el de H360 (spec 2026-12-24).
 * Las personas las decide el backend.
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/salas/__tests__/AtenderContratanteModal.spec.js src/components/crm`
Expected: PASS.

Run: `npx vitest run`
Expected: PASS, todos los archivos.

Run: `npm run build`
Expected: termina sin errores.

- [ ] **Step 5: Commit**

```bash
git add src/components/salas/AtenderContratanteModal.vue src/components/salas/__tests__/AtenderContratanteModal.spec.js src/components/crm/OrdenServicioCliente.vue
git commit -m "fix(crm): la ventana de atender avisa también cuando se atiende al solicitante del ERP

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```
