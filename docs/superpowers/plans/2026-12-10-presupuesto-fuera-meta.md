# Presupuesto: CYM y Póliza integral no suman a la meta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que en el presupuesto de Prenecesidad las categorías CYM y Póliza integral se sigan cargando y viendo, pero aparte, sin sumar al total del asesor ni al % de cumplimiento.

**Architecture:** Una lista fija en el backend (`src/sv/utils/categoriasMeta.js`) decide qué categorías no suman. `presupuestos.service.consultar` separa los totales (`presupuesto`/`realizado` solo con las que suman, `fuera_meta` con las otras) y la plantilla de Excel pone "Total meta" antes de las que no suman. GenFlow muestra un bloque aparte en la tabla del asesor y una línea bajo las tarjetas.

**Tech Stack:** Backend Express 4 + Sequelize 6 + ExcelJS, pruebas con Jest (solo simulaciones). GenFlow Vue 3 `<script setup>` + Pinia, pruebas con Vitest y happy-dom.

**Spec:** `docs/superpowers/specs/2026-12-10-presupuesto-fuera-meta-design.md` (en el worktree de GenFlow).

**Carpetas de trabajo:**
- Backend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-presupuesto-meta` (rama `feat/presupuesto-fuera-meta`, desde origin/main 4ce1b79).
- GenFlow: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-presupuesto-meta` (rama `feat/presupuesto-fuera-meta`, desde main ba4f853).

## Global Constraints

- La lista fija es exactamente `['CYM', 'POLIZA INTEGRAL']`.
- Normalizar un nombre de categoría es: quitar las tildes, pasar a mayúsculas, quitar los espacios de los extremos y dejar un solo espacio entre palabras. Una categoría no suma a la meta si su nombre normalizado está en la lista. "Póliza integral familiar" sí suma.
- Nombres de la respuesta de `GET /api/sv/presupuestos`: `categorias_fuera_meta` (arreglo, en el orden de `categorias`, `[]` si no hay), `fuera_meta: { presupuesto, realizado }` en cada asesor y `total.fuera_meta: { presupuesto, realizado }`. `categorias` y `total.categorias` no cambian.
- `presupuesto` y `realizado` de cada asesor y de `total` suman solo las categorías que suman a la meta.
- Encabezado de la columna del total en la plantilla: `Total meta`, siempre.
- Texto de la fila 2 de la plantilla con categorías fuera de la meta: `Cambia solo los valores. No agregues filas ni columnas. Las columnas después de «Total meta» no suman a la meta.` Sin ellas: `Cambia solo los valores. No agregues filas ni columnas.`
- Textos de GenFlow: `Total meta`, `No suman a la meta`, `Subtotal fuera de la meta` y la línea `No suman a la meta: CYM y Póliza integral · realizado $X de $Y`.
- No hay migración. El valor vendido del panel del supervisor, de los reportes y de la ficha no cambia.
- Nunca correr `server.js`, `sequelize.sync` ni consultas contra la base compartida: las pruebas usan solo simulaciones.
- En los dos worktrees, `node_modules` es un enlace simbólico: nunca se agrega a un commit. Usar `git add` con rutas explícitas.
- Textos, comentarios y mensajes de commit en español. Cada commit termina con `Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>`, con el nombre del modelo que lo escribe.

---

### Task 1: Backend — regla de la lista fija y totales de `consultar`

**Files:**
- Create: `src/sv/utils/categoriasMeta.js`
- Create: `tests/categoriasMeta.test.js`
- Modify: `src/sv/services/presupuestos.service.js` (requires al inicio; función `consultar`, líneas 167-192)
- Modify: `tests/presupuestos.service.test.js` (test "compone asesores por categorías…" y tres tests nuevos en `describe('consultar')`)
- Modify: `tests/presupuestos.routes.test.js:49`

Todas las rutas son relativas a `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-presupuesto-meta`.

**Interfaces:**
- Produces: `require('../utils/categoriasMeta')` → `{ CATEGORIAS_FUERA_DE_META: string[], sumaALaMeta(categoria: string|null|undefined): boolean }`. La Task 2 usa `sumaALaMeta`.
- Produces: `consultar` devuelve, además de lo de hoy, `categorias_fuera_meta: string[]`, `asesores[i].fuera_meta: { presupuesto: number, realizado: number }` y `total.fuera_meta: { presupuesto: number, realizado: number }`.

- [ ] **Step 1: Escribir la prueba de la regla**

Crear `tests/categoriasMeta.test.js`:

```js
const { CATEGORIAS_FUERA_DE_META, sumaALaMeta } = require('../src/sv/utils/categoriasMeta');

describe('sumaALaMeta', () => {
  test('la lista fija es CYM y POLIZA INTEGRAL', () => {
    expect(CATEGORIAS_FUERA_DE_META).toEqual(['CYM', 'POLIZA INTEGRAL']);
  });

  test.each(['CYM', 'cym', ' Cym ', 'Póliza integral', 'POLIZA  INTEGRAL', ' póliza integral ', 'PÓLIZA\tINTEGRAL'])(
    '"%s" no suma a la meta', (c) => {
      expect(sumaALaMeta(c)).toBe(false);
    });

  test.each(['Póliza integral familiar', 'Mausoleos', 'CYM 2', '', null, undefined])('"%s" sí suma a la meta', (c) => {
    expect(sumaALaMeta(c)).toBe(true);
  });
});
```

