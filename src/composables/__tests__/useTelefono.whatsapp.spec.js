import { describe, it, expect } from 'vitest';
import { useTelefono } from '@/composables/useTelefono';

const { waLink, saludoWhatsapp, primerNombre } = useTelefono();

describe('waLink', () => {
  it.each([
    ['3001234567', 'https://wa.me/573001234567'],
    ['+57 300 123 4567', 'https://wa.me/573001234567'],
    ['300-123-4567', 'https://wa.me/573001234567'],
    ['573001234567', 'https://wa.me/573001234567']
  ])('celular %s', (telefono, url) => expect(waLink(telefono)).toBe(url));

  it.each([['6075712345'], ['5712345'], [''], [null], [undefined]])('sin celular (%s) no hay enlace', (telefono) => {
    expect(waLink(telefono, 'Hola')).toBeNull();
  });

  it('agrega el saludo codificado', () => {
    expect(waLink('3001234567', 'Hola Ana, le saluda Carmen de Los Olivos.'))
      .toBe('https://wa.me/573001234567?text=Hola%20Ana%2C%20le%20saluda%20Carmen%20de%20Los%20Olivos.');
  });
});

describe('saludoWhatsapp', () => {
  it('usa el primer nombre del cliente y el nombre del asesor con mayúscula inicial', () => {
    expect(saludoWhatsapp('JORGE LUIS PEREZ', 'MARISOL MARTINEZ'))
      .toBe('Hola Jorge, le saluda Marisol Martinez de Los Olivos.');
  });

  it.each([[''], [null], ['(sin nombre)']])('sin nombre (%s) empieza con "Hola,"', (nombre) => {
    expect(saludoWhatsapp(nombre, 'Carmen Contreras')).toBe('Hola, le saluda Carmen Contreras de Los Olivos.');
  });

  it('respeta las tildes', () => {
    expect(saludoWhatsapp('ÁNGELA MARÍA', 'josé ruiz')).toBe('Hola Ángela, le saluda José Ruiz de Los Olivos.');
  });
});

describe('primerNombre', () => {
  it('primera palabra capitalizada', () => expect(primerNombre('JORGE LUIS')).toBe('Jorge'));
  it.each([['(sin nombre)'], [null], [''], [undefined]])('sin nombre (%s) devuelve vacío', (n) => {
    expect(primerNombre(n)).toBe('');
  });
});
