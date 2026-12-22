import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { ordenParque: vi.fn() } }));

import { prospectosApi } from '@/api/prospectosApi';
import OrdenParqueCliente from '@/components/crm/OrdenParqueCliente.vue';

enableAutoUnmount(afterEach);

const ORDEN = {
  fecha: '2026-12-14', sede: 'PARQUE CEMENTERIO', tipo_servicio: 'INHUMACION CUERPO', entidad: 'PARTICULAR',
  convenio: 'PLAN FAMILIAR', titular: { nombre: 'MARTA GOMEZ RUIZ', telefono: '3001234567' },
  ser_querido: { nombre: 'JUAN GOMEZ PEREZ', parentesco: 'PADRE', fecha_fallecimiento: '2026-12-12' },
  destino_final: 'INHUMACION CUERPO', ubicacion: 'B-12', contrato: 'C-77', propietario: 'MARTA GOMEZ RUIZ', vendedor: 'ANA TORRES'
};
const LOTE = {
  vinculo: 'orden', ubicacion: 'B-12', acomodacion: 'PRIMER NIVEL', fecha: '2026-12-15', servicio: 'INHUMACION',
  inicia: '2026-12-15', termina: '2030-12-15', propietario: 'MARTA GOMEZ RUIZ', contrato: 'C-77'
};
const EXHUMACION = { vinculo: 'orden', fecha: '2031-01-15', procedimiento: 'TRASLADO A OSARIO', observaciones: 'Con la familia' };
const CREMACION = { fecha: '2026-12-16', destino_cenizas: 'OSARIO 4', nombres_reclama_cenizas: 'LUIS GOMEZ', fecha_reclama_cenizas: '2026-12-18' };
const RESPONSABLE = { nombre: 'LUIS GOMEZ', telefono: '3109876543', parentesco: 'HIJO', email: 'luis@correo.com' };
const VACIA = { orden: null, lotes: [], exhumaciones: [], cremaciones: [], responsables: [] };
const ERP_ERROR = 'No se pudieron leer los datos del ERP.';

const RESP = (extra = {}) => ({
  success: true,
  data: {
    numero: '024132', encontrada: true, erp_error: null, orden: ORDEN, lotes: [LOTE], exhumaciones: [EXHUMACION],
    cremaciones: [CREMACION], responsables: [RESPONSABLE], ...extra
  }
});
const montar = (props = {}) => mount(OrdenParqueCliente, { props: { prospId: 900, numero: '024132', ...props } });
const hay = (w, id) => w.find(`[data-testid="${id}"]`).exists();
const texto = (w, id) => w.get(`[data-testid="${id}"]`).text();
const dato = (w, clave) => w.get(`[data-testid="parque-${clave}"] dd`).text();

