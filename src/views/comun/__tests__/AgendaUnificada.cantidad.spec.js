import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { dia, mes } = vi.hoisted(() => ({ dia: vi.fn(), mes: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/api/agendaApi', () => ({ agendaApi: { dia, mes }, eventosAgendaApi: {} }));
vi.mock('@/api/usuariosApi', () => ({ usuariosApi: { list: vi.fn().mockResolvedValue({ data: [] }) } }));

import { useAuthStore } from '@/stores/useAuthStore';
import AgendaUnificada from '@/views/comun/AgendaUnificada.vue';
import MiniCalendar from '@/components/common/MiniCalendar.vue';

enableAutoUnmount(afterEach);

const gestion = (id) => ({
  prosp_id: id, prosp_grupo_id: 1, prosp_area_id: 1, prosp_prox_gestion_hora: '09:00:00',
  persona: { persona_id: id, persona_nombre: 'Cliente', persona_apellido: 'Prueba' },
  estado: { estado_nombre: 'Nuevo' }, asesor: { usr_nombre: 'Asesor', usr_apellido: 'Prueba' }, empresa: null
});
const evento = (id) => ({
  evento_id: id, evento_titulo: 'Reunión', evento_tipo: 'OTRO',
  evento_fecha_hora: '2026-11-25T10:00:00', evento_completado: 0
});

function montarSinEsperar() {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).rolCodigo = 'ASESOR';
  return mount(AgendaUnificada, { global: { plugins: [pinia], stubs: { MiniCalendar: true, NuevoEventoAgendaModal: true } } });
}

async function montar({ gestiones = [], eventos = [], mesData = {} } = {}) {
  dia.mockResolvedValue({ data: { gestiones, eventos } });
  mes.mockResolvedValue({ data: mesData });
  const w = montarSinEsperar();
  await flushPromises();
  return w;
}

describe('AgendaUnificada: cantidad de registros', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T09:00:00'));
    dia.mockReset();
    mes.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('el calendario muestra números: vencidas en días pasados con gestiones y morado si hay eventos', async () => {
    const w = await montar({ mesData: {
      '2026-11-20': { gestiones: 2, eventos: 1, total: 3 },
      '2026-11-25': { gestiones: 1, eventos: 0, total: 1 },
      '2026-11-28': { gestiones: 0, eventos: 2, total: 2 },
      '2026-11-29': { gestiones: 0, eventos: 0, total: 0 }
    } });
    const cal = w.findComponent(MiniCalendar);
    expect(cal.props('conCantidad')).toBe(true);
    expect(cal.props('eventos')).toEqual([
      { fecha: new Date('2026-11-20T12:00:00'), total: 3, vencidas: 2, color: '#9333ea' },
      { fecha: new Date('2026-11-25T12:00:00'), total: 1, vencidas: 0, color: '#C8902A' },
      { fecha: new Date('2026-11-28T12:00:00'), total: 2, vencidas: 0, color: '#9333ea' }
    ]);
  });

  it('el encabezado dice cuántos registros tiene el día: gestiones más eventos', async () => {
    const w = await montar({ gestiones: [gestion(1), gestion(2)], eventos: [evento(9)] });
    expect(w.get('[data-testid="dia-total"]').text()).toBe('· 3 registros');
  });

  it('con uno dice "1 registro"', async () => {
    const w = await montar({ gestiones: [gestion(1)] });
    expect(w.get('[data-testid="dia-total"]').text()).toBe('· 1 registro');
  });

  it('sin nada no hay número, solo el aviso de día vacío', async () => {
    const w = await montar();
    expect(w.find('[data-testid="dia-total"]').exists()).toBe(false);
    expect(w.text()).toContain('Nada agendado para este día.');
  });

  it('mientras carga no hay número', async () => {
    dia.mockReturnValue(new Promise(() => {}));
    mes.mockResolvedValue({ data: {} });
    const w = montarSinEsperar();
    await flushPromises();
    expect(w.text()).toContain('Cargando…');
    expect(w.find('[data-testid="dia-total"]').exists()).toBe(false);
  });
});
