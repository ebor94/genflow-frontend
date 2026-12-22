/**
 * Utilidades de formato compartidas.
 */
import dayjs from 'dayjs';
import 'dayjs/locale/es';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.locale('es');
dayjs.extend(relativeTime);

export function fmtFecha(d, fmt = 'DD MMM YYYY') {
  if (!d) return '—';
  return dayjs(d).format(fmt);
}

export function fmtFechaHora(d) {
  if (!d) return '—';
  return dayjs(d).format('DD MMM YYYY · HH:mm');
}

export function fmtRelativo(d) {
  if (!d) return '—';
  return dayjs(d).fromNow();
}

export function fmtCOP(n) {
  if (n === null || n === undefined) return '—';
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);
}

export function fmtNumero(n) {
  if (n === null || n === undefined) return '—';
  return new Intl.NumberFormat('es-CO').format(n);
}

/** Día local en formato YYYY-MM-DD. toISOString() da el de UTC: después de las 7 p. m. sería mañana. */
export function diaLocal(d = new Date()) {
  return dayjs(d).format('YYYY-MM-DD');
}

/** Fecha de nacimiento larga con la edad: «14 de marzo de 1958 (68 años)». */
export function fmtNacimiento(fecha, hoy = new Date()) {
  if (!fecha) return '—';
  const f = dayjs(fecha);
  if (!f.isValid()) return '—';
  const edad = dayjs(hoy).diff(f, 'year');
  const larga = f.format('D [de] MMMM [de] YYYY');
  if (f.isAfter(dayjs(hoy))) return larga; // fecha futura: sin edad
  return `${larga} (${edad} ${edad === 1 ? 'año' : 'años'})`;
}

// "1 registro" / "N registros": cantidad de registros de un día en las agendas (spec 2026-12-22).
export function textoRegistros(n) {
  return `${n} ${n === 1 ? 'registro' : 'registros'}`;
}

export { dayjs };
