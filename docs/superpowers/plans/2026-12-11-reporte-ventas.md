# Reporte de ventas de Prenecesidad — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pestaña "Ventas" en Reportes de Prenecesidad. Muestra las ventas de un rango con filtros por fuente, grupo, asesor, punto, categoría, producto, canal y origen; un resumen agrupado que separa lo que suma y lo que no suma a la meta (CYM y Póliza integral); el detalle venta por venta, y un Excel con las dos cosas.

**Architecture:** El backend expone `GET /reportes/prenec/ventas`. Lee las ventas no anuladas del rango con sus productos en dos consultas y marca cada producto con `suma_meta`. GenFlow filtra, agrupa, ordena y totaliza en pantalla (`utils/reporteVentas.js`). El Excel (`POST /reportes/prenec/ventas/excel`) recibe los ids en el orden del detalle, la agrupación, el orden del resumen y el filtro de productos. Vuelve a leer esas ventas y arma las hojas Resumen y Detalle con las mismas reglas, que están en `src/sv/services/reporteVentasResumen.js` del backend.

**Tech Stack:** Backend Express 4, Sequelize (SQL directo con replacements), ExcelJS, Joi, Jest + supertest (solo mocks). GenFlow Vue 3 `<script setup>`, Pinia, Tailwind, Vitest + happy-dom.

**Spec:** `docs/superpowers/specs/2026-12-11-reporte-ventas-design.md` (commits 544369a y ff9a0a5).

## Global Constraints

- Carpetas de trabajo. Backend: `B="/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-reporte-ventas"`, rama `feat/reporte-ventas`, base 762d079. GenFlow: `F="/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-reporte-ventas"`, rama `feat/reporte-ventas`. Las rutas llevan espacios: siempre entre comillas.
- Nunca correr `server.js`, `sequelize.sync` ni nada contra la base: es producción compartida. Las pruebas del backend usan solo mocks. El SQL nuevo es solo `SELECT`.
- No hacer push, merge ni deploy. Solo commits en la rama.
- Rango: hasta **366 días**, con los mensajes que ya existen ("El rango no puede pasar de 366 días", "La fecha Desde no puede ser mayor que Hasta").
- Tope: **3000** ventas. Mensaje: `Hay más de 3000 ventas en el rango; acórtalo`.
- Excel sin ventas válidas: `No hay ventas para descargar`.
- Logs: `[REPORTE_PRENEC] tipo=ventas usr_id=… desde=… hasta=… total=…` y `tipo=ventas_excel`.
- Excel: archivo `ventas-prenec-<desde>-a-<hasta>.xlsx`, `Cache-Control: no-store`, hojas **Resumen** y **Detalle**.
  - A1 `Ventas de Prenecesidad — del DD/MM/AAAA al DD/MM/AAAA`; A2 `N ventas · Total $X · generado DD/MM/AAAA HH:mm`; A3 `Filtros: …` o `Filtros: ninguno`.
  - Encabezados en la fila 4, con filtro automático y la fila fija.
  - Pesos con `#,##0`; Fecha como fecha de Excel con `dd/mm/yyyy`.
- Meta: `suma_meta` sale de `sumaALaMeta` de `src/sv/utils/categoriasMeta.js`. GenFlow no repite la lista de categorías.
- Etiquetas:
  - canal: llamada → Llamada, whatsapp → WhatsApp, presencial → Presencial, correo → Correo, visita_sala → Visita en sala; código desconocido tal cual; sin canal → "Sin canal".
  - origen: "De una lista" o "Creado por el asesor".
  - faltantes: "Sin fuente", "Sin punto", "Sin categoría".
  - mes: "diciembre 2026", con los nombres de los meses escritos en el código.
  - La clave de "sin dato" es `sin_dato`.
- Las reglas compartidas (`filtrarProductos`, `valoresDe`, `totales`, `resumen`, `filaTotal`, `ordenarResumen`, etiquetas) están en `src/sv/services/reporteVentasResumen.js` (backend) y en `src/utils/reporteVentas.js` (GenFlow). Se prueban con los mismos casos. Deben dar lo mismo.
- Textos de GenFlow:
  - `Cargando…`, `No hay ventas en este rango`, `Ninguna venta coincide con los filtros`, `Mostrando N de M ventas`;
  - botones: `Ver más`, `Descargar Excel`, `Reintentar`, `Ver gestiones`;
  - etiquetas: `Agrupar por`, `Ordenar por`, `Ascendente` / `Descendente`.
- Todo texto visible, comentario y mensaje de commit va en español.
- Cada modelo firma sus propios commits: `Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>` con su nombre real (por ejemplo `Claude Haiku 5.5`, `Claude Sonnet 5.5`).
- Fallas de base del backend que **no** son regresiones: `test/grupoIndivII`, `tests/afiliadoEmpresaAccess`, `src/masajes` adapters, `adapters.n8n`, `tests/invitacion.service`. `publicEventos.routes` y `strictRateLimit` fallan a veces.

## Archivos

Backend (`$B`):
- Crear `src/sv/services/reporteVentasResumen.js`: reglas puras del resumen. Prueba `tests/reporteVentasResumen.test.js`.
- Crear `src/sv/services/reporteVentas.service.js`: las dos consultas y la forma de cada venta. Prueba `tests/reporteVentas.service.test.js`.
- Crear `src/sv/services/reporteVentasExcel.service.js`: el libro. Prueba `tests/reporteVentasExcel.service.test.js`.
- Modificar `src/sv/controllers/reportesPrenec.controller.js`, `src/sv/routes/reportes.routes.js` y `src/sv/validations/crm.validation.js`. Prueba `tests/reporteVentas.routes.test.js`.

GenFlow (`$F`):
- Crear `src/utils/reporteVentas.js`. Prueba `src/utils/__tests__/reporteVentas.spec.js`.
- Modificar `src/api/reportesApi.js`. Prueba `src/api/__tests__/reportesApi.spec.js`.
- Crear `src/components/reportes/ReporteVentas.vue`. Prueba `src/components/reportes/__tests__/ReporteVentas.spec.js`.
- Modificar `src/views/prenecesidad/ReportesPrenec.vue`. Prueba `src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`.

---

### Task 1: Reglas del resumen en el backend

**Files:**
- Create: `$B/src/sv/services/reporteVentasResumen.js`
- Test: `$B/tests/reporteVentasResumen.test.js`

**Interfaces:**
- Consumes: nada.
- Produces (CommonJS):
  - `SIN_DATO = 'sin_dato'`;
  - `AGRUPACIONES` (array de los 9 códigos);
  - `COLUMNAS_RESUMEN = ['nombre','cantidad','meta','fuera_meta','total']`;
  - `TITULOS` (código → título);
  - `porProducto(agruparPor) → boolean`;
  - `etiquetaCanal(canal)`, `etiquetaOrigen(tipo)`, `nombreMes('AAAA-MM…')`;
  - `filtrarProductos(ventas, { categoria, prod_id }) → ventas`;
  - `valoresDe(items) → { meta, fuera_meta, total, unidades }`;
  - `totales(ventas) → { ventas, unidades, meta, fuera_meta, total }`;
  - `resumen(ventas, agruparPor) → [{ clave, nombre, cantidad, meta, fuera_meta, total, porcentaje }]`;
  - `filaTotal(ventas, agruparPor) → { clave: 'total', nombre: 'Total', cantidad, meta, fuera_meta, total, porcentaje }`;
  - `ordenarResumen(filas, columna = 'total', sentido = 'desc', agruparPor = 'fuente') → filas`.
- Forma de una venta (la produce la Task 2):
  - `{ venta_id, fecha: 'AAAA-MM-DD', cliente: { prosp_id, nombre|null, orden|null }`;
  - `asesor: { id, nombre }, grupo: { id, nombre }, fuente: { id, nombre }|null, punto: { id, nombre }|null`;
  - `canal: string|null, origen: { tipo: 'lista'|'asesor', lista_nombre|null }`;
  - `items: [{ prod_id, producto, categoria|null, cantidad, valor, suma_meta }] }`.

- [ ] **Step 1: Escribir la prueba que falla**

`$B/tests/reporteVentasResumen.test.js`:

```js
/**
 * Reglas del resumen del reporte de ventas (spec 2026-12-11). Son los mismos casos de
 * src/utils/__tests__/reporteVentas.spec.js de GenFlow: si cambia uno, cambia el otro.
 */
const r = require('../src/sv/services/reporteVentasResumen');

const ITEM = (prod_id, producto, categoria, cantidad, valor, suma_meta = true) => ({ prod_id, producto, categoria, cantidad, valor, suma_meta });
const V = (id, extra = {}) => ({
  venta_id: id, fecha: '2026-12-03',
  cliente: { prosp_id: 400 + id, nombre: `Cliente ${id}`, orden: `${id}00` },
  asesor: { id: 12, nombre: 'Ana Ruiz' }, grupo: { id: 1, nombre: 'Grupo Norte' },
  fuente: { id: 7, nombre: 'Referido' }, punto: { id: 2, nombre: 'Punto San José' },
  canal: 'llamada', origen: { tipo: 'asesor', lista_nombre: null },
  items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000)], ...extra
});
// Tres ventas: 4.100.000 en total, de los que 200.000 son CYM y no suman a la meta.
const VENTAS = [
  V(1, { items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000), ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)] }),
  V(2, {
    fecha: '2026-11-20', fuente: null, punto: null, asesor: { id: 13, nombre: 'Beto Paz' }, canal: 'visita_sala',
    items: [ITEM(5, 'Lote', 'Lotes', 2, 2400000)]
  }),
  V(3, {
    fuente: { id: 8, nombre: 'Telemercadeo' }, origen: { tipo: 'lista', lista_nombre: 'Base noviembre' },
    items: [ITEM(11, 'Cofre', null, 1, 500000)]
  })
];
const fila = (clave, nombre, cantidad, meta, fuera_meta, total, porcentaje) => ({ clave, nombre, cantidad, meta, fuera_meta, total, porcentaje });
const nombres = (filas) => filas.map((f) => f.nombre);
const ids = (ventas) => ventas.map((v) => v.venta_id);

describe('valoresDe y totales', () => {
  test('separan lo que suma a la meta de lo que no', () => {
    expect(r.valoresDe(VENTAS[0].items)).toEqual({ meta: 1000000, fuera_meta: 200000, total: 1200000, unidades: 3 });
    expect(r.totales(VENTAS)).toEqual({ ventas: 3, unidades: 6, meta: 3900000, fuera_meta: 200000, total: 4100000 });
    expect(r.totales([])).toEqual({ ventas: 0, unidades: 0, meta: 0, fuera_meta: 0, total: 0 });
  });
});

describe('filtrarProductos', () => {
  test('sin filtro deja todo igual', () => {
    expect(r.filtrarProductos(VENTAS, { categoria: null, prod_id: null })).toEqual(VENTAS);
    expect(r.filtrarProductos(VENTAS)).toEqual(VENTAS);
  });

  test('por categoría deja las ventas con esa categoría y, de ellas, solo esos productos', () => {
    const cym = r.filtrarProductos(VENTAS, { categoria: 'CYM', prod_id: null });
    expect(ids(cym)).toEqual([1]);
    expect(cym[0].items).toEqual([ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)]);
    expect(r.totales(cym)).toEqual({ ventas: 1, unidades: 2, meta: 0, fuera_meta: 200000, total: 200000 });
  });

  test('Sin categoría deja los productos sin categoría', () => {
    expect(ids(r.filtrarProductos(VENTAS, { categoria: r.SIN_DATO, prod_id: null }))).toEqual([3]);
  });

  test('por producto; con los dos filtros, el producto debe cumplir los dos', () => {
    const lote = r.filtrarProductos(VENTAS, { categoria: null, prod_id: 5 });
    expect(ids(lote)).toEqual([1, 2]);
    expect(r.totales(lote)).toEqual({ ventas: 2, unidades: 3, meta: 3400000, fuera_meta: 0, total: 3400000 });
    expect(r.filtrarProductos(VENTAS, { categoria: 'Lotes', prod_id: 9 })).toEqual([]);
  });

  test('no cambia las ventas que recibe', () => {
    r.filtrarProductos(VENTAS, { categoria: 'CYM', prod_id: null });
    expect(VENTAS[0].items).toHaveLength(2);
  });
});

describe('resumen', () => {
  test.each([
    ['fuente', [
      fila('7', 'Referido', 1, 1000000, 200000, 1200000, 29),
      fila('sin_dato', 'Sin fuente', 1, 2400000, 0, 2400000, 59),
      fila('8', 'Telemercadeo', 1, 500000, 0, 500000, 12)
    ]],
    ['asesor', [fila('12', 'Ana Ruiz', 2, 1500000, 200000, 1700000, 41), fila('13', 'Beto Paz', 1, 2400000, 0, 2400000, 59)]],
    ['grupo', [fila('1', 'Grupo Norte', 3, 3900000, 200000, 4100000, 100)]],
    ['punto', [fila('2', 'Punto San José', 2, 1500000, 200000, 1700000, 41), fila('sin_dato', 'Sin punto', 1, 2400000, 0, 2400000, 59)]],
    ['canal', [fila('llamada', 'Llamada', 2, 1500000, 200000, 1700000, 41), fila('visita_sala', 'Visita en sala', 1, 2400000, 0, 2400000, 59)]],
    ['origen', [fila('asesor', 'Creado por el asesor', 2, 3400000, 200000, 3600000, 88), fila('lista', 'De una lista', 1, 500000, 0, 500000, 12)]],
    ['mes', [fila('2026-12', 'diciembre 2026', 2, 1500000, 200000, 1700000, 41), fila('2026-11', 'noviembre 2026', 1, 2400000, 0, 2400000, 59)]],
    ['categoria', [
      fila('Lotes', 'Lotes', 3, 3400000, 0, 3400000, 83),
      fila('CYM', 'CYM', 2, 0, 200000, 200000, 5),
      fila('sin_dato', 'Sin categoría', 1, 500000, 0, 500000, 12)
    ]],
    ['producto', [
      fila('5', 'Lote', 3, 3400000, 0, 3400000, 83),
      fila('9', 'CYM básico', 2, 0, 200000, 200000, 5),
      fila('11', 'Cofre', 1, 500000, 0, 500000, 12)
    ]]
  ])('por %s, en el orden en que aparecen los grupos', (agruparPor, esperado) => {
    expect(r.resumen(VENTAS, agruparPor)).toEqual(esperado);
  });

  test('una venta sin canal cae en Sin canal', () => {
    expect(r.resumen([V(4, { canal: null })], 'canal')).toEqual([fila('sin_dato', 'Sin canal', 1, 1000000, 0, 1000000, 100)]);
  });

  test('porcentaje null si el total general es 0; sin ventas no hay filas', () => {
    expect(r.resumen([V(4, { items: [ITEM(5, 'Lote', 'Lotes', 1, 0)] })], 'fuente')).toEqual([fila('7', 'Referido', 1, 0, 0, 0, null)]);
    expect(r.resumen([], 'fuente')).toEqual([]);
  });
});

describe('filaTotal', () => {
  test('cuenta ventas, o unidades por categoría o producto; 100 o null', () => {
    expect(r.filaTotal(VENTAS, 'fuente')).toEqual({ clave: 'total', nombre: 'Total', cantidad: 3, meta: 3900000, fuera_meta: 200000, total: 4100000, porcentaje: 100 });
    expect(r.filaTotal(VENTAS, 'categoria').cantidad).toBe(6);
    expect(r.filaTotal(VENTAS, 'producto').cantidad).toBe(6);
    expect(r.filaTotal([], 'fuente')).toEqual({ clave: 'total', nombre: 'Total', cantidad: 0, meta: 0, fuera_meta: 0, total: 0, porcentaje: null });
  });
});

describe('ordenarResumen', () => {
  const porFuente = r.resumen(VENTAS, 'fuente');

  test.each([
    ['total', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['total', 'asc', ['Telemercadeo', 'Referido', 'Sin fuente']],
    ['nombre', 'asc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['nombre', 'desc', ['Telemercadeo', 'Referido', 'Sin fuente']],
    ['meta', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['fuera_meta', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['cantidad', 'asc', ['Referido', 'Telemercadeo', 'Sin fuente']]
  ])('por %s %s, con Sin fuente siempre al final', (columna, sentido, esperado) => {
    expect(nombres(r.ordenarResumen(porFuente, columna, sentido, 'fuente'))).toEqual(esperado);
  });

  test('por omisión va por total de mayor a menor y no cambia la lista recibida', () => {
    expect(nombres(r.ordenarResumen(porFuente))).toEqual(['Referido', 'Telemercadeo', 'Sin fuente']);
    expect(nombres(porFuente)).toEqual(['Referido', 'Sin fuente', 'Telemercadeo']);
  });

  test('los empates se rompen por nombre de la A a la Z, sin importar mayúsculas ni tildes', () => {
    const filas = [fila('2', 'Beto', 1, 5, 0, 5, 50), fila('1', 'álvaro', 1, 5, 0, 5, 50)];
    expect(nombres(r.ordenarResumen(filas, 'total', 'desc', 'asesor'))).toEqual(['álvaro', 'Beto']);
    expect(nombres(r.ordenarResumen(filas, 'total', 'asc', 'asesor'))).toEqual(['álvaro', 'Beto']);
  });

  test('por mes, el nombre se ordena por fecha', () => {
    const meses = r.resumen(VENTAS, 'mes');
    expect(nombres(r.ordenarResumen(meses, 'nombre', 'asc', 'mes'))).toEqual(['noviembre 2026', 'diciembre 2026']);
    expect(nombres(r.ordenarResumen(meses, 'nombre', 'desc', 'mes'))).toEqual(['diciembre 2026', 'noviembre 2026']);
  });
});

describe('etiquetas y constantes', () => {
  test('canal, origen y mes', () => {
    expect(['llamada', 'whatsapp', 'presencial', 'correo', 'visita_sala', 'fax'].map(r.etiquetaCanal))
      .toEqual(['Llamada', 'WhatsApp', 'Presencial', 'Correo', 'Visita en sala', 'fax']);
    expect([r.etiquetaOrigen('lista'), r.etiquetaOrigen('asesor')]).toEqual(['De una lista', 'Creado por el asesor']);
    expect(['2026-01', '2026-09-15', '2027-12'].map(r.nombreMes)).toEqual(['enero 2026', 'septiembre 2026', 'diciembre 2027']);
  });

  test('agrupaciones, columnas del resumen y títulos', () => {
    expect(r.AGRUPACIONES).toEqual(['fuente', 'asesor', 'grupo', 'punto', 'categoria', 'producto', 'canal', 'origen', 'mes']);
    expect(r.COLUMNAS_RESUMEN).toEqual(['nombre', 'cantidad', 'meta', 'fuera_meta', 'total']);
    expect(r.AGRUPACIONES.map((a) => r.TITULOS[a]))
      .toEqual(['Fuente', 'Asesor', 'Grupo', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen', 'Mes']);
    expect(r.AGRUPACIONES.filter(r.porProducto)).toEqual(['categoria', 'producto']);
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `cd "$B" && npx jest tests/reporteVentasResumen.test.js`
Expected: FAIL con `Cannot find module '../src/sv/services/reporteVentasResumen'`.

- [ ] **Step 3: Escribir el módulo**

`$B/src/sv/services/reporteVentasResumen.js`:

```js
/**
 * sv/services/reporteVentasResumen.js — reglas del reporte de ventas de Prenecesidad
 * (spec 2026-12-11) que usa el Excel: el filtro de productos, el resumen por agrupación, su
 * orden y los totales. Funciones puras, sin base de datos.
 * Son las mismas de src/utils/reporteVentas.js de GenFlow (la pantalla) y se prueban con los
 * mismos casos: si cambia una, cambia la otra.
 */
