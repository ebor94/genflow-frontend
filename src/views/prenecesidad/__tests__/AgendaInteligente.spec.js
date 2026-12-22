import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), RouterLink: { template: '<a><slot /></a>' } }));

import AgendaInteligente from '@/views/prenecesidad/AgendaInteligente.vue';
import MiniCalendar from '@/components/common/MiniCalendar.vue';
import { useProspectosStore } from '@/stores/useProspectosStore';

async function montar(agendaMes) {
  const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { agendaMes, items: [] } } });
  const w = mount(AgendaInteligente, { global: { plugins: [pinia] } });
  await flushPromises();
  return w;
}

// Celdas del calendario que llevan número, su cantidad y si va en rojo (vencidas).
// `pos` es la posición en la cuadrícula: el 28 de noviembre de 2026 es la celda 33 (la cuadrícula arranca el 26 de octubre).
const marcas = (w) => w.findAll('button.relative')
  .map((b, pos) => ({ b, pos }))
  .filter(({ b }) => b.find('[data-testid="dia-cantidad"]').exists())
  .map(({ b, pos }) => {
    const n = b.get('[data-testid="dia-cantidad"]');
    return { pos, dia: b.find('span').text(), cantidad: n.text(), vencida: n.classes().includes('text-danger') };
  });

enableAutoUnmount(afterEach);

describe('AgendaInteligente: marcas del calendario', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T09:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it.each(['2026-11-28', '2026-11-28T05:00:00.000Z'])('marca el día de la gestión (%s) y no el de hoy', async (f) => {
    const w = await montar([{ prosp_prox_gestion_fecha: f, total: 2, vencidas: 0 }]);
    expect(marcas(w)).toEqual([{ pos: 33, dia: '28', cantidad: '2', vencida: false }]);
  });

  it.each(['2026-11-28', '2026-11-28T05:00:00.000Z'])('con vencidas la marca es la de vencida (%s)', async (f) => {
    const w = await montar([{ prosp_prox_gestion_fecha: f, total: 2, vencidas: 1 }]);
    expect(marcas(w)).toEqual([{ pos: 33, dia: '28', cantidad: '2', vencida: true }]);
  });
});

describe('AgendaInteligente: marcas del mes por área', () => {
  async function montarConArea() {
    const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svAuth: { areaActivaId: 4 }, svProspectos: { agendaMes: [], items: [] } } });
    const w = mount(AgendaInteligente, { global: { plugins: [pinia] } });
    await flushPromises();
    return { w, store: useProspectosStore() };
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T09:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('al abrir pide el mes con el área activa', async () => {
    const { store } = await montarConArea();
    expect(store.fetchAgendaMes).toHaveBeenCalledWith(2026, 11, { area_id: 4 });
  });

  it('al cambiar de mes lo vuelve a pedir con el área activa', async () => {
    const { w, store } = await montarConArea();
    w.findComponent(MiniCalendar).vm.$emit('month-change', 2026, 12);
    await flushPromises();
    expect(store.fetchAgendaMes).toHaveBeenLastCalledWith(2026, 12, { area_id: 4 });
  });
});

describe('AgendaInteligente: cantidad del día (spec 2026-12-22)', () => {
  async function montarDia({ total = 0, items = [] } = {}) {
    const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { agendaMes: [], items, total } } });
    const w = mount(AgendaInteligente, { global: { plugins: [pinia], stubs: { AgeCard: true } } });
    await flushPromises();
    return { w, store: useProspectosStore() };
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T09:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('pide la lista del día solo con clientes pendientes', async () => {
    const { store } = await montarDia();
    expect(store.fetchList).toHaveBeenCalledWith(expect.objectContaining({
      prox_gestion_fecha: '2026-11-25', page: 1, limit: 50, solo_pendientes: true
    }));
  });

  it('el encabezado dice el total real y avisa cuántos se muestran', async () => {
    const { w } = await montarDia({ total: 63, items: [{ prosp_id: 1 }, { prosp_id: 2 }] });
    expect(w.get('[data-testid="dia-total"]').text()).toBe('· 63 registros');
    expect(w.get('[data-testid="dia-mostrando"]').text()).toBe('Se muestran 2 de 63');
  });

  it('con uno dice "1 registro" y no avisa nada más', async () => {
    const { w } = await montarDia({ total: 1, items: [{ prosp_id: 1 }] });
    expect(w.get('[data-testid="dia-total"]').text()).toBe('· 1 registro');
    expect(w.find('[data-testid="dia-mostrando"]').exists()).toBe(false);
  });

  it('sin registros no hay número', async () => {
    const { w } = await montarDia();
    expect(w.find('[data-testid="dia-total"]').exists()).toBe(false);
    expect(w.text()).toContain('Sin gestiones para este día');
  });

  it('al llegar no muestra el total que dejó otra pantalla mientras carga el día', async () => {
    const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { agendaMes: [], items: [{ prosp_id: 1 }, { prosp_id: 2 }], total: 340 } } });
    const store = useProspectosStore(pinia);
    store.fetchAgendaMes.mockReturnValue(new Promise(() => {}));
    const w = mount(AgendaInteligente, { global: { plugins: [pinia], stubs: { AgeCard: true } } });
    await flushPromises();
    expect(w.find('[data-testid="dia-total"]').exists()).toBe(false);
    expect(w.find('[data-testid="dia-mostrando"]').exists()).toBe(false);
    expect(w.text()).toContain('Cargando...');
  });
});
