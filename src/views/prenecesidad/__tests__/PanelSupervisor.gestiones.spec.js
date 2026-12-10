import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { equipo: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import { diaLocal } from '@/utils/format';
import PanelSupervisor from '@/views/prenecesidad/PanelSupervisor.vue';

const FILA = {
  snap_usuario_id: 8, usuario: { usr_id: 8, usr_nombre: 'Carmen', usr_apellido: 'Contreras', usr_email: 'c@x' },
  snap_gestiones_realizadas: 5, snap_interesados_nuevos: 1, snap_contratos_cerrados: 0,
  snap_valor_vendido_cop: 0, snap_vencidas_acumuladas: 0, snap_meta_contratos: 0
};

function factory() {
  return mount(PanelSupervisor, {
    global: {
      plugins: [createTestingPinia({
        createSpy: vi.fn,
        initialState: { svAuth: { usuario: { usr_id: 7, grupos_supervisados: [{ grupo_id: 1, grupo_nombre: 'Prenecesidad 1' }] } } }
      })],
      stubs: { CargarListaModal: true, GestionesAsesorModal: true, teleport: true }
    }
  });
}
const modal = (w) => w.findComponent({ name: 'GestionesAsesorModal' });

describe('PanelSupervisor · gestiones del asesor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reportesApi.equipo.mockResolvedValue({ success: true, data: { registra_ventas: false, asesores: [FILA] } });
  });

  it('empieza con la ventana cerrada', async () => {
    const w = factory();
    await flushPromises();
    expect(modal(w).props('open')).toBe(false);
  });

  it('el clic en las gestiones de un asesor abre la ventana con él y el rango del panel', async () => {
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="btn-gestiones-8"]').trigger('click');
    expect(modal(w).props('open')).toBe(true);
    expect(modal(w).props('asesor')).toEqual(expect.objectContaining({ usrId: 8, nombre: 'Carmen Contreras' }));
    expect(modal(w).props('desde')).toBe(diaLocal());
    expect(modal(w).props('hasta')).toBe(diaLocal());
  });

  it('si el supervisor cambió las fechas, la ventana toma el rango nuevo', async () => {
    const w = factory();
    await flushPromises();
    const [desde] = w.findAll('input[type="date"]');
    await desde.setValue('2026-12-01');
    await flushPromises();
    await w.get('[data-testid="btn-gestiones-8"]').trigger('click');
    expect(modal(w).props('desde')).toBe('2026-12-01');
    expect(modal(w).props('hasta')).toBe(diaLocal());
  });

  it('al cerrar la ventana se quita', async () => {
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="btn-gestiones-8"]').trigger('click');
    modal(w).vm.$emit('close');
    await flushPromises();
    expect(modal(w).props('open')).toBe(false);
  });
});