- [ ] **Step 2: Escribir las pruebas de `consultar` y ajustar las que ya existen**

En `tests/presupuestos.service.test.js`, dentro de `describe('consultar')`, en el test `'compone asesores por categorías, con 0 donde falta, y totales'`, reemplazar las dos expectativas de `toEqual` por estas (solo se agrega `fuera_meta` en cero):

```js
    expect(r.asesores).toEqual([
      {
        usr_id: 7, nombre: 'Ana Pérez', grupo_id: 1, activo: true,
        categorias: { Osarios: { presupuesto: 1000, realizado: 1200 }, Bóvedas: { presupuesto: 500, realizado: 0 } },
        presupuesto: 1500, realizado: 1200, fuera_meta: { presupuesto: 0, realizado: 0 }
      },
      {
        usr_id: 8, nombre: 'Beto Ruiz', grupo_id: 1, activo: true,
        categorias: { Osarios: { presupuesto: 2000, realizado: 0 }, Bóvedas: { presupuesto: 0, realizado: 300 } },
        presupuesto: 2000, realizado: 300, fuera_meta: { presupuesto: 0, realizado: 0 }
      }
    ]);
    expect(r.total).toEqual({
      presupuesto: 3500, realizado: 1500, fuera_meta: { presupuesto: 0, realizado: 0 },
      categorias: { Osarios: { presupuesto: 3000, realizado: 1200 }, Bóvedas: { presupuesto: 500, realizado: 300 } }
    });
```

Y agregar estos tres tests al final de `describe('consultar')`, antes de `describe('el SQL de lo realizado')`:

```js
  test('CYM y Póliza integral no suman a la meta: van en fuera_meta', async () => {
    datos({
      cats: ['Mausoleos', 'CYM', 'Póliza integral'],
      pres: [[7, 'Mausoleos', 1000], [7, 'CYM', 300], [7, 'Póliza integral', 200], [8, 'CYM', 50]],
      real: [[7, 'Mausoleos', 900], [7, 'CYM', 400], [8, 'Póliza integral', 70]]
    });
    const r = await consultar();
    expect(r.categorias).toEqual(['Mausoleos', 'CYM', 'Póliza integral']);
    expect(r.categorias_fuera_meta).toEqual(['CYM', 'Póliza integral']);
    expect(r.asesores[0]).toMatchObject({
      presupuesto: 1000, realizado: 900, fuera_meta: { presupuesto: 500, realizado: 400 },
      categorias: {
        Mausoleos: { presupuesto: 1000, realizado: 900 },
        CYM: { presupuesto: 300, realizado: 400 },
        'Póliza integral': { presupuesto: 200, realizado: 0 }
      }
    });
    expect(r.asesores[1]).toMatchObject({ presupuesto: 0, realizado: 0, fuera_meta: { presupuesto: 50, realizado: 70 } });
    expect(r.total).toEqual({
      presupuesto: 1000, realizado: 900, fuera_meta: { presupuesto: 550, realizado: 470 },
      categorias: {
        Mausoleos: { presupuesto: 1000, realizado: 900 },
        CYM: { presupuesto: 350, realizado: 400 },
        'Póliza integral': { presupuesto: 200, realizado: 70 }
      }
    });
  });

  test('una categoría fuera del catálogo con datos también sigue la regla', async () => {
    datos({ cats: ['Mausoleos'], real: [[7, 'POLIZA INTEGRAL', 600], [7, 'Mausoleos', 100]] });
    const r = await consultar();
    expect(r.categorias).toEqual(['Mausoleos', 'POLIZA INTEGRAL']);
    expect(r.categorias_fuera_meta).toEqual(['POLIZA INTEGRAL']);
    expect(r.asesores[0]).toMatchObject({ presupuesto: 0, realizado: 100, fuera_meta: { presupuesto: 0, realizado: 600 } });
  });

  test('sin categorías fuera de la meta, la lista va vacía y fuera_meta en cero', async () => {
    const r = await consultar();
    expect(r.categorias_fuera_meta).toEqual([]);
    expect(r.total.fuera_meta).toEqual({ presupuesto: 0, realizado: 0 });
    expect(r.asesores[0].fuera_meta).toEqual({ presupuesto: 0, realizado: 0 });
  });
```

En `tests/presupuestos.routes.test.js:49`, reemplazar la lista de llaves por:

```js
    expect(Object.keys(r.body.data)).toEqual(['area_id', 'anio', 'mes', 'puede_cargar', 'categorias', 'categorias_fuera_meta', 'grupos', 'asesores', 'total', 'actualizado']);
```

- [ ] **Step 3: Correr las pruebas y ver que fallan**

