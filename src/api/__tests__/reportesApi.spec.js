import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/axios', () => ({ default: { get: vi.fn() } }));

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
});
