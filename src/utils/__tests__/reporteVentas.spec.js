/**
 * Reglas de la pestaña Ventas (spec 2026-12-11). Los bloques valoresDe/totales, filtrarProductos,
 * resumen, filaTotal, ordenarResumen y etiquetas repiten los casos de
 * tests/reporteVentasResumen.test.js del backend: si cambia uno, cambia el otro.
 */
import { describe, it, expect } from 'vitest';
import {
  TODAS, SIN_DATO, AGRUPACIONES, FILTROS, COLUMNAS_DETALLE,
  porProducto, etiquetaCanal, etiquetaOrigen, nombreMes, textoProductos,
  filtrarProductos, valoresDe, totales, resumen, filaTotal, ordenarResumen, ordenResumenPorOmision,
  opcionesDe, productosDe, filtrar, textosFiltros, ordenarDetalle
} from '@/utils/reporteVentas';

const ITEM = (prod_id, producto, categoria, cantidad, valor, suma_meta = true) => ({ prod_id, producto, categoria, cantidad, valor, suma_meta });
const V = (id, extra = {}) => ({
  venta_id: id, fecha: '2026-12-03',
  cliente: { prosp_id: 400 + id, nombre: `Cliente ${id}`, orden: `${id}00` },
  asesor: { id: 12, nombre: 'Ana Ruiz' }, grupo: { id: 1, nombre: 'Grupo Norte' },
  fuente: { id: 7, nombre: 'Referido' }, punto: { id: 2, nombre: 'Punto San José' },
  canal: 'llamada', origen: { tipo: 'asesor', lista_nombre: null },
  items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000)], ...extra
});
// Tres ventas: 4.100.000 en total, de los que 200.000 son CYM y no suman a la meta.
const VENTAS = [
  V(1, { items: [ITEM(5, 'Lote', 'Lotes', 1, 1000000), ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)] }),
  V(2, {
    fecha: '2026-11-20', fuente: null, punto: null, asesor: { id: 13, nombre: 'Beto Paz' }, canal: 'visita_sala',
    items: [ITEM(5, 'Lote', 'Lotes', 2, 2400000)]
  }),
  V(3, {
    fuente: { id: 8, nombre: 'Telemercadeo' }, origen: { tipo: 'lista', lista_nombre: 'Base noviembre' },
    items: [ITEM(11, 'Cofre', null, 1, 500000)]
  })
];
const fila = (clave, nombre, cantidad, meta, fuera_meta, total, porcentaje) => ({ clave, nombre, cantidad, meta, fuera_meta, total, porcentaje });
const nombres = (filas) => filas.map((f) => f.nombre);
const ids = (ventas) => ventas.map((v) => v.venta_id);

describe('valoresDe y totales', () => {
  it('separan lo que suma a la meta de lo que no', () => {
    expect(valoresDe(VENTAS[0].items)).toEqual({ meta: 1000000, fuera_meta: 200000, total: 1200000, unidades: 3 });
    expect(totales(VENTAS)).toEqual({ ventas: 3, unidades: 6, meta: 3900000, fuera_meta: 200000, total: 4100000 });
    expect(totales([])).toEqual({ ventas: 0, unidades: 0, meta: 0, fuera_meta: 0, total: 0 });
  });
});

