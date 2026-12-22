import { describe, it, expect } from 'vitest';
import { textoRegistros } from '@/utils/format';

describe('textoRegistros', () => {
  it.each([[1, '1 registro'], [0, '0 registros'], [2, '2 registros'], [63, '63 registros']])('%i → %s', (n, texto) => {
    expect(textoRegistros(n)).toBe(texto);
  });
});
