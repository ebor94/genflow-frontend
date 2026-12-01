// Número de la orden de servicio del ERP Karingsoft que se anota en el prospecto
// (spec 2026-12-01): hasta 20 caracteres, como en el ERP, y sin espacios.
export const MAX_ORDEN_SERVICIO = 20;

// Quita todos los espacios: el ERP no los usa y el backend rechaza el número con espacios.
export const limpiarOrden = (texto) => String(texto ?? '').replace(/\s+/g, '');
