/**
 * Día de pago (spec 2026-12-03): el día del mes, de 1 a 31, en que el cliente paga.
 * Se escoge al cerrar la venta y se corrige en Editar datos comerciales.
 */
export const DIAS_DEL_MES = Array.from({ length: 31 }, (_, i) => i + 1);

/** "15 de cada mes"; sin día, texto vacío. */
export function textoDiaPago(dia) {
  return dia ? `${dia} de cada mes` : '';
}
