import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { actualizarProductos: vi.fn() } }));

import { prospectosApi } from '@/api/prospectosApi';
import { useToastStore } from '@/stores/useToastStore';
import SelectorProductos from '@/components/crm/SelectorProductos.vue';
import EditarProductosModal from '@/components/crm/EditarProductosModal.vue';

enableAutoUnmount(afterEach);

const ACTUALES = [
  { pp_id: 1, pp_prod_id: 10, pp_es_principal: 1, pp_nota: null, producto: { prod_id: 10, prod_nombre: 'Servicio' } },
  { pp_id: 2, pp_prod_id: 11, pp_es_principal: 0, pp_nota: 'para la mamá', producto: { prod_id: 11, prod_nombre: 'Cremación' } }
];
const CATALOGO = [{ prod_id: 10 }, { prod_id: 11 }, { prod_id: 12 }];
const PROSP = { prosp_id: 900, productos: ACTUALES };

function montar(prospecto = PROSP) {
  return mount(EditarProductosModal, {
    props: { open: true, prospecto, productos: CATALOGO },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true, SelectorProductos: true } }
  });
}
const selector = (w) => w.findComponent(SelectorProductos);
const guardar = async (w) => { await w.get('[data-testid="guardar"]').trigger('click'); await flushPromises(); };

beforeEach(() => {
  prospectosApi.actualizarProductos.mockReset();
  prospectosApi.actualizarProductos.mockResolvedValue({ data: {} });
});

describe('EditarProductosModal', () => {
  it('el selector arranca con los productos actuales, el catálogo y las filas guardadas', () => {
    const w = montar();
    expect(selector(w).props('modelValue')).toEqual([
      { prod_id: 10, es_principal: true, nota: null },
      { prod_id: 11, es_principal: false, nota: 'para la mamá' }
    ]);
    expect(selector(w).props('productos')).toEqual(CATALOGO);
    expect(selector(w).props('actuales')).toEqual(ACTUALES);
  });

  it('sin productos arranca vacío', () => {
    const w = montar({ prosp_id: 900 });
    expect(selector(w).props('modelValue')).toEqual([]);
  });

  it('envía la lista nueva, avisa y se cierra', async () => {
    const w = montar();
    const nueva = [{ prod_id: 12, es_principal: true, nota: null }];
    await selector(w).vm.$emit('update:modelValue', nueva);
    await guardar(w);
    expect(prospectosApi.actualizarProductos).toHaveBeenCalledWith(900, nueva);
    expect(useToastStore().success).toHaveBeenCalledWith('Datos guardados');
    expect(w.emitted('guardado')).toHaveLength(1);
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('la misma lista en otro orden no llama al backend', async () => {
    const w = montar();
    await selector(w).vm.$emit('update:modelValue', [
      { prod_id: 11, es_principal: false, nota: 'para la mamá' },
      { prod_id: 10, es_principal: true, nota: null }
    ]);
    await guardar(w);
    expect(prospectosApi.actualizarProductos).not.toHaveBeenCalled();
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('cambiar solo el principal sí guarda', async () => {
    const w = montar();
    await selector(w).vm.$emit('update:modelValue', [
      { prod_id: 10, es_principal: false, nota: null },
      { prod_id: 11, es_principal: true, nota: 'para la mamá' }
    ]);
    await guardar(w);
    expect(prospectosApi.actualizarProductos).toHaveBeenCalledTimes(1);
  });

  it('error: aviso y sigue abierta', async () => {
    prospectosApi.actualizarProductos.mockRejectedValue({ response: { data: { message: 'Solo puede haber un producto principal' } } });
    const w = montar();
    await selector(w).vm.$emit('update:modelValue', []);
    await guardar(w);
    expect(useToastStore().error).toHaveBeenCalledWith('Solo puede haber un producto principal');
    expect(w.emitted('update:open')).toBeUndefined();
  });
});
