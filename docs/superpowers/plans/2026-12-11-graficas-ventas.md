# Gráficas del reporte de ventas de Prenecesidad — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dos gráficas estilo tablero en la pestaña Ventas de Reportes de Prenecesidad (ventas en el tiempo y barras de la agrupación) que obedecen los filtros; el clic en una barra pone el filtro de esa barra.

**Architecture:** Solo GenFlow. `src/utils/graficaVentas.js` tiene los cálculos puros (periodos por día, semana o mes; barras ordenadas con "Otros"; marcas del eje; pesos abreviados). Dos componentes los dibujan con HTML y Tailwind, sin librería de gráficas: `GraficaVentasTiempo.vue` y `GraficaVentasGrupos.vue`, que comparten `LeyendaMeta.vue`. `ReporteVentas.vue` les pasa las ventas filtradas y, cuando una barra avisa `filtrar`, pone `filtros[agruparPor] = clave`.

**Tech Stack:** Vue 3 `<script setup>`, Tailwind, dayjs (ya instalado, en español desde `@/utils/format`), Vitest + happy-dom + @vue/test-utils.

**Spec:** `docs/superpowers/specs/2026-12-11-graficas-ventas-design.md` (commit 5924729).

**Nota:** todo el código de este plan se probó antes de escribirlo: con él pasan los 110 archivos de prueba (1098 pruebas) y `npm run build`.

## Global Constraints

- Carpeta de trabajo: `F="/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-graficas-ventas"`, rama `feat/graficas-ventas`, base f4c94a0. La ruta lleva espacios: siempre entre comillas.
- `node_modules` del worktree es un enlace simbólico a la copia principal. No lo subas: `git add` solo con los archivos de la tarea, nunca `git add -A` ni `git add .`.
- No hacer push, merge ni publicar. Solo commits en la rama.
- Solo GenFlow: no se toca el servidor ni el Excel, y no se agrega ninguna dependencia ni librería de gráficas.
- `src/utils/reporteVentas.js` no cambia: sus reglas tienen copia en el servidor. Los cálculos nuevos van en `src/utils/graficaVentas.js`.
- Colores: suma a la meta `#00875c` (clase `bg-grafica-meta`); no suma `#257de0` (clase `bg-grafica-fuera`). Textos en `text-text1`, `text-text2`, `text-text3`. No se usan `sage`, `warning` ni `danger` en las gráficas.
- Escala: hasta 31 días por día; de 32 a 92 por semana (lunes a domingo); más de 92 por mes. Periodos cortados en los bordes del rango; hay periodo aunque no tenga ventas.
- Barras: hasta 11 grupos salen todos; con más, los 10 primeros y "Otros". Por mes, orden de calendario, sin "Otros" y sin filtrar.
- Textos exactos: "Ventas por día", "Ventas por semana", "Ventas por mes", "Por fuente" (etc.), "Ver tabla" / "Ocultar tabla", "Suma a la meta", "No suma a la meta", "No suma", "Periodo", "Ventas", "Total", "Clic en una barra para filtrar", "Filtrar por Fuente: Referido", "Otras fuentes (3)", "1 venta" / "N ventas", "1 unidad" / "N unidades", "X % del total".
- Todo texto visible, comentario y mensaje de commit va en español.
- Cada modelo firma sus propios commits: `Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>` con su nombre real (por ejemplo `Claude Haiku 5.5`, `Claude Sonnet 5.5`).
- Pruebas: `cd "$F" && npx vitest run <archivo>`. Suite completa: `cd "$F" && npx vitest run`.

## Archivos

- Crear `src/utils/graficaVentas.js` (tareas 1 y 2). Prueba `src/utils/__tests__/graficaVentas.spec.js`.
- Modificar `tailwind.config.js`; crear `src/components/reportes/LeyendaMeta.vue` y `src/components/reportes/GraficaVentasTiempo.vue` (tarea 3). Prueba `src/components/reportes/__tests__/GraficaVentasTiempo.spec.js`.
- Crear `src/components/reportes/GraficaVentasGrupos.vue` (tarea 4). Prueba `src/components/reportes/__tests__/GraficaVentasGrupos.spec.js`.
- Modificar `src/components/reportes/ReporteVentas.vue` (tarea 5). Prueba `src/components/reportes/__tests__/ReporteVentas.spec.js`.

---

### Task 1: Ventas en el tiempo (cálculos)

**Files:**
- Create: `src/utils/graficaVentas.js`
- Test: `src/utils/__tests__/graficaVentas.spec.js`

**Interfaces:**
- Consumes: `valoresDe(items)` → `{ meta, fuera_meta, total, unidades }` y `nombreMes(clave)` → `"diciembre 2026"` de `@/utils/reporteVentas`; `dayjs` (en español) y `fmtCOP(n)` de `@/utils/format`.
- Produces:
  - `escalaDe(desde, hasta)` → `'dia' | 'semana' | 'mes'`.
  - `serieTiempo(ventas, desde, hasta)` → `{ escala, periodos }`; cada periodo `{ clave, desde, hasta, eje, titulo, ventas, meta, fuera_meta, total }`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `src/utils/__tests__/graficaVentas.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import { escalaDe, serieTiempo } from '@/utils/graficaVentas';
import { totales } from '@/utils/reporteVentas';

const ITEM = (categoria, valor, suma_meta = true) => ({ prod_id: 1, producto: 'Lote', categoria, cantidad: 1, valor, suma_meta });
const V = (venta_id, fecha, items) => ({ venta_id, fecha, items });
const fechas = (s) => s.periodos.map((p) => [p.clave, p.desde, p.hasta, p.eje, p.titulo]);
const sumas = (s) => s.periodos.map((p) => [p.clave, p.ventas, p.meta, p.fuera_meta, p.total]);

describe('escalaDe', () => {
  it('hasta 31 días va por día, hasta 92 por semana y más por mes', () => {
    expect(escalaDe('2026-12-01', '2026-12-01')).toBe('dia');
    expect(escalaDe('2026-12-01', '2026-12-31')).toBe('dia');    // 31 días
    expect(escalaDe('2026-12-01', '2027-01-01')).toBe('semana'); // 32
    expect(escalaDe('2026-10-01', '2026-12-31')).toBe('semana'); // 92
    expect(escalaDe('2026-09-30', '2026-12-31')).toBe('mes');    // 93
  });
});

describe('serieTiempo', () => {
  it('por día: un periodo por día del rango, también los vacíos', () => {
    const s = serieTiempo([V(1, '2026-12-02', [ITEM('Lotes', 1000)])], '2026-12-01', '2026-12-03');
    expect(s.escala).toBe('dia');
    expect(fechas(s)).toEqual([
      ['2026-12-01', '2026-12-01', '2026-12-01', '1 dic', 'martes 1 dic 2026'],
      ['2026-12-02', '2026-12-02', '2026-12-02', '2 dic', 'miércoles 2 dic 2026'],
      ['2026-12-03', '2026-12-03', '2026-12-03', '3 dic', 'jueves 3 dic 2026']
    ]);
    expect(sumas(s)).toEqual([
      ['2026-12-01', 0, 0, 0, 0],
      ['2026-12-02', 1, 1000, 0, 1000],
      ['2026-12-03', 0, 0, 0, 0]
    ]);
  });

  it('por semana: de lunes a domingo, cortadas en los bordes y con el año en los dos lados si cruza', () => {
    const s = serieTiempo([], '2026-12-03', '2027-01-05'); // 34 días; el 3 de diciembre es jueves
    expect(s.escala).toBe('semana');
    expect(fechas(s)).toEqual([
      ['2026-12-03', '2026-12-03', '2026-12-06', '3 dic', '3 al 6 dic 2026'],
      ['2026-12-07', '2026-12-07', '2026-12-13', '7 dic', '7 al 13 dic 2026'],
      ['2026-12-14', '2026-12-14', '2026-12-20', '14 dic', '14 al 20 dic 2026'],
      ['2026-12-21', '2026-12-21', '2026-12-27', '21 dic', '21 al 27 dic 2026'],
      ['2026-12-28', '2026-12-28', '2027-01-03', '28 dic', '28 dic 2026 al 3 ene 2027'],
      ['2027-01-04', '2027-01-04', '2027-01-05', '4 ene', '4 al 5 ene 2027']
    ]);
  });

  it('una semana de un solo día dice esa fecha; una que cambia de mes nombra los dos meses', () => {
    const s = serieTiempo([], '2026-11-01', '2026-12-06'); // 36 días; el 1 de noviembre es domingo
    expect(s.periodos).toHaveLength(6);
    expect(s.periodos[0].titulo).toBe('1 nov 2026');
    expect(s.periodos[5].titulo).toBe('30 nov al 6 dic 2026');
  });

  it('por mes: el primero y el último cortados; un mes completo lleva su nombre', () => {
    const s = serieTiempo([], '2026-01-15', '2026-12-10');
    expect(s.escala).toBe('mes');
    expect(s.periodos).toHaveLength(12);
    const f = fechas(s);
    expect([f[0], f[1], f[11]]).toEqual([
      ['2026-01', '2026-01-15', '2026-01-31', 'ene 2026', '15 al 31 ene 2026'],
      ['2026-02', '2026-02-01', '2026-02-28', 'feb 2026', 'febrero 2026'],
      ['2026-12', '2026-12-01', '2026-12-10', 'dic 2026', '1 al 10 dic 2026']
    ]);
  });

  it('suma ventas y valores por periodo; la suma de los periodos es el total; fuera del rango no cuenta', () => {
    const ventas = [
      V(1, '2026-12-01', [ITEM('Lotes', 1000), ITEM('CYM', 300, false)]),
      V(2, '2026-12-06', [ITEM('Lotes', 500)]),
      V(3, '2026-12-07', [ITEM('Lotes', 200)]),
      V(4, '2026-11-30', [ITEM('Lotes', 9999)]) // fuera del rango
    ];
    const s = serieTiempo(ventas, '2026-12-01', '2027-01-05'); // 36 días: por semana; el 1 es martes
    expect(sumas(s).slice(0, 3)).toEqual([
      ['2026-12-01', 2, 1500, 300, 1800], // 1 al 6 dic
      ['2026-12-07', 1, 200, 0, 200],
      ['2026-12-14', 0, 0, 0, 0]
    ]);
    expect(s.periodos.reduce((t, p) => t + p.total, 0)).toBe(totales(ventas.slice(0, 3)).total);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `cd "$F" && npx vitest run src/utils/__tests__/graficaVentas.spec.js`
Expected: FAIL, no encuentra `@/utils/graficaVentas`.

- [ ] **Step 3: Escribir el código**

Crear `src/utils/graficaVentas.js`:

```js
/**
 * Cálculos de las gráficas del reporte de ventas de Prenecesidad (spec 2026-12-11-graficas-ventas).
 * Solo sirven a la pantalla: el Excel no los usa, así que no tienen copia en el servidor.
 * Las fechas son días de calendario AAAA-MM-DD, sin horas ni zona horaria.
 */