const SIN_DATO = 'sin_dato';
const AGRUPACIONES = ['fuente', 'asesor', 'grupo', 'punto', 'categoria', 'producto', 'canal', 'origen', 'mes'];
const COLUMNAS_RESUMEN = ['nombre', 'cantidad', 'meta', 'fuera_meta', 'total'];
const TITULOS = {
  fuente: 'Fuente', asesor: 'Asesor', grupo: 'Grupo', punto: 'Punto', categoria: 'Categoría',
  producto: 'Producto', canal: 'Canal', origen: 'Origen', mes: 'Mes'
};
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CANALES = {
  llamada: 'Llamada', whatsapp: 'WhatsApp', presencial: 'Presencial', correo: 'Correo', visita_sala: 'Visita en sala'
};
const ORIGENES = { lista: 'De una lista', asesor: 'Creado por el asesor' };
const COLADOR = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/** Por categoría o producto una venta puede caer en varios grupos: se cuentan unidades. */
const porProducto = (agruparPor) => agruparPor === 'categoria' || agruparPor === 'producto';
/** Un canal que no está en la lista se muestra con su código. */
const etiquetaCanal = (canal) => CANALES[canal] || canal;
const etiquetaOrigen = (tipo) => ORIGENES[tipo] || '';
/** 'AAAA-MM' (o 'AAAA-MM-DD') → 'diciembre 2026'. */
const nombreMes = (clave) => `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(0, 4)}`;

// [clave, nombre] del grupo de una venta o de un producto vendido. Las claves van en texto.
const DE_VENTA = {
  fuente: (v) => (v.fuente ? [String(v.fuente.id), v.fuente.nombre] : [SIN_DATO, 'Sin fuente']),
  asesor: (v) => [String(v.asesor.id), v.asesor.nombre],
  grupo: (v) => [String(v.grupo.id), v.grupo.nombre],
  punto: (v) => (v.punto ? [String(v.punto.id), v.punto.nombre] : [SIN_DATO, 'Sin punto']),
  canal: (v) => (v.canal ? [v.canal, etiquetaCanal(v.canal)] : [SIN_DATO, 'Sin canal']),
  origen: (v) => [v.origen.tipo, etiquetaOrigen(v.origen.tipo)],
  mes: (v) => [v.fecha.slice(0, 7), nombreMes(v.fecha)]
};
const DE_ITEM = {
  categoria: (i) => (i.categoria ? [i.categoria, i.categoria] : [SIN_DATO, 'Sin categoría']),
  producto: (i) => [String(i.prod_id), i.producto]
};

// categoria: null (sin filtro), SIN_DATO (sin categoría) o el texto. prod_id: null o el id.
function pasaItem(item, { categoria = null, prod_id: prodId = null } = {}) {
  if (categoria === SIN_DATO && item.categoria) return false;
  if (categoria !== null && categoria !== SIN_DATO && item.categoria !== categoria) return false;
  return prodId === null || item.prod_id === Number(prodId);
}

/** Copia de las ventas con solo los productos que pasan el filtro; las que quedan sin productos salen. */
function filtrarProductos(ventas, productos = {}) {
  return ventas
    .map((v) => ({ ...v, items: v.items.filter((i) => pasaItem(i, productos)) }))
    .filter((v) => v.items.length);
}

/** Suma de los productos: { meta, fuera_meta, total, unidades }. */
function valoresDe(items) {
  const r = { meta: 0, fuera_meta: 0, total: 0, unidades: 0 };
  for (const i of items) {
    if (i.suma_meta) r.meta += i.valor;
    else r.fuera_meta += i.valor;
    r.total += i.valor;
    r.unidades += i.cantidad;
  }
  return r;
}

/** Totales de las ventas: { ventas, unidades, meta, fuera_meta, total }. */
function totales(ventas) {
  const t = { ventas: ventas.length, unidades: 0, meta: 0, fuera_meta: 0, total: 0 };
  for (const v of ventas) {
    const x = valoresDe(v.items);
    t.unidades += x.unidades;
    t.meta += x.meta;
    t.fuera_meta += x.fuera_meta;
    t.total += x.total;
  }
  return t;
}

/**
 * Filas del resumen en el orden en que aparecen los grupos:
 * { clave, nombre, cantidad, meta, fuera_meta, total, porcentaje }.
 * cantidad: ventas distintas, o unidades si se agrupa por categoría o producto.
 * porcentaje: total del grupo sobre el total general, entero; null si el total general es 0.
 */
function resumen(ventas, agruparPor) {
  const grupos = new Map();
  const sumar = ([clave, nombre], items, ventaId) => {
    if (!grupos.has(clave)) {
      grupos.set(clave, { clave, nombre, ventas: new Set(), meta: 0, fuera_meta: 0, total: 0, unidades: 0 });
    }
    const g = grupos.get(clave);
    const x = valoresDe(items);
    g.ventas.add(ventaId);
    g.meta += x.meta;
    g.fuera_meta += x.fuera_meta;
    g.total += x.total;
    g.unidades += x.unidades;
  };
  for (const v of ventas) {
    if (porProducto(agruparPor)) v.items.forEach((i) => sumar(DE_ITEM[agruparPor](i), [i], v.venta_id));
    else sumar(DE_VENTA[agruparPor](v), v.items, v.venta_id);
  }
  const general = totales(ventas).total;
  return [...grupos.values()].map((g) => ({
    clave: g.clave,
    nombre: g.nombre,
    cantidad: porProducto(agruparPor) ? g.unidades : g.ventas.size,
    meta: g.meta,
    fuera_meta: g.fuera_meta,
    total: g.total,
    porcentaje: general ? Math.round((g.total / general) * 100) : null
  }));
}

/** Fila Total del resumen: ventas o unidades, las sumas y 100% (null si el total es 0). */
function filaTotal(ventas, agruparPor) {
  const t = totales(ventas);
  return {
    clave: 'total',
    nombre: 'Total',
    cantidad: porProducto(agruparPor) ? t.unidades : t.ventas,
    meta: t.meta,
    fuera_meta: t.fuera_meta,
    total: t.total,
    porcentaje: t.total ? 100 : null
  };
}

/**
 * Copia ordenada por columna ('nombre' | 'cantidad' | 'meta' | 'fuera_meta' | 'total') y sentido
 * ('asc' | 'desc'). Por mes, el nombre se compara por la clave AAAA-MM. Sin dato va siempre al
 * final; los empates se rompen por nombre, de la A a la Z.
 */
function ordenarResumen(filas, columna = 'total', sentido = 'desc', agruparPor = 'fuente') {
  const signo = sentido === 'asc' ? 1 : -1;
  const porNombre = agruparPor === 'mes'
    ? (a, b) => (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0)
    : (a, b) => COLADOR.compare(a.nombre, b.nombre);
  const comparar = columna === 'nombre' ? porNombre : (a, b) => a[columna] - b[columna];
  return [...filas].sort((a, b) => {
    const sa = a.clave === SIN_DATO;
    const sb = b.clave === SIN_DATO;
    if (sa !== sb) return sa ? 1 : -1;
    return signo * comparar(a, b) || porNombre(a, b);
  });
}

module.exports = {
  SIN_DATO, AGRUPACIONES, COLUMNAS_RESUMEN, TITULOS,
  porProducto, etiquetaCanal, etiquetaOrigen, nombreMes,
  filtrarProductos, valoresDe, totales, resumen, filaTotal, ordenarResumen
};
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `cd "$B" && npx jest tests/reporteVentasResumen.test.js`
Expected: PASS, todas las pruebas.

- [ ] **Step 5: Commit**

```bash
cd "$B" && git add src/sv/services/reporteVentasResumen.js tests/reporteVentasResumen.test.js && git commit -m "feat(sv): reglas del resumen del reporte de ventas (agrupar, ordenar, totalizar y filtrar productos)

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 2: Ventas del rango en el backend

**Files:**
- Create: `$B/src/sv/services/reporteVentas.service.js`
- Test: `$B/tests/reporteVentas.service.test.js`

**Interfaces:**
- Consumes: `sumaALaMeta(categoria)` de `src/sv/utils/categoriasMeta.js`; `sequelize` de `src/sv/models`; `cat = { areaId }` de `reportesPrenec.catalogo()`, que pasa el controlador.
- Produces:
  - `TOPE_VENTAS = 3000`;
  - `ventas(cat, { grupos = null, desde, hasta }) → Promise<{ ventas } | { demasiados: true }>`, con la forma de venta de la Task 1;
  - `enOrden(lista, ids) → ventas`.

- [ ] **Step 1: Escribir la prueba que falla**

`$B/tests/reporteVentas.service.test.js`:

```js
/** Ventas de Prenecesidad para el reporte de ventas (spec 2026-12-11). Solo lee, con SQL directo. */
jest.mock('../src/sv/models', () => ({ sequelize: { query: jest.fn() } }));

const { sequelize } = require('../src/sv/models');
const svc = require('../src/sv/services/reporteVentas.service');

const CAT = { areaId: 1, descartadosIds: [6] };
const RANGO = { desde: '2026-12-01', hasta: '2026-12-11', grupos: null };

// Cada consulta se reconoce por un pedazo de su SQL.
const VENTAS = /FROM sv_crm_ventas v\s/;
const ITEMS = /FROM sv_crm_ventas_items i\s/;

function responder({ ventas = [], items = [] } = {}) {
  sequelize.query.mockImplementation(async (sql) => {
    if (VENTAS.test(sql)) return ventas;
    if (ITEMS.test(sql)) return items;
    throw new Error(`consulta inesperada: ${sql}`);
  });
}
const llamada = (re) => sequelize.query.mock.calls.find(([sql]) => re.test(sql));

// Filas como las devuelve MySQL: los DECIMAL llegan como texto.
const FILA = (id, extra = {}) => ({
  venta_id: id, fecha: '2026-12-03', venta_asesor_id: 12,
  prosp_id: 400 + id, prosp_grupo_id: 1, prosp_lista_id: null, prosp_orden_servicio: ` ${id}00 `,
  persona_nombre: 'Cliente', persona_apellido: `${id}`,
  usr_nombre: 'Ana', usr_apellido: 'Ruiz', grupo_nombre: 'Grupo Norte',
  fuente_id: 7, fuente_nombre: 'Referido', punto_id: 2, punto_nombre: 'Punto San José',
  lista_nombre: null, gest_canal: 'llamada', ...extra
});
const ITEM = (ventaId, prodId, nombre, categoria, cantidad, precio) => ({
  vi_venta_id: ventaId, vi_prod_id: prodId, vi_cantidad: cantidad, vi_precio_unitario: precio,
  prod_nombre: nombre, prod_categoria: categoria
});

beforeEach(() => jest.resetAllMocks());

describe('reporteVentas.ventas', () => {
  test('arma cada venta con cliente, asesor, grupo, fuente, punto, canal, origen y productos', async () => {
    responder({
      ventas: [FILA(2), FILA(1, { prosp_lista_id: 30, lista_nombre: 'Base noviembre', gest_canal: 'visita_sala' })],
      items: [
        ITEM(1, 5, 'Lote', 'Lotes', 2, '1200000.00'),
        ITEM(2, 5, 'Lote', 'Lotes', 1, '1000000.00'),
        ITEM(2, 9, 'CYM básico', 'CYM', 2, '100000.00')
      ]
    });
    const comun = {
      asesor: { id: 12, nombre: 'Ana Ruiz' }, grupo: { id: 1, nombre: 'Grupo Norte' },
      fuente: { id: 7, nombre: 'Referido' }, punto: { id: 2, nombre: 'Punto San José' }
    };
    expect(await svc.ventas(CAT, RANGO)).toEqual({
      ventas: [
        {
          venta_id: 2, fecha: '2026-12-03', cliente: { prosp_id: 402, nombre: 'Cliente 2', orden: '200' }, ...comun,
          canal: 'llamada', origen: { tipo: 'asesor', lista_nombre: null },
          items: [
            { prod_id: 5, producto: 'Lote', categoria: 'Lotes', cantidad: 1, valor: 1000000, suma_meta: true },
            { prod_id: 9, producto: 'CYM básico', categoria: 'CYM', cantidad: 2, valor: 200000, suma_meta: false }
          ]
        },
        {
          venta_id: 1, fecha: '2026-12-03', cliente: { prosp_id: 401, nombre: 'Cliente 1', orden: '100' }, ...comun,
          canal: 'visita_sala', origen: { tipo: 'lista', lista_nombre: 'Base noviembre' },
          items: [{ prod_id: 5, producto: 'Lote', categoria: 'Lotes', cantidad: 2, valor: 2400000, suma_meta: true }]
        }
      ]
    });
    expect(sequelize.query).toHaveBeenCalledTimes(2);
    const [sql, opciones] = llamada(VENTAS);
    expect(sql).toMatch(/v\.venta_anulada = 0/);
    expect(sql).toMatch(/v\.venta_area_id = :areaId/);
    expect(sql).toMatch(/v\.venta_fecha BETWEEN :desde AND :hasta/);
    expect(sql).toMatch(/ORDER BY v\.venta_fecha DESC, v\.venta_id DESC/);
    expect(sql).not.toMatch(/prosp_grupo_id IN/);
    expect(opciones.replacements).toMatchObject({ areaId: 1, desde: '2026-12-01', hasta: '2026-12-11', tope: 3001 });
    expect(llamada(ITEMS)[1].replacements).toEqual({ ids: [2, 1] });
  });

  test('lo que falta va en null y los nombres vacíos se completan', async () => {
    responder({
      ventas: [FILA(3, {
        persona_nombre: null, persona_apellido: null, prosp_orden_servicio: '  ',
        usr_nombre: null, usr_apellido: null, grupo_nombre: null,
        fuente_id: null, fuente_nombre: null, punto_id: null, punto_nombre: null,
        prosp_lista_id: 31, lista_nombre: null, gest_canal: null
      })],
      items: [ITEM(3, 11, null, '   ', 1, '500000.00')]
    });
    const [v] = (await svc.ventas(CAT, RANGO)).ventas;
    expect(v).toEqual({
      venta_id: 3, fecha: '2026-12-03',
      cliente: { prosp_id: 403, nombre: null, orden: null },
      asesor: { id: 12, nombre: 'Sin nombre' }, grupo: { id: 1, nombre: 'Sin nombre' },
      fuente: null, punto: null, canal: null, origen: { tipo: 'lista', lista_nombre: null },
      items: [{ prod_id: 11, producto: 'Producto 11', categoria: null, cantidad: 1, valor: 500000, suma_meta: true }]
    });
  });

  test('suma_meta sigue la lista del presupuesto, sin importar tildes, mayúsculas ni espacios', async () => {
    responder({
      ventas: [FILA(1)],
      items: [
        ITEM(1, 1, 'A', 'CYM', 1, '1.00'), ITEM(1, 2, 'B', 'Póliza Integral', 1, '1.00'),
        ITEM(1, 3, 'C', '  poliza   INTEGRAL ', 1, '1.00'), ITEM(1, 4, 'D', 'Lotes', 1, '1.00'),
        ITEM(1, 5, 'E', null, 1, '1.00')
      ]
    });
    const [v] = (await svc.ventas(CAT, RANGO)).ventas;
    expect(v.items.map((i) => i.suma_meta)).toEqual([false, false, false, true, true]);
    expect(v.items.map((i) => i.categoria)).toEqual(['CYM', 'Póliza Integral', 'poliza   INTEGRAL', 'Lotes', null]);
  });

  test('con grupos trae solo clientes de esos grupos; con la lista vacía no consulta', async () => {
    responder();
    await svc.ventas(CAT, { ...RANGO, grupos: [1, 11] });
    const [sql, opciones] = llamada(VENTAS);
    expect(sql).toMatch(/p\.prosp_grupo_id IN \(:grupos\)/);
    expect(opciones.replacements.grupos).toEqual([1, 11]);
    sequelize.query.mockClear();
    expect(await svc.ventas(CAT, { ...RANGO, grupos: [] })).toEqual({ ventas: [] });
    expect(sequelize.query).not.toHaveBeenCalled();
  });

  test('sin ventas no busca productos', async () => {
    responder();
    expect(await svc.ventas(CAT, RANGO)).toEqual({ ventas: [] });
    expect(llamada(ITEMS)).toBeUndefined();
  });

  test('3000 ventas salen; con 3001 avisa sin buscar productos', async () => {
    expect(svc.TOPE_VENTAS).toBe(3000);
    responder({ ventas: Array.from({ length: 3000 }, (_, i) => FILA(i + 1)) });
    expect((await svc.ventas(CAT, RANGO)).ventas).toHaveLength(3000);
    sequelize.query.mockReset();
    responder({ ventas: Array.from({ length: 3001 }, (_, i) => FILA(i + 1)) });
    expect(await svc.ventas(CAT, RANGO)).toEqual({ demasiados: true });
    expect(llamada(ITEMS)).toBeUndefined();
  });
});

