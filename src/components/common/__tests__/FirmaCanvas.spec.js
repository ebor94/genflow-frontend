import { mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import FirmaCanvas from '@/components/common/FirmaCanvas.vue';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const original = {
  getContext: HTMLCanvasElement.prototype.getContext,
  toDataURL: HTMLCanvasElement.prototype.toDataURL
};
let ctx;

beforeEach(() => {
  ctx = { fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() };
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx);
  HTMLCanvasElement.prototype.toDataURL = vi.fn(() => PNG);
});
afterEach(() => { Object.assign(HTMLCanvasElement.prototype, original); });

// happy-dom crea los PointerEvent con isPrimary en false; en un navegador el primer dedo es primario.
async function trazo(w) {
  const c = w.find('canvas');
  await c.trigger('pointerdown', { clientX: 10, clientY: 10, pointerId: 1, isPrimary: true });
  await c.trigger('pointermove', { clientX: 40, clientY: 30, pointerId: 1 });
  await c.trigger('pointerup', { pointerId: 1 });
}

describe('FirmaCanvas', () => {
  it('vacío dice Firme aquí, sin Firma registrada ni Limpiar', () => {
    const w = mount(FirmaCanvas);
    expect(w.find('[data-testid="firme-aqui"]').text()).toBe('✍️ Firme aquí');
    expect(w.find('[data-testid="firma-registrada"]').exists()).toBe(false);
    expect(w.find('[data-testid="limpiar-firma"]').exists()).toBe(false);
  });

  it('un trazo dibuja y emite el PNG al soltar', async () => {
    const w = mount(FirmaCanvas);
    await trazo(w);
    expect(ctx.lineTo).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();
    expect(HTMLCanvasElement.prototype.toDataURL).toHaveBeenCalledWith('image/png');
    expect(w.emitted('update:modelValue').at(-1)).toEqual([PNG]);
  });

  it('mover sin apoyar no dibuja ni emite', async () => {
    const w = mount(FirmaCanvas);
    await w.find('canvas').trigger('pointermove', { clientX: 40, clientY: 30, pointerId: 1 });
    await w.find('canvas').trigger('pointerup', { pointerId: 1 });
    expect(ctx.lineTo).not.toHaveBeenCalled();
    expect(w.emitted('update:modelValue')).toBeUndefined();
  });

  it('con firma muestra Firma registrada, y Limpiar borra el lienzo y emite vacío', async () => {
    const w = mount(FirmaCanvas, { props: { modelValue: PNG } });
    expect(w.find('[data-testid="firma-registrada"]').text()).toBe('✓ Firma registrada');
    expect(w.find('[data-testid="firme-aqui"]').exists()).toBe(false);
    ctx.fillRect.mockClear();
    await w.find('[data-testid="limpiar-firma"]').trigger('click');
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 600, 300);
    expect(w.emitted('update:modelValue').at(-1)).toEqual(['']);
  });

  it('si el padre pone el valor en vacío, el lienzo se borra', async () => {
    const w = mount(FirmaCanvas, { props: { modelValue: PNG } });
    ctx.fillRect.mockClear();
    await w.setProps({ modelValue: '' });
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 600, 300);
  });

  it('el lienzo tiene 600 × 300 con proporción fija, la etiqueta accesible y no deja mover la página', () => {
    const w = mount(FirmaCanvas);
    const c = w.find('canvas');
    expect(c.attributes('width')).toBe('600');
    expect(c.attributes('height')).toBe('300');
    expect(c.attributes('aria-label')).toBe('Recuadro para la firma del cliente');
    expect(c.attributes('style')).toMatch(/aspect-ratio:\s*600\s*\/\s*300/);
    expect(c.attributes('style')).toMatch(/touch-action:\s*none/);
    expect(c.attributes('style')).not.toMatch(/(^|[;\s])height:/);
  });

  it('escala la posición en pantalla a la resolución interna, igual en los dos ejes', async () => {
    const w = mount(FirmaCanvas);
    const c = w.find('canvas');
    c.element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 150 });
    await c.trigger('pointerdown', { clientX: 30, clientY: 15, pointerId: 1, isPrimary: true });
    expect(ctx.moveTo).toHaveBeenCalledWith(60, 30);
  });

  it('un pointerdown que no es primario no dibuja', async () => {
    const w = mount(FirmaCanvas);
    await w.find('canvas').trigger('pointerdown', { clientX: 10, clientY: 10, pointerId: 2, isPrimary: false });
    expect(ctx.moveTo).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
  });

  it('con un trazo activo, otro dedo no dibuja ni termina el trazo', async () => {
    const w = mount(FirmaCanvas);
    const c = w.find('canvas');
    await c.trigger('pointerdown', { clientX: 10, clientY: 10, pointerId: 1, isPrimary: true });
    await c.trigger('pointermove', { clientX: 20, clientY: 20, pointerId: 1 });
    const llamadas = ctx.lineTo.mock.calls.length;
    await c.trigger('pointermove', { clientX: 90, clientY: 90, pointerId: 2 });
    expect(ctx.lineTo.mock.calls.length).toBe(llamadas);
    await c.trigger('pointerup', { pointerId: 2 });
    expect(w.emitted('update:modelValue')).toBeUndefined();
    await c.trigger('pointerup', { pointerId: 1 });
    expect(w.emitted('update:modelValue').at(-1)).toEqual([PNG]);
  });
});
