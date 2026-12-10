import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { prenecDescartados: vi.fn() } }));
vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import ReporteDescartados from '@/components/reportes/ReporteDescartados.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const LARGA = 'A'.repeat(150) + ' y luego dijo que lo pensaría con la familia';
const FILA = (id, extra = {}) => ({
  prosp_id: id, descartado_en: '2026-12-09T14:00:00.000Z',
  cliente: { nombre: `Cliente ${id}`, telefono: '3001112233' },
  asesor: { usr_id: 8, nombre: 'Carmen Contreras' },
  motivo: 'SITUACION_ECONOMICA', observacion: 'No le alcanza este mes', gest_id: id * 10, ...extra
});
const MOTIVOS = [
  { codigo: 'OTRO', total: 2 }, { codigo: 'SITUACION_ECONOMICA', total: 3 },
  { codigo: null, total: 5 }, { codigo: 'PRECIO_VIEJO', total: 1 }
];
const RESP = (items, extra = {}) => ({
  success: true,
  data: {
    desde: '2026-12-01', hasta: '2026-12-09', total: items.length, page: 1, limit: 50, hasMore: false,
    asesores: [{ usr_id: 8, nombre: 'Carmen Contreras', total: 11 }], motivos: MOTIVOS, items, ...extra
  }
});
const chips = (w) => w.findAll('[data-testid^="chip-motivo-"]').map((c) => [c.attributes('data-testid'), c.text()]);
const filas = (w) => w.findAll('[data-testid^="fila-descartado-"]').map((f) => f.attributes('data-testid'));

