import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { asesor: vi.fn(async () => ({ data: null })) } }));

import PanelDia from '@/views/prenecesidad/PanelDia.vue';
import AgeCard from '@/components/common/AgeCard.vue';

enableAutoUnmount(afterEach);

const prosp = (id) => ({ prosp_id: id, persona: { persona_nombre: 'ANA', persona_telefono_principal: '3001234567' } });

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
      svProspectos: { panelDia: { urgentes: [prosp(11)], hoy: [prosp(12)], nuevos: [prosp(13)], completados_hoy: [completado], fecha: null } }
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
    expect(a.attributes('aria-label')).toBe('WhatsApp de Ana (se abre en otra pestaña)');
    expect(a.attributes('title')).toBeUndefined();
  });

  it('con fijo no muestra el enlace', async () => {
    expect((await montar('5712345')).find('[data-testid="whatsapp"]').exists()).toBe(false);
  });
});

describe('PanelDia: WhatsApp en las tarjetas', () => {
  it('Urgentes, Para hoy y Nuevos activan whatsapp en AgeCard', async () => {
    const tarjetas = (await montar('3001234567')).findAllComponents(AgeCard);
    expect(tarjetas).toHaveLength(3);
    for (const t of tarjetas) expect(t.props('whatsapp')).toBe(true);
  });
});
