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

async function trazo(w) {
  const c = w.find('canvas');
  await c.trigger('pointerdown', { clientX: 10, clientY: 10, pointerId: 1 });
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
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 600, 200);
    expect(w.emitted('update:modelValue').at(-1)).toEqual(['']);
  });

  it('si el padre pone el valor en vacío, el lienzo se borra', async () => {
    const w = mount(FirmaCanvas, { props: { modelValue: PNG } });
    ctx.fillRect.mockClear();
    await w.setProps({ modelValue: '' });
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 600, 200);
  });

  it('el lienzo tiene 600 × 200, la etiqueta accesible y no deja mover la página', () => {
    const w = mount(FirmaCanvas, { props: { alto: 160 } });
    const c = w.find('canvas');
    expect(c.attributes('width')).toBe('600');
    expect(c.attributes('height')).toBe('200');
    expect(c.attributes('aria-label')).toBe('Recuadro para la firma del cliente');
    expect(c.attributes('style')).toMatch(/touch-action:\s*none/);
    expect(c.attributes('style')).toMatch(/height:\s*160px/);
  });
});
