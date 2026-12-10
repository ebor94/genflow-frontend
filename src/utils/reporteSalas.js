/**
 * utils/reporteSalas.js — reglas de la pestaña Salas de velación de Reportes de Prenecesidad
 * (spec 2026-12-10): filtrar, ordenar y totalizar las filas que manda el backend. Funciones
 * puras; el componente y el Excel (por los ids en orden) dependen de ellas.
 */
export const TODAS = 'todas';
export const SIN_DATO = 'sin_dato';
export const GESTIONES = [
  { value: 'con_visita',  label: 'Con visita' },
  { value: 'atendido',    label: 'Atendido sin visita' },
  { value: 'sin_gestion', label: 'Sin gestión' }
];
export const DESTINOS = ['Inhumación', 'Cremación', 'Traslado'];

export const etiquetaGestion = (codigo) => GESTIONES.find((g) => g.value === codigo)?.label || '';
/** 'Inhumación — Jardines Los Olivos', una sola de las dos partes, o '' sin destino. */
export const textoDestino = (d) => [d?.tipo, d?.lugar].filter(Boolean).join(' — ');

const RANGO_GESTION = { sin_gestion: 0, atendido: 1, con_visita: 2 };
const COLADOR = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const texto = (a, b) => COLADOR.compare(a, b);
const plano = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const numero = (a, b) => a - b;

/** Columnas ordenables, en el orden de la tabla. Un valor null, undefined o '' cuenta como vacío. */
export const COLUMNAS = [
  { id: 'ingreso',     label: 'Ingreso',          valor: (f) => f.ingreso,               comparar: plano },
  { id: 'sede',        label: 'Sede',             valor: (f) => f.sede?.nombre,          comparar: texto },
  { id: 'sala',        label: 'Sala',             valor: (f) => f.sala,                  comparar: texto },
  { id: 'ser_querido', label: 'Ser querido',      valor: (f) => f.ser_querido,           comparar: texto },
  { id: 'contrato',    label: 'Contrato',         valor: (f) => f.contrato,              comparar: texto },
  {
    id: 'destino', label: 'Destino final',
    valor: (f) => (textoDestino(f.destino_final) ? f.destino_final : null),
    comparar: (a, b) => texto(a.tipo || '', b.tipo || '') || texto(a.lugar || '', b.lugar || '')
  },
  { id: 'gestion',     label: 'Gestión',          valor: (f) => RANGO_GESTION[f.gestion], comparar: numero },
  { id: 'visitas',     label: 'Visitas',          valor: (f) => f.visitas,               comparar: numero },
  { id: 'asesor',      label: 'Asesor',           valor: (f) => (f.asesores || []).join(', '), comparar: texto },
  { id: 'resultado',   label: 'Último resultado', valor: (f) => f.ultimo_resultado,      comparar: texto },
  { id: 'estado',      label: 'Estado',           valor: (f) => f.estado?.nombre,        comparar: texto },
  {
    id: 'ventas', label: 'Ventas',
    valor: (f) => (f.ventas?.cantidad ? f.ventas : null), // sin ventas cuenta como vacío: va al final
    comparar: (a, b) => a.total - b.total || a.cantidad - b.cantidad
  }
];

const vacio = (v) => v === null || v === undefined || v === '';

/** filtros: { sede: TODAS o el id como texto, gestion: TODAS o un código, destino: TODAS, un tipo o SIN_DATO }. */
export function filtrar(filas, { sede = TODAS, gestion = TODAS, destino = TODAS } = {}) {
  return filas.filter((f) => {
    if (sede !== TODAS && String(f.sede?.id ?? '') !== String(sede)) return false;
    if (gestion !== TODAS && f.gestion !== gestion) return false;
    if (destino === SIN_DATO) return !f.destino_final?.tipo;
    return destino === TODAS || f.destino_final?.tipo === destino;
  });
}

// Empate: el ingreso más reciente primero y luego el id mayor, sea cual sea el sentido.
const desempate = (a, b) => plano(b.ingreso || '', a.ingreso || '') || b.homenaje_sala_id - a.homenaje_sala_id;

/** Copia ordenada por la columna (id de COLUMNAS) y el sentido ('asc' | 'desc'). Los vacíos van al final. */
export function ordenar(filas, columna = 'ingreso', sentido = 'desc') {
  const col = COLUMNAS.find((c) => c.id === columna) || COLUMNAS[0];
  const signo = sentido === 'asc' ? 1 : -1;
  return [...filas].sort((a, b) => {
    const va = col.valor(a);
    const vb = col.valor(b);
    if (vacio(va) !== vacio(vb)) return vacio(va) ? 1 : -1;
    if (vacio(va)) return desempate(a, b);
    return signo * col.comparar(va, vb) || desempate(a, b);
  });
}

/** Totales de las filas. porcentaje: con visita sobre servicios, entero; null sin servicios. */
export function totales(filas) {
  const t = { servicios: filas.length, con_visita: 0, atendido: 0, sin_gestion: 0, ventas: 0, valor: 0, porcentaje: null };
  for (const f of filas) {
    if (f.gestion === 'con_visita') t.con_visita += 1;
    else if (f.gestion === 'atendido') t.atendido += 1;
    else t.sin_gestion += 1;
    t.ventas += f.ventas?.cantidad || 0;
    t.valor += f.ventas?.total || 0;
  }
  if (t.servicios) t.porcentaje = Math.round((t.con_visita / t.servicios) * 100);
  return t;
}

/** Sedes que aparecen en las filas, sin repetir y por nombre, como opciones { value: id en texto, label }. */
export function sedesDe(filas) {
  const porId = new Map();
  for (const f of filas) {
    if (f.sede?.id != null) porId.set(String(f.sede.id), f.sede.nombre || 'Sin nombre');
  }
  return [...porId].map(([value, label]) => ({ value, label })).sort((a, b) => texto(a.label, b.label));
}