describe('reporteVentas.enOrden', () => {
  test('deja las ventas de los ids, en ese orden, y omite las que no están', () => {
    const lista = [{ venta_id: 1 }, { venta_id: 2 }, { venta_id: 3 }];
    expect(svc.enOrden(lista, [3, 99, '1'])).toEqual([{ venta_id: 3 }, { venta_id: 1 }]);
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `cd "$B" && npx jest tests/reporteVentas.service.test.js`
Expected: FAIL con `Cannot find module '../src/sv/services/reporteVentas.service'`.

- [ ] **Step 3: Escribir el servicio**

`$B/src/sv/services/reporteVentas.service.js`:

```js
/**
 * sv/services/reporteVentas.service.js — ventas de Prenecesidad de un rango para el reporte de
 * ventas (spec 2026-12-11): cada venta no anulada con su cliente, asesor, grupo, fuente, punto,
 * canal, origen y productos. Solo lee, con SQL directo y dos consultas para todo el rango.
 * El permiso, el rango y los grupos los revisa el controlador. La fuente, el punto, el grupo y
 * la lista son los de hoy del cliente; el asesor es a quien se le cuenta la venta.
 */
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');
const { sumaALaMeta } = require('../utils/categoriasMeta');

const TOPE_VENTAS = 3000;

const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
const nombreDe = (nombre, apellido) => [nombre, apellido].filter(Boolean).join(' ').trim();
const textoONull = (valor) => {
  const t = String(valor ?? '').trim();
  return t || null;
};

const ventasDelRango = (condiciones, replacements) => consultar(`
    SELECT v.venta_id, DATE_FORMAT(v.venta_fecha, '%Y-%m-%d') AS fecha, v.venta_asesor_id,
           p.prosp_id, p.prosp_grupo_id, p.prosp_lista_id, p.prosp_orden_servicio,
           pe.persona_nombre, pe.persona_apellido,
           u.usr_nombre, u.usr_apellido,
           g.grupo_nombre,
           f.fuente_id, f.fuente_nombre,
           pa.punto_id, pa.punto_nombre,
           l.lista_nombre,
           ge.gest_canal
      FROM sv_crm_ventas v
      JOIN sv_crm_prospectos p             ON p.prosp_id = v.venta_prosp_id
      LEFT JOIN sv_crm_personas pe         ON pe.persona_id = p.prosp_persona_id
      LEFT JOIN sv_org_usuarios u          ON u.usr_id = v.venta_asesor_id
      LEFT JOIN sv_cfg_grupos_trabajo g    ON g.grupo_id = p.prosp_grupo_id
      LEFT JOIN sv_cfg_fuentes_prospecto f ON f.fuente_id = p.prosp_fuente_id
      LEFT JOIN sv_cfg_puntos_atencion pa  ON pa.punto_id = p.prosp_punto_id
      LEFT JOIN sv_crm_listas l            ON l.lista_id = p.prosp_lista_id
      LEFT JOIN sv_crm_gestiones ge        ON ge.gest_id = v.venta_gest_id
     WHERE ${condiciones.join('\n       AND ')}
     ORDER BY v.venta_fecha DESC, v.venta_id DESC
     LIMIT :tope`, replacements);

// Productos de esas ventas, con el nombre y la categoría de hoy del producto.
const itemsDe = (ids) => consultar(`
    SELECT i.vi_venta_id, i.vi_prod_id, i.vi_cantidad, i.vi_precio_unitario,
           pr.prod_nombre, pr.prod_categoria
      FROM sv_crm_ventas_items i
      LEFT JOIN sv_cfg_productos pr ON pr.prod_id = i.vi_prod_id
     WHERE i.vi_venta_id IN (:ids)
     ORDER BY i.vi_venta_id, i.vi_id`, { ids });

// valor = cantidad × precio vendido, como el ejecutado del presupuesto.
function itemDe(x) {
  const categoria = textoONull(x.prod_categoria);
  const cantidad = Number(x.vi_cantidad);
  return {
    prod_id: Number(x.vi_prod_id),
    producto: textoONull(x.prod_nombre) || `Producto ${x.vi_prod_id}`,
    categoria,
    cantidad,
    valor: cantidad * Number(x.vi_precio_unitario),
    suma_meta: sumaALaMeta(categoria)
  };
}

const ventaDe = (x, items) => ({
  venta_id: Number(x.venta_id),
  fecha: x.fecha,
  cliente: {
    prosp_id: Number(x.prosp_id),
    nombre: nombreDe(x.persona_nombre, x.persona_apellido) || null,
    orden: textoONull(x.prosp_orden_servicio)
  },
  asesor: { id: Number(x.venta_asesor_id), nombre: nombreDe(x.usr_nombre, x.usr_apellido) || 'Sin nombre' },
  grupo: { id: Number(x.prosp_grupo_id), nombre: textoONull(x.grupo_nombre) || 'Sin nombre' },
  fuente: x.fuente_id == null ? null : { id: Number(x.fuente_id), nombre: x.fuente_nombre },
  punto: x.punto_id == null ? null : { id: Number(x.punto_id), nombre: x.punto_nombre },
  canal: textoONull(x.gest_canal),
  origen: x.prosp_lista_id
    ? { tipo: 'lista', lista_nombre: textoONull(x.lista_nombre) }
    : { tipo: 'asesor', lista_nombre: null },
  items
});

/**
 * Ventas no anuladas de Prenecesidad con venta_fecha entre desde y hasta (AAAA-MM-DD), de la
 * más reciente a la más antigua. grupos: null = toda el área; si no, solo clientes de esos
 * grupos. Con más de TOPE_VENTAS devuelve { demasiados: true }; si no, { ventas }.
 */
async function ventas(cat, { grupos = null, desde, hasta }) {
  if (grupos && !grupos.length) return { ventas: [] };
  const condiciones = ['v.venta_anulada = 0', 'v.venta_area_id = :areaId', 'v.venta_fecha BETWEEN :desde AND :hasta'];
  if (grupos) condiciones.push('p.prosp_grupo_id IN (:grupos)');
  const filas = await ventasDelRango(condiciones, { areaId: cat.areaId, desde, hasta, grupos, tope: TOPE_VENTAS + 1 });
  if (filas.length > TOPE_VENTAS) return { demasiados: true };
  if (!filas.length) return { ventas: [] };

  const porVenta = new Map();
  for (const x of await itemsDe(filas.map((f) => Number(f.venta_id)))) {
    const id = Number(x.vi_venta_id);
    if (!porVenta.has(id)) porVenta.set(id, []);
    porVenta.get(id).push(itemDe(x));
  }
  return { ventas: filas.map((f) => ventaDe(f, porVenta.get(Number(f.venta_id)) || [])) };
}

/** Las ventas de ids, en ese orden; un id que no está en la lista se omite. */
function enOrden(lista, ids) {
  const porId = new Map(lista.map((v) => [v.venta_id, v]));
  return ids.map((id) => porId.get(Number(id))).filter(Boolean);
}

module.exports = { TOPE_VENTAS, ventas, enOrden };
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `cd "$B" && npx jest tests/reporteVentas.service.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd "$B" && git add src/sv/services/reporteVentas.service.js tests/reporteVentas.service.test.js && git commit -m "feat(sv): ventas de Prenecesidad de un rango con sus productos y lo que suma a la meta

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 3: Libro de Excel del reporte de ventas

**Files:**
- Create: `$B/src/sv/services/reporteVentasExcel.service.js`
- Test: `$B/tests/reporteVentasExcel.service.test.js`

**Interfaces:**
- Consumes: de la Task 1, `TITULOS`, `porProducto`, `etiquetaCanal`, `etiquetaOrigen`, `valoresDe`, `totales`, `resumen`, `filaTotal` y `ordenarResumen`.
- Produces: `escribir({ desde, hasta, ventas, agruparPor, orden: { columna, sentido }, filtrosTexto = [], generado }) → Promise<Buffer>`.
  - `ventas` llegan ya filtradas (con el filtro de productos aplicado) y en el orden del detalle.
  - `generado` es `'AAAA-MM-DD HH:mm:ss'` de Colombia; si no llega, es la hora actual.

- [ ] **Step 1: Escribir la prueba que falla**

`$B/tests/reporteVentasExcel.service.test.js`:

```js
/** Libro del reporte de ventas de Prenecesidad (spec 2026-12-11): hojas Resumen y Detalle. */
const ExcelJS = require('exceljs');
const { escribir } = require('../src/sv/services/reporteVentasExcel.service');

const ITEM = (prod_id, producto, categoria, cantidad, valor, suma_meta = true) => ({ prod_id, producto, categoria, cantidad, valor, suma_meta });
const V = (id, extra = {}) => ({
  venta_id: id, fecha: '2026-12-03',
  cliente: { prosp_id: 400 + id, nombre: `Cliente ${id}`, orden: `${id}00` },
  asesor: { id: 12, nombre: 'Ana Ruiz' }, grupo: { id: 1, nombre: 'Grupo Norte' },
  fuente: { id: 7, nombre: 'Referido' }, punto: { id: 2, nombre: 'Punto San José' },
  canal: 'llamada', origen: { tipo: 'asesor', lista_nombre: null },
  items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000)], ...extra
});
const VENTAS = [
  V(1, { items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000), ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)] }),
  V(2, {
    fecha: '2026-11-20', fuente: null, punto: null, asesor: { id: 13, nombre: 'Beto Paz' }, canal: 'visita_sala',
    items: [ITEM(5, 'Lote', 'Lotes', 2, 2400000)]
  }),
  V(3, {
    fuente: { id: 8, nombre: 'Telemercadeo' }, origen: { tipo: 'lista', lista_nombre: 'Base noviembre' },
    items: [ITEM(11, 'Cofre', null, 1, 500000)]
  })
];

async function libro(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb;
}
// Valores de las celdas A..(n) de una fila; una celda vacía da null.
const fila = (ws, n, columnas) => Array.from({ length: columnas }, (_, i) => ws.getCell(n, i + 1).value ?? null);
const dia = (a, m, d) => new Date(Date.UTC(a, m - 1, d));

describe('reporteVentasExcel.escribir', () => {
  test('Resumen: encabezado, grupos en el orden pedido y la fila Total después de una vacía', async () => {
    const wb = await libro(await escribir({
      desde: '2026-11-01', hasta: '2026-12-11', ventas: VENTAS, agruparPor: 'fuente',
      orden: { columna: 'total', sentido: 'desc' }, filtrosTexto: ['Canal: Llamada', 'Origen: De una lista'],
      generado: '2026-12-11 09:30:12'
    }));
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Resumen', 'Detalle']);
    const ws = wb.getWorksheet('Resumen');
    expect(ws.getCell('A1').value).toBe('Ventas de Prenecesidad — del 01/11/2026 al 11/12/2026');
    expect(ws.getCell('A2').value).toBe('3 ventas · Total $4.100.000 · generado 11/12/2026 09:30');
    expect(ws.getCell('A3').value).toBe('Filtros: Canal: Llamada · Origen: De una lista');
    expect(fila(ws, 4, 6)).toEqual(['Fuente', 'Ventas', 'Suma a la meta', 'No suma a la meta', 'Total', '% del total']);
    expect(ws.autoFilter).toBe('A4:F4');
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 4 });
    expect(fila(ws, 5, 6)).toEqual(['Referido', 1, 1000000, 200000, 1200000, 29]);
    expect(fila(ws, 6, 6)).toEqual(['Telemercadeo', 1, 500000, 0, 500000, 12]);
    expect(fila(ws, 7, 6)).toEqual(['Sin fuente', 1, 2400000, 0, 2400000, 59]);
    expect(fila(ws, 8, 6)).toEqual([null, null, null, null, null, null]);
    expect(fila(ws, 9, 6)).toEqual(['Total', 3, 3900000, 200000, 4100000, 100]);
    expect(ws.getCell('A9').font.bold).toBe(true);
    expect(['C5', 'D5', 'E5', 'E9'].map((c) => ws.getCell(c).numFmt)).toEqual(['#,##0', '#,##0', '#,##0', '#,##0']);
  });

  test('Detalle: una fila por venta en el orden recibido, con fecha de Excel y pesos', async () => {
    const wb = await libro(await escribir({
      desde: '2026-11-01', hasta: '2026-12-11', ventas: VENTAS, agruparPor: 'fuente',
      orden: { columna: 'total', sentido: 'desc' }, filtrosTexto: [], generado: '2026-12-11 09:30:12'
    }));
    const ws = wb.getWorksheet('Detalle');
    expect(ws.getCell('A1').value).toBe('Ventas de Prenecesidad — del 01/11/2026 al 11/12/2026');
    expect(ws.getCell('A2').value).toBe('3 ventas · Total $4.100.000 · generado 11/12/2026 09:30');
    expect(ws.getCell('A3').value).toBe('Filtros: ninguno');
    expect(fila(ws, 4, 14)).toEqual([
      'Fecha', 'Cliente', 'N.º de orden', 'Asesor', 'Grupo', 'Fuente', 'Punto', 'Canal', 'Origen', 'Lista',
      'Productos', 'Suma a la meta', 'No suma a la meta', 'Total'
    ]);
    expect(ws.autoFilter).toBe('A4:N4');
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 4 });
    expect(fila(ws, 5, 14)).toEqual([
      dia(2026, 12, 3), 'Cliente 1', '100', 'Ana Ruiz', 'Grupo Norte', 'Referido', 'Punto San José', 'Llamada',
      'Creado por el asesor', null, 'Lote ×1, CYM básico ×2', 1000000, 200000, 1200000
    ]);
    expect(fila(ws, 6, 14)).toEqual([
      dia(2026, 11, 20), 'Cliente 2', '200', 'Beto Paz', 'Grupo Norte', null, null, 'Visita en sala',
      'Creado por el asesor', null, 'Lote ×2', 2400000, 0, 2400000
    ]);
    expect(fila(ws, 7, 14)).toEqual([
      dia(2026, 12, 3), 'Cliente 3', '300', 'Ana Ruiz', 'Grupo Norte', 'Telemercadeo', 'Punto San José', 'Llamada',
      'De una lista', 'Base noviembre', 'Cofre ×1', 500000, 0, 500000
    ]);
    expect(ws.getCell('A5').numFmt).toBe('dd/mm/yyyy');
    expect(['L5', 'M5', 'N5'].map((c) => ws.getCell(c).numFmt)).toEqual(['#,##0', '#,##0', '#,##0']);
  });

  test('por categoría cuenta unidades y respeta el orden por nombre; una venta en singular', async () => {
    const wb = await libro(await escribir({
      desde: '2026-12-03', hasta: '2026-12-03', ventas: [VENTAS[0]], agruparPor: 'categoria',
      orden: { columna: 'nombre', sentido: 'asc' }, filtrosTexto: [], generado: '2026-12-03 08:05:00'
    }));
    const ws = wb.getWorksheet('Resumen');
    expect(ws.getCell('A1').value).toBe('Ventas de Prenecesidad — del 03/12/2026 al 03/12/2026');
    expect(ws.getCell('A2').value).toBe('1 venta · Total $1.200.000 · generado 03/12/2026 08:05');
    expect(fila(ws, 4, 2)).toEqual(['Categoría', 'Unidades']);
    expect(fila(ws, 5, 6)).toEqual(['CYM', 2, 0, 200000, 200000, 17]);
    expect(fila(ws, 6, 6)).toEqual(['Lotes', 1, 1000000, 0, 1000000, 83]);
    expect(fila(ws, 8, 6)).toEqual(['Total', 3, 1000000, 200000, 1200000, 100]);
  });

  test('sin ventas y sin generado: hora actual de Colombia y Total sin porcentaje', async () => {
    const wb = await libro(await escribir({
      desde: '2026-12-01', hasta: '2026-12-01', ventas: [], agruparPor: 'fuente', orden: { columna: 'total', sentido: 'desc' }
    }));
    const ws = wb.getWorksheet('Resumen');
    expect(ws.getCell('A2').value).toMatch(/^0 ventas · Total \$0 · generado \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    expect(ws.getCell('A3').value).toBe('Filtros: ninguno');
    expect(fila(ws, 6, 6)).toEqual(['Total', 0, 0, 0, 0, null]);
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `cd "$B" && npx jest tests/reporteVentasExcel.service.test.js`
Expected: FAIL con `Cannot find module '../src/sv/services/reporteVentasExcel.service'`.

- [ ] **Step 3: Escribir el servicio del libro**

`$B/src/sv/services/reporteVentasExcel.service.js`:

```js
/**
 * sv/services/reporteVentasExcel.service.js — libro del reporte de ventas de Prenecesidad
 * (spec 2026-12-11), con las hojas Resumen y Detalle. Recibe las ventas ya filtradas (con el
 * filtro de productos aplicado) y en el orden del detalle de la pantalla; arma el resumen con
 * las reglas de reporteVentasResumen. No toca la base de datos.
 */
const ExcelJS = require('exceljs');
const r = require('./reporteVentasResumen');

const FILA_ENCABEZADO = 4;
const PESOS = '#,##0';
const AHORA_BOGOTA = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

// 'AAAA-MM-DD…' → 'DD/MM/AAAA'; 'AAAA-MM-DD HH:mm:ss' → 'DD/MM/AAAA HH:mm'.
function dia(iso) {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}
const fechaHora = (iso) => `${dia(iso)} ${iso.slice(11, 16)}`;
// 4100000 → '$4.100.000'.
const pesos = (n) => `$${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
// 'AAAA-MM-DD' → ese día a medianoche UTC: ExcelJS lo guarda como fecha sin correrla de zona.
const fechaExcel = (iso) => new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))));

// Una celda vacía va como null.
const COLUMNAS_DETALLE = [
  { titulo: 'Fecha',             ancho: 12, valor: (v) => fechaExcel(v.fecha), formato: 'dd/mm/yyyy' },
  { titulo: 'Cliente',           ancho: 30, valor: (v) => v.cliente.nombre },
  { titulo: 'N.º de orden',      ancho: 14, valor: (v) => v.cliente.orden },
  { titulo: 'Asesor',            ancho: 24, valor: (v) => v.asesor.nombre },
  { titulo: 'Grupo',             ancho: 20, valor: (v) => v.grupo.nombre },
  { titulo: 'Fuente',            ancho: 20, valor: (v) => v.fuente?.nombre || null },
  { titulo: 'Punto',             ancho: 22, valor: (v) => v.punto?.nombre || null },
  { titulo: 'Canal',             ancho: 14, valor: (v) => (v.canal ? r.etiquetaCanal(v.canal) : null) },
  { titulo: 'Origen',            ancho: 20, valor: (v) => r.etiquetaOrigen(v.origen.tipo) || null },
  { titulo: 'Lista',             ancho: 24, valor: (v) => v.origen.lista_nombre },
  { titulo: 'Productos',         ancho: 40, valor: (v) => v.items.map((i) => `${i.producto} ×${i.cantidad}`).join(', ') },
  { titulo: 'Suma a la meta',    ancho: 16, valor: (v) => r.valoresDe(v.items).meta, formato: PESOS },
  { titulo: 'No suma a la meta', ancho: 18, valor: (v) => r.valoresDe(v.items).fuera_meta, formato: PESOS },
  { titulo: 'Total',             ancho: 16, valor: (v) => r.valoresDe(v.items).total, formato: PESOS }
];

const columnasResumen = (agruparPor) => [
  { titulo: r.TITULOS[agruparPor],                              ancho: 30, valor: (f) => f.nombre },
  { titulo: r.porProducto(agruparPor) ? 'Unidades' : 'Ventas',  ancho: 10, valor: (f) => f.cantidad },
  { titulo: 'Suma a la meta',                                   ancho: 16, valor: (f) => f.meta, formato: PESOS },
  { titulo: 'No suma a la meta',                                ancho: 18, valor: (f) => f.fuera_meta, formato: PESOS },
  { titulo: 'Total',                                            ancho: 16, valor: (f) => f.total, formato: PESOS },
  { titulo: '% del total',                                      ancho: 11, valor: (f) => f.porcentaje }
];

// Filas 1 a 3, iguales en las dos hojas.
function encabezar(ws, { desde, hasta, ventas, filtrosTexto, generado }) {
  const t = r.totales(ventas);
  ws.getCell('A1').value = `Ventas de Prenecesidad — del ${dia(desde)} al ${dia(hasta)}`;
  ws.getCell('A1').font = { bold: true, size: 14 };
  ws.getCell('A2').value = `${t.ventas} ${t.ventas === 1 ? 'venta' : 'ventas'} · Total ${pesos(t.total)} · generado ${fechaHora(generado)}`;
  ws.getCell('A3').value = `Filtros: ${filtrosTexto.length ? filtrosTexto.join(' · ') : 'ninguno'}`;
}

// Fila 4: títulos en negrita, anchos y filtro automático.
function titulos(ws, columnas) {
  columnas.forEach((c, i) => {
    const celda = ws.getCell(FILA_ENCABEZADO, i + 1);
    celda.value = c.titulo;
    celda.font = { bold: true };
    ws.getColumn(i + 1).width = c.ancho;
  });
  const ultima = ws.getColumn(columnas.length).letter;
  ws.autoFilter = `A${FILA_ENCABEZADO}:${ultima}${FILA_ENCABEZADO}`;
}

function escribirFila(ws, n, columnas, dato) {
  columnas.forEach((c, i) => {
    const celda = ws.getCell(n, i + 1);
    celda.value = c.valor(dato);
    if (c.formato) celda.numFmt = c.formato;
  });
}

const hoja = (wb, nombre) => wb.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: FILA_ENCABEZADO }] });

function hojaResumen(wb, datos) {
  const { ventas, agruparPor, orden } = datos;
  const ws = hoja(wb, 'Resumen');
  encabezar(ws, datos);
  const columnas = columnasResumen(agruparPor);
  titulos(ws, columnas);
  const filas = r.ordenarResumen(r.resumen(ventas, agruparPor), orden.columna, orden.sentido, agruparPor);
  filas.forEach((f, k) => escribirFila(ws, FILA_ENCABEZADO + 1 + k, columnas, f));
  // La fila Total va después de una fila vacía, para que el filtro automático no la mezcle con los grupos.
  const n = FILA_ENCABEZADO + filas.length + 2;
  escribirFila(ws, n, columnas, r.filaTotal(ventas, agruparPor));
  ws.getRow(n).font = { bold: true };
}

function hojaDetalle(wb, datos) {
  const ws = hoja(wb, 'Detalle');
  encabezar(ws, datos);
  titulos(ws, COLUMNAS_DETALLE);
  datos.ventas.forEach((v, k) => escribirFila(ws, FILA_ENCABEZADO + 1 + k, COLUMNAS_DETALLE, v));
}

/**
 * Libro con las hojas Resumen y Detalle. ventas: ya filtradas y en el orden del detalle.
 * orden: { columna, sentido } del resumen. filtrosTexto: textos para la fila 3.
 * generado: 'AAAA-MM-DD HH:mm:ss' de Colombia.
 */
async function escribir({
  desde, hasta, ventas, agruparPor, orden, filtrosTexto = [], generado = AHORA_BOGOTA.format(new Date())
}) {
  const wb = new ExcelJS.Workbook();
  const datos = { desde, hasta, ventas, agruparPor, orden, filtrosTexto, generado };
  hojaResumen(wb, datos);
  hojaDetalle(wb, datos);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

module.exports = { escribir };
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `cd "$B" && npx jest tests/reporteVentasExcel.service.test.js`
Expected: PASS.

Si la celda de fecha no vuelve como `Date` al leer el libro, no cambiar la prueba para que lea un número. Revisar que `numFmt` sea `'dd/mm/yyyy'` y que el valor escrito sea un `Date`: ExcelJS devuelve `Date` en las celdas con formato de fecha.

- [ ] **Step 5: Commit**

```bash
cd "$B" && git add src/sv/services/reporteVentasExcel.service.js tests/reporteVentasExcel.service.test.js && git commit -m "feat(sv): Excel del reporte de ventas con hojas Resumen y Detalle

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 4: Rutas, validación y controlador del reporte de ventas

**Files:**
- Modify: `$B/src/sv/controllers/reportesPrenec.controller.js`
- Modify: `$B/src/sv/routes/reportes.routes.js`
- Modify: `$B/src/sv/validations/crm.validation.js`
- Test: `$B/tests/reporteVentas.routes.test.js`

**Interfaces:**
- Consumes:
  - `reporteVentas.ventas`, `reporteVentas.enOrden` y `reporteVentas.TOPE_VENTAS` (Task 2);
  - `filtrarProductos`, `AGRUPACIONES` y `COLUMNAS_RESUMEN` (Task 1);
  - `reporteVentasExcel.escribir` (Task 3);
  - `preparar`, `registrar`, `invalido` y `XLSX` que ya existen en el controlador.
- Produces:
  - `GET /api/sv/reportes/prenec/ventas?desde&hasta` → `ok({ desde, hasta, total, ventas })`;
  - `POST /api/sv/reportes/prenec/ventas/excel` → `.xlsx`.
  - GenFlow los usa en la Task 5.

- [ ] **Step 1: Escribir la prueba que falla**

`$B/tests/reporteVentas.routes.test.js`:

```js
/** Rutas del reporte de ventas de Prenecesidad (spec 2026-12-11). */
jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));
jest.mock('../src/sv/models', () => ({ SvUsuario: { findAll: jest.fn() }, SvGrupo: { findByPk: jest.fn() } }));
jest.mock('../src/sv/services/reportesPrenec.service', () => ({
  catalogo: jest.fn(), nuevos: jest.fn(), descartados: jest.fn(), resumenGestiones: jest.fn()
}));
jest.mock('../src/sv/services/reporteVentas.service', () => ({
  ...jest.requireActual('../src/sv/services/reporteVentas.service'),
  ventas: jest.fn()
}));
jest.mock('../src/sv/services/reporteVentasExcel.service', () => ({ escribir: jest.fn() }));

const express = require('express');
const request = require('supertest');
const logger = require('../src/utils/logger');
const prenec = require('../src/sv/services/reportesPrenec.service');
const svc = require('../src/sv/services/reporteVentas.service');
const excel = require('../src/sv/services/reporteVentasExcel.service');
const { svAreaGuard } = require('../src/sv/middleware/svAreaGuard');
const { capturarAsync } = require('../src/sv/utils/capturarAsync');
const { svErrorHandler } = require('../src/sv/middleware/svErrorHandler');
const { escuchar, cerrarTodos } = require('./helpers/servidorLocal');

// Prenecesidad es el área 1 (grupos 1 y 11); Empresariales, la 2.
const CAT = { areaId: 1, descartadosIds: [6] };
const usuario = (rol_codigo, extra = {}) => ({
  usr_id: 7, usr_area_id: 1, usr_grupo_id: 1, rol: { rol_codigo }, gruposExtra: [], areasExtra: [], ...extra
});
const ASESOR     = usuario('ASESOR');
const SUPERVISOR = usuario('SUPERVISOR', { gruposExtra: [{ grupo_id: 11 }] });
const ADMIN      = usuario('ADMIN_AREA');
const ADMIN_OTRA = usuario('ADMIN_AREA', { usr_area_id: 2, usr_grupo_id: 2 });

async function cliente(user) {
  const r = express.Router();
  r.use('/reportes', svAreaGuard, require('../src/sv/routes/reportes.routes'));
  capturarAsync(r);
  r.use(svErrorHandler);
  const a = express();
  a.use(express.json());
  a.use((req, res, next) => { req.user = user; next(); });
  a.use('/api/sv', r);
  return request(await escuchar(a));
}
// El Excel llega como bytes; los errores, como JSON dentro de esos bytes.
const binario = (res, cb) => {
  const partes = [];
  res.on('data', (c) => partes.push(c));
  res.on('end', () => cb(null, Buffer.concat(partes)));
};
const json = (r) => JSON.parse(r.body.toString());
const RANGO = 'desde=2026-12-01&hasta=2026-12-11';
const pedirVentas = async (user, query = RANGO) => (await cliente(user)).get(`/api/sv/reportes/prenec/ventas?${query}`);
const pedirExcel = async (user, body) => (await cliente(user))
  .post('/api/sv/reportes/prenec/ventas/excel').send(body).buffer(true).parse(binario);

const ITEM = (prod_id, categoria, valor, suma_meta = true) => ({ prod_id, producto: `P${prod_id}`, categoria, cantidad: 1, valor, suma_meta });
const VENTA = (id, items) => ({ venta_id: id, fecha: '2026-12-03', items });
const VENTAS = [
  VENTA(1, [ITEM(5, 'Lotes', 1000000), ITEM(9, 'CYM', 200000, false)]),
  VENTA(2, [ITEM(5, 'Lotes', 2400000)]),
  VENTA(3, [ITEM(11, null, 500000)])
];
const BODY = { desde: '2026-12-01', hasta: '2026-12-11', ids: [3, 1] };

beforeEach(() => {
  jest.resetAllMocks();
  prenec.catalogo.mockResolvedValue(CAT);
  svc.ventas.mockResolvedValue({ ventas: VENTAS });
  excel.escribir.mockResolvedValue(Buffer.from('libro'));
});
afterEach(cerrarTodos);

describe('GET /reportes/prenec/ventas', () => {
  test.each([
    ['ASESOR', ASESOR, 'Solo jefes y supervisores ven los reportes'],
    ['ADMIN_AREA de otra área', ADMIN_OTRA, 'Fuera de tu área']
  ])('%s → 403 sin consultar', async (_n, user, mensaje) => {
    const r = await pedirVentas(user);
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ success: false, error: 'FORBIDDEN', message: mensaje });
    expect(svc.ventas).not.toHaveBeenCalled();
  });

  test.each([
    ['ADMIN_AREA, toda el área', ADMIN, null],
    ['SUPERVISOR, solo sus grupos', SUPERVISOR, [1, 11]]
  ])('%s → 200', async (_n, user, grupos) => {
    const r = await pedirVentas(user);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ success: true, data: { desde: '2026-12-01', hasta: '2026-12-11', total: 3, ventas: VENTAS } });
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos, desde: '2026-12-01', hasta: '2026-12-11' });
    expect(logger.info).toHaveBeenCalledWith('[REPORTE_PRENEC] tipo=ventas usr_id=7 desde=2026-12-01 hasta=2026-12-11 total=3');
  });

  test('un rango de 367 días responde 422 y uno de 366 se acepta', async () => {
    const largo = await pedirVentas(ADMIN, 'desde=2025-12-10&hasta=2026-12-11');
    expect(largo.status).toBe(422);
    expect(largo.body).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'El rango no puede pasar de 366 días' });
    expect(svc.ventas).not.toHaveBeenCalled();
    expect((await pedirVentas(ADMIN, 'desde=2025-12-11&hasta=2026-12-11')).status).toBe(200);
  });

  test('Desde mayor que Hasta responde 422', async () => {
    const r = await pedirVentas(ADMIN, 'desde=2026-12-11&hasta=2026-12-10');
    expect(r.status).toBe(422);
    expect(r.body.message).toBe('La fecha Desde no puede ser mayor que Hasta');
  });

  test('con más de 3000 ventas responde 422', async () => {
    svc.ventas.mockResolvedValue({ demasiados: true });
    const r = await pedirVentas(ADMIN);
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'Hay más de 3000 ventas en el rango; acórtalo' });
  });
});

describe('POST /reportes/prenec/ventas/excel', () => {
  test('escribe las ventas de los ids en ese orden, con el filtro de productos, y las descarga', async () => {
    const r = await pedirExcel(ADMIN, {
      ...BODY, ids: [3, 99, 1, 2], agrupar_por: 'canal', orden_resumen: { columna: 'nombre', sentido: 'asc' },
      productos: { categoria: 'Lotes', prod_id: null }, filtros_texto: ['Categoría: Lotes']
    });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(r.headers['content-disposition']).toBe('attachment; filename="ventas-prenec-2026-12-01-a-2026-12-11.xlsx"');
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.toString()).toBe('libro');
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: null, desde: '2026-12-01', hasta: '2026-12-11' });
    expect(excel.escribir).toHaveBeenCalledWith({
      desde: '2026-12-01', hasta: '2026-12-11',
      ventas: [VENTA(1, [ITEM(5, 'Lotes', 1000000)]), VENTA(2, [ITEM(5, 'Lotes', 2400000)])],
      agruparPor: 'canal', orden: { columna: 'nombre', sentido: 'asc' }, filtrosTexto: ['Categoría: Lotes']
    });
    expect(logger.info).toHaveBeenCalledWith('[REPORTE_PRENEC] tipo=ventas_excel usr_id=7 desde=2026-12-01 hasta=2026-12-11 total=2');
  });

  test('sin agrupación, orden, productos ni textos usa los de por omisión', async () => {
    await pedirExcel(ADMIN, BODY);
    expect(excel.escribir).toHaveBeenCalledWith({
      desde: '2026-12-01', hasta: '2026-12-11', ventas: [VENTAS[2], VENTAS[0]],
      agruparPor: 'fuente', orden: { columna: 'total', sentido: 'desc' }, filtrosTexto: []
    });
  });

  test('Sin categoría deja los productos sin categoría', async () => {
    await pedirExcel(ADMIN, { ...BODY, ids: [1, 2, 3], productos: { categoria: 'sin_dato', prod_id: null } });
    expect(excel.escribir.mock.calls[0][0].ventas).toEqual([VENTAS[2]]);
  });

  test('el SUPERVISOR descarga solo con sus grupos', async () => {
    await pedirExcel(SUPERVISOR, BODY);
    expect(svc.ventas).toHaveBeenCalledWith(CAT, { grupos: [1, 11], desde: '2026-12-01', hasta: '2026-12-11' });
  });

  test('si no queda ninguna venta responde 422 sin escribir el libro', async () => {
    const r = await pedirExcel(ADMIN, { ...BODY, ids: [99], productos: { categoria: null, prod_id: 77 } });
    expect(r.status).toBe(422);
    expect(json(r)).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'No hay ventas para descargar' });
    expect(excel.escribir).not.toHaveBeenCalled();
  });

  test.each([
    ['ids vacío', { ...BODY, ids: [] }],
    ['más de 3000 ids', { ...BODY, ids: Array.from({ length: 3001 }, (_, i) => i + 1) }],
    ['un id que no es entero', { ...BODY, ids: ['x'] }],
    ['ids repetidos', { ...BODY, ids: [1, 1] }],
    ['sin ids', { desde: BODY.desde, hasta: BODY.hasta }],
    ['sin desde', { hasta: BODY.hasta, ids: [1] }],
    ['agrupación desconocida', { ...BODY, agrupar_por: 'sede' }],
    ['columna desconocida', { ...BODY, orden_resumen: { columna: 'porcentaje', sentido: 'asc' } }],
    ['sentido desconocido', { ...BODY, orden_resumen: { columna: 'total', sentido: 'arriba' } }],
    ['categoría vacía', { ...BODY, productos: { categoria: '', prod_id: null } }],
    ['producto que no es entero', { ...BODY, productos: { categoria: null, prod_id: 'x' } }],
    ['más de 10 textos', { ...BODY, filtros_texto: Array.from({ length: 11 }, (_, i) => `F${i}`) }],
    ['un texto de más de 120 caracteres', { ...BODY, filtros_texto: ['x'.repeat(121)] }]
  ])('%s → 422 sin consultar', async (_n, body) => {
    const r = await pedirExcel(ADMIN, body);
    expect(r.status).toBe(422);
    expect(json(r).error).toBe('VALIDATION_ERROR');
    expect(svc.ventas).not.toHaveBeenCalled();
  });

  test('3000 ids se aceptan (el mismo tope del servicio)', async () => {
    expect(svc.TOPE_VENTAS).toBe(3000);
    const r = await pedirExcel(ADMIN, { ...BODY, ids: Array.from({ length: 3000 }, (_, i) => i + 1) });
    expect(r.status).toBe(200);
  });

  test('ASESOR → 403', async () => {
    const r = await pedirExcel(ASESOR, BODY);
    expect(r.status).toBe(403);
    expect(json(r).message).toBe('Solo jefes y supervisores ven los reportes');
  });

  test('un rango de 367 días responde 422', async () => {
    const r = await pedirExcel(ADMIN, { ...BODY, desde: '2025-12-10' });
    expect(r.status).toBe(422);
    expect(json(r).message).toBe('El rango no puede pasar de 366 días');
  });

  test('con más de 3000 ventas responde 422 sin escribir el libro', async () => {
    svc.ventas.mockResolvedValue({ demasiados: true });
    const r = await pedirExcel(ADMIN, BODY);
    expect(r.status).toBe(422);
    expect(json(r).message).toBe('Hay más de 3000 ventas en el rango; acórtalo');
    expect(excel.escribir).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `cd "$B" && npx jest tests/reporteVentas.routes.test.js`
Expected: FAIL. Las rutas no existen: responden 404 en lugar de 200, 403 o 422.

- [ ] **Step 3: Agregar los esquemas de validación**

En `$B/src/sv/validations/crm.validation.js`, debajo de `const ventas = require('./ventas.validation');` (línea 12), agregar:

```js
const { AGRUPACIONES, COLUMNAS_RESUMEN } = require('../services/reporteVentasResumen');
```

Dentro de `const reportes = { … }`, después de `prenecSalasExcel` (agregar la coma que falte), agregar:

```js
  // Ventas (spec 2026-12-11). El rango se completa y se revisa en el controlador.
  prenecVentas: Joi.object({
    desde: diaISO,
    hasta: diaISO
  }),
  // Excel de lo que se ve: ids en el orden del detalle (hasta TOPE_VENTAS = 3000 de
  // reporteVentas.service), agrupación y orden del resumen, filtro de productos y textos.
  prenecVentasExcel: Joi.object({
    desde: diaISO.required(),
    hasta: diaISO.required(),
    ids: Joi.array().items(Joi.number().integer().min(1)).min(1).max(3000).unique().required(),
    agrupar_por: Joi.string().valid(...AGRUPACIONES).default('fuente'),
    orden_resumen: Joi.object({
      columna: Joi.string().valid(...COLUMNAS_RESUMEN).required(),
      sentido: Joi.string().valid('asc', 'desc').required()
    }).default({ columna: 'total', sentido: 'desc' }),
    productos: Joi.object({
      categoria: Joi.string().max(50).allow(null).default(null),
      prod_id: Joi.number().integer().min(1).allow(null).default(null)
    }).default({ categoria: null, prod_id: null }),
    filtros_texto: Joi.array().items(Joi.string().max(120)).max(10).default([])
  })
```

- [ ] **Step 4: Agregar las rutas**

En `$B/src/sv/routes/reportes.routes.js`, antes de `module.exports = router;`:

```js
// Ventas (spec 2026-12-11)
router.get('/prenec/ventas',        validate(v.reportes.prenecVentas, 'query'),     prenec.ventas);
router.post('/prenec/ventas/excel', validate(v.reportes.prenecVentasExcel, 'body'), prenec.ventasExcel);
```

- [ ] **Step 5: Agregar los manejadores al controlador**

En `$B/src/sv/controllers/reportesPrenec.controller.js`:

1. Al final del comentario de cabecera (después de la línea "…Su rango llega hasta 92 días."), agregar:

```js
 * Ventas (spec 2026-12-11): las ventas de los clientes que el usuario ve (sus grupos, o toda
 * el área), con rango hasta 366 días.
```

2. Debajo de `const reporteSalasExcel = require('../services/reporteSalasExcel.service');` agregar:

```js
const reporteVentas = require('../services/reporteVentas.service');
const reporteVentasExcel = require('../services/reporteVentasExcel.service');
const { filtrarProductos } = require('../services/reporteVentasResumen');
```

3. Debajo de `const DEMASIADOS = …;` agregar:

```js
const DEMASIADAS_VENTAS = `Hay más de ${reporteVentas.TOPE_VENTAS} ventas en el rango; acórtalo`;
```

4. Antes de `module.exports`, agregar:

```js
async function ventas(req, res, next) {
  try {
    const p = await preparar(req, res);
    if (!p) return;
    const r = await reporteVentas.ventas(p.cat, { grupos: p.grupos, desde: p.desde, hasta: p.hasta });
    if (r.demasiados) return invalido(res, DEMASIADAS_VENTAS);
    registrar('ventas', req, p, r.ventas.length);
    return ok(res, { desde: p.desde, hasta: p.hasta, total: r.ventas.length, ventas: r.ventas });
  } catch (e) {
    return next(e);
  }
}

// El Excel vuelve a leer las ventas del rango, deja las de los ids en el orden de la pantalla y
// aplica el filtro de productos, que cambia los valores. El resumen lo arma el libro.
async function ventasExcel(req, res, next) {
  try {
    const p = await preparar(req, res, { fuente: req.body });
    if (!p) return;
    const r = await reporteVentas.ventas(p.cat, { grupos: p.grupos, desde: p.desde, hasta: p.hasta });
    if (r.demasiados) return invalido(res, DEMASIADAS_VENTAS);
    const { ids, agrupar_por: agruparPor, orden_resumen: orden, productos, filtros_texto: filtrosTexto } = req.body;
    const lista = filtrarProductos(reporteVentas.enOrden(r.ventas, ids), productos);
    if (!lista.length) return invalido(res, 'No hay ventas para descargar');
    const buffer = await reporteVentasExcel.escribir({
      desde: p.desde, hasta: p.hasta, ventas: lista, agruparPor, orden, filtrosTexto
    });
    registrar('ventas_excel', req, p, lista.length);
    res.set({
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="ventas-prenec-${p.desde}-a-${p.hasta}.xlsx"`,
      'Content-Length': buffer.length,
      'Cache-Control': 'no-store'
    });
    return res.send(buffer);
  } catch (e) {
    return next(e);
  }
}
```

5. Cambiar la línea de exportación a:

```js
module.exports = { nuevos, descartados, salas, salasExcel, ventas, ventasExcel };
```

- [ ] **Step 6: Correr la prueba y ver que pasa**

Run: `cd "$B" && npx jest tests/reporteVentas.routes.test.js tests/reporteSalas.routes.test.js`
Expected: PASS las dos. Las rutas de salas no cambian.

- [ ] **Step 7: Correr toda la suite del backend**

Run: `cd "$B" && npx jest 2>&1 | tail -15`
Expected: solo fallan las suites de base de Global Constraints. Si falla otra, revisarla antes de seguir.

- [ ] **Step 8: Commit**

```bash
cd "$B" && git add src/sv/controllers/reportesPrenec.controller.js src/sv/routes/reportes.routes.js src/sv/validations/crm.validation.js tests/reporteVentas.routes.test.js && git commit -m "feat(sv): rutas del reporte de ventas de Prenecesidad y su descarga en Excel

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 5: Reglas del reporte de ventas en GenFlow y su API

**Files:**
- Create: `$F/src/utils/reporteVentas.js`
- Test: `$F/src/utils/__tests__/reporteVentas.spec.js`
- Modify: `$F/src/api/reportesApi.js` (líneas 24-28)
- Test: `$F/src/api/__tests__/reportesApi.spec.js`

**Interfaces:**
- Consumes: la respuesta de `GET /reportes/prenec/ventas` (Task 4) y la forma de venta de la Task 1.
- Produces (ES modules):
  - Constantes: `TODAS = 'todas'`, `SIN_DATO = 'sin_dato'`, `AGRUPACIONES` (`[{ value, label }]`, 9), `FILTROS` (`[{ id, label }]`, 8, en orden), `COLUMNAS_DETALLE` (`[{ id, label, valor, comparar, ordenable? }]`).
  - Etiquetas: `porProducto(a)`, `etiquetaCanal(c)`, `etiquetaOrigen(t)`, `nombreMes(k)`, `textoProductos(items)`.
  - Las mismas reglas de la Task 1: `filtrarProductos`, `valoresDe`, `totales`, `resumen`, `filaTotal`, `ordenarResumen`.
  - `ordenResumenPorOmision(agruparPor) → { columna, sentido }`.
  - `opcionesDe(ventas) → { fuente: [{ value, label }], grupo, asesor, punto, categoria, producto, canal, origen }`.
  - `productosDe(filtros) → { categoria, prod_id }`.
  - `filtrar(ventas, filtros) → ventas`.
  - `textosFiltros(filtros, opciones) → string[]`.
  - `ordenarDetalle(ventas, columna = 'fecha', sentido = 'desc') → ventas`.
  - `reportesApi.prenecVentas(params)` y `reportesApi.prenecVentasExcel(body)`.

- [ ] **Step 1: Escribir las pruebas que fallan**

`$F/src/utils/__tests__/reporteVentas.spec.js`:

```js
/**
 * Reglas de la pestaña Ventas (spec 2026-12-11). Los bloques valoresDe/totales, filtrarProductos,
 * resumen, filaTotal, ordenarResumen y etiquetas repiten los casos de
 * tests/reporteVentasResumen.test.js del backend: si cambia uno, cambia el otro.
 */
import { describe, it, expect } from 'vitest';
import {
  TODAS, SIN_DATO, AGRUPACIONES, FILTROS, COLUMNAS_DETALLE,
  porProducto, etiquetaCanal, etiquetaOrigen, nombreMes, textoProductos,
  filtrarProductos, valoresDe, totales, resumen, filaTotal, ordenarResumen, ordenResumenPorOmision,
  opcionesDe, productosDe, filtrar, textosFiltros, ordenarDetalle
} from '@/utils/reporteVentas';

const ITEM = (prod_id, producto, categoria, cantidad, valor, suma_meta = true) => ({ prod_id, producto, categoria, cantidad, valor, suma_meta });
const V = (id, extra = {}) => ({
  venta_id: id, fecha: '2026-12-03',
  cliente: { prosp_id: 400 + id, nombre: `Cliente ${id}`, orden: `${id}00` },
  asesor: { id: 12, nombre: 'Ana Ruiz' }, grupo: { id: 1, nombre: 'Grupo Norte' },
  fuente: { id: 7, nombre: 'Referido' }, punto: { id: 2, nombre: 'Punto San José' },
  canal: 'llamada', origen: { tipo: 'asesor', lista_nombre: null },
  items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000)], ...extra
});
// Tres ventas: 4.100.000 en total, de los que 200.000 son CYM y no suman a la meta.
const VENTAS = [
  V(1, { items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000), ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)] }),
  V(2, {
    fecha: '2026-11-20', fuente: null, punto: null, asesor: { id: 13, nombre: 'Beto Paz' }, canal: 'visita_sala',
    items: [ITEM(5, 'Lote', 'Lotes', 2, 2400000)]
  }),
  V(3, {
    fuente: { id: 8, nombre: 'Telemercadeo' }, origen: { tipo: 'lista', lista_nombre: 'Base noviembre' },
    items: [ITEM(11, 'Cofre', null, 1, 500000)]
  })
];
const fila = (clave, nombre, cantidad, meta, fuera_meta, total, porcentaje) => ({ clave, nombre, cantidad, meta, fuera_meta, total, porcentaje });
const nombres = (filas) => filas.map((f) => f.nombre);
const ids = (ventas) => ventas.map((v) => v.venta_id);

describe('valoresDe y totales', () => {
  it('separan lo que suma a la meta de lo que no', () => {
    expect(valoresDe(VENTAS[0].items)).toEqual({ meta: 1000000, fuera_meta: 200000, total: 1200000, unidades: 3 });
    expect(totales(VENTAS)).toEqual({ ventas: 3, unidades: 6, meta: 3900000, fuera_meta: 200000, total: 4100000 });
    expect(totales([])).toEqual({ ventas: 0, unidades: 0, meta: 0, fuera_meta: 0, total: 0 });
  });
});

describe('filtrarProductos', () => {
  it('sin filtro deja todo igual', () => {
    expect(filtrarProductos(VENTAS, { categoria: null, prod_id: null })).toEqual(VENTAS);
    expect(filtrarProductos(VENTAS)).toEqual(VENTAS);
  });

  it('por categoría deja las ventas con esa categoría y, de ellas, solo esos productos', () => {
    const cym = filtrarProductos(VENTAS, { categoria: 'CYM', prod_id: null });
    expect(ids(cym)).toEqual([1]);
    expect(cym[0].items).toEqual([ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)]);
    expect(totales(cym)).toEqual({ ventas: 1, unidades: 2, meta: 0, fuera_meta: 200000, total: 200000 });
  });

  it('Sin categoría deja los productos sin categoría', () => {
    expect(ids(filtrarProductos(VENTAS, { categoria: SIN_DATO, prod_id: null }))).toEqual([3]);
  });

  it('por producto; con los dos filtros, el producto debe cumplir los dos', () => {
    const lote = filtrarProductos(VENTAS, { categoria: null, prod_id: 5 });
    expect(ids(lote)).toEqual([1, 2]);
    expect(totales(lote)).toEqual({ ventas: 2, unidades: 3, meta: 3400000, fuera_meta: 0, total: 3400000 });
    expect(filtrarProductos(VENTAS, { categoria: 'Lotes', prod_id: 9 })).toEqual([]);
  });

  it('no cambia las ventas que recibe', () => {
    filtrarProductos(VENTAS, { categoria: 'CYM', prod_id: null });
    expect(VENTAS[0].items).toHaveLength(2);
  });
});

describe('resumen', () => {
  it.each([
    ['fuente', [
      fila('7', 'Referido', 1, 1000000, 200000, 1200000, 29),
      fila('sin_dato', 'Sin fuente', 1, 2400000, 0, 2400000, 59),
      fila('8', 'Telemercadeo', 1, 500000, 0, 500000, 12)
    ]],
    ['asesor', [fila('12', 'Ana Ruiz', 2, 1500000, 200000, 1700000, 41), fila('13', 'Beto Paz', 1, 2400000, 0, 2400000, 59)]],
    ['grupo', [fila('1', 'Grupo Norte', 3, 3900000, 200000, 4100000, 100)]],
    ['punto', [fila('2', 'Punto San José', 2, 1500000, 200000, 1700000, 41), fila('sin_dato', 'Sin punto', 1, 2400000, 0, 2400000, 59)]],
    ['canal', [fila('llamada', 'Llamada', 2, 1500000, 200000, 1700000, 41), fila('visita_sala', 'Visita en sala', 1, 2400000, 0, 2400000, 59)]],
    ['origen', [fila('asesor', 'Creado por el asesor', 2, 3400000, 200000, 3600000, 88), fila('lista', 'De una lista', 1, 500000, 0, 500000, 12)]],
    ['mes', [fila('2026-12', 'diciembre 2026', 2, 1500000, 200000, 1700000, 41), fila('2026-11', 'noviembre 2026', 1, 2400000, 0, 2400000, 59)]],
    ['categoria', [
      fila('Lotes', 'Lotes', 3, 3400000, 0, 3400000, 83),
      fila('CYM', 'CYM', 2, 0, 200000, 200000, 5),
      fila('sin_dato', 'Sin categoría', 1, 500000, 0, 500000, 12)
    ]],
    ['producto', [
      fila('5', 'Lote', 3, 3400000, 0, 3400000, 83),
      fila('9', 'CYM básico', 2, 0, 200000, 200000, 5),
      fila('11', 'Cofre', 1, 500000, 0, 500000, 12)
    ]]
  ])('por %s, en el orden en que aparecen los grupos', (agruparPor, esperado) => {
    expect(resumen(VENTAS, agruparPor)).toEqual(esperado);
  });

  it('una venta sin canal cae en Sin canal', () => {
    expect(resumen([V(4, { canal: null })], 'canal')).toEqual([fila('sin_dato', 'Sin canal', 1, 1000000, 0, 1000000, 100)]);
  });

  it('porcentaje null si el total general es 0; sin ventas no hay filas', () => {
    expect(resumen([V(4, { items: [ITEM(5, 'Lote', 'Lotes', 1, 0)] })], 'fuente')).toEqual([fila('7', 'Referido', 1, 0, 0, 0, null)]);
    expect(resumen([], 'fuente')).toEqual([]);
  });
});

describe('filaTotal', () => {
  it('cuenta ventas, o unidades por categoría o producto; 100 o null', () => {
    expect(filaTotal(VENTAS, 'fuente')).toEqual({ clave: 'total', nombre: 'Total', cantidad: 3, meta: 3900000, fuera_meta: 200000, total: 4100000, porcentaje: 100 });
    expect(filaTotal(VENTAS, 'categoria').cantidad).toBe(6);
    expect(filaTotal(VENTAS, 'producto').cantidad).toBe(6);
    expect(filaTotal([], 'fuente')).toEqual({ clave: 'total', nombre: 'Total', cantidad: 0, meta: 0, fuera_meta: 0, total: 0, porcentaje: null });
  });
});

describe('ordenarResumen', () => {
  const porFuente = resumen(VENTAS, 'fuente');

  it.each([
    ['total', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['total', 'asc', ['Telemercadeo', 'Referido', 'Sin fuente']],
    ['nombre', 'asc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['nombre', 'desc', ['Telemercadeo', 'Referido', 'Sin fuente']],
    ['meta', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['fuera_meta', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['cantidad', 'asc', ['Referido', 'Telemercadeo', 'Sin fuente']]
  ])('por %s %s, con Sin fuente siempre al final', (columna, sentido, esperado) => {
    expect(nombres(ordenarResumen(porFuente, columna, sentido, 'fuente'))).toEqual(esperado);
  });

  it('por omisión va por total de mayor a menor y no cambia la lista recibida', () => {
    expect(nombres(ordenarResumen(porFuente))).toEqual(['Referido', 'Telemercadeo', 'Sin fuente']);
    expect(nombres(porFuente)).toEqual(['Referido', 'Sin fuente', 'Telemercadeo']);
  });

  it('los empates se rompen por nombre de la A a la Z, sin importar mayúsculas ni tildes', () => {
    const filas = [fila('2', 'Beto', 1, 5, 0, 5, 50), fila('1', 'álvaro', 1, 5, 0, 5, 50)];
    expect(nombres(ordenarResumen(filas, 'total', 'desc', 'asesor'))).toEqual(['álvaro', 'Beto']);
    expect(nombres(ordenarResumen(filas, 'total', 'asc', 'asesor'))).toEqual(['álvaro', 'Beto']);
  });

  it('por mes, el nombre se ordena por fecha', () => {
    const meses = resumen(VENTAS, 'mes');
    expect(nombres(ordenarResumen(meses, 'nombre', 'asc', 'mes'))).toEqual(['noviembre 2026', 'diciembre 2026']);
    expect(nombres(ordenarResumen(meses, 'nombre', 'desc', 'mes'))).toEqual(['diciembre 2026', 'noviembre 2026']);
  });

  it('el orden por omisión es total de mayor a menor; por mes, de enero a diciembre', () => {
    expect(ordenResumenPorOmision('fuente')).toEqual({ columna: 'total', sentido: 'desc' });
    expect(ordenResumenPorOmision('categoria')).toEqual({ columna: 'total', sentido: 'desc' });
    expect(ordenResumenPorOmision('mes')).toEqual({ columna: 'nombre', sentido: 'asc' });
  });
});

describe('etiquetas y constantes', () => {
  it('canal, origen, mes y productos', () => {
    expect(['llamada', 'whatsapp', 'presencial', 'correo', 'visita_sala', 'fax'].map(etiquetaCanal))
      .toEqual(['Llamada', 'WhatsApp', 'Presencial', 'Correo', 'Visita en sala', 'fax']);
    expect([etiquetaOrigen('lista'), etiquetaOrigen('asesor')]).toEqual(['De una lista', 'Creado por el asesor']);
    expect(['2026-01', '2026-09-15', '2027-12'].map(nombreMes)).toEqual(['enero 2026', 'septiembre 2026', 'diciembre 2027']);
    expect(textoProductos(VENTAS[0].items)).toBe('Lote ×1, CYM básico ×2');
  });

  it('agrupaciones, filtros y columnas del detalle', () => {
    expect(AGRUPACIONES.map((a) => a.value)).toEqual(['fuente', 'asesor', 'grupo', 'punto', 'categoria', 'producto', 'canal', 'origen', 'mes']);
    expect(AGRUPACIONES.map((a) => a.label)).toEqual(['Fuente', 'Asesor', 'Grupo', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen', 'Mes']);
    expect(AGRUPACIONES.map((a) => a.value).filter(porProducto)).toEqual(['categoria', 'producto']);
    expect(FILTROS.map((f) => f.label)).toEqual(['Fuente', 'Grupo', 'Asesor', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen']);
    expect(COLUMNAS_DETALLE.map((c) => c.label)).toEqual([
      'Fecha', 'Cliente', 'N.º de orden', 'Asesor', 'Grupo', 'Fuente', 'Punto', 'Canal', 'Origen',
      'Productos', 'Suma a la meta', 'No suma a la meta', 'Total'
    ]);
  });
});

describe('opcionesDe', () => {
  it('ofrece los valores del rango por nombre, con Sin … al final', () => {
    const o = opcionesDe(VENTAS);
    expect(o.fuente).toEqual([{ value: '7', label: 'Referido' }, { value: '8', label: 'Telemercadeo' }, { value: SIN_DATO, label: 'Sin fuente' }]);
    expect(o.grupo).toEqual([{ value: '1', label: 'Grupo Norte' }]);
    expect(o.asesor).toEqual([{ value: '12', label: 'Ana Ruiz' }, { value: '13', label: 'Beto Paz' }]);
    expect(o.punto).toEqual([{ value: '2', label: 'Punto San José' }, { value: SIN_DATO, label: 'Sin punto' }]);
    expect(o.categoria).toEqual([{ value: 'CYM', label: 'CYM' }, { value: 'Lotes', label: 'Lotes' }, { value: SIN_DATO, label: 'Sin categoría' }]);
    expect(o.producto).toEqual([{ value: '11', label: 'Cofre' }, { value: '9', label: 'CYM básico' }, { value: '5', label: 'Lote' }]);
    expect(o.canal).toEqual([{ value: 'llamada', label: 'Llamada' }, { value: 'visita_sala', label: 'Visita en sala' }]);
    expect(o.origen).toEqual([{ value: 'asesor', label: 'Creado por el asesor' }, { value: 'lista', label: 'De una lista' }]);
  });

  it('sin ventas cada filtro queda sin opciones', () => {
    expect(opcionesDe([])).toEqual({ fuente: [], grupo: [], asesor: [], punto: [], categoria: [], producto: [], canal: [], origen: [] });
  });
});

describe('filtrar', () => {
  it('sin filtros, o con todos en Todas, deja todas', () => {
    expect(ids(filtrar(VENTAS))).toEqual([1, 2, 3]);
    expect(ids(filtrar(VENTAS, Object.fromEntries(FILTROS.map((f) => [f.id, TODAS]))))).toEqual([1, 2, 3]);
  });

  it.each([
    [{ fuente: '7' }, [1]],
    [{ fuente: SIN_DATO }, [2]],
    [{ asesor: '13' }, [2]],
    [{ grupo: '1' }, [1, 2, 3]],
    [{ punto: SIN_DATO }, [2]],
    [{ canal: 'visita_sala' }, [2]],
    [{ origen: 'lista' }, [3]],
    [{ fuente: '7', canal: 'visita_sala' }, []],
    [{ fuente: TODAS, canal: 'llamada' }, [1, 3]]
  ])('%o deja %o', (filtros, esperado) => {
    expect(ids(filtrar(VENTAS, filtros))).toEqual(esperado);
  });

  it('los filtros de venta dejan la venta completa', () => {
    expect(filtrar(VENTAS, { fuente: '7' })[0].items).toHaveLength(2);
  });

  it('categoría y producto dejan solo esos productos', () => {
    const cym = filtrar(VENTAS, { categoria: 'CYM' });
    expect(ids(cym)).toEqual([1]);
    expect(cym[0].items.map((i) => i.producto)).toEqual(['CYM básico']);
    expect(ids(filtrar(VENTAS, { producto: '5' }))).toEqual([1, 2]);
    expect(ids(filtrar(VENTAS, { categoria: SIN_DATO }))).toEqual([3]);
    expect(filtrar(VENTAS, { fuente: '8', categoria: 'Lotes' })).toEqual([]);
  });
});

describe('productosDe y textosFiltros', () => {
  it('pasa el filtro de productos al formato del Excel', () => {
    expect(productosDe({ categoria: TODAS, producto: TODAS })).toEqual({ categoria: null, prod_id: null });
    expect(productosDe({ categoria: SIN_DATO, producto: '9' })).toEqual({ categoria: SIN_DATO, prod_id: 9 });
    expect(productosDe({})).toEqual({ categoria: null, prod_id: null });
  });

  it('describe los filtros activos con sus etiquetas, en el orden de los filtros', () => {
    const o = opcionesDe(VENTAS);
    expect(textosFiltros({ canal: 'llamada', fuente: SIN_DATO, asesor: TODAS, categoria: 'CYM' }, o))
      .toEqual(['Fuente: Sin fuente', 'Categoría: CYM', 'Canal: Llamada']);
    expect(textosFiltros({ fuente: TODAS }, o)).toEqual([]);
  });

  it('corta cada texto en 120 caracteres', () => {
    const largo = 'x'.repeat(200);
    expect(textosFiltros({ categoria: largo }, { categoria: [{ value: largo, label: largo }] })[0]).toHaveLength(120);
  });
});

describe('ordenarDetalle', () => {
  it('por omisión, fecha de la más reciente a la más antigua y luego la venta mayor', () => {
    expect(ids(ordenarDetalle(VENTAS))).toEqual([3, 1, 2]);
  });

  it.each([
    ['fecha', 'asc', [2, 3, 1]],
    ['cliente', 'asc', [1, 2, 3]],
    ['cliente', 'desc', [3, 2, 1]],
    ['orden', 'asc', [1, 2, 3]],
    ['asesor', 'asc', [3, 1, 2]],
    ['fuente', 'asc', [1, 3, 2]],
    ['fuente', 'desc', [3, 1, 2]],
    ['punto', 'asc', [3, 1, 2]],
    ['canal', 'asc', [3, 1, 2]],
    ['origen', 'asc', [1, 2, 3]],
    ['meta', 'desc', [2, 1, 3]],
    ['fuera_meta', 'desc', [1, 3, 2]],
    ['total', 'asc', [3, 1, 2]],
    ['total', 'desc', [2, 1, 3]]
  ])('por %s %s', (columna, sentido, esperado) => {
    expect(ids(ordenarDetalle(VENTAS, columna, sentido))).toEqual(esperado);
  });

  it('Productos no se ordena: ordena por fecha en el sentido pedido', () => {
    expect(ids(ordenarDetalle(VENTAS, 'productos', 'asc'))).toEqual([2, 3, 1]);
    expect(ids(ordenarDetalle(VENTAS, 'productos', 'desc'))).toEqual([3, 1, 2]);
  });

  it('los vacíos van al final en los dos sentidos', () => {
    const conVacio = [...VENTAS, V(4, { cliente: { prosp_id: 404, nombre: null, orden: null } })];
    expect(ids(ordenarDetalle(conVacio, 'cliente', 'asc'))).toEqual([1, 2, 3, 4]);
    expect(ids(ordenarDetalle(conVacio, 'cliente', 'desc'))).toEqual([3, 2, 1, 4]);
  });

  it('no cambia la lista recibida', () => {
    ordenarDetalle(VENTAS, 'total', 'asc');
    expect(ids(VENTAS)).toEqual([1, 2, 3]);
  });
});
```

En `$F/src/api/__tests__/reportesApi.spec.js`:

1. Cambiar la línea del mock de axios a:

```js
vi.mock('@/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
```

2. Agregar al final del `describe('reportesApi de Prenecesidad', …)`, antes de su `});`:

```js
  it('prenecVentas pide las ventas del rango', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { ventas: [] } } });
    const params = { desde: '2026-12-01', hasta: '2026-12-11' };
    expect(await reportesApi.prenecVentas(params)).toEqual({ success: true, data: { ventas: [] } });
    expect(api.get).toHaveBeenCalledWith('/reportes/prenec/ventas', { params });
  });

  it('prenecVentasExcel manda el cuerpo, pide un Blob y devuelve la respuesta de axios', async () => {
    const respuesta = { data: new Blob(['x']), headers: {} };
    api.post.mockResolvedValue(respuesta);
    const body = { desde: '2026-12-01', hasta: '2026-12-11', ids: [2, 1] };
    expect(await reportesApi.prenecVentasExcel(body)).toBe(respuesta);
    expect(api.post).toHaveBeenCalledWith('/reportes/prenec/ventas/excel', body, { responseType: 'blob' });
  });
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `cd "$F" && npx vitest run src/utils/__tests__/reporteVentas.spec.js src/api/__tests__/reportesApi.spec.js`
Expected: FAIL. `reporteVentas.spec.js` no encuentra `@/utils/reporteVentas`, y `reporteVentas.prenecVentas is not a function`.

- [ ] **Step 3: Escribir las reglas**

`$F/src/utils/reporteVentas.js`:

```js
/**
 * utils/reporteVentas.js — reglas de la pestaña Ventas de Reportes de Prenecesidad (spec
 * 2026-12-11): opciones de los filtros, filtrar, resumen por agrupación, orden y totales de las
 * ventas que manda el backend. Funciones puras.
 * filtrarProductos, valoresDe, totales, resumen, filaTotal, ordenarResumen y las etiquetas son
 * las mismas de src/sv/services/reporteVentasResumen.js del backend, que arma el Excel, y se
 * prueban con los mismos casos: si cambia una, cambia la otra.
 */
export const TODAS = 'todas';
export const SIN_DATO = 'sin_dato';

export const AGRUPACIONES = [
  { value: 'fuente', label: 'Fuente' },
  { value: 'asesor', label: 'Asesor' },
  { value: 'grupo', label: 'Grupo' },
  { value: 'punto', label: 'Punto' },
  { value: 'categoria', label: 'Categoría' },
  { value: 'producto', label: 'Producto' },
  { value: 'canal', label: 'Canal' },
  { value: 'origen', label: 'Origen' },
  { value: 'mes', label: 'Mes' }
];
/** Filtros de la pantalla, en orden. Cada uno vale TODAS, SIN_DATO o la clave en texto. */
export const FILTROS = [
  { id: 'fuente', label: 'Fuente' },
  { id: 'grupo', label: 'Grupo' },
  { id: 'asesor', label: 'Asesor' },
  { id: 'punto', label: 'Punto' },
  { id: 'categoria', label: 'Categoría' },
  { id: 'producto', label: 'Producto' },
  { id: 'canal', label: 'Canal' },
  { id: 'origen', label: 'Origen' }
];

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CANALES = {
  llamada: 'Llamada', whatsapp: 'WhatsApp', presencial: 'Presencial', correo: 'Correo', visita_sala: 'Visita en sala'
};
const ORIGENES = { lista: 'De una lista', asesor: 'Creado por el asesor' };
const COLADOR = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const texto = (a, b) => COLADOR.compare(a, b);
const plano = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const numero = (a, b) => a - b;

/** Por categoría o producto una venta puede caer en varios grupos: se cuentan unidades. */
export const porProducto = (agruparPor) => agruparPor === 'categoria' || agruparPor === 'producto';
/** Un canal que no está en la lista se muestra con su código. */
export const etiquetaCanal = (canal) => CANALES[canal] || canal;
export const etiquetaOrigen = (tipo) => ORIGENES[tipo] || '';
/** 'AAAA-MM' (o 'AAAA-MM-DD') → 'diciembre 2026'. */
export const nombreMes = (clave) => `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(0, 4)}`;
/** 'Lote ×1, CYM básico ×2'. */
export const textoProductos = (items) => items.map((i) => `${i.producto} ×${i.cantidad}`).join(', ');

// [clave, nombre] del grupo de una venta o de un producto vendido. Las claves van en texto.
const DE_VENTA = {
  fuente: (v) => (v.fuente ? [String(v.fuente.id), v.fuente.nombre] : [SIN_DATO, 'Sin fuente']),
  asesor: (v) => [String(v.asesor.id), v.asesor.nombre],
  grupo: (v) => [String(v.grupo.id), v.grupo.nombre],
  punto: (v) => (v.punto ? [String(v.punto.id), v.punto.nombre] : [SIN_DATO, 'Sin punto']),
  canal: (v) => (v.canal ? [v.canal, etiquetaCanal(v.canal)] : [SIN_DATO, 'Sin canal']),
  origen: (v) => [v.origen.tipo, etiquetaOrigen(v.origen.tipo)],
  mes: (v) => [v.fecha.slice(0, 7), nombreMes(v.fecha)]
};
const DE_ITEM = {
  categoria: (i) => (i.categoria ? [i.categoria, i.categoria] : [SIN_DATO, 'Sin categoría']),
  producto: (i) => [String(i.prod_id), i.producto]
};

// categoria: null (sin filtro), SIN_DATO (sin categoría) o el texto. prod_id: null o el id.
function pasaItem(item, { categoria = null, prod_id: prodId = null } = {}) {
  if (categoria === SIN_DATO && item.categoria) return false;
  if (categoria !== null && categoria !== SIN_DATO && item.categoria !== categoria) return false;
  return prodId === null || item.prod_id === Number(prodId);
}

/** Copia de las ventas con solo los productos que pasan el filtro; las que quedan sin productos salen. */
export function filtrarProductos(ventas, productos = {}) {
  return ventas
    .map((v) => ({ ...v, items: v.items.filter((i) => pasaItem(i, productos)) }))
    .filter((v) => v.items.length);
}

/** Suma de los productos: { meta, fuera_meta, total, unidades }. */
export function valoresDe(items) {
  const r = { meta: 0, fuera_meta: 0, total: 0, unidades: 0 };
  for (const i of items) {
    if (i.suma_meta) r.meta += i.valor;
    else r.fuera_meta += i.valor;
    r.total += i.valor;
    r.unidades += i.cantidad;
  }
  return r;
}

/** Totales de las ventas: { ventas, unidades, meta, fuera_meta, total }. */
export function totales(ventas) {
  const t = { ventas: ventas.length, unidades: 0, meta: 0, fuera_meta: 0, total: 0 };
  for (const v of ventas) {
    const x = valoresDe(v.items);
    t.unidades += x.unidades;
    t.meta += x.meta;
    t.fuera_meta += x.fuera_meta;
    t.total += x.total;
  }
  return t;
}

/**
 * Filas del resumen en el orden en que aparecen los grupos:
 * { clave, nombre, cantidad, meta, fuera_meta, total, porcentaje }.
 * cantidad: ventas distintas, o unidades si se agrupa por categoría o producto.
 * porcentaje: total del grupo sobre el total general, entero; null si el total general es 0.
 */
export function resumen(ventas, agruparPor) {
  const grupos = new Map();
  const sumar = ([clave, nombre], items, ventaId) => {
    if (!grupos.has(clave)) {
      grupos.set(clave, { clave, nombre, ventas: new Set(), meta: 0, fuera_meta: 0, total: 0, unidades: 0 });
    }
    const g = grupos.get(clave);
    const x = valoresDe(items);
    g.ventas.add(ventaId);
    g.meta += x.meta;
    g.fuera_meta += x.fuera_meta;
    g.total += x.total;
    g.unidades += x.unidades;
  };
  for (const v of ventas) {
    if (porProducto(agruparPor)) v.items.forEach((i) => sumar(DE_ITEM[agruparPor](i), [i], v.venta_id));
    else sumar(DE_VENTA[agruparPor](v), v.items, v.venta_id);
  }
  const general = totales(ventas).total;
  return [...grupos.values()].map((g) => ({
    clave: g.clave,
    nombre: g.nombre,
    cantidad: porProducto(agruparPor) ? g.unidades : g.ventas.size,
    meta: g.meta,
    fuera_meta: g.fuera_meta,
    total: g.total,
    porcentaje: general ? Math.round((g.total / general) * 100) : null
  }));
}

/** Fila Total del resumen: ventas o unidades, las sumas y 100% (null si el total es 0). */
export function filaTotal(ventas, agruparPor) {
  const t = totales(ventas);
  return {
    clave: 'total',
    nombre: 'Total',
    cantidad: porProducto(agruparPor) ? t.unidades : t.ventas,
    meta: t.meta,
    fuera_meta: t.fuera_meta,
    total: t.total,
    porcentaje: t.total ? 100 : null
  };
}

/**
 * Copia ordenada por columna ('nombre' | 'cantidad' | 'meta' | 'fuera_meta' | 'total') y sentido
 * ('asc' | 'desc'). Por mes, el nombre se compara por la clave AAAA-MM. Sin dato va siempre al
 * final; los empates se rompen por nombre, de la A a la Z.
 */
export function ordenarResumen(filas, columna = 'total', sentido = 'desc', agruparPor = 'fuente') {
  const signo = sentido === 'asc' ? 1 : -1;
  const porNombre = agruparPor === 'mes'
    ? (a, b) => plano(a.clave, b.clave)
    : (a, b) => texto(a.nombre, b.nombre);
  const comparar = columna === 'nombre' ? porNombre : (a, b) => a[columna] - b[columna];
  return [...filas].sort((a, b) => {
    const sa = a.clave === SIN_DATO;
    const sb = b.clave === SIN_DATO;
    if (sa !== sb) return sa ? 1 : -1;
    return signo * comparar(a, b) || porNombre(a, b);
  });
}

/** Orden con que arranca el resumen: total de mayor a menor; por mes, de enero a diciembre. */
export const ordenResumenPorOmision = (agruparPor) => (agruparPor === 'mes'
  ? { columna: 'nombre', sentido: 'asc' }
  : { columna: 'total', sentido: 'desc' });

const ID_DE_VENTA = ['fuente', 'grupo', 'asesor', 'punto', 'canal', 'origen'];
const ID_DE_ITEM = ['categoria', 'producto'];
const porEtiqueta = (a, b) => (a.value === SIN_DATO) - (b.value === SIN_DATO) || texto(a.label, b.label);

/** Opciones de cada filtro con los valores de las ventas: { fuente: [{ value, label }], … }, por nombre y "Sin …" al final. */
export function opcionesDe(ventas) {
  const mapas = Object.fromEntries(FILTROS.map((f) => [f.id, new Map()]));
  for (const v of ventas) {
    for (const id of ID_DE_VENTA) mapas[id].set(...DE_VENTA[id](v));
    for (const i of v.items) for (const id of ID_DE_ITEM) mapas[id].set(...DE_ITEM[id](i));
  }
  return Object.fromEntries(FILTROS.map((f) => [
    f.id, [...mapas[f.id]].map(([value, label]) => ({ value, label })).sort(porEtiqueta)
  ]));
}

/** Filtro de productos en el formato del backend: { categoria: null | texto | SIN_DATO, prod_id: null | número }. */
export function productosDe(filtros = {}) {
  const { categoria = TODAS, producto = TODAS } = filtros;
  return {
    categoria: categoria === TODAS ? null : categoria,
    prod_id: producto === TODAS ? null : Number(producto)
  };
}

/**
 * Ventas que pasan los filtros. Fuente, grupo, asesor, punto, canal y origen dejan o quitan
 * ventas completas; categoría y producto dejan las ventas con algún producto que pase y, de
 * ellas, solo esos productos.
 */
export function filtrar(ventas, filtros = {}) {
  const deVenta = ventas.filter((v) => ID_DE_VENTA.every((id) => {
    const valor = filtros[id] ?? TODAS;
    return valor === TODAS || DE_VENTA[id](v)[0] === String(valor);
  }));
  return filtrarProductos(deVenta, productosDe(filtros));
}

/** Textos de los filtros activos para el encabezado del Excel: ['Fuente: Referido', …], de hasta 120 caracteres. */
export function textosFiltros(filtros, opciones) {
  return FILTROS
    .filter((f) => (filtros[f.id] ?? TODAS) !== TODAS)
    .map((f) => {
      const op = (opciones[f.id] || []).find((o) => o.value === String(filtros[f.id]));
      return `${f.label}: ${op ? op.label : filtros[f.id]}`.slice(0, 120);
    });
}

/** Columnas del detalle, en el orden de la tabla. Productos no se ordena. Un valor null, undefined o '' cuenta como vacío. */
export const COLUMNAS_DETALLE = [
  { id: 'fecha',      label: 'Fecha',             valor: (v) => v.fecha,                                   comparar: plano },
  { id: 'cliente',    label: 'Cliente',           valor: (v) => v.cliente?.nombre,                         comparar: texto },
  { id: 'orden',      label: 'N.º de orden',      valor: (v) => v.cliente?.orden,                          comparar: texto },
  { id: 'asesor',     label: 'Asesor',            valor: (v) => v.asesor?.nombre,                          comparar: texto },
  { id: 'grupo',      label: 'Grupo',             valor: (v) => v.grupo?.nombre,                           comparar: texto },
  { id: 'fuente',     label: 'Fuente',            valor: (v) => v.fuente?.nombre,                          comparar: texto },
  { id: 'punto',      label: 'Punto',             valor: (v) => v.punto?.nombre,                           comparar: texto },
  { id: 'canal',      label: 'Canal',             valor: (v) => (v.canal ? etiquetaCanal(v.canal) : null), comparar: texto },
  { id: 'origen',     label: 'Origen',            valor: (v) => etiquetaOrigen(v.origen?.tipo),            comparar: texto },
  { id: 'productos',  label: 'Productos',         ordenable: false },
  { id: 'meta',       label: 'Suma a la meta',    valor: (v) => valoresDe(v.items).meta,                   comparar: numero },
  { id: 'fuera_meta', label: 'No suma a la meta', valor: (v) => valoresDe(v.items).fuera_meta,             comparar: numero },
  { id: 'total',      label: 'Total',             valor: (v) => valoresDe(v.items).total,                  comparar: numero }
];

const vacio = (v) => v === null || v === undefined || v === '';
// Empate: la fecha más reciente primero y luego la venta mayor, sea cual sea el sentido.
const desempate = (a, b) => plano(b.fecha || '', a.fecha || '') || b.venta_id - a.venta_id;

/** Copia ordenada por la columna (id de COLUMNAS_DETALLE) y el sentido ('asc' | 'desc'). Los vacíos van al final. */
export function ordenarDetalle(ventas, columna = 'fecha', sentido = 'desc') {
  const col = COLUMNAS_DETALLE.find((c) => c.id === columna && c.ordenable !== false) || COLUMNAS_DETALLE[0];
  const signo = sentido === 'asc' ? 1 : -1;
  return [...ventas].sort((a, b) => {
    const va = col.valor(a);
    const vb = col.valor(b);
    if (vacio(va) !== vacio(vb)) return vacio(va) ? 1 : -1;
    if (vacio(va)) return desempate(a, b);
    return signo * col.comparar(va, vb) || desempate(a, b);
  });
}
```

En `$F/src/api/reportesApi.js`, reemplazar la última entrada (líneas 26-27, `prenecSalasExcel`) por:

```js
  /** Excel de lo que se ve: { desde, hasta, ids } en el orden de la pantalla. Devuelve la respuesta de axios (Blob). */
  prenecSalasExcel:  (body) => api.post('/reportes/prenec/salas/excel', body, { responseType: 'blob' }),
  /** Ventas (spec 2026-12-11): { desde, hasta }. */
  prenecVentas:      (params = {}) => api.get('/reportes/prenec/ventas', { params }).then(r => r.data),
  /**
   * Excel de las ventas que se ven: { desde, hasta, ids (orden del detalle), agrupar_por,
   * orden_resumen, productos, filtros_texto }. Devuelve la respuesta de axios (Blob).
   */
  prenecVentasExcel: (body) => api.post('/reportes/prenec/ventas/excel', body, { responseType: 'blob' })
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `cd "$F" && npx vitest run src/utils/__tests__/reporteVentas.spec.js src/api/__tests__/reportesApi.spec.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd "$F" && git add src/utils/reporteVentas.js src/utils/__tests__/reporteVentas.spec.js src/api/reportesApi.js src/api/__tests__/reportesApi.spec.js && git commit -m "feat(crm): reglas del reporte de ventas (filtrar, agrupar, ordenar, totalizar) y su API

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 6: Componente ReporteVentas

**Files:**
- Create: `$F/src/components/reportes/ReporteVentas.vue`
- Test: `$F/src/components/reportes/__tests__/ReporteVentas.spec.js`

**Interfaces:**
- Consumes:
  - todo lo de `@/utils/reporteVentas` (Task 5);
  - `reportesApi.prenecVentas` y `reportesApi.prenecVentasExcel` (Task 5);
  - `mensajeDeBlob` y `guardarArchivo` de `@/utils/descargas`;
  - `fmtCOP`, `fmtFecha` y `fmtNumero` de `@/utils/format`;
  - `useApiError`, `useToastStore`, `BaseSelect` (con prop `ariaLabel`), `BaseButton` y `GestionesClienteModal` (props `open`, `prospId`, `cliente`; evento `close`).
- Produces: `<ReporteVentas :desde :hasta />`, que usa la Task 7.

- [ ] **Step 1: Escribir la prueba que falla**

`$F/src/components/reportes/__tests__/ReporteVentas.spec.js`:

```js
import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { prenecVentas: vi.fn(), prenecVentasExcel: vi.fn() } }));
vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import { gestionesApi } from '@/api/gestionesApi';
import { useToastStore } from '@/stores/useToastStore';
import { fmtCOP } from '@/utils/format';
import ReporteVentas from '@/components/reportes/ReporteVentas.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const ITEM = (prod_id, producto, categoria, cantidad, valor, suma_meta = true) => ({ prod_id, producto, categoria, cantidad, valor, suma_meta });
const V = (id, extra = {}) => ({
  venta_id: id, fecha: `2026-12-${String(id).padStart(2, '0')}`,
  cliente: { prosp_id: 400 + id, nombre: `Cliente ${id}`, orden: `${id}00` },
  asesor: { id: 12, nombre: 'Ana Ruiz' }, grupo: { id: 1, nombre: 'Grupo Norte' },
  fuente: { id: 7, nombre: 'Referido' }, punto: { id: 2, nombre: 'Punto San José' },
  canal: 'llamada', origen: { tipo: 'asesor', lista_nombre: null },
  items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000)], ...extra
});
// Venta 3: Referido, 1.200.000 con 200.000 de CYM. Venta 2: Telemercadeo, de una lista, sin categoría.
// Venta 1: de noviembre, sin fuente ni punto, en sala.
const TRES = [
  V(3, { items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000), ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)] }),
  V(1, {
    fecha: '2026-11-28', fuente: null, punto: null, asesor: { id: 13, nombre: 'Beto Paz' }, canal: 'visita_sala',
    items: [ITEM(5, 'Lote', 'Lotes', 2, 2400000)]
  }),
  V(2, {
    fuente: { id: 8, nombre: 'Telemercadeo' }, origen: { tipo: 'lista', lista_nombre: 'Base noviembre' },
    items: [ITEM(11, 'Cofre', null, 1, 500000)]
  })
];
const RESP = (ventas) => ({ success: true, data: { desde: '2026-12-01', hasta: '2026-12-10', total: ventas.length, ventas } });
const vistas = (w) => w.findAll('[data-testid^="fila-venta-"]')
  .map((f) => Number(f.attributes('data-testid').replace('fila-venta-', '')));
const kpi = (w, id) => w.find(`[data-testid="kpi-${id}"]`).text();
const celdas = (tr) => tr.findAll('td').map((td) => td.text());
const filasResumen = (w) => w.findAll('[data-testid="fila-resumen"]').map(celdas);
const totalResumen = (w) => celdas(w.find('[data-testid="fila-resumen-total"]'));
const encabezadosResumen = (w) => w.findAll('[data-testid="ventas-resumen"] thead th').map((th) => th.text().replace(/[▲▼]/g, '').trim());
const th = (w, id) => w.find(`[data-testid="orden-${id}"]`).element.closest('th');
const thResumen = (w, id) => w.find(`[data-testid="orden-resumen-${id}"]`).element.closest('th');
const opciones = (w, id) => w.findAll(`[data-testid="filtro-${id}"] option`).slice(1).map((o) => o.text());
const elegir = (w, id, valor) => w.find(`[data-testid="${id}"] select`).setValue(valor);

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

let pinia;
function factory(props = {}) {
  pinia = createTestingPinia({ createSpy: vi.fn });
  return mount(ReporteVentas, {
    props: { desde: '2026-12-01', hasta: '2026-12-10', ...props },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
}

describe('ReporteVentas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gestionesApi.historial.mockResolvedValue({ data: { items: [], hasMore: false } });
  });

  it('pide el rango y pinta tarjetas, resumen por fuente y detalle de la más reciente a la más antigua', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(reportesApi.prenecVentas).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-10' });
    expect(kpi(w, 'ventas')).toBe('3');
    expect(kpi(w, 'meta')).toBe(fmtCOP(3900000));
    expect(kpi(w, 'fuera_meta')).toBe(fmtCOP(200000));
    expect(kpi(w, 'total')).toBe(fmtCOP(4100000));
    expect(encabezadosResumen(w)).toEqual(['Fuente', 'Ventas', 'Suma a la meta', 'No suma a la meta', 'Total', '% del total']);
    expect(filasResumen(w)).toEqual([
      ['Referido', '1', fmtCOP(1000000), fmtCOP(200000), fmtCOP(1200000), '29%'],
      ['Telemercadeo', '1', fmtCOP(500000), fmtCOP(0), fmtCOP(500000), '12%'],
      ['Sin fuente', '1', fmtCOP(2400000), fmtCOP(0), fmtCOP(2400000), '59%']
    ]);
    expect(totalResumen(w)).toEqual(['Total', '3', fmtCOP(3900000), fmtCOP(200000), fmtCOP(4100000), '100%']);
    expect(thResumen(w, 'total').getAttribute('aria-sort')).toBe('descending');
    expect(thResumen(w, 'porcentaje').getAttribute('aria-sort')).toBe('none');
    expect(vistas(w)).toEqual([3, 2, 1]);
    expect(th(w, 'fecha').getAttribute('aria-sort')).toBe('descending');
    expect(w.find('[data-testid="ventas-mostrando"]').text()).toBe('Mostrando 3 de 3 ventas');
  });

  it('cada venta del detalle muestra fuente, canal, origen, productos y valores', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    const v3 = w.find('[data-testid="fila-venta-3"]');
    expect(v3.find('[data-testid="productos"]').text()).toBe('Lote ×1, CYM básico ×2');
    expect(v3.find('[data-testid="meta"]').text()).toBe(fmtCOP(1000000));
    expect(v3.find('[data-testid="fuera_meta"]').text()).toBe(fmtCOP(200000));
    expect(v3.find('[data-testid="total"]').text()).toBe(fmtCOP(1200000));
    const v1 = w.find('[data-testid="fila-venta-1"]');
    expect(v1.find('[data-testid="fuente"]').text()).toBe('Sin fuente');
    expect(v1.find('[data-testid="canal"]').text()).toBe('Visita en sala');
    const v2 = w.find('[data-testid="fila-venta-2"]');
    expect(v2.find('[data-testid="origen"]').text()).toContain('De una lista');
    expect(v2.find('[data-testid="origen"]').text()).toContain('Base noviembre');
  });

  it('agrupar por categoría cuenta unidades; un clic en el nombre ordena y cambiar de agrupación vuelve al orden por omisión', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await elegir(w, 'agrupar-por', 'categoria');
    expect(encabezadosResumen(w).slice(0, 2)).toEqual(['Categoría', 'Unidades']);
    expect(filasResumen(w).map((f) => f.slice(0, 2))).toEqual([['Lotes', '3'], ['CYM', '2'], ['Sin categoría', '1']]);
    expect(totalResumen(w)[1]).toBe('6');
    await w.find('[data-testid="orden-resumen-nombre"]').trigger('click');
    expect(filasResumen(w).map((f) => f[0])).toEqual(['CYM', 'Lotes', 'Sin categoría']);
    expect(thResumen(w, 'nombre').getAttribute('aria-sort')).toBe('ascending');
    await w.find('[data-testid="orden-resumen-nombre"]').trigger('click');
    expect(filasResumen(w).map((f) => f[0])).toEqual(['Lotes', 'CYM', 'Sin categoría']);
    await elegir(w, 'agrupar-por', 'mes');
    expect(encabezadosResumen(w).slice(0, 2)).toEqual(['Mes', 'Ventas']);
    expect(filasResumen(w).map((f) => f[0])).toEqual(['noviembre 2026', 'diciembre 2026']);
    expect(thResumen(w, 'nombre').getAttribute('aria-sort')).toBe('ascending');
    await elegir(w, 'agrupar-por', 'fuente');
    expect(thResumen(w, 'total').getAttribute('aria-sort')).toBe('descending');
  });

  it('el primer clic en una columna de números del resumen ordena de mayor a menor; el de % ordena como Total', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="orden-resumen-meta"]').trigger('click');
    expect(filasResumen(w).map((f) => f[0])).toEqual(['Referido', 'Telemercadeo', 'Sin fuente']);
    expect(thResumen(w, 'meta').getAttribute('aria-sort')).toBe('descending');
    await w.find('[data-testid="orden-resumen-porcentaje"]').trigger('click');
    expect(thResumen(w, 'total').getAttribute('aria-sort')).toBe('descending');
    await w.find('[data-testid="orden-resumen-porcentaje"]').trigger('click');
    expect(filasResumen(w).map((f) => f[0])).toEqual(['Telemercadeo', 'Referido', 'Sin fuente']);
    expect(thResumen(w, 'total').getAttribute('aria-sort')).toBe('ascending');
  });

  it('el filtro de categoría deja solo esos productos y recalcula tarjetas, resumen y detalle', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(opciones(w, 'categoria')).toEqual(['Todas', 'CYM', 'Lotes', 'Sin categoría']);
    await elegir(w, 'filtro-categoria', 'CYM');
    expect(vistas(w)).toEqual([3]);
    expect(w.find('[data-testid="fila-venta-3"] [data-testid="productos"]').text()).toBe('CYM básico ×2');
    expect(w.find('[data-testid="fila-venta-3"] [data-testid="total"]').text()).toBe(fmtCOP(200000));
    expect(kpi(w, 'ventas')).toBe('1');
    expect(kpi(w, 'meta')).toBe(fmtCOP(0));
    expect(kpi(w, 'fuera_meta')).toBe(fmtCOP(200000));
    expect(filasResumen(w)).toEqual([['Referido', '1', fmtCOP(0), fmtCOP(200000), fmtCOP(200000), '100%']]);
  });

  it('los filtros de venta dejan ventas completas; sin coincidencias lo dice y deshabilita el Excel', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(opciones(w, 'fuente')).toEqual(['Todas', 'Referido', 'Telemercadeo', 'Sin fuente']);
    await elegir(w, 'filtro-fuente', '7');
    expect(vistas(w)).toEqual([3]);
    expect(w.find('[data-testid="fila-venta-3"] [data-testid="productos"]').text()).toBe('Lote ×1, CYM básico ×2');
    await elegir(w, 'filtro-canal', 'visita_sala');
    expect(vistas(w)).toEqual([]);
    expect(w.find('[data-testid="ventas-sin-coincidencias"]').text()).toBe('Ninguna venta coincide con los filtros');
    expect(kpi(w, 'ventas')).toBe('0');
    expect(w.find('[data-testid="btn-excel"]').attributes('disabled')).toBeDefined();
  });

  it('un clic en un encabezado del detalle ordena por esa columna y otro clic invierte el sentido', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="orden-cliente"]').trigger('click');
    expect(vistas(w)).toEqual([1, 2, 3]);
    expect(th(w, 'cliente').getAttribute('aria-sort')).toBe('ascending');
    expect(th(w, 'fecha').getAttribute('aria-sort')).toBe('none');
    await w.find('[data-testid="orden-cliente"]').trigger('click');
    expect(vistas(w)).toEqual([3, 2, 1]);
    expect(th(w, 'cliente').getAttribute('aria-sort')).toBe('descending');
    await w.find('[data-testid="orden-total"]').trigger('click');
    expect(vistas(w)).toEqual([2, 3, 1]);
    expect(w.find('[data-testid="orden-productos"]').exists()).toBe(false);
  });

  it('en pantallas angostas el detalle se ordena con el selector y el botón de sentido', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await elegir(w, 'orden-columna', 'total');
    expect(vistas(w)).toEqual([1, 3, 2]); // conserva el sentido descendente
    await w.find('[data-testid="orden-sentido"]').trigger('click');
    expect(vistas(w)).toEqual([2, 3, 1]);
    expect(w.find('[data-testid="orden-sentido"]').text()).toBe('Ascendente');
  });

  it('muestra 50 ventas, Ver más agrega 50 y un filtro vuelve a 50', async () => {
    const muchas = Array.from({ length: 120 }, (_, i) => V(i + 1, { fecha: '2026-12-01', canal: i < 60 ? 'llamada' : 'whatsapp' }));
    reportesApi.prenecVentas.mockResolvedValue(RESP(muchas));
    const w = factory();
    await flushPromises();
    expect(vistas(w)).toHaveLength(50);
    expect(vistas(w)[0]).toBe(120);
    expect(w.find('[data-testid="ventas-mostrando"]').text()).toBe('Mostrando 50 de 120 ventas');
    await w.find('[data-testid="btn-ver-mas"]').trigger('click');
    expect(vistas(w)).toHaveLength(100);
    await w.find('[data-testid="btn-ver-mas"]').trigger('click');
    expect(vistas(w)).toHaveLength(120);
    expect(w.find('[data-testid="btn-ver-mas"]').exists()).toBe(false);
    await elegir(w, 'filtro-canal', 'whatsapp');
    expect(vistas(w)).toHaveLength(50);
    expect(w.find('[data-testid="ventas-mostrando"]').text()).toBe('Mostrando 50 de 60 ventas');
  });

  it('Ver gestiones abre el historial del cliente', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-gestiones-3"]').trigger('click');
    expect(w.findComponent(GestionesClienteModal).props()).toMatchObject({ open: true, prospId: 403, cliente: 'Cliente 3' });
  });

  it('sin ventas muestra el vacío y deja el Excel deshabilitado', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="ventas-vacio"]').text()).toBe('No hay ventas en este rango');
    expect(w.find('[data-testid="btn-excel"]').attributes('disabled')).toBeDefined();
  });

  it('un error al cargar se puede reintentar', async () => {
    reportesApi.prenecVentas.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="ventas-error"]').exists()).toBe(true);
    await w.find('[data-testid="ventas-reintentar"]').trigger('click');
    await flushPromises();
    expect(vistas(w)).toEqual([3, 2, 1]);
    expect(w.find('[data-testid="ventas-error"]').exists()).toBe(false);
  });

  it('al cambiar el rango vuelve a pedir, descarta la respuesta vieja y limpia los filtros', async () => {
    reportesApi.prenecVentas.mockResolvedValueOnce(RESP(TRES));
    const w = factory();
    await flushPromises();
    await elegir(w, 'filtro-fuente', '7');
    const viejo = diferido();
    reportesApi.prenecVentas.mockReturnValueOnce(viejo.promise).mockResolvedValueOnce(RESP([V(7), V(8)]));
    await w.setProps({ desde: '2026-12-02' });
    await w.setProps({ desde: '2026-12-05' });
    await flushPromises();
    viejo.resolve(RESP([V(1)]));
    await flushPromises();
    expect(reportesApi.prenecVentas).toHaveBeenLastCalledWith({ desde: '2026-12-05', hasta: '2026-12-10' });
    expect(vistas(w)).toEqual([8, 7]);
    expect(w.find('[data-testid="filtro-fuente"] select').element.value).toBe('todas');
  });

  describe('Descargar Excel', () => {
    let click;
    const nombres = [];
    beforeEach(() => {
      nombres.length = 0;
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { nombres.push(this.download); });
    });
    afterEach(() => click.mockRestore());

    it('manda las ventas filtradas en el orden del detalle, con la agrupación, el orden del resumen y los filtros', async () => {
      const ventas = [
        ...Array.from({ length: 55 }, (_, i) => V(i + 1, { fecha: '2026-12-01' })),
        V(56, { fecha: '2026-12-01', canal: 'whatsapp' }), V(57, { fecha: '2026-12-01', canal: 'whatsapp' })
      ];
      reportesApi.prenecVentas.mockResolvedValue(RESP(ventas));
      reportesApi.prenecVentasExcel.mockResolvedValue({
        data: new Blob(['x']),
        headers: { 'content-disposition': 'attachment; filename="ventas-prenec-2026-12-01-a-2026-12-10.xlsx"' }
      });
      const w = factory();
      await flushPromises();
      await elegir(w, 'filtro-canal', 'llamada');
      await elegir(w, 'agrupar-por', 'asesor');
      await w.find('[data-testid="orden-cliente"]').trigger('click');
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(reportesApi.prenecVentasExcel).toHaveBeenCalledWith({
        desde: '2026-12-01', hasta: '2026-12-10', ids: Array.from({ length: 55 }, (_, i) => i + 1),
        agrupar_por: 'asesor', orden_resumen: { columna: 'total', sentido: 'desc' },
        productos: { categoria: null, prod_id: null }, filtros_texto: ['Canal: Llamada']
      });
      expect(nombres).toEqual(['ventas-prenec-2026-12-01-a-2026-12-10.xlsx']);
    });

    it('con filtro de categoría lo manda como filtro de productos', async () => {
      reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
      reportesApi.prenecVentasExcel.mockResolvedValue({ data: new Blob(['x']), headers: {} });
      const w = factory();
      await flushPromises();
      await elegir(w, 'filtro-categoria', 'sin_dato');
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(reportesApi.prenecVentasExcel.mock.calls[0][0]).toMatchObject({
        ids: [2], productos: { categoria: 'sin_dato', prod_id: null }, filtros_texto: ['Categoría: Sin categoría']
      });
      expect(nombres).toEqual(['ventas-prenec-2026-12-01-a-2026-12-10.xlsx']);
    });

    it('si falla muestra el mensaje del servidor y no descarga', async () => {
      reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
      reportesApi.prenecVentasExcel.mockRejectedValue({
        response: { data: new Blob([JSON.stringify({ message: 'No hay ventas para descargar' })], { type: 'application/json' }) }
      });
      const w = factory();
      await flushPromises();
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(useToastStore(pinia).error).toHaveBeenCalledWith('No hay ventas para descargar');
      expect(click).not.toHaveBeenCalled();
    });
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `cd "$F" && npx vitest run src/components/reportes/__tests__/ReporteVentas.spec.js`
Expected: FAIL. No encuentra `@/components/reportes/ReporteVentas.vue`.

- [ ] **Step 3: Escribir el componente**

`$F/src/components/reportes/ReporteVentas.vue`:

```vue
<script setup>
/**
 * ReporteVentas.vue — ventas de Prenecesidad de un rango (spec 2026-12-11): tarjetas, resumen
 * por la agrupación elegida y detalle venta por venta. Un solo pedido por rango; filtros,
 * agrupación, orden, totales y páginas se hacen aquí (utils/reporteVentas). El Excel lleva las
 * ventas filtradas en el orden del detalle, con la agrupación y el orden del resumen.
 */
import { ref, reactive, computed, watch } from 'vue';
import { reportesApi } from '@/api/reportesApi';
import { useApiError } from '@/composables/useApiError';
import { useToastStore } from '@/stores/useToastStore';
import { fmtCOP, fmtFecha, fmtNumero } from '@/utils/format';
import { mensajeDeBlob, guardarArchivo } from '@/utils/descargas';
import {
  TODAS, FILTROS, AGRUPACIONES, COLUMNAS_DETALLE,
  porProducto, etiquetaCanal, etiquetaOrigen, textoProductos, valoresDe,
  opcionesDe, filtrar, productosDe, textosFiltros, totales, resumen, filaTotal,
  ordenarResumen, ordenResumenPorOmision, ordenarDetalle
} from '@/utils/reporteVentas';

import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true }
});

const PAGINA = 50;
const ORDENABLES = COLUMNAS_DETALLE.filter((c) => c.ordenable !== false);
const OPC_ORDEN = ORDENABLES.map((c) => ({ value: c.id, label: c.label }));

const { extract } = useApiError();
const toast = useToastStore();

const datos = ref(null);      // respuesta del último rango pedido
const cargando = ref(false);
const error = ref(null);
const bajando = ref(false);
const filtros = reactive(Object.fromEntries(FILTROS.map((f) => [f.id, TODAS])));
const agruparPor = ref('fuente');
const ordenResumen = ref(ordenResumenPorOmision('fuente'));
const columna = ref('fecha');
const sentido = ref('desc');
const visibles = ref(PAGINA);
const viendo = ref(null);     // venta cuyo historial está abierto
let pedido = 0;               // solo se aplica la respuesta del último pedido

async function cargar() {
  const actual = ++pedido;
  datos.value = null;
  cargando.value = true;
  error.value = null;
  try {
    const r = (await reportesApi.prenecVentas({ desde: props.desde, hasta: props.hasta })).data;
    if (actual !== pedido) return;
    datos.value = r;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

// Al montarse y con cada cambio de rango. Los filtros vuelven a Todas: sus valores cambian con el rango.
watch(() => [props.desde, props.hasta], () => {
  FILTROS.forEach((f) => { filtros[f.id] = TODAS; });
  cargar();
}, { immediate: true });

// Cambiar la agrupación vuelve al orden por omisión del resumen.
watch(agruparPor, (a) => { ordenResumen.value = ordenResumenPorOmision(a); });

const ventas = computed(() => datos.value?.ventas || []);
const opciones = computed(() => opcionesDe(ventas.value));
const selects = computed(() => FILTROS.map((f) => ({
  ...f, opciones: [{ value: TODAS, label: 'Todas' }, ...opciones.value[f.id]]
})));
const filtradas = computed(() => filtrar(ventas.value, filtros));
const t = computed(() => totales(filtradas.value));
const filasResumen = computed(() => ordenarResumen(
  resumen(filtradas.value, agruparPor.value), ordenResumen.value.columna, ordenResumen.value.sentido, agruparPor.value
));
const total = computed(() => filaTotal(filtradas.value, agruparPor.value));
const ordenadas = computed(() => ordenarDetalle(filtradas.value, columna.value, sentido.value));
const mostradas = computed(() => ordenadas.value.slice(0, visibles.value));
const etiquetaGrupo = computed(() => AGRUPACIONES.find((a) => a.value === agruparPor.value).label);
const colsResumen = computed(() => [
  { id: 'nombre',     label: etiquetaGrupo.value },
  { id: 'cantidad',   label: porProducto(agruparPor.value) ? 'Unidades' : 'Ventas' },
  { id: 'meta',       label: 'Suma a la meta' },
  { id: 'fuera_meta', label: 'No suma a la meta' },
  { id: 'total',      label: 'Total' },
  { id: 'porcentaje', label: '% del total', orden: 'total' } // ordena como Total
]);
const kpis = computed(() => [
  { id: 'ventas',     label: 'Ventas',            valor: fmtNumero(t.value.ventas) },
  { id: 'meta',       label: 'Suma a la meta',    valor: fmtCOP(t.value.meta) },
  { id: 'fuera_meta', label: 'No suma a la meta', valor: fmtCOP(t.value.fuera_meta) },
  { id: 'total',      label: 'Total',             valor: fmtCOP(t.value.total) }
]);
const pct = (p) => (p === null ? '—' : `${p}%`);

// Cambiar un filtro, el orden o el rango vuelve a las primeras 50 ventas.
watch([() => JSON.stringify(filtros), columna, sentido, datos], () => { visibles.value = PAGINA; });

// Detalle: un clic ordena de la A a la Z (o de menor a mayor); otro clic invierte.
function ordenarPor(id) {
  if (columna.value === id) {
    sentido.value = sentido.value === 'asc' ? 'desc' : 'asc';
  } else {
    columna.value = id;
    sentido.value = 'asc';
  }
}
const invertir = () => { sentido.value = sentido.value === 'asc' ? 'desc' : 'asc'; };
const ariaSort = (id) => (columna.value !== id ? 'none' : (sentido.value === 'asc' ? 'ascending' : 'descending'));
const flecha = (id) => (columna.value !== id ? '' : (sentido.value === 'asc' ? '▲' : '▼'));

// Resumen: el primer clic en el nombre ordena de la A a la Z; en un número, de mayor a menor.
function ordenarResumenPor(id) {
  const o = ordenResumen.value;
  ordenResumen.value = o.columna === id
    ? { columna: id, sentido: o.sentido === 'asc' ? 'desc' : 'asc' }
    : { columna: id, sentido: id === 'nombre' ? 'asc' : 'desc' };
}
const ariaSortResumen = (id) => (ordenResumen.value.columna !== id
  ? 'none'
  : (ordenResumen.value.sentido === 'asc' ? 'ascending' : 'descending'));
const flechaResumen = (id) => (ordenResumen.value.columna !== id ? '' : (ordenResumen.value.sentido === 'asc' ? '▲' : '▼'));

// El Excel usa el rango que se cargó, no el que esté escrito en los campos.
async function descargar() {
  const { desde, hasta } = datos.value;
  bajando.value = true;
  try {
    const r = await reportesApi.prenecVentasExcel({
      desde,
      hasta,
      ids: ordenadas.value.map((v) => v.venta_id),
      agrupar_por: agruparPor.value,
      orden_resumen: { ...ordenResumen.value },
      productos: productosDe(filtros),
      filtros_texto: textosFiltros(filtros, opciones.value)
    });
    if (r.data?.type?.includes('json')) {
      toast.error((await mensajeDeBlob(r.data)) || 'No se pudo descargar el Excel');
      return;
    }
    guardarArchivo(r, `ventas-prenec-${desde}-a-${hasta}.xlsx`);
  } catch (e) {
    const data = e?.response?.data;
    const msg = data instanceof Blob ? await mensajeDeBlob(data) : null;
    toast.error(msg || extract(e));
  } finally {
    bajando.value = false;
  }
}
</script>

<template>
  <section>
    <div class="flex flex-wrap items-end gap-3 mb-4">
      <BaseSelect v-for="f in selects" :key="f.id" v-model="filtros[f.id]" :label="f.label" :aria-label="f.label"
                  :options="f.opciones" :data-testid="`filtro-${f.id}`" class="w-44" />
      <BaseSelect v-model="agruparPor" label="Agrupar por" aria-label="Agrupar por" :options="AGRUPACIONES"
                  data-testid="agrupar-por" class="w-44" />
      <BaseButton variant="secondary" size="sm" class="ml-auto" data-testid="btn-excel"
                  :loading="bajando" :disabled="!ordenadas.length" @click="descargar">Descargar Excel</BaseButton>
    </div>

    <dl v-if="datos" data-testid="ventas-kpis" class="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-4">
      <div v-for="k in kpis" :key="k.id" class="rounded-sv border border-text3/15 bg-white px-3 py-2">
        <dt class="text-xs text-text3">{{ k.label }}</dt>
        <dd :data-testid="`kpi-${k.id}`" class="text-base font-semibold text-text1">{{ k.valor }}</dd>
      </div>
    </dl>

    <p v-if="cargando" data-testid="ventas-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="datos && !ventas.length" data-testid="ventas-vacio" class="text-sm text-text3">No hay ventas en este rango</p>
    <p v-else-if="datos && !filtradas.length" data-testid="ventas-sin-coincidencias" class="text-sm text-text3">Ninguna venta coincide con los filtros</p>

    <template v-if="filtradas.length">
      <h2 class="text-sm font-semibold text-text2 mb-2">Resumen</h2>
      <div class="overflow-x-auto rounded-sv border border-text3/15 bg-white mb-6">
        <table data-testid="ventas-resumen" class="w-full min-w-[44rem] text-sm">
          <thead>
            <tr class="text-left text-xs font-semibold uppercase tracking-wide text-text3">
              <th v-for="c in colsResumen" :key="c.id" scope="col" :aria-sort="ariaSortResumen(c.id)"
                  class="px-3 py-2 whitespace-nowrap" :class="c.id === 'nombre' ? '' : 'text-right'">
                <button type="button" :data-testid="`orden-resumen-${c.id}`"
                        class="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text1"
                        :class="ordenResumen.columna === c.id ? 'text-text1' : ''" @click="ordenarResumenPor(c.orden || c.id)">
                  {{ c.label }}<span aria-hidden="true">{{ flechaResumen(c.id) }}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-text3/10">
            <tr v-for="f in filasResumen" :key="f.clave" data-testid="fila-resumen">
              <td class="px-3 py-2 font-semibold text-text1">{{ f.nombre }}</td>
              <td class="px-3 py-2 text-right">{{ fmtNumero(f.cantidad) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(f.meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(f.fuera_meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(f.total) }}</td>
              <td class="px-3 py-2 text-right">{{ pct(f.porcentaje) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr data-testid="fila-resumen-total" class="border-t border-text3/20 font-semibold text-text1">
              <td class="px-3 py-2">{{ total.nombre }}</td>
              <td class="px-3 py-2 text-right">{{ fmtNumero(total.cantidad) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(total.meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(total.fuera_meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(total.total) }}</td>
              <td class="px-3 py-2 text-right">{{ pct(total.porcentaje) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h2 class="text-sm font-semibold text-text2 mb-2">Detalle</h2>
      <div class="md:hidden flex items-end gap-2 mb-2">
        <BaseSelect v-model="columna" label="Ordenar por" aria-label="Ordenar por" :options="OPC_ORDEN"
                    data-testid="orden-columna" class="flex-1" />
        <BaseButton variant="secondary" size="sm" data-testid="orden-sentido" @click="invertir">{{ sentido === 'asc' ? 'Ascendente' : 'Descendente' }}</BaseButton>
      </div>

      <div class="hidden md:block overflow-x-auto rounded-sv border border-text3/15 bg-white">
        <table data-testid="ventas-detalle" class="w-full min-w-[92rem] text-sm">
          <thead>
            <tr class="text-left text-xs font-semibold uppercase tracking-wide text-text3">
              <th v-for="c in COLUMNAS_DETALLE" :key="c.id" scope="col"
                  :aria-sort="c.ordenable === false ? undefined : ariaSort(c.id)" class="px-3 py-2 whitespace-nowrap">
                <button v-if="c.ordenable !== false" type="button" :data-testid="`orden-${c.id}`"
                        class="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text1"
                        :class="columna === c.id ? 'text-text1' : ''" @click="ordenarPor(c.id)">
                  {{ c.label }}<span aria-hidden="true">{{ flecha(c.id) }}</span>
                </button>
                <span v-else>{{ c.label }}</span>
              </th>
              <th scope="col" class="px-3 py-2"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-text3/10">
            <tr v-for="v in mostradas" :key="v.venta_id" :data-testid="`fila-venta-${v.venta_id}`" class="align-top">
              <td class="px-3 py-2 whitespace-nowrap text-text3">{{ fmtFecha(v.fecha) }}</td>
              <td class="px-3 py-2 font-semibold text-text1">{{ v.cliente.nombre || 'Sin nombre' }}</td>
              <td class="px-3 py-2">{{ v.cliente.orden || '—' }}</td>
              <td class="px-3 py-2">{{ v.asesor.nombre }}</td>
              <td class="px-3 py-2">{{ v.grupo.nombre }}</td>
              <td class="px-3 py-2" data-testid="fuente">{{ v.fuente?.nombre || 'Sin fuente' }}</td>
              <td class="px-3 py-2">{{ v.punto?.nombre || 'Sin punto' }}</td>
              <td class="px-3 py-2" data-testid="canal">{{ v.canal ? etiquetaCanal(v.canal) : '—' }}</td>
              <td class="px-3 py-2" data-testid="origen">
                {{ etiquetaOrigen(v.origen.tipo) }}
                <div v-if="v.origen.lista_nombre" class="text-xs text-text3">{{ v.origen.lista_nombre }}</div>
              </td>
              <td class="px-3 py-2" data-testid="productos">{{ textoProductos(v.items) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap" data-testid="meta">{{ fmtCOP(valoresDe(v.items).meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap" data-testid="fuera_meta">{{ fmtCOP(valoresDe(v.items).fuera_meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap font-semibold" data-testid="total">{{ fmtCOP(valoresDe(v.items).total) }}</td>
              <td class="px-3 py-2">
                <BaseButton variant="secondary" size="sm" :data-testid="`btn-gestiones-${v.venta_id}`" @click="viendo = v">Ver gestiones</BaseButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="md:hidden divide-y divide-text3/10 rounded-sv border border-text3/15 bg-white">
        <li v-for="v in mostradas" :key="v.venta_id" :data-testid="`tarjeta-venta-${v.venta_id}`"
            class="px-3 py-3 text-sm space-y-1">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-semibold text-text1">{{ v.cliente.nombre || 'Sin nombre' }}</div>
              <div class="text-xs text-text3">{{ fmtFecha(v.fecha) }} · Orden {{ v.cliente.orden || '—' }}</div>
            </div>
            <span class="font-semibold text-text1 whitespace-nowrap">{{ fmtCOP(valoresDe(v.items).total) }}</span>
          </div>
          <div class="text-text2"><span class="text-text3">Asesor: </span>{{ v.asesor.nombre }} · {{ v.grupo.nombre }}</div>
          <div class="text-text2"><span class="text-text3">Fuente: </span>{{ v.fuente?.nombre || 'Sin fuente' }} · {{ v.punto?.nombre || 'Sin punto' }}</div>
          <div class="text-text2"><span class="text-text3">Canal: </span>{{ v.canal ? etiquetaCanal(v.canal) : '—' }} · {{ etiquetaOrigen(v.origen.tipo) }}<template v-if="v.origen.lista_nombre"> ({{ v.origen.lista_nombre }})</template></div>
          <div class="text-text2"><span class="text-text3">Productos: </span>{{ textoProductos(v.items) }}</div>
          <div class="text-text2">
            <span class="text-text3">Suma a la meta: </span>{{ fmtCOP(valoresDe(v.items).meta) }}
            · <span class="text-text3">No suma: </span>{{ fmtCOP(valoresDe(v.items).fuera_meta) }}
          </div>
          <BaseButton variant="secondary" size="sm" @click="viendo = v">Ver gestiones</BaseButton>
        </li>
      </ul>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-text3">
        <span data-testid="ventas-mostrando">Mostrando {{ fmtNumero(mostradas.length) }} de {{ fmtNumero(ordenadas.length) }} ventas</span>
        <BaseButton v-if="mostradas.length < ordenadas.length" variant="ghost" size="sm" data-testid="btn-ver-mas"
                    @click="visibles += PAGINA">Ver más</BaseButton>
      </div>
    </template>

    <div v-if="error" data-testid="ventas-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="ventas-reintentar" :loading="cargando" @click="cargar">Reintentar</BaseButton>
    </div>

    <GestionesClienteModal :open="!!viendo" :prosp-id="viendo?.cliente?.prosp_id ?? null"
                           :cliente="viendo?.cliente?.nombre || ''" @close="viendo = null" />
  </section>
</template>
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `cd "$F" && npx vitest run src/components/reportes/__tests__/ReporteVentas.spec.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd "$F" && git add src/components/reportes/ReporteVentas.vue src/components/reportes/__tests__/ReporteVentas.spec.js && git commit -m "feat(crm): reporte de ventas con filtros, resumen agrupado, detalle ordenable y Excel

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 7: Pestaña Ventas en Reportes de Prenecesidad

**Files:**
- Modify: `$F/src/views/prenecesidad/ReportesPrenec.vue`
- Test: `$F/src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`

**Interfaces:**
- Consumes: `ReporteVentas.vue` (Task 6) con props `desde` y `hasta`.
- Produces: la pestaña `ventas` con el texto "Ventas".

- [ ] **Step 1: Escribir la prueba que falla**

En `$F/src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`:

1. Después del `vi.mock` de `ReporteSalas.vue`, agregar:

```js
vi.mock('@/components/reportes/ReporteVentas.vue', () => ({
  default: { name: 'ReporteVentas', props: ['desde', 'hasta'], template: '<div data-testid="rep-ventas">{{ desde }}|{{ hasta }}</div>' }
}));
```

2. Al final del `describe('ReportesPrenec', …)`, antes de su `});`, agregar:

```js
  it('la pestaña Ventas va después de Salas de velación y monta solo ese reporte, con el mismo rango', async () => {
    const w = mount(ReportesPrenec);
    expect(w.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Clientes nuevos', 'Descartados', 'Salas de velación', 'Ventas']);
    await w.find('[data-testid="tab-ventas"]').trigger('click');
    expect(hay(w, 'rep-nuevos')).toBe(false);
    expect(hay(w, 'rep-descartados')).toBe(false);
    expect(hay(w, 'rep-salas')).toBe(false);
    expect(w.find('[data-testid="rep-ventas"]').text()).toBe('2026-12-09|2026-12-09');
    expect(w.find('[data-testid="tab-ventas"]').attributes('aria-selected')).toBe('true');
  });

  it('en Ventas el rango llega hasta 366 días, no 92', async () => {
    const w = mount(ReportesPrenec);
    await w.find('[data-testid="tab-ventas"]').trigger('click');
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-09');
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-ventas"]').text()).toBe('2025-12-09|2026-12-09');
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-08');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('El rango no puede pasar de 366 días');
    expect(hay(w, 'rep-ventas')).toBe(false);
  });
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `cd "$F" && npx vitest run src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`
Expected: FAIL. No existe `tab-ventas`.

- [ ] **Step 3: Agregar la pestaña**

En `$F/src/views/prenecesidad/ReportesPrenec.vue`:

1. Cambiar el comentario de cabecera (líneas 2-6, del `/**` al ` */`) a:

```js
/**
 * ReportesPrenec.vue — reportes de Prenecesidad para jefes y supervisores (spec 2026-12-09):
 * clientes nuevos, descartados, salas de velación (spec 2026-12-10) y ventas (spec 2026-12-11)
 * de un rango. Solo está montada la pestaña abierta; al cambiar de pestaña, sus filtros vuelven
 * a empezar y el rango se mantiene.
 */
```

2. Debajo de `import ReporteSalas from '@/components/reportes/ReporteSalas.vue';` agregar:

```js
import ReporteVentas from '@/components/reportes/ReporteVentas.vue';
```

3. En `PESTANAS`, después de `{ id: 'salas', label: 'Salas de velación' }` (agregar la coma), agregar:

```js
  { id: 'ventas',      label: 'Ventas' }
```

4. En el template, cambiar:

```html
      <ReporteSalas v-else :desde="desde" :hasta="hasta" />
```

por:

```html
      <ReporteSalas v-else-if="tab === 'salas'" :desde="desde" :hasta="hasta" />
      <ReporteVentas v-else :desde="desde" :hasta="hasta" />
```

El límite de 366 días ya aplica a toda pestaña que no sea Salas; `aviso` no cambia.

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `cd "$F" && npx vitest run src/views/prenecesidad/__tests__/ReportesPrenec.spec.js`
Expected: PASS, incluidas las pruebas que ya existían.

- [ ] **Step 5: Correr toda la suite de GenFlow y el build**

Run: `cd "$F" && npx vitest run 2>&1 | grep -E "Test Files|Tests " && npm run build 2>&1 | tail -4`
Expected: todos los archivos y todas las pruebas pasan, y el build termina sin errores (`files generated`). `dist/` está en `.gitignore`: no se sube.

- [ ] **Step 6: Commit**

```bash
cd "$F" && git add src/views/prenecesidad/ReportesPrenec.vue src/views/prenecesidad/__tests__/ReportesPrenec.spec.js && git commit -m "feat(crm): pestaña Ventas en Reportes de Prenecesidad

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

## Cobertura del spec

| Del spec | Tarea |
|---|---|
| Ventas del rango, alcance por grupos, anuladas fuera, clientes desactivados | 2 (SQL), 4 (grupos del controlador) |
| Datos de cada venta y lo que falta | 2 |
| Valores, `suma_meta`, sin categoría | 1, 2 |
| Filtros, con categoría y producto que cambian valores | 1 (filtrarProductos), 5 (filtrar, opcionesDe) |
| Agrupaciones, Ventas o Unidades, mes | 1, 5 |
| Etiquetas | 1, 5 |
| `GET …/ventas`, 366 días, tope 3000, log | 2, 4 |
| `POST …/ventas/excel`, ids en orden, filtro de productos, 422, cabeceras, log | 4 |
| Libro Resumen y Detalle | 3 |
| Reglas compartidas y orden del resumen | 1, 5 |
| Pestaña y componente: tarjetas, resumen, detalle, orden, páginas, Excel, vacío, error | 6, 7 |
| Errores | 4, 6 |
| Pruebas con los mismos casos | 1 y 5 |
