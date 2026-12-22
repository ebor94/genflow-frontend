import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/reportesApi', () => ({ reportesApi: { prenecVentas: vi.fn(), prenecVentasExcel: vi.fn() } }));
vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { historial: vi.fn() } }));

import { reportesApi } from '@/api/reportesApi';
import { gestionesApi } from '@/api/gestionesApi';
import { useToastStore } from '@/stores/useToastStore';
import { fmtCOP } from '@/utils/format';
import ReporteVentas from '@/components/reportes/ReporteVentas.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const ITEM = (prod_id, producto, categoria, cantidad, valor, suma_meta = true) => ({ prod_id, producto, categoria, cantidad, valor, suma_meta });
const V = (id, extra = {}) => ({
  venta_id: id, fecha: `2026-12-${String(id).padStart(2, '0')}`,
  cliente: { prosp_id: 400 + id, nombre: `Cliente ${id}`, orden: `${id}00` },
  asesor: { id: 12, nombre: 'Ana Ruiz' }, grupo: { id: 1, nombre: 'Grupo Norte' },
  fuente: { id: 7, nombre: 'Referido' }, punto: { id: 2, nombre: 'Punto San José' },
  canal: 'llamada', origen: { tipo: 'asesor', lista_nombre: null },
  items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000)], ...extra
});
// Venta 3: Referido, 1.200.000 con 200.000 de CYM. Venta 2: Telemercadeo, de una lista, sin categoría.
// Venta 1: de noviembre, sin fuente ni punto, en sala.
const TRES = [
  V(3, { items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000), ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)] }),
  V(1, {
    fecha: '2026-11-28', fuente: null, punto: null, asesor: { id: 13, nombre: 'Beto Paz' }, canal: 'visita_sala',
    items: [ITEM(5, 'Lote', 'Lotes', 2, 2400000)]
  }),
  V(2, {
    fuente: { id: 8, nombre: 'Telemercadeo' }, origen: { tipo: 'lista', lista_nombre: 'Base noviembre' },
    items: [ITEM(11, 'Cofre', null, 1, 500000)]
  })
];
const RESP = (ventas) => ({ success: true, data: { desde: '2026-12-01', hasta: '2026-12-10', total: ventas.length, ventas } });
const vistas = (w) => w.findAll('[data-testid^="fila-venta-"]')
  .map((f) => Number(f.attributes('data-testid').replace('fila-venta-', '')));
const kpi = (w, id) => w.find(`[data-testid="kpi-${id}"]`).text();
const celdas = (tr) => tr.findAll('td').map((td) => td.text());
const filasResumen = (w) => w.findAll('[data-testid="fila-resumen"]').map(celdas);
const totalResumen = (w) => celdas(w.find('[data-testid="fila-resumen-total"]'));
const encabezadosResumen = (w) => w.findAll('[data-testid="ventas-resumen"] thead th').map((th) => th.text().replace(/[▲▼]/g, '').trim());
const th = (w, id) => w.find(`[data-testid="orden-${id}"]`).element.closest('th');
const thResumen = (w, id) => w.find(`[data-testid="orden-resumen-${id}"]`).element.closest('th');
const opciones = (w, id) => w.findAll(`[data-testid="filtro-${id}"] option`).slice(1).map((o) => o.text());
const elegir = (w, id, valor) => w.find(`[data-testid="${id}"] select`).setValue(valor);

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

