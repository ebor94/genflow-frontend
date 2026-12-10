/**
 * personasSala.js — quiénes aparecen en la tarjeta de una sala de velación
 * (spec 2026-12-09). Junta el homenaje de H360 (item de GET /sv/salas/homenajes)
 * con sus datos del ERP (item de GET /sv/salas/homenajes/servicios):
 *   - ser querido: el fallecido del ERP o, sin él, el de H360;
 *   - contratante: el cotizante del ERP, si tiene nombre;
 *   - solicitante: el contacto de la asistencia en H360 (contratante_* de la lista).
 * La persona a atender sigue la misma regla del backend (salas.service.atender):
 * el contratante del ERP si tiene nombre; si no, el solicitante. Nunca se mezclan.
 */
function textoONull(valor) {
  const t = String(valor ?? '').trim();
  return t || null;
}

export function personasSala(h, servicio) {
  const delErp = servicio?.contratante;
  const contratante = textoONull(delErp?.nombre)
    ? { nombre: textoONull(delErp.nombre), telefono: textoONull(delErp.telefono) }
    : null;
  const nombreSolicitante = textoONull(h?.contratante_nombre);
  const telefonoSolicitante = textoONull(h?.contratante_telefono);
  const solicitante = nombreSolicitante || telefonoSolicitante
    ? { nombre: nombreSolicitante, telefono: telefonoSolicitante }
    : null;
  return {
    serQuerido: textoONull(servicio?.ser_querido) || textoONull(h?.nombre_ser_querido),
    contratante,
    solicitante,
    aAtender: contratante
      ? { ...contratante, origen: 'ERP' }
      : { nombre: nombreSolicitante, telefono: telefonoSolicitante, origen: 'H360' }
  };
}
