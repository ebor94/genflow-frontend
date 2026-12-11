<script setup>
/**
 * GraficaVentasGrupos.vue — barras de la agrupación elegida (spec 2026-12-11-graficas-ventas).
 * Cada barra parte su total en lo que suma a la meta y lo que no. Las filas filtrables son
 * botones: el clic avisa la clave del grupo con `filtrar`. Las de Mes y la de "Otros" no
 * filtran, pero se alcanzan con Tab para ver su cuadrito.
 */
import { ref, computed, watch } from 'vue';
import { fmtCOP, fmtNumero } from '@/utils/format';
import { AGRUPACIONES, porProducto } from '@/utils/reporteVentas';
import { pesosCortos } from '@/utils/graficaVentas';
import LeyendaMeta from '@/components/reportes/LeyendaMeta.vue';

const props = defineProps({
  barras: { type: Array, required: true },  // barrasDe(…).barras
  otros: { type: Object, default: null },   // barrasDe(…).otros
  agruparPor: { type: String, required: true }
});
const emit = defineEmits(['filtrar']);

const CLAVE_OTROS = '__otros';

const etiqueta = computed(() => AGRUPACIONES.find((a) => a.value === props.agruparPor).label);
const filas = computed(() => (props.otros
  ? [...props.barras, { ...props.otros, clave: CLAVE_OTROS, filtrable: false }]
  : props.barras));
const mayor = computed(() => Math.max(0, ...filas.value.map((f) => f.total)));
const hayFiltrables = computed(() => props.barras.some((b) => b.filtrable));
const activa = ref(null);  // clave de la fila con cuadrito

// Otras barras (otros filtros u otra agrupación) empiezan sin cuadrito.
watch(filas, () => { activa.value = null; });

/** Ancho en % del largo de la barra mayor. */
const ancho = (valor) => (mayor.value ? (valor / mayor.value) * 100 : 0);
const plural = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${fmtNumero(n)} ${varios}`);
const cantidadTexto = (n) => (porProducto(props.agruparPor) ? plural(n, 'unidad', 'unidades') : plural(n, 'venta', 'ventas'));
const testid = (f) => (f.clave === CLAVE_OTROS ? 'barra-otros' : `barra-${f.clave}`);

const cuadrito = computed(() => filas.value.find((f) => f.clave === activa.value) || null);
const anuncio = computed(() => {
  const f = cuadrito.value;
  if (!f) return '';
  const pct = f.porcentaje === null ? '' : `, ${f.porcentaje} % del total`;
  return `${f.nombre}: suma a la meta ${fmtCOP(f.meta)}, no suma ${fmtCOP(f.fuera_meta)}, total ${fmtCOP(f.total)}, ${cantidadTexto(f.cantidad)}${pct}`;
});

function elegir(f) {
  if (f.filtrable) emit('filtrar', f.clave);
}
</script>

<template>
  <div class="rounded-sv border border-text3/15 bg-white p-3" data-testid="grafica-grupos">
    <h2 class="mb-1 text-sm font-semibold text-text1" data-testid="grafica-grupos-titulo">Por {{ etiqueta.toLowerCase() }}</h2>
    <LeyendaMeta class="mb-2" />
    <ul class="space-y-0.5">
      <li v-for="f in filas" :key="f.clave" class="relative">
        <component :is="f.filtrable ? 'button' : 'div'" :type="f.filtrable ? 'button' : undefined"
                   :tabindex="f.filtrable ? undefined : 0" :data-testid="testid(f)"
                   :aria-label="f.filtrable ? `Filtrar por ${etiqueta}: ${f.nombre}` : undefined"
                   class="grid w-full grid-cols-[minmax(0,8rem)_minmax(0,1fr)_4.5rem] items-center gap-2 rounded-sm px-1 py-1 text-left text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                   :class="f.filtrable ? 'cursor-pointer hover:bg-text3/5' : ''"
                   @click="elegir(f)" @mouseenter="activa = f.clave" @mouseleave="activa = null"
                   @focus="activa = f.clave" @blur="activa = null" @keydown.esc="activa = null">
          <span class="truncate" :class="f.clave === CLAVE_OTROS ? 'text-text2' : 'text-text1'" data-testid="nombre-barra">{{ f.nombre }}</span>
          <span class="flex h-3 min-w-0">
            <span v-if="f.meta > 0" data-testid="tramo-meta" class="h-full rounded-l bg-grafica-meta"
                  :class="f.fuera_meta > 0 ? '' : 'rounded-r'" :style="{ width: `${ancho(f.meta)}%` }" />
            <span v-if="f.meta > 0 && f.fuera_meta > 0" class="h-full w-0.5 shrink-0" aria-hidden="true" />
            <span v-if="f.fuera_meta > 0" data-testid="tramo-fuera_meta" class="h-full rounded-r bg-grafica-fuera"
                  :class="f.meta > 0 ? '' : 'rounded-l'" :style="{ width: `${ancho(f.fuera_meta)}%` }" />
          </span>
          <span class="text-right tabular-nums text-text2" data-testid="total-barra">{{ pesosCortos(f.total) }}</span>
        </component>
        <div v-if="activa === f.clave" data-testid="cuadrito"
             class="pointer-events-none absolute left-1 top-full z-10 w-max max-w-[16rem] rounded-sv border border-text3/20 bg-white px-2.5 py-1.5 text-xs text-text2 shadow-md">
          <p class="font-semibold text-text1">{{ f.nombre }}</p>
          <p>Suma a la meta {{ fmtCOP(f.meta) }}</p>
          <p>No suma {{ fmtCOP(f.fuera_meta) }}</p>
          <p class="text-text1">Total {{ fmtCOP(f.total) }} · {{ cantidadTexto(f.cantidad) }}</p>
          <p v-if="f.porcentaje !== null">{{ f.porcentaje }} % del total</p>
        </div>
      </li>
    </ul>
    <p class="sr-only" aria-live="polite" data-testid="anuncio">{{ anuncio }}</p>
    <p v-if="hayFiltrables" class="mt-2 text-xs text-text3" data-testid="nota-clic">Clic en una barra para filtrar</p>
  </div>
</template>