let pinia;
function factory(props = {}) {
  pinia = createTestingPinia({ createSpy: vi.fn });
  return mount(ReporteVentas, {
    props: { desde: '2026-12-01', hasta: '2026-12-10', ...props },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
}

describe('ReporteVentas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gestionesApi.historial.mockResolvedValue({ data: { items: [], hasMore: false } });
  });

  it('pide el rango y pinta tarjetas, resumen por fuente y detalle de la más reciente a la más antigua', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(reportesApi.prenecVentas).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-10' });
    expect(kpi(w, 'ventas')).toBe('3');
    expect(kpi(w, 'meta')).toBe(fmtCOP(3900000));
    expect(kpi(w, 'fuera_meta')).toBe(fmtCOP(200000));
    expect(kpi(w, 'total')).toBe(fmtCOP(4100000));
    expect(encabezadosResumen(w)).toEqual(['Fuente', 'Ventas', 'Suma a la meta', 'No suma a la meta', 'Total', '% del total']);
    expect(filasResumen(w)).toEqual([
      ['Referido', '1', fmtCOP(1000000), fmtCOP(200000), fmtCOP(1200000), '29%'],
      ['Telemercadeo', '1', fmtCOP(500000), fmtCOP(0), fmtCOP(500000), '12%'],
      ['Sin fuente', '1', fmtCOP(2400000), fmtCOP(0), fmtCOP(2400000), '59%']
    ]);
    expect(totalResumen(w)).toEqual(['Total', '3', fmtCOP(3900000), fmtCOP(200000), fmtCOP(4100000), '100%']);
    expect(thResumen(w, 'total').getAttribute('aria-sort')).toBe('descending');
    expect(thResumen(w, 'porcentaje').getAttribute('aria-sort')).toBe('none');
    expect(vistas(w)).toEqual([3, 2, 1]);
    expect(th(w, 'fecha').getAttribute('aria-sort')).toBe('descending');
    expect(w.find('[data-testid="ventas-mostrando"]').text()).toBe('Mostrando 3 de 3 ventas');
  });

  it('cada venta del detalle muestra fuente, canal, origen, productos y valores', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    const v3 = w.find('[data-testid="fila-venta-3"]');
    expect(v3.find('[data-testid="productos"]').text()).toBe('Lote ×1, CYM básico ×2');
    expect(v3.find('[data-testid="meta"]').text()).toBe(fmtCOP(1000000));
    expect(v3.find('[data-testid="fuera_meta"]').text()).toBe(fmtCOP(200000));
    expect(v3.find('[data-testid="total"]').text()).toBe(fmtCOP(1200000));
    const v1 = w.find('[data-testid="fila-venta-1"]');
    expect(v1.find('[data-testid="fuente"]').text()).toBe('Sin fuente');
    expect(v1.find('[data-testid="canal"]').text()).toBe('Visita en sala');
    const v2 = w.find('[data-testid="fila-venta-2"]');
    expect(v2.find('[data-testid="origen"]').text()).toContain('De una lista');
    expect(v2.find('[data-testid="origen"]').text()).toContain('Base noviembre');
  });

  it('una venta sin canal muestra Sin canal en la tabla y en la tarjeta', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP([V(4, { canal: null })]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="fila-venta-4"] [data-testid="canal"]').text()).toBe('Sin canal');
    expect(w.find('[data-testid="tarjeta-venta-4"]').text()).toContain('Canal: Sin canal');
  });

  it('agrupar por categoría cuenta unidades; un clic en el nombre ordena y cambiar de agrupación vuelve al orden por omisión', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await elegir(w, 'agrupar-por', 'categoria');
    expect(encabezadosResumen(w).slice(0, 2)).toEqual(['Categoría', 'Unidades']);
    expect(filasResumen(w).map((f) => f.slice(0, 2))).toEqual([['Lotes', '3'], ['CYM', '2'], ['Sin categoría', '1']]);
    expect(totalResumen(w)[1]).toBe('6');
    await w.find('[data-testid="orden-resumen-nombre"]').trigger('click');
    expect(filasResumen(w).map((f) => f[0])).toEqual(['CYM', 'Lotes', 'Sin categoría']);
    expect(thResumen(w, 'nombre').getAttribute('aria-sort')).toBe('ascending');
    await w.find('[data-testid="orden-resumen-nombre"]').trigger('click');
    expect(filasResumen(w).map((f) => f[0])).toEqual(['Lotes', 'CYM', 'Sin categoría']);
    await elegir(w, 'agrupar-por', 'mes');
    expect(encabezadosResumen(w).slice(0, 2)).toEqual(['Mes', 'Ventas']);
    expect(filasResumen(w).map((f) => f[0])).toEqual(['noviembre 2026', 'diciembre 2026']);
    expect(thResumen(w, 'nombre').getAttribute('aria-sort')).toBe('ascending');
    await elegir(w, 'agrupar-por', 'fuente');
    expect(thResumen(w, 'total').getAttribute('aria-sort')).toBe('descending');
  });

  it('el primer clic en una columna de números del resumen ordena de mayor a menor; el de % ordena como Total', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="orden-resumen-meta"]').trigger('click');
    expect(filasResumen(w).map((f) => f[0])).toEqual(['Referido', 'Telemercadeo', 'Sin fuente']);
    expect(thResumen(w, 'meta').getAttribute('aria-sort')).toBe('descending');
    await w.find('[data-testid="orden-resumen-porcentaje"]').trigger('click');
    expect(thResumen(w, 'total').getAttribute('aria-sort')).toBe('descending');
    await w.find('[data-testid="orden-resumen-porcentaje"]').trigger('click');
    expect(filasResumen(w).map((f) => f[0])).toEqual(['Telemercadeo', 'Referido', 'Sin fuente']);
    expect(thResumen(w, 'total').getAttribute('aria-sort')).toBe('ascending');
  });

  it('el filtro de categoría deja solo esos productos y recalcula tarjetas, resumen y detalle', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(opciones(w, 'categoria')).toEqual(['Todas', 'CYM', 'Lotes', 'Sin categoría']);
    await elegir(w, 'filtro-categoria', 'CYM');
    expect(vistas(w)).toEqual([3]);
    expect(w.find('[data-testid="fila-venta-3"] [data-testid="productos"]').text()).toBe('CYM básico ×2');
    expect(w.find('[data-testid="fila-venta-3"] [data-testid="total"]').text()).toBe(fmtCOP(200000));
    expect(kpi(w, 'ventas')).toBe('1');
    expect(kpi(w, 'meta')).toBe(fmtCOP(0));
    expect(kpi(w, 'fuera_meta')).toBe(fmtCOP(200000));
    expect(filasResumen(w)).toEqual([['Referido', '1', fmtCOP(0), fmtCOP(200000), fmtCOP(200000), '100%']]);
  });

  it('los filtros de venta dejan ventas completas; sin coincidencias lo dice y deshabilita el Excel', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(opciones(w, 'fuente')).toEqual(['Todas', 'Referido', 'Telemercadeo', 'Sin fuente']);
    await elegir(w, 'filtro-fuente', '7');
    expect(vistas(w)).toEqual([3]);
    expect(w.find('[data-testid="fila-venta-3"] [data-testid="productos"]').text()).toBe('Lote ×1, CYM básico ×2');
    await elegir(w, 'filtro-canal', 'visita_sala');
    expect(vistas(w)).toEqual([]);
    expect(w.find('[data-testid="ventas-sin-coincidencias"]').text()).toBe('Ninguna venta coincide con los filtros');
    expect(kpi(w, 'ventas')).toBe('0');
    expect(w.find('[data-testid="btn-excel"]').attributes('disabled')).toBeDefined();
  });

  it('un clic en un encabezado del detalle ordena por esa columna y otro clic invierte el sentido', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="orden-cliente"]').trigger('click');
    expect(vistas(w)).toEqual([1, 2, 3]);
    expect(th(w, 'cliente').getAttribute('aria-sort')).toBe('ascending');
    expect(th(w, 'fecha').getAttribute('aria-sort')).toBe('none');
    await w.find('[data-testid="orden-cliente"]').trigger('click');
    expect(vistas(w)).toEqual([3, 2, 1]);
    expect(th(w, 'cliente').getAttribute('aria-sort')).toBe('descending');
    await w.find('[data-testid="orden-total"]').trigger('click');
    expect(vistas(w)).toEqual([2, 3, 1]);
    expect(w.find('[data-testid="orden-productos"]').exists()).toBe(false);
  });

  it('en pantallas angostas el detalle se ordena con el selector y el botón de sentido', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await elegir(w, 'orden-columna', 'total');
    expect(vistas(w)).toEqual([1, 3, 2]); // conserva el sentido descendente
    await w.find('[data-testid="orden-sentido"]').trigger('click');
    expect(vistas(w)).toEqual([2, 3, 1]);
    expect(w.find('[data-testid="orden-sentido"]').text()).toBe('Ascendente');
  });

  it('muestra 50 ventas, Ver más agrega 50 y un filtro vuelve a 50', async () => {
    const muchas = Array.from({ length: 120 }, (_, i) => V(i + 1, { fecha: '2026-12-01', canal: i < 60 ? 'llamada' : 'whatsapp' }));
    reportesApi.prenecVentas.mockResolvedValue(RESP(muchas));
    const w = factory();
    await flushPromises();
    expect(vistas(w)).toHaveLength(50);
    expect(vistas(w)[0]).toBe(120);
    expect(w.find('[data-testid="ventas-mostrando"]').text()).toBe('Mostrando 50 de 120 ventas');
    await w.find('[data-testid="btn-ver-mas"]').trigger('click');
    expect(vistas(w)).toHaveLength(100);
    await w.find('[data-testid="btn-ver-mas"]').trigger('click');
    expect(vistas(w)).toHaveLength(120);
    expect(w.find('[data-testid="btn-ver-mas"]').exists()).toBe(false);
    await elegir(w, 'filtro-canal', 'whatsapp');
    expect(vistas(w)).toHaveLength(50);
    expect(w.find('[data-testid="ventas-mostrando"]').text()).toBe('Mostrando 50 de 60 ventas');
  });

  it('Ver gestiones abre el historial del cliente', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-gestiones-3"]').trigger('click');
    expect(w.findComponent(GestionesClienteModal).props()).toMatchObject({ open: true, prospId: 403, cliente: 'Cliente 3' });
  });

  it('sin ventas muestra el vacío y deja el Excel deshabilitado', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP([]));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="ventas-vacio"]').text()).toBe('No hay ventas en este rango');
    expect(w.find('[data-testid="btn-excel"]').attributes('disabled')).toBeDefined();
  });

  it('un error al cargar se puede reintentar', async () => {
    reportesApi.prenecVentas.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="ventas-error"]').exists()).toBe(true);
    await w.find('[data-testid="ventas-reintentar"]').trigger('click');
    await flushPromises();
    expect(vistas(w)).toEqual([3, 2, 1]);
    expect(w.find('[data-testid="ventas-error"]').exists()).toBe(false);
  });

  it('al cambiar el rango vuelve a pedir, descarta la respuesta vieja y limpia los filtros', async () => {
    reportesApi.prenecVentas.mockResolvedValueOnce(RESP(TRES));
    const w = factory();
    await flushPromises();
    await elegir(w, 'filtro-fuente', '7');
    const viejo = diferido();
    reportesApi.prenecVentas.mockReturnValueOnce(viejo.promise).mockResolvedValueOnce(RESP([V(7), V(8)]));
    await w.setProps({ desde: '2026-12-02' });
    await w.setProps({ desde: '2026-12-05' });
    await flushPromises();
    viejo.resolve(RESP([V(1)]));
    await flushPromises();
    expect(reportesApi.prenecVentas).toHaveBeenLastCalledWith({ desde: '2026-12-05', hasta: '2026-12-10' });
    expect(vistas(w)).toEqual([8, 7]);
    expect(w.find('[data-testid="filtro-fuente"] select').element.value).toBe('todas');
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

    it('manda las ventas filtradas en el orden del detalle, con la agrupación, el orden del resumen y los filtros', async () => {
      const ventas = [
        ...Array.from({ length: 55 }, (_, i) => V(i + 1, { fecha: '2026-12-01' })),
        V(56, { fecha: '2026-12-01', canal: 'whatsapp' }), V(57, { fecha: '2026-12-01', canal: 'whatsapp' })
      ];
      reportesApi.prenecVentas.mockResolvedValue(RESP(ventas));
      reportesApi.prenecVentasExcel.mockResolvedValue({
        data: new Blob(['x']),
        headers: { 'content-disposition': 'attachment; filename="ventas-prenec-2026-12-01-a-2026-12-10.xlsx"' }
      });
      const w = factory();
      await flushPromises();
      await elegir(w, 'filtro-canal', 'llamada');
      await elegir(w, 'agrupar-por', 'asesor');
      await w.find('[data-testid="orden-cliente"]').trigger('click');
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(reportesApi.prenecVentasExcel).toHaveBeenCalledWith({
        desde: '2026-12-01', hasta: '2026-12-10', ids: Array.from({ length: 55 }, (_, i) => i + 1),
        agrupar_por: 'asesor', orden_resumen: { columna: 'total', sentido: 'desc' },
        productos: { categoria: null, prod_id: null }, filtros_texto: ['Canal: Llamada']
      });
      expect(nombres).toEqual(['ventas-prenec-2026-12-01-a-2026-12-10.xlsx']);
    });

    it('con filtro de categoría lo manda como filtro de productos', async () => {
      reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
      reportesApi.prenecVentasExcel.mockResolvedValue({ data: new Blob(['x']), headers: {} });
      const w = factory();
      await flushPromises();
      await elegir(w, 'filtro-categoria', 'sin_dato');
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(reportesApi.prenecVentasExcel.mock.calls[0][0]).toMatchObject({
        ids: [2], productos: { categoria: 'sin_dato', prod_id: null }, filtros_texto: ['Categoría: Sin categoría']
      });
      expect(nombres).toEqual(['ventas-prenec-2026-12-01-a-2026-12-10.xlsx']);
    });

    it('si falla muestra el mensaje del servidor y no descarga', async () => {
      reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
      reportesApi.prenecVentasExcel.mockRejectedValue({
        response: { data: new Blob([JSON.stringify({ message: 'No hay ventas para descargar' })], { type: 'application/json' }) }
      });
      const w = factory();
      await flushPromises();
      await w.find('[data-testid="btn-excel"]').trigger('click');
      await flushPromises();
      expect(useToastStore(pinia).error).toHaveBeenCalledWith('No hay ventas para descargar');
      expect(click).not.toHaveBeenCalled();
    });
  });
});