describe('OrdenParqueCliente', () => {
  beforeEach(() => vi.clearAllMocks());

  it('mientras carga muestra el título y "Cargando…"', async () => {
    prospectosApi.ordenParque.mockReturnValue(new Promise(() => {}));
    const w = montar();
    await w.vm.$nextTick();
    expect(texto(w, 'parque-titulo')).toBe('Orden de parque 024132');
    expect(texto(w, 'parque-cargando')).toBe('Cargando…');
    expect(prospectosApi.ordenParque).toHaveBeenCalledWith(900);
  });

  it('con todos los datos muestra los cinco bloques', async () => {
    prospectosApi.ordenParque.mockResolvedValue(RESP());
    const w = montar();
    await flushPromises();
    expect(hay(w, 'parque-cargando')).toBe(false);
    expect(w.findAll('h4').map((h) => h.text())).toEqual(['Orden', 'Lote o bóveda', 'Exhumaciones', 'Cremación', 'Responsables']);
    expect(w.findAll('[data-testid="parque-orden"] dt').map((d) => d.text())).toEqual([
      'Fecha', 'Sede', 'Tipo de servicio', 'Entidad', 'Convenio', 'Titular', 'Ser querido',
      'Destino final', 'Ubicación', 'Contrato', 'Propietario', 'Vendedor'
    ]);
    expect(dato(w, 'fecha')).toBe('14 dic 2026');
    expect(dato(w, 'sede')).toBe('PARQUE CEMENTERIO');
    expect(dato(w, 'tipo')).toBe('INHUMACION CUERPO');
    expect(dato(w, 'entidad')).toBe('PARTICULAR');
    expect(dato(w, 'convenio')).toBe('PLAN FAMILIAR');
    expect(dato(w, 'titular')).toBe('MARTA GOMEZ RUIZ · 3001234567');
    expect(dato(w, 'ser-querido')).toBe('JUAN GOMEZ PEREZ · PADRE · falleció el 12 dic 2026');
    expect(dato(w, 'destino')).toBe('INHUMACION CUERPO');
    expect(dato(w, 'ubicacion')).toBe('B-12');
    expect(dato(w, 'contrato')).toBe('C-77');
    expect(dato(w, 'propietario')).toBe('MARTA GOMEZ RUIZ');
    expect(dato(w, 'vendedor')).toBe('ANA TORRES');
    expect(texto(w, 'lote-texto')).toBe(
      'B-12 · PRIMER NIVEL · 15 dic 2026 · INHUMACION · Vigencia: 15 dic 2026 – 15 dic 2030 · Propietario: MARTA GOMEZ RUIZ · Contrato C-77'
    );
    expect(hay(w, 'lote-por-cedula')).toBe(false);
    expect(texto(w, 'parque-exhumacion')).toBe('15 ene 2031 · TRASLADO A OSARIO · Con la familia');
    expect(texto(w, 'parque-cremacion')).toBe('16 dic 2026 · Cenizas: OSARIO 4 · Reclamadas por LUIS GOMEZ el 18 dic 2026');
    expect(texto(w, 'parque-responsable')).toBe('LUIS GOMEZ · 3109876543 · HIJO · luis@correo.com');
    expect(hay(w, 'aviso-parque')).toBe(false);
    expect(hay(w, 'parque-no-encontrada')).toBe(false);
  });

  it('solo muestra los bloques y los datos que tienen valor', async () => {
    const soloSede = { ...Object.fromEntries(Object.keys(ORDEN).map((k) => [k, null])), sede: 'PARQUE CEMENTERIO' };
    prospectosApi.ordenParque.mockResolvedValue(RESP({ orden: soloSede, lotes: [], exhumaciones: [], cremaciones: [] }));
    const w = montar();
    await flushPromises();
    expect(w.findAll('[data-testid="parque-orden"] dt').map((d) => d.text())).toEqual(['Sede']);
    expect(hay(w, 'parque-lotes')).toBe(false);
    expect(hay(w, 'parque-exhumaciones')).toBe(false);
    expect(hay(w, 'parque-cremaciones')).toBe(false);
    expect(hay(w, 'parque-responsables')).toBe(true);
  });

  it('las partes vacías de una fila no salen, y sin nombre dice "Sin nombre registrado"', async () => {
    prospectosApi.ordenParque.mockResolvedValue(RESP({
      orden: { ...ORDEN, titular: { nombre: null, telefono: '3001234567' }, ser_querido: null },
      lotes: [{ ...LOTE, acomodacion: null, servicio: null, inicia: null, termina: '2030-12-15', propietario: null }],
      cremaciones: [{ ...CREMACION, destino_cenizas: null, nombres_reclama_cenizas: null }],
      responsables: [{ nombre: null, telefono: '3109876543', parentesco: null, email: null }]
    }));
    const w = montar();
    await flushPromises();
    expect(dato(w, 'titular')).toBe('Sin nombre registrado · 3001234567');
    expect(hay(w, 'parque-ser-querido')).toBe(false);
    expect(texto(w, 'lote-texto')).toBe('B-12 · 15 dic 2026 · Vigencia: — – 15 dic 2030 · Contrato C-77');
    expect(texto(w, 'parque-cremacion')).toBe('16 dic 2026 · Reclamadas el 18 dic 2026');
    expect(texto(w, 'parque-responsable')).toBe('Sin nombre registrado · 3109876543');
  });

  it('el lote vinculado por cédula lleva la marca "por cédula"', async () => {
    prospectosApi.ordenParque.mockResolvedValue(RESP({ lotes: [LOTE, { ...LOTE, vinculo: 'cedula', ubicacion: 'C-3' }] }));
    const w = montar();
    await flushPromises();
    const filas = w.findAll('[data-testid="parque-lote"]');
    expect(filas).toHaveLength(2);
    expect(filas[0].find('[data-testid="lote-por-cedula"]').exists()).toBe(false);
    expect(filas[1].get('[data-testid="lote-por-cedula"]').text()).toBe('por cédula');
    expect(filas[1].get('[data-testid="lote-texto"]').text()).toMatch(/^C-3 · /);
  });

  it('la exhumación de un lote hallado por cédula lleva la marca "por cédula"', async () => {
    prospectosApi.ordenParque.mockResolvedValue(RESP({
      exhumaciones: [
        EXHUMACION,
        { ...EXHUMACION, vinculo: 'cedula', fecha: '2019-06-05', procedimiento: 'EXHUMACION' },
        { vinculo: 'cedula', fecha: null, procedimiento: null, observaciones: null }
      ]
    }));
    const w = montar();
    await flushPromises();
    const filas = w.findAll('[data-testid="parque-exhumacion"]');
    expect(filas).toHaveLength(2);
    expect(filas[0].find('[data-testid="exhumacion-por-cedula"]').exists()).toBe(false);
    expect(filas[0].get('[data-testid="exhumacion-texto"]').text()).toBe('15 ene 2031 · TRASLADO A OSARIO · Con la familia');
    expect(filas[1].get('[data-testid="exhumacion-por-cedula"]').text()).toBe('por cédula');
    expect(filas[1].get('[data-testid="exhumacion-texto"]').text()).toBe('05 jun 2019 · EXHUMACION · Con la familia');
  });

  it('si el ERP no tiene la orden lo dice, con la pista del cero adelante', async () => {
    prospectosApi.ordenParque.mockResolvedValue({ success: true, data: { numero: '024132', encontrada: false, erp_error: null, ...VACIA } });
    const w = montar();
    await flushPromises();
    expect(texto(w, 'parque-no-encontrada')).toBe(
      'El ERP no tiene la orden de parque 024132. Revisa el número: las órdenes de parque llevan el cero adelante.'
    );
    expect(hay(w, 'parque-orden')).toBe(false);
    expect(hay(w, 'aviso-parque')).toBe(false);
  });

  it('con erp_error avisa; Reintentar vuelve a pedir y deja el aviso hasta la respuesta nueva', async () => {
    prospectosApi.ordenParque.mockResolvedValueOnce({ success: true, data: { numero: '024132', encontrada: null, erp_error: ERP_ERROR, ...VACIA } });
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-parque-texto')).toBe(ERP_ERROR);
    expect(hay(w, 'parque-no-encontrada')).toBe(false);

    let responder;
    prospectosApi.ordenParque.mockReturnValueOnce(new Promise((r) => { responder = r; }));
    await w.get('[data-testid="reintentar-parque"]').trigger('click');
    expect(prospectosApi.ordenParque).toHaveBeenCalledTimes(2);
    expect(hay(w, 'aviso-parque')).toBe(true);

    responder(RESP());
    await flushPromises();
    expect(hay(w, 'aviso-parque')).toBe(false);
    expect(dato(w, 'sede')).toBe('PARQUE CEMENTERIO');
  });

  it('si la petición falla avisa que no se pudieron cargar los datos', async () => {
    prospectosApi.ordenParque.mockRejectedValue(new Error('red'));
    const w = montar();
    await flushPromises();
    expect(texto(w, 'aviso-parque-texto')).toBe('No se pudieron cargar los datos de la orden de parque.');
    expect(hay(w, 'parque-cargando')).toBe(false);
  });

  it('otro número u otro cliente vuelve a pedir y borra lo anterior', async () => {
    prospectosApi.ordenParque.mockResolvedValueOnce(RESP());
    const w = montar();
    await flushPromises();
    expect(hay(w, 'parque-orden')).toBe(true);

    prospectosApi.ordenParque.mockReturnValueOnce(new Promise(() => {}));
    await w.setProps({ numero: '024133' });
    expect(prospectosApi.ordenParque).toHaveBeenCalledTimes(2);
    expect(texto(w, 'parque-titulo')).toBe('Orden de parque 024133');
    expect(hay(w, 'parque-orden')).toBe(false);
    expect(hay(w, 'parque-cargando')).toBe(true);

    prospectosApi.ordenParque.mockReturnValueOnce(new Promise(() => {}));
    await w.setProps({ prospId: 901 });
    expect(prospectosApi.ordenParque).toHaveBeenLastCalledWith(901);
  });

  it('una respuesta vieja no pisa la nueva', async () => {
    let viejaResponde;
    prospectosApi.ordenParque.mockReturnValueOnce(new Promise((r) => { viejaResponde = r; }));
    const w = montar();
    prospectosApi.ordenParque.mockResolvedValueOnce(RESP({ orden: { ...ORDEN, sede: 'SEDE NUEVA' } }));
    await w.setProps({ numero: '024133' });
    await flushPromises();
    viejaResponde(RESP({ orden: { ...ORDEN, sede: 'SEDE VIEJA' } }));
    await flushPromises();
    expect(dato(w, 'sede')).toBe('SEDE NUEVA');
  });
});
