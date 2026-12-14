import { describe, it, expect } from 'vitest';
import { separarNombre, etiquetaAsesor } from '@/utils/nombres';

describe('separarNombre', () => {
  it.each([
    ['PATRICIA SANTAFE', { nombre: 'PATRICIA', apellido: 'SANTAFE' }],
    ['ANA MARIA GOMEZ', { nombre: 'ANA', apellido: 'MARIA GOMEZ' }],
    ['ANA MARIA GOMEZ PEREZ', { nombre: 'ANA MARIA', apellido: 'GOMEZ PEREZ' }],
    ['  CAMILO   OMAÑA  ', { nombre: 'CAMILO', apellido: 'OMAÑA' }],
    ['MONONOMBRE', { nombre: 'MONONOMBRE', apellido: '' }],
    ['', { nombre: '', apellido: '' }]
  ])('%p', (entrada, esperado) => {
    expect(separarNombre(entrada)).toEqual(esperado);
  });
});

describe('etiquetaAsesor', () => {
  it.each([
    [{ usr_nombre: 'Ana', usr_apellido: 'Ruiz' }, 'Asesor: Ana Ruiz'],
    [{ usr_nombre: 'Ana', usr_apellido: null }, 'Asesor: Ana'],
    [{ usr_nombre: '  Ana ', usr_apellido: ' Ruiz  ' }, 'Asesor: Ana Ruiz'],
    [{ usr_nombre: 'Ana  María', usr_apellido: '' }, 'Asesor: Ana María'],
    [{ usr_nombre: '', usr_apellido: '' }, 'Sin asesor'],
    [null, 'Sin asesor'],
    [undefined, 'Sin asesor']
  ])('%p', (asesor, esperado) => {
    expect(etiquetaAsesor(asesor)).toBe(esperado);
  });
});
