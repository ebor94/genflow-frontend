import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { prenecSalas: vi.fn(), prenecSalasExcel: vi.fn() } }));
vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import { gestionesApi } from '@/api/gestionesApi';
import { useToastStore } from '@/stores/useToastStore';
import { fmtCOP } from '@/utils/format';
import ReporteSalas from '@/components/reportes/ReporteSalas.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const FILA = (id, extra = {}) => ({
  homenaje_sala_id: id, ingreso: `2026-12-${String(id).padStart(2, '0')} 10:00:00`,
  sede: { id: 1, nombre: 'Sede Norte' }, sala: 'Sala 1', ser_querido: `Ser querido ${id}`, contrato: `${id}00`,
  destino_final: { tipo: 'Inhumación', lugar: 'Jardines Los Olivos' },
  gestion: 'con_visita', visitas: 1, asesores: ['Ana Ruiz'],
  cliente: { prosp_id: 400 + id, nombre: `Cliente ${id}`, ver_gestiones: true },
  ultimo_resultado: 'Interesado', estado: { nombre: 'Seguimiento', color: '#C9A227' },
  ventas: { cantidad: 0, total: 0 }, ...extra
});
const SIN_GESTION = { gestion: 'sin_gestion', visitas: 0, asesores: [], cliente: null, ultimo_resultado: null, estado: null };
const RESP = (filas, extra = {}) => ({
  success: true,
  data: { desde: '2026-12-01', hasta: '2026-12-10', erp_error: null, total: filas.length, filas, ...extra }
});
const vistas = (w) => w.findAll('[data-testid^="fila-sala-"]')
  .map((f) => Number(f.attributes('data-testid').replace('fila-sala-', '')));
const total = (w, id) => w.find(`[data-testid="total-${id}"]`).text();
const th = (w, id) => w.find(`[data-testid="orden-${id}"]`).element.closest('th');

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

