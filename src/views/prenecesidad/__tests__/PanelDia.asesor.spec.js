import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { asesor: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import PanelDia from '@/views/prenecesidad/PanelDia.vue';
import AgeCard from '@/components/common/AgeCard.vue';
import MetaBar from '@/components/common/MetaBar.vue';

enableAutoUnmount(afterEach);

const ANA = { usr_id: 4, usr_nombre: 'Ana', usr_apellido: 'Ruiz' };
const prosp = (id, asesor = ANA) => ({ prosp_id: id, asesor, persona: { persona_nombre: 'LUIS', persona_telefono_principal: '3001234567' } });
const completado = (id, asesor) => ({
  gest_id: id, gest_fecha_hora: '2026-12-14T10:00:00',
  prospecto: { prosp_id: 20 + id, asesor, persona: { persona_nombre: 'LUIS', persona_telefono_principal: '6075712345' } },
  resultado: { resultado_nombre: 'Interesado' }
});
const PANEL = {
  urgentes: [prosp(11)], hoy: [prosp(12, null)], nuevos: [prosp(13)],
  completados_hoy: [completado(1, ANA), completado(2, null)], contratos_mes: 7, fecha: null
};

beforeEach(() => {
  reportesApi.asesor.mockReset();
  reportesApi.asesor.mockResolvedValue({ data: { totales: { contratos: 3 }, meta: { meta_contratos: 10 } } });
});

async function montar(rol, panel = {}) {
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: {
      svAuth: { usuario: { usr_id: 9, usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS', rol: { rol_codigo: rol } } },
      svProspectos: { panelDia: { ...PANEL, ...panel } }
    }
  });
  const w = mount(PanelDia, {
    global: { plugins: [pinia], stubs: { AgeCard: true, MetaBar: true, RegistrarGestion: true, NuevoProspecto: true, EmptyState: true } }
  });
  await flushPromises();
  return w;
}
const contratos = (w) => w.find('[data-testid="contratos-mes"]').text();

describe.each(['SUPERVISOR', 'SUPER_ADMIN'])('PanelDia como %s', (rol) => {
  it('las tarjetas de Urgentes, Para hoy y Nuevos muestran el asesor', async () => {
    const tarjetas = (await montar(rol)).findAllComponents(AgeCard);
    expect(tarjetas).toHaveLength(3);
    for (const t of tarjetas) expect(t.props('mostrarAsesor')).toBe(true);
  });

  it('Completados hoy dice el asesor de cada prospecto', async () => {
    const lineas = (await montar(rol)).findAll('[data-testid="asesor"]').map((l) => l.text());
    expect(lineas).toEqual(['Asesor: Ana Ruiz', 'Sin asesor']);
  });

  it('Contratos mes sale del panel, sin reporte personal ni barra de meta', async () => {
    const w = await montar(rol);
    expect(contratos(w)).toBe('7');
    expect(reportesApi.asesor).not.toHaveBeenCalled();
    expect(w.findComponent(MetaBar).exists()).toBe(false);
  });

  it('si el servidor no manda contratos_mes muestra 0', async () => {
    expect(contratos(await montar(rol, { contratos_mes: undefined }))).toBe('0');
  });
});

describe.each(['ASESOR', 'AGENTE_SVC'])('PanelDia como %s', (rol) => {
  it('no muestra la línea del asesor', async () => {
    const w = await montar(rol);
    for (const t of w.findAllComponents(AgeCard)) expect(t.props('mostrarAsesor')).toBe(false);
    expect(w.find('[data-testid="asesor"]').exists()).toBe(false);
  });

  it('Contratos mes y la barra de meta salen de su reporte', async () => {
    const w = await montar(rol);
    expect(reportesApi.asesor).toHaveBeenCalledWith(9, { mes: expect.any(Number), anio: expect.any(Number) });
    expect(contratos(w)).toBe('3');
    const barra = w.findComponent(MetaBar);
    expect(barra.props('actual')).toBe(3);
    expect(barra.props('meta')).toBe(10);
  });
});