Run: `npx jest tests/categoriasMeta.test.js tests/presupuestos.service.test.js tests/presupuestos.routes.test.js`
Expected: FAIL. `categoriasMeta.test.js` falla con "Cannot find module '../src/sv/utils/categoriasMeta'"; en `presupuestos.service.test.js` fallan los cuatro tests de arriba (falta `fuera_meta` y `categorias_fuera_meta`); en `presupuestos.routes.test.js` falla "responde la forma de la especificación".

- [ ] **Step 4: Crear la regla**

Crear `src/sv/utils/categoriasMeta.js`:

```js
/**
 * Categorías del presupuesto que no suman a la meta del asesor.
 * Se siguen cargando y se ven aparte; su nombre se compara sin tildes, sin mayúsculas
 * y sin espacios de más. Para agregar otra, se suma a la lista y se despliega.
 */
const CATEGORIAS_FUERA_DE_META = ['CYM', 'POLIZA INTEGRAL'];

const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '')
  .toUpperCase().trim().replace(/\s+/g, ' ');

const sumaALaMeta = (categoria) => !CATEGORIAS_FUERA_DE_META.includes(normalizar(categoria));

module.exports = { CATEGORIAS_FUERA_DE_META, sumaALaMeta };
```

- [ ] **Step 5: Separar los totales en `consultar`**

En `src/sv/services/presupuestos.service.js`, junto a los demás `require` del inicio, agregar:

```js
const { sumaALaMeta } = require('../utils/categoriasMeta');
```

Reemplazar el bloque de `consultar` que va desde `const vacio = () => ({ presupuesto: 0, realizado: 0 });` hasta el `return { … }` final (líneas 167-192) por:

```js
  const vacio = () => ({ presupuesto: 0, realizado: 0 });
  const sumar = (destino, p, r) => { destino.presupuesto += p; destino.realizado += r; };
  const total = { presupuesto: 0, realizado: 0, fuera_meta: vacio(), categorias: Object.fromEntries(categorias.map((c) => [c, vacio()])) };
  const asesores = usuarios.map((u) => {
    const a = {
      usr_id: u.usr_id, nombre: nombreDe(u), grupo_id: u.usr_grupo_id ?? null, activo: !!u.usr_activo,
      categorias: {}, presupuesto: 0, realizado: 0, fuera_meta: vacio()
    };
    for (const c of categorias) {
      const p = presupuesto.get(llave(u.usr_id, c)) || 0;
      const r = realizado.get(llave(u.usr_id, c)) || 0;
      a.categorias[c] = { presupuesto: p, realizado: r };
      // Lo que no suma a la meta (CYM, Póliza integral) va aparte, no en el total del asesor.
      sumar(sumaALaMeta(c) ? a : a.fuera_meta, p, r);
      sumar(total.categorias[c], p, r);
    }
    sumar(total, a.presupuesto, a.realizado);
    sumar(total.fuera_meta, a.fuera_meta.presupuesto, a.fuera_meta.realizado);
    return a;
  });

  const grupos = new Map();
  for (const u of usuarios) if (u.grupo) grupos.set(u.grupo.grupo_id, u.grupo.grupo_nombre);

  return {
    area_id: areaId, anio, mes,
    puede_cargar: await puedeCargarAhora(user, areaId),
    categorias,
    categorias_fuera_meta: categorias.filter((c) => !sumaALaMeta(c)),
    grupos: [...grupos].sort(([a], [b]) => a - b).map(([grupo_id, nombre]) => ({ grupo_id, nombre })),
    asesores,
    total,
    actualizado: await ultimoCambio(areaId, anio, mes, ids)
  };
}
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx jest tests/categoriasMeta.test.js tests/presupuestos.service.test.js tests/presupuestos.routes.test.js tests/presupuestos.carga.test.js`
Expected: PASS, todos.

- [ ] **Step 7: Commit**

```bash
git add src/sv/utils/categoriasMeta.js tests/categoriasMeta.test.js src/sv/services/presupuestos.service.js tests/presupuestos.service.test.js tests/presupuestos.routes.test.js
git commit -m "feat(sv): CYM y Póliza integral van aparte en el presupuesto y no suman a la meta

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Backend — plantilla de Excel con "Total meta"

**Files:**
- Modify: `src/sv/services/presupuestosExcel.service.js` (función `escribir`, líneas 42-89; función `columnasDe`, línea 213)
- Modify: `src/sv/services/presupuestos.service.js` (función `plantilla`, la llamada a `excel.escribir`)
- Modify: `tests/presupuestosExcel.service.test.js` (test "hoja, encabezados, formato y hoja oculta"; tests nuevos en `describe('escribir')` y `describe('leer')`)
- Modify: `tests/presupuestos.carga.test.js` (test nuevo en `describe('plantilla')`)

Todas las rutas son relativas a `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-presupuesto-meta`.

**Interfaces:**
- Consumes: `sumaALaMeta(categoria): boolean` de `src/sv/utils/categoriasMeta.js` (Task 1). En `presupuestos.service.js` ya está el `require` de la Task 1.
- Produces: `excel.escribir({ titulo, areaId, anio, mes, categorias, fueraMeta = [], filas })`. `leer` acepta los encabezados `Total` y `Total meta`.

- [ ] **Step 1: Escribir las pruebas**

En `tests/presupuestosExcel.service.test.js`, en el test `'hoja, encabezados, formato y hoja oculta'`, cambiar la línea de encabezados por:

```js
    expect(ws.getRow(3).values.slice(1)).toEqual(['ID', 'Usuario de red', 'Asesor', 'Osarios', 'Bóvedas', 'Total meta']);