import { dayjs } from '@/utils/format';
import { valoresDe, nombreMes } from '@/utils/reporteVentas';

const DIA_MS = 86400000;
const aMs = (f) => Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10)));
const aFecha = (ms) => new Date(ms).toISOString().slice(0, 10);
const sumarDias = (f, n) => aFecha(aMs(f) + n * DIA_MS);
const ultimoDelMes = (f) => aFecha(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)), 0));
const diaSemana = (f) => new Date(aMs(f)).getUTCDay(); // 0 domingo … 6 sábado
const fmt = (f, patron) => dayjs(f).format(patron);

/** Días del rango, contando los dos extremos. */
const diasEntre = (desde, hasta) => Math.round((aMs(hasta) - aMs(desde)) / DIA_MS) + 1;

/** Escala de la gráfica en el tiempo: hasta 31 días 'dia', hasta 92 'semana' y más 'mes'. */
export function escalaDe(desde, hasta) {
  const dias = diasEntre(desde, hasta);
  if (dias <= 31) return 'dia';
  if (dias <= 92) return 'semana';
  return 'mes';
}

// Periodos [inicio, fin] del rango, cortados en sus bordes. Las semanas van de lunes a domingo.
function cortes(escala, desde, hasta) {
  const lista = [];
  let inicio = desde;
  while (inicio <= hasta) {
    let fin = inicio;
    if (escala === 'semana') fin = sumarDias(inicio, (7 - diaSemana(inicio)) % 7);
    if (escala === 'mes') fin = ultimoDelMes(inicio);
    if (fin > hasta) fin = hasta;
    lista.push([inicio, fin]);
    inicio = sumarDias(fin, 1);
  }
  return lista;
}

// "3 dic 2026", "1 al 7 dic 2026", "30 nov al 6 dic 2026" o "28 dic 2026 al 3 ene 2027".
function tramo(inicio, fin) {
  if (inicio === fin) return fmt(inicio, 'D MMM YYYY');
  if (inicio.slice(0, 7) === fin.slice(0, 7)) return `${fmt(inicio, 'D')} al ${fmt(fin, 'D MMM YYYY')}`;
  if (inicio.slice(0, 4) === fin.slice(0, 4)) return `${fmt(inicio, 'D MMM')} al ${fmt(fin, 'D MMM YYYY')}`;
  return `${fmt(inicio, 'D MMM YYYY')} al ${fmt(fin, 'D MMM YYYY')}`;
}

function tituloDe(escala, inicio, fin) {
  if (escala === 'dia') return fmt(inicio, 'dddd D MMM YYYY');
  if (escala === 'mes' && inicio.slice(8) === '01' && fin === ultimoDelMes(inicio)) return nombreMes(inicio);
  return tramo(inicio, fin);
}

/**
 * Ventas por periodo: { escala, periodos }. Cada periodo:
 * { clave, desde, hasta, eje, titulo, ventas, meta, fuera_meta, total }. Hay periodo para cada
 * día, semana o mes del rango, tenga o no ventas. Una venta con fecha fuera del rango no cuenta.
 */
export function serieTiempo(ventas, desde, hasta) {
  const escala = escalaDe(desde, hasta);
  const periodos = cortes(escala, desde, hasta).map(([inicio, fin]) => ({
    clave: escala === 'mes' ? inicio.slice(0, 7) : inicio,
    desde: inicio,
    hasta: fin,
    eje: fmt(inicio, escala === 'mes' ? 'MMM YYYY' : 'D MMM'),
    titulo: tituloDe(escala, inicio, fin),
    ventas: 0,
    meta: 0,
    fuera_meta: 0,
    total: 0
  }));
  for (const v of ventas) {
    const dia = String(v.fecha).slice(0, 10);
    const p = periodos.find((x) => x.desde <= dia && dia <= x.hasta);
    if (!p) continue;
    const x = valoresDe(v.items);
    p.ventas += 1;
    p.meta += x.meta;
    p.fuera_meta += x.fuera_meta;
    p.total += x.total;
  }
  return { escala, periodos };
}
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `cd "$F" && npx vitest run src/utils/__tests__/graficaVentas.spec.js`
Expected: PASS, 6 pruebas.

- [ ] **Step 5: Commit**

```bash
cd "$F" && git add src/utils/graficaVentas.js src/utils/__tests__/graficaVentas.spec.js && git commit -m "feat(crm): periodos de las ventas por día, semana o mes para la gráfica del reporte

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 2: Barras, eje y pesos abreviados (cálculos)

**Files:**
- Modify: `src/utils/graficaVentas.js` (agregar al final)
- Test: `src/utils/__tests__/graficaVentas.spec.js` (cambiar los import y agregar al final)

**Interfaces:**
- Consumes: el archivo de la tarea 1. Las filas de `resumen(ventas, agruparPor)` de `@/utils/reporteVentas`: `{ clave, nombre, cantidad, meta, fuera_meta, total, porcentaje }`.
- Produces:
  - `barrasDe(filas, agruparPor, tope = 10)` → `{ barras, otros }`. `barras`: las filas con `filtrable` (falso por mes). `otros`: `null` o `{ nombre, grupos, cantidad, meta, fuera_meta, total, porcentaje }`.
  - `marcasEje(max)` → `{ tope, marcas }`.
  - `pesosCortos(n)` → texto como `"$ 1,2 M"`.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `src/utils/__tests__/graficaVentas.spec.js`, cambiar las dos líneas de import del principio:

```js
import { escalaDe, serieTiempo } from '@/utils/graficaVentas';
import { totales } from '@/utils/reporteVentas';
```

por:

```js
import { escalaDe, serieTiempo, barrasDe, marcasEje, pesosCortos } from '@/utils/graficaVentas';
import { totales } from '@/utils/reporteVentas';
import { fmtCOP } from '@/utils/format';
```

y agregar al final del archivo:

```js
const F = (clave, nombre, total, extra = {}) => ({
  clave, nombre, cantidad: 1, meta: total, fuera_meta: 0, total, porcentaje: null, ...extra
});

