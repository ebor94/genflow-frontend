import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { gestionesApi } from '@/api/gestionesApi';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';
import BaseModal from '@/components/ui/BaseModal.vue';

const G = (id, extra = {}) => ({
  gest_id: id, gest_fecha_hora: '2026-12-09T10:40:00', gest_canal: 'llamada',
  asesor: { usr_nombre: 'Carmen', usr_apellido: 'Contreras' }, ...extra
});
const PAGINA = (items, hasMore = false, page = 1) => ({ success: true, data: { items, total: items.length, page, limit: 20, hasMore } });
const ERROR = (message) => ({ response: { data: { success: false, error: 'INTERNAL_ERROR', message } } });
const ids = (w) => w.findAllComponents(HistorialItem).map((c) => c.props('gestion').gest_id);

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function factory(props = {}) {
  return mount(GestionesClienteModal, {
    props: { open: true, prospId: 12, cliente: 'Ana Ruiz', ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

describe('GestionesClienteModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la página 1 del historial y pinta las gestiones sin Ver firma', async () => {
    gestionesApi.historial.mockResolvedValue(PAGINA([G(2, { gest_comentario: 'Pidió que la llamen el lunes' }), G(1)]));
    const w = factory();
    await flushPromises();
    expect(gestionesApi.historial).toHaveBeenCalledWith(12, { page: 1, limit: 20 });
    expect(w.text()).toContain('Gestiones del cliente');
    expect(w.find('[data-testid="gestiones-cliente"]').text()).toBe('Ana Ruiz');
    expect(ids(w)).toEqual([2, 1]);
    expect(w.findAllComponents(HistorialItem).every((c) => c.props('conVerFirma') === false)).toBe(true);
    expect(w.text()).toContain('Pidió que la llamen el lunes');
    expect(w.find('[data-testid="gestiones-mas"]').exists()).toBe(false);
  });

  it('cerrada no pide nada', async () => {
    factory({ open: false });
    await flushPromises();
    expect(gestionesApi.historial).not.toHaveBeenCalled();
  });

  it('muestra "Cargando gestiones…" mientras llega la primera página', async () => {
    const d = diferido();
    gestionesApi.historial.mockReturnValue(d.promise);
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cargando"]').text()).toBe('Cargando gestiones…');
    d.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(w.find('[data-testid="gestiones-cargando"]').exists()).toBe(false);
  });

  it('Cargar más pide la página 2 y la agrega al final sin repetir', async () => {
    gestionesApi.historial
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], true))
      .mockResolvedValueOnce(PAGINA([G(2), G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(gestionesApi.historial).toHaveBeenLastCalledWith(12, { page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 2, 1]);
    expect(w.find('[data-testid="gestiones-mas"]').exists()).toBe(false);
  });

  it('sin gestiones lo dice', async () => {
    gestionesApi.historial.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="gestiones-vacio"]').text()).toBe('Este cliente todavía no tiene gestiones');
  });

  it('con un error muestra el mensaje y Reintentar pide la misma página sin perder lo cargado', async () => {
    gestionesApi.historial
      .mockResolvedValueOnce(PAGINA([G(3)], true))
      .mockRejectedValueOnce(ERROR('Fuera de tu grupo'))
      .mockResolvedValueOnce(PAGINA([G(1)], false, 2));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="gestiones-mas"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="gestiones-error"]').text()).toContain('Fuera de tu grupo');
    expect(ids(w)).toEqual([3]);
    await w.find('[data-testid="gestiones-reintentar"]').trigger('click');
    await flushPromises();
    expect(gestionesApi.historial).toHaveBeenLastCalledWith(12, { page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 1]);
  });

  it('una respuesta pedida antes de cerrar no se pinta al volver a abrir', async () => {
    const vieja = diferido();
    const nueva = diferido();
    gestionesApi.historial.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
    const w = factory();
    await flushPromises();
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await flushPromises();
    vieja.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(ids(w)).toEqual([]);
    nueva.resolve(PAGINA([G(5)]));
    await flushPromises();
    expect(ids(w)).toEqual([5]);
  });

  it('al pasar a otro cliente descarta la respuesta del anterior', async () => {
    const primera = diferido();
    gestionesApi.historial.mockReturnValueOnce(primera.promise).mockResolvedValueOnce(PAGINA([G(9)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ prospId: 13, cliente: 'Luis Pérez' });
    await flushPromises();
    primera.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(gestionesApi.historial).toHaveBeenLastCalledWith(13, { page: 1, limit: 20 });
    expect(ids(w)).toEqual([9]);
  });

  it('cerrar la ventana emite close', async () => {
    gestionesApi.historial.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    w.findComponent(BaseModal).vm.$emit('close');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