```

Agregar al final de `describe('escribir')`:

```js
  test('las categorías fuera de la meta van después de «Total meta», que no las suma', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await x.escribir({
      titulo: 'Presupuesto', ...CTX,
      categorias: ['Osarios', 'CYM', 'Bóvedas', 'Póliza integral'], fueraMeta: ['CYM', 'Póliza integral'],
      filas: [{ usr_id: 7, usuario_red: 'aperez', nombre: 'Ana Pérez', valores: { Osarios: 100, CYM: 40, 'Bóvedas': 20, 'Póliza integral': 5 } }]
    }));
    const ws = wb.getWorksheet('Presupuesto');
    expect(ws.getRow(3).values.slice(1)).toEqual(['ID', 'Usuario de red', 'Asesor', 'Osarios', 'Bóvedas', 'Total meta', 'CYM', 'Póliza integral']);
    expect(['D4', 'E4', 'G4', 'H4'].map((c) => ws.getCell(c).value)).toEqual([100, 20, 40, 5]);
    expect(ws.getCell('F4').value.formula).toBe('SUM(D4:E4)');
    expect(ws.getCell('F4').value.result).toBe(120);
    expect(ws.getCell('H4').numFmt).toBe('#,##0');
    expect(ws.getColumn(8).width).toBe(18);
    expect(ws.getCell('A2').value).toBe('Cambia solo los valores. No agregues filas ni columnas. Las columnas después de «Total meta» no suman a la meta.');
  });

  test('sin categorías que sumen, «Total meta» vale 0 y no lleva fórmula', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await x.escribir({
      titulo: 'Presupuesto', ...CTX, categorias: ['CYM'], fueraMeta: ['CYM'],
      filas: [{ usr_id: 7, usuario_red: '', nombre: 'Ana Pérez', valores: { CYM: 40 } }]
    }));
    const ws = wb.getWorksheet('Presupuesto');
    expect(ws.getRow(3).values.slice(1)).toEqual(['ID', 'Usuario de red', 'Asesor', 'Total meta', 'CYM']);
    expect(ws.getCell('D4').value).toBe(0);
    expect(ws.getCell('E4').value).toBe(40);
  });
```

Agregar al final de `describe('leer')`, antes de `describe('lectura segura')`:

```js
  test('lee una plantilla con «Total meta» en el medio y las categorías fuera de la meta al final', async () => {
    const categorias = ['Osarios', 'CYM', 'Bóvedas'];
    const buf = await x.escribir({
      titulo: 'Presupuesto', ...CTX, categorias, fueraMeta: ['CYM'],
      filas: [{ usr_id: 7, usuario_red: 'aperez', nombre: 'Ana Pérez', valores: { Osarios: 100, CYM: 40, 'Bóvedas': 20 } }]
    });
    const r = await leer(buf, { categorias });
    expect(r.errores).toEqual([]);
    expect(r.filas).toEqual([{ usr_id: 7, nombre: 'Ana Pérez', valores: { Osarios: 100, CYM: 40, 'Bóvedas': 20 } }]);
  });

  test('sigue leyendo una plantilla vieja, con «Total» al final', async () => {
    const r = await leer(await modificado((ws) => { ws.getCell('F3').value = 'Total'; }));
    expect(r.errores).toEqual([]);
    expect(r.filas).toHaveLength(2);
  });