describe('barrasDe', () => {
  it('ordena por total de mayor a menor y por nombre en empate; "Sin …" compite por su total', () => {
    const r = barrasDe([F('1', 'Beta', 100), F('sin_dato', 'Sin fuente', 900), F('2', 'alfa', 100), F('3', 'Gama', 500)], 'fuente');
    expect(r.barras.map((b) => b.nombre)).toEqual(['Sin fuente', 'Gama', 'alfa', 'Beta']);
    expect(r.barras.every((b) => b.filtrable)).toBe(true);
    expect(r.otros).toBeNull();
  });

  it('con 11 grupos salen todos; con 12, los 10 primeros y Otros con la suma del resto', () => {
    const once = Array.from({ length: 11 }, (_, i) => F(String(i + 1), `Asesor ${i + 1}`, (12 - i) * 100));
    expect(barrasDe(once, 'asesor').barras).toHaveLength(11);
    expect(barrasDe(once, 'asesor').otros).toBeNull();
    const doce = [...once, F('12', 'Asesor 12', 50, { cantidad: 2, meta: 30, fuera_meta: 20 })];
    const r = barrasDe(doce, 'asesor');
    expect(r.barras.map((b) => b.clave)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    // Otros = Asesor 11 (200) + Asesor 12 (50); total general 7750; 250 / 7750 = 3 %.
    expect(r.otros).toEqual({
      nombre: 'Otros asesores (2)', grupos: 2, cantidad: 3, meta: 230, fuera_meta: 20, total: 250, porcentaje: 3
    });
  });

  it.each([
    ['fuente', 'Otras fuentes'], ['asesor', 'Otros asesores'], ['grupo', 'Otros grupos'],
    ['punto', 'Otros puntos'], ['categoria', 'Otras categorías'], ['producto', 'Otros productos'],
    ['canal', 'Otros canales'], ['origen', 'Otros orígenes']
  ])('por %s, la fila del resto se llama "%s (N)"', (agruparPor, nombre) => {
    const doce = Array.from({ length: 12 }, (_, i) => F(String(i), `G${i}`, 100 - i));
    expect(barrasDe(doce, agruparPor).otros.nombre).toBe(`${nombre} (2)`);
  });

  it('el porcentaje de Otros es null si el total general es 0', () => {
    const doce = Array.from({ length: 12 }, (_, i) => F(String(i), `G${i}`, 0));
    expect(barrasDe(doce, 'fuente').otros.porcentaje).toBeNull();
  });

  it('por mes: de enero a diciembre, todos los meses, sin Otros y sin filtrar', () => {
    const claves = ['2025-12', ...Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)];
    const filas = [...claves].reverse().map((c, i) => F(c, `mes ${c}`, (i + 1) * 10));
    const r = barrasDe(filas, 'mes');
    expect(r.barras.map((b) => b.clave)).toEqual(claves);
    expect(r.otros).toBeNull();
    expect(r.barras.some((b) => b.filtrable)).toBe(false);
  });
});

describe('marcasEje', () => {
  it('0, un paso redondo y el tope de dos pasos', () => {
    expect(marcasEje(0)).toEqual({ tope: 0, marcas: [0] });
    expect(marcasEje(1)).toEqual({ tope: 2, marcas: [0, 1, 2] });
    expect(marcasEje(37000000)).toEqual({ tope: 40000000, marcas: [0, 20000000, 40000000] });
    expect(marcasEje(40000000)).toEqual({ tope: 40000000, marcas: [0, 20000000, 40000000] });
    expect(marcasEje(41000000)).toEqual({ tope: 50000000, marcas: [0, 25000000, 50000000] });
  });
});

describe('pesosCortos', () => {
  const P = fmtCOP(0).slice(0, -1); // "$ " tal como lo escribe fmtCOP

  it('pesos, miles o millones según el valor ya redondeado', () => {
    expect(pesosCortos(0)).toBe(fmtCOP(0));
    expect(pesosCortos(500)).toBe(fmtCOP(500));
    expect(pesosCortos(850000)).toBe(`${P}850 mil`);
    expect(pesosCortos(999600)).toBe(`${P}1 M`);
    expect(pesosCortos(1200000)).toBe(`${P}1,2 M`);
    expect(pesosCortos(40000000)).toBe(`${P}40 M`);
  });
});
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `cd "$F" && npx vitest run src/utils/__tests__/graficaVentas.spec.js`
Expected: FAIL, `barrasDe`, `marcasEje` y `pesosCortos` no existen.

- [ ] **Step 3: Escribir el código**

En `src/utils/graficaVentas.js`, cambiar la línea

```js
import { dayjs } from '@/utils/format';
```

por

```js
import { dayjs, fmtCOP } from '@/utils/format';
```

y agregar al final del archivo:

```js
const OTROS = {
  fuente: 'Otras fuentes',
  asesor: 'Otros asesores',
  grupo: 'Otros grupos',
  punto: 'Otros puntos',
  categoria: 'Otras categorías',
  producto: 'Otros productos',
  canal: 'Otros canales',
  origen: 'Otros orígenes'
};
const COLADOR = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/**
 * Barras de la agrupación a partir de las filas de `resumen`: { barras, otros }.
 * Por mes van de enero a diciembre, todas y sin filtrar. Por lo demás, total de mayor a menor
 * y, en empate, por nombre; las filas "Sin …" compiten por su total. Con más de tope + 1 grupos
 * salen los `tope` primeros y `otros` suma el resto: { nombre, grupos, cantidad, meta,
 * fuera_meta, total, porcentaje }, con porcentaje entero sobre el total general (null si es 0).
 */
export function barrasDe(filas, agruparPor, tope = 10) {
  if (agruparPor === 'mes') {
    const barras = [...filas].sort((a, b) => (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0));
    return { barras: barras.map((f) => ({ ...f, filtrable: false })), otros: null };
  }
  const orden = [...filas]
    .sort((a, b) => b.total - a.total || COLADOR.compare(a.nombre, b.nombre))
    .map((f) => ({ ...f, filtrable: true }));
  if (orden.length <= tope + 1) return { barras: orden, otros: null };
  const resto = orden.slice(tope);
  const suma = (k) => resto.reduce((s, f) => s + f[k], 0);
  const general = filas.reduce((s, f) => s + f.total, 0);
  const total = suma('total');
  return {
    barras: orden.slice(0, tope),
    otros: {
      nombre: `${OTROS[agruparPor]} (${resto.length})`,
      grupos: resto.length,
      cantidad: suma('cantidad'),
      meta: suma('meta'),
      fuera_meta: suma('fuera_meta'),
      total,
      porcentaje: general ? Math.round((total / general) * 100) : null
    }
  };
}

/**
 * Marcas del eje vertical: { tope, marcas }. El paso es el menor de la forma {1; 2; 2,5; 5} × 10^k
 * (k ≥ 0) tal que dos pasos alcancen el máximo; las marcas son 0, un paso y el tope (dos pasos).
 */
export function marcasEje(max) {
  if (!(max > 0)) return { tope: 0, marcas: [0] };
  for (let base = 1; ; base *= 10) {
    for (const m of [1, 2, 2.5, 5]) {
      const paso = m * base;
      if (2 * paso >= max) return { tope: 2 * paso, marcas: [0, paso, 2 * paso] };
    }
  }
}

const PREFIJO = fmtCOP(0).slice(0, -1); // "$ " tal como lo escribe fmtCOP
const UN_DECIMAL = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

/** Pesos abreviados: "$ 500", "$ 850 mil", "$ 1,2 M". La unidad se elige después de redondear. */
export function pesosCortos(n) {
  if (n < 1000) return fmtCOP(n);
  const miles = Math.round(n / 1000);
  if (miles < 1000) return `${PREFIJO}${miles} mil`;
  return `${PREFIJO}${UN_DECIMAL.format(Math.round(n / 100000) / 10)} M`;
}
```

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `cd "$F" && npx vitest run src/utils/__tests__/graficaVentas.spec.js`
Expected: PASS, 20 pruebas.

- [ ] **Step 5: Commit**

```bash
cd "$F" && git add src/utils/graficaVentas.js src/utils/__tests__/graficaVentas.spec.js && git commit -m "feat(crm): barras con Otros, marcas del eje y pesos abreviados para las gráficas de ventas

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 3: Gráfica de ventas en el tiempo

**Files:**
- Modify: `tailwind.config.js` (colores `grafica`)
- Create: `src/components/reportes/LeyendaMeta.vue`
- Create: `src/components/reportes/GraficaVentasTiempo.vue`
- Test: `src/components/reportes/__tests__/GraficaVentasTiempo.spec.js`

**Interfaces:**
- Consumes: `marcasEje(max)` y `pesosCortos(n)` de `@/utils/graficaVentas` (tarea 2); `fmtCOP` y `fmtNumero` de `@/utils/format`.
- Produces:
  - `<LeyendaMeta />` sin props (la usa también la tarea 4).
  - `<GraficaVentasTiempo :serie="{ escala, periodos }" />`, con la forma de `serieTiempo` (tarea 1).
  - `data-testid`: `grafica-tiempo`, `grafica-tiempo-titulo`, `btn-ver-tabla`, `leyenda`, `marca-eje`, `columnas`, `columna-<clave>`, `tramo-meta`, `tramo-fuera_meta`, `cuadrito`, `anuncio`, `fecha-eje`, `tabla-tiempo`, `fila-tiempo`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `src/components/reportes/__tests__/GraficaVentasTiempo.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { describe, it, expect } from 'vitest';
import { fmtCOP } from '@/utils/format';
import GraficaVentasTiempo from '@/components/reportes/GraficaVentasTiempo.vue';

