import { mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DatosServicio from '@/components/salas/DatosServicio.vue';

const VACIO = { tipo_servicio: null, convenio: null, destino_final: null, observaciones: null, exequias: [] };
const COMPLETO = {
  tipo_servicio: 'PLAN EXEQUIAL',
  convenio: 'COOMEVA',
  destino_final: { tipo: 'Inhumación', lugar: 'JARDINES LOS OLIVOS' },
  observaciones: 'Llegan a las 3',
  exequias: [{ origen: 'H360', tipo: 'Exequia', fecha: '2026-11-30', hora: '2:30 PM', lugar: 'Parroquia San José' }]
};
const EXQ = (extra = {}) => ({ origen: 'H360', tipo: 'Exequia', fecha: '2026-11-30', hora: '2:30 PM', lugar: 'Parroquia San José', ...extra });
const montar = (props) => mount(DatosServicio, { props });
const texto = (w, id) => w.find(`[data-testid="${id}"]`).text();

describe('DatosServicio', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 30, 10, 0, 0)); });
  afterEach(() => { vi.useRealTimers(); });

  it('muestra cada dato con su etiqueta', () => {
    const w = montar({ servicio: COMPLETO });
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: COOMEVA');
    expect(texto(w, 'servicio-tipo')).toBe('Tipo de servicio: PLAN EXEQUIAL');
    expect(texto(w, 'servicio-exequias')).toBe('Exequias: Exequia · hoy · 2:30 PM · Parroquia San José');
    expect(texto(w, 'servicio-destino')).toBe('Destino final: Inhumación — JARDINES LOS OLIVOS');
    expect(texto(w, 'servicio-observaciones')).toContain('Observaciones: Llegan a las 3');
  });

  it('oculta las filas sin dato', () => {
    const w = montar({ servicio: { ...VACIO, convenio: 'COOMEVA' } });
    expect(w.find('[data-testid="servicio-convenio"]').exists()).toBe(true);
    for (const id of ['servicio-tipo', 'servicio-exequias', 'servicio-destino', 'servicio-observaciones']) {
      expect(w.find(`[data-testid="${id}"]`).exists()).toBe(false);
    }
    expect(w.text()).not.toContain('Sin datos del servicio');
  });

  it('un servicio sin ningún dato dice Sin datos del servicio', () => {
    const w = montar({ servicio: VACIO });
    expect(texto(w, 'datos-servicio')).toBe('Sin datos del servicio');
  });

  it('sin servicio y sin cargar no muestra nada', () => {
    const w = montar({ servicio: null });
    expect(w.text()).toBe('');
    expect(w.find('[data-testid="datos-servicio"]').exists()).toBe(false);
  });

  it('cargando y sin servicio dice Cargando datos del servicio…', () => {
    const w = montar({ servicio: null, cargando: true });
    expect(texto(w, 'servicio-cargando')).toBe('Cargando datos del servicio…');
  });

  it('cargando con datos anteriores sigue mostrando los datos', () => {
    const w = montar({ servicio: COMPLETO, cargando: true });
    expect(w.find('[data-testid="servicio-cargando"]').exists()).toBe(false);
    expect(texto(w, 'servicio-convenio')).toBe('Convenio: COOMEVA');
  });

  it('la fecha dice hoy, mañana o la fecha corta', () => {
    const w = montar({ servicio: { ...VACIO, exequias: [
      EXQ({ fecha: '2026-11-30' }), EXQ({ fecha: '2026-12-01' }), EXQ({ fecha: '2026-12-04' })
    ] } });
    const lineas = w.findAll('[data-testid="servicio-exequias"] li').map((li) => li.text());
    expect(lineas).toEqual([
      'Exequia · hoy · 2:30 PM · Parroquia San José',
      'Exequia · mañana · 2:30 PM · Parroquia San José',
      'Exequia · vie. 4 dic · 2:30 PM · Parroquia San José'
    ]);
  });

  it('marca (ERP) las exequias que vienen del ERP y omite las partes vacías', () => {
    const w = montar({ servicio: { ...VACIO, exequias: [
      EXQ({ origen: 'ERP', fecha: null, hora: '', lugar: 'PARROQUIA SAN JOSE' })
    ] } });
    expect(w.find('[data-testid="servicio-exequias"] li').text()).toBe('Exequia · PARROQUIA SAN JOSE (ERP)');
  });

  it('el destino con una sola parte muestra la que haya', () => {
    expect(texto(montar({ servicio: { ...VACIO, destino_final: { tipo: 'Cremación', lugar: null } } }), 'servicio-destino'))
      .toBe('Destino final: Cremación');
    expect(texto(montar({ servicio: { ...VACIO, destino_final: { tipo: null, lugar: 'JARDINES DE PAMPLONA' } } }), 'servicio-destino'))
      .toBe('Destino final: JARDINES DE PAMPLONA');
  });

  it('las observaciones largas se recortan y Ver más / Ver menos cambia aria-expanded', async () => {
    const w = montar({ servicio: { ...VACIO, observaciones: 'x'.repeat(161) } });
    const parrafo = () => w.find('[data-testid="servicio-observaciones"] p');
    const boton = () => w.find('[data-testid="ver-mas"]');
    expect(parrafo().classes()).toContain('line-clamp-3');
    expect(parrafo().classes()).toContain('whitespace-pre-line');
    expect(boton().text()).toBe('Ver más');
    expect(boton().attributes('aria-expanded')).toBe('false');
    await boton().trigger('click');
    expect(boton().text()).toBe('Ver menos');
    expect(boton().attributes('aria-expanded')).toBe('true');
    expect(parrafo().classes()).not.toContain('line-clamp-3');
  });

  it('más de 3 líneas también cuenta como largo', () => {
    const w = montar({ servicio: { ...VACIO, observaciones: 'a\nb\nc\nd' } });
    expect(w.find('[data-testid="ver-mas"]').exists()).toBe(true);
  });

  it('un texto corto no lleva Ver más ni recorte', () => {
    const w = montar({ servicio: { ...VACIO, observaciones: 'x'.repeat(160) } });
    expect(w.find('[data-testid="ver-mas"]').exists()).toBe(false);
    expect(w.find('[data-testid="servicio-observaciones"] p').classes()).not.toContain('line-clamp-3');
  });
});
