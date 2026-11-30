import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '900' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  RouterLink: { template: '<a><slot /></a>' }
}));
vi.mock('@/api/salasApi', () => ({ salasApi: { obtener: vi.fn() } }));
vi.mock('@/api/personasApi', () => ({ personasApi: { prospectosActivos: vi.fn(async () => ({ data: [] })) } }));

import { personasApi } from '@/api/personasApi';
import { useProspectosStore } from '@/stores/useProspectosStore';
import { useConfigStore } from '@/stores/useConfigStore';
import FichaCliente from '@/views/prenecesidad/FichaCliente.vue';
import EditarPersonaModal from '@/components/crm/EditarPersonaModal.vue';
import EditarComercialModal from '@/components/crm/EditarComercialModal.vue';
import EditarProductosModal from '@/components/crm/EditarProductosModal.vue';

enableAutoUnmount(afterEach);

const PERSONA = { persona_id: 500, persona_nombre: 'Marta', persona_telefono_principal: '3001234567' };

async function montar({ productos = [], catalogo = [] } = {}) {
  const activo = {
    prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_prioridad: 3, productos,
    persona: PERSONA, asesor: {}, estado: { estado_nombre: 'Nuevo' }
  };
  const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { activo } } });
  useConfigStore().actual = { productos: catalogo };
  const w = mount(FichaCliente, {
    global: {
      plugins: [pinia],
      stubs: { teleport: true, RegistrarGestion: true, AgendarProximaModal: true, ReasignarProspectoModal: true,
        ProspectosCrossArea: true, QuickActionRow: true, HistorialItem: true, VentasCliente: true,
        EditarPersonaModal: true, EditarComercialModal: true, EditarProductosModal: true }
    }
  });
  await flushPromises();
  return w;
}

describe('FichaCliente: editar datos', () => {
  it.each([
    ['editar-contacto', EditarPersonaModal],
    ['editar-comercial', EditarComercialModal],
    ['editar-productos', EditarProductosModal]
  ])('el botón %s abre su ventana', async (testid, Ventana) => {
    const w = await montar();
    expect(w.get(`[data-testid="${testid}"]`).text()).toBe('✏️ Editar');
    expect(w.findComponent(Ventana).props('open')).toBe(false);
    await w.get(`[data-testid="${testid}"]`).trigger('click');
    expect(w.findComponent(Ventana).props('open')).toBe(true);
  });

  it('la ventana de datos personales recibe la persona y las otras áreas, sin repetir ni la propia', async () => {
    personasApi.prospectosActivos.mockResolvedValueOnce({ data: [
      { prosp_id: 900, prosp_area_id: 1, area: { area_nombre: 'Prenecesidad' } },
      { prosp_id: 901, prosp_area_id: 2, area: { area_nombre: 'Servicio al cliente' } },
      { prosp_id: 902, prosp_area_id: 2, area: { area_nombre: 'Servicio al cliente' } },
      { prosp_id: 903, prosp_area_id: 3, area: { area_nombre: 'PAP' } }
    ] });
    const w = await montar();
    const v = w.findComponent(EditarPersonaModal);
    expect(v.props('persona')).toEqual(PERSONA);
    expect(v.props('otrasAreas')).toEqual(['Servicio al cliente', 'PAP']);
  });

  it('la ventana de productos recibe el catálogo activo del área', async () => {
    const w = await montar({ catalogo: [
      { prod_id: 10, prod_area_id: 1, prod_activo: 1 },
      { prod_id: 11, prod_area_id: 1, prod_activo: 0 },
      { prod_id: 20, prod_area_id: 2, prod_activo: 1 }
    ] });
    expect(w.findComponent(EditarProductosModal).props('productos').map((x) => x.prod_id)).toEqual([10]);
  });

  it('sin productos la tarjeta se muestra y dice "Sin productos de interés"', async () => {
    const w = await montar();
    expect(w.get('[data-testid="sin-productos"]').text()).toBe('Sin productos de interés');
    expect(w.find('[data-testid="editar-productos"]').exists()).toBe(true);
  });

  it('con productos no muestra el texto de vacío', async () => {
    const w = await montar({ productos: [{ pp_id: 1, pp_prod_id: 10, pp_es_principal: 1, producto: { prod_nombre: 'Servicio' } }] });
    expect(w.find('[data-testid="sin-productos"]').exists()).toBe(false);
    expect(w.findAll('[data-testid="interes"]')).toHaveLength(1);
  });

  it.each([EditarPersonaModal, EditarComercialModal, EditarProductosModal])('al guardar una ventana la ficha recarga', async (Ventana) => {
    const w = await montar();
    const store = useProspectosStore();
    const antes = store.fetchOne.mock.calls.length;
    w.findComponent(Ventana).vm.$emit('guardado');
    await flushPromises();
    expect(store.fetchOne.mock.calls.length).toBe(antes + 1);
  });
});
