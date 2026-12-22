import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/components/reportes/ReporteNuevos.vue', () => ({
  default: { name: 'ReporteNuevos', props: ['desde', 'hasta'], template: '<div data-testid="rep-nuevos">{{ desde }}|{{ hasta }}</div>' }
}));
vi.mock('@/components/reportes/ReporteDescartados.vue', () => ({
  default: { name: 'ReporteDescartados', props: ['desde', 'hasta'], template: '<div data-testid="rep-descartados">{{ desde }}|{{ hasta }}</div>' }
}));
vi.mock('@/components/reportes/ReporteSalas.vue', () => ({
  default: { name: 'ReporteSalas', props: ['desde', 'hasta'], template: '<div data-testid="rep-salas">{{ desde }}|{{ hasta }}</div>' }
}));
vi.mock('@/components/reportes/ReporteVentas.vue', () => ({
  default: {
    name: 'ReporteVentas',
    props: { desde: String, hasta: String, propias: Boolean },
    template: '<div data-testid="rep-ventas" :data-propias="String(propias)">{{ desde }}|{{ hasta }}</div>'
  }
}));

import ReportesPrenec from '@/views/prenecesidad/ReportesPrenec.vue';
import { createTestingPinia } from '@pinia/testing';
import { useAuthStore } from '@/stores/useAuthStore';

const hay = (w, id) => w.find(`[data-testid="${id}"]`).exists();

// Monta la pantalla con la sesión de un rol; por omisión, un supervisor (como hasta ahora).
function montar(rol = 'SUPERVISOR') {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useAuthStore(pinia).rolCodigo = rol;
  return mount(ReportesPrenec, { global: { plugins: [pinia] } });
}

describe('ReportesPrenec', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0)); // 9 de diciembre de 2026, hora local
  });
  afterEach(() => vi.useRealTimers());

  it('arranca en hoy con la pestaña de clientes nuevos', () => {
    const w = montar();
    expect(w.find('h1').text()).toBe('Reportes de Prenecesidad');
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe('2026-12-09|2026-12-09');
    expect(hay(w, 'rep-descartados')).toBe(false);
    expect(w.find('[data-testid="tab-nuevos"]').attributes('aria-selected')).toBe('true');
  });

  it('la pestaña Descartados monta solo los descartados, con el mismo rango', async () => {
    const w = montar();
    await w.find('[data-testid="tab-descartados"]').trigger('click');
    expect(hay(w, 'rep-nuevos')).toBe(false);
    expect(w.find('[data-testid="rep-descartados"]').text()).toBe('2026-12-09|2026-12-09');
  });

  it.each([['preset-7', '2026-12-03'], ['preset-30', '2026-11-10'], ['preset-hoy', '2026-12-09']])('%s pone Desde en %s y Hasta en hoy', async (preset, desde) => {
    const w = montar();
    await w.find(`[data-testid="${preset}"]`).trigger('click');
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe(`${desde}|2026-12-09`);
  });

  it('con Desde mayor que Hasta avisa y no monta ningún reporte', async () => {
    const w = montar();
    await w.find('[data-testid="rango-desde"] input').setValue('2026-12-10');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('La fecha Desde no puede ser mayor que Hasta');
    expect(hay(w, 'rep-nuevos')).toBe(false);
    await w.find('[data-testid="rango-hasta"] input').setValue('2026-12-11');
    await nextTick();
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe('2026-12-10|2026-12-11');
  });

  it('con un rango de 367 días avisa del límite y no monta ningún reporte', async () => {
    const w = montar();
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-08');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('El rango no puede pasar de 366 días');
    expect(hay(w, 'rep-nuevos')).toBe(false);
  });

  it('con un rango de exactamente 366 días no avisa y monta el reporte', async () => {
    const w = montar();
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-09');
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe('2025-12-09|2026-12-09');
  });

  it('con una fecha vacía pide escoger las dos y no monta ningún reporte', async () => {
    const w = montar();
    await w.find('[data-testid="rango-hasta"] input').setValue('');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('Escoge las fechas Desde y Hasta');
    expect(hay(w, 'rep-nuevos')).toBe(false);
  });

  it('la pestaña Salas de velación monta solo ese reporte, con el mismo rango', async () => {
    const w = montar();
    expect(w.find('[data-testid="tab-salas"]').text()).toBe('Salas de velación');
    await w.find('[data-testid="tab-salas"]').trigger('click');
    expect(hay(w, 'rep-nuevos')).toBe(false);
    expect(hay(w, 'rep-descartados')).toBe(false);
    expect(w.find('[data-testid="rep-salas"]').text()).toBe('2026-12-09|2026-12-09');
    expect(w.find('[data-testid="tab-salas"]').attributes('aria-selected')).toBe('true');
  });

  it('en Salas de velación un rango de 93 días avisa y no monta el reporte; uno de 92 sí', async () => {
    const w = montar();
    await w.find('[data-testid="tab-salas"]').trigger('click');
    await w.find('[data-testid="rango-desde"] input').setValue('2026-09-08');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('En Salas de velación el rango no puede pasar de 92 días');
    expect(hay(w, 'rep-salas')).toBe(false);
    await w.find('[data-testid="rango-desde"] input').setValue('2026-09-09');
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-salas"]').text()).toBe('2026-09-09|2026-12-09');
  });

  it('el mismo rango de 93 días sirve en Clientes nuevos', async () => {
    const w = montar();
    await w.find('[data-testid="rango-desde"] input').setValue('2026-09-08');
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-nuevos"]').text()).toBe('2026-09-08|2026-12-09');
  });

  it('la pestaña Ventas va después de Salas de velación y monta solo ese reporte, con el mismo rango', async () => {
    const w = montar();
    expect(w.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Clientes nuevos', 'Descartados', 'Salas de velación', 'Ventas']);
    await w.find('[data-testid="tab-ventas"]').trigger('click');
    expect(hay(w, 'rep-nuevos')).toBe(false);
    expect(hay(w, 'rep-descartados')).toBe(false);
    expect(hay(w, 'rep-salas')).toBe(false);
    expect(w.find('[data-testid="rep-ventas"]').text()).toBe('2026-12-09|2026-12-09');
    expect(w.find('[data-testid="tab-ventas"]').attributes('aria-selected')).toBe('true');
  });

  it('en Ventas el rango llega hasta 366 días, no 92', async () => {
    const w = montar();
    await w.find('[data-testid="tab-ventas"]').trigger('click');
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-09');
    expect(hay(w, 'rango-aviso')).toBe(false);
    expect(w.find('[data-testid="rep-ventas"]').text()).toBe('2025-12-09|2026-12-09');
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-08');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('El rango no puede pasar de 366 días');
    expect(hay(w, 'rep-ventas')).toBe(false);
  });
});