const P = (clave, meta, fuera_meta, ventas = 1) => ({
  clave, desde: clave, hasta: clave, eje: `eje ${clave}`, titulo: `título ${clave}`,
  ventas, meta, fuera_meta, total: meta + fuera_meta
});
// Máximo 20 M: el eje va 0, 10 M y 20 M.
const SERIE = { escala: 'semana', periodos: [P('a', 20000000, 0, 3), P('b', 10000000, 10000000, 1), P('c', 0, 0, 0)] };
const montar = (serie = SERIE) => mount(GraficaVentasTiempo, { props: { serie } });
const PESOS = fmtCOP(0).slice(0, -1); // "$ " tal como lo escribe fmtCOP
const titulo = (w) => w.find('[data-testid="grafica-tiempo-titulo"]').text();
const tramos = (w, clave) => w.find(`[data-testid="columna-${clave}"]`).findAll('[data-testid^="tramo-"]');
const cuadrito = (w) => w.find('[data-testid="cuadrito"]');

describe('GraficaVentasTiempo', () => {
  it('título según la escala, una columna por periodo y el eje en pesos abreviados', () => {
    const w = montar();
    expect(titulo(w)).toBe('Ventas por semana');
    expect(w.findAll('[data-testid^="columna-"]')).toHaveLength(3);
    expect(w.findAll('[data-testid="marca-eje"]').map((m) => m.text())).toEqual([fmtCOP(0), `${PESOS}10 M`, `${PESOS}20 M`]);
    expect(titulo(montar({ escala: 'dia', periodos: [P('a', 1, 0)] }))).toBe('Ventas por día');
    expect(titulo(montar({ escala: 'mes', periodos: [P('a', 1, 0)] }))).toBe('Ventas por mes');
  });

  it('alturas proporcionales al tope, con lo que suma a la meta abajo y en su color', () => {
    const w = montar();
    expect(tramos(w, 'a').map((t) => [t.attributes('data-testid'), t.element.style.height])).toEqual([['tramo-meta', '100%']]);
    expect(tramos(w, 'b').map((t) => [t.attributes('data-testid'), t.element.style.height])).toEqual([
      ['tramo-fuera_meta', '50%'], ['tramo-meta', '50%']
    ]);
    expect(tramos(w, 'c')).toHaveLength(0);
    expect(tramos(w, 'a')[0].classes()).toContain('bg-grafica-meta');
    expect(tramos(w, 'b')[0].classes()).toContain('bg-grafica-fuera');
  });

  it('todo en $0: el eje solo dice $0 y no hay tramos', () => {
    const w = montar({ escala: 'dia', periodos: [P('a', 0, 0, 0), P('b', 0, 0, 0)] });
    expect(w.findAll('[data-testid="marca-eje"]').map((m) => m.text())).toEqual([fmtCOP(0)]);
    expect(w.findAll('[data-testid^="tramo-"]')).toHaveLength(0);
  });

  it('el cuadrito sale al pasar el mouse por la columna y se va al salir de la gráfica', async () => {
    const w = montar();
    await w.find('[data-testid="columna-b"]').trigger('mouseenter');
    const texto = cuadrito(w).text();
    expect(texto).toContain('título b');
    expect(texto).toContain(`Suma a la meta ${fmtCOP(10000000)}`);
    expect(texto).toContain(`No suma ${fmtCOP(10000000)}`);
    expect(texto).toContain(`Total ${fmtCOP(20000000)} · 1 venta`);
    await w.find('[data-testid="columna-a"]').trigger('mouseenter');
    expect(cuadrito(w).text()).toContain('3 ventas');
    await w.find('[data-testid="columnas"]').trigger('mouseleave');
    expect(cuadrito(w).exists()).toBe(false);
  });

  it('con el teclado: al entrar la primera columna; flechas, Inicio, Fin y Escape', async () => {
    const w = montar();
    const g = w.find('[data-testid="columnas"]');
    const activo = () => cuadrito(w).find('p').text();
    await g.trigger('focus');
    expect(activo()).toBe('título a');
    expect(w.find('[data-testid="anuncio"]').text())
      .toBe(`título a: suma a la meta ${fmtCOP(20000000)}, no suma ${fmtCOP(0)}, total ${fmtCOP(20000000)}, 3 ventas`);
    await g.trigger('keydown', { key: 'ArrowLeft' });
    expect(activo()).toBe('título a');
    await g.trigger('keydown', { key: 'ArrowRight' });
    expect(activo()).toBe('título b');
    await g.trigger('keydown', { key: 'End' });
    expect(activo()).toBe('título c');
    await g.trigger('keydown', { key: 'ArrowRight' });
    expect(activo()).toBe('título c');
    await g.trigger('keydown', { key: 'Home' });
    expect(activo()).toBe('título a');
    await g.trigger('keydown', { key: 'Escape' });
    expect(cuadrito(w).exists()).toBe(false);
    expect(w.find('[data-testid="anuncio"]').text()).toBe('');
  });

  it('al salir y volver con Tab sigue en la última columna activa', async () => {
    const w = montar();
    const g = w.find('[data-testid="columnas"]');
    await g.trigger('focus');
    await g.trigger('keydown', { key: 'ArrowRight' });
    await g.trigger('blur');
    expect(cuadrito(w).exists()).toBe(false);
    await g.trigger('focus');
    expect(cuadrito(w).find('p').text()).toBe('título b');
  });

  it('otra serie quita el cuadrito', async () => {
    const w = montar();
    await w.find('[data-testid="columna-a"]').trigger('mouseenter');
    await w.setProps({ serie: { escala: 'semana', periodos: [P('x', 5, 0)] } });
    expect(cuadrito(w).exists()).toBe(false);
  });

  it('a lo sumo 5 fechas bajo el eje: la primera y luego cada ceil(n / 5) columnas', () => {
    const doce = Array.from({ length: 12 }, (_, i) => P(`p${i}`, 1, 0));
    expect(montar({ escala: 'mes', periodos: doce }).findAll('[data-testid="fecha-eje"]').map((f) => f.text()))
      .toEqual(['eje p0', 'eje p3', 'eje p6', 'eje p9']);
    expect(montar().findAll('[data-testid="fecha-eje"]').map((f) => f.text())).toEqual(['eje a', 'eje b', 'eje c']);
  });

  it('Ver tabla muestra los periodos con sus cifras y Ocultar tabla la quita', async () => {
    const w = montar();
    expect(w.find('[data-testid="tabla-tiempo"]').exists()).toBe(false);
    const b = w.find('[data-testid="btn-ver-tabla"]');
    expect(b.text()).toBe('Ver tabla');
    expect(b.attributes('aria-expanded')).toBe('false');
    await b.trigger('click');
    expect(b.text()).toBe('Ocultar tabla');
    expect(b.attributes('aria-expanded')).toBe('true');
    expect(w.findAll('[data-testid="tabla-tiempo"] th').map((t) => t.text()))
      .toEqual(['Periodo', 'Ventas', 'Suma a la meta', 'No suma', 'Total']);
    expect(w.findAll('[data-testid="fila-tiempo"]').map((f) => f.findAll('td').map((td) => td.text()))).toEqual([
      ['título a', '3', fmtCOP(20000000), fmtCOP(0), fmtCOP(20000000)],
      ['título b', '1', fmtCOP(10000000), fmtCOP(10000000), fmtCOP(20000000)],
      ['título c', '0', fmtCOP(0), fmtCOP(0), fmtCOP(0)]
    ]);
    await b.trigger('click');
    expect(w.find('[data-testid="tabla-tiempo"]').exists()).toBe(false);
  });

  it('la leyenda nombra las dos series', () => {
    expect(montar().find('[data-testid="leyenda"]').text().replace(/\s+/g, ' ')).toBe('Suma a la meta No suma a la meta');
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `cd "$F" && npx vitest run src/components/reportes/__tests__/GraficaVentasTiempo.spec.js`
Expected: FAIL, no encuentra `GraficaVentasTiempo.vue`.

- [ ] **Step 3: Agregar los colores de las series a Tailwind**

En `tailwind.config.js`, reemplazar:

```js
          svc:    '#0f766e'    // teal-700 (servicio al cliente / call center)
        }
      },
```

por:

```js
          svc:    '#0f766e'    // teal-700 (servicio al cliente / call center)
        },

        // Series de las gráficas del reporte de ventas (validadas para daltonismo y contraste)
        grafica: {
          meta:  '#00875c',    // suma a la meta (verde de la marca)
          fuera: '#257de0'     // no suma a la meta
        }
      },
```

- [ ] **Step 4: Crear la leyenda**

Crear `src/components/reportes/LeyendaMeta.vue`:

```vue
<script setup>
/** Leyenda de las gráficas de ventas: el color de lo que suma a la meta y el de lo que no. */
</script>

<template>
  <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text2" data-testid="leyenda">
    <li class="flex items-center gap-1.5">
      <span class="h-2.5 w-2.5 rounded-sm bg-grafica-meta" aria-hidden="true" />Suma a la meta
    </li>
    <li class="flex items-center gap-1.5">
      <span class="h-2.5 w-2.5 rounded-sm bg-grafica-fuera" aria-hidden="true" />No suma a la meta
    </li>
  </ul>
</template>
```

- [ ] **Step 5: Crear la gráfica**

Crear `src/components/reportes/GraficaVentasTiempo.vue`:

```vue
<script setup>
/**
 * GraficaVentasTiempo.vue — ventas por día, semana o mes (spec 2026-12-11-graficas-ventas).
 * Cada columna apila lo que suma a la meta (abajo) y lo que no (encima). La gráfica es un solo
 * punto de Tab: las flechas recorren las columnas y el cuadrito muestra sus cifras, que también
 * se anuncian a los lectores de pantalla. "Ver tabla" muestra los mismos números.
 */
import { ref, computed, watch } from 'vue';
import { fmtCOP, fmtNumero } from '@/utils/format';
import { marcasEje, pesosCortos } from '@/utils/graficaVentas';
import LeyendaMeta from '@/components/reportes/LeyendaMeta.vue';

const props = defineProps({
  serie: { type: Object, required: true } // { escala, periodos } de serieTiempo
});

const TITULOS = { dia: 'Ventas por día', semana: 'Ventas por semana', mes: 'Ventas por mes' };
const MAX_FECHAS = 5;

const titulo = computed(() => TITULOS[props.serie.escala]);
const periodos = computed(() => props.serie.periodos);
const eje = computed(() => marcasEje(Math.max(0, ...periodos.value.map((p) => p.total))));
const cada = computed(() => Math.ceil(periodos.value.length / MAX_FECHAS));
const activo = ref(null);  // índice de la columna con cuadrito
const ultimo = ref(0);     // última columna activa, para volver a ella con el teclado
const verTabla = ref(false);

// Otra serie (otro rango u otros filtros) empieza sin cuadrito.
watch(periodos, () => {
  activo.value = null;
  ultimo.value = 0;
});

/** Altura en % del alto de la gráfica. */
const alto = (valor) => (eje.value.tope ? (valor / eje.value.tope) * 100 : 0);
const conFecha = (i) => i % cada.value === 0;
const ventasTexto = (n) => (n === 1 ? '1 venta' : `${fmtNumero(n)} ventas`);

const cuadrito = computed(() => (activo.value === null ? null : periodos.value[activo.value]));
const anuncio = computed(() => {
  const p = cuadrito.value;
  if (!p) return '';
  return `${p.titulo}: suma a la meta ${fmtCOP(p.meta)}, no suma ${fmtCOP(p.fuera_meta)}, total ${fmtCOP(p.total)}, ${ventasTexto(p.ventas)}`;
});
// El cuadrito se alinea a la izquierda en el primer tercio, a la derecha en el último y centrado en medio.
const posicion = computed(() => {
  const n = periodos.value.length;
  const i = activo.value;
  const centro = ((i + 0.5) / n) * 100;
  if (centro < 100 / 3) return { left: `${(i / n) * 100}%` };
  if (centro > 200 / 3) return { right: `${((n - i - 1) / n) * 100}%` };
  return { left: `${centro}%`, transform: 'translateX(-50%)' };
});

function activar(i) {
  activo.value = i;
  ultimo.value = i;
}

function alEnfocar() {
  if (activo.value === null) activar(Math.min(ultimo.value, periodos.value.length - 1));
}

function teclas(e) {
  const n = periodos.value.length;
  const i = activo.value ?? ultimo.value;
  const destino = { ArrowRight: Math.min(i + 1, n - 1), ArrowLeft: Math.max(i - 1, 0), Home: 0, End: n - 1 }[e.key];
  if (destino !== undefined) {
    e.preventDefault();
    activar(destino);
  } else if (e.key === 'Escape') {
    activo.value = null;
  }
}
</script>

<template>
  <div class="rounded-sv border border-text3/15 bg-white p-3" data-testid="grafica-tiempo">
    <div class="mb-1 flex items-center justify-between gap-2">
      <h3 class="text-sm font-semibold text-text1" data-testid="grafica-tiempo-titulo">{{ titulo }}</h3>
      <button type="button" data-testid="btn-ver-tabla" :aria-expanded="String(verTabla)"
              class="rounded-sm text-xs font-semibold text-gold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              @click="verTabla = !verTabla">{{ verTabla ? 'Ocultar tabla' : 'Ver tabla' }}</button>
    </div>
    <LeyendaMeta class="mb-2" />

    <div class="flex gap-2">
      <div class="relative h-40 w-14 shrink-0 text-[11px] tabular-nums text-text3" aria-hidden="true">
        <span v-for="m in eje.marcas" :key="m" data-testid="marca-eje"
              class="absolute right-0 translate-y-1/2 whitespace-nowrap" :style="{ bottom: `${alto(m)}%` }">{{ pesosCortos(m) }}</span>
      </div>

      <div class="relative min-w-0 flex-1">
        <div class="relative h-40 border-b border-text3/30">
          <div v-for="m in eje.marcas.slice(1)" :key="m" aria-hidden="true"
               class="absolute inset-x-0 border-t border-text3/10" :style="{ bottom: `${alto(m)}%` }" />
          <div data-testid="columnas" tabindex="0" role="group"
               :aria-label="`${titulo}. Use las flechas para recorrer los periodos.`"
               class="absolute inset-0 flex items-end gap-0.5 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gold sm:gap-1"
               @keydown="teclas" @focus="alEnfocar" @blur="activo = null" @mouseleave="activo = null">
            <div v-for="(p, i) in periodos" :key="p.clave" :data-testid="`columna-${p.clave}`"
                 class="flex h-full min-w-0 flex-1 flex-col justify-end rounded-sm"
                 :class="activo === i ? 'ring-2 ring-gold/50' : ''" @mouseenter="activar(i)">
              <div v-if="p.fuera_meta > 0" data-testid="tramo-fuera_meta" class="w-full shrink-0 rounded-t bg-grafica-fuera"
                   :style="{ height: `${alto(p.fuera_meta)}%` }" />
              <div v-if="p.meta > 0 && p.fuera_meta > 0" class="h-0.5 w-full shrink-0" aria-hidden="true" />
              <div v-if="p.meta > 0" data-testid="tramo-meta" class="w-full shrink-0 bg-grafica-meta"
                   :class="p.fuera_meta > 0 ? '' : 'rounded-t'" :style="{ height: `${alto(p.meta)}%` }" />
            </div>
          </div>
          <div v-if="cuadrito" data-testid="cuadrito" :style="posicion"
               class="pointer-events-none absolute top-0 z-10 w-max max-w-[15rem] rounded-sv border border-text3/20 bg-white px-2.5 py-1.5 text-xs text-text2 shadow-md">
            <p class="font-semibold text-text1">{{ cuadrito.titulo }}</p>
            <p>Suma a la meta {{ fmtCOP(cuadrito.meta) }}</p>
            <p>No suma {{ fmtCOP(cuadrito.fuera_meta) }}</p>
            <p class="text-text1">Total {{ fmtCOP(cuadrito.total) }} · {{ ventasTexto(cuadrito.ventas) }}</p>
          </div>
        </div>
        <div class="mt-1 flex h-4 gap-0.5 text-[11px] text-text3 sm:gap-1" aria-hidden="true">
          <div v-for="(p, i) in periodos" :key="p.clave" class="relative min-w-0 flex-1">
            <span v-if="conFecha(i)" data-testid="fecha-eje" class="absolute top-0 whitespace-nowrap"
                  :class="i > periodos.length * 0.8 ? 'right-0' : 'left-0'">{{ p.eje }}</span>
          </div>
        </div>
      </div>
    </div>
    <p class="sr-only" aria-live="polite" data-testid="anuncio">{{ anuncio }}</p>

    <div v-if="verTabla" class="mt-3 overflow-x-auto">
      <table data-testid="tabla-tiempo" class="w-full text-xs tabular-nums">
        <thead>
          <tr class="text-left text-text3">
            <th scope="col" class="py-1 pr-2 font-semibold">Periodo</th>
            <th scope="col" class="px-2 py-1 text-right font-semibold">Ventas</th>
            <th scope="col" class="px-2 py-1 text-right font-semibold">Suma a la meta</th>
            <th scope="col" class="px-2 py-1 text-right font-semibold">No suma</th>
            <th scope="col" class="py-1 pl-2 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in periodos" :key="p.clave" data-testid="fila-tiempo" class="border-t border-text3/10 text-text2">
            <td class="whitespace-nowrap py-1 pr-2">{{ p.titulo }}</td>
            <td class="px-2 py-1 text-right">{{ fmtNumero(p.ventas) }}</td>
            <td class="px-2 py-1 text-right">{{ fmtCOP(p.meta) }}</td>
            <td class="px-2 py-1 text-right">{{ fmtCOP(p.fuera_meta) }}</td>
            <td class="py-1 pl-2 text-right">{{ fmtCOP(p.total) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
```

- [ ] **Step 6: Correr la prueba y ver que pasa**

Run: `cd "$F" && npx vitest run src/components/reportes/__tests__/GraficaVentasTiempo.spec.js`
Expected: PASS, 10 pruebas.

- [ ] **Step 7: Commit**

```bash
cd "$F" && git add tailwind.config.js src/components/reportes/LeyendaMeta.vue src/components/reportes/GraficaVentasTiempo.vue src/components/reportes/__tests__/GraficaVentasTiempo.spec.js && git commit -m "feat(crm): gráfica de ventas en el tiempo con cuadrito, teclado y tabla

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 4: Gráfica de ventas por la agrupación

**Files:**
- Create: `src/components/reportes/GraficaVentasGrupos.vue`
- Test: `src/components/reportes/__tests__/GraficaVentasGrupos.spec.js`

**Interfaces:**
- Consumes: `<LeyendaMeta />` (tarea 3); `pesosCortos(n)` de `@/utils/graficaVentas`; `AGRUPACIONES` (`[{ value, label }]`) y `porProducto(agruparPor)` de `@/utils/reporteVentas`; `fmtCOP` y `fmtNumero` de `@/utils/format`.
- Produces:
  - `<GraficaVentasGrupos :barras :otros :agrupar-por @filtrar="(clave) => …" />`, con `barras` y `otros` de `barrasDe` (tarea 2).
  - `data-testid`: `grafica-grupos`, `grafica-grupos-titulo`, `barra-<clave>`, `barra-otros`, `nombre-barra`, `tramo-meta`, `tramo-fuera_meta`, `total-barra`, `cuadrito`, `anuncio`, `nota-clic`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `src/components/reportes/__tests__/GraficaVentasGrupos.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { describe, it, expect } from 'vitest';
import { fmtCOP } from '@/utils/format';
import GraficaVentasGrupos from '@/components/reportes/GraficaVentasGrupos.vue';

const B = (clave, nombre, meta, fuera_meta, extra = {}) => ({
  clave, nombre, cantidad: 2, meta, fuera_meta, total: meta + fuera_meta, porcentaje: 40, filtrable: true, ...extra
});
// Referido es la mayor (4 M): mide el 100 %.
const BARRAS = [
  B('7', 'Referido', 3000000, 1000000),
  B('sin_dato', 'Sin fuente', 2000000, 0, { cantidad: 1, porcentaje: 20 })
];
const OTROS = { nombre: 'Otras fuentes (3)', grupos: 3, cantidad: 4, meta: 0, fuera_meta: 1000000, total: 1000000, porcentaje: 10 };
const montar = (props = {}) => mount(GraficaVentasGrupos, { props: { barras: BARRAS, otros: null, agruparPor: 'fuente', ...props } });
const PESOS = fmtCOP(0).slice(0, -1); // "$ " tal como lo escribe fmtCOP
const titulo = (w) => w.find('[data-testid="grafica-grupos-titulo"]').text();
const nombres = (w) => w.findAll('[data-testid="nombre-barra"]').map((n) => n.text());
const tramos = (w, id) => w.find(`[data-testid="${id}"]`).findAll('[data-testid^="tramo-"]')
  .map((t) => [t.attributes('data-testid'), t.element.style.width]);
const cuadrito = (w) => w.find('[data-testid="cuadrito"]');

describe('GraficaVentasGrupos', () => {
  it('título por la agrupación, una fila por barra, Otros al final y el total abreviado', () => {
    const w = montar({ otros: OTROS });
    expect(titulo(w)).toBe('Por fuente');
    expect(nombres(w)).toEqual(['Referido', 'Sin fuente', 'Otras fuentes (3)']);
    expect(w.findAll('[data-testid="total-barra"]').map((t) => t.text())).toEqual([`${PESOS}4 M`, `${PESOS}2 M`, `${PESOS}1 M`]);
    expect(titulo(montar({ agruparPor: 'categoria' }))).toBe('Por categoría');
  });

  it('anchos proporcionales a la barra mayor, cada tramo en su color', () => {
    const w = montar({ otros: OTROS });
    expect(tramos(w, 'barra-7')).toEqual([['tramo-meta', '75%'], ['tramo-fuera_meta', '25%']]);
    expect(tramos(w, 'barra-sin_dato')).toEqual([['tramo-meta', '50%']]);
    expect(tramos(w, 'barra-otros')).toEqual([['tramo-fuera_meta', '25%']]);
    expect(w.find('[data-testid="barra-7"] [data-testid="tramo-meta"]').classes()).toContain('bg-grafica-meta');
    expect(w.find('[data-testid="barra-7"] [data-testid="tramo-fuera_meta"]').classes()).toContain('bg-grafica-fuera');
  });

  it('una barra filtrable es un botón con nombre accesible; el clic emite filtrar con su clave', async () => {
    const w = montar({ otros: OTROS });
    const b = w.find('[data-testid="barra-7"]');
    expect(b.element.tagName).toBe('BUTTON');
    expect(b.attributes('type')).toBe('button'); // Enter y Espacio lo activan como a todo botón
    expect(b.attributes('aria-label')).toBe('Filtrar por Fuente: Referido');
    await b.trigger('click');
    await w.find('[data-testid="barra-sin_dato"]').trigger('click');
    expect(w.emitted('filtrar')).toEqual([['7'], ['sin_dato']]);
    expect(w.find('[data-testid="nota-clic"]').text()).toBe('Clic en una barra para filtrar');
  });

  it('Otros y las barras de Mes no filtran ni son botones, pero se alcanzan con Tab', async () => {
    const w = montar({ otros: OTROS });
    const o = w.find('[data-testid="barra-otros"]');
    expect(o.element.tagName).toBe('DIV');
    expect(o.attributes('tabindex')).toBe('0');
    expect(o.attributes('aria-label')).toBeUndefined();
    await o.trigger('click');
    expect(w.emitted('filtrar')).toBeUndefined();

    const m = montar({
      agruparPor: 'mes',
      barras: [B('2026-11', 'noviembre 2026', 1, 0, { filtrable: false }), B('2026-12', 'diciembre 2026', 2, 0, { filtrable: false })]
    });
    expect(titulo(m)).toBe('Por mes');
    const dic = m.find('[data-testid="barra-2026-12"]');
    expect(dic.element.tagName).toBe('DIV');
    await dic.trigger('click');
    expect(m.emitted('filtrar')).toBeUndefined();
    expect(m.find('[data-testid="nota-clic"]').exists()).toBe(false);
  });

  it('el cuadrito sale con el mouse y con el foco: cifras, ventas o unidades y el porcentaje', async () => {
    const w = montar({ otros: OTROS });
    await w.find('[data-testid="barra-7"]').trigger('mouseenter');
    const texto = cuadrito(w).text();
    expect(texto).toContain('Referido');
    expect(texto).toContain(`Suma a la meta ${fmtCOP(3000000)}`);
    expect(texto).toContain(`No suma ${fmtCOP(1000000)}`);
    expect(texto).toContain(`Total ${fmtCOP(4000000)} · 2 ventas`);
    expect(texto).toContain('40 % del total');
    await w.find('[data-testid="barra-7"]').trigger('mouseleave');
    expect(cuadrito(w).exists()).toBe(false);

    await w.find('[data-testid="barra-sin_dato"]').trigger('focus');
    expect(cuadrito(w).text()).toContain(`Total ${fmtCOP(2000000)} · 1 venta`);
    expect(w.find('[data-testid="anuncio"]').text())
      .toBe(`Sin fuente: suma a la meta ${fmtCOP(2000000)}, no suma ${fmtCOP(0)}, total ${fmtCOP(2000000)}, 1 venta, 20 % del total`);
    await w.find('[data-testid="barra-sin_dato"]').trigger('blur');
    expect(cuadrito(w).exists()).toBe(false);

    const u = montar({ agruparPor: 'producto', barras: [B('5', 'Lote', 1000, 0, { cantidad: 3, porcentaje: null })] });
    await u.find('[data-testid="barra-5"]').trigger('focus');
    expect(cuadrito(u).text()).toContain('3 unidades');
    expect(cuadrito(u).text()).not.toContain('% del total');
  });

  it('todo en $0: las barras no tienen tramos y el total dice $0', () => {
    const w = montar({ barras: [B('7', 'Referido', 0, 0, { porcentaje: null })] });
    expect(w.findAll('[data-testid^="tramo-"]')).toHaveLength(0);
    expect(w.find('[data-testid="total-barra"]').text()).toBe(fmtCOP(0));
  });

  it('otras barras quitan el cuadrito', async () => {
    const w = montar();
    await w.find('[data-testid="barra-7"]').trigger('mouseenter');
    await w.setProps({ barras: [B('8', 'Telemercadeo', 1000, 0)] });
    expect(cuadrito(w).exists()).toBe(false);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `cd "$F" && npx vitest run src/components/reportes/__tests__/GraficaVentasGrupos.spec.js`
Expected: FAIL, no encuentra `GraficaVentasGrupos.vue`.

- [ ] **Step 3: Crear la gráfica**

Crear `src/components/reportes/GraficaVentasGrupos.vue`:

```vue
<script setup>
/**
 * GraficaVentasGrupos.vue — barras de la agrupación elegida (spec 2026-12-11-graficas-ventas).
 * Cada barra parte su total en lo que suma a la meta y lo que no. Las filas filtrables son
 * botones: el clic avisa la clave del grupo con `filtrar`. Las de Mes y la de "Otros" no
 * filtran, pero se alcanzan con Tab para ver su cuadrito.
 */
import { ref, computed, watch } from 'vue';
import { fmtCOP, fmtNumero } from '@/utils/format';
import { AGRUPACIONES, porProducto } from '@/utils/reporteVentas';
import { pesosCortos } from '@/utils/graficaVentas';
import LeyendaMeta from '@/components/reportes/LeyendaMeta.vue';

const props = defineProps({
  barras: { type: Array, required: true },  // barrasDe(…).barras
  otros: { type: Object, default: null },   // barrasDe(…).otros
  agruparPor: { type: String, required: true }
});
const emit = defineEmits(['filtrar']);

const CLAVE_OTROS = '__otros';

const etiqueta = computed(() => AGRUPACIONES.find((a) => a.value === props.agruparPor).label);
const filas = computed(() => (props.otros
  ? [...props.barras, { ...props.otros, clave: CLAVE_OTROS, filtrable: false }]
  : props.barras));
const mayor = computed(() => Math.max(0, ...filas.value.map((f) => f.total)));
const hayFiltrables = computed(() => props.barras.some((b) => b.filtrable));
const activa = ref(null);  // clave de la fila con cuadrito

// Otras barras (otros filtros u otra agrupación) empiezan sin cuadrito.
watch(filas, () => { activa.value = null; });

/** Ancho en % del largo de la barra mayor. */
const ancho = (valor) => (mayor.value ? (valor / mayor.value) * 100 : 0);
const plural = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${fmtNumero(n)} ${varios}`);
const cantidadTexto = (n) => (porProducto(props.agruparPor) ? plural(n, 'unidad', 'unidades') : plural(n, 'venta', 'ventas'));
const testid = (f) => (f.clave === CLAVE_OTROS ? 'barra-otros' : `barra-${f.clave}`);

const cuadrito = computed(() => filas.value.find((f) => f.clave === activa.value) || null);
const anuncio = computed(() => {
  const f = cuadrito.value;
  if (!f) return '';
  const pct = f.porcentaje === null ? '' : `, ${f.porcentaje} % del total`;
  return `${f.nombre}: suma a la meta ${fmtCOP(f.meta)}, no suma ${fmtCOP(f.fuera_meta)}, total ${fmtCOP(f.total)}, ${cantidadTexto(f.cantidad)}${pct}`;
});

function elegir(f) {
  if (f.filtrable) emit('filtrar', f.clave);
}
</script>

<template>
  <div class="rounded-sv border border-text3/15 bg-white p-3" data-testid="grafica-grupos">
    <h3 class="mb-1 text-sm font-semibold text-text1" data-testid="grafica-grupos-titulo">Por {{ etiqueta.toLowerCase() }}</h3>
    <LeyendaMeta class="mb-2" />
    <ul class="space-y-0.5">
      <li v-for="f in filas" :key="f.clave" class="relative">
        <component :is="f.filtrable ? 'button' : 'div'" :type="f.filtrable ? 'button' : undefined"
                   :tabindex="f.filtrable ? undefined : 0" :data-testid="testid(f)"
                   :aria-label="f.filtrable ? `Filtrar por ${etiqueta}: ${f.nombre}` : undefined"
                   class="grid w-full grid-cols-[minmax(0,8rem)_minmax(0,1fr)_4.5rem] items-center gap-2 rounded-sm px-1 py-1 text-left text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                   :class="f.filtrable ? 'cursor-pointer hover:bg-text3/5' : ''"
                   @click="elegir(f)" @mouseenter="activa = f.clave" @mouseleave="activa = null"
                   @focus="activa = f.clave" @blur="activa = null">
          <span class="truncate" :class="f.clave === CLAVE_OTROS ? 'text-text2' : 'text-text1'" data-testid="nombre-barra">{{ f.nombre }}</span>
          <span class="flex h-3 min-w-0">
            <span v-if="f.meta > 0" data-testid="tramo-meta" class="h-full rounded-l bg-grafica-meta"
                  :class="f.fuera_meta > 0 ? '' : 'rounded-r'" :style="{ width: `${ancho(f.meta)}%` }" />
            <span v-if="f.meta > 0 && f.fuera_meta > 0" class="h-full w-0.5 shrink-0" aria-hidden="true" />
            <span v-if="f.fuera_meta > 0" data-testid="tramo-fuera_meta" class="h-full rounded-r bg-grafica-fuera"
                  :class="f.meta > 0 ? '' : 'rounded-l'" :style="{ width: `${ancho(f.fuera_meta)}%` }" />
          </span>
          <span class="text-right tabular-nums text-text2" data-testid="total-barra">{{ pesosCortos(f.total) }}</span>
        </component>
        <div v-if="activa === f.clave" data-testid="cuadrito"
             class="pointer-events-none absolute left-1 top-full z-10 w-max max-w-[16rem] rounded-sv border border-text3/20 bg-white px-2.5 py-1.5 text-xs text-text2 shadow-md">
          <p class="font-semibold text-text1">{{ f.nombre }}</p>
          <p>Suma a la meta {{ fmtCOP(f.meta) }}</p>
          <p>No suma {{ fmtCOP(f.fuera_meta) }}</p>
          <p class="text-text1">Total {{ fmtCOP(f.total) }} · {{ cantidadTexto(f.cantidad) }}</p>
          <p v-if="f.porcentaje !== null">{{ f.porcentaje }} % del total</p>
        </div>
      </li>
    </ul>
    <p class="sr-only" aria-live="polite" data-testid="anuncio">{{ anuncio }}</p>
    <p v-if="hayFiltrables" class="mt-2 text-xs text-text3" data-testid="nota-clic">Clic en una barra para filtrar</p>
  </div>
</template>
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `cd "$F" && npx vitest run src/components/reportes/__tests__/GraficaVentasGrupos.spec.js`
Expected: PASS, 7 pruebas.

- [ ] **Step 5: Commit**

```bash
cd "$F" && git add src/components/reportes/GraficaVentasGrupos.vue src/components/reportes/__tests__/GraficaVentasGrupos.spec.js && git commit -m "feat(crm): gráfica de ventas por la agrupación; el clic en una barra avisa su grupo

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

### Task 5: Las gráficas en el reporte de ventas

**Files:**
- Modify: `src/components/reportes/ReporteVentas.vue`
- Test: `src/components/reportes/__tests__/ReporteVentas.spec.js` (agregar al final)

**Interfaces:**
- Consumes: `serieTiempo` y `barrasDe` (tareas 1 y 2); `<GraficaVentasTiempo>` (tarea 3) y `<GraficaVentasGrupos>` (tarea 4). La respuesta del servidor ya trae `desde` y `hasta` (`datos.value.desde`, `datos.value.hasta`).
- Produces: el bloque `data-testid="ventas-graficas"` entre las tarjetas y "Resumen".

- [ ] **Step 1: Escribir las pruebas que fallan**

Agregar al final de `src/components/reportes/__tests__/ReporteVentas.spec.js` (usa `RESP`, `TRES`, `factory`, `kpi`, `vistas` y `elegir`, que ya están arriba en el archivo):

```js

describe('ReporteVentas — gráficas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gestionesApi.historial.mockResolvedValue({ data: { items: [], hasMore: false } });
  });

  const columnas = (w) => w.findAll('[data-testid="grafica-tiempo"] [data-testid^="columna-"]');
  const conTramos = (w) => columnas(w)
    .filter((c) => c.find('[data-testid^="tramo-"]').exists())
    .map((c) => c.attributes('data-testid'));
  const barras = (w) => w.findAll('[data-testid="nombre-barra"]').map((n) => n.text());

  it('con ventas muestra las dos gráficas sobre el resumen; sin ventas, ninguna', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="grafica-tiempo-titulo"]').text()).toBe('Ventas por día');
    expect(columnas(w)).toHaveLength(10); // del 1 al 10 de diciembre
    expect(w.find('[data-testid="grafica-grupos-titulo"]').text()).toBe('Por fuente');
    // De mayor a menor total, con "Sin fuente" en su lugar (en la tabla va al final).
    expect(barras(w)).toEqual(['Sin fuente', 'Referido', 'Telemercadeo']);

    reportesApi.prenecVentas.mockResolvedValue(RESP([]));
    const v = factory();
    await flushPromises();
    expect(v.find('[data-testid="ventas-graficas"]').exists()).toBe(false);
  });

  it('clic en una barra pone el filtro de la agrupación y recalcula todo', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="barra-7"]').trigger('click');
    expect(w.find('[data-testid="filtro-fuente"] select').element.value).toBe('7');
    expect(kpi(w, 'ventas')).toBe('1');
    expect(kpi(w, 'total')).toBe(fmtCOP(1200000));
    expect(vistas(w)).toEqual([3]);
    expect(barras(w)).toEqual(['Referido']);
    expect(conTramos(w)).toEqual(['columna-2026-12-03']);
  });

  it('cambiar un filtro o la agrupación cambia las gráficas', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    // La venta del 28 de noviembre está fuera del rango pedido: no cae en ninguna columna.
    expect(conTramos(w)).toEqual(['columna-2026-12-02', 'columna-2026-12-03']);
    await elegir(w, 'filtro-fuente', '8');
    expect(conTramos(w)).toEqual(['columna-2026-12-02']);
    await elegir(w, 'agrupar-por', 'canal');
    expect(w.find('[data-testid="grafica-grupos-titulo"]').text()).toBe('Por canal');
    expect(barras(w)).toEqual(['Llamada']);
  });
});
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `cd "$F" && npx vitest run src/components/reportes/__tests__/ReporteVentas.spec.js`
Expected: FAIL en las 3 pruebas nuevas (no hay gráficas); las 17 de antes pasan.