```

En `tests/presupuestos.carga.test.js`, agregar al final de `describe('plantilla')`:

```js
  test('CYM y Póliza integral van después de «Total meta»', async () => {
    M.SvProducto.findAll.mockResolvedValue(['Osarios', 'CYM', 'Póliza integral', 'Bóvedas'].map((c) => ({ prod_categoria: c })));
    presupuestoPorLlamada([[7, 'CYM', 40], [7, 'Osarios', 100]]);
    const ws = (await leerLibro((await svc.plantilla({ user: SUPERVISOR, ...P })).buffer)).getWorksheet('Presupuesto');
    expect(ws.getRow(3).values.slice(1)).toEqual(['ID', 'Usuario de red', 'Asesor', 'Osarios', 'Bóvedas', 'Total meta', 'CYM', 'Póliza integral']);
    expect(ws.getCell('C4').value).toBe('Ana X');
    expect([ws.getCell('D4').value, ws.getCell('F4').value.result, ws.getCell('G4').value]).toEqual([100, 100, 40]);
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `npx jest tests/presupuestosExcel.service.test.js tests/presupuestos.carga.test.js`
Expected: FAIL en "hoja, encabezados…" (dice `Total`), en los dos tests nuevos de `escribir`, en "lee una plantilla con «Total meta» en el medio…" (las columnas no cambian de lugar) y en "CYM y Póliza integral van después de «Total meta»". "sigue leyendo una plantilla vieja…" puede pasar ya.

- [ ] **Step 3: Escribir la plantilla con "Total meta"**

En `src/sv/services/presupuestosExcel.service.js`, reemplazar el comentario y la función `escribir` completos (desde `/**` con `filas: [{ usr_id, … }]` hasta el `}` que cierra la función, líneas 42-89) por:

```js
const AVISO = 'Cambia solo los valores. No agregues filas ni columnas.';
const AVISO_FUERA_DE_META = 'Las columnas después de «Total meta» no suman a la meta.';
const TOTAL_META = 'Total meta';

/**
 * filas: [{ usr_id, usuario_red, nombre, valores: { <categoría>: número } }]
 * fueraMeta: categorías que no suman a la meta; van después de «Total meta», que no las suma.
 */
async function escribir({ titulo, areaId, anio, mes, categorias, fueraMeta = [], filas }) {
  const fuera = new Set(fueraMeta);
  const enMeta = categorias.filter((c) => !fuera.has(c));
  const aparte = categorias.filter((c) => fuera.has(c));
  const colTotal = COLUMNAS_FIJAS + enMeta.length + 1;
  const ultima = colTotal + aparte.length;

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(HOJA, { views: [{ state: 'frozen', xSplit: 2, ySplit: FILA_ENCABEZADO, topLeftCell: `C${PRIMERA_FILA}` }] });

  ws.getCell('A1').value = titulo;
  ws.getCell('A1').font = { bold: true, size: 14 };
  ws.getCell('A2').value = aparte.length ? `${AVISO} ${AVISO_FUERA_DE_META}` : AVISO;
  const encabezados = ['ID', 'Usuario de red', 'Asesor', ...enMeta, TOTAL_META, ...aparte];
  encabezados.forEach((t, i) => {
    const c = ws.getCell(FILA_ENCABEZADO, i + 1);
    c.value = t;
    c.font = { bold: true };
  });
  ws.getColumn(1).width = 8;
  ws.getColumn(2).width = 20;
  ws.getColumn(3).width = 32;
  for (let c = COLUMNAS_FIJAS + 1; c <= ultima; c++) ws.getColumn(c).width = 18;

  filas.forEach((f, i) => {
    const r = PRIMERA_FILA + i;
    ws.getCell(r, 1).value = f.usr_id;
    ws.getCell(r, 2).value = f.usuario_red || '';
    ws.getCell(r, 3).value = f.nombre;
    const valor = (cat, col) => {
      const v = Number(f.valores?.[cat]) || 0;
      const c = ws.getCell(r, col);
      c.value = v;
      c.numFmt = '#,##0';
      return v;
    };
    const suma = enMeta.reduce((s, cat, j) => s + valor(cat, COLUMNAS_FIJAS + 1 + j), 0);
    aparte.forEach((cat, k) => valor(cat, colTotal + 1 + k));
    const t = ws.getCell(r, colTotal);
    t.value = enMeta.length
      ? { formula: `SUM(${letra(COLUMNAS_FIJAS + 1)}${r}:${letra(colTotal - 1)}${r})`, result: suma }
      : 0;
    t.numFmt = '#,##0';
  });

  const datos = wb.addWorksheet(HOJA_DATOS, { state: 'veryHidden' });
  datos.getCell('A1').value = MARCA;
  datos.getCell('A2').value = areaId;
  datos.getCell('A3').value = anio;
  datos.getCell('A4').value = mes;

  return Buffer.from(await wb.xlsx.writeBuffer());
}
```

- [ ] **Step 4: Aceptar "Total meta" al leer**

En la función `columnasDe` del mismo archivo, cambiar la línea de `esperado` por:

```js
  const esperado = (t) => ['id', 'usuario de red', 'asesor', 'total', 'total meta'].includes(String(t).trim().toLowerCase());
```

(La búsqueda de columnas ya recorre `COLUMNAS_FIJAS + categorias.length + 1` columnas, así que alcanza aunque "Total meta" quede en el medio.)

- [ ] **Step 5: Pasar `fueraMeta` desde la plantilla**

En `src/sv/services/presupuestos.service.js`, función `plantilla`, reemplazar la llamada a `excel.escribir` por:

```js
  const buffer = await excel.escribir({
    titulo: `Presupuesto ${areaNombre} — ${excel.nombreMes(mes)} ${anio}`, areaId, anio, mes,
    categorias, fueraMeta: categorias.filter((c) => !sumaALaMeta(c)), filas
  });
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx jest tests/presupuestosExcel.service.test.js tests/presupuestos.carga.test.js tests/presupuestos.service.test.js tests/presupuestos.routes.test.js tests/categoriasMeta.test.js`
Expected: PASS, todos.

- [ ] **Step 7: Correr la suite completa del backend**

Run: `npx jest 2>&1 | tail -40`
Expected: solo fallan las suites que ya fallan en main (adapters.n8n, adapters, afiliadoEmpresaAccess, invitacion.service, grupoIndivII) y, a veces, publicEventos.routes o strictRateLimit, que son intermitentes. Ninguna de presupuestos.

- [ ] **Step 8: Commit**

```bash
git add src/sv/services/presupuestosExcel.service.js src/sv/services/presupuestos.service.js tests/presupuestosExcel.service.test.js tests/presupuestos.carga.test.js
git commit -m "feat(sv): la plantilla del presupuesto pone CYM y Póliza integral después de «Total meta»

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

### Task 3: GenFlow — bloque "No suman a la meta"

**Files:**
- Modify: `src/components/prenec/TablaPresupuesto.vue` (archivo completo)
- Modify: `src/views/prenecesidad/Presupuesto.vue` (script: después de `pctTotal`; template: después de la grilla de tarjetas y en `<TablaPresupuesto>`)
- Modify: `src/components/prenec/__tests__/TablaPresupuesto.spec.js` (describe nuevo al final)
- Modify: `src/views/prenecesidad/__tests__/Presupuesto.spec.js` (describe nuevo al final)

Todas las rutas son relativas a `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-presupuesto-meta`.

**Interfaces:**
- Consumes: de `GET /api/sv/presupuestos` (Task 1): `data.categorias_fuera_meta: string[]` (puede faltar con un backend viejo) y `asesores[i].fuera_meta: { presupuesto, realizado }` (puede faltar).
- Produces: `TablaPresupuesto` acepta el prop `fueraMeta: string[]` (por omisión `[]`). `data-testid` nuevos: `titulo-fuera-meta`, `subtotal-fuera-meta` (en la tabla) y `fuera-meta` (la línea de la vista).

- [ ] **Step 1: Escribir las pruebas de la tabla**

Agregar al final de `src/components/prenec/__tests__/TablaPresupuesto.spec.js`:

```js
describe('TablaPresupuesto con categorías fuera de la meta', () => {
  const CON_FUERA = {
    usr_id: 1, nombre: 'Ana Ruiz', presupuesto: 3000, realizado: 2400, fuera_meta: { presupuesto: 500, realizado: 450 },
    categorias: {
      Exequial: { presupuesto: 2000, realizado: 2400 }, CYM: { presupuesto: 400, realizado: 450 },
      Lote: { presupuesto: 1000, realizado: 0 }, 'Póliza integral': { presupuesto: 100, realizado: 0 }
    }
  };
  const montarFuera = (asesor = CON_FUERA) => mount(TablaPresupuesto, {
    props: { asesor, categorias: ['Exequial', 'CYM', 'Lote', 'Póliza integral'], fueraMeta: ['CYM', 'Póliza integral'] }
  });

  it('orden: las que suman, Total meta, el título, las de fuera y su subtotal', () => {
    const filas = montarFuera().findAll('tbody tr').map((f) => f.find('th').text());
    expect(filas).toEqual(['Exequial', 'Lote', 'Total meta', 'No suman a la meta', 'CYM', 'Póliza integral', 'Subtotal fuera de la meta']);
  });

  it('Total meta usa los totales del asesor y el subtotal usa fuera_meta', () => {
    const w = montarFuera();
    const t = w.find('[data-testid="fila-total"]').findAll('th,td');
    expect([t[1].text(), t[2].text()]).toEqual([fmtCOP(3000), fmtCOP(2400)]);
    expect(t[3].text()).toContain('80 %');
    const s = w.find('[data-testid="subtotal-fuera-meta"]');
    expect(s.classes()).toContain('font-bold');
    const c = s.findAll('th,td');
    expect([c[1].text(), c[2].text()]).toEqual([fmtCOP(500), fmtCOP(450)]);
    expect(c[3].text()).toContain('90 %');
  });

  it('cada categoría fuera de la meta tiene su fila con su cumplimiento', () => {
    const c = montarFuera().find('[data-testid="fila-CYM"]').findAll('th,td');
    expect([c[1].text(), c[2].text()]).toEqual([fmtCOP(400), fmtCOP(450)]);
    expect(c[3].text()).toContain('113 %');
  });

  it('el título ocupa toda la tabla y agrupa las filas de abajo', () => {
    const th = montarFuera().find('[data-testid="titulo-fuera-meta"] th');
    expect(th.attributes('colspan')).toBe('4');
    expect(th.attributes('scope')).toBe('colgroup');
  });

  it('si el asesor no trae fuera_meta (backend viejo), el subtotal va en cero', () => {
    const sinFuera = { ...CON_FUERA };
    delete sinFuera.fuera_meta;
    const c = montarFuera(sinFuera).find('[data-testid="subtotal-fuera-meta"]').findAll('th,td');
    expect([c[1].text(), c[2].text()]).toEqual([fmtCOP(0), fmtCOP(0)]);
  });
});
```

- [ ] **Step 2: Escribir las pruebas de la vista**

Agregar al final de `src/views/prenecesidad/__tests__/Presupuesto.spec.js`:

```js
describe('Presupuesto (no suman a la meta)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 25, 10));
  });
  afterEach(() => vi.useRealTimers());

  const conFuera = (extra = {}) => respuesta({
    categorias: ['Exequial', 'CYM', 'Póliza integral'],
    categorias_fuera_meta: ['CYM', 'Póliza integral'],
    grupos: [{ grupo_id: 1, nombre: 'Grupo Norte' }, { grupo_id: 2, nombre: 'Grupo Sur' }],
    asesores: [
      A(10, 'Ana Ruiz', 1, 1000, 500, { fuera_meta: { presupuesto: 300, realizado: 200 } }),
      A(11, 'Luis Paz', 1, 2000, 2500, { fuera_meta: { presupuesto: 100, realizado: 50 } }),
      A(12, 'Eva Gil', 2, 4000, 1000, { fuera_meta: { presupuesto: 900, realizado: 900 } })
    ],
    ...extra
  });

  it('muestra la línea con los nombres y las sumas de la pestaña; las tarjetas no las suman', async () => {
    presupuestosApi.obtener.mockResolvedValue(conFuera());
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="fuera-meta"]').text())
      .toBe(`No suman a la meta: CYM y Póliza integral · realizado ${fmtCOP(250)} de ${fmtCOP(400)}`);
    expect(w.find('[data-testid="total-presupuesto"]').text()).toContain(fmtCOP(3000));
    expect(w.find('[data-testid="total-realizado"]').text()).toContain(fmtCOP(3000));
  });

  it('al cambiar de pestaña, las sumas son las de esa pestaña', async () => {
    presupuestosApi.obtener.mockResolvedValue(conFuera());
    const w = factory();
    await flushPromises();
    await w.findAll('[role="tab"]')[1].trigger('click');
    expect(w.find('[data-testid="fuera-meta"]').text()).toContain(`realizado ${fmtCOP(900)} de ${fmtCOP(900)}`);
  });

  it('con tres nombres los une con comas y «y»', async () => {
    presupuestosApi.obtener.mockResolvedValue(conFuera({ categorias_fuera_meta: ['CYM', 'Póliza integral', 'Otra'] }));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="fuera-meta"]').text()).toContain('No suman a la meta: CYM, Póliza integral y Otra ·');
  });

  it('un asesor sin fuera_meta cuenta como cero', async () => {
    presupuestosApi.obtener.mockResolvedValue(conFuera({
      grupos: [{ grupo_id: 1, nombre: 'Grupo Norte' }],
      asesores: [A(10, 'Ana Ruiz', 1, 1000, 500), A(11, 'Luis Paz', 1, 2000, 2500, { fuera_meta: { presupuesto: 100, realizado: 50 } })]
    }));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="fuera-meta"]').text()).toContain(`realizado ${fmtCOP(50)} de ${fmtCOP(100)}`);
  });

  it.each([
    ['sin categorias_fuera_meta (backend viejo)', {}],
    ['con la lista vacía', { categorias_fuera_meta: [] }]
  ])('%s no hay línea', async (_n, extra) => {
    presupuestosApi.obtener.mockResolvedValue(respuesta(extra));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="fuera-meta"]').exists()).toBe(false);
  });

  it('la tabla del asesor recibe las categorías fuera de la meta', async () => {
    presupuestosApi.obtener.mockResolvedValue(conFuera());
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="asesor-10"]').trigger('click');
    expect(w.find('[data-testid="titulo-fuera-meta"]').exists()).toBe(true);
    expect(w.find('[data-testid="fila-total"]').find('th').text()).toBe('Total meta');
  });
});
```

- [ ] **Step 3: Correr las pruebas y ver que fallan**

Run: `npx vitest run src/components/prenec/__tests__/TablaPresupuesto.spec.js src/views/prenecesidad/__tests__/Presupuesto.spec.js`
Expected: FAIL en los describes nuevos (no existen `titulo-fuera-meta`, `subtotal-fuera-meta` ni `fuera-meta`). Los tests que ya existían pasan; "sin categorias_fuera_meta… no hay línea" puede pasar ya.

- [ ] **Step 4: La tabla con el bloque aparte**

Reemplazar todo `src/components/prenec/TablaPresupuesto.vue` por:

```vue
<script setup>
/**
 * Presupuesto, realizado y cumplimiento de un asesor por categoría, con total.
 * Las categorías de `fueraMeta` (CYM, Póliza integral) no suman a la meta: van después del
 * total, bajo "No suman a la meta", con su propio subtotal.
 */
