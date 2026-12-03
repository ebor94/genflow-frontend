import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '900' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  RouterLink: { template: '<a><slot /></a>' }
}));
vi.mock('@/api/salasApi', () => ({ salasApi: { obtener: vi.fn() } }));
vi.mock('@/api/personasApi', () => ({ personasApi: { prospectosActivos: vi.fn(async () => ({ data: [] })) } }));
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { ordenServicio: vi.fn() } }));

import FichaCliente from '@/views/prenecesidad/FichaCliente.vue';

enableAutoUnmount(afterEach);

async function montar(extraProspecto = {}) {
  const activo = {
    prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_prioridad: 3, productos: [],
    persona: { persona_nombre: 'Marta', persona_telefono_principal: '3001234567' },
    asesor: {}, estado: { estado_nombre: 'Nuevo' }, ...extraProspecto
  };
  const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { activo } } });
  const w = mount(FichaCliente, {
    global: {
      plugins: [pinia],
      stubs: { teleport: true, RegistrarGestion: true, AgendarProximaModal: true, ReasignarProspectoModal: true,
        ProspectosCrossArea: true, QuickActionRow: true, HistorialItem: true, VentasCliente: true }
    }
  });
  await flushPromises();
  return w;
}

describe('FichaCliente: motivo de no compra y día de pago', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sin motivo ni día no muestra ninguno de los dos', async () => {
    const w = await montar();
    expect(w.find('[data-testid="motivo-no-compra"]').exists()).toBe(false);
    expect(w.find('[data-testid="dato-dia-pago"]').exists()).toBe(false);
  });

  it('el cliente descartado muestra el motivo junto al estado', async () => {
    const w = await montar({ estado: { estado_nombre: 'Descartado' }, prosp_motivo_no_compra: 'TRASLADO_RESTOS' });
    expect(w.get('[data-testid="motivo-no-compra"]').text()).toBe('Motivo: Traslado de restos a otro cementerio');
  });

  it('el día de pago va en Comercial', async () => {
    const w = await montar({ prosp_dia_pago: 15 });
    expect(w.get('[data-testid="dato-dia-pago"] dt').text()).toBe('Día de pago');
    expect(w.get('[data-testid="dato-dia-pago"] dd').text()).toBe('15 de cada mes');
  });
});
