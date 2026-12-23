import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

import api from '@/api/axios';
import { reportesApi } from '@/api/reportesApi';

describe('reportesApi de Prenecesidad', () => {
  beforeEach(() => vi.clearAllMocks());

  it('prenecNuevos pide los clientes nuevos con sus parámetros', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { items: [] } } });
    const params = { desde: '2026-12-01', hasta: '2026-12-09', origen: 'lista', page: 1, limit: 50 };
    expect(await reportesApi.prenecNuevos(params)).toEqual({ success: true, data: { items: [] } });
    expect(api.get).toHaveBeenCalledWith('/reportes/prenec/nuevos', { params });
  });

  it('prenecDescartados pide los descartados con sus parámetros', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { items: [] } } });
    const params = { desde: '2026-12-01', hasta: '2026-12-09', motivo: 'SIN_MOTIVO', page: 2, limit: 50 };
    expect(await reportesApi.prenecDescartados(params)).toEqual({ success: true, data: { items: [] } });
    expect(api.get).toHaveBeenCalledWith('/reportes/prenec/descartados', { params });
  });

  it('prenecVentas pide las ventas del rango', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { ventas: [] } } });
    const params = { desde: '2026-12-01', hasta: '2026-12-11' };
    expect(await reportesApi.prenecVentas(params)).toEqual({ success: true, data: { ventas: [] } });
    expect(api.get).toHaveBeenCalledWith('/reportes/prenec/ventas', { params });
  });

  it('equipoVencidas pide los clientes vencidos de un asesor en un grupo', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { items: [] } } });
    const params = { asesor_id: 8, grupo_id: 11, page: 2, limit: 20 };
    expect(await reportesApi.equipoVencidas(params)).toEqual({ success: true, data: { items: [] } });
    expect(api.get).toHaveBeenCalledWith('/reportes/equipo/vencidas', { params });
  });

  it('prenecVentasExcel manda el cuerpo, pide un Blob y devuelve la respuesta de axios', async () => {
    const respuesta = { data: new Blob(['x']), headers: {} };
    api.post.mockResolvedValue(respuesta);
    const body = { desde: '2026-12-01', hasta: '2026-12-11', ids: [2, 1] };
    expect(await reportesApi.prenecVentasExcel(body)).toBe(respuesta);
    expect(api.post).toHaveBeenCalledWith('/reportes/prenec/ventas/excel', body, { responseType: 'blob' });
  });
});
