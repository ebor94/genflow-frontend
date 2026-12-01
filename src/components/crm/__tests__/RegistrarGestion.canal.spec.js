import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { registrarVisita: vi.fn() } }));
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { actualizarProductos: vi.fn() } }));

import { useConfigStore } from '@/stores/useConfigStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useGestionesStore } from '@/stores/useGestionesStore';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';

const AREAS = [{ area_id: 1, area_codigo: 'PRENEC' }, { area_id: 2, area_codigo: 'PREV-EMP' }];
const prospecto = (areaId) => ({
  prosp_id: 900, prosp_area_id: areaId, prosp_grupo_id: 1,
  persona: { persona_nombre: 'Marta', persona_telefono_principal: '3001234567' }, productos: []
});

let pinia;
async function abrir(areaId, { areas = AREAS, resumenCliente = null } = {}) {
  pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).usuario = { areas_accesibles: areas };
  useConfigStore(pinia).actual = {
    productos: [], estados: [],
    resultados: [{ resultado_id: 3, resultado_grupo_id: 1, resultado_activo: 1, resultado_orden: 1, resultado_nombre: 'Interesado', resultado_requiere_fecha: 0 }]
  };
  const w = mount(RegistrarGestion, {
    props: { open: false, prospecto: prospecto(areaId), resumenCliente },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  await w.setProps({ open: true });
  return w;
}
const selectCanal = (w) => w.findAll('select')[0];
const canales = (w) => selectCanal(w).findAll('option')
  .filter((o) => o.attributes('value') !== '')
  .map((o) => o.text());

describe('RegistrarGestion: canal WhatsApp', () => {
  beforeEach(() => vi.clearAllMocks());

  it('en Prenecesidad ofrece Llamada, WhatsApp, Presencial y Correo, en ese orden', async () => {
    const w = await abrir(1);
    expect(canales(w)).toEqual(['📞 Llamada', '💬 WhatsApp', '🤝 Presencial', '✉️ Correo']);
  });

  it('en otra área también ofrece Llamada, WhatsApp, Presencial y Correo, en ese orden', async () => {
    const w = await abrir(2);
    expect(canales(w)).toEqual(['📞 Llamada', '💬 WhatsApp', '🤝 Presencial', '✉️ Correo']);
  });

  it('si el área del prospecto no está en las del usuario (p. ej. un SUPER_ADMIN), también ofrece WhatsApp', async () => {
    const w = await abrir(1, { areas: [{ area_id: 2, area_codigo: 'PREV-EMP' }] });
    expect(canales(w)).toContain('💬 WhatsApp');
  });

  it('el canal por defecto sigue siendo Llamada', async () => {
    const w = await abrir(1);
    expect(selectCanal(w).element.value).toBe('llamada');
  });

  it('con WhatsApp no pide duración y envía gest_canal whatsapp', async () => {
    const w = await abrir(1);
    expect(w.text()).toContain('Duración (segundos)');
    await selectCanal(w).setValue('whatsapp');
    expect(w.text()).not.toContain('Duración (segundos)');
    await w.findAll('select')[1].setValue('3');
    await w.findAll('button').find((b) => b.text().trim() === 'Registrar').trigger('click');
    await flushPromises();
    expect(useGestionesStore(pinia).registrar).toHaveBeenCalledWith(expect.objectContaining({
      gest_prosp_id: 900, gest_canal: 'whatsapp', gest_duracion_seg: null
    }));
  });

  it('con WhatsApp en otra área envía gest_canal whatsapp y no pide firma', async () => {
    const w = await abrir(2);
    await selectCanal(w).setValue('whatsapp');
    expect(w.find('[data-testid="seccion-firma"]').exists()).toBe(false);
    await w.findAll('select')[1].setValue('3');
    await w.findAll('button').find((b) => b.text().trim() === 'Registrar').trigger('click');
    await flushPromises();
    const registrar = useGestionesStore(pinia).registrar;
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({
      gest_prosp_id: 900, gest_canal: 'whatsapp', gest_duracion_seg: null
    }));
    expect(registrar.mock.calls[0][0]).not.toHaveProperty('firma');
  });

  it('la última gestión por WhatsApp de otro asesor se lee como 💬 WhatsApp', async () => {
    const w = await abrir(1, { resumenCliente: {
      duenio_nombre: 'Carmen Contreras', estado_nombre: 'Contactado', prox_gestion_fecha: null,
      ultima_gestion: { fecha_hora: '2026-11-30T10:00:00', canal: 'whatsapp', resultado_nombre: 'Interesado' }
    } });
    expect(w.text()).toContain('💬 WhatsApp');
  });
});
