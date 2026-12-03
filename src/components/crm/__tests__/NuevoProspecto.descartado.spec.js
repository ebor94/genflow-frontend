import { mount, flushPromises } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/personasApi', () => ({ personasApi: { buscar: vi.fn(), create: vi.fn() } }));

import { personasApi } from '@/api/personasApi';
import { useConfigStore } from '@/stores/useConfigStore';
import NuevoProspecto from '@/components/crm/NuevoProspecto.vue';

const ESTADOS = [
  { estado_id: 1, estado_grupo_id: 1, estado_activo: 1, estado_orden: 1, estado_codigo: 'NUEVO', estado_nombre: 'Nuevo', estado_es_ganado: 0 },
  { estado_id: 6, estado_grupo_id: 1, estado_activo: 1, estado_orden: 6, estado_codigo: 'DESCARTADO', estado_nombre: 'Descartado', estado_es_ganado: 0 },
  { estado_id: 41, estado_grupo_id: 4, estado_activo: 1, estado_orden: 1, estado_codigo: 'NUEVO', estado_nombre: 'Nuevo', estado_es_ganado: 0 },
  { estado_id: 46, estado_grupo_id: 4, estado_activo: 1, estado_orden: 6, estado_codigo: 'DESCARTADO', estado_nombre: 'Descartado', estado_es_ganado: 0 }
];

async function enPaso2(areaId, grupoId) {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useConfigStore(pinia).actual = { productos: [], fuentes: [], puntos: [], estados: ESTADOS };
  personasApi.buscar.mockRejectedValue({ response: { status: 404 } });
  const w = mount(NuevoProspecto, {
    props: { open: false, areaId, grupoId },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  await w.setProps({ open: true });
  await w.find('input').setValue('3001234567');
  await w.findAll('button').find((b) => b.text().trim() === 'Validar teléfono').trigger('click');
  await flushPromises();
  return w;
}
// Opciones del select que acompaña a la etiqueta "Estado inicial".
const estadosIniciales = (w) => [...w.findAll('label').find((l) => l.text().includes('Estado inicial'))
  .element.parentElement.querySelectorAll('select option')].map((o) => o.textContent.trim());

describe('NuevoProspecto: estado inicial Descartado', () => {
  beforeEach(() => vi.clearAllMocks());

  it('en Prenecesidad no se ofrece: se descarta con una gestión', async () => {
    const w = await enPaso2(1, 1);
    expect(estadosIniciales(w)).toContain('Nuevo');
    expect(estadosIniciales(w)).not.toContain('Descartado');
  });

  it('en otra área sigue disponible', async () => {
    const w = await enPaso2(4, 4);
    expect(estadosIniciales(w)).toContain('Descartado');
  });
});
