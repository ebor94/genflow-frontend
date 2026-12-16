import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { equipoGestiones: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import GestionesAsesorModal from '@/components/dashboard/GestionesAsesorModal.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import { fmtFechaHora } from '@/utils/format';

const CLIENTE = { prosp_id: 12, nombre: 'Ana Ruiz', telefono: '3001234567', area_codigo: 'PRENEC' };
const G = (id, extra = {}) => ({ gest_id: id, gest_fecha_hora: '2026-12-10T10:40:00', gest_canal: 'llamada', cliente: CLIENTE, ...extra });
const PAGINA = (items, { total = items.length, hasMore = false, page = 1 } = {}) =>
  ({ success: true, data: { desde: '2026-12-01', hasta: '2026-12-10', items, total, page, limit: 20, hasMore } });
const ERROR = (message) => ({ response: { data: { success: false, error: 'INTERNAL_ERROR', message } } });
const ids = (w) => w.findAllComponents(HistorialItem).map((c) => c.props('gestion').gest_id);
const ASESOR = { usrId: 8, nombre: 'Carmen Contreras' };

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function factory(props = {}) {
  return mount(GestionesAsesorModal, {
    props: { open: true, asesor: ASESOR, desde: '2026-12-01', hasta: '2026-12-10', ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true, VerFirmaModal: true } }
  });
}

