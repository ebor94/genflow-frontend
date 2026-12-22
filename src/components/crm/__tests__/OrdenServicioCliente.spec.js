import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { ordenServicio: vi.fn() } }));

import { prospectosApi } from '@/api/prospectosApi';
import OrdenServicioCliente from '@/components/crm/OrdenServicioCliente.vue';

enableAutoUnmount(afterEach);

const VACIO = { tipo_servicio: null, convenio: null, destino_final: null, observaciones: null, exequias: [] };
const SERVICIO = {
  tipo_servicio: 'Completos', convenio: 'Planes Integral',
  destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
  observaciones: 'Llegan a las 3', exequias: []
};
const EXQ = { origen: 'H360', tipo: 'Exequia', fecha: '2026-12-02', hora: '2:30 PM', lugar: 'Parroquia San José' };
const RESP = (extra = {}) => ({
  success: true,
  data: {
    contrato: '42662', encontrada: true, erp_error: null, servicio: SERVICIO,
    contratante: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' }, ...extra
  }
});
const montar = (props = {}) => mount(OrdenServicioCliente, { props: { prospId: 900, contrato: '42662', ...props } });
const hay = (w, id) => w.find(`[data-testid="${id}"]`).exists();
const texto = (w, id) => w.get(`[data-testid="${id}"]`).text();

