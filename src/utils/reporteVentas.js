/**
 * utils/reporteVentas.js — reglas de la pestaña Ventas de Reportes de Prenecesidad (spec
 * 2026-12-11): opciones de los filtros, filtrar, resumen por agrupación, orden y totales de las
 * ventas que manda el backend. Funciones puras.
 * filtrarProductos, valoresDe, totales, resumen, filaTotal, ordenarResumen y las etiquetas son
 * las mismas de src/sv/services/reporteVentasResumen.js del backend, que arma el Excel, y se
 * prueban con los mismos casos: si cambia una, cambia la otra.
 */
export const TODAS = 'todas';
export const SIN_DATO = 'sin_dato';

export const AGRUPACIONES = [
  { value: 'fuente', label: 'Fuente' },
  { value: 'asesor', label: 'Asesor' },
  { value: 'grupo', label: 'Grupo' },
  { value: 'punto', label: 'Punto' },
  { value: 'categoria', label: 'Categoría' },
  { value: 'producto', label: 'Producto' },
  { value: 'canal', label: 'Canal' },
  { value: 'origen', label: 'Origen' },
  { value: 'mes', label: 'Mes' }
];
/** Filtros de la pantalla, en orden. Cada uno vale TODAS, SIN_DATO o la clave en texto. */
export const FILTROS = [
  { id: 'fuente', label: 'Fuente' },
  { id: 'grupo', label: 'Grupo' },
  { id: 'asesor', label: 'Asesor' },
  { id: 'punto', label: 'Punto' },
  { id: 'categoria', label: 'Categoría' },
  { id: 'producto', label: 'Producto' },
  { id: 'canal', label: 'Canal' },
  { id: 'origen', label: 'Origen' }
];

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CANALES = {
  llamada: 'Llamada', whatsapp: 'WhatsApp', presencial: 'Presencial', correo: 'Correo', visita_sala: 'Visita en sala'
};
const ORIGENES = { lista: 'De una lista', asesor: 'Creado por el asesor' };
const COLADOR = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const texto = (a, b) => COLADOR.compare(a, b);
const plano = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const numero = (a, b) => a - b;

/** Por categoría o producto una venta puede caer en varios grupos: se cuentan unidades. */
export const porProducto = (agruparPor) => agruparPor === 'categoria' || agruparPor === 'producto';
/** Un canal que no está en la lista se muestra con su código. */
export const etiquetaCanal = (canal) => CANALES[canal] || canal;
export const etiquetaOrigen = (tipo) => ORIGENES[tipo] || '';
/** 'AAAA-MM' (o 'AAAA-MM-DD') → 'diciembre 2026'. */
export const nombreMes = (clave) => `${MESES[Number(clave.slice(5, 7)) - 1]} ${clave.slice(0, 4)}`;
/** 'Lote ×1, CYM básico ×2'. */
export const textoProductos = (items) => items.map((i) => `${i.producto} ×${i.cantidad}`).join(', ');

// [clave, nombre] del grupo de una venta o de un producto vendido. Las claves van en texto.
const DE_VENTA = {
  fuente: (v) => (v.fuente ? [String(v.fuente.id), v.fuente.nombre] : [SIN_DATO, 'Sin fuente']),
  asesor: (v) => [String(v.asesor.id), v.asesor.nombre],
  grupo: (v) => [String(v.grupo.id), v.grupo.nombre],
  punto: (v) => (v.punto ? [String(v.punto.id), v.punto.nombre] : [SIN_DATO, 'Sin punto']),
  canal: (v) => (v.canal ? [v.canal, etiquetaCanal(v.canal)] : [SIN_DATO, 'Sin canal']),
  origen: (v) => [v.origen.tipo, etiquetaOrigen(v.origen.tipo)],
  mes: (v) => [v.fecha.slice(0, 7), nombreMes(v.fecha)]
};
const DE_ITEM = {
  categoria: (i) => (i.categoria ? [i.categoria, i.categoria] : [SIN_DATO, 'Sin categoría']),
  producto: (i) => [String(i.prod_id), i.producto]
};

// categoria: null (sin filtro), SIN_DATO (sin categoría) o el texto. prod_id: null o el id.
function pasaItem(item, { categoria = null, prod_id: prodId = null } = {}) {
  if (categoria === SIN_DATO && item.categoria) return false;
  if (categoria !== null && categoria !== SIN_DATO && item.categoria !== categoria) return false;
  return prodId === null || item.prod_id === Number(prodId);
}

/** Copia de las ventas con solo los productos que pasan el filtro; las que quedan sin productos salen. */
export function filtrarProductos(ventas, productos = {}) {
  return ventas
    .map((v) => ({ ...v, items: v.items.filter((i) => pasaItem(i, productos)) }))
    .filter((v) => v.items.length);
}

