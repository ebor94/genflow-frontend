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