describe('filtrarProductos', () => {
  it('sin filtro deja todo igual', () => {
    expect(filtrarProductos(VENTAS, { categoria: null, prod_id: null })).toEqual(VENTAS);
    expect(filtrarProductos(VENTAS)).toEqual(VENTAS);
  });

  it('por categoría deja las ventas con esa categoría y, de ellas, solo esos productos', () => {
    const cym = filtrarProductos(VENTAS, { categoria: 'CYM', prod_id: null });
    expect(ids(cym)).toEqual([1]);
    expect(cym[0].items).toEqual([ITEM(9, 'CYM básico', 'CYM', 2, 200000, false)]);
    expect(totales(cym)).toEqual({ ventas: 1, unidades: 2, meta: 0, fuera_meta: 200000, total: 200000 });
  });

  it('Sin categoría deja los productos sin categoría', () => {
    expect(ids(filtrarProductos(VENTAS, { categoria: SIN_DATO, prod_id: null }))).toEqual([3]);
  });

  it('por producto; con los dos filtros, el producto debe cumplir los dos', () => {
    const lote = filtrarProductos(VENTAS, { categoria: null, prod_id: 5 });
    expect(ids(lote)).toEqual([1, 2]);
    expect(totales(lote)).toEqual({ ventas: 2, unidades: 3, meta: 3400000, fuera_meta: 0, total: 3400000 });
    expect(filtrarProductos(VENTAS, { categoria: 'Lotes', prod_id: 9 })).toEqual([]);
  });

  it('no cambia las ventas que recibe', () => {
    filtrarProductos(VENTAS, { categoria: 'CYM', prod_id: null });
    expect(VENTAS[0].items).toHaveLength(2);
  });
});

describe('resumen', () => {
  it.each([
    ['fuente', [
      fila('7', 'Referido', 1, 1000000, 200000, 1200000, 29),
      fila('sin_dato', 'Sin fuente', 1, 2400000, 0, 2400000, 59),
      fila('8', 'Telemercadeo', 1, 500000, 0, 500000, 12)
    ]],
    ['asesor', [fila('12', 'Ana Ruiz', 2, 1500000, 200000, 1700000, 41), fila('13', 'Beto Paz', 1, 2400000, 0, 2400000, 59)]],
    ['grupo', [fila('1', 'Grupo Norte', 3, 3900000, 200000, 4100000, 100)]],
    ['punto', [fila('2', 'Punto San José', 2, 1500000, 200000, 1700000, 41), fila('sin_dato', 'Sin punto', 1, 2400000, 0, 2400000, 59)]],
    ['canal', [fila('llamada', 'Llamada', 2, 1500000, 200000, 1700000, 41), fila('visita_sala', 'Visita en sala', 1, 2400000, 0, 2400000, 59)]],
    ['origen', [fila('asesor', 'Creado por el asesor', 2, 3400000, 200000, 3600000, 88), fila('lista', 'De una lista', 1, 500000, 0, 500000, 12)]],
    ['mes', [fila('2026-12', 'diciembre 2026', 2, 1500000, 200000, 1700000, 41), fila('2026-11', 'noviembre 2026', 1, 2400000, 0, 2400000, 59)]],
    ['categoria', [
      fila('Lotes', 'Lotes', 3, 3400000, 0, 3400000, 83),
      fila('CYM', 'CYM', 2, 0, 200000, 200000, 5),
      fila('sin_dato', 'Sin categoría', 1, 500000, 0, 500000, 12)
    ]],
    ['producto', [
      fila('5', 'Lote', 3, 3400000, 0, 3400000, 83),
      fila('9', 'CYM básico', 2, 0, 200000, 200000, 5),
      fila('11', 'Cofre', 1, 500000, 0, 500000, 12)
    ]]
  ])('por %s, en el orden en que aparecen los grupos', (agruparPor, esperado) => {
    expect(resumen(VENTAS, agruparPor)).toEqual(esperado);
  });

  it('una venta sin canal cae en Sin canal', () => {
    expect(resumen([V(4, { canal: null })], 'canal')).toEqual([fila('sin_dato', 'Sin canal', 1, 1000000, 0, 1000000, 100)]);
  });

  it('porcentaje null si el total general es 0; sin ventas no hay filas', () => {
    expect(resumen([V(4, { items: [ITEM(5, 'Lote', 'Lotes', 1, 0)] })], 'fuente')).toEqual([fila('7', 'Referido', 1, 0, 0, 0, null)]);
    expect(resumen([], 'fuente')).toEqual([]);
  });
});

