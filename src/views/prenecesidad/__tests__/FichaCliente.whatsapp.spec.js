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

import FichaCliente from '@/views/prenecesidad/FichaCliente.vue';
import QuickActionRow from '@/components/common/QuickActionRow.vue';

enableAutoUnmount(afterEach);

async function montar(telefono) {
  const activo = {
    prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_prioridad: 3, productos: [],
    persona: { persona_nombre: 'Marta', persona_telefono_principal: telefono },
    asesor: {}, estado: { estado_nombre: 'Nuevo' }
  };
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: {
      svAuth: { usuario: { usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS' } },
      svProspectos: { activo }
    }
  });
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

describe('FichaCliente: WhatsApp en la fila de acciones', () => {
  it('con celular pasa el enlace con el saludo del asesor de la sesión', async () => {
    const w = await montar('3001234567');
    expect(w.findComponent(QuickActionRow).props('whatsapp'))
      .toBe('https://wa.me/573001234567?text=' + encodeURIComponent('Hola Marta, le saluda Carmen Contreras de Los Olivos.'));
  });

  it('con fijo pasa vacío', async () => {
    const w = await montar('6075712345');
    expect(w.findComponent(QuickActionRow).props('whatsapp')).toBe('');
  });
});
