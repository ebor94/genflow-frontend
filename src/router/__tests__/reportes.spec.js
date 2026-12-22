import { describe, it, expect } from 'vitest';
import router from '@/router';

describe('ruta de Reportes de Prenecesidad', () => {
  it('/prenec/reportes es de Prenecesidad y deja entrar al asesor (nivel 4)', () => {
    const r = router.getRoutes().find((x) => x.name === 'prenec-reportes');
    expect(r.path).toBe('/prenec/reportes');
    expect(r.meta.areaCodigo).toBe('PRENEC');
    expect(r.meta.requiereAuth).toBe(true);
    expect(r.meta.nivelMaximo).toBe(4);
  });
});