describe('OrdenServicioCliente', () => {
  beforeEach(() => vi.clearAllMocks());

  it('muestra el contrato, los datos del servicio y el contratante', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP());
    const w = montar();
    await flushPromises();
    expect(prospectosApi.ordenServicio).toHaveBeenCalledWith(900);
    expect(texto(w, 'orden-titulo')).toBe('Contrato 42662');
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: Planes Integral');
    expect(texto(w, 'servicio-tipo')).toBe('Tipo de servicio: Completos');
    expect(texto(w, 'servicio-destino')).toBe('Destino final: Inhumación — JARDINES LOS OLIVOS');
    expect(texto(w, 'orden-contratante')).toBe('Contratante: MARTA GOMEZ RUIZ · 3001234567');
    expect(hay(w, 'aviso-orden')).toBe(false);
    expect(hay(w, 'orden-no-encontrada')).toBe(false);
  });

  it('mientras carga muestra el aviso de carga del servicio', async () => {
    prospectosApi.ordenServicio.mockReturnValue(new Promise(() => {}));
    const w = montar();
    await w.vm.$nextTick();
    expect(hay(w, 'servicio-cargando')).toBe(true);
  });

  it('contratante sin nombre dice "Sin nombre registrado"; sin contratante no hay línea', async () => {
    prospectosApi.ordenServicio.mockResolvedValueOnce(RESP({ contratante: { nombre: null, telefono: '3001234567' } }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'orden-contratante')).toBe('Contratante: Sin nombre registrado · 3001234567');

    prospectosApi.ordenServicio.mockResolvedValueOnce(RESP({ contratante: null }));
    const w2 = montar();
    await flushPromises();
    expect(hay(w2, 'orden-contratante')).toBe(false);
  });

  it('muestra el ser querido bajo el título y el solicitante después del contratante (spec 2026-12-22)', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP({
      ser_querido: 'PEREZ GOMEZ LUIS', solicitante: { nombre: 'ANA RUIZ', telefono: '3001112233' }
    }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'orden-ser-querido')).toBe('Ser querido: PEREZ GOMEZ LUIS');
    expect(texto(w, 'orden-solicitante')).toBe('Solicitante: ANA RUIZ · 3001112233');
    const html = w.html();
    const pos = (id) => html.indexOf(`data-testid="${id}"`);
    expect(pos('orden-titulo')).toBeLessThan(pos('orden-ser-querido'));
    expect(pos('orden-ser-querido')).toBeLessThan(pos('servicio-convenio'));
    expect(pos('servicio-convenio')).toBeLessThan(pos('orden-contratante'));
    expect(pos('orden-contratante')).toBeLessThan(pos('orden-solicitante'));
  });

  it('solicitante sin nombre dice "Sin nombre registrado"; sin ser querido ni solicitante no hay líneas', async () => {
    prospectosApi.ordenServicio.mockResolvedValueOnce(RESP({ solicitante: { nombre: null, telefono: '3001112233' } }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'orden-solicitante')).toBe('Solicitante: Sin nombre registrado · 3001112233');
    expect(hay(w, 'orden-ser-querido')).toBe(false);

    prospectosApi.ordenServicio.mockResolvedValueOnce(RESP({ ser_querido: null, solicitante: null }));
    const w2 = montar();
    await flushPromises();
    expect(hay(w2, 'orden-ser-querido')).toBe(false);
    expect(hay(w2, 'orden-solicitante')).toBe(false);
  });

  it('con el ERP caído sale el solicitante de H360, sin ser querido ni contratante', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP({
      erp_error: 'No se pudieron leer los datos del ERP.', encontrada: null, servicio: { ...VACIO },
      ser_querido: null, contratante: null, solicitante: { nombre: 'ANA RUIZ', telefono: null }
    }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-orden')).toContain('No se pudieron leer los datos del ERP.');
    expect(texto(w, 'orden-solicitante')).toBe('Solicitante: ANA RUIZ');
    expect(hay(w, 'orden-ser-querido')).toBe(false);
    expect(hay(w, 'orden-contratante')).toBe(false);
  });

  it('si el ERP falla: aviso, las exequias de H360, y Reintentar vuelve a pedir', async () => {
    prospectosApi.ordenServicio
      .mockResolvedValueOnce(RESP({ erp_error: 'No se pudieron leer los datos del ERP.', encontrada: null, contratante: null, servicio: { ...VACIO, exequias: [EXQ] } }))
      .mockResolvedValueOnce(RESP());
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-orden')).toContain('No se pudieron leer los datos del ERP.');
    expect(hay(w, 'servicio-exequias')).toBe(true);
    expect(hay(w, 'orden-no-encontrada')).toBe(false);

    await w.get('[data-testid="reintentar-orden"]').trigger('click');
    await flushPromises();
    expect(prospectosApi.ordenServicio).toHaveBeenCalledTimes(2);
    expect(hay(w, 'aviso-orden')).toBe(false);
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: Planes Integral');
  });

  it('si la petición falla: aviso de falla con Reintentar', async () => {
    prospectosApi.ordenServicio.mockRejectedValue(new Error('Network Error'));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-orden')).toContain('No se pudieron cargar los datos de la orden.');
    expect(hay(w, 'reintentar-orden')).toBe(true);
  });

  it('orden que el ERP no conoce: lo dice y no muestra datos vacíos', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP({ encontrada: false, contratante: null, servicio: VACIO }));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'orden-no-encontrada')).toBe('El ERP no tiene la orden 42662. Revisa el número.');
    expect(hay(w, 'datos-servicio')).toBe(false);
  });

  it('orden que el ERP no conoce pero con exequias en H360: las muestra', async () => {
    prospectosApi.ordenServicio.mockResolvedValue(RESP({ encontrada: false, contratante: null, servicio: { ...VACIO, exequias: [EXQ] } }));
    const w = montar();
    await flushPromises();
    expect(hay(w, 'orden-no-encontrada')).toBe(true);
    expect(hay(w, 'servicio-exequias')).toBe(true);
  });

  it('vuelve a pedir cuando cambia el número y descarta la respuesta vieja', async () => {
    let resolverVieja;
    prospectosApi.ordenServicio
      .mockReturnValueOnce(new Promise((r) => { resolverVieja = r; }))
      .mockResolvedValueOnce(RESP({ contrato: '50000', servicio: { ...SERVICIO, convenio: 'NUEVO' } }));
    const w = montar();
    await w.setProps({ contrato: '50000' });
    await flushPromises();
    resolverVieja(RESP());
    await flushPromises();
    expect(prospectosApi.ordenServicio).toHaveBeenCalledTimes(2);
    expect(texto(w, 'orden-titulo')).toBe('Contrato 50000');
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: NUEVO');
  });
});
