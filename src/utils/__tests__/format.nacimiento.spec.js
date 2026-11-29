import { describe, it, expect } from 'vitest';
import { fmtNacimiento } from '@/utils/format';

const HOY = new Date('2026-11-29T10:00:00');

describe('fmtNacimiento', () => {
  it('fecha larga en español con la edad', () => {
    expect(fmtNacimiento('1958-03-14', HOY)).toBe('14 de marzo de 1958 (68 años)');
  });
  it('antes del cumpleaños aún no suma el año', () => {
    expect(fmtNacimiento('1958-12-10', HOY)).toBe('10 de diciembre de 1958 (67 años)');
  });
  it('un año dice "año"', () => {
    expect(fmtNacimiento('2025-11-01', HOY)).toBe('1 de noviembre de 2025 (1 año)');
  });
  it('fecha futura devuelve solo la fecha larga, sin edad', () => {
    expect(fmtNacimiento('2027-01-01', HOY)).toBe('1 de enero de 2027');
  });
  it.each([[null], [''], ['no es fecha']])('sin fecha válida (%s) devuelve —', (f) => {
    expect(fmtNacimiento(f, HOY)).toBe('—');
  });
});
