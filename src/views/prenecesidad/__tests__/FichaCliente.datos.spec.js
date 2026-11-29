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

import FichaCliente from '@/views/prenecesidad/FichaCliente.vue';

async function montar(extraPersona = {}, extraProspecto = {}) {
  const activo = {
    prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_prioridad: 3, productos: [],
    persona: { persona_nombre: 'Marta', persona_telefono_principal: '3001234567', ...extraPersona },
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

enableAutoUnmount(afterEach);

describe('FichaCliente: datos personales y del prospecto', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-29T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('muestra los datos que existen', async () => {
    const w = await montar(
      { persona_documento_tipo: 'CC', persona_documento_num: '1090123456', persona_ciudad: 'Cucuta',
        persona_fecha_nacimiento: '1958-03-14', persona_genero: 'F' },
      { prosp_created_at: '2026-11-28T12:00:00', prosp_sap_contrato_id: 'C-4521',
        prosp_fecha_inicio_convenio: '2026-01-01', prosp_fecha_vencimiento_convenio: '2026-12-31' }
    );
    const texto = (id) => w.find(`[data-testid="${id}"] dd`).text();
    expect(texto('dato-documento')).toBe('CC 1090123456');
    expect(texto('dato-ciudad')).toBe('Cucuta');
    expect(texto('dato-nacimiento')).toBe('14 de marzo de 1958 (68 años)');
    expect(texto('dato-genero')).toBe('Femenino');
    expect(texto('dato-creado')).toBe('28 nov 2026');
    expect(texto('dato-sap')).toBe('C-4521');
    expect(texto('dato-convenio')).toBe('01 ene 2026 – 31 dic 2026');
  });

  it('documento solo con número muestra el número', async () => {
    const w = await montar({ persona_documento_num: '1090123456' });
    expect(w.find('[data-testid="dato-documento"] dd').text()).toBe('1090123456');
  });

  it('convenio con una sola fecha muestra — en la otra', async () => {
    const w = await montar({}, { prosp_fecha_vencimiento_convenio: '2026-12-31' });
    expect(w.find('[data-testid="dato-convenio"] dd').text()).toBe('— – 31 dic 2026');
  });

  it.each([['M', 'Masculino'], ['N', 'No informa']])('género %s → %s', async (codigo, etiqueta) => {
    const w = await montar({ persona_genero: codigo });
    expect(w.find('[data-testid="dato-genero"] dd').text()).toBe(etiqueta);
  });

  it('no muestra las filas de datos que no existen', async () => {
    const w = await montar();
    for (const id of ['dato-documento', 'dato-ciudad', 'dato-nacimiento', 'dato-genero', 'dato-creado', 'dato-sap', 'dato-convenio']) {
      expect(w.find(`[data-testid="${id}"]`).exists()).toBe(false);
    }
  });
});
