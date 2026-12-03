import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/salasApi', () => ({ salasApi: { registrarVisita: vi.fn() } }));
vi.mock('@/api/prospectosApi', () => ({ prospectosApi: { actualizarProductos: vi.fn() } }));
vi.mock('@/api/ventasApi', () => ({ ventasApi: { deProspecto: vi.fn(async () => ({ data: [] })) } }));

import { salasApi } from '@/api/salasApi';
import { useConfigStore } from '@/stores/useConfigStore';
import { useGestionesStore } from '@/stores/useGestionesStore';
import { useToastStore } from '@/stores/useToastStore';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';

const ESTADOS = [
  { estado_id: 3, estado_grupo_id: 1, estado_activo: 1, estado_orden: 3, estado_codigo: 'INTERESADO', estado_nombre: 'Interesado', estado_es_ganado: 0 },
  { estado_id: 6, estado_grupo_id: 1, estado_activo: 1, estado_orden: 6, estado_codigo: 'DESCARTADO', estado_nombre: 'Descartado', estado_es_ganado: 0 },
  { estado_id: 46, estado_grupo_id: 4, estado_activo: 1, estado_orden: 6, estado_codigo: 'DESCARTADO', estado_nombre: 'Descartado', estado_es_ganado: 0 }
];
const RESULTADOS = [
  { resultado_id: 4, resultado_codigo: 'NO_INTERESADO', resultado_grupo_id: 1, resultado_activo: 1, resultado_orden: 4, resultado_nombre: 'No interesado' },
  { resultado_id: 44, resultado_codigo: 'NO_INTERESADO', resultado_grupo_id: 4, resultado_activo: 1, resultado_orden: 4, resultado_nombre: 'No interesado' }
];
const PRENEC = {
  prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, productos: [],
  persona: { persona_nombre: 'Marta', persona_telefono_principal: '3001234567' }
};
const SVC = { ...PRENEC, prosp_id: 901, prosp_area_id: 4, prosp_grupo_id: 4 };

async function abrir(props = {}) {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useConfigStore(pinia).actual = { productos: [], estados: ESTADOS, resultados: RESULTADOS };
  const w = mount(RegistrarGestion, {
    props: { open: false, prospecto: PRENEC, ...props },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  await w.setProps({ open: true });
  return { w, gestiones: useGestionesStore(pinia), toast: useToastStore(pinia) };
}
// Selects sin data-testid: canal (fuera de sala), resultado y estado.
const selects = (w) => w.findAll('select').filter((s) => !s.attributes('data-testid'));
async function descartar(w, resultadoId = '4', estadoId = '6') {
  await selects(w).at(-2).setValue(resultadoId);
  await selects(w).at(-1).setValue(estadoId);
  await flushPromises();
}
async function registrar(w) {
  await w.findAll('button').find((b) => b.text().trim() === 'Registrar').trigger('click');
  await flushPromises();
}
const motivo = (w) => w.find('[data-testid="campo-motivo"]');

describe('RegistrarGestion: motivo de no compra', () => {
  beforeEach(() => vi.clearAllMocks());

  it('aparece al pasar a Descartado en Prenecesidad, con las cinco opciones', async () => {
    const { w } = await abrir();
    expect(motivo(w).exists()).toBe(false);
    await descartar(w);
    expect(motivo(w).findAll('option').map((o) => o.text())).toEqual([
      'Seleccione...', 'Situación económica', 'Traslado de restos a otro cementerio',
      'Compra en el momento de realizar el proceso', 'Problemas familiares', 'Otro'
    ]);
    expect(w.get('label[for="registrar-motivo"]').text()).toContain('Motivo de no compra');
  });

  it('no aparece con otro estado ni en otra área', async () => {
    const { w } = await abrir();
    await descartar(w, '4', '3');
    expect(motivo(w).exists()).toBe(false);
    const otra = (await abrir({ prospecto: SVC })).w;
    await descartar(otra, '44', '46');
    expect(motivo(otra).exists()).toBe(false);
  });

  it('sin motivo avisa y no envía', async () => {
    const { w, gestiones, toast } = await abrir();
    await descartar(w);
    await registrar(w);
    expect(toast.warning).toHaveBeenCalledWith('Escoge el motivo de no compra');
    expect(gestiones.registrar).not.toHaveBeenCalled();
  });

  it('envía el motivo con la gestión', async () => {
    const { w, gestiones } = await abrir();
    gestiones.registrar.mockResolvedValue({ gest_id: 1 });
    await descartar(w);
    await motivo(w).setValue('TRASLADO_RESTOS');
    await registrar(w);
    expect(gestiones.registrar.mock.calls[0][0]).toEqual(expect.objectContaining({
      gest_prosp_id: 900, gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'TRASLADO_RESTOS'
    }));
  });

  it('con «Otro» el comentario es obligatorio y lo indica', async () => {
    const { w, gestiones, toast } = await abrir();
    gestiones.registrar.mockResolvedValue({ gest_id: 1 });
    await descartar(w);
    expect(w.find('[data-testid="aviso-otro"]').exists()).toBe(false);
    await motivo(w).setValue('OTRO');
    expect(w.get('[data-testid="aviso-otro"]').text()).toBe('Escribe el motivo en el comentario');
    await w.get('textarea').setValue('   ');
    await registrar(w);
    expect(toast.warning).toHaveBeenCalledWith('Escribe el motivo en el comentario');
    expect(gestiones.registrar).not.toHaveBeenCalled();
    await w.get('textarea').setValue('Se muda a otra ciudad');
    await registrar(w);
    expect(gestiones.registrar.mock.calls[0][0]).toEqual(expect.objectContaining({
      gest_motivo_no_compra: 'OTRO', gest_comentario: 'Se muda a otra ciudad'
    }));
  });

  it('las demás gestiones no llevan motivo', async () => {
    const { w, gestiones } = await abrir();
    gestiones.registrar.mockResolvedValue({ gest_id: 1 });
    await descartar(w, '4', '3');
    await registrar(w);
    expect(gestiones.registrar.mock.calls[0][0]).not.toHaveProperty('gest_motivo_no_compra');
  });

  it('cambiar de estado borra el motivo elegido', async () => {
    const { w } = await abrir();
    await descartar(w);
    await motivo(w).setValue('PROBLEMAS_FAMILIARES');
    await selects(w).at(-1).setValue('3');
    await selects(w).at(-1).setValue('6');
    expect(motivo(w).element.value).toBe('');
  });

  it('al abrir de nuevo no queda el motivo anterior', async () => {
    const { w } = await abrir();
    await descartar(w);
    await motivo(w).setValue('PROBLEMAS_FAMILIARES');
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    await descartar(w);
    expect(motivo(w).element.value).toBe('');
  });

  it('en sala también lo envía', async () => {
    salasApi.registrarVisita.mockResolvedValue({ data: { gest_id: 2 } });
    const { w } = await abrir({ homenajeSalaId: 55 });
    await descartar(w);
    await motivo(w).setValue('SITUACION_ECONOMICA');
    await registrar(w);
    expect(salasApi.registrarVisita.mock.calls[0][1]).toEqual(expect.objectContaining({
      gest_estado_nuevo_id: 6, gest_motivo_no_compra: 'SITUACION_ECONOMICA'
    }));
  });
});
