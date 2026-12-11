import { describe, it, expect } from 'vitest';
import { escalaDe, serieTiempo, barrasDe, marcasEje, pesosCortos } from '@/utils/graficaVentas';
import { totales } from '@/utils/reporteVentas';
import { fmtCOP } from '@/utils/format';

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