- [ ] **Step 3: Conectar las gráficas en `ReporteVentas.vue`**

Cinco reemplazos exactos en `src/components/reportes/ReporteVentas.vue`.

1. En el comentario del principio, reemplazar:

```js
 * ventas filtradas en el orden del detalle, con la agrupación y el orden del resumen.
 */
```

por:

```js
 * ventas filtradas en el orden del detalle, con la agrupación y el orden del resumen.
 * Dos gráficas (spec 2026-12-11-graficas-ventas) siguen los filtros: ventas en el tiempo y barras
 * de la agrupación; el clic en una barra pone el filtro de esa agrupación.
 */
```

2. Reemplazar:

```js
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';
```

por:

```js
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';
import GraficaVentasTiempo from '@/components/reportes/GraficaVentasTiempo.vue';
import GraficaVentasGrupos from '@/components/reportes/GraficaVentasGrupos.vue';
import { serieTiempo, barrasDe } from '@/utils/graficaVentas';
```

3. Reemplazar (las barras usan las mismas filas del resumen, sin calcularlas dos veces):

```js
const filasResumen = computed(() => ordenarResumen(
  resumen(filtradas.value, agruparPor.value), ordenResumen.value.columna, ordenResumen.value.sentido, agruparPor.value
));
const total = computed(() => filaTotal(filtradas.value, agruparPor.value));
```

