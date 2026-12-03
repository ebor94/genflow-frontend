import { describe, it, expect } from 'vitest';
import { DIAS_DEL_MES, textoDiaPago } from '@/utils/diaPago';

describe('diaPago', () => {
  it('los días van del 1 al 31', () => {
    expect(DIAS_DEL_MES).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
  });

  it('el texto dice el día de cada mes; sin día no hay texto', () => {
    expect(textoDiaPago(15)).toBe('15 de cada mes');
    expect(textoDiaPago(null)).toBe('');
  });
});
