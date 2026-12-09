import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { nextTick } from 'vue';
import { describe, it, expect, vi } from 'vitest';

vi.mock('vue-router', () => ({
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ name: 'prenec-panel' })
}));

import { useAuthStore } from '@/stores/useAuthStore';
import AppSidebar from '@/components/layout/AppSidebar.vue';

async function etiquetas(rol) {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  const auth = useAuthStore(pinia);
  auth.rolCodigo = rol;
  auth.areaActual = { area_codigo: 'PRENEC' };
  auth.areasAccesibles = [{ area_codigo: 'PRENEC', area_nombre: 'Prenecesidad' }];
  auth.rutaInicio = vi.fn(() => ({ name: 'inicio' }));
  const w = mount(AppSidebar, { global: { plugins: [pinia] } });
  await nextTick();
  return w.findAll('a').map((a) => a.text().trim());
}

describe('AppSidebar · Reportes de Prenecesidad', () => {
  it.each(['ADMIN_AREA', 'SUPERVISOR', 'GERENTE_GENERAL', 'DIRECTOR_COMERCIAL', 'SUPER_ADMIN'])('%s ve Reportes justo después de Panel supervisor', async (rol) => {
    const e = await etiquetas(rol);
    const i = e.findIndex((t) => t.includes('Panel supervisor'));
    expect(i).toBeGreaterThan(-1);
    expect(e[i + 1]).toContain('Reportes');
    expect(e[i + 1]).toContain('📋');
  });

  it('un asesor no ve Reportes', async () => {
    const e = await etiquetas('ASESOR');
    expect(e.some((t) => t.includes('Reportes'))).toBe(false);
  });
});
