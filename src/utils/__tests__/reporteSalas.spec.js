import { describe, it, expect } from 'vitest';
import {
  COLUMNAS, GESTIONES, DESTINOS, TODAS, SIN_DATO,
  etiquetaGestion, textoDestino, filtrar, ordenar, totales, sedesDe
} from '@/utils/reporteSalas';

const F = (id, extra = {}) => ({
  homenaje_sala_id: id, ingreso: `2026-12-0${id} 10:00:00`, sede: { id: 1, nombre: 'Sede Norte' }, sala: 'Sala 1',
  ser_querido: `Ser ${id}`, contrato: `${id}00`, destino_final: { tipo: 'Inhumación', lugar: 'Jardines' },
  gestion: 'con_visita', visitas: 1, asesores: ['Ana Ruiz'], cliente: null, ultimo_resultado: null,
  estado: null, ventas: { cantidad: 0, total: 0 }, ...extra
});
const ids = (filas) => filas.map((f) => f.homenaje_sala_id);

describe('reporteSalas: etiquetas y columnas', () => {
  it('etiquetas de gestión y de destino', () => {
    expect(GESTIONES.map((g) => g.label)).toEqual(['Con visita', 'Atendido sin visita', 'Sin gestión']);
    expect(etiquetaGestion('atendido')).toBe('Atendido sin visita');
    expect(etiquetaGestion('otra')).toBe('');
    expect(DESTINOS).toEqual(['Inhumación', 'Cremación', 'Traslado']);
    expect(textoDestino({ tipo: 'Inhumación', lugar: 'Jardines Los Olivos' })).toBe('Inhumación — Jardines Los Olivos');
    expect(textoDestino({ tipo: 'Cremación', lugar: null })).toBe('Cremación');
    expect(textoDestino(null)).toBe('');
  });

  it('columnas ordenables en el orden de la tabla', () => {
    expect(COLUMNAS.map((c) => c.id)).toEqual([
      'ingreso', 'sede', 'sala', 'ser_querido', 'contrato', 'destino', 'gestion', 'visitas', 'asesor', 'resultado', 'estado', 'ventas'
    ]);
    expect(COLUMNAS.map((c) => c.label)).toEqual([
      'Ingreso', 'Sede', 'Sala', 'Ser querido', 'Contrato', 'Destino final', 'Gestión', 'Visitas', 'Asesor', 'Último resultado', 'Estado', 'Ventas'
    ]);
  });
});

describe('reporteSalas.filtrar', () => {
  const filas = [
    F(1),
    F(2, { sede: { id: 2, nombre: 'Sede Sur' }, gestion: 'sin_gestion' }),
    F(3, { sede: { id: 2, nombre: 'Sede Sur' }, destino_final: { tipo: 'Cremación', lugar: null } }),
    F(4, { destino_final: null, gestion: 'atendido' }),
    F(5, { sede: null, destino_final: { tipo: null, lugar: 'Sin tipo' } })
  ];

  it('sin filtros deja todas', () => {
    expect(ids(filtrar(filas, { sede: TODAS, gestion: TODAS, destino: TODAS }))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(filtrar(filas))).toEqual([1, 2, 3, 4, 5]);
  });

  it('por sede (el id llega como texto), por gestión y por destino', () => {
    expect(ids(filtrar(filas, { sede: '2' }))).toEqual([2, 3]);
    expect(ids(filtrar(filas, { gestion: 'sin_gestion' }))).toEqual([2]);
    expect(ids(filtrar(filas, { destino: 'Cremación' }))).toEqual([3]);
    expect(ids(filtrar(filas, { sede: '2', destino: 'Inhumación' }))).toEqual([2]);
  });

  it('Sin dato deja las que no tienen tipo de destino', () => {
    expect(ids(filtrar(filas, { destino: SIN_DATO }))).toEqual([4, 5]);
  });
});