import { computed } from 'vue';
import { fmtCOP } from '@/utils/format';
import ChipCumplimiento from './ChipCumplimiento.vue';

const props = defineProps({
  asesor: { type: Object, required: true },
  categorias: { type: Array, default: () => [] },
  fueraMeta: { type: Array, default: () => [] }
});

const CERO = { presupuesto: 0, realizado: 0 };
const celda = (cat) => props.asesor.categorias?.[cat] || CERO;
const deCategoria = (cat) => ({ key: `cat-${cat}`, testid: `fila-${cat}`, etiqueta: cat, valores: celda(cat), clase: 'border-b border-text3/10' });

const filas = computed(() => {
  const fuera = new Set(props.fueraMeta);
  const aparte = props.categorias.filter((c) => fuera.has(c));
  const salida = props.categorias.filter((c) => !fuera.has(c)).map(deCategoria);
  salida.push({ key: 'total', testid: 'fila-total', etiqueta: aparte.length ? 'Total meta' : 'Total', valores: props.asesor, clase: 'font-bold bg-text3/5' });
  if (aparte.length) {
    salida.push({ key: 'titulo', testid: 'titulo-fuera-meta', titulo: 'No suman a la meta' });
    salida.push(...aparte.map(deCategoria));
    salida.push({ key: 'subtotal', testid: 'subtotal-fuera-meta', etiqueta: 'Subtotal fuera de la meta', valores: props.asesor.fuera_meta || CERO, clase: 'font-bold bg-text3/5' });
  }
  return salida;
});
</script>

