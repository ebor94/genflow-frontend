import { describe, it, expect } from 'vitest';
import router from '@/router';

const ruta = (name) => router.getRoutes().find((x) => x.name === name);

describe('panel del supervisor: las vencidas abren la ventana solo en Prenecesidad (spec 2026-12-23, 4.5)', () => {
  it('/prenec/supervisor enciende conVencidas y conserva su meta', () => {
    const r = ruta('prenec-supervisor');
    expect(r.props.default).toEqual({ conVencidas: true });
    expect(r.meta).toEqual(expect.objectContaining({ requiereAuth: true, areaCodigo: 'PRENEC', nivelMaximo: 3 }));
  });

  it.each(['emp-supervisor', 'pap-supervisor', 'svc-supervisor', 'fideliz-supervisor'])('%s no la enciende', (name) => {
    expect(ruta(name).props.default).toBeFalsy();
  });
});