describe('reporteSalas.ordenar', () => {
  it('por omisión, del ingreso más reciente al más antiguo; asc al revés; no cambia la lista recibida', () => {
    const filas = [F(2), F(3), F(1)];
    expect(ids(ordenar(filas))).toEqual([3, 2, 1]);
    expect(ids(ordenar(filas, 'ingreso', 'asc'))).toEqual([1, 2, 3]);
    expect(ids(filas)).toEqual([2, 3, 1]);
  });

  it('el texto se compara sin tildes ni mayúsculas, y los números dentro del texto como números', () => {
    const filas = [F(1, { ser_querido: 'carlos' }), F(2, { ser_querido: 'Álvaro' }), F(3, { ser_querido: 'beto' })];
    expect(ids(ordenar(filas, 'ser_querido', 'asc'))).toEqual([2, 3, 1]);
    const contratos = [F(1, { contrato: '1000' }), F(2, { contrato: '900' })];
    expect(ids(ordenar(contratos, 'contrato', 'asc'))).toEqual([2, 1]);
  });

  it('los vacíos van al final en los dos sentidos', () => {
    const filas = [F(1, { sede: null }), F(2, { sede: { id: 2, nombre: 'Sede Sur' } }), F(3, { sede: { id: 1, nombre: 'Sede Norte' } })];
    expect(ids(ordenar(filas, 'sede', 'asc'))).toEqual([3, 2, 1]);
    expect(ids(ordenar(filas, 'sede', 'desc'))).toEqual([2, 3, 1]);
  });

  it('gestión: Sin gestión < Atendido sin visita < Con visita', () => {
    const filas = [F(1), F(2, { gestion: 'sin_gestion' }), F(3, { gestion: 'atendido' })];
    expect(ids(ordenar(filas, 'gestion', 'asc'))).toEqual([2, 3, 1]);
  });

  it('destino: por tipo y luego por lugar', () => {
    const filas = [
      F(1, { destino_final: { tipo: 'Inhumación', lugar: 'Zona B' } }),
      F(2, { destino_final: { tipo: 'Cremación', lugar: 'Crematorio' } }),
      F(3, { destino_final: { tipo: 'Inhumación', lugar: 'Jardines' } }),
      F(4, { destino_final: null })
    ];
    expect(ids(ordenar(filas, 'destino', 'asc'))).toEqual([2, 3, 1, 4]);
  });

  it('ventas: por valor y luego por cantidad', () => {
    const filas = [
      F(1, { ventas: { cantidad: 1, total: 500 } }),
      F(2, { ventas: { cantidad: 2, total: 500 } }),
      F(3, { ventas: { cantidad: 0, total: 0 } })
    ];
    expect(ids(ordenar(filas, 'ventas', 'desc'))).toEqual([2, 1, 3]);
  });

  it('ventas: los servicios sin ventas van al final, en los dos sentidos', () => {
    const filas = [
      F(3, { ventas: { cantidad: 0, total: 0 } }),
      F(1, { ventas: { cantidad: 1, total: 500 } }),
      F(2, { ventas: { cantidad: 2, total: 900 } })
    ];
    expect(ids(ordenar(filas, 'ventas', 'asc'))).toEqual([1, 2, 3]);
    expect(ids(ordenar(filas, 'ventas', 'desc'))).toEqual([2, 1, 3]);
  });

  it('empates: ingreso más reciente primero y luego id mayor, en los dos sentidos', () => {
    const filas = [
      F(1, { sala: 'Sala 1', ingreso: '2026-12-01 10:00:00' }),
      F(2, { sala: 'Sala 1', ingreso: '2026-12-03 10:00:00' }),
      F(4, { sala: 'Sala 1', ingreso: '2026-12-03 10:00:00' })
    ];
    expect(ids(ordenar(filas, 'sala', 'asc'))).toEqual([4, 2, 1]);
    expect(ids(ordenar(filas, 'sala', 'desc'))).toEqual([4, 2, 1]);
  });

  it('visitas y asesor', () => {
    const filas = [F(1, { visitas: 3 }), F(2, { visitas: 0, asesores: [] }), F(3, { visitas: 1, asesores: ['Beto Paz'] })];
    expect(ids(ordenar(filas, 'visitas', 'asc'))).toEqual([2, 3, 1]);
    expect(ids(ordenar(filas, 'asesor', 'asc'))).toEqual([1, 3, 2]);
  });
});

describe('reporteSalas.totales', () => {
  it('cuenta estados, ventas y el porcentaje con visita, entero', () => {
    expect(totales([
      F(1, { ventas: { cantidad: 2, total: 3000000 } }),
      F(2, { gestion: 'atendido', ventas: { cantidad: 1, total: 500000 } }),
      F(3, { gestion: 'sin_gestion' })
    ])).toEqual({ servicios: 3, con_visita: 1, atendido: 1, sin_gestion: 1, ventas: 3, valor: 3500000, porcentaje: 33 });
  });

  it('sin filas el porcentaje es null', () => {
    expect(totales([])).toEqual({ servicios: 0, con_visita: 0, atendido: 0, sin_gestion: 0, ventas: 0, valor: 0, porcentaje: null });
  });
});

describe('reporteSalas.sedesDe', () => {
  it('sedes sin repetir, por nombre, con el id como texto', () => {
    expect(sedesDe([
      F(1, { sede: { id: 2, nombre: 'Sede Sur' } }), F(2), F(3, { sede: null }), F(4, { sede: { id: 2, nombre: 'Sede Sur' } })
    ])).toEqual([{ value: '1', label: 'Sede Norte' }, { value: '2', label: 'Sede Sur' }]);
  });
});