/** Suma de los productos: { meta, fuera_meta, total, unidades }. */
export function valoresDe(items) {
  const r = { meta: 0, fuera_meta: 0, total: 0, unidades: 0 };
  for (const i of items) {
    if (i.suma_meta) r.meta += i.valor;
    else r.fuera_meta += i.valor;
    r.total += i.valor;
    r.unidades += i.cantidad;
  }
  return r;
}

/** Totales de las ventas: { ventas, unidades, meta, fuera_meta, total }. */
export function totales(ventas) {
  const t = { ventas: ventas.length, unidades: 0, meta: 0, fuera_meta: 0, total: 0 };
  for (const v of ventas) {
    const x = valoresDe(v.items);
    t.unidades += x.unidades;
    t.meta += x.meta;
    t.fuera_meta += x.fuera_meta;
    t.total += x.total;
  }
  return t;
}

/**
 * Filas del resumen en el orden en que aparecen los grupos:
 * { clave, nombre, cantidad, meta, fuera_meta, total, porcentaje }.
 * cantidad: ventas distintas, o unidades si se agrupa por categoría o producto.
 * porcentaje: total del grupo sobre el total general, entero; null si el total general es 0.
 */
export function resumen(ventas, agruparPor) {
  const grupos = new Map();
  const sumar = ([clave, nombre], items, ventaId) => {
    if (!grupos.has(clave)) {
      grupos.set(clave, { clave, nombre, ventas: new Set(), meta: 0, fuera_meta: 0, total: 0, unidades: 0 });
    }
    const g = grupos.get(clave);
    const x = valoresDe(items);
    g.ventas.add(ventaId);
    g.meta += x.meta;
    g.fuera_meta += x.fuera_meta;
    g.total += x.total;
    g.unidades += x.unidades;
  };
  for (const v of ventas) {
    if (porProducto(agruparPor)) v.items.forEach((i) => sumar(DE_ITEM[agruparPor](i), [i], v.venta_id));
    else sumar(DE_VENTA[agruparPor](v), v.items, v.venta_id);
  }
  const general = totales(ventas).total;
  return [...grupos.values()].map((g) => ({
    clave: g.clave,
    nombre: g.nombre,
    cantidad: porProducto(agruparPor) ? g.unidades : g.ventas.size,
    meta: g.meta,
    fuera_meta: g.fuera_meta,
    total: g.total,
    porcentaje: general ? Math.round((g.total / general) * 100) : null
  }));
}

/** Fila Total del resumen: ventas o unidades, las sumas y 100% (null si el total es 0). */
export function filaTotal(ventas, agruparPor) {
  const t = totales(ventas);
  return {
    clave: 'total',
    nombre: 'Total',
    cantidad: porProducto(agruparPor) ? t.unidades : t.ventas,
    meta: t.meta,
    fuera_meta: t.fuera_meta,
    total: t.total,
    porcentaje: t.total ? 100 : null
  };
}

/**
 * Copia ordenada por columna ('nombre' | 'cantidad' | 'meta' | 'fuera_meta' | 'total') y sentido
 * ('asc' | 'desc'). Por mes, el nombre se compara por la clave AAAA-MM. Sin dato va siempre al
 * final; los empates se rompen por nombre, de la A a la Z.
 */
export function ordenarResumen(filas, columna = 'total', sentido = 'desc', agruparPor = 'fuente') {
  const signo = sentido === 'asc' ? 1 : -1;
  const porNombre = agruparPor === 'mes'
    ? (a, b) => plano(a.clave, b.clave)
    : (a, b) => texto(a.nombre, b.nombre);
  const comparar = columna === 'nombre' ? porNombre : (a, b) => a[columna] - b[columna];
  return [...filas].sort((a, b) => {
    const sa = a.clave === SIN_DATO;
    const sb = b.clave === SIN_DATO;
    if (sa !== sb) return sa ? 1 : -1;
    return signo * comparar(a, b) || porNombre(a, b);
  });
}

/** Orden con que arranca el resumen: total de mayor a menor; por mes, de enero a diciembre. */
export const ordenResumenPorOmision = (agruparPor) => (agruparPor === 'mes'
  ? { columna: 'nombre', sentido: 'asc' }
  : { columna: 'total', sentido: 'desc' });

const ID_DE_VENTA = ['fuente', 'grupo', 'asesor', 'punto', 'canal', 'origen'];
const ID_DE_ITEM = ['categoria', 'producto'];
const porEtiqueta = (a, b) => (a.value === SIN_DATO) - (b.value === SIN_DATO) || texto(a.label, b.label);

