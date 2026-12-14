import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi } from 'vitest';
import AgeCard from '@/components/common/AgeCard.vue';

const ANA = { usr_id: 4, usr_nombre: 'Ana', usr_apellido: 'Ruiz' };
const PROSPECTO = { prosp_id: 1, prosp_prox_gestion_fecha: '2026-12-14', persona: { persona_nombre: 'LUIS', persona_telefono_principal: '3001234567' } };

function montar(prospecto, extra = {}) {
  return mount(AgeCard, {
    props: { prospecto: { ...PROSPECTO, ...prospecto }, ...extra },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })] }
  });
}
const linea = (w) => w.find('[data-testid="asesor"]');

describe('AgeCard: asesor asignado', () => {
  it('con mostrarAsesor dice el asesor del prospecto', () => {
    const l = linea(montar({ asesor: ANA }, { mostrarAsesor: true }));
    expect(l.text()).toBe('Asesor: Ana Ruiz');
    expect(l.classes()).toEqual(expect.arrayContaining(['text-xs', 'text-text3']));
  });

  it('sin asesor dice Sin asesor', () => {
    expect(linea(montar({ asesor: null }, { mostrarAsesor: true })).text()).toBe('Sin asesor');
  });

  it('por omisión no muestra la línea (agenda, SVC)', () => {
    expect(linea(montar({ asesor: ANA })).exists()).toBe(false);
  });
});
