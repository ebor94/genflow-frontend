import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { push, dia } = vi.hoisted(() => ({ push: vi.fn(), dia: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/api/agendaApi', () => ({
  agendaApi: { dia, mes: vi.fn().mockResolvedValue({ data: {} }) },
  eventosAgendaApi: {}
}));
vi.mock('@/api/usuariosApi', () => ({ usuariosApi: { list: vi.fn().mockResolvedValue({ data: [] }) } }));

import { useAuthStore } from '@/stores/useAuthStore';
import AgendaUnificada from '@/views/comun/AgendaUnificada.vue';

const gestion = (extra) => ({
  prosp_id: 21,
  prosp_grupo_id: 1,
  prosp_area_id: 1,
  prosp_prox_gestion_hora: '09:00:00',
  persona: { persona_id: 5, persona_nombre: 'Cliente', persona_apellido: 'Prueba' },
  estado: { estado_nombre: 'Nuevo' },
  asesor: { usr_nombre: 'Asesor', usr_apellido: 'Prueba' },
  empresa: null,
  ...extra
});

// Monta la agenda con una sola gestión del día y toca su botón "Abrir →".
async function abrir(g) {
  dia.mockResolvedValue({ data: { gestiones: [g], eventos: [] } });
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).rolCodigo = 'ASESOR';
  const w = mount(AgendaUnificada, {
    global: { plugins: [pinia], stubs: { MiniCalendar: true, NuevoEventoAgendaModal: true } }
  });
  await flushPromises();
  const boton = w.findAll('button').find((b) => b.text().includes('Abrir'));
  await boton.trigger('click');
}

beforeEach(() => { push.mockReset(); dia.mockReset(); });

describe('AgendaUnificada: abrir una gestión', () => {
  it('un cliente de Prenecesidad abre su ficha', async () => {
    await abrir(gestion());
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 21 } });
  });

  it('un cliente con empresa sigue abriendo la ficha de la empresa', async () => {
    await abrir(gestion({ prosp_grupo_id: 2, prosp_area_id: 2, empresa: { empresa_id: 8, empresa_razon_social: 'Empresa Prueba' } }));
    expect(push).toHaveBeenCalledWith({ name: 'emp-ficha', params: { id: 8 } });
  });

  it('un cliente de PAP sigue abriendo Mis visitas', async () => {
    await abrir(gestion({ prosp_grupo_id: 3, prosp_area_id: 3 }));
    expect(push).toHaveBeenCalledWith({ name: 'pap-mis-visitas' });
  });
});
