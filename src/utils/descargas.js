/**
 * utils/descargas.js — guardar un archivo que llegó como Blob (axios con responseType 'blob')
 * y leer el mensaje de error que el backend manda dentro de un Blob.
 */

/** Mensaje de un error JSON que llegó como Blob, o null si no es JSON. */
export async function mensajeDeBlob(blob) {
  try {
    const j = JSON.parse(await blob.text());
    return j.message || j.error || null;
  } catch {
    return null;
  }
}

/** Guarda la respuesta con el nombre de su Content-Disposition o, si no trae, con porDefecto. */
export function guardarArchivo(respuesta, porDefecto) {
  const cd = respuesta.headers?.['content-disposition'] || '';
  const nombre = /filename="?([^";]+)"?/i.exec(cd)?.[1] || porDefecto;
  const url = URL.createObjectURL(respuesta.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}