por:

```js
const filasSinOrden = computed(() => resumen(filtradas.value, agruparPor.value));
const filasResumen = computed(() => ordenarResumen(
  filasSinOrden.value, ordenResumen.value.columna, ordenResumen.value.sentido, agruparPor.value
));
const total = computed(() => filaTotal(filtradas.value, agruparPor.value));
// Gráficas: los periodos salen del rango que devolvió el servidor; las barras, de las filas del resumen.
const serie = computed(() => serieTiempo(filtradas.value, datos.value.desde, datos.value.hasta));
const barras = computed(() => barrasDe(filasSinOrden.value, agruparPor.value));
```

4. Reemplazar:

```js
// Detalle: un clic ordena de la A a la Z (o de menor a mayor); otro clic invierte.
```

por:

```js
// Clic en una barra de la gráfica: pone el filtro de la agrupación con la clave de esa barra.
function filtrarPorGrupo(clave) {
  filtros[agruparPor.value] = clave;
}

// Detalle: un clic ordena de la A a la Z (o de menor a mayor); otro clic invierte.
```

5. En el template, reemplazar:

```vue
    <template v-if="filtradas.length">
      <h2 class="text-sm font-semibold text-text2 mb-2">Resumen</h2>
```

por:

```vue
    <template v-if="filtradas.length">
      <div class="grid gap-4 lg:grid-cols-2 mb-6" data-testid="ventas-graficas">
        <GraficaVentasTiempo :serie="serie" />
        <GraficaVentasGrupos :barras="barras.barras" :otros="barras.otros" :agrupar-por="agruparPor"
                             @filtrar="filtrarPorGrupo" />
      </div>

      <h2 class="text-sm font-semibold text-text2 mb-2">Resumen</h2>
```