function factory(props = {}) {
  return mount(ReporteDescartados, {
    props: { desde: '2026-12-01', hasta: '2026-12-09', ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

describe('ReporteDescartados', () => {
  beforeEach(() => vi.clearAllMocks());

  it('pide la página 1 del rango sin motivo ni asesor y pinta las filas', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21), FILA(20)]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-09', page: 1, limit: 50 });
    expect(filas(w)).toEqual(['fila-descartado-21', 'fila-descartado-20']);
    expect(w.find('[data-testid="descartados-total"]').text()).toBe('2 descartados');
  });

  it('los chips: Todos, los motivos conocidos en su orden, los desconocidos y Sin motivo al final', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    expect(chips(w)).toEqual([
      ['chip-motivo-todos', 'Todos (11)'],
      ['chip-motivo-SITUACION_ECONOMICA', 'Situación económica (3)'],
      ['chip-motivo-OTRO', 'Otro (2)'],
      ['chip-motivo-PRECIO_VIEJO', 'PRECIO_VIEJO (1)'],
      ['chip-motivo-SIN_MOTIVO', 'Sin motivo (5)']
    ]);
    expect(w.find('[data-testid="chip-motivo-todos"]').attributes('aria-pressed')).toBe('true');
  });

  it('un chip filtra por su motivo y tocarlo otra vez vuelve a Todos', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="chip-motivo-SITUACION_ECONOMICA"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenLastCalledWith(expect.objectContaining({ motivo: 'SITUACION_ECONOMICA', page: 1 }));
    expect(w.find('[data-testid="chip-motivo-SITUACION_ECONOMICA"]').attributes('aria-pressed')).toBe('true');
    await w.find('[data-testid="chip-motivo-SITUACION_ECONOMICA"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecDescartados.mock.lastCall[0]).not.toHaveProperty('motivo');
  });

  it('el chip Sin motivo manda SIN_MOTIVO', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="chip-motivo-SIN_MOTIVO"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenLastCalledWith(expect.objectContaining({ motivo: 'SIN_MOTIVO' }));
  });

  it('el chip elegido sigue a la vista aunque el rango nuevo no tenga ese motivo', async () => {
    reportesApi.prenecDescartados
      .mockResolvedValueOnce(RESP([FILA(21)]))
      .mockResolvedValueOnce(RESP([FILA(21)]))
      .mockResolvedValueOnce(RESP([], { motivos: [{ codigo: null, total: 4 }] }));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="chip-motivo-OTRO"]').trigger('click');
    await flushPromises();
    await w.setProps({ desde: '2026-12-08' });
    await flushPromises();
    expect(chips(w)).toEqual([
      ['chip-motivo-todos', 'Todos (4)'],
      ['chip-motivo-OTRO', 'Otro (0)'],
      ['chip-motivo-SIN_MOTIVO', 'Sin motivo (4)']
    ]);
  });

  it('el filtro de asesor manda asesor_id', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="filtro-asesor"] select').setValue('8');
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenLastCalledWith(expect.objectContaining({ asesor_id: 8, page: 1 }));
  });

  it('cada fila muestra cliente, asesor, motivo y observación', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([
      FILA(21),
      FILA(20, { asesor: null, motivo: null, observacion: null, gest_id: null })
    ]));
    const w = factory();
    await flushPromises();
    const conMotivo = w.find('[data-testid="fila-descartado-21"]');
    expect(conMotivo.text()).toContain('Cliente 21');
    expect(conMotivo.find('[data-testid="asesor"]').text()).toBe('Carmen Contreras');
    expect(conMotivo.find('[data-testid="motivo"]').text()).toBe('Situación económica');
    expect(conMotivo.find('[data-testid="observacion-21"]').text()).toBe('No le alcanza este mes');
    expect(conMotivo.find('[data-testid="ver-mas-21"]').exists()).toBe(false);
    const sinMotivo = w.find('[data-testid="fila-descartado-20"]');
    expect(sinMotivo.find('[data-testid="asesor"]').text()).toBe('Sin asignar');
    expect(sinMotivo.find('[data-testid="motivo"]').text()).toBe('Sin motivo');
    expect(sinMotivo.find('[data-testid="observacion-20"]').text()).toBe('—');
  });

  it('cada valor lleva su etiqueta para las tarjetas angostas, fuera del valor, y el encabezado no se lee', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    const fila = w.find('[data-testid="fila-descartado-21"]');
    ['Descartado:', 'Asesor:', 'Motivo:', 'Observación:'].forEach((t) => expect(fila.text()).toContain(t));
    expect(fila.find('[data-testid="motivo"]').text()).toBe('Situación económica');
    expect(fila.find('[data-testid="observacion-21"]').text()).toBe('No le alcanza este mes');
    expect(w.find('[data-testid="descartados-lista"] li').attributes('aria-hidden')).toBe('true');
  });

  it('una observación de más de 160 caracteres se corta con "ver más"', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21, { observacion: LARGA })]));
    const w = factory();
    await flushPromises();
    const obs = () => w.find('[data-testid="observacion-21"]').text();
    expect(obs()).toBe(`${LARGA.slice(0, 160)}…`);
    await w.find('[data-testid="ver-mas-21"]').trigger('click');
    expect(obs()).toBe(LARGA);
    expect(w.find('[data-testid="ver-mas-21"]').text()).toBe('ver menos');
  });

  it('Cargar más pide la página 2 y agrega sin repetir', async () => {
    reportesApi.prenecDescartados
      .mockResolvedValueOnce(RESP([FILA(22), FILA(21)], { total: 3, hasMore: true }))
      .mockResolvedValueOnce(RESP([FILA(21), FILA(20)], { total: 3, page: 2 }));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-cargar-mas"]').trigger('click');
    await flushPromises();
    expect(reportesApi.prenecDescartados).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(filas(w)).toEqual(['fila-descartado-22', 'fila-descartado-21', 'fila-descartado-20']);
  });

  it('sin descartados lo dice', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([], { motivos: [] }));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="descartados-vacio"]').text()).toBe('No hay descartados en este rango');
  });

  it('con un error muestra el mensaje y Reintentar vuelve a pedir', async () => {
    reportesApi.prenecDescartados
      .mockRejectedValueOnce({ response: { data: { message: 'Error interno' } } })
      .mockResolvedValueOnce(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="descartados-error"]').text()).toContain('Error interno');
    await w.find('[data-testid="descartados-reintentar"]').trigger('click');
    await flushPromises();
    expect(filas(w)).toEqual(['fila-descartado-21']);
  });

  it('Ver gestiones abre la ventana con ese cliente', async () => {
    reportesApi.prenecDescartados.mockResolvedValue(RESP([FILA(21)]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-gestiones-21"]').trigger('click');
    expect(w.findComponent(GestionesClienteModal).props()).toEqual(expect.objectContaining({ open: true, prospId: 21, cliente: 'Cliente 21' }));
  });
});
