/**
 * Cálculos de las gráficas del reporte de ventas de Prenecesidad (spec 2026-12-11-graficas-ventas).
 * Solo sirven a la pantalla: el Excel no los usa, así que no tienen copia en el servidor.
 * Las fechas son días de calendario AAAA-MM-DD, sin horas ni zona horaria.
 */
import { dayjs, fmtCOP } from '@/utils/format';
import { valoresDe, nombreMes } from '@/utils/reporteVentas';

const DIA_MS = 86400000;
const aMs = (f) => Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10)));
const aFecha = (ms) => new Date(ms).toISOString().slice(0, 10);
const sumarDias = (f, n) => aFecha(aMs(f) + n * DIA_MS);
const ultimoDelMes = (f) => aFecha(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)), 0));
const diaSemana = (f) => new Date(aMs(f)).getUTCDay(); // 0 domingo … 6 sábado
const fmt = (f, patron) => dayjs(f).format(patron);

/** Días del rango, contando los dos extremos. */
const diasEntre = (desde, hasta) => Math.round((aMs(hasta) - aMs(desde)) / DIA_MS) + 1;

/** Escala de la gráfica en el tiempo: hasta 31 días 'dia', hasta 92 'semana' y más 'mes'. */
export function escalaDe(desde, hasta) {
  const dias = diasEntre(desde, hasta);
  if (dias <= 31) return 'dia';
  if (dias <= 92) return 'semana';
  return 'mes';
}

// Periodos [inicio, fin] del rango, cortados en sus bordes. Las semanas van de lunes a domingo.
function cortes(escala, desde, hasta) {
  const lista = [];
  let inicio = desde;
  while (inicio <= hasta) {
    let fin = inicio;
    if (escala === 'semana') fin = sumarDias(inicio, (7 - diaSemana(inicio)) % 7);
    if (escala === 'mes') fin = ultimoDelMes(inicio);
    if (fin > hasta) fin = hasta;
    lista.push([inicio, fin]);
    inicio = sumarDias(fin, 1);
  }
  return lista;
}

// "3 dic 2026", "1 al 7 dic 2026", "30 nov al 6 dic 2026" o "28 dic 2026 al 3 ene 2027".
function tramo(inicio, fin) {
  if (inicio === fin) return fmt(inicio, 'D MMM YYYY');
  if (inicio.slice(0, 7) === fin.slice(0, 7)) return `${fmt(inicio, 'D')} al ${fmt(fin, 'D MMM YYYY')}`;
  if (inicio.slice(0, 4) === fin.slice(0, 4)) return `${fmt(inicio, 'D MMM')} al ${fmt(fin, 'D MMM YYYY')}`;
  return `${fmt(inicio, 'D MMM YYYY')} al ${fmt(fin, 'D MMM YYYY')}`;
}

function tituloDe(escala, inicio, fin) {
  if (escala === 'dia') return fmt(inicio, 'dddd D MMM YYYY');
  if (escala === 'mes' && inicio.slice(8) === '01' && fin === ultimoDelMes(inicio)) return nombreMes(inicio);
  return tramo(inicio, fin);
}

/**
 * Ventas por periodo: { escala, periodos }. Cada periodo:
 * { clave, desde, hasta, eje, titulo, ventas, meta, fuera_meta, total }. Hay periodo para cada
 * día, semana o mes del rango, tenga o no ventas. Una venta con fecha fuera del rango no cuenta.
 */
export function serieTiempo(ventas, desde, hasta) {
  const escala = escalaDe(desde, hasta);
  const periodos = cortes(escala, desde, hasta).map(([inicio, fin]) => ({
    clave: escala === 'mes' ? inicio.slice(0, 7) : inicio,
    desde: inicio,
    hasta: fin,
    eje: fmt(inicio, escala === 'mes' ? 'MMM YYYY' : 'D MMM'),
    titulo: tituloDe(escala, inicio, fin),
    ventas: 0,
    meta: 0,
    fuera_meta: 0,
    total: 0
  }));
  for (const v of ventas) {
    const dia = String(v.fecha).slice(0, 10);
    const p = periodos.find((x) => x.desde <= dia && dia <= x.hasta);
    if (!p) continue;
    const x = valoresDe(v.items);
    p.ventas += 1;
    p.meta += x.meta;
    p.fuera_meta += x.fuera_meta;
    p.total += x.total;
  }
  return { escala, periodos };
}

const OTROS = {
  fuente: 'Otras fuentes',
  asesor: 'Otros asesores',
  grupo: 'Otros grupos',
  punto: 'Otros puntos',
  categoria: 'Otras categorías',
  producto: 'Otros productos',
  canal: 'Otros canales',
  origen: 'Otros orígenes'
};
const COLADOR = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/**
 * Barras de la agrupación a partir de las filas de `resumen`: { barras, otros }.
 * Por mes van de enero a diciembre, todas y sin filtrar. Por lo demás, total de mayor a menor
 * y, en empate, por nombre; las filas "Sin …" compiten por su total. Con más de tope + 1 grupos
 * salen los `tope` primeros y `otros` suma el resto: { nombre, grupos, cantidad, meta,
 * fuera_meta, total, porcentaje }, con porcentaje entero sobre el total general (null si es 0).
 */
export function barrasDe(filas, agruparPor, tope = 10) {
  if (agruparPor === 'mes') {
    const barras = [...filas].sort((a, b) => (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0));
    return { barras: barras.map((f) => ({ ...f, filtrable: false })), otros: null };
  }
  const orden = [...filas]
    .sort((a, b) => b.total - a.total || COLADOR.compare(a.nombre, b.nombre))
    .map((f) => ({ ...f, filtrable: true }));
  if (orden.length <= tope + 1) return { barras: orden, otros: null };
  const resto = orden.slice(tope);
  const suma = (k) => resto.reduce((s, f) => s + f[k], 0);
  const general = filas.reduce((s, f) => s + f.total, 0);
  const total = suma('total');
  return {
    barras: orden.slice(0, tope),
    otros: {
      nombre: `${OTROS[agruparPor]} (${resto.length})`,
      grupos: resto.length,
      cantidad: suma('cantidad'),
      meta: suma('meta'),
      fuera_meta: suma('fuera_meta'),
      total,
      porcentaje: general ? Math.round((total / general) * 100) : null
    }
  };
}

/**
 * Marcas del eje vertical: { tope, marcas }. El paso es el menor de la forma {1; 2; 2,5; 5} × 10^k
 * (k ≥ 0) tal que dos pasos alcancen el máximo; las marcas son 0, un paso y el tope (dos pasos).
 */
export function marcasEje(max) {
  if (!(max > 0)) return { tope: 0, marcas: [0] };
  for (let base = 1; ; base *= 10) {
    for (const m of [1, 2, 2.5, 5]) {
      const paso = m * base;
      if (2 * paso >= max) return { tope: 2 * paso, marcas: [0, paso, 2 * paso] };
    }
  }
}

const PREFIJO = fmtCOP(0).slice(0, -1); // "$ " tal como lo escribe fmtCOP
const UN_DECIMAL = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

/** Pesos abreviados: "$ 500", "$ 850 mil", "$ 1,2 M". La unidad se elige después de redondear. */
export function pesosCortos(n) {
  if (n < 1000) return fmtCOP(n);
  const miles = Math.round(n / 1000);
  if (miles < 1000) return `${PREFIJO}${miles} mil`;
  return `${PREFIJO}${UN_DECIMAL.format(Math.round(n / 100000) / 10)} M`;
}