- [ ] **Step 4: Correr las pruebas del reporte y ver que pasan**

Run: `cd "$F" && npx vitest run src/components/reportes/__tests__/ReporteVentas.spec.js`
Expected: PASS, 20 pruebas.

- [ ] **Step 5: Correr la suite completa y el build**

Run: `cd "$F" && npx vitest run && npm run build`
Expected: 110 archivos de prueba y 1098 pruebas pasan; el build termina sin errores.

- [ ] **Step 6: Commit**

```bash
cd "$F" && git add src/components/reportes/ReporteVentas.vue src/components/reportes/__tests__/ReporteVentas.spec.js && git commit -m "feat(crm): gráficas de ventas en el tiempo y por agrupación en el reporte de ventas

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

---

## Revisión a ojo (la hace el controlador, sin commit)

Después de la tarea 5, el controlador abre las gráficas en el navegador con ventas inventadas y mira el ancho de escritorio (1280) y el de celular (375): que las etiquetas no se monten ni se corten y que los colores sean los de arriba. Usa un arnés temporal en la raíz del worktree, que se borra al terminar y nunca se sube. El servidor de Vite del worktree corre con la configuración `graficas` de `.claude/launch.json` (puerto 5174) y la página es `http://localhost:5174/genflow/arnes-graficas.html`.