let pinia;
function factory(props = {}) {
  pinia = createTestingPinia({ createSpy: vi.fn });
  return mount(ReporteSalas, {
    props: { desde: '2026-12-01', hasta: '2026-12-10', ...props },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
}

describe('ReporteSalas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gestionesApi.historial.mockResolvedValue({ data: { items: [], hasMore: false } });
  });

  it('pide el rango y pinta las filas del ingreso más reciente al más antiguo, con los totales', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(3, { ventas: { cantidad: 2, total: 3000000 } }),
      FILA(5, { gestion: 'atendido', visitas: 0 }),
      FILA(4, SIN_GESTION)
    ]));
    const w = factory();
    await flushPromises();
    expect(reportesApi.prenecSalas).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-10' });
    expect(vistas(w)).toEqual([5, 4, 3]);
    expect(total(w, 'servicios')).toBe('3');
    expect(total(w, 'con_visita')).toBe('1');
    expect(total(w, 'atendido')).toBe('1');
    expect(total(w, 'sin_gestion')).toBe('1');
    expect(total(w, 'porcentaje')).toBe('33%');
    expect(total(w, 'ventas')).toBe(`2 ventas por ${fmtCOP(3000000)}`);
    expect(w.find('[data-testid="salas-mostrando"]').text()).toBe('Mostrando 3 de 3 servicios');
    expect(th(w, 'ingreso').getAttribute('aria-sort')).toBe('descending');
  });

  it('cada fila muestra destino, gestión, visitas, asesores y ventas', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(3, { visitas: 2, asesores: ['Beto Paz', 'Ana Ruiz'], ventas: { cantidad: 2, total: 3000000 } }),
      FILA(4, { ...SIN_GESTION, destino_final: null })
    ]));
    const w = factory();
    await flushPromises();
    const f3 = w.find('[data-testid="fila-sala-3"]');
    expect(f3.find('[data-testid="destino"]').text()).toBe('Inhumación — Jardines Los Olivos');
    expect(f3.find('[data-testid="gestion"]').text()).toBe('Con visita');
    expect(f3.find('[data-testid="visitas"]').text()).toBe('2');
    expect(f3.find('[data-testid="asesores"]').text()).toBe('Beto Paz, Ana Ruiz');
    expect(f3.find('[data-testid="ventas"]').text()).toContain(fmtCOP(3000000));
    expect(f3.find('[data-testid="ventas"]').text()).toContain('2 ventas');
    const f4 = w.find('[data-testid="fila-sala-4"]');
    expect(f4.find('[data-testid="destino"]').text()).toBe('—');
    expect(f4.find('[data-testid="gestion"]').text()).toBe('Sin gestión');
    expect(f4.find('[data-testid="asesores"]').text()).toBe('—');
    expect(f4.find('[data-testid="ventas"]').text()).toBe('—');
  });

  it('un clic en un encabezado ordena por esa columna y otro clic invierte el sentido', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(1, { ser_querido: 'Carlos' }), FILA(2, { ser_querido: 'álvaro' }), FILA(3, { ser_querido: 'Beto' })
    ]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="orden-ser_querido"]').trigger('click');
    expect(vistas(w)).toEqual([2, 3, 1]);
    expect(th(w, 'ser_querido').getAttribute('aria-sort')).toBe('ascending');
    expect(th(w, 'ingreso').getAttribute('aria-sort')).toBe('none');
    await w.find('[data-testid="orden-ser_querido"]').trigger('click');
    expect(vistas(w)).toEqual([1, 3, 2]);
    expect(th(w, 'ser_querido').getAttribute('aria-sort')).toBe('descending');
  });

  it('en pantallas angostas se ordena con el selector y el botón de sentido', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(1, { ser_querido: 'Carlos' }), FILA(2, { ser_querido: 'álvaro' }), FILA(3, { ser_querido: 'Beto' })
    ]));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="orden-columna"] select').setValue('ser_querido');
    expect(vistas(w)).toEqual([1, 3, 2]); // conserva el sentido descendente
    await w.find('[data-testid="orden-sentido"]').trigger('click');
    expect(vistas(w)).toEqual([2, 3, 1]);
    expect(w.find('[data-testid="orden-sentido"]').text()).toBe('Ascendente');
  });

  it('los filtros dejan solo las filas que cumplen y recalculan los totales', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(1),
      FILA(2, { ...SIN_GESTION, sede: { id: 2, nombre: 'Sede Sur' } }),
      FILA(3, { sede: { id: 2, nombre: 'Sede Sur' }, destino_final: { tipo: 'Cremación', lugar: 'Crematorio' } })
    ]));
    const w = factory();
    await flushPromises();
    expect(w.findAll('[data-testid="filtro-sede"] option').slice(1).map((o) => o.text())).toEqual(['Todas', 'Sede Norte', 'Sede Sur']);
    await w.find('[data-testid="filtro-sede"] select').setValue('2');
    expect(vistas(w)).toEqual([3, 2]);
    expect(total(w, 'servicios')).toBe('2');
    await w.find('[data-testid="filtro-gestion"] select').setValue('sin_gestion');
    expect(vistas(w)).toEqual([2]);
    expect(total(w, 'porcentaje')).toBe('0%');
    await w.find('[data-testid="filtro-gestion"] select').setValue('todas');
    await w.find('[data-testid="filtro-destino"] select').setValue('Cremación');
    expect(vistas(w)).toEqual([3]);
    await w.find('[data-testid="filtro-sede"] select').setValue('1');
    expect(vistas(w)).toEqual([]);
    expect(w.find('[data-testid="salas-sin-coincidencias"]').text()).toBe('Ningún servicio coincide con los filtros');
    expect(total(w, 'porcentaje')).toBe('—');
  });

  it('muestra 50 filas, Ver más agrega 50 y un filtro vuelve a 50', async () => {
    const muchas = Array.from({ length: 120 }, (_, i) => FILA(i + 1, {
      ingreso: '2026-12-01 10:00:00', gestion: i < 60 ? 'con_visita' : 'atendido'
    }));
    reportesApi.prenecSalas.mockResolvedValue(RESP(muchas));
    const w = factory();
    await flushPromises();
    expect(vistas(w)).toHaveLength(50);
    expect(vistas(w)[0]).toBe(120);
    expect(w.find('[data-testid="salas-mostrando"]').text()).toBe('Mostrando 50 de 120 servicios');
    await w.find('[data-testid="btn-ver-mas"]').trigger('click');
    expect(vistas(w)).toHaveLength(100);
    await w.find('[data-testid="btn-ver-mas"]').trigger('click');
    expect(vistas(w)).toHaveLength(120);
    expect(w.find('[data-testid="btn-ver-mas"]').exists()).toBe(false);
    await w.find('[data-testid="filtro-gestion"] select').setValue('atendido');
    expect(vistas(w)).toHaveLength(50);
    expect(w.find('[data-testid="salas-mostrando"]').text()).toBe('Mostrando 50 de 60 servicios');
  });

  it('si el ERP no respondió avisa y esconde el filtro de destino', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([FILA(1, { destino_final: null })], { erp_error: 'No se pudieron leer los datos del ERP.' }));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="salas-erp-aviso"]').text()).toBe('No se pudo leer el destino final del ERP; esa columna sale vacía.');
    expect(w.find('[data-testid="filtro-destino"]').exists()).toBe(false);
  });

  it('Ver gestiones sale solo con ver_gestiones y abre el historial del cliente', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([
      FILA(1),
      FILA(2, { cliente: { prosp_id: 402, nombre: 'Cliente 2', ver_gestiones: false } }),
      FILA(3, SIN_GESTION)
    ]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="btn-gestiones-1"]').exists()).toBe(true);
    expect(w.find('[data-testid="btn-gestiones-2"]').exists()).toBe(false);
    expect(w.find('[data-testid="btn-gestiones-3"]').exists()).toBe(false);
    await w.find('[data-testid="btn-gestiones-1"]').trigger('click');
    expect(w.findComponent(GestionesClienteModal).props()).toMatchObject({ open: true, prospId: 401, cliente: 'Cliente 1' });
  });

  it('sin servicios muestra el vacío y deja el Excel deshabilitado', async () => {
    reportesApi.prenecSalas.mockResolvedValue(RESP([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="salas-vacio"]').text()).toBe('No hay servicios en sala en este rango');
    expect(w.find('[data-testid="btn-excel"]').attributes('disabled')).toBeDefined();
  });

  it('un error al cargar se puede reintentar', async () => {
    reportesApi.prenecSalas.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(RESP([FILA(1)]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="salas-error"]').exists()).toBe(true);
    await w.find('[data-testid="salas-reintentar"]').trigger('click');
    await flushPromises();
    expect(vistas(w)).toEqual([1]);
    expect(w.find('[data-testid="salas-error"]').exists()).toBe(false);
  });

  it('al cambiar el rango vuelve a pedir y descarta la respuesta vieja', async () => {
    const viejo = diferido();
    reportesApi.prenecSalas.mockReturnValueOnce(viejo.promise).mockResolvedValueOnce(RESP([FILA(7)]));
    const w = factory();
    await w.setProps({ desde: '2026-12-05' });
    await flushPromises();
    viejo.resolve(RESP([FILA(1)]));
    await flushPromises();
    expect(reportesApi.prenecSalas).toHaveBeenLastCalledWith({ desde: '2026-12-05', hasta: '2026-12-10' });
    expect(vistas(w)).toEqual([7]);
  });

  describe('Descargar Excel', () => {
    let click;
    const nombres = [];
    beforeEach(() => {
      nombres.length = 0;
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { nombres.push(this.download); });
    });
    afterEach(() => click.mockRestore());

    it('manda los ids de todas las filas filtradas en el orden actual y guarda el archivo', async () => {
      const filas = [
        ...Array.from({ length: 55 }, (_, i) => FILA(i + 1, { ingreso: '2026-12-01 10:00:00' })),
        FILA(56, SIN_GESTION), FILA(57, SIN_GESTION)
      ];
      reportesApi.prenecSalas.mockResolvedValue(RESP(filas));
      reportesApi.prenecSalasExcel.mockResolvedValue({
        data: new Blob(['x']),
        headers: { 'content-disposition': 'attachment; filename="salas-velacion-2026-12-01-a-2026-12-10.xlsx"' }
      });
      const w = factory();
      await flushPromises();
      await w.find('[data-testid="filtro-gestion"] select').setValue('con_visita');
      await w.find('[data-testid="orden-ser_querido"]').trigger('click');
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(reportesApi.prenecSalasExcel).toHaveBeenCalledWith({
        desde: '2026-12-01', hasta: '2026-12-10', ids: Array.from({ length: 55 }, (_, i) => i + 1)
      });
      expect(nombres).toEqual(['salas-velacion-2026-12-01-a-2026-12-10.xlsx']);
    });

    it('si falla muestra el mensaje del servidor y no descarga', async () => {
      reportesApi.prenecSalas.mockResolvedValue(RESP([FILA(1)]));
      reportesApi.prenecSalasExcel.mockRejectedValue({
        response: { data: new Blob([JSON.stringify({ message: 'Hay más de 2000 servicios en el rango; acórtalo' })], { type: 'application/json' }) }
      });
      const w = factory();
      await flushPromises();
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(useToastStore(pinia).error).toHaveBeenCalledWith('Hay más de 2000 servicios en el rango; acórtalo');
      expect(click).not.toHaveBeenCalled();
    });
  });
});
