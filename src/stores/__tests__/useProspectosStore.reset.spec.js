import { describe, it, expect, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useProspectosStore } from '@/stores/useProspectosStore';

describe('useProspectosStore.reset', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('deja el panel del día como al empezar, con contratos_mes en 0', () => {
    const store = useProspectosStore();
    const inicial = JSON.parse(JSON.stringify(store.panelDia));
    store.panelDia = { urgentes: [{ prosp_id: 1 }], hoy: [], nuevos: [], completados_hoy: [], contratos_mes: 7, fecha: '2026-12-14' };
    store.reset();
    expect(store.panelDia).toEqual(inicial);
    expect(store.panelDia.contratos_mes).toBe(0);
  });
});