describe('ReporteVentas — gráficas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    gestionesApi.historial.mockResolvedValue({ data: { items: [], hasMore: false } });
  });

  const columnas = (w) => w.findAll('[data-testid="grafica-tiempo"] [data-testid^="columna-"]');
  const conTramos = (w) => columnas(w)
    .filter((c) => c.find('[data-testid^="tramo-"]').exists())
    .map((c) => c.attributes('data-testid'));
  const barras = (w) => w.findAll('[data-testid="nombre-barra"]').map((n) => n.text());

  it('con ventas muestra las dos gráficas sobre el resumen; sin ventas, ninguna', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="grafica-tiempo-titulo"]').text()).toBe('Ventas por día');
    expect(columnas(w)).toHaveLength(10); // del 1 al 10 de diciembre
    expect(w.find('[data-testid="grafica-grupos-titulo"]').text()).toBe('Por fuente');
    // De mayor a menor total, con "Sin fuente" en su lugar (en la tabla va al final).
    expect(barras(w)).toEqual(['Sin fuente', 'Referido', 'Telemercadeo']);

    reportesApi.prenecVentas.mockResolvedValue(RESP([]));
    const v = factory();
    await flushPromises();
    expect(v.find('[data-testid="ventas-graficas"]').exists()).toBe(false);
  });

  it('clic en una barra pone el filtro de la agrupación y recalcula todo', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="barra-7"]').trigger('click');
    expect(w.find('[data-testid="filtro-fuente"] select').element.value).toBe('7');
    expect(kpi(w, 'ventas')).toBe('1');
    expect(kpi(w, 'total')).toBe(fmtCOP(1200000));
    expect(vistas(w)).toEqual([3]);
    expect(barras(w)).toEqual(['Referido']);
    expect(conTramos(w)).toEqual(['columna-2026-12-03']);
  });

  it('cambiar un filtro o la agrupación cambia las gráficas', async () => {
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
    const w = factory();
    await flushPromises();
    // La venta del 28 de noviembre está fuera del rango pedido: no cae en ninguna columna.
    expect(conTramos(w)).toEqual(['columna-2026-12-02', 'columna-2026-12-03']);
    await elegir(w, 'filtro-fuente', '8');
    expect(conTramos(w)).toEqual(['columna-2026-12-02']);
    await elegir(w, 'agrupar-por', 'canal');
    expect(w.find('[data-testid="grafica-grupos-titulo"]').text()).toBe('Por canal');
    expect(barras(w)).toEqual(['Llamada']);
  });
});

describe('ReporteVentas — las ventas propias de un asesor (spec 2026-12-22)', () => {
  const agrupaciones = (w) => w.findAll('[data-testid="agrupar-por"] option').slice(1).map((o) => o.text());

  beforeEach(() => {
    vi.clearAllMocks();
    reportesApi.prenecVentas.mockResolvedValue(RESP(TRES));
  });

  it('con propias no muestra el filtro Asesor ni la opción Asesor de Agrupar por', async () => {
    const w = factory({ propias: true });
    await flushPromises();
    expect(w.find('[data-testid="filtro-asesor"]').exists()).toBe(false);
    expect(w.find('[data-testid="filtro-grupo"]').exists()).toBe(true);
    expect(agrupaciones(w)).toEqual(['Fuente', 'Grupo', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen', 'Mes']);
    expect(vistas(w)).toEqual([3, 2, 1]);
  });

  it('sin propias los dos están, como siempre', async () => {
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="filtro-asesor"]').exists()).toBe(true);
    expect(agrupaciones(w)).toEqual(['Fuente', 'Asesor', 'Grupo', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen', 'Mes']);
  });
});
