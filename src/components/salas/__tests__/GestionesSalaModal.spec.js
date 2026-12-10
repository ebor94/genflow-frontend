import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { gestiones: vi.fn() } }));

import { salasApi } from '@/api/salasApi';
import GestionesSalaModal from '@/components/salas/GestionesSalaModal.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import { useToastStore } from '@/stores/useToastStore';

const HOMENAJE = { id: 57, contratante_nombre: 'MARTA GOMEZ', cliente: { prosp_id: 901, nombre: 'Juan Ruiz' } };
const ETIQUETA = 'Cliente de Carmen Contreras · Contactado';
const G = (id, extra = {}) => ({
  gest_id: id, gest_fecha_hora: '2026-11-18T10:40:00', gest_canal: 'llamada',
  asesor: { usr_nombre: 'Carmen', usr_apellido: 'Contreras' }, ...extra
});
const PAGINA = (items, hasMore = false, page = 1) => ({ success: true, data: { items, total: items.length, page, limit: 20, hasMore } });
const ERROR = (error, message) => ({ response: { data: { success: false, error, message } } });
const ids = (w) => w.findAllComponents(HistorialItem).map((c) => c.props('gestion').gest_id);

function diferido() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function factory(props = {}) {
  return mount(GestionesSalaModal, {
    props: { open: true, homenaje: HOMENAJE, etiqueta: ETIQUETA, ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

describe('GestionesSalaModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la página 1 y pinta las gestiones sin Ver firma', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([G(2, { gest_comentario: 'Pidió que lo llamen el lunes' }), G(1)]));
    const w = factory();
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenCalledWith(57, { page: 1, limit: 20 });
    expect(w.text()).toContain('Gestiones del cliente');
    expect(w.find('[data-testid="gestiones-cliente"]').text()).toBe('Juan Ruiz');
    expect(w.find('[data-testid="gestiones-etiqueta"]').text()).toBe(ETIQUETA);
    expect(ids(w)).toEqual([2, 1]);
    expect(w.findAllComponents(HistorialItem).every((c) => c.props('conVerFirma') === false)).toBe(true);
    expect(w.text()).toContain('Pidió que lo llamen el lunes');
    expect(w.find('[data-testid="gestiones-mas"]').exists()).toBe(false);
  });

  it('sin nombre del cliente dice "Sin nombre registrado"', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([G(1)]));
    const w = factory({ homenaje: { id: 57, contratante_nombre: 'MARTA GOMEZ', cliente: { prosp_id: 901, nombre: null } } });
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cliente"]').text()).toBe('Sin nombre registrado');
  });

  it('muestra "Cargando gestiones…" mientras llega la primera página', async () => {
    const d = diferido();
    salasApi.gestiones.mockReturnValue(d.promise);
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cargando"]').text()).toBe('Cargando gestiones…');
    d.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cargando"]').exists()).toBe(false);
  });

  it('Cargar más pide la página 2 y la agrega al final', async () => {
    salasApi.gestiones
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], true))
      .mockResolvedValueOnce(PAGINA([G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenLastCalledWith(57, { page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 2, 1]);
    expect(w.find('[data-testid="gestiones-mas"]').exists()).toBe(false);
  });

  it('Cargar más no repite una gestión que ya está en la lista', async () => {
    salasApi.gestiones
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], true))
      .mockResolvedValueOnce(PAGINA([G(2), G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(ids(w)).toEqual([3, 2, 1]);
  });

  it('sin gestiones lo dice', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-vacio"]').text()).toBe('Este cliente todavía no tiene gestiones');
    expect(w.find('[data-testid="gestiones-lista"]').exists()).toBe(false);
  });

  it.each(['HOMENAJE_CERRADO', 'HOMENAJE_NO_ENCONTRADO', 'SIN_ATENDER'])('con %s avisa y pide recargar la lista', async (codigo) => {
    salasApi.gestiones.mockRejectedValue(ERROR(codigo, 'Mensaje del servidor'));
    const w = factory();
    await flushPromises();
    expect(useToastStore().warning).toHaveBeenCalledWith('Mensaje del servidor');
    expect(w.emitted('recargar')).toHaveLength(1);
    expect(w.find('[data-testid="gestiones-error"]').exists()).toBe(false);
  });

  it('con otro error muestra el mensaje y Reintentar vuelve a pedir la misma página', async () => {
    salasApi.gestiones
      .mockRejectedValueOnce(ERROR('INTERNAL_ERROR', 'Error interno'))
      .mockResolvedValueOnce(PAGINA([G(1)]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-error"]').text()).toContain('Error interno');
    expect(w.emitted('recargar')).toBeUndefined();
    await w.find('[data-testid="gestiones-reintentar"]').trigger('click');
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenCalledTimes(2);
    expect(salasApi.gestiones).toHaveBeenLastCalledWith(57, { page: 1, limit: 20 });
    expect(w.find('[data-testid="gestiones-error"]').exists()).toBe(false);
    expect(ids(w)).toEqual([1]);
  });

  it('si falla Cargar más conserva lo cargado y Reintentar pide la página 2', async () => {
    salasApi.gestiones
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], true))
      .mockRejectedValueOnce(ERROR('INTERNAL_ERROR', 'Error interno'))
      .mockResolvedValueOnce(PAGINA([G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(ids(w)).toEqual([3, 2]);
    expect(w.find('[data-testid="gestiones-error"]').text()).toContain('Error interno');
    await w.find('[data-testid="gestiones-reintentar"]').trigger('click');
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenLastCalledWith(57, { page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 2, 1]);
  });

  it('una respuesta pedida antes de cerrar no se pinta al volver a abrir', async () => {
    const vieja = diferido();
    const nueva = diferido();
    salasApi.gestiones.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
    const w = factory();
    await flushPromises();
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await flushPromises();
    vieja.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(ids(w)).toEqual([]);
    expect(w.find('[data-testid="gestiones-cargando"]').exists()).toBe(true);
    nueva.resolve(PAGINA([G(5)]));
    await flushPromises();
    expect(ids(w)).toEqual([5]);
  });

  it('al pasar a otra sala descarta la respuesta de la anterior', async () => {
    const primera = diferido();
    salasApi.gestiones
      .mockReturnValueOnce(primera.promise)
      .mockResolvedValueOnce(PAGINA([G(9)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ homenaje: { id: 58, contratante_nombre: 'JUAN RUIZ', cliente: { prosp_id: 902, nombre: 'Ana Rojas' } } });
    await flushPromises();
    primera.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(salasApi.gestiones).toHaveBeenLastCalledWith(58, { page: 1, limit: 20 });
    expect(ids(w)).toEqual([9]);
  });

  it('cerrar la ventana emite close', async () => {
    salasApi.gestiones.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    w.findComponent(BaseModal).vm.$emit('close');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
