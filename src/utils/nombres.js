/**
 * Separa el displayName del directorio activo en nombre y apellido.
 * Con 4 o más palabras asume dos nombres; si no, solo la primera es nombre.
 */
export function separarNombre(completo) {
  const partes = String(completo || '').trim().split(/\s+/).filter(Boolean);
  if (partes.length <= 1) return { nombre: partes[0] || '', apellido: '' };
  const cuantos = partes.length >= 4 ? 2 : 1;
  return { nombre: partes.slice(0, cuantos).join(' '), apellido: partes.slice(cuantos).join(' ') };
}

/** Línea del asesor asignado en el panel del día: "Asesor: Nombre Apellido" o "Sin asesor". */
export function etiquetaAsesor(asesor) {
  const nombre = [asesor?.usr_nombre, asesor?.usr_apellido].join(' ').trim().replace(/\s+/g, ' ');
  return nombre ? `Asesor: ${nombre}` : 'Sin asesor';
}
