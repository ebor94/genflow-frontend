<script setup>
/**
 * GraficaVentasTiempo.vue — ventas por día, semana o mes (spec 2026-12-11-graficas-ventas).
 * Cada columna apila lo que suma a la meta (abajo) y lo que no (encima). La gráfica es un solo
 * punto de Tab: las flechas recorren las columnas y el cuadrito muestra sus cifras, que también
 * se anuncian a los lectores de pantalla. "Ver tabla" muestra los mismos números.
 */
import { ref, computed, watch } from 'vue';
import { fmtCOP, fmtNumero } from '@/utils/format';
import { marcasEje, pesosCortos } from '@/utils/graficaVentas';
import LeyendaMeta from '@/components/reportes/LeyendaMeta.vue';

const props = defineProps({
  serie: { type: Object, required: true } // { escala, periodos } de serieTiempo
});

const TITULOS = { dia: 'Ventas por día', semana: 'Ventas por semana', mes: 'Ventas por mes' };
const MAX_FECHAS = 5;

const titulo = computed(() => TITULOS[props.serie.escala]);
const periodos = computed(() => props.serie.periodos);
const eje = computed(() => marcasEje(Math.max(0, ...periodos.value.map((p) => p.total))));
const cada = computed(() => Math.ceil(periodos.value.length / MAX_FECHAS));
const activo = ref(null);  // índice de la columna con cuadrito
const ultimo = ref(0);     // última columna activa, para volver a ella con el teclado
const verTabla = ref(false);

// Otra serie (otro rango u otros filtros) empieza sin cuadrito.
watch(periodos, () => {
  activo.value = null;
  ultimo.value = 0;
});

/** Altura en % del alto de la gráfica. */
const alto = (valor) => (eje.value.tope ? (valor / eje.value.tope) * 100 : 0);
const conFecha = (i) => i % cada.value === 0;
/** En pantallas angostas solo se ven la 1.ª, la 3.ª y la 5.ª fecha: la 2.ª y la 4.ª (orden impar) se ocultan. */
const soloAncho = (i) => (i / cada.value) % 2 === 1;
const ventasTexto = (n) => (n === 1 ? '1 venta' : `${fmtNumero(n)} ventas`);

const cuadrito = computed(() => (activo.value === null ? null : periodos.value[activo.value]));
const anuncio = computed(() => {
  const p = cuadrito.value;
  if (!p) return '';
  return `${p.titulo}: suma a la meta ${fmtCOP(p.meta)}, no suma ${fmtCOP(p.fuera_meta)}, total ${fmtCOP(p.total)}, ${ventasTexto(p.ventas)}`;
});
// El cuadrito se alinea a la izquierda en el primer tercio, a la derecha en el último y centrado en medio.
const posicion = computed(() => {
  const n = periodos.value.length;
  const i = activo.value;
  const centro = ((i + 0.5) / n) * 100;
  if (centro < 100 / 3) return { left: `${(i / n) * 100}%` };
  if (centro > 200 / 3) return { right: `${((n - i - 1) / n) * 100}%` };
  return { left: `${centro}%`, transform: 'translateX(-50%)' };
});

function activar(i) {
  activo.value = i;
  ultimo.value = i;
}

function alEnfocar() {
  if (activo.value === null) activar(Math.min(ultimo.value, periodos.value.length - 1));
}

function teclas(e) {
  const n = periodos.value.length;
  const i = activo.value ?? ultimo.value;
  const destino = { ArrowRight: Math.min(i + 1, n - 1), ArrowLeft: Math.max(i - 1, 0), Home: 0, End: n - 1 }[e.key];
  if (destino !== undefined) {
    e.preventDefault();
    activar(destino);
  } else if (e.key === 'Escape') {
    activo.value = null;
  }
}
</script>

