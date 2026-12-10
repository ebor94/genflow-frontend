import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { push, buscar } = vi.hoisted(() => ({ push: vi.fn(), buscar: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/api/buscadorApi', () => ({ buscadorApi: { buscar } }));

import BusquedaGlobalModal from '@/components/crm/BusquedaGlobalModal.vue';

const prospecto = (extra) => ({
  prosp_id: 11,
  persona: { persona_nombre: 'Cliente', persona_apellido: 'Prueba', persona_telefono_principal: '3001234567' },
  estado: { estado_nombre: 'Nuevo' },
  asesor: { usr_nombre: 'Asesor' },
  ...extra
});

function montar() {
  return mount(BusquedaGlobalModal, {
    props: { open: true },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

// Escribe en el buscador, deja pasar la espera de 300 ms y la respuesta.
async function buscarCon(texto, prospectos) {
  buscar.mockResolvedValue({ data: { personas: [], prospectos, empresas: [], casos: [] } });
  const w = montar();
  await w.find('input').setValue(texto);
  vi.advanceTimersByTime(300);
  await flushPromises();
  return w;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  push.mockReset();
  buscar.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('BusquedaGlobalModal: número de orden', () => {
  it('muestra el número de orden en la línea del prospecto que lo tiene', async () => {
    const w = await buscarCon('42662', [prospecto({ prosp_orden_servicio: '42662' })]);
    expect(buscar).toHaveBeenCalledWith('42662');
    expect(w.find('[data-testid="orden-11"]').text()).toBe('· Orden 42662');
  });

  it('sin número de orden no muestra nada', async () => {
    const w = await buscarCon('Cliente', [prospecto({ prosp_orden_servicio: null })]);
    expect(w.text()).toContain('Cliente Prueba');
    expect(w.find('[data-testid="orden-11"]').exists()).toBe(false);
  });

  it('el texto de ayuda menciona el número de orden', () => {
    expect(montar().find('input').attributes('placeholder')).toBe('Nombre, teléfono, email, NIT, # orden, # caso...');
  });

  it('tocar un resultado cierra la ventana y abre el cliente', async () => {
    const w = await buscarCon('42662', [prospecto({ prosp_orden_servicio: '42662' })]);
    await w.find('li').trigger('click');
    expect(w.emitted('close')).toHaveLength(1);
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 11 } });
  });
});
