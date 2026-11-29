import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi } from 'vitest';
import AgeCard from '@/components/common/AgeCard.vue';

function montar(telefono, whatsapp = true) {
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: { svAuth: { usuario: { usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS' } } }
  });
  return mount(AgeCard, {
    props: { whatsapp, prospecto: { prosp_id: 1, prosp_prox_gestion_fecha: '2026-11-29', persona: { persona_nombre: 'ANA RUIZ', persona_telefono_principal: telefono } } },
    global: { plugins: [pinia] }
  });
}

describe('AgeCard: WhatsApp', () => {
  it('con celular muestra el enlace con el saludo', () => {
    const a = montar('3001234567').find('[data-testid="whatsapp"]');
    expect(a.attributes('href')).toBe('https://wa.me/573001234567?text=' + encodeURIComponent('Hola Ana, le saluda Carmen Contreras de Los Olivos.'));
    expect(a.attributes('target')).toBe('_blank');
    expect(a.attributes('rel')).toBe('noopener');
    expect(a.attributes('aria-label')).toBe('WhatsApp de Ana (se abre en otra pestaña)');
    expect(a.attributes('title')).toBeUndefined();
  });

  it('con fijo no muestra el enlace', () => {
    expect(montar('6075712345').find('[data-testid="whatsapp"]').exists()).toBe(false);
  });

  it('sin el prop whatsapp no muestra el enlace (agenda, SVC)', () => {
    expect(montar('3001234567', false).find('[data-testid="whatsapp"]').exists()).toBe(false);
  });

  it('tocar el enlace no abre la ficha', async () => {
    const w = montar('3001234567');
    await w.find('[data-testid="whatsapp"]').trigger('click');
    expect(w.emitted('abrir')).toBeUndefined();
  });
});