describe('ReportesPrenec · asesor (spec 2026-12-22)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('el asesor ve "Mis ventas", sin pestañas, con sus ventas', () => {
    const w = montar('ASESOR');
    expect(w.find('h1').text()).toBe('Mis ventas');
    expect(w.findAll('[role="tab"]')).toHaveLength(0);
    expect(hay(w, 'rep-nuevos')).toBe(false);
    expect(w.find('[data-testid="rep-ventas"]').text()).toBe('2026-12-09|2026-12-09');
    expect(w.find('[data-testid="rep-ventas"]').attributes('data-propias')).toBe('true');
  });

  it('el asesor cambia el rango con los atajos y su rango llega hasta 366 días', async () => {
    const w = montar('ASESOR');
    await w.find('[data-testid="preset-7"]').trigger('click');
    expect(w.find('[data-testid="rep-ventas"]').text()).toBe('2026-12-03|2026-12-09');
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-09');
    expect(hay(w, 'rango-aviso')).toBe(false);
    await w.find('[data-testid="rango-desde"] input').setValue('2025-12-08');
    expect(w.find('[data-testid="rango-aviso"]').text()).toBe('El rango no puede pasar de 366 días');
    expect(hay(w, 'rep-ventas')).toBe(false);
  });

  it.each(['SUPERVISOR', 'ADMIN_AREA'])('%s ve el título de siempre, las cuatro pestañas y Ventas sin propias', async (rol) => {
    const w = montar(rol);
    expect(w.find('h1').text()).toBe('Reportes de Prenecesidad');
    expect(w.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Clientes nuevos', 'Descartados', 'Salas de velación', 'Ventas']);
    await w.find('[data-testid="tab-ventas"]').trigger('click');
    expect(w.find('[data-testid="rep-ventas"]').attributes('data-propias')).toBe('false');
  });
});
