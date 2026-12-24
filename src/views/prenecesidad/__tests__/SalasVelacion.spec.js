import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/api/salasApi', () => ({ salasApi: { listar: vi.fn(), atender: vi.fn(), servicios: vi.fn() } }));

import { salasApi } from '@/api/salasApi';
import SalasVelacion from '@/views/prenecesidad/SalasVelacion.vue';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';
import AtenderContratanteModal from '@/components/salas/AtenderContratanteModal.vue';
import GestionesSalaModal from '@/components/salas/GestionesSalaModal.vue';
import { useToastStore } from '@/stores/useToastStore';

const H = (id, extra = {}) => ({
  id, estado: 'ABIERTO', registrado_at: '2026-11-18T09:00:00', sala_nombre: 'Sala 3', sede_nombre: 'Sede Norte',
  nombre_ser_querido: 'Luis Pérez', contrato: 'C-9', contratante_nombre: 'MARTA GOMEZ', contratante_telefono: '3001234567',
  cliente: null, visitas: [], puede_atender: true, ...extra
});
const LISTA = [
  H(55),
  H(56, { cliente: { prosp_id: 900, es_mio: true, duenio_nombre: 'Denis Moreno', estado_nombre: 'Interesado' } }),
  H(57, {
    cliente: { prosp_id: 901, es_mio: false, duenio_nombre: 'Carmen Contreras', estado_nombre: 'Contactado' },
    visitas: [{ asesor_nombre: 'Carmen Contreras', fecha_hora: '2026-11-18T10:40:00' }]
  })
];

function factory() {
  return mount(SalasVelacion, {
    global: {
      plugins: [createTestingPinia({ createSpy: vi.fn })],
      stubs: { teleport: true, RegistrarGestion: true, AtenderContratanteModal: true, GestionesSalaModal: true }
    }
  });
}

const SERVICIO = (extra = {}) => ({ tipo_servicio: null, convenio: null, destino_final: null, observaciones: null, exequias: [], ...extra });
const RESP = (servicios, erpError = null) => ({ success: true, data: { erp_error: erpError, servicios } });
function diferido() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const recargar = (w) => w.findAll('button').find((b) => b.text() === 'Recargar').trigger('click');

