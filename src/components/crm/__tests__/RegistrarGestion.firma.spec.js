import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { registrarVisita: vi.fn() } }));
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { actualizarProductos: vi.fn() } }));

import { useConfigStore } from '@/stores/useConfigStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useGestionesStore } from '@/stores/useGestionesStore';
import { useToastStore } from '@/stores/useToastStore';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const AREAS = [{ area_id: 1, area_codigo: 'PRENEC' }, { area_id: 2, area_codigo: 'PREV-EMP' }];
const FirmaStub = { name: 'FirmaCanvasStub', props: ['modelValue'], emits: ['update:modelValue'], template: '<div data-testid="firma-stub" />' };
const prospecto = (areaId, persona = {}) => ({
  prosp_id: 900, prosp_area_id: areaId, prosp_grupo_id: 1,
  persona: { persona_nombre: 'MARTA GOMEZ', persona_telefono_principal: '3001234567', ...persona }, productos: []
});

let pinia;
async function abrir(areaId = 1, extra = {}, { areas = AREAS, persona } = {}) {
  pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).usuario = { usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS', areas_accesibles: areas };
  useConfigStore(pinia).actual = {
    productos: [], estados: [],
    resultados: [{ resultado_id: 3, resultado_grupo_id: 1, resultado_activo: 1, resultado_orden: 1, resultado_nombre: 'Interesado', resultado_requiere_fecha: 0 }]
  };
  const w = mount(RegistrarGestion, {
    props: { open: false, prospecto: prospecto(areaId, persona), ...extra },
    global: { plugins: [pinia], stubs: { teleport: true, FirmaCanvas: FirmaStub } }
  });
  await w.setProps({ open: true });
  return w;
}
const selectCanal = (w) => w.findAll('select')[0];
const firmar = (w, valor = PNG) => w.findComponent({ name: 'FirmaCanvasStub' }).vm.$emit('update:modelValue', valor);
const nombre = (w) => w.find('[data-testid="seccion-firma"] input');
async function registrar(w) {
  await w.findAll('select')[1].setValue('3');
  await w.findAll('button').find((b) => b.text().trim() === 'Registrar').trigger('click');
  await flushPromises();
}

describe('RegistrarGestion: firma del cliente en la visita presencial', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 30, 10, 0, 0)); });
  afterEach(() => { vi.useRealTimers(); });

  it('con Presencial y un cliente de Prenecesidad muestra la constancia y el nombre del cliente', async () => {
    const w = await abrir(1);
    expect(w.find('[data-testid="seccion-firma"]').exists()).toBe(false);
    await selectCanal(w).setValue('presencial');
    expect(w.find('[data-testid="seccion-firma"]').text()).toContain('✍️ Firma del cliente');
    expect(w.find('[data-testid="texto-constancia"]').text()).toBe(
      'Firmo como constancia de que Carmen Contreras de Los Olivos me visitó hoy, 30 de noviembre de 2026. Esta firma se guarda solo como constancia de la visita.'
    );
    expect(w.findComponent({ name: 'FirmaCanvasStub' }).props('modelValue')).toBe('');
    expect(nombre(w).element.value).toBe('Marta Gomez');
  });

  it('no se pide con Llamada, ni en otra área, ni en el modo sala', async () => {
    const w1 = await abrir(1);
    await selectCanal(w1).setValue('llamada');
    expect(w1.find('[data-testid="seccion-firma"]').exists()).toBe(false);
    const w2 = await abrir(2);
    await selectCanal(w2).setValue('presencial');
    expect(w2.find('[data-testid="seccion-firma"]').exists()).toBe(false);
    const w3 = await abrir(1, { homenajeSalaId: 55 });
    expect(w3.find('[data-testid="seccion-firma"]').exists()).toBe(false);
  });

  it('sin firma avisa y no registra', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    await registrar(w);
    expect(useToastStore(pinia).warning).toHaveBeenCalledWith('Falta la firma del cliente');
    expect(useGestionesStore(pinia).registrar).not.toHaveBeenCalled();
  });

  it('sin nombre de quien firma avisa y no registra', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await nombre(w).setValue('  ');
    await registrar(w);
    expect(useToastStore(pinia).warning).toHaveBeenCalledWith('Escribe el nombre de quien firma');
    expect(useGestionesStore(pinia).registrar).not.toHaveBeenCalled();
  });

  it('con firma registra la gestión con la firma y el nombre recortado', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await nombre(w).setValue('  Luis Gómez ');
    await registrar(w);
    expect(useGestionesStore(pinia).registrar).toHaveBeenCalledWith(expect.objectContaining({
      gest_prosp_id: 900, gest_canal: 'presencial', firma: { imagen: PNG, nombre: 'Luis Gómez' }
    }));
  });

  it('si después de firmar cambia a Llamada, no envía la firma', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await selectCanal(w).setValue('llamada');
    await registrar(w);
    const enviada = useGestionesStore(pinia).registrar.mock.calls[0][0];
    expect(enviada.gest_canal).toBe('llamada');
    expect(enviada).not.toHaveProperty('firma');
  });

  it('al volver a abrir la ventana la firma queda vacía y el nombre vuelve al del cliente', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await nombre(w).setValue('Otra persona');
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await selectCanal(w).setValue('presencial');
    expect(w.findComponent({ name: 'FirmaCanvasStub' }).props('modelValue')).toBe('');
    expect(nombre(w).element.value).toBe('Marta Gomez');
  });

  it('al volver a Presencial después de cambiar de canal, la firma vieja ya no está', async () => {
    const w = await abrir(1);
    await selectCanal(w).setValue('presencial');
    firmar(w);
    await nombre(w).setValue('Luis Gómez');
    await selectCanal(w).setValue('llamada');
    await selectCanal(w).setValue('presencial');
    expect(w.findComponent({ name: 'FirmaCanvasStub' }).props('modelValue')).toBe('');
    expect(nombre(w).element.value).toBe('Luis Gómez');
    await registrar(w);
    expect(useToastStore(pinia).warning).toHaveBeenCalledWith('Falta la firma del cliente');
    expect(useGestionesStore(pinia).registrar).not.toHaveBeenCalled();
  });

  it('un cliente de Prenecesidad pide firma aunque su lista de áreas no traiga Prenecesidad', async () => {
    const w = await abrir(1, {}, { areas: [{ area_id: 2, area_codigo: 'PREV-EMP' }] });
    await selectCanal(w).setValue('presencial');
    expect(w.find('[data-testid="seccion-firma"]').exists()).toBe(true);
  });

  it('el nombre por defecto lleva nombre y apellido capitalizados', async () => {
    const w = await abrir(1, {}, { persona: { persona_nombre: 'MARTA', persona_apellido: 'GOMEZ RUIZ' } });
    await selectCanal(w).setValue('presencial');
    expect(nombre(w).element.value).toBe('Marta Gomez Ruiz');
  });

  it('si el cliente no tiene nombre, el nombre de quien firma arranca vacío', async () => {
    const w = await abrir(1, {}, { persona: { persona_nombre: '(sin nombre)', persona_apellido: null } });
    await selectCanal(w).setValue('presencial');
    expect(nombre(w).element.value).toBe('');
  });
});
