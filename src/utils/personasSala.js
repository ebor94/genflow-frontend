/**
 * personasSala.js — quiénes aparecen en la tarjeta de una sala de velación
 * (spec 2026-12-09 y 2026-12-24). Junta el homenaje de H360 (item de GET
 * /sv/salas/homenajes) con sus datos del ERP (item de GET /sv/salas/homenajes/servicios):
 *   - ser querido: el fallecido del ERP o, sin él, el de H360;
 *   - contratante: el titular de la orden en el ERP, si tiene nombre;
 *   - solicitante: el bloque SOLICITANTE de la orden en el ERP, si tiene nombre; si no,
 *     el contacto de la asistencia en H360 (contratante_* de la lista).
 * La persona a atender sigue la misma regla del backend (salas.service.atender): el
 * contratante (origen 'ERP'); si no, el solicitante del ERP ('ERP_SOLICITANTE'); si
 * no, el contacto de H360 ('H360'). Nunca se mezclan.
 */
function textoONull(valor) {
  const t = String(valor ?? '').trim();
  return t || null;
}

// { nombre, telefono } recortados, o null si los dos quedan vacíos.
function persona(nombre, telefono) {
  const n = textoONull(nombre);
  const t = textoONull(telefono);
  return n || t ? { nombre: n, telefono: t } : null;
}

export function personasSala(h, servicio) {
  const delErp = servicio?.contratante;
  const contratante = textoONull(delErp?.nombre)
    ? { nombre: textoONull(delErp.nombre), telefono: textoONull(delErp.telefono) }
    : null;
  // El solicitante del ERP cuenta solo si tiene nombre, igual que el contratante (y que
  // salas.service.aQuienAtender en el backend).
  const solicitanteErp = textoONull(servicio?.solicitante?.nombre)
    ? persona(servicio.solicitante.nombre, servicio.solicitante.telefono)
    : null;
  const solicitanteH360 = persona(h?.contratante_nombre, h?.contratante_telefono);

  let aAtender;
  if (contratante) aAtender = { ...contratante, origen: 'ERP' };
  else if (solicitanteErp) aAtender = { ...solicitanteErp, origen: 'ERP_SOLICITANTE' };
  else aAtender = { nombre: textoONull(h?.contratante_nombre), telefono: textoONull(h?.contratante_telefono), origen: 'H360' };

  return {
    serQuerido: textoONull(servicio?.ser_querido) || textoONull(h?.nombre_ser_querido),
    contratante,
    solicitante: solicitanteErp || solicitanteH360,
    aAtender
  };
}
