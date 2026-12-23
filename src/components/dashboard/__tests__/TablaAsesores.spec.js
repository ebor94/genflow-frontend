import { mount } from '@vue/test-utils';
import { describe, it, expect } from 'vitest';
import TablaAsesores from '@/components/dashboard/TablaAsesores.vue';

const FILA = { snap_id: 1, usuario: { usr_nombre: 'Denis', usr_apellido: 'M', usr_email: 'd@x' }, snap_gestiones_realizadas: 5, snap_interesados_nuevos: 2, snap_contratos_cerrados: 3, snap_vencidas_acumuladas: 0, snap_valor_vendido_cop: 9770000 };
const titulos = (w) => w.findAll('th').map((t) => t.text());
const plano = (w) => w.text().replace(/\s+/g, ' ');

describe('TablaAsesores', () => {
  it('sin metas cargadas no muestra Meta %', () => {
    const w = mount(TablaAsesores, { props: { asesores: [FILA] } });
    expect(titulos(w)).toEqual(['Asesor', 'Gestiones', 'Interesados', 'Contratos', 'Vencidas']);
    expect(plano(w)).not.toContain('%');
  });

  it('una meta en 0 es como no tener meta', () => {
    const w = mount(TablaAsesores, { props: { asesores: [{ ...FILA, snap_meta_contratos: 0 }] } });
    expect(titulos(w)).not.toContain('Meta %');
  });

  it('con metas sí, comparada con la meta real', () => {
    const w = mount(TablaAsesores, { props: { asesores: [{ ...FILA, snap_meta_contratos: 12 }] } });
    expect(titulos(w)).toContain('Meta %');
    expect(plano(w)).toContain('25%');
    expect(w.get('.bg-gold').attributes('style')).toContain('width: 25%');
  });

  it('con ventas muestra lo vendido', () => {
    const w = mount(TablaAsesores, { props: { asesores: [FILA], conVentas: true } });
    expect(titulos(w)).toContain('Vendido');
    expect(plano(w)).toContain('$ 9.770.000');
  });

  it('vacía ocupa todas las columnas', () => {
    expect(mount(TablaAsesores, { props: { asesores: [] } }).get('td').attributes('colspan')).toBe('5');
    expect(mount(TablaAsesores, { props: { asesores: [], conVentas: true } }).get('td').attributes('colspan')).toBe('6');
  });

  it('con gestiones, el número es un botón que emite ver-gestiones con la fila', async () => {
    const fila = { ...FILA, snap_usuario_id: 8, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila] } });
    const b = w.get('[data-testid="btn-gestiones-8"]');
    expect(b.element.tagName).toBe('BUTTON');
    expect(b.attributes('type')).toBe('button');
    expect(b.text()).toBe('5');
    expect(b.attributes('aria-label')).toBe('Ver las gestiones de Denis M');
    expect(b.attributes('title')).toBe('Ver las gestiones de Denis M');
    await b.trigger('click');
    expect(w.emitted('ver-gestiones')).toEqual([[fila]]);
  });

  it('sin gestiones el número sigue siendo texto', () => {
    const fila = { ...FILA, snap_gestiones_realizadas: 0, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila] } });
    expect(w.find('[data-testid="btn-gestiones-8"]').exists()).toBe(false);
    expect(w.find('button').exists()).toBe(false);
    expect(w.findAll('td')[1].text()).toBe('0');
  });

  it('con vencidas, el número rojo es un botón que emite ver-vencidas con la fila', async () => {
    const fila = { ...FILA, snap_vencidas_acumuladas: 4, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila], conVencidas: true } });
    const b = w.get('[data-testid="btn-vencidas-8"]');
    expect(b.element.tagName).toBe('BUTTON');
    expect(b.attributes('type')).toBe('button');
    expect(b.text()).toBe('4');
    expect(b.classes()).toContain('text-danger');
    expect(b.attributes('aria-label')).toBe('Ver las vencidas de Denis M');
    expect(b.attributes('title')).toBe('Ver las vencidas de Denis M');
    await b.trigger('click');
    expect(w.emitted('ver-vencidas')).toEqual([[fila]]);
    expect(w.emitted('ver-gestiones')).toBeUndefined();
  });

  it('sin vencidas el número sigue siendo texto', () => {
    const fila = { ...FILA, snap_vencidas_acumuladas: 0, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila], conVencidas: true } });
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    expect(w.findAll('td')[4].text()).toBe('0');
  });

  it('sin conVencidas (los paneles de otras áreas) las vencidas siguen siendo texto rojo', () => {
    const fila = { ...FILA, snap_vencidas_acumuladas: 4, usuario: { ...FILA.usuario, usr_id: 8 } };
    const w = mount(TablaAsesores, { props: { asesores: [fila] } });
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    const celda = w.findAll('td')[4];
    expect(celda.text()).toBe('4');
    expect(celda.find('button').exists()).toBe(false);
    expect(celda.classes()).toContain('text-danger');
  });
});
