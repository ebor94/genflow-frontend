import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { equipoVencidas: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import VencidasAsesorModal from '@/components/dashboard/VencidasAsesorModal.vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import { fmtFecha, fmtFechaHora } from '@/utils/format';

const ULTIMA = {
  gest_id: 501, gest_fecha_hora: '2026-12-10T10:15:00', gest_canal: 'llamada', gest_comentario: 'No contestó, volver a llamar',
  resultado: { resultado_nombre: 'No contesta', resultado_es_positivo: false },
  estadoNuevo: { estado_nombre: 'Seguimiento', estado_color_hex: '#C8902A' }
};
const C = (id, extra = {}) => ({
  prosp_id: id, nombre: 'Ana Ruiz', telefono: '3001234567', area_codigo: 'PRENEC',
  estado: { estado_nombre: 'Interesado', estado_color_hex: '#1A5C8A' },
  prox_fecha: '2026-12-11', prox_hora: '09:00:00', dias_vencida: 12, ultima_gestion: ULTIMA, ...extra
});
const PAGINA = (items, { total = items.length, hasMore = false, page = 1 } = {}) =>
  ({ success: true, data: { hoy: '2026-12-23', items, total, page, limit: 20, hasMore } });
const ERROR = (message) => ({ response: { data: { success: false, error: 'INTERNAL_ERROR', message } } });
const ids = (w) => w.findAll('[data-testid^="vencida-"]').map((e) => Number(e.attributes('data-testid').slice(8)));
const ASESOR = { usrId: 8, nombre: 'Carmen Contreras', grupoId: 11 };
const historial = (w) => w.findComponent({ name: 'GestionesClienteModal' });

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function factory(props = {}) {
  return mount(VencidasAsesorModal, {
    props: { open: true, asesor: ASESOR, ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true, GestionesClienteModal: true } }
  });
}

