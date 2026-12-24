import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { atender: vi.fn() } }));

import { salasApi } from '@/api/salasApi';
import AtenderContratanteModal from '@/components/salas/AtenderContratanteModal.vue';
import { useToastStore } from '@/stores/useToastStore';

const H = (extra = {}) => ({
  id: 55, sala_nombre: 'Sala 3', sede_nombre: 'Sede Norte', nombre_ser_querido: 'Luis Pérez',
  contratante_nombre: 'MARTA GOMEZ', contratante_telefono: '3001234567', ...extra
});
const CONTRATANTE = { nombre: 'JUAN RUIZ PEREZ', telefono: '3109876543' };
const SERVICIO = (extra = {}) => ({ ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE, ...extra });

function factory(homenaje, servicio = null) {
  return mount(AtenderContratanteModal, {
    props: { open: true, homenaje, servicio },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}

async function confirmar(w) {
  await w.findAll('button').find((b) => b.text().trim() === 'Atender').trigger('click');
  await flushPromises();
}

describe('AtenderContratanteModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('con datos completos no pide campos y atiende con un objeto vacío', async () => {
    salasApi.atender.mockResolvedValue({ success: true, data: { prosp_id: 905, es_mio: true } });
    const w = factory(H());
    expect(w.find('[data-testid="campos-contratante"]').exists()).toBe(false);
    expect(w.text()).toContain('MARTA GOMEZ');
    await confirmar(w);
    expect(salasApi.atender).toHaveBeenCalledWith(55, {});
    expect(w.emitted('atendido')[0]).toEqual([{ prosp_id: 905, es_mio: true }]);
  });

  it('sin teléfono pide los datos y no llama hasta completarlos', async () => {
    salasApi.atender.mockResolvedValue({ success: true, data: { prosp_id: 905, es_mio: true } });
    const w = factory(H({ contratante_telefono: '' }));
    expect(w.find('[data-testid="campos-contratante"]').exists()).toBe(true);
    await confirmar(w);
    expect(salasApi.atender).not.toHaveBeenCalled();
    const [, telefono] = w.findAll('[data-testid="campos-contratante"] input');
    await telefono.setValue('312 555 0101');
    await confirmar(w);
    expect(salasApi.atender).toHaveBeenCalledWith(55, { nombre: 'MARTA GOMEZ', telefono: '312 555 0101', origen: 'H360' });
  });

  it('si el backend responde TELEFONO_REQUERIDO muestra los campos', async () => {
    salasApi.atender.mockRejectedValue({ response: { data: { error: 'TELEFONO_REQUERIDO', message: 'Escribe un teléfono válido del contratante' } } });
    const w = factory(H());
    await confirmar(w);
    expect(w.find('[data-testid="campos-contratante"]').exists()).toBe(true);
    expect(w.emitted('atendido')).toBeUndefined();
  });

  it('si el homenaje ya finalizó emite cerrado', async () => {
    salasApi.atender.mockRejectedValue({ response: { data: { error: 'HOMENAJE_CERRADO', message: 'Este homenaje ya finalizó' } } });
    const w = factory(H());
    await confirmar(w);
    expect(w.emitted('cerrado')).toHaveLength(1);
  });

  it('si el ERP contestó distinto de lo que mostraba la pantalla (PERSONA_CAMBIO) avisa y emite cerrado', async () => {
    salasApi.atender.mockRejectedValue({ response: { data: { error: 'PERSONA_CAMBIO', message: 'Cambió la persona a atender; vuelve a abrir la sala' } } });
    const w = factory(H());
    await confirmar(w);
    expect(useToastStore().warning).toHaveBeenCalledWith('Cambió la persona a atender; vuelve a abrir la sala');
    expect(w.emitted('cerrado')).toHaveLength(1);
  });

  it('con contratante en el ERP lo muestra como Contratante, con el ser querido del ERP y sin nota', async () => {
    const w = factory(H(), SERVICIO());
    const persona = w.find('[data-testid="persona-a-atender"]');
    expect(persona.text()).toContain('Contratante');
    expect(persona.text()).toContain('JUAN RUIZ PEREZ');
    expect(persona.text()).toContain('3109876543');
    expect(w.text()).not.toContain('MARTA GOMEZ');
    expect(w.text()).toContain('Homenaje de PEREZ GOMEZ LUIS');
    expect(w.find('[data-testid="nota-solicitante"]').exists()).toBe(false);
    expect(w.find('[data-testid="campos-contratante"]').exists()).toBe(false);
  });

  it('sin contratante en el ERP muestra al solicitante con la nota', async () => {
    const w = factory(H(), SERVICIO({ contratante: null }));
    const persona = w.find('[data-testid="persona-a-atender"]');
    expect(persona.text()).toContain('Solicitante');
    expect(persona.text()).toContain('MARTA GOMEZ');
    expect(w.find('[data-testid="nota-solicitante"]').text()).toBe('Sin contratante en el ERP: se atiende al solicitante.');
  });

  it('sin contratante y con solicitante del ERP: lo muestra como Solicitante, con la nota (spec 2026-12-24)', async () => {
    const w = factory(H(), SERVICIO({ contratante: null, solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' } }));
    const persona = w.find('[data-testid="persona-a-atender"]');
    expect(persona.text()).toContain('Solicitante');
    expect(persona.text()).toContain('LUZ PEREZ');
    expect(persona.text()).toContain('3205556677');
    expect(w.text()).not.toContain('MARTA GOMEZ');
    expect(w.find('[data-testid="nota-solicitante"]').text()).toBe('Sin contratante en el ERP: se atiende al solicitante.');
  });

  it('solicitante del ERP sin teléfono: pide los datos del solicitante y manda el origen ERP_SOLICITANTE', async () => {
    salasApi.atender.mockResolvedValue({ success: true, data: { prosp_id: 905, es_mio: true } });
    const w = factory(H(), SERVICIO({ contratante: null, solicitante: { nombre: 'LUZ PEREZ', telefono: null } }));
    const campos = w.find('[data-testid="campos-contratante"]');
    expect(campos.text()).toContain('Completa los datos del solicitante para crear el cliente.');
    const [nombre, telefono] = w.findAll('[data-testid="campos-contratante"] input');
    expect(nombre.element.value).toBe('LUZ PEREZ');
    expect(telefono.element.value).toBe('');
    await telefono.setValue('312 555 0101');
    await confirmar(w);
    expect(salasApi.atender).toHaveBeenCalledWith(55, { nombre: 'LUZ PEREZ', telefono: '312 555 0101', origen: 'ERP_SOLICITANTE' });
  });

  it('contratante del ERP sin teléfono: pide los datos con su nombre, sin el teléfono del solicitante', async () => {
    salasApi.atender.mockResolvedValue({ success: true, data: { prosp_id: 905, es_mio: true } });
    const w = factory(H(), SERVICIO({ contratante: { nombre: 'JUAN RUIZ PEREZ', telefono: null } }));
    const campos = w.find('[data-testid="campos-contratante"]');
    expect(campos.exists()).toBe(true);
    expect(campos.text()).toContain('Completa los datos del contratante para crear el cliente.');
    expect(campos.text()).toContain('Nombre del contratante');
    const [nombre, telefono] = w.findAll('[data-testid="campos-contratante"] input');
    expect(nombre.element.value).toBe('JUAN RUIZ PEREZ');
    expect(telefono.element.value).toBe('');
    await telefono.setValue('312 555 0101');
    await confirmar(w);
    expect(salasApi.atender).toHaveBeenCalledWith(55, { nombre: 'JUAN RUIZ PEREZ', telefono: '312 555 0101', origen: 'ERP' });
  });

  it('al pedir los datos del solicitante, los textos dicen solicitante', async () => {
    const w = factory(H({ contratante_telefono: '' }));
    const campos = w.find('[data-testid="campos-contratante"]');
    expect(campos.text()).toContain('Completa los datos del solicitante para crear el cliente.');
    expect(campos.text()).toContain('Nombre del solicitante');
    await confirmar(w);
    expect(salasApi.atender).not.toHaveBeenCalled();
    expect(useToastStore().warning).toHaveBeenCalledWith('Escribe el nombre y el teléfono del solicitante');
  });
});
