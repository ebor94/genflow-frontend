/**
 * utils/canales.js — icono de cada canal de gestión, el mismo en todos los
 * historiales. Un canal que no está en la lista se ve con 📝.
 */
const ICONOS = { llamada: '📞', whatsapp: '💬', presencial: '🤝', correo: '✉️', visita_sala: '🏛️' };

export function iconoCanal(canal) {
  return Object.hasOwn(ICONOS, canal) ? ICONOS[canal] : '📝';
}
