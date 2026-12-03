import { describe, it, expect } from 'vitest';
import { MOTIVOS_NO_COMPRA, MOTIVO_OTRO, ESTADO_DESCARTADO, nombreMotivoNoCompra } from '@/utils/motivosNoCompra';

describe('motivosNoCompra', () => {
  it('son los cinco del backend, en orden, con Otro al final', () => {
    expect(MOTIVOS_NO_COMPRA.map((m) => m.codigo)).toEqual([
      'SITUACION_ECONOMICA', 'TRASLADO_RESTOS', 'COMPRA_EN_EL_MOMENTO', 'PROBLEMAS_FAMILIARES', 'OTRO'
    ]);
    expect(MOTIVO_OTRO).toBe('OTRO');
    expect(ESTADO_DESCARTADO).toBe('DESCARTADO');
  });

  it('da el nombre de cada código', () => {
    expect(MOTIVOS_NO_COMPRA.map((m) => nombreMotivoNoCompra(m.codigo))).toEqual([
      'Situación económica', 'Traslado de restos a otro cementerio',
      'Compra en el momento de realizar el proceso', 'Problemas familiares', 'Otro'
    ]);
  });

  it('un código desconocido se muestra tal cual, y sin código no hay nombre', () => {
    expect(nombreMotivoNoCompra('NUEVO_MOTIVO')).toBe('NUEVO_MOTIVO');
    expect(nombreMotivoNoCompra(null)).toBe('');
  });
});