<template>
  <div class="overflow-x-auto tabular-nums lining-nums">
    <table class="w-full text-sm">
      <thead>
        <tr class="text-left text-xs uppercase tracking-wider text-text3 border-b border-text3/20">
          <th scope="col" class="py-2 pr-3 font-semibold">Categoría</th>
          <th scope="col" class="py-2 px-3 font-semibold text-right">Presupuesto</th>
          <th scope="col" class="py-2 px-3 font-semibold text-right">Realizado</th>
          <th scope="col" class="py-2 pl-3 font-semibold text-right">Cumplimiento</th>
        </tr>
      </thead>
      <tbody class="text-text1">
        <tr v-for="f in filas" :key="f.key" :data-testid="f.testid" :class="f.clase">
          <th v-if="f.titulo" scope="colgroup" colspan="4" class="pt-4 pb-2 text-left text-xs font-semibold uppercase tracking-wider text-text3">{{ f.titulo }}</th>
          <template v-else>
            <th scope="row" class="py-2 pr-3 text-left [font-weight:inherit]">{{ f.etiqueta }}</th>
            <td class="py-2 px-3 text-right">{{ fmtCOP(f.valores.presupuesto) }}</td>
            <td class="py-2 px-3 text-right">{{ fmtCOP(f.valores.realizado) }}</td>
            <td class="py-2 pl-3 text-right"><ChipCumplimiento :realizado="f.valores.realizado" :presupuesto="f.valores.presupuesto" /></td>
          </template>
        </tr>
      </tbody>
    </table>
  </div>
