import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { useReportePaginado } from '@/composables/useReportePaginado';

const PAG = (ids, extra = {}) => ({ items: ids.map((prosp_id) => ({ prosp_id })), total: 10, hasMore: true, ...extra });
const ids = (l) => l.items.value.map((f) => f.prosp_id);

function diferido() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

describe('useReportePaginado', () => {
  beforeEach(() => setActivePinia(createTestingPinia({ createSpy: vi.fn })));

  it('reiniciar pide la página 1; siguiente, la 2, y agrega sin repetir', async () => {
    const pedir = vi.fn()
      .mockResolvedValueOnce(PAG([3, 2]))
      .mockResolvedValueOnce(PAG([2, 1], { hasMore: false }));
    const l = useReportePaginado(pedir);
    await l.reiniciar();
    expect(pedir).toHaveBeenLastCalledWith(1);
    expect(ids(l)).toEqual([3, 2]);
    expect(l.pagina.value).toBe(1);
    expect(l.hayMas.value).toBe(true);
    await l.siguiente();
    expect(pedir).toHaveBeenLastCalledWith(2);
    expect(ids(l)).toEqual([3, 2, 1]);
    expect(l.hayMas.value).toBe(false);
    expect(l.datos.value.total).toBe(10);
  });

  it('reiniciar descarta la respuesta que venía en camino', async () => {
    const vieja = diferido();
    const pedir = vi.fn().mockReturnValueOnce(vieja.promise).mockResolvedValueOnce(PAG([9]));
    const l = useReportePaginado(pedir);
    const primera = l.reiniciar();
    await l.reiniciar();
    vieja.resolve(PAG([1]));
    await primera;
    expect(ids(l)).toEqual([9]);
    expect(l.cargando.value).toBe(false);
  });

  it('mientras vuelve a pedir conserva los datos de la respuesta anterior', async () => {
    const d = diferido();
    const pedir = vi.fn().mockResolvedValueOnce(PAG([1], { total: 4 })).mockReturnValueOnce(d.promise);
    const l = useReportePaginado(pedir);
    await l.reiniciar();
    const p = l.reiniciar();
    expect(l.items.value).toEqual([]);
    expect(l.pagina.value).toBe(0);
    expect(l.cargando.value).toBe(true);
    expect(l.datos.value.total).toBe(4);
    d.resolve(PAG([2], { total: 7 }));
    await p;
    expect(l.datos.value.total).toBe(7);
  });

  it('un error deja el mensaje y siguiente vuelve a pedir la misma página', async () => {
    const pedir = vi.fn()
      .mockRejectedValueOnce({ response: { data: { message: 'Fuera de tu área' } } })
      .mockResolvedValueOnce(PAG([1]));
    const l = useReportePaginado(pedir);
    await l.reiniciar();
    expect(l.error.value).toBe('Fuera de tu área');
    expect(l.cargando.value).toBe(false);
    await l.siguiente();
    expect(pedir).toHaveBeenLastCalledWith(1);
    expect(l.error.value).toBe(null);
    expect(ids(l)).toEqual([1]);
  });

  it('usa la clave que se le indica para no repetir filas', async () => {
    const pedir = vi.fn()
      .mockResolvedValueOnce({ items: [{ gest_id: 2 }], hasMore: true })
      .mockResolvedValueOnce({ items: [{ gest_id: 2 }, { gest_id: 1 }], hasMore: false });
    const l = useReportePaginado(pedir, 'gest_id');
    await l.reiniciar();
    await l.siguiente();
    expect(l.items.value.map((g) => g.gest_id)).toEqual([2, 1]);
  });
});
