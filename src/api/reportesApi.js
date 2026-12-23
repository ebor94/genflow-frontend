import api from './axios';

export const reportesApi = {
  dashboard: (params = {}) => api.get('/reportes/dashboard', { params }).then(r => r.data),
  /**
   * Reporte del equipo. Acepta:
   *  - reportesApi.equipo(grupoId, { desde, hasta })       // rango
   *  - reportesApi.equipo(grupoId, '2026-05-25')           // un solo día (legacy)
   *  - reportesApi.equipo(grupoId, { fecha: '2026-05-25' })// también admitido
   */
  equipo: (grupoId, opts = {}) => {
    let params = { grupo_id: grupoId };
    if (typeof opts === 'string') params.fecha = opts;
    else params = { ...params, ...opts };
    return api.get('/reportes/equipo', { params }).then(r => r.data);
  },
  asesor:    (id, params = {}) => api.get(`/reportes/asesor/${id}`, { params }).then(r => r.data),
  /** Gestiones de un asesor en un rango (spec 2026-12-10): { asesor_id, desde, hasta, page, limit }. */
  equipoGestiones: (params = {}) => api.get('/reportes/equipo/gestiones', { params }).then(r => r.data),
  /** Clientes vencidos de un asesor en un grupo (spec 2026-12-23): { asesor_id, grupo_id, page, limit }. */
  equipoVencidas: (params = {}) => api.get('/reportes/equipo/vencidas', { params }).then(r => r.data),
  /** Reportes de Prenecesidad (spec 2026-12-09): { desde, hasta, origen, asesor_id, page, limit }. */
  prenecNuevos:      (params = {}) => api.get('/reportes/prenec/nuevos', { params }).then(r => r.data),
  /** { desde, hasta, motivo (código o 'SIN_MOTIVO'), asesor_id, page, limit }. */
  prenecDescartados: (params = {}) => api.get('/reportes/prenec/descartados', { params }).then(r => r.data),
  /** Salas de velación (spec 2026-12-10): { desde, hasta }. */
  prenecSalas:       (params = {}) => api.get('/reportes/prenec/salas', { params }).then(r => r.data),
  /** Excel de lo que se ve: { desde, hasta, ids } en el orden de la pantalla. Devuelve la respuesta de axios (Blob). */
  prenecSalasExcel:  (body) => api.post('/reportes/prenec/salas/excel', body, { responseType: 'blob' }),
  /** Ventas (spec 2026-12-11): { desde, hasta }. */
  prenecVentas:      (params = {}) => api.get('/reportes/prenec/ventas', { params }).then(r => r.data),
  /**
   * Excel de las ventas que se ven: { desde, hasta, ids (orden del detalle), agrupar_por,
   * orden_resumen, productos, filtros_texto }. Devuelve la respuesta de axios (Blob).
   */
  prenecVentasExcel: (body) => api.post('/reportes/prenec/ventas/excel', body, { responseType: 'blob' })
};
