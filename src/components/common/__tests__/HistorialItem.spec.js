import { mount } from '@vue/test-utils';
import { describe, it, expect } from 'vitest';
import HistorialItem from '@/components/common/HistorialItem.vue';
import { fmtFechaHora, fmtRelativo } from '@/utils/format';

const base = { gest_id: 1, gest_fecha_hora: '2026-11-18T10:40:00', asesor: { usr_nombre: 'Carmen', usr_apellido: 'Contreras' } };

describe('HistorialItem', () => {
  it('muestra 🏛️ y "Visita en sala" para el canal visita_sala', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'visita_sala' } } });
    expect(w.text()).toContain('🏛️');
    expect(w.text()).toContain('Visita en sala');
  });

  it('no lo muestra para una llamada', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada' } } });
    expect(w.text()).toContain('📞');
    expect(w.text()).not.toContain('Visita en sala');
  });

  it('muestra 💬 para el canal whatsapp', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'whatsapp' } } });
    expect(w.text()).toContain('💬');
    expect(w.text()).not.toContain('📝');
  });

  it.each(['2026-11-28', '2026-11-28T05:00:00.000Z'])('muestra la próxima fecha %s con formato', (f) => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada', gest_prox_fecha: f } } });
    expect(w.text()).toContain('28 nov 2026');
    expect(w.text()).not.toContain('T05:00');
  });

  it('una gestión con firma dice quién firmó y abre la firma con Ver firma', async () => {
    const w = mount(HistorialItem, {
      props: { gestion: { ...base, gest_id: 77, gest_canal: 'presencial', firma: { gf_nombre: 'Marta Gómez', gf_created_at: '2026-11-30T10:15:00' } } },
      global: { stubs: { VerFirmaModal: true } }
    });
    expect(w.find('[data-testid="firmada-por"]').text()).toBe('✍️ Firmada por Marta Gómez');
    const modal = w.findComponent({ name: 'VerFirmaModal' });
    expect(modal.props('open')).toBe(false);
    expect(modal.props('gestId')).toBe(77);
    await w.find('[data-testid="ver-firma"]').trigger('click');
    expect(w.findComponent({ name: 'VerFirmaModal' }).props('open')).toBe(true);
  });

  it('una gestión sin firma no muestra nada de la firma', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'presencial', firma: null } } });
    expect(w.find('[data-testid="firmada-por"]').exists()).toBe(false);
    expect(w.find('[data-testid="ver-firma"]').exists()).toBe(false);
  });

  it('una gestión que descartó muestra el motivo de no compra', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada', gest_motivo_no_compra: 'SITUACION_ECONOMICA' } } });
    expect(w.get('[data-testid="motivo-no-compra"]').text()).toBe('Motivo de no compra: Situación económica');
  });

  it('las demás gestiones no muestran motivo', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada' } } });
    expect(w.find('[data-testid="motivo-no-compra"]').exists()).toBe(false);
  });

  it('con con-ver-firma en false dice quién firmó pero no ofrece Ver firma', () => {
    const w = mount(HistorialItem, {
      props: {
        gestion: { ...base, gest_id: 77, gest_canal: 'presencial', firma: { gf_nombre: 'Marta Gómez', gf_created_at: '2026-11-30T10:15:00' } },
        conVerFirma: false
      },
      global: { stubs: { VerFirmaModal: true } }
    });
    expect(w.find('[data-testid="firmada-por"]').text()).toBe('✍️ Firmada por Marta Gómez');
    expect(w.find('[data-testid="ver-firma"]').exists()).toBe(false);
    expect(w.findComponent({ name: 'VerFirmaModal' }).exists()).toBe(false);
  });

  it('con fecha-completa muestra la fecha y la hora exactas', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada' }, fechaCompleta: true } });
    const fecha = w.get('[data-testid="fecha-gestion"]').text();
    expect(fecha).toBe(fmtFechaHora(base.gest_fecha_hora));
    expect(fecha).toContain('10:40');
  });

  it('sin la prop sigue mostrando la fecha relativa', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada' } } });
    expect(w.get('[data-testid="fecha-gestion"]').text()).toBe(fmtRelativo(base.gest_fecha_hora));
  });
});
