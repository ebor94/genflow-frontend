import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi } from 'vitest';
import QuickActionRow from '@/components/common/QuickActionRow.vue';

const montar = (props) => mount(QuickActionRow, { props, global: { plugins: [createTestingPinia({ createSpy: vi.fn })] } });

describe('QuickActionRow: WhatsApp', () => {
  it('tiene cinco acciones, con WhatsApp junto a Llamar', () => {
    const w = montar({ telefono: '3001234567', whatsapp: 'https://wa.me/573001234567' });
    expect(w.find('.grid').classes()).toEqual(expect.arrayContaining(['grid-cols-3', 'sm:grid-cols-5']));
    expect(w.findAll('.grid > *')).toHaveLength(5);
    expect(w.findAll('.grid > *')[1].attributes('data-testid')).toBe('whatsapp');
  });

  it('con enlace queda habilitado y abre en otra pestaña', () => {
    const a = montar({ telefono: '3001234567', whatsapp: 'https://wa.me/573001234567' }).find('[data-testid="whatsapp"]');
    expect(a.attributes('href')).toBe('https://wa.me/573001234567');
    expect(a.attributes('target')).toBe('_blank');
    expect(a.attributes('rel')).toBe('noopener');
    expect(a.attributes('tabindex')).toBeUndefined();
    expect(a.classes()).not.toContain('pointer-events-none');
  });

  it('sin enlace queda deshabilitado', () => {
    const a = montar({ telefono: '6075712345', whatsapp: '' }).find('[data-testid="whatsapp"]');
    expect(a.classes()).toContain('pointer-events-none');
    expect(a.attributes('aria-disabled')).toBe('true');
    expect(a.attributes('href')).toBeUndefined();
    expect(a.attributes('target')).toBeUndefined();
    expect(a.attributes('rel')).toBeUndefined();
    expect(a.attributes('tabindex')).toBe('-1');
    expect(a.classes()).toContain('opacity-40');
  });
});
