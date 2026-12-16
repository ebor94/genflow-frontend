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
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { ordenServicio: vi.fn(), ordenParque: vi.fn() } }));

import { prospectosApi } from '@/api/prospectosApi';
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

describe('FichaCliente: número de orden (contrato)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prospectosApi.ordenServicio.mockResolvedValue({
      success: true,
      data: { contrato: '42662', encontrada: true, erp_error: null, contratante: null,
        servicio: { tipo_servicio: null, convenio: 'Planes Integral', destino_final: null, observaciones: null, exequias: [] } }
    });
  });

  it('sin número no hay fila ni tarjeta, y no se pide nada', async () => {
    const w = await montar();
    expect(w.find('[data-testid="dato-orden"]').exists()).toBe(false);
    expect(w.find('[data-testid="orden-servicio"]').exists()).toBe(false);
    expect(prospectosApi.ordenServicio).not.toHaveBeenCalled();
  });

  it('con número muestra la fila en Comercial y la tarjeta con los datos de la orden', async () => {
    const w = await montar({ prosp_orden_servicio: '42662' });
    expect(w.get('[data-testid="dato-orden"] dt').text()).toBe('N.º de orden');
    expect(w.get('[data-testid="dato-orden"] dd').text()).toBe('42662');
    expect(w.get('[data-testid="orden-titulo"]').text()).toBe('Contrato 42662');
    expect(w.get('[data-testid="servicio-convenio"]').text()).toBe('Convenio: Planes Integral');
    expect(prospectosApi.ordenServicio).toHaveBeenCalledWith(900);
  });
});

describe('FichaCliente: número de orden de parque', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prospectosApi.ordenParque.mockResolvedValue({
      success: true,
      data: { numero: '024132', encontrada: true, erp_error: null, orden: { sede: 'PARQUE CEMENTERIO' },
        lotes: [], exhumaciones: [], cremaciones: [], responsables: [] }
    });
    prospectosApi.ordenServicio.mockResolvedValue({
      success: true,
      data: { contrato: '42662', encontrada: true, erp_error: null, contratante: null,
        servicio: { tipo_servicio: null, convenio: 'Planes Integral', destino_final: null, observaciones: null, exequias: [] } }
    });
  });

  it('sin número no hay fila de orden de parque', async () => {
    const w = await montar();
    expect(w.find('[data-testid="dato-orden-parque"]').exists()).toBe(false);
  });

  it('con número muestra la fila "Orden de parque" en Comercial', async () => {
    const w = await montar({ prosp_orden_parque: '024132' });
    expect(w.get('[data-testid="dato-orden-parque"] dt').text()).toBe('Orden de parque');
    expect(w.get('[data-testid="dato-orden-parque"] dd').text()).toBe('024132');
  });

  it('sin número no hay tarjeta de orden de parque y no se pide nada', async () => {
    const w = await montar();
    expect(w.find('[data-testid="orden-parque"]').exists()).toBe(false);
    expect(prospectosApi.ordenParque).not.toHaveBeenCalled();
  });

  it('con número muestra la tarjeta con los datos de la orden de parque', async () => {
    const w = await montar({ prosp_orden_parque: '024132' });
    expect(w.get('[data-testid="parque-titulo"]').text()).toBe('Orden de parque 024132');
    expect(w.get('[data-testid="parque-sede"] dd').text()).toBe('PARQUE CEMENTERIO');
    expect(prospectosApi.ordenParque).toHaveBeenCalledWith(900);
  });

  it('con los dos números la tarjeta de parque va debajo de la de salas', async () => {
    const w = await montar({ prosp_orden_servicio: '42662', prosp_orden_parque: '024132' });
    const html = w.html();
    expect(html.indexOf('data-testid="orden-servicio"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-testid="orden-servicio"')).toBeLessThan(html.indexOf('data-testid="orden-parque"'));
  });
});