describe('SalasVelacion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    salasApi.listar.mockResolvedValue({ success: true, data: LISTA });
    salasApi.servicios.mockResolvedValue(RESP({}));
  });

  it('muestra la etiqueta y el botón que corresponde a cada caso', async () => {
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="etiqueta-55"]').text()).toBe('Sin atender');
    expect(w.find('[data-testid="etiqueta-56"]').text()).toBe('Tu cliente · Interesado');
    expect(w.find('[data-testid="etiqueta-57"]').text()).toBe('Cliente de Carmen Contreras · Contactado');
    expect(w.find('[data-testid="btn-atender-55"]').text()).toBe('Atender contratante');
    expect(w.find('[data-testid="btn-ficha-56"]').text()).toBe('Abrir ficha');
    expect(w.find('[data-testid="btn-visita-57"]').text()).toBe('Registrar visita');
    expect(w.find('[data-testid="homenaje-57"]').text()).toContain('Carmen Contreras');
  });

  it('Ver gestiones aparece en las tarjetas con cliente y no en las Sin atender', async () => {
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="btn-gestiones-55"]').exists()).toBe(false);
    expect(w.find('[data-testid="btn-gestiones-56"]').text()).toBe('Ver gestiones');
    expect(w.find('[data-testid="btn-gestiones-57"]').text()).toBe('Ver gestiones');
    expect(w.find('[data-testid="btn-ficha-56"]').exists()).toBe(true);
    expect(w.find('[data-testid="btn-visita-57"]').exists()).toBe(true);
  });

  it('Ver gestiones abre la ventana con la sala y su etiqueta, y close la cierra sin recargar', async () => {
    const w = factory();
    await flushPromises();
    const modal = w.findComponent(GestionesSalaModal);
    expect(modal.props('open')).toBe(false);
    await w.find('[data-testid="btn-gestiones-57"]').trigger('click');
    expect(modal.props('open')).toBe(true);
    expect(modal.props('homenaje').id).toBe(57);
    expect(modal.props('etiqueta')).toBe('Cliente de Carmen Contreras · Contactado');
    modal.vm.$emit('close');
    await flushPromises();
    expect(modal.props('open')).toBe(false);
    expect(salasApi.listar).toHaveBeenCalledTimes(1);
  });

  it('cuando la ventana pide recargar, se cierra y recarga la lista', async () => {
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-gestiones-57"]').trigger('click');
    w.findComponent(GestionesSalaModal).vm.$emit('recargar');
    await flushPromises();
    expect(w.findComponent(GestionesSalaModal).props('open')).toBe(false);
    expect(salasApi.listar).toHaveBeenCalledTimes(2);
  });

  it('sin puede_atender solo muestra Ver gestiones, y solo donde hay cliente', async () => {
    salasApi.listar.mockResolvedValue({ success: true, data: LISTA.map((h) => ({ ...h, puede_atender: false })) });
    const w = factory();
    await flushPromises();
    expect(w.findAll('[data-testid^="btn-"]').map((b) => b.attributes('data-testid')))
      .toEqual(['btn-gestiones-56', 'btn-gestiones-57']);
  });

  it('estado vacío', async () => {
    salasApi.listar.mockResolvedValue({ success: true, data: [] });
    const w = factory();
    await flushPromises();
    expect(w.text()).toContain('No hay homenajes en curso en las salas');
  });

  it('Abrir ficha navega con el homenaje en la query', async () => {
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-ficha-56"]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 900 }, query: { homenaje: 56 } });
  });

  it('Registrar visita abre el formulario en modo sala con el resumen', async () => {
    salasApi.atender.mockResolvedValue({ success: true, data: {
      prosp_id: 901, prosp_area_id: 1, prosp_grupo_id: 1, es_mio: false, creado: false,
      persona_nombre: 'Marta Gomez', persona_telefono: '3001234567',
      resumen: { duenio_nombre: 'Carmen Contreras', estado_nombre: 'Contactado', prox_gestion_fecha: null, ultima_gestion: null }
    } });
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-visita-57"]').trigger('click');
    await flushPromises();
    expect(salasApi.atender).toHaveBeenCalledWith(57);
    const rg = w.findComponent(RegistrarGestion);
    expect(rg.props('open')).toBe(true);
    expect(rg.props('homenajeSalaId')).toBe(57);
    expect(rg.props('resumenCliente').duenio_nombre).toBe('Carmen Contreras');
    expect(rg.props('prospecto')).toEqual({
      prosp_id: 901, prosp_area_id: 1, prosp_grupo_id: 1,
      persona: { persona_nombre: 'Marta Gomez', persona_telefono_principal: '3001234567' }, productos: []
    });
  });

  async function abrirVisita() {
    salasApi.atender.mockResolvedValue({ success: true, data: {
      prosp_id: 901, prosp_area_id: 1, prosp_grupo_id: 1, es_mio: false, creado: false,
      persona_nombre: 'Marta Gomez', persona_telefono: '3001234567',
      resumen: { duenio_nombre: 'Carmen Contreras', estado_nombre: 'Contactado', prox_gestion_fecha: null, ultima_gestion: null }
    } });
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-visita-57"]').trigger('click');
    await flushPromises();
    return w;
  }

  it('al cancelar la visita recarga la lista para no dejar etiquetas viejas', async () => {
    const w = await abrirVisita();
    const antes = salasApi.listar.mock.calls.length;
    w.findComponent(RegistrarGestion).vm.$emit('close');
    await flushPromises();
    expect(salasApi.listar).toHaveBeenCalledTimes(antes + 1);
    expect(w.findComponent(RegistrarGestion).props('open')).toBe(false);
  });

  it('si el homenaje se cerró mientras tanto, suelta la visita y recarga', async () => {
    const w = await abrirVisita();
    const antes = salasApi.listar.mock.calls.length;
    w.findComponent(RegistrarGestion).vm.$emit('sala-cerrada');
    await flushPromises();
    expect(salasApi.listar).toHaveBeenCalledTimes(antes + 1);
    expect(w.findComponent(RegistrarGestion).props('open')).toBe(false);
  });

  it('Atender contratante abre la ventana y, si el cliente queda propio, navega a la ficha', async () => {
    const w = factory();
    await flushPromises();
    await w.find('[data-testid="btn-atender-55"]').trigger('click');
    const modal = w.findComponent(AtenderContratanteModal);
    expect(modal.props('open')).toBe(true);
    expect(modal.props('homenaje').id).toBe(55);
    modal.vm.$emit('atendido', { prosp_id: 905, es_mio: true });
    await flushPromises();
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 905 }, query: { homenaje: 55 } });
  });

  it('pide los datos del servicio después de la lista y los pone en la tarjeta', async () => {
    salasApi.servicios.mockResolvedValue(RESP({ 55: SERVICIO({ convenio: 'COOMEVA', tipo_servicio: 'PLAN EXEQUIAL' }) }));
    const w = factory();
    await flushPromises();
    expect(salasApi.listar.mock.invocationCallOrder[0]).toBeLessThan(salasApi.servicios.mock.invocationCallOrder[0]);
    const tarjeta = w.find('[data-testid="homenaje-55"]');
    expect(tarjeta.find('[data-testid="datos-servicio"]').exists()).toBe(true);
    expect(tarjeta.text()).toContain('Convenio: COOMEVA');
    expect(tarjeta.text()).toContain('Tipo de servicio: PLAN EXEQUIAL');
    const html = tarjeta.html();
    expect(html.indexOf('Contrato C-9')).toBeLessThan(html.indexOf('datos-servicio'));
    expect(html.indexOf('datos-servicio')).toBeLessThan(html.indexOf('Contratante:'));
    expect(w.find('[data-testid="aviso-servicios"]').exists()).toBe(false);
  });

  it('si la lista falla no pide los datos del servicio', async () => {
    salasApi.listar.mockRejectedValue(new Error('500'));
    factory();
    await flushPromises();
    expect(salasApi.servicios).not.toHaveBeenCalled();
  });

  it('mientras llegan, las tarjetas dicen Cargando datos del servicio…', async () => {
    const pendiente = diferido();
    salasApi.servicios.mockReturnValueOnce(pendiente.promise);
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Cargando datos del servicio…');
    expect(w.find('[data-testid="homenaje-57"]').text()).toContain('Cargando datos del servicio…');
    pendiente.resolve(RESP({ 55: SERVICIO({ convenio: 'COOMEVA' }) }));
    await flushPromises();
    expect(w.text()).not.toContain('Cargando datos del servicio…');
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Convenio: COOMEVA');
  });

  it('al recargar, una tarjeta que ya tenía datos los conserva mientras llegan los nuevos', async () => {
    const pendiente = diferido();
    salasApi.servicios
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ convenio: 'COOMEVA' }) }))
      .mockReturnValueOnce(pendiente.promise);
    const w = factory();
    await flushPromises();
    await recargar(w);
    await flushPromises();
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Convenio: COOMEVA');
    expect(w.find('[data-testid="homenaje-55"]').text()).not.toContain('Cargando datos del servicio…');
    expect(w.find('[data-testid="homenaje-57"]').text()).toContain('Cargando datos del servicio…');
    pendiente.resolve(RESP({}));
    await flushPromises();
  });

  it('una respuesta vieja no pisa a la nueva', async () => {
    const vieja = diferido();
    const nueva = diferido();
    salasApi.servicios.mockReturnValueOnce(vieja.promise).mockReturnValueOnce(nueva.promise);
    const w = factory();
    await flushPromises();
    await recargar(w);
    await flushPromises();
    expect(salasApi.servicios).toHaveBeenCalledTimes(2);
    nueva.resolve(RESP({ 55: SERVICIO({ convenio: 'NUEVO' }) }));
    await flushPromises();
    vieja.resolve(RESP({ 55: SERVICIO({ convenio: 'VIEJO' }) }, 'No se pudieron leer los datos del ERP.'));
    await flushPromises();
    const tarjeta = w.find('[data-testid="homenaje-55"]').text();
    expect(tarjeta).toContain('Convenio: NUEVO');
    expect(tarjeta).not.toContain('VIEJO');
    expect(w.find('[data-testid="aviso-servicios"]').exists()).toBe(false);
  });

  it('con erp_error muestra un solo aviso arriba y Reintentar pide solo los datos del servicio', async () => {
    salasApi.servicios
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ exequias: [
        { origen: 'H360', tipo: 'Exequia', fecha: null, hora: '2:30 PM', lugar: 'Parroquia San José' }
      ] }) }, 'No se pudieron leer los datos del ERP.'))
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ convenio: 'COOMEVA' }) }));
    const w = factory();
    await flushPromises();
    const avisos = w.findAll('[data-testid="aviso-servicios"]');
    expect(avisos).toHaveLength(1);
    expect(avisos[0].attributes('role')).toBe('status');
    expect(avisos[0].text()).toContain('No se pudieron leer los datos del ERP. Las exequias de H360 sí se muestran.');
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Exequia · 2:30 PM · Parroquia San José');
    await w.find('[data-testid="reintentar-servicios"]').trigger('click');
    await flushPromises();
    expect(salasApi.listar).toHaveBeenCalledTimes(1);
    expect(salasApi.servicios).toHaveBeenCalledTimes(2);
    expect(w.find('[data-testid="aviso-servicios"]').exists()).toBe(false);
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Convenio: COOMEVA');
  });

  it('si la petición falla entera muestra su aviso, sin toast, y conserva los datos anteriores', async () => {
    salasApi.servicios
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ convenio: 'COOMEVA' }) }))
      .mockRejectedValueOnce(new Error('Network Error'));
    const w = factory();
    await flushPromises();
    await recargar(w);
    await flushPromises();
    expect(w.find('[data-testid="aviso-servicios"]').text()).toContain('No se pudieron cargar los datos del servicio.');
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Convenio: COOMEVA');
    const toast = useToastStore();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('con el aviso visible, atender, abrir ficha y registrar visita siguen funcionando', async () => {
    salasApi.servicios.mockResolvedValue(RESP({}, 'No se pudieron leer los datos del ERP.'));
    salasApi.atender.mockResolvedValue({ success: true, data: {
      prosp_id: 901, prosp_area_id: 1, prosp_grupo_id: 1, es_mio: false, creado: false,
      persona_nombre: 'Marta Gomez', persona_telefono: '3001234567',
      resumen: { duenio_nombre: 'Carmen Contreras', estado_nombre: 'Contactado', prox_gestion_fecha: null, ultima_gestion: null }
    } });
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="aviso-servicios"]').exists()).toBe(true);
    await w.find('[data-testid="btn-atender-55"]').trigger('click');
    expect(w.findComponent(AtenderContratanteModal).props('open')).toBe(true);
    await w.find('[data-testid="btn-ficha-56"]').trigger('click');
    expect(push).toHaveBeenCalledWith({ name: 'prenec-ficha', params: { id: 900 }, query: { homenaje: 56 } });
    await w.find('[data-testid="btn-visita-57"]').trigger('click');
    await flushPromises();
    expect(w.findComponent(RegistrarGestion).props('open')).toBe(true);
  });
});

