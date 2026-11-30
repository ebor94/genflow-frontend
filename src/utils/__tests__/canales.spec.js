import { describe, it, expect } from 'vitest';
import { iconoCanal } from '@/utils/canales';

describe('iconoCanal', () => {
  it.each([
    ['llamada', '📞'], ['whatsapp', '💬'], ['presencial', '🤝'], ['correo', '✉️'], ['visita_sala', '🏛️']
  ])('%s → %s', (canal, icono) => {
    expect(iconoCanal(canal)).toBe(icono);
  });

  it.each([['sistema'], [''], [null], [undefined], ['toString']])('%p → 📝', (canal) => {
    expect(iconoCanal(canal)).toBe('📝');
  });
});