`arnes-graficas.html`:

```html
<!doctype html>
<html lang="es">
  <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Arnés de gráficas</title></head>
  <body class="bg-cream"><div id="app" class="p-4"></div><script type="module" src="./arnes-graficas.js"></script></body>
</html>
```

`arnes-graficas.js`:

```js
// Arnés temporal para mirar las gráficas con ventas inventadas. No se sube a git.
import { createApp, h } from 'vue';
import '@/assets/styles/main.css';
import { serieTiempo, barrasDe } from '@/utils/graficaVentas';
import { resumen } from '@/utils/reporteVentas';
import GraficaVentasTiempo from '@/components/reportes/GraficaVentasTiempo.vue';
import GraficaVentasGrupos from '@/components/reportes/GraficaVentasGrupos.vue';

let semilla = 7;
const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };
const FUENTES = ['Referido', 'Facebook', 'Sala', 'Base propia', 'Volante', 'Radio', 'Página web', 'Feria',
  'Instagram', 'Llamada entrante', 'Convenio empresa', 'Aliado funeraria del norte de la ciudad', 'Evento', 'Otro'];
function ventas(desde, dias, n) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.parse(desde) + Math.floor(azar() ** 0.7 * dias) * 86400000).toISOString().slice(0, 10);
    const f = Math.floor(azar() ** 2 * FUENTES.length);
    const valor = Math.round((300000 + azar() * 3000000) / 1000) * 1000;
    const items = [{ prod_id: 5, producto: 'Lote', categoria: 'Lotes', cantidad: 1, valor, suma_meta: true }];
    if (azar() < 0.3) items.push({ prod_id: 9, producto: 'CYM', categoria: 'CYM', cantidad: 1, valor: 400000, suma_meta: false });
    return { venta_id: i + 1, fecha: d, fuente: f === 13 ? null : { id: f + 1, nombre: FUENTES[f] }, items,
      asesor: { id: 1, nombre: 'A' }, grupo: { id: 1, nombre: 'G' }, punto: null, canal: 'llamada', origen: { tipo: 'asesor' } };
  });
}
const escenarios = [
  { desde: '2026-10-01', hasta: '2026-12-10', dias: 71, n: 160, agrupar: 'fuente' },
  { desde: '2026-12-01', hasta: '2026-12-31', dias: 31, n: 60, agrupar: 'fuente' },
  { desde: '2026-01-01', hasta: '2026-12-31', dias: 365, n: 400, agrupar: 'mes' }
];
createApp({
  render: () => h('div', { class: 'space-y-6' }, escenarios.map((e) => {
    const vs = ventas(e.desde, e.dias, e.n);
    const b = barrasDe(resumen(vs, e.agrupar), e.agrupar);
    return h('div', { class: 'grid gap-4 lg:grid-cols-2' }, [
      h(GraficaVentasTiempo, { serie: serieTiempo(vs, e.desde, e.hasta) }),
      h(GraficaVentasGrupos, { barras: b.barras, otros: b.otros, agruparPor: e.agrupar, onFiltrar: (c) => console.log('filtrar', c) })
    ]);
  }))
}).mount('#app');
```
