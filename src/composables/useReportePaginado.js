/**
 * useReportePaginado — lista de un reporte que se pide por páginas con "Cargar más"
 * (spec 2026-12-09). Solo aplica la respuesta del último pedido y no repite filas.
 * pedir(page) devuelve los datos de la página: { items, total, hasMore, … }.
 * datos es la última respuesta aplicada (total y conteos); se conserva mientras se vuelve a
 * pedir, para que los filtros no se vacíen.
 */
import { ref } from 'vue';
import { useApiError } from '@/composables/useApiError';

export function useReportePaginado(pedir, clave = 'prosp_id') {
  const { extract } = useApiError();

  const items = ref([]);
  const datos = ref(null);
  const pagina = ref(0);      // última página cargada; la siguiente es pagina + 1
  const hayMas = ref(false);
  const cargando = ref(false);
  const error = ref(null);    // mensaje de un error que se puede reintentar
  let pedido = 0;

  async function siguiente() {
    const n = pagina.value + 1;
    const actual = ++pedido;
    cargando.value = true;
    error.value = null;
    try {
      const d = await pedir(n);
      if (actual !== pedido) return;
      const vistos = new Set(items.value.map((f) => f[clave]));
      items.value = [...items.value, ...(d.items || []).filter((f) => !vistos.has(f[clave]))];
      datos.value = d;
      pagina.value = n;
      hayMas.value = !!d.hasMore;
    } catch (e) {
      if (actual !== pedido) return;
      error.value = extract(e);
    } finally {
      if (actual === pedido) cargando.value = false;
    }
  }

  // Vuelve a la página 1: lo que esté en camino se descarta.
  function reiniciar() {
    pedido++;
    items.value = [];
    pagina.value = 0;
    hayMas.value = false;
    cargando.value = false;
    error.value = null;
    return siguiente();
  }

  return { items, datos, pagina, hayMas, cargando, error, siguiente, reiniciar };
}