/** Opciones de cada filtro con los valores de las ventas: { fuente: [{ value, label }], … }, por nombre y "Sin …" al final. */
export function opcionesDe(ventas) {
  const mapas = Object.fromEntries(FILTROS.map((f) => [f.id, new Map()]));
  for (const v of ventas) {
    for (const id of ID_DE_VENTA) mapas[id].set(...DE_VENTA[id](v));
    for (const i of v.items) for (const id of ID_DE_ITEM) mapas[id].set(...DE_ITEM[id](i));
  }
  return Object.fromEntries(FILTROS.map((f) => [
    f.id, [...mapas[f.id]].map(([value, label]) => ({ value, label })).sort(porEtiqueta)
  ]));
}

/** Filtro de productos en el formato del backend: { categoria: null | texto | SIN_DATO, prod_id: null | número }. */
export function productosDe(filtros = {}) {
  const { categoria = TODAS, producto = TODAS } = filtros;
  return {
    categoria: categoria === TODAS ? null : categoria,
    prod_id: producto === TODAS ? null : Number(producto)
  };
}

/**
 * Ventas que pasan los filtros. Fuente, grupo, asesor, punto, canal y origen dejan o quitan
 * ventas completas; categoría y producto dejan las ventas con algún producto que pase y, de
 * ellas, solo esos productos.
 */
export function filtrar(ventas, filtros = {}) {
  const deVenta = ventas.filter((v) => ID_DE_VENTA.every((id) => {
    const valor = filtros[id] ?? TODAS;
    return valor === TODAS || DE_VENTA[id](v)[0] === String(valor);
  }));
  return filtrarProductos(deVenta, productosDe(filtros));
}

/** Textos de los filtros activos para el encabezado del Excel: ['Fuente: Referido', …], de hasta 120 caracteres. */
export function textosFiltros(filtros, opciones) {
  return FILTROS
    .filter((f) => (filtros[f.id] ?? TODAS) !== TODAS)
    .map((f) => {
      const op = (opciones[f.id] || []).find((o) => o.value === String(filtros[f.id]));
      return `${f.label}: ${op ? op.label : filtros[f.id]}`.slice(0, 120);
    });
}

/** Columnas del detalle, en el orden de la tabla. Productos no se ordena. Un valor null, undefined o '' cuenta como vacío. */
export const COLUMNAS_DETALLE = [
  { id: 'fecha',      label: 'Fecha',             valor: (v) => v.fecha,                                   comparar: plano },
  { id: 'cliente',    label: 'Cliente',           valor: (v) => v.cliente?.nombre,                         comparar: texto },
  { id: 'orden',      label: 'N.º de orden',      valor: (v) => v.cliente?.orden,                          comparar: texto },
  { id: 'asesor',     label: 'Asesor',            valor: (v) => v.asesor?.nombre,                          comparar: texto },
  { id: 'grupo',      label: 'Grupo',             valor: (v) => v.grupo?.nombre,                           comparar: texto },
  { id: 'fuente',     label: 'Fuente',            valor: (v) => v.fuente?.nombre,                          comparar: texto },
  { id: 'punto',      label: 'Punto',             valor: (v) => v.punto?.nombre,                           comparar: texto },
  { id: 'canal',      label: 'Canal',             valor: (v) => (v.canal ? etiquetaCanal(v.canal) : null), comparar: texto },
  { id: 'origen',     label: 'Origen',            valor: (v) => etiquetaOrigen(v.origen?.tipo),            comparar: texto },
  { id: 'productos',  label: 'Productos',         ordenable: false },
  { id: 'meta',       label: 'Suma a la meta',    valor: (v) => valoresDe(v.items).meta,                   comparar: numero },
  { id: 'fuera_meta', label: 'No suma a la meta', valor: (v) => valoresDe(v.items).fuera_meta,             comparar: numero },
  { id: 'total',      label: 'Total',             valor: (v) => valoresDe(v.items).total,                  comparar: numero }
];

const vacio = (v) => v === null || v === undefined || v === '';
// Empate: la fecha más reciente primero y luego la venta mayor, sea cual sea el sentido.
const desempate = (a, b) => plano(b.fecha || '', a.fecha || '') || b.venta_id - a.venta_id;

/** Copia ordenada por la columna (id de COLUMNAS_DETALLE) y el sentido ('asc' | 'desc'). Los vacíos van al final. */
export function ordenarDetalle(ventas, columna = 'fecha', sentido = 'desc') {
  const col = COLUMNAS_DETALLE.find((c) => c.id === columna && c.ordenable !== false) || COLUMNAS_DETALLE[0];
  const signo = sentido === 'asc' ? 1 : -1;
  return [...ventas].sort((a, b) => {
    const va = col.valor(a);
    const vb = col.valor(b);
    if (vacio(va) !== vacio(vb)) return vacio(va) ? 1 : -1;
    if (vacio(va)) return desempate(a, b);
    return signo * col.comparar(va, vb) || desempate(a, b);
  });
}
