import { mount, enableAutoUnmount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MiniCalendar from '@/components/common/MiniCalendar.vue';

enableAutoUnmount(afterEach);

const dia = (d) => new Date(`2026-11-${d}T12:00:00`);
const montar = (eventos, props = {}) => mount(MiniCalendar, { props: { modelValue: dia(25), eventos, ...props } });
const cantidades = (w) => w.findAll('[data-testid="dia-cantidad"]');

describe('MiniCalendar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T09:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('sin conCantidad muestra los puntos como siempre y ningún número', () => {
    const w = montar([{ fecha: dia(28), total: 5, vencidas: 0 }, { fecha: dia(20), total: 2, vencidas: 1 }]);
    expect(cantidades(w)).toHaveLength(0);
    expect(w.findAll('span.rounded-full.bg-gold')).toHaveLength(1);
    expect(w.findAll('span.rounded-full.bg-danger')).toHaveLength(1);
  });

  it('con conCantidad muestra el número en lugar del punto, en dorado', () => {
    const w = montar([{ fecha: dia(28), total: 5, vencidas: 0 }], { conCantidad: true });
    expect(cantidades(w)).toHaveLength(1);
    const [n] = cantidades(w);
    expect(n.text()).toBe('5');
    expect(n.classes()).toContain('text-gold');
    expect(n.attributes('title')).toBe('5 registros');
    expect(n.element.parentElement.querySelector('span').textContent).toBe('28');
    expect(w.findAll('span.rounded-full')).toHaveLength(0);
  });

  it('uno dice "1 registro" y más de 99 se muestra como 99+', () => {
    const w = montar([{ fecha: dia(27), total: 1 }, { fecha: dia(28), total: 150 }], { conCantidad: true });
    expect(cantidades(w).map((n) => [n.text(), n.attributes('title')])).toEqual([['1', '1 registro'], ['99+', '150 registros']]);
  });

  it('con vencidas el número va en rojo aunque el día traiga color', () => {
    const w = montar([{ fecha: dia(20), total: 3, vencidas: 2, color: '#9333ea' }], { conCantidad: true });
    const [n] = cantidades(w);
    expect(n.classes()).toContain('text-danger');
    expect(n.attributes('style') || '').not.toMatch(/color/);
  });

  it('sin vencidas usa el color del día', () => {
    const w = montar([{ fecha: dia(28), total: 2, vencidas: 0, color: '#9333ea' }], { conCantidad: true });
    const [n] = cantidades(w);
    expect(n.classes()).not.toContain('text-gold');
    expect(n.classes()).not.toContain('text-danger');
    expect(n.attributes('style')).toMatch(/color: (#9333ea|rgb\(147, 51, 234\))/);
  });

  it('un día con total 0 no muestra número', () => {
    const w = montar([{ fecha: dia(28), total: 0 }], { conCantidad: true });
    expect(cantidades(w)).toHaveLength(0);
  });
});