describe('VencidasAsesorModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la página 1 del asesor en su grupo y pinta los clientes en el orden del servidor', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12), C(13, { nombre: 'Luis Pérez', dias_vencida: 3, prox_fecha: '2026-12-20' })]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.equipoVencidas).toHaveBeenCalledWith({ asesor_id: 8, grupo_id: 11, page: 1, limit: 20 });
    expect(w.text()).toContain('Vencidas de Carmen Contreras');
    expect(w.get('[data-testid="vencidas-total"]').text()).toBe(`2 clientes · al ${fmtFecha('2026-12-23')}`);
    expect(ids(w)).toEqual([12, 13]);
    expect(w.find('[data-testid="vencidas-mas"]').exists()).toBe(false);
  });

  it('un solo cliente', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12)]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-total"]').text()).toBe(`1 cliente · al ${fmtFecha('2026-12-23')}`);
  });

  it('el total es el del backend aunque la página traiga menos', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12), C(13)], { total: 45, hasMore: true }));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-total"]').text()).toBe(`45 clientes · al ${fmtFecha('2026-12-23')}`);
  });

  it('cada cliente dice quién es, su estado, cuándo debía gestionarse y cuántos días lleva', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12), C(13, { prox_hora: null, dias_vencida: 1 })]));
    const w = factory();
    await flushPromises();
    const c12 = w.get('[data-testid="vencida-12"]');
    expect(c12.get('[data-testid="cliente-nombre"]').text()).toBe('Ana Ruiz');
    expect(c12.get('[data-testid="cliente-telefono"]').text()).toBe('3001234567');
    expect(c12.get('[data-testid="cliente-estado"]').text()).toBe('Interesado');
    expect(c12.get('[data-testid="cliente-debia"]').text()).toBe(`Debía: ${fmtFecha('2026-12-11')}, 09:00`);
    expect(c12.get('[data-testid="cliente-dias"]').text()).toBe('12 días');
    expect(c12.get('[data-testid="cliente-dias"]').classes()).toContain('text-danger');
    const c13 = w.get('[data-testid="vencida-13"]');
    expect(c13.get('[data-testid="cliente-debia"]').text()).toBe(`Debía: ${fmtFecha('2026-12-11')}`);
    expect(c13.get('[data-testid="cliente-dias"]').text()).toBe('1 día');
  });

  it('sin nombre, sin teléfono y sin estado', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12, { nombre: null, telefono: null, estado: null })]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="cliente-nombre"]').text()).toBe('Sin nombre');
    expect(w.get('[data-testid="cliente-telefono"]').text()).toBe('—');
    expect(w.find('[data-testid="cliente-estado"]').exists()).toBe(false);
  });

  it('muestra la última gestión: fecha y hora, resultado, estado nuevo y el comentario en 2 líneas', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12)]));
    const w = factory();
    await flushPromises();
    const u = w.get('[data-testid="ultima-gestion"]');
    expect(u.text()).toContain('Última gestión');
    expect(u.get('[data-testid="ultima-canal"]').text()).toBe('📞');
    expect(u.get('[data-testid="ultima-fecha"]').text()).toBe(fmtFechaHora('2026-12-10T10:15:00'));
    expect(u.get('[data-testid="ultima-resultado"]').text()).toBe('· No contesta');
    expect(u.get('[data-testid="ultima-estado"]').text()).toBe('→ Seguimiento');
    expect(u.get('[data-testid="ultima-comentario"]').text()).toBe('No contestó, volver a llamar');
    expect(u.get('[data-testid="ultima-comentario"]').classes()).toContain('line-clamp-2');
    expect(w.find('[data-testid="sin-gestiones"]').exists()).toBe(false);
  });

  it('sin gestiones lo dice; una última gestión sin resultado, estado ni comentario muestra solo la fecha', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([
      C(12, { ultima_gestion: null }),
      C(13, { ultima_gestion: { ...ULTIMA, resultado: null, estadoNuevo: null, gest_comentario: null } })
    ]));
    const w = factory();
    await flushPromises();
    const c12 = w.get('[data-testid="vencida-12"]');
    expect(c12.get('[data-testid="sin-gestiones"]').text()).toBe('Sin gestiones');
    expect(c12.find('[data-testid="ultima-gestion"]').exists()).toBe(false);
    const c13 = w.get('[data-testid="vencida-13"]');
    expect(c13.get('[data-testid="ultima-fecha"]').text()).toBe(fmtFechaHora('2026-12-10T10:15:00'));
    expect(c13.find('[data-testid="ultima-resultado"]').exists()).toBe(false);
    expect(c13.find('[data-testid="ultima-estado"]').exists()).toBe(false);
    expect(c13.find('[data-testid="ultima-comentario"]').exists()).toBe(false);
  });

  it('Ver gestiones abre el historial del cliente encima y al cerrarlo se quita', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12), C(13, { nombre: null })]));
    const w = factory();
    await flushPromises();
    expect(historial(w).props('open')).toBe(false);
    await w.get('[data-testid="btn-historial-12"]').trigger('click');
    expect(w.get('[data-testid="btn-historial-12"]').text()).toBe('Ver gestiones');
    expect(historial(w).props('open')).toBe(true);
    expect(historial(w).props('prospId')).toBe(12);
    expect(historial(w).props('cliente')).toBe('Ana Ruiz');
    historial(w).vm.$emit('close');
    await flushPromises();
    expect(historial(w).props('open')).toBe(false);
    expect(w.emitted('close')).toBeUndefined();
    await w.get('[data-testid="btn-historial-13"]').trigger('click');
    expect(historial(w).props('prospId')).toBe(13);
    expect(historial(w).props('cliente')).toBe('Sin nombre');
  });

  it('Ver cliente abre la ficha de Prenecesidad y cierra la ventana', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12)]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="btn-ver-cliente-12"]').text()).toBe('Ver cliente');
    await w.get('[data-testid="btn-ver-cliente-12"]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 12 } });
    expect(w.emitted('close')).toHaveLength(1);
  });

  it.each([['SVC'], [null]])('con un cliente de área %p no hay Ver cliente, pero sí Ver gestiones', async (area) => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([C(12, { area_codigo: area })]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="btn-ver-cliente-12"]').exists()).toBe(false);
    expect(w.find('[data-testid="btn-historial-12"]').exists()).toBe(true);
  });

  it('cerrada no pide nada', async () => {
    factory({ open: false });
    await flushPromises();
    expect(reportesApi.equipoVencidas).not.toHaveBeenCalled();
  });

  it('sin grupo no pide nada', async () => {
    factory({ asesor: { usrId: 8, nombre: 'Carmen Contreras' } });
    await flushPromises();
    expect(reportesApi.equipoVencidas).not.toHaveBeenCalled();
  });

  it('muestra "Cargando…" mientras llega la primera página', async () => {
    const d = diferido();
    reportesApi.equipoVencidas.mockReturnValue(d.promise);
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-cargando"]').text()).toBe('Cargando…');
    d.resolve(PAGINA([C(12)]));
    await flushPromises();
    expect(w.find('[data-testid="vencidas-cargando"]').exists()).toBe(false);
  });

  it('Ver más pide la página 2 y la agrega al final sin repetir', async () => {
    reportesApi.equipoVencidas
      .mockResolvedValueOnce(PAGINA([C(12), C(13)], { total: 3, hasMore: true }))
      .mockResolvedValueOnce(PAGINA([C(13), C(14)], { total: 3, page: 2 }));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-mas"]').text()).toBe('Ver más');
    await w.get('[data-testid="vencidas-mas"]').trigger('click');
    await flushPromises();
    expect(reportesApi.equipoVencidas).toHaveBeenLastCalledWith({ asesor_id: 8, grupo_id: 11, page: 2, limit: 20 });
    expect(ids(w)).toEqual([12, 13, 14]);
    expect(w.find('[data-testid="vencidas-mas"]').exists()).toBe(false);
  });

  it('sin clientes vencidos lo dice y no muestra el total', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    expect(w.get('[data-testid="vencidas-vacio"]').text()).toBe('No tiene clientes vencidos.');
    expect(w.find('[data-testid="vencidas-total"]').exists()).toBe(false);
  });

  it('con un error muestra el mensaje y Reintentar pide la misma página sin perder lo cargado', async () => {
    reportesApi.equipoVencidas
      .mockResolvedValueOnce(PAGINA([C(12)], { total: 2, hasMore: true }))
      .mockRejectedValueOnce(ERROR('Fuera de tu alcance'))
      .mockResolvedValueOnce(PAGINA([C(14)], { total: 2, page: 2 }));
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="vencidas-mas"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="vencidas-error"]').text()).toContain('Fuera de tu alcance');
    expect(ids(w)).toEqual([12]);
    expect(w.get('[data-testid="vencidas-reintentar"]').text()).toBe('Reintentar');
    await w.get('[data-testid="vencidas-reintentar"]').trigger('click');
    await flushPromises();
    expect(reportesApi.equipoVencidas).toHaveBeenLastCalledWith({ asesor_id: 8, grupo_id: 11, page: 2, limit: 20 });
    expect(ids(w)).toEqual([12, 14]);
  });

  it('una respuesta pedida antes de cerrar no se pinta al volver a abrir', async () => {
    const vieja = diferido();
    const nueva = diferido();
    reportesApi.equipoVencidas.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
    const w = factory();
    await flushPromises();
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await flushPromises();
    vieja.resolve(PAGINA([C(12)]));
    await flushPromises();
    expect(ids(w)).toEqual([]);
    nueva.resolve(PAGINA([C(15)]));
    await flushPromises();
    expect(ids(w)).toEqual([15]);
  });

  it('al pasar a otro asesor descarta la respuesta del anterior y cierra el historial abierto', async () => {
    const primera = diferido();
    reportesApi.equipoVencidas
      .mockResolvedValueOnce(PAGINA([C(12)]))
      .mockReturnValueOnce(primera.promise)
      .mockResolvedValueOnce(PAGINA([C(19)]));
    const w = factory();
    await flushPromises();
    await w.get('[data-testid="btn-historial-12"]').trigger('click');
    expect(historial(w).props('open')).toBe(true);
    await w.setProps({ asesor: { usrId: 9, nombre: 'Luis Pérez', grupoId: 11 } });
    await w.setProps({ asesor: { usrId: 10, nombre: 'Marta Gómez', grupoId: 1 } });
    await flushPromises();
    primera.resolve(PAGINA([C(17)]));
    await flushPromises();
    expect(reportesApi.equipoVencidas).toHaveBeenLastCalledWith({ asesor_id: 10, grupo_id: 1, page: 1, limit: 20 });
    expect(ids(w)).toEqual([19]);
    expect(w.text()).toContain('Vencidas de Marta Gómez');
    expect(historial(w).props('open')).toBe(false);
  });

  it('cerrar la ventana emite close', async () => {
    reportesApi.equipoVencidas.mockResolvedValue(PAGINA([]));
    const w = factory();
    await flushPromises();
    w.findComponent(BaseModal).vm.$emit('close');
    expect(w.emitted('close')).toHaveLength(1);
  });
});