describe('GestionesAsesorModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la página 1 del asesor en el rango y pinta las gestiones con fecha y hora', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(2, { gest_comentario: 'Pidió que la llamen el lunes' }), G(1)]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenCalledWith({ asesor_id: 8, desde: '2026-12-01', hasta: '2026-12-10', page: 1, limit: 20 });
    expect(w.text()).toContain('Gestiones de Carmen Contreras');
    expect(w.get('[data-testid="gestiones-asesor-total"]').text()).toBe('2 gestiones · 2026-12-01 → 2026-12-10');
    expect(ids(w)).toEqual([2, 1]);
    expect(w.findAll('[data-testid="fecha-gestion"]').map((e) => e.text()))
      .toEqual([fmtFechaHora('2026-12-10T10:40:00'), fmtFechaHora('2026-12-10T10:40:00')]);
    expect(w.text()).toContain('Pidió que la llamen el lunes');
    expect(w.find('[data-testid="gestiones-asesor-mas"]').exists()).toBe(false);
  });

  it('una sola gestión en un solo día', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(1)]));
    const w = factory({ desde: '2026-12-10', hasta: '2026-12-10' });
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-total"]').text()).toBe('1 gestión · 2026-12-10');
  });

  it('el total es el del backend aunque la página traiga menos', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(3), G(2)], { total: 45, hasMore: true }));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-total"]').text()).toBe('45 gestiones · 2026-12-01 → 2026-12-10');
  });

  it('cada gestión dice de qué cliente es', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([
      G(2), G(1, { cliente: { prosp_id: 13, nombre: null, telefono: null, area_codigo: 'PRENEC' } })
    ]));
    const w = factory();
    await flushPromises();
    const g2 = w.get('[data-testid="gestion-2"]');
    expect(g2.get('[data-testid="cliente-nombre"]').text()).toBe('Ana Ruiz');
    expect(g2.get('[data-testid="cliente-telefono"]').text()).toBe('3001234567');
    const g1 = w.get('[data-testid="gestion-1"]');
    expect(g1.get('[data-testid="cliente-nombre"]').text()).toBe('Sin nombre');
    expect(g1.get('[data-testid="cliente-telefono"]').text()).toBe('—');
  });

  it('Ver cliente abre la ficha de Prenecesidad y cierra la ventana', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(2)]));
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="btn-ver-cliente-2"]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 12 } });
    expect(w.emitted('close')).toHaveLength(1);
  });

  it.each([['SVC'], [null]])('con un cliente de área %p no hay Ver cliente', async (area) => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([G(2, { cliente: { ...CLIENTE, area_codigo: area } })]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="btn-ver-cliente-2"]').exists()).toBe(false);
    expect(w.get('[data-testid="cliente-nombre"]').text()).toBe('Ana Ruiz');
  });

  it('cerrada no pide nada', async () => {
    factory({ open: false });
    await flushPromises();
    expect(reportesApi.equipoGestiones).not.toHaveBeenCalled();
  });

  it('muestra "Cargando…" mientras llega la primera página', async () => {
    const d = diferido();
    reportesApi.equipoGestiones.mockReturnValue(d.promise);
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-cargando"]').text()).toBe('Cargando…');
    d.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(w.find('[data-testid="gestiones-asesor-cargando"]').exists()).toBe(false);
  });

  it('Cargar más pide la página 2 y la agrega al final sin repetir', async () => {
    reportesApi.equipoGestiones
      .mockResolvedValueOnce(PAGINA([G(3), G(2)], { total: 3, hasMore: true }))
      .mockResolvedValueOnce(PAGINA([G(2), G(1)], { total: 3, page: 2 }));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-mas"]').text()).toBe('Cargar más');
    await w.get('[data-testid="gestiones-asesor-mas"]').trigger('click');
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenLastCalledWith({ asesor_id: 8, desde: '2026-12-01', hasta: '2026-12-10', page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 2, 1]);
    expect(w.find('[data-testid="gestiones-asesor-mas"]').exists()).toBe(false);
  });

  it('sin gestiones lo dice y no muestra el total', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-vacio"]').text()).toBe('Sin gestiones en este rango');
    expect(w.find('[data-testid="gestiones-asesor-total"]').exists()).toBe(false);
  });

  it('con un error muestra el mensaje y Reintentar pide la misma página sin perder lo cargado', async () => {
    reportesApi.equipoGestiones
      .mockResolvedValueOnce(PAGINA([G(3)], { total: 2, hasMore: true }))
      .mockRejectedValueOnce(ERROR('Fuera de tu alcance'))
      .mockResolvedValueOnce(PAGINA([G(1)], { total: 2, page: 2 }));
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="gestiones-asesor-mas"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="gestiones-asesor-error"]').text()).toContain('Fuera de tu alcance');
    expect(ids(w)).toEqual([3]);
    expect(w.get('[data-testid="gestiones-asesor-reintentar"]').text()).toBe('Reintentar');
    await w.get('[data-testid="gestiones-asesor-reintentar"]').trigger('click');
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenLastCalledWith({ asesor_id: 8, desde: '2026-12-01', hasta: '2026-12-10', page: 2, limit: 20 });
    expect(ids(w)).toEqual([3, 1]);
  });

  it('una respuesta pedida antes de cerrar no se pinta al volver a abrir', async () => {
    const vieja = diferido();
    const nueva = diferido();
    reportesApi.equipoGestiones.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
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

  it('al pasar a otro asesor descarta la respuesta del anterior', async () => {
    const primera = diferido();
    reportesApi.equipoGestiones.mockReturnValueOnce(primera.promise).mockResolvedValueOnce(PAGINA([G(9)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ asesor: { usrId: 9, nombre: 'Luis Pérez' } });
    await flushPromises();
    primera.resolve(PAGINA([G(1)]));
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenLastCalledWith({ asesor_id: 9, desde: '2026-12-01', hasta: '2026-12-10', page: 1, limit: 20 });
    expect(ids(w)).toEqual([9]);
    expect(w.text()).toContain('Gestiones de Luis Pérez');
  });

  it('con otro rango vuelve a empezar desde la página 1', async () => {
    reportesApi.equipoGestiones
      .mockResolvedValueOnce(PAGINA([G(3)], { total: 2, hasMore: true }))
      .mockResolvedValueOnce(PAGINA([G(7)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ desde: '2026-11-01', hasta: '2026-11-30' });
    await flushPromises();
    expect(reportesApi.equipoGestiones).toHaveBeenLastCalledWith({ asesor_id: 8, desde: '2026-11-01', hasta: '2026-11-30', page: 1, limit: 20 });
    expect(ids(w)).toEqual([7]);
  });

  it('cerrar la ventana emite close', async () => {
    reportesApi.equipoGestiones.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    w.findComponent(BaseModal).vm.$emit('close');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
