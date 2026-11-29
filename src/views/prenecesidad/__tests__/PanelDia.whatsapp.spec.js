import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { asesor: vi.fn(async () => ({ data: null })) } }));

import PanelDia from '@/views/prenecesidad/PanelDia.vue';

enableAutoUnmount(afterEach);

async function montar(telefono) {
  const completado = {
    gest_id: 7, gest_fecha_hora: '2026-11-29T10:00:00',
    prospecto: { prosp_id: 1, persona: { persona_nombre: 'ANA', persona_telefono_principal: telefono } },
    resultado: { resultado_nombre: 'Interesado' }
  };
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: {
      svAuth: { usuario: { usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS' } },
      svProspectos: { panelDia: { urgentes: [], hoy: [], nuevos: [], completados_hoy: [completado], fecha: null } }
    }
  });
  const w = mount(PanelDia, {
    global: { plugins: [pinia], stubs: { AgeCard: true, MetaBar: true, RegistrarGestion: true, NuevoProspecto: true, EmptyState: true } }
  });
  await flushPromises();
  return w;
}

describe('PanelDia: WhatsApp en Completados hoy', () => {
  it('con celular muestra el enlace', async () => {
    const a = (await montar('3001234567')).find('[data-testid="whatsapp"]');
    expect(a.attributes('href')).toBe('https://wa.me/573001234567?text=' + encodeURIComponent('Hola Ana, le saluda Carmen Contreras de Los Olivos.'));
  });

  it('con fijo no muestra el enlace', async () => {
    expect((await montar('5712345')).find('[data-testid="whatsapp"]').exists()).toBe(false);
  });
});