</template>
```

- [ ] **Step 5: La línea bajo las tarjetas y el prop de la tabla**

En `src/views/prenecesidad/Presupuesto.vue`, en el `<script setup>`, después de la línea `const pctTotal = computed(…);`, agregar:

```js
// CYM y Póliza integral: se ven aparte y no suman a la meta. Sin la lista (backend viejo), no hay línea.
const fueraMeta = computed(() => datos.value?.categorias_fuera_meta || []);
const totalesFuera = computed(() => visibles.value.reduce(
  (t, a) => ({
    presupuesto: t.presupuesto + (Number(a.fuera_meta?.presupuesto) || 0),
    realizado: t.realizado + (Number(a.fuera_meta?.realizado) || 0)
  }),
  { presupuesto: 0, realizado: 0 }
));
const nombresFuera = computed(() => {
  const n = fueraMeta.value;
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : (n[0] || '');
});
```

En el template, justo después del `</div>` que cierra la grilla de las tres tarjetas (`<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">…</div>`), agregar:

```html
        <p v-if="fueraMeta.length" data-testid="fuera-meta" class="-mt-2 mb-5 text-sm text-text2">No suman a la meta: {{ nombresFuera }} · realizado {{ fmtCOP(totalesFuera.realizado) }} de {{ fmtCOP(totalesFuera.presupuesto) }}</p>
```

Y cambiar la línea de la tabla por:

```html
          <TablaPresupuesto :asesor="elegido" :categorias="categorias" :fuera-meta="fueraMeta" />
```

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/prenec/__tests__/TablaPresupuesto.spec.js src/views/prenecesidad/__tests__/Presupuesto.spec.js src/views/prenecesidad/__tests__/Presupuesto.ajustes.spec.js src/views/prenecesidad/__tests__/MisMetricas.presupuesto.spec.js`
Expected: PASS, todos.

- [ ] **Step 7: Correr la suite completa de GenFlow y el build**

Run: `npx vitest run 2>&1 | tail -8 && npm run build 2>&1 | tail -5`
Expected: todas las pruebas pasan y el build termina sin errores.

- [ ] **Step 8: Commit**

```bash
git add src/components/prenec/TablaPresupuesto.vue src/views/prenecesidad/Presupuesto.vue src/components/prenec/__tests__/TablaPresupuesto.spec.js src/views/prenecesidad/__tests__/Presupuesto.spec.js
git commit -m "feat(crm): el presupuesto muestra aparte lo que no suma a la meta (CYM y Póliza integral)

Co-Authored-By: Claude <Modelo> 5.5 <noreply@anthropic.com>"
```

---

## Después de las tareas

- Revisión final de toda la rama, en los dos repos.
- Publicar en este orden, solo con el sí del usuario para cada paso: backend (mezclar en `main`, subir, el usuario corre `deploy-mantix`) y enseguida GenFlow (`publicar-genflow.sh`, con respaldo y revisión de paridad).
- Prueba con datos reales: el total de un asesor es la suma de sus categorías sin CYM ni Póliza integral, y la plantilla trae "Total meta" antes de esas dos columnas.