describe('filaTotal', () => {
  it('cuenta ventas, o unidades por categoría o producto; 100 o null', () => {
    expect(filaTotal(VENTAS, 'fuente')).toEqual({ clave: 'total', nombre: 'Total', cantidad: 3, meta: 3900000, fuera_meta: 200000, total: 4100000, porcentaje: 100 });
    expect(filaTotal(VENTAS, 'categoria').cantidad).toBe(6);
    expect(filaTotal(VENTAS, 'producto').cantidad).toBe(6);
    expect(filaTotal([], 'fuente')).toEqual({ clave: 'total', nombre: 'Total', cantidad: 0, meta: 0, fuera_meta: 0, total: 0, porcentaje: null });
  });
});

describe('ordenarResumen', () => {
  const porFuente = resumen(VENTAS, 'fuente');

  it.each([
    ['total', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['total', 'asc', ['Telemercadeo', 'Referido', 'Sin fuente']],
    ['nombre', 'asc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['nombre', 'desc', ['Telemercadeo', 'Referido', 'Sin fuente']],
    ['meta', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['fuera_meta', 'desc', ['Referido', 'Telemercadeo', 'Sin fuente']],
    ['cantidad', 'asc', ['Referido', 'Telemercadeo', 'Sin fuente']]
  ])('por %s %s, con Sin fuente siempre al final', (columna, sentido, esperado) => {
    expect(nombres(ordenarResumen(porFuente, columna, sentido, 'fuente'))).toEqual(esperado);
  });

  it('por omisión va por total de mayor a menor y no cambia la lista recibida', () => {
    expect(nombres(ordenarResumen(porFuente))).toEqual(['Referido', 'Telemercadeo', 'Sin fuente']);
    expect(nombres(porFuente)).toEqual(['Referido', 'Sin fuente', 'Telemercadeo']);
  });

  it('los empates se rompen por nombre de la A a la Z, sin importar mayúsculas ni tildes', () => {
    const filas = [fila('2', 'Beto', 1, 5, 0, 5, 50), fila('1', 'álvaro', 1, 5, 0, 5, 50)];
    expect(nombres(ordenarResumen(filas, 'total', 'desc', 'asesor'))).toEqual(['álvaro', 'Beto']);
    expect(nombres(ordenarResumen(filas, 'total', 'asc', 'asesor'))).toEqual(['álvaro', 'Beto']);
  });

  it('por mes, el nombre se ordena por fecha', () => {
    const meses = resumen(VENTAS, 'mes');
    expect(nombres(ordenarResumen(meses, 'nombre', 'asc', 'mes'))).toEqual(['noviembre 2026', 'diciembre 2026']);
    expect(nombres(ordenarResumen(meses, 'nombre', 'desc', 'mes'))).toEqual(['diciembre 2026', 'noviembre 2026']);
  });

  it('el orden por omisión es total de mayor a menor; por mes, de enero a diciembre', () => {
    expect(ordenResumenPorOmision('fuente')).toEqual({ columna: 'total', sentido: 'desc' });
    expect(ordenResumenPorOmision('categoria')).toEqual({ columna: 'total', sentido: 'desc' });
    expect(ordenResumenPorOmision('mes')).toEqual({ columna: 'nombre', sentido: 'asc' });
  });
});

describe('etiquetas y constantes', () => {
  it('canal, origen, mes y productos', () => {
    expect(['llamada', 'whatsapp', 'presencial', 'correo', 'visita_sala', 'fax'].map(etiquetaCanal))
      .toEqual(['Llamada', 'WhatsApp', 'Presencial', 'Correo', 'Visita en sala', 'fax']);
    expect([etiquetaOrigen('lista'), etiquetaOrigen('asesor')]).toEqual(['De una lista', 'Creado por el asesor']);
    expect(['2026-01', '2026-09-15', '2027-12'].map(nombreMes)).toEqual(['enero 2026', 'septiembre 2026', 'diciembre 2027']);
    expect(textoProductos(VENTAS[0].items)).toBe('Lote ×1, CYM básico ×2');
  });

  it('agrupaciones, filtros y columnas del detalle', () => {
    expect(AGRUPACIONES.map((a) => a.value)).toEqual(['fuente', 'asesor', 'grupo', 'punto', 'categoria', 'producto', 'canal', 'origen', 'mes']);
    expect(AGRUPACIONES.map((a) => a.label)).toEqual(['Fuente', 'Asesor', 'Grupo', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen', 'Mes']);
    expect(AGRUPACIONES.map((a) => a.value).filter(porProducto)).toEqual(['categoria', 'producto']);
    expect(FILTROS.map((f) => f.label)).toEqual(['Fuente', 'Grupo', 'Asesor', 'Punto', 'Categoría', 'Producto', 'Canal', 'Origen']);
    expect(COLUMNAS_DETALLE.map((c) => c.label)).toEqual([
      'Fecha', 'Cliente', 'N.º de orden', 'Asesor', 'Grupo', 'Fuente', 'Punto', 'Canal', 'Origen',
      'Productos', 'Suma a la meta', 'No suma a la meta', 'Total'
    ]);
  });
});

describe('opcionesDe', () => {
  it('ofrece los valores del rango por nombre, con Sin … al final', () => {
    const o = opcionesDe(VENTAS);
    expect(o.fuente).toEqual([{ value: '7', label: 'Referido' }, { value: '8', label: 'Telemercadeo' }, { value: SIN_DATO, label: 'Sin fuente' }]);
    expect(o.grupo).toEqual([{ value: '1', label: 'Grupo Norte' }]);
    expect(o.asesor).toEqual([{ value: '12', label: 'Ana Ruiz' }, { value: '13', label: 'Beto Paz' }]);
    expect(o.punto).toEqual([{ value: '2', label: 'Punto San José' }, { value: SIN_DATO, label: 'Sin punto' }]);
    expect(o.categoria).toEqual([{ value: 'CYM', label: 'CYM' }, { value: 'Lotes', label: 'Lotes' }, { value: SIN_DATO, label: 'Sin categoría' }]);
    expect(o.producto).toEqual([{ value: '11', label: 'Cofre' }, { value: '9', label: 'CYM básico' }, { value: '5', label: 'Lote' }]);
    expect(o.canal).toEqual([{ value: 'llamada', label: 'Llamada' }, { value: 'visita_sala', label: 'Visita en sala' }]);
    expect(o.origen).toEqual([{ value: 'asesor', label: 'Creado por el asesor' }, { value: 'lista', label: 'De una lista' }]);
  });

  it('sin ventas cada filtro queda sin opciones', () => {
    expect(opcionesDe([])).toEqual({ fuente: [], grupo: [], asesor: [], punto: [], categoria: [], producto: [], canal: [], origen: [] });
  });
});

describe('filtrar', () => {
  it('sin filtros, o con todos en Todas, deja todas', () => {
    expect(ids(filtrar(VENTAS))).toEqual([1, 2, 3]);
    expect(ids(filtrar(VENTAS, Object.fromEntries(FILTROS.map((f) => [f.id, TODAS]))))).toEqual([1, 2, 3]);
  });

  it.each([
    [{ fuente: '7' }, [1]],
    [{ fuente: SIN_DATO }, [2]],
    [{ asesor: '13' }, [2]],
    [{ grupo: '1' }, [1, 2, 3]],
    [{ punto: SIN_DATO }, [2]],
    [{ canal: 'visita_sala' }, [2]],
    [{ origen: 'lista' }, [3]],
    [{ fuente: '7', canal: 'visita_sala' }, []],
    [{ fuente: TODAS, canal: 'llamada' }, [1, 3]]
  ])('%o deja %o', (filtros, esperado) => {
    expect(ids(filtrar(VENTAS, filtros))).toEqual(esperado);
  });

  it('los filtros de venta dejan la venta completa', () => {
    expect(filtrar(VENTAS, { fuente: '7' })[0].items).toHaveLength(2);
  });

  it('categoría y producto dejan solo esos productos', () => {
    const cym = filtrar(VENTAS, { categoria: 'CYM' });
    expect(ids(cym)).toEqual([1]);
    expect(cym[0].items.map((i) => i.producto)).toEqual(['CYM básico']);
    expect(ids(filtrar(VENTAS, { producto: '5' }))).toEqual([1, 2]);
    expect(ids(filtrar(VENTAS, { categoria: SIN_DATO }))).toEqual([3]);
    expect(filtrar(VENTAS, { fuente: '8', categoria: 'Lotes' })).toEqual([]);
  });
});

describe('productosDe y textosFiltros', () => {
  it('pasa el filtro de productos al formato del Excel', () => {
    expect(productosDe({ categoria: TODAS, producto: TODAS })).toEqual({ categoria: null, prod_id: null });
    expect(productosDe({ categoria: SIN_DATO, producto: '9' })).toEqual({ categoria: SIN_DATO, prod_id: 9 });
    expect(productosDe({})).toEqual({ categoria: null, prod_id: null });
  });

  it('describe los filtros activos con sus etiquetas, en el orden de los filtros', () => {
    const o = opcionesDe(VENTAS);
    expect(textosFiltros({ canal: 'llamada', fuente: SIN_DATO, asesor: TODAS, categoria: 'CYM' }, o))
      .toEqual(['Fuente: Sin fuente', 'Categoría: CYM', 'Canal: Llamada']);
    expect(textosFiltros({ fuente: TODAS }, o)).toEqual([]);
  });

  it('corta cada texto en 120 caracteres', () => {
    const largo = 'x'.repeat(200);
    expect(textosFiltros({ categoria: largo }, { categoria: [{ value: largo, label: largo }] })[0]).toHaveLength(120);
  });
});

describe('ordenarDetalle', () => {
  it('por omisión, fecha de la más reciente a la más antigua y luego la venta mayor', () => {
    expect(ids(ordenarDetalle(VENTAS))).toEqual([3, 1, 2]);
  });

  it.each([
    ['fecha', 'asc', [2, 3, 1]],
    ['cliente', 'asc', [1, 2, 3]],
    ['cliente', 'desc', [3, 2, 1]],
    ['orden', 'asc', [1, 2, 3]],
    ['asesor', 'asc', [3, 1, 2]],
    ['fuente', 'asc', [1, 3, 2]],
    ['fuente', 'desc', [3, 1, 2]],
    ['punto', 'asc', [3, 1, 2]],
    ['canal', 'asc', [3, 1, 2]],
    ['origen', 'asc', [1, 2, 3]],
    ['meta', 'desc', [2, 1, 3]],
    ['fuera_meta', 'desc', [1, 3, 2]],
    ['total', 'asc', [3, 1, 2]],
    ['total', 'desc', [2, 1, 3]]
  ])('por %s %s', (columna, sentido, esperado) => {
    expect(ids(ordenarDetalle(VENTAS, columna, sentido))).toEqual(esperado);
  });

  it('Productos no se ordena: ordena por fecha en el sentido pedido', () => {
    expect(ids(ordenarDetalle(VENTAS, 'productos', 'asc'))).toEqual([2, 3, 1]);
    expect(ids(ordenarDetalle(VENTAS, 'productos', 'desc'))).toEqual([3, 1, 2]);
  });

  it('los vacíos van al final en los dos sentidos', () => {
    const conVacio = [...VENTAS, V(4, { cliente: { prosp_id: 404, nombre: null, orden: null } })];
    expect(ids(ordenarDetalle(conVacio, 'cliente', 'asc'))).toEqual([1, 2, 3, 4]);
    expect(ids(ordenarDetalle(conVacio, 'cliente', 'desc'))).toEqual([3, 2, 1, 4]);
  });

  it('no cambia la lista recibida', () => {
    ordenarDetalle(VENTAS, 'total', 'asc');
    expect(ids(VENTAS)).toEqual([1, 2, 3]);
  });
});
