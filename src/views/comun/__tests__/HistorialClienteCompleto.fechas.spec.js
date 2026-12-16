import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { personaId: '5' } }),
  useRouter: () => ({ back: vi.fn(), push: vi.fn() })
}));
vi.mock('@/api/personasApi', () => ({ personasApi: { historialCompleto: vi.fn() } }));

import { personasApi } from '@/api/personasApi';
import { fmtFechaHora } from '@/utils/format';
import HistorialClienteCompleto from '@/views/comun/HistorialClienteCompleto.vue';

const ASESOR = { usr_nombre: 'Carmen', usr_apellido: 'Contreras' };
const DATOS = {
  persona: { persona_nombre: 'Ana', persona_apellido: 'Ruiz', persona_telefono_principal: '3001234567' },
  prospectos: [],
  gestiones: [
    { gest_id: 2, gest_fecha_hora: '2026-12-14T15:30:00', gest_canal: 'llamada', asesor: ASESOR },
    { gest_id: 1, gest_fecha_hora: '2026-11-18T10:40:00', gest_canal: 'whatsapp', asesor: ASESOR }
  ],
  total_prospectos: 0,
  total_gestiones: 2,
  areas_con_actividad: []
};

enableAutoUnmount(afterEach);

describe('HistorialClienteCompleto — fecha de cada gestión', () => {
  it('muestra la fecha y la hora de cada gestión, sin title y sin "hace"', async () => {
    personasApi.historialCompleto.mockResolvedValue({ success: true, data: DATOS });
    const w = mount(HistorialClienteCompleto, { global: { plugins: [createTestingPinia({ createSpy: vi.fn })] } });
    await flushPromises();

    expect(personasApi.historialCompleto).toHaveBeenCalledWith(5);
    const fechas = w.findAll('[data-testid="fecha-gestion"]');
    expect(fechas.map((e) => e.text())).toEqual([fmtFechaHora('2026-12-14T15:30:00'), fmtFechaHora('2026-11-18T10:40:00')]);
    expect(fechas[0].text()).toContain('15:30');
    expect(fechas.every((e) => e.attributes('title') === undefined)).toBe(true);
    expect(w.text()).not.toContain('hace ');
  });
});