<template>
  <div class="rounded-sv border border-text3/15 bg-white p-3" data-testid="grafica-tiempo">
    <div class="mb-1 flex items-center justify-between gap-2">
      <h2 class="text-sm font-semibold text-text1" data-testid="grafica-tiempo-titulo">{{ titulo }}</h2>
      <button type="button" data-testid="btn-ver-tabla" :aria-expanded="String(verTabla)"
              class="rounded-sm text-xs font-semibold text-gold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              @click="verTabla = !verTabla">{{ verTabla ? 'Ocultar tabla' : 'Ver tabla' }}</button>
    </div>
    <LeyendaMeta class="mb-2" />

    <div class="flex gap-2">
      <div class="relative h-40 w-14 shrink-0 text-[11px] tabular-nums text-text3" aria-hidden="true">
        <span v-for="m in eje.marcas" :key="m" data-testid="marca-eje"
              class="absolute right-0 translate-y-1/2 whitespace-nowrap" :style="{ bottom: `${alto(m)}%` }">{{ pesosCortos(m) }}</span>
      </div>

      <div class="relative min-w-0 flex-1">
        <div class="relative h-40 border-b border-text3/30">
          <div v-for="m in eje.marcas.slice(1)" :key="m" aria-hidden="true"
               class="absolute inset-x-0 border-t border-text3/10" :style="{ bottom: `${alto(m)}%` }" />
          <div data-testid="columnas" tabindex="0" role="group"
               :aria-label="`${titulo}. Use las flechas para recorrer los periodos.`"
               class="absolute inset-0 flex items-end gap-0.5 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gold sm:gap-1"
               @keydown="teclas" @focus="alEnfocar" @blur="activo = null" @mouseleave="activo = null">
            <div v-for="(p, i) in periodos" :key="p.clave" :data-testid="`columna-${p.clave}`"
                 class="flex h-full min-w-0 flex-1 flex-col justify-end rounded-sm"
                 :class="activo === i ? 'ring-2 ring-gold/50' : ''" @mouseenter="activar(i)">
              <div v-if="p.fuera_meta > 0" data-testid="tramo-fuera_meta" class="w-full shrink-0 rounded-t bg-grafica-fuera"
                   :style="{ height: `${alto(p.fuera_meta)}%` }" />
              <div v-if="p.meta > 0 && p.fuera_meta > 0" class="h-0.5 w-full shrink-0" aria-hidden="true" />
              <div v-if="p.meta > 0" data-testid="tramo-meta" class="w-full shrink-0 bg-grafica-meta"
                   :class="p.fuera_meta > 0 ? '' : 'rounded-t'" :style="{ height: `${alto(p.meta)}%` }" />
            </div>
          </div>
          <div v-if="cuadrito" data-testid="cuadrito" :style="posicion"
               class="pointer-events-none absolute top-0 z-10 w-max max-w-[15rem] rounded-sv border border-text3/20 bg-white px-2.5 py-1.5 text-xs text-text2 shadow-md">
            <p class="font-semibold text-text1">{{ cuadrito.titulo }}</p>
            <p>Suma a la meta {{ fmtCOP(cuadrito.meta) }}</p>
            <p>No suma {{ fmtCOP(cuadrito.fuera_meta) }}</p>
            <p class="text-text1">Total {{ fmtCOP(cuadrito.total) }} · {{ ventasTexto(cuadrito.ventas) }}</p>
          </div>
        </div>
        <div class="mt-1 flex h-4 gap-0.5 text-[11px] text-text3 sm:gap-1" aria-hidden="true">
          <div v-for="(p, i) in periodos" :key="p.clave" class="relative min-w-0 flex-1">
            <span v-if="conFecha(i)" data-testid="fecha-eje" class="absolute top-0 whitespace-nowrap"
                  :class="[i > periodos.length * 0.8 ? 'right-0' : 'left-0', soloAncho(i) ? 'hidden sm:block' : '']">{{ p.eje }}</span>
          </div>
        </div>
      </div>
    </div>
    <p class="sr-only" aria-live="polite" data-testid="anuncio">{{ anuncio }}</p>

    <div v-if="verTabla" class="mt-3 overflow-x-auto">
      <table data-testid="tabla-tiempo" class="w-full text-xs tabular-nums">
        <thead>
          <tr class="text-left text-text3">
            <th scope="col" class="py-1 pr-2 font-semibold">Periodo</th>
            <th scope="col" class="px-2 py-1 text-right font-semibold">Ventas</th>
            <th scope="col" class="px-2 py-1 text-right font-semibold">Suma a la meta</th>
            <th scope="col" class="px-2 py-1 text-right font-semibold">No suma</th>
            <th scope="col" class="py-1 pl-2 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in periodos" :key="p.clave" data-testid="fila-tiempo" class="border-t border-text3/10 text-text2">
            <td class="whitespace-nowrap py-1 pr-2">{{ p.titulo }}</td>
            <td class="px-2 py-1 text-right">{{ fmtNumero(p.ventas) }}</td>
            <td class="px-2 py-1 text-right">{{ fmtCOP(p.meta) }}</td>
            <td class="px-2 py-1 text-right">{{ fmtCOP(p.fuera_meta) }}</td>
            <td class="py-1 pl-2 text-right">{{ fmtCOP(p.total) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
