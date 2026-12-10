<script setup>
/**
 * Presupuesto, realizado y cumplimiento de un asesor por categoría, con total.
 * Las categorías de `fueraMeta` (CYM, Póliza integral) no suman a la meta: van después del
 * total, bajo "No suman a la meta", con su propio subtotal.
 */
import { computed } from 'vue';
import { fmtCOP } from '@/utils/format';
import ChipCumplimiento from './ChipCumplimiento.vue';

const props = defineProps({
  asesor: { type: Object, required: true },
  categorias: { type: Array, default: () => [] },
  fueraMeta: { type: Array, default: () => [] }
});

const CERO = { presupuesto: 0, realizado: 0 };
const celda = (cat) => props.asesor.categorias?.[cat] || CERO;
const deCategoria = (cat) => ({ key: `cat-${cat}`, testid: `fila-${cat}`, etiqueta: cat, valores: celda(cat), clase: 'border-b border-text3/10' });

const filas = computed(() => {
  const fuera = new Set(props.fueraMeta);
  const aparte = props.categorias.filter((c) => fuera.has(c));
  const salida = props.categorias.filter((c) => !fuera.has(c)).map(deCategoria);
  salida.push({ key: 'total', testid: 'fila-total', etiqueta: aparte.length ? 'Total meta' : 'Total', valores: props.asesor, clase: 'font-bold bg-text3/5' });
  if (aparte.length) {
    salida.push({ key: 'titulo', testid: 'titulo-fuera-meta', titulo: 'No suman a la meta' });
    salida.push(...aparte.map(deCategoria));
    salida.push({ key: 'subtotal', testid: 'subtotal-fuera-meta', etiqueta: 'Subtotal fuera de la meta', valores: props.asesor.fuera_meta || CERO, clase: 'font-bold bg-text3/5' });
  }
  return salida;
});
</script>

<template>
  <div class="overflow-x-auto tabular-nums lining-nums">
    <table class="w-full text-sm">
      <thead>
        <tr class="text-left text-xs uppercase tracking-wider text-text3 border-b border-text3/20">
          <th scope="col" class="py-2 pr-3 font-semibold">Categoría</th>
          <th scope="col" class="py-2 px-3 font-semibold text-right">Presupuesto</th>
          <th scope="col" class="py-2 px-3 font-semibold text-right">Realizado</th>
          <th scope="col" class="py-2 pl-3 font-semibold text-right">Cumplimiento</th>
        </tr>
      </thead>
      <tbody class="text-text1">
        <tr v-for="f in filas" :key="f.key" :data-testid="f.testid" :class="f.clase">
          <th v-if="f.titulo" scope="colgroup" colspan="4" class="pt-4 pb-2 text-left text-xs font-semibold uppercase tracking-wider text-text3">{{ f.titulo }}</th>
          <template v-else>
            <th scope="row" class="py-2 pr-3 text-left [font-weight:inherit]">{{ f.etiqueta }}</th>
            <td class="py-2 px-3 text-right">{{ fmtCOP(f.valores.presupuesto) }}</td>
            <td class="py-2 px-3 text-right">{{ fmtCOP(f.valores.realizado) }}</td>
            <td class="py-2 pl-3 text-right"><ChipCumplimiento :realizado="f.valores.realizado" :presupuesto="f.valores.presupuesto" /></td>
          </template>
        </tr>
      </tbody>
    </table>
  </div>
</template>
