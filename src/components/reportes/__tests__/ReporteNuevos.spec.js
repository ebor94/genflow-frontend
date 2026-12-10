import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { prenecNuevos: vi.fn() } }));
vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import ReporteNuevos from '@/components/reportes/ReporteNuevos.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const FILA = (id, extra = {}) => ({
  prosp_id: id, creado_en: '2026-12-09T15:00:00.000Z',
  cliente: { nombre: `Cliente ${id}`, telefono: '3001112233' },
  asesor: { usr_id: 8, nombre: 'Carmen Contreras' },
  estado: { codigo: 'NUEVO', nombre: 'Nuevo', color: '#3366FF' },
  origen: { tipo: 'asesor', lista_nombre: null },
  gestiones_total: 0, ultima_gestion: null, ...extra
});
const RESP = (items, extra = {}) => ({
  success: true,
  data: {
    desde: '2026-12-01', hasta: '2026-12-09', total: items.length, page: 1, limit: 50, hasMore: false,
    asesores: [{ usr_id: 8, nombre: 'Carmen Contreras', total: 2 }], items, ...extra
  }
});
const filas = (w) => w.findAll('[data-testid^="fila-nuevo-"]').map((f) => f.attributes('data-testid'));

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function factory(props = {}) {
  return mount(ReporteNuevos, {
    props: { desde: '2026-12-01', hasta: '2026-12-09', ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

describe('ReporteNuevos', () => {
  beforeEach(() => vi.clearAllMocks());

  it('pide la página 1 del rango con origen todos y pinta el total y las filas', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12), FILA(11)]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-09', origen: 'todos', page: 1, limit: 50 });
    expect(w.find('[data-testid="nuevos-total"]').text()).toBe('2 clientes nuevos');
    expect(filas(w)).toEqual(['fila-nuevo-12', 'fila-nuevo-11']);
  });

  it('cada fila muestra cliente, asesor, estado, origen, gestiones y la última', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([
      FILA(12, {
        origen: { tipo: 'lista', lista_nombre: 'Telemercadeo carmencontreras' },
        gestiones_total: 3,
        ultima_gestion: { fecha_hora: '2026-12-09T16:00:00.000Z', asesor_nombre: 'Carmen Contreras', resultado_nombre: 'Interesado', canal: 'llamada' }
      }),
      FILA(11, { asesor: null })
    ], { total: 1 }));
    const w = factory();
    await flushPromises();
    const conLista = w.find('[data-testid="fila-nuevo-12"]');
    expect(conLista.text()).toContain('Cliente 12');
    expect(conLista.text()).toContain('3001112233');
    expect(conLista.text()).toContain('Nuevo');
    expect(conLista.find('[data-testid="origen"]').text()).toBe('Telemercadeo carmencontreras');
    expect(conLista.find('[data-testid="gestiones-total"]').text()).toBe('3');
    expect(conLista.find('[data-testid="ultima-gestion"]').text()).toContain('Carmen Contreras · Interesado');
    const sinAsesor = w.find('[data-testid="fila-nuevo-11"]');
    expect(sinAsesor.find('[data-testid="asesor"]').text()).toBe('Sin asignar');
    expect(sinAsesor.find('[data-testid="origen"]').text()).toBe('Asesor');
    expect(sinAsesor.find('[data-testid="ultima-gestion"]').text()).toBe('Sin gestiones');
    expect(w.find('[data-testid="nuevos-total"]').text()).toBe('1 cliente nuevo');
  });

  it('cada valor lleva su etiqueta para las tarjetas angostas, fuera del valor, y el encabezado no se lee', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12, { origen: { tipo: 'asesor' } })], { total: 1 }));
    const w = factory();
    await flushPromises();
    const fila = w.find('[data-testid="fila-nuevo-12"]');
    ['Creado:', 'Asesor:', 'Origen:', 'Última gestión:'].forEach((t) => expect(fila.text()).toContain(t));
    expect(fila.find('[data-testid="origen"]').text()).toBe('Asesor');
    expect(w.find('[data-testid="nuevos-lista"] li').attributes('aria-hidden')).toBe('true');
  });

  it('el filtro de origen vuelve a pedir desde la página 1', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="filtro-origen"] select').setValue('lista');
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenLastCalledWith({ desde: '2026-12-01', hasta: '2026-12-09', origen: 'lista', page: 1, limit: 50 });
  });

  it('el filtro de asesor manda asesor_id', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="filtro-asesor"] select').setValue('8');
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenLastCalledWith(expect.objectContaining({ asesor_id: 8, page: 1 }));
  });

  it('al cambiar el rango vuelve a pedir con el rango nuevo', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    await w.setProps({ desde: '2026-11-10' });
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenLastCalledWith(expect.objectContaining({ desde: '2026-11-10', hasta: '2026-12-09', page: 1 }));
  });

  it('Cargar más pide la página 2 y agrega sin repetir', async () => {
    reportesApi.prenecNuevos
      .mockResolvedValueOnce(RESP([FILA(13), FILA(12)], { total: 3, hasMore: true }))
      .mockResolvedValueOnce(RESP([FILA(12), FILA(11)], { total: 3, page: 2 }));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-cargar-mas"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(filas(w)).toEqual(['fila-nuevo-13', 'fila-nuevo-12', 'fila-nuevo-11']);
    expect(w.find('[data-testid="btn-cargar-mas"]').exists()).toBe(false);
  });

  it('una respuesta de un filtro anterior no se pinta', async () => {
    const vieja = diferido();
    reportesApi.prenecNuevos.mockReturnValueOnce(vieja.promise).mockResolvedValueOnce(RESP([FILA(20)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="filtro-origen"] select').setValue('asesor');
    await flushPromises();
    vieja.resolve(RESP([FILA(1)]));
    await flushPromises();
    expect(filas(w)).toEqual(['fila-nuevo-20']);
  });

  it('sin clientes lo dice', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="nuevos-vacio"]').text()).toBe('No hay clientes nuevos en este rango');
  });

  it('con un error muestra el mensaje y Reintentar vuelve a pedir', async () => {
    reportesApi.prenecNuevos
      .mockRejectedValueOnce({ response: { data: { message: 'Fuera de tu área' } } })
      .mockResolvedValueOnce(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="nuevos-error"]').text()).toContain('Fuera de tu área');
    await w.find('[data-testid="nuevos-reintentar"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecNuevos).toHaveBeenCalledTimes(2);
    expect(filas(w)).toEqual(['fila-nuevo-12']);
  });

  it('Ver gestiones abre la ventana con ese cliente y se cierra', async () => {
    reportesApi.prenecNuevos.mockResolvedValue(RESP([FILA(12)]));
    const w = factory();
    await flushPromises();
    const modal = () => w.findComponent(GestionesClienteModal);
    expect(modal().props('open')).toBe(false);
    await w.find('[data-testid="btn-gestiones-12"]').trigger('click');
    expect(modal().props()).toEqual(expect.objectContaining({ open: true, prospId: 12, cliente: 'Cliente 12' }));
    modal().vm.$emit('close');
    await flushPromises();
    expect(modal().props('open')).toBe(false);
  });
});
