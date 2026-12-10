import { mount } from '@vue/test-utils';
import { describe, it, expect } from 'vitest';
import TablaPresupuesto from '@/components/prenec/TablaPresupuesto.vue';
import { fmtCOP } from '@/utils/format';

const ASESOR = {
  usr_id: 1, nombre: 'Ana Ruiz', presupuesto: 3000, realizado: 2400,
  categorias: { Exequial: { presupuesto: 2000, realizado: 2400 }, Cremación: { presupuesto: 0, realizado: 0 }, Lote: { presupuesto: 1000, realizado: 0 } }
};
const montar = (asesor = ASESOR) => mount(TablaPresupuesto, { props: { asesor, categorias: ['Exequial', 'Cremación', 'Lote'] } });

describe('TablaPresupuesto', () => {
  it('encabezados y una fila por categoría, en el orden dado', () => {
    const w = montar();
    expect(w.findAll('thead th').map((t) => t.text())).toEqual(['Categoría', 'Presupuesto', 'Realizado', 'Cumplimiento']);
    const filas = w.findAll('[data-testid^="fila-"]:not([data-testid="fila-total"])');
    expect(filas.map((f) => f.find('th').text())).toEqual(['Exequial', 'Cremación', 'Lote']);
    const c = w.find('[data-testid="fila-Exequial"]').findAll('th,td');
    expect(c[1].text()).toBe(fmtCOP(2000));
    expect(c[2].text()).toBe(fmtCOP(2400));
    expect(c[3].text()).toContain('120 %');
  });
  it('sin presupuesto muestra — en cumplimiento', () => {
    const w = montar();
    expect(w.find('[data-testid="fila-Cremación"]').findAll('th,td')[3].text()).toContain('—');
  });
  it('categoría que falta en el asesor cuenta como 0', () => {
    const w = montar({ ...ASESOR, categorias: {} });
    expect(w.find('[data-testid="fila-Lote"]').findAll('th,td')[1].text()).toBe(fmtCOP(0));
  });
  it('fila Total en negrita con los totales del asesor', () => {
    const w = montar();
    const t = w.find('[data-testid="fila-total"]');
    expect(t.classes()).toContain('font-bold');
    const c = t.findAll('th,td');
    expect(c[0].text()).toBe('Total');
    expect(c[1].text()).toBe(fmtCOP(3000));
    expect(c[2].text()).toBe(fmtCOP(2400));
    expect(c[3].text()).toContain('80 %');
  });
  it('accesibilidad: scope col en encabezados y row en cada fila', () => {
    const w = montar();
    expect(w.findAll('thead th').every((h) => h.attributes('scope') === 'col')).toBe(true);
    const filas = w.findAll('tbody tr');
    expect(filas).toHaveLength(4);
    expect(filas.every((f) => f.find('th').attributes('scope') === 'row')).toBe(true);
  });
});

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
