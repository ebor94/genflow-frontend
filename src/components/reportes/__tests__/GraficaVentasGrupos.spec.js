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

  it('Escape en una fila quita el cuadrito', async () => {
    const w = montar({ otros: OTROS });
    await w.find('[data-testid="barra-sin_dato"]').trigger('focus');
    expect(cuadrito(w).exists()).toBe(true);
    await w.find('[data-testid="barra-sin_dato"]').trigger('keydown', { key: 'Escape' });
    expect(cuadrito(w).exists()).toBe(false);
  });

  it('el título de la gráfica es un h2', () => {
    expect(montar().find('[data-testid="grafica-grupos-titulo"]').element.tagName).toBe('H2');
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
