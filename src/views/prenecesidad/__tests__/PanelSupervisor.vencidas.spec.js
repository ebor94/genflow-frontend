import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { equipo: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import PanelSupervisor from '@/views/prenecesidad/PanelSupervisor.vue';

const fila = (usrId, nombre, apellido, vencidas) => ({
  snap_usuario_id: usrId, usuario: { usr_id: usrId, usr_nombre: nombre, usr_apellido: apellido, usr_email: 'x@x' },
  snap_gestiones_realizadas: 0, snap_interesados_nuevos: 0, snap_contratos_cerrados: 0,
  snap_valor_vendido_cop: 0, snap_vencidas_acumuladas: vencidas, snap_meta_contratos: 0
});
const CARMEN = fila(8, 'Carmen', 'Contreras', 4);
const LUIS = fila(9, 'Luis', 'Pérez', 2);
const UN_GRUPO = [{ grupo_id: 1, grupo_nombre: 'Prenecesidad 1' }];
const DOS_GRUPOS = [{ grupo_id: 1, grupo_nombre: 'Prenecesidad 1' }, { grupo_id: 11, grupo_nombre: 'Prenecesidad 2' }];
const respuesta = (asesores) => ({ success: true, data: { registra_ventas: false, asesores } });

// Por omisión, como lo monta la ruta /prenec/supervisor.
function factory(grupos, props = { conVencidas: true }) {
  return mount(PanelSupervisor, {
    props,
    global: {
      plugins: [createTestingPinia({
        createSpy: vi.fn,
        initialState: { svAuth: { usuario: { usr_id: 7, grupos_supervisados: grupos } } }
      })],
      stubs: { CargarListaModal: true, GestionesAsesorModal: true, VencidasAsesorModal: true, teleport: true }
    }
  });
}
const modal = (w) => w.findComponent({ name: 'VencidasAsesorModal' });

describe('PanelSupervisor · vencidas del asesor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reportesApi.equipo.mockImplementation(async (grupoId) => respuesta(grupoId === 11 ? [LUIS] : [CARMEN]));
  });

  it('empieza con la ventana cerrada', async () => {
    const w = factory(UN_GRUPO);
    await flushPromises();
    expect(modal(w).props('open')).toBe(false);
  });

  it('con un grupo, el clic en las vencidas abre la ventana con el asesor y ese grupo', async () => {
    const w = factory(UN_GRUPO);
    await flushPromises();
    await w.get('[data-testid="btn-vencidas-8"]').trigger('click');
    expect(modal(w).props('open')).toBe(true);
    expect(modal(w).props('asesor')).toEqual({ usrId: 8, nombre: 'Carmen Contreras', grupoId: 1 });
  });

  it('en Consolidado, cada fila abre la ventana con el grupo de donde salió', async () => {
    const w = factory(DOS_GRUPOS);
    await flushPromises();
    await w.get('[data-testid="btn-vencidas-9"]').trigger('click');
    expect(modal(w).props('asesor')).toEqual({ usrId: 9, nombre: 'Luis Pérez', grupoId: 11 });
    await w.get('[data-testid="btn-vencidas-8"]').trigger('click');
    expect(modal(w).props('asesor')).toEqual({ usrId: 8, nombre: 'Carmen Contreras', grupoId: 1 });
  });

  it('en la pestaña de un grupo, la ventana pide ese grupo', async () => {
    const w = factory(DOS_GRUPOS);
    await flushPromises();
    const pestana = w.findAll('button').find((b) => b.text().startsWith('Prenecesidad 2'));
    await pestana.trigger('click');
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    await w.get('[data-testid="btn-vencidas-9"]').trigger('click');
    expect(modal(w).props('asesor')).toEqual({ usrId: 9, nombre: 'Luis Pérez', grupoId: 11 });
  });

  it('el KPI de Vencidas sigue sumando las de las filas', async () => {
    const w = factory(DOS_GRUPOS);
    await flushPromises();
    expect(w.text()).toContain('Vencidas');
    const kpi = w.findAllComponents({ name: 'KpiCard' }).find((k) => k.props('label') === 'Vencidas');
    expect(kpi.props('value')).toBe(6);
  });

  it('al cerrar la ventana se quita', async () => {
    const w = factory(UN_GRUPO);
    await flushPromises();
    await w.get('[data-testid="btn-vencidas-8"]').trigger('click');
    modal(w).vm.$emit('close');
    await flushPromises();
    expect(modal(w).props('open')).toBe(false);
  });

  it('sin conVencidas (Empresariales, PAP, SVC) el número no es botón y la ventana no se monta', async () => {
    const w = factory(DOS_GRUPOS, {});
    await flushPromises();
    expect(w.find('[data-testid="btn-vencidas-8"]').exists()).toBe(false);
    expect(w.find('[data-testid="btn-vencidas-9"]').exists()).toBe(false);
    expect(modal(w).exists()).toBe(false);
  });
});
