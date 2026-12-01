import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/personasApi', () => ({ personasApi: { buscar: vi.fn(), create: vi.fn() } }));

import { personasApi } from '@/api/personasApi';
import { useConfigStore } from '@/stores/useConfigStore';
import { useProspectosStore } from '@/stores/useProspectosStore';
import NuevoProspecto from '@/components/crm/NuevoProspecto.vue';

async function enPaso2() {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useConfigStore(pinia).actual = {
    productos: [], fuentes: [], puntos: [],
    estados: [{ estado_id: 11, estado_grupo_id: 1, estado_activo: 1, estado_orden: 1, estado_nombre: 'Nuevo', estado_es_ganado: 0 }]
  };
  personasApi.buscar.mockRejectedValue({ response: { status: 404 } });
  const w = mount(NuevoProspecto, {
    props: { open: false, areaId: 1, grupoId: 1 },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  await w.setProps({ open: true });
  await w.find('input').setValue('3001234567');
  await w.findAll('button').find((b) => b.text().trim() === 'Validar teléfono').trigger('click');
  await flushPromises();
  return { w, store: useProspectosStore(pinia) };
}

async function crear(w, store) {
  personasApi.create.mockResolvedValue({ data: { persona_id: 500 } });
  store.crear.mockResolvedValue({ prosp_id: 900 });
  const nombre = w.findAll('input').find((i) => i.element.value === '' && i.attributes('type') !== 'email');
  await nombre.setValue('Marta');
  await w.findAll('button').find((b) => b.text().trim() === 'Crear prospecto').trigger('click');
  await flushPromises();
  return store.crear.mock.calls[0][0];
}

describe('NuevoProspecto: número de orden (contrato)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('el campo está en Datos comerciales, es opcional, con el ejemplo y hasta 20 caracteres', async () => {
    const { w } = await enPaso2();
    const campo = w.get('[data-testid="campo-orden"]');
    expect(w.get('label[for="nuevo-prospecto-orden"]').text()).toBe('Número de orden (contrato)');
    expect(campo.attributes('placeholder')).toBe('Ej. 42662');
    expect(campo.attributes('maxlength')).toBe('20');
    expect(campo.attributes('required')).toBeUndefined();
  });

  it('envía el número sin espacios', async () => {
    const { w, store } = await enPaso2();
    await w.get('[data-testid="campo-orden"]').setValue(' 42 662 ');
    const payload = await crear(w, store);
    expect(payload.prosp_orden_servicio).toBe('42662');
  });

  it('sin número no lo envía', async () => {
    const { w, store } = await enPaso2();
    const payload = await crear(w, store);
    expect(payload.prosp_orden_servicio).toBeUndefined();
  });
});