const CONTRATANTE = { nombre: 'JUAN RUIZ PEREZ', telefono: '3109876543' };
const texto = (w, testid) => w.find(`[data-testid="${testid}"]`).text().replace(/\s+/g, ' ');

describe('SalasVelacion: ser querido, contratante y solicitante (spec 2026-12-09)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    salasApi.listar.mockResolvedValue({ success: true, data: LISTA });
    salasApi.servicios.mockResolvedValue(RESP({}));
  });

  it('con datos del ERP: ser querido y contratante del ERP, solicitante de H360, en ese orden', async () => {
    salasApi.servicios.mockResolvedValue(RESP({ 55: SERVICIO({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE }) }));
    const w = factory();
    await flushPromises();
    const tarjeta = w.find('[data-testid="homenaje-55"]');
    expect(tarjeta.text()).toContain('PEREZ GOMEZ LUIS');
    expect(tarjeta.text()).not.toContain('Luis Pérez');
    expect(texto(w, 'contratante-55')).toBe('Contratante: JUAN RUIZ PEREZ · 3109876543');
    expect(texto(w, 'solicitante-55')).toBe('Solicitante: MARTA GOMEZ · 3001234567');
    const html = tarjeta.html();
    expect(html.indexOf('datos-servicio')).toBeLessThan(html.indexOf('contratante-55'));
    expect(html.indexOf('contratante-55')).toBeLessThan(html.indexOf('solicitante-55'));
  });

  it('el solicitante del ERP va antes que el contacto de H360 (spec 2026-12-24)', async () => {
    salasApi.servicios.mockResolvedValue(RESP({
      55: SERVICIO({ contratante: CONTRATANTE, solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' } })
    }));
    const w = factory();
    await flushPromises();
    expect(texto(w, 'contratante-55')).toBe('Contratante: JUAN RUIZ PEREZ · 3109876543');
    expect(texto(w, 'solicitante-55')).toBe('Solicitante: LUZ PEREZ · 3205556677');
  });

  it('sin datos del ERP: ser querido de H360 y "Sin datos del ERP"', async () => {
    salasApi.servicios.mockResolvedValue(RESP({ 55: SERVICIO() }, 'No se pudieron leer los datos del ERP.'));
    const w = factory();
    await flushPromises();
    expect(w.find('[data-testid="homenaje-55"]').text()).toContain('Luis Pérez');
    expect(texto(w, 'contratante-55')).toBe('Contratante: Sin datos del ERP');
    expect(texto(w, 'contratante-57')).toBe('Contratante: Sin datos del ERP');
  });

  it('el solicitante sin nombre dice "Sin nombre registrado" y sin teléfono no lo muestra', async () => {
    salasApi.listar.mockResolvedValue({ success: true, data: [H(55, { contratante_nombre: null, contratante_telefono: '' })] });
    const w = factory();
    await flushPromises();
    expect(texto(w, 'solicitante-55')).toBe('Solicitante: Sin nombre registrado');
  });

  it('mientras llegan los datos del ERP: "Cargando…" y Atender deshabilitado; al llegar se habilita', async () => {
    const pendiente = diferido();
    salasApi.servicios.mockReturnValueOnce(pendiente.promise);
    const w = factory();
    await flushPromises();
    expect(texto(w, 'contratante-55')).toBe('Contratante: Cargando…');
    expect(w.find('[data-testid="btn-atender-55"]').attributes('disabled')).toBeDefined();
    pendiente.resolve(RESP({ 55: SERVICIO({ contratante: CONTRATANTE }) }));
    await flushPromises();
    expect(texto(w, 'contratante-55')).toBe('Contratante: JUAN RUIZ PEREZ · 3109876543');
    expect(w.find('[data-testid="btn-atender-55"]').attributes('disabled')).toBeUndefined();
  });

  it('al recargar, el contratante que ya estaba se conserva mientras llegan los nuevos datos', async () => {
    const pendiente = diferido();
    salasApi.servicios
      .mockResolvedValueOnce(RESP({ 55: SERVICIO({ contratante: CONTRATANTE }) }))
      .mockReturnValueOnce(pendiente.promise);
    const w = factory();
    await flushPromises();
    await recargar(w);
    await flushPromises();
    expect(texto(w, 'contratante-55')).toBe('Contratante: JUAN RUIZ PEREZ · 3109876543');
    expect(texto(w, 'contratante-57')).toBe('Contratante: Cargando…');
    pendiente.resolve(RESP({}));
    await flushPromises();
  });

  it('la ventana de atender recibe los datos del ERP de ese homenaje', async () => {
    const servicio = SERVICIO({ contratante: CONTRATANTE });
    salasApi.servicios.mockResolvedValue(RESP({ 55: servicio }));
    const w = factory();
    await flushPromises();
    const modal = w.findComponent(AtenderContratanteModal);
    expect(modal.props('servicio')).toBeNull();
    await w.find('[data-testid="btn-atender-55"]').trigger('click');
    expect(modal.props('servicio')).toEqual(servicio);
  });
});
