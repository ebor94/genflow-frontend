import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mensajeDeBlob, guardarArchivo } from '@/utils/descargas';

describe('mensajeDeBlob', () => {
  it('lee message o error de un JSON; si no es JSON, null', async () => {
    expect(await mensajeDeBlob(new Blob([JSON.stringify({ message: 'Sin acceso' })]))).toBe('Sin acceso');
    expect(await mensajeDeBlob(new Blob([JSON.stringify({ error: 'FORBIDDEN' })]))).toBe('FORBIDDEN');
    expect(await mensajeDeBlob(new Blob(['no es json']))).toBeNull();
  });
});

describe('guardarArchivo', () => {
  let click;
  const nombres = [];
  beforeEach(() => {
    nombres.length = 0;
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { nombres.push(this.download); });
  });
  afterEach(() => click.mockRestore());

  it('usa el nombre del Content-Disposition y libera la URL', () => {
    const data = new Blob(['x']);
    guardarArchivo({ data, headers: { 'content-disposition': 'attachment; filename="salas-velacion-2026-12-01-a-2026-12-10.xlsx"' } }, 'otro.xlsx');
    expect(URL.createObjectURL).toHaveBeenCalledWith(data);
    expect(nombres).toEqual(['salas-velacion-2026-12-01-a-2026-12-10.xlsx']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });

  it('sin Content-Disposition usa el nombre por defecto', () => {
    guardarArchivo({ data: new Blob(['x']), headers: {} }, 'por-defecto.xlsx');
    expect(nombres).toEqual(['por-defecto.xlsx']);
  });
});
