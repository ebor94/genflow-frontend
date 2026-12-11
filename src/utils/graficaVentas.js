/**
 * Cálculos de las gráficas del reporte de ventas de Prenecesidad (spec 2026-12-11-graficas-ventas).
 * Solo sirven a la pantalla: el Excel no los usa, así que no tienen copia en el servidor.
 * Las fechas son días de calendario AAAA-MM-DD, sin horas ni zona horaria.
 */
import { dayjs } from '@/utils/format';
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
