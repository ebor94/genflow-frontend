import { describe, it, expect } from 'vitest';
import { personasSala } from '@/utils/personasSala';

const H = (extra = {}) => ({
  id: 55, nombre_ser_querido: 'Luis Pérez', contratante_nombre: 'MARTA GOMEZ', contratante_telefono: '3001234567', ...extra
});
const CONTRATANTE = { nombre: 'JUAN RUIZ PEREZ', telefono: '3109876543' };

describe('personasSala', () => {
  it('con datos del ERP: ser querido y contratante del ERP, solicitante de H360, se atiende al contratante', () => {
    expect(personasSala(H(), { ser_querido: 'PEREZ GOMEZ LUIS', contratante: CONTRATANTE })).toEqual({
      serQuerido: 'PEREZ GOMEZ LUIS',
      contratante: CONTRATANTE,
      solicitante: { nombre: 'MARTA GOMEZ', telefono: '3001234567' },
      aAtender: { ...CONTRATANTE, origen: 'ERP' }
    });
  });

  it('sin datos del ERP: ser querido de H360, sin contratante, se atiende al solicitante', () => {
    expect(personasSala(H(), null)).toEqual({
      serQuerido: 'Luis Pérez',
      contratante: null,
      solicitante: { nombre: 'MARTA GOMEZ', telefono: '3001234567' },
      aAtender: { nombre: 'MARTA GOMEZ', telefono: '3001234567', origen: 'H360' }
    });
  });

  it('un contratante del ERP sin nombre cuenta como sin contratante', () => {
    const r = personasSala(H(), { contratante: { nombre: '  ', telefono: '3109876543' } });
    expect(r.contratante).toBeNull();
    expect(r.aAtender).toEqual({ nombre: 'MARTA GOMEZ', telefono: '3001234567', origen: 'H360' });
  });

  it('un contratante del ERP sin teléfono se atiende igual, sin tomar el teléfono del solicitante', () => {
    const r = personasSala(H(), { contratante: { nombre: 'JUAN RUIZ', telefono: null } });
    expect(r.contratante).toEqual({ nombre: 'JUAN RUIZ', telefono: null });
    expect(r.aAtender).toEqual({ nombre: 'JUAN RUIZ', telefono: null, origen: 'ERP' });
  });

  it('el ser querido del ERP vacío cae al de H360, y sin ninguno es null', () => {
    expect(personasSala(H(), { ser_querido: null }).serQuerido).toBe('Luis Pérez');
    expect(personasSala(H({ nombre_ser_querido: '  ' }), { ser_querido: '' }).serQuerido).toBeNull();
  });

  it('sin nombre ni teléfono del contacto no hay solicitante; con uno solo lo conserva', () => {
    expect(personasSala(H({ contratante_nombre: null, contratante_telefono: '' }), null).solicitante).toBeNull();
    expect(personasSala(H({ contratante_nombre: ' ', contratante_telefono: '3001234567' }), null).solicitante)
      .toEqual({ nombre: null, telefono: '3001234567' });
  });

  it('el solicitante del ERP va antes que el contacto de H360 (spec 2026-12-24)', () => {
    const r = personasSala(H(), { contratante: CONTRATANTE, solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' } });
    expect(r.solicitante).toEqual({ nombre: 'LUZ PEREZ', telefono: '3205556677' });
    expect(r.aAtender).toEqual({ ...CONTRATANTE, origen: 'ERP' });
  });

  it('un solicitante del ERP sin nombre no cuenta aunque tenga teléfono: gana el contacto de H360 entero (spec 2026-12-24 ajuste final)', () => {
    const r = personasSala(
      H({ contratante_nombre: 'MARTA GOMEZ', contratante_telefono: '3001112233' }),
      { contratante: null, solicitante: { nombre: null, telefono: '3205556677' } }
    );
    expect(r.solicitante).toEqual({ nombre: 'MARTA GOMEZ', telefono: '3001112233' });
    expect(r.aAtender).toEqual({ nombre: 'MARTA GOMEZ', telefono: '3001112233', origen: 'H360' });
  });

  it('sin contratante se atiende al solicitante del ERP con origen ERP_SOLICITANTE', () => {
    const r = personasSala(H(), { contratante: null, solicitante: { nombre: ' LUZ PEREZ ', telefono: null } });
    expect(r.solicitante).toEqual({ nombre: 'LUZ PEREZ', telefono: null });
    expect(r.aAtender).toEqual({ nombre: 'LUZ PEREZ', telefono: null, origen: 'ERP_SOLICITANTE' });
  });

  it('un contratante del ERP sin nombre pasa al solicitante del ERP', () => {
    const r = personasSala(H(), {
      contratante: { nombre: ' ', telefono: '3109876543' },
      solicitante: { nombre: 'LUZ PEREZ', telefono: '3205556677' }
    });
    expect(r.contratante).toBeNull();
    expect(r.aAtender).toEqual({ nombre: 'LUZ PEREZ', telefono: '3205556677', origen: 'ERP_SOLICITANTE' });
  });

  it('un solicitante del ERP sin nombre ni teléfono cuenta como sin solicitante: se usa el de H360', () => {
    const r = personasSala(H(), { contratante: null, solicitante: { nombre: '  ', telefono: '' } });
    expect(r.solicitante).toEqual({ nombre: 'MARTA GOMEZ', telefono: '3001234567' });
    expect(r.aAtender).toEqual({ nombre: 'MARTA GOMEZ', telefono: '3001234567', origen: 'H360' });
  });

  it('sin homenaje ni servicio no falla', () => {
    expect(personasSala(null, null)).toEqual({
      serQuerido: null, contratante: null, solicitante: null,
      aAtender: { nombre: null, telefono: null, origen: 'H360' }
    });
  });
});
