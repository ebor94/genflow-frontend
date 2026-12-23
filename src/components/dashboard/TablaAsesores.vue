<script setup>
import { computed } from 'vue';
import { fmtCOP } from '@/utils/format';

const props = defineProps({
  asesores: { type: Array, default: () => [] }, // filas de reporteEquipo: [{ usuario, snap_* }]
  conVentas: { type: Boolean, default: false }, // el área registra el valor vendido
  // Las vencidas abren su ventana solo en /prenec/supervisor (spec 2026-12-23, 4.5).
  conVencidas: { type: Boolean, default: false }
});
// ver-gestiones (spec 2026-12-10) y ver-vencidas (spec 2026-12-23) llevan la fila.
const emit = defineEmits(['ver-gestiones', 'ver-vencidas']);

// Nombre del asesor para el title y el aria-label de los botones de gestiones y de vencidas.
const nombreDe = (a) => `${a.usuario?.usr_nombre || ''} ${a.usuario?.usr_apellido || ''}`.trim();

// Sin metas cargadas no hay con qué comparar: la columna no se muestra.
const conMeta = computed(() => props.asesores.some((a) => a.snap_meta_contratos > 0));
const columnas = computed(() => 5 + (props.conVentas ? 1 : 0) + (conMeta.value ? 1 : 0));

function pct(v, m) { return m > 0 ? Math.min(100, Math.round((v / m) * 100)) : 0; }
</script>

<template>
  <div class="sv-card overflow-x-auto">
    <table class="w-full text-sm">
      <thead class="bg-cream text-text2">
        <tr>
          <th class="text-left px-4 py-3">Asesor</th>
          <th class="text-right px-4 py-3">Gestiones</th>
          <th class="text-right px-4 py-3">Interesados</th>
          <th class="text-right px-4 py-3">Contratos</th>
          <th v-if="conVentas" class="text-right px-4 py-3">Vendido</th>
          <th class="text-right px-4 py-3">Vencidas</th>
          <th v-if="conMeta" class="text-left  px-4 py-3 min-w-[140px]">Meta %</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-text3/10">
        <tr v-for="a in asesores" :key="a.snap_id">
          <td class="px-4 py-3">
            <div class="font-semibold text-text1">{{ a.usuario?.usr_nombre }} {{ a.usuario?.usr_apellido }}</div>
            <div class="text-xs text-text3">{{ a.usuario?.usr_email }}</div>
          </td>
          <td class="px-4 py-3 text-right">
            <button v-if="a.snap_gestiones_realizadas > 0" type="button"
                    :data-testid="`btn-gestiones-${a.usuario?.usr_id}`"
                    :title="`Ver las gestiones de ${nombreDe(a)}`"
                    :aria-label="`Ver las gestiones de ${nombreDe(a)}`"
                    class="font-semibold text-sage hover:underline"
                    @click="emit('ver-gestiones', a)">{{ a.snap_gestiones_realizadas }}</button>
            <template v-else>{{ a.snap_gestiones_realizadas }}</template>
          </td>
          <td class="px-4 py-3 text-right">{{ a.snap_interesados_nuevos }}</td>
          <td class="px-4 py-3 text-right font-semibold text-sage">{{ a.snap_contratos_cerrados }}</td>
          <td v-if="conVentas" class="px-4 py-3 text-right whitespace-nowrap">{{ fmtCOP(Number(a.snap_valor_vendido_cop || 0)) }}</td>
          <td class="px-4 py-3 text-right" :class="a.snap_vencidas_acumuladas > 0 ? 'text-danger font-semibold' : 'text-text3'">
            <button v-if="conVencidas && a.snap_vencidas_acumuladas > 0" type="button"
                    :data-testid="`btn-vencidas-${a.usuario?.usr_id}`"
                    :title="`Ver las vencidas de ${nombreDe(a)}`"
                    :aria-label="`Ver las vencidas de ${nombreDe(a)}`"
                    class="font-semibold text-danger hover:underline"
                    @click="emit('ver-vencidas', a)">{{ a.snap_vencidas_acumuladas }}</button>
            <template v-else>{{ a.snap_vencidas_acumuladas }}</template>
          </td>
          <td v-if="conMeta" class="px-4 py-3">
            <div class="flex items-center gap-2">
              <div class="flex-1 h-2 rounded-full bg-text3/15 overflow-hidden">
                <div class="h-full rounded-full bg-gold" :style="`width: ${pct(a.snap_contratos_cerrados, a.snap_meta_contratos)}%`"></div>
              </div>
              <span class="text-xs w-12 text-right">{{ pct(a.snap_contratos_cerrados, a.snap_meta_contratos) }}%</span>
            </div>
          </td>
        </tr>
        <tr v-if="!asesores.length"><td :colspan="columnas" class="text-center py-8 text-text3">Sin datos del día.</td></tr>
      </tbody>
    </table>
  </div>
</template>
