/**
 * Motivos de no compra al descartar un cliente de Prenecesidad (spec 2026-12-03).
 * Los códigos son los del backend (src/sv/utils/motivosNoCompra.js), en el mismo orden.
 */
export const ESTADO_DESCARTADO = 'DESCARTADO';
export const MOTIVO_OTRO = 'OTRO';
/** Filtro del reporte de descartados (spec 2026-12-09): los que no tienen motivo. */
export const SIN_MOTIVO = 'SIN_MOTIVO';

export const MOTIVOS_NO_COMPRA = [
  { codigo: 'SITUACION_ECONOMICA', nombre: 'Situación económica' },
  { codigo: 'TRASLADO_RESTOS', nombre: 'Traslado de restos a otro cementerio' },
  { codigo: 'COMPRA_EN_EL_MOMENTO', nombre: 'Compra en el momento de realizar el proceso' },
  { codigo: 'PROBLEMAS_FAMILIARES', nombre: 'Problemas familiares' },
  { codigo: MOTIVO_OTRO, nombre: 'Otro' }
];

/** Nombre del motivo; un código que GenFlow no conoce se muestra tal cual. */
export function nombreMotivoNoCompra(codigo) {
  return MOTIVOS_NO_COMPRA.find((m) => m.codigo === codigo)?.nombre || codigo || '';
}
