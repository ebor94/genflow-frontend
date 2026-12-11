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

  it('en pantallas angostas solo se ven la 1.ª, la 3.ª y la 5.ª fecha (la 2.ª y la 4.ª llevan hidden sm:block)', () => {
    const doce = Array.from({ length: 12 }, (_, i) => P(`p${i}`, 1, 0));
    const w = montar({ escala: 'mes', periodos: doce });
    const fecha = (t) => w.findAll('[data-testid="fecha-eje"]').find((f) => f.text() === t);
    for (const t of ['eje p3', 'eje p9']) {
      expect(fecha(t).classes()).toContain('hidden');
      expect(fecha(t).classes()).toContain('sm:block');
    }
    for (const t of ['eje p0', 'eje p6']) expect(fecha(t).classes()).not.toContain('hidden');
  });

  it('el título de la gráfica es un h2', () => {
    expect(montar().find('[data-testid="grafica-tiempo-titulo"]').element.tagName).toBe('H2');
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
