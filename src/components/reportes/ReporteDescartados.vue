<script setup>
/**
 * ReporteDescartados.vue — clientes de Prenecesidad que hoy siguen descartados y cuyo descarte
 * cayó en el rango (spec 2026-12-09), con motivo y observación. Los chips muestran el conteo
 * por motivo del rango completo y sirven de filtro. De a 50 con "Cargar más".
 */
import { ref, computed, watch } from 'vue';
import { reportesApi } from '@/api/reportesApi';
import { useReportePaginado } from '@/composables/useReportePaginado';
import { MOTIVOS_NO_COMPRA, SIN_MOTIVO, nombreMotivoNoCompra } from '@/utils/motivosNoCompra';
import { fmtFechaHora, fmtNumero } from '@/utils/format';

import BaseButton from '@/components/ui/BaseButton.vue';
import FiltroAsesor from '@/components/reportes/FiltroAsesor.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true }
});

const LIMITE = 50;
const CORTE_OBSERVACION = 160;
const COLUMNAS = 'md:grid md:grid-cols-[8rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto] md:gap-x-3 md:items-start';

const motivo = ref('todos');
const asesor = ref('todos');
const viendo = ref(null);          // fila cuyo historial está abierto
const abiertas = ref(new Set());   // prosp_id con la observación completa a la vista

const { items, datos, pagina, hayMas, cargando, error, siguiente, reiniciar } = useReportePaginado(async (page) => {
  const params = { desde: props.desde, hasta: props.hasta, page, limit: LIMITE };
  if (motivo.value !== 'todos') params.motivo = motivo.value;
  if (asesor.value !== 'todos') params.asesor_id = Number(asesor.value);
  return (await reportesApi.prenecDescartados(params)).data;
});

// Al montarse y con cada cambio de rango o de filtro, la lista vuelve a la página 1.
watch(() => [props.desde, props.hasta, motivo.value, asesor.value], () => {
  abiertas.value = new Set();
  reiniciar();
}, { immediate: true });

// Todos, los motivos conocidos en su orden, los que GenFlow no conoce y "Sin motivo".
// Un motivo sin clientes en el rango no sale, salvo que sea el elegido.
const chips = computed(() => {
  const conteos = datos.value?.motivos || [];
  const porCodigo = new Map(conteos.map((m) => [m.codigo ?? SIN_MOTIVO, m.total]));
  const conocidos = MOTIVOS_NO_COMPRA.map((m) => m.codigo);
  const otros = conteos.map((m) => m.codigo).filter((c) => c && !conocidos.includes(c));
  const visible = (c) => (porCodigo.get(c) || 0) > 0 || motivo.value === c;
  const total = conteos.reduce((s, m) => s + m.total, 0);
  return [
    { codigo: 'todos', nombre: 'Todos', total },
    ...[...conocidos, ...otros].filter(visible)
      .map((c) => ({ codigo: c, nombre: nombreMotivoNoCompra(c), total: porCodigo.get(c) || 0 })),
    ...(visible(SIN_MOTIVO) ? [{ codigo: SIN_MOTIVO, nombre: 'Sin motivo', total: porCodigo.get(SIN_MOTIVO) || 0 }] : [])
  ];
});

function elegirMotivo(codigo) {
  motivo.value = codigo === 'todos' || codigo === motivo.value ? 'todos' : codigo;
}

function observacionDe(f) {
  const o = f.observacion;
  if (!o) return '—';
  return o.length > CORTE_OBSERVACION && !abiertas.value.has(f.prosp_id) ? `${o.slice(0, CORTE_OBSERVACION)}…` : o;
}

function alternar(id) {
  const s = new Set(abiertas.value);
  if (s.has(id)) s.delete(id); else s.add(id);
  abiertas.value = s;
}

const totalTexto = (n) => `${fmtNumero(n)} ${n === 1 ? 'descartado' : 'descartados'}`;
</script>

<template>
  <section>
    <div class="flex flex-wrap gap-2 mb-3" role="group" aria-label="Motivo de no compra">
      <button v-for="c in chips" :key="c.codigo" type="button"
              :data-testid="`chip-motivo-${c.codigo}`" :aria-pressed="motivo === c.codigo ? 'true' : 'false'"
              class="px-3 py-1 rounded-full border text-xs font-semibold transition-colors"
              :class="motivo === c.codigo ? 'border-gold bg-gold/10 text-gold' : 'border-text3/20 text-text2 hover:border-gold hover:text-gold'"
              @click="elegirMotivo(c.codigo)">{{ c.nombre }} ({{ fmtNumero(c.total) }})</button>
    </div>
    <div class="flex flex-wrap items-end gap-3 mb-4">
      <FiltroAsesor v-model="asesor" :asesores="datos?.asesores || []" />
    </div>

    <p v-if="pagina > 0" data-testid="descartados-total" class="text-sm font-semibold text-text2 mb-2">
      {{ totalTexto(datos?.total || 0) }}
    </p>

    <p v-if="cargando && !items.length" data-testid="descartados-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="descartados-vacio" class="text-sm text-text3">
      No hay descartados en este rango
    </p>

    <ul v-if="items.length" data-testid="descartados-lista" class="divide-y divide-text3/10 rounded-sv border border-text3/15 bg-white">
      <li aria-hidden="true" class="hidden px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text3" :class="COLUMNAS">
        <span>Descartado</span><span>Cliente</span><span>Asesor</span><span>Motivo</span><span>Observación</span><span></span>
      </li>
      <li v-for="f in items" :key="f.prosp_id" :data-testid="`fila-descartado-${f.prosp_id}`"
          class="grid gap-1 px-3 py-3 text-sm" :class="COLUMNAS">
        <div class="text-text3"><span class="md:hidden text-text3">Descartado: </span><span>{{ fmtFechaHora(f.descartado_en) }}</span></div>
        <div>
          <div class="font-semibold text-text1">{{ f.cliente?.nombre || 'Sin nombre' }}</div>
          <div class="text-xs text-text3">{{ f.cliente?.telefono || '—' }}</div>
        </div>
        <div><span class="md:hidden text-text3">Asesor: </span><span data-testid="asesor">{{ f.asesor?.nombre || 'Sin asignar' }}</span></div>
        <div class="font-semibold text-text2"><span class="md:hidden text-text3">Motivo: </span><span data-testid="motivo">{{ f.motivo ? nombreMotivoNoCompra(f.motivo) : 'Sin motivo' }}</span></div>
        <div class="text-text2 whitespace-pre-line break-words">
          <span class="md:hidden text-text3">Observación: </span>
          <span :data-testid="`observacion-${f.prosp_id}`">{{ observacionDe(f) }}</span>
          <button v-if="(f.observacion || '').length > CORTE_OBSERVACION" type="button"
                  :data-testid="`ver-mas-${f.prosp_id}`" class="ml-1 text-xs font-semibold text-gold"
                  @click="alternar(f.prosp_id)">{{ abiertas.has(f.prosp_id) ? 'ver menos' : 'ver más' }}</button>
        </div>
        <div>
          <BaseButton variant="secondary" size="sm" :data-testid="`btn-gestiones-${f.prosp_id}`" @click="viendo = f">
            Ver gestiones
          </BaseButton>
        </div>
      </li>
    </ul>

    <div v-if="error" data-testid="descartados-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="descartados-reintentar"
                  :loading="cargando" @click="siguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="btn-cargar-mas"
                  :loading="cargando" @click="siguiente">Cargar más</BaseButton>
    </div>

    <GestionesClienteModal :open="!!viendo" :prosp-id="viendo?.prosp_id ?? null"
                           :cliente="viendo?.cliente?.nombre || ''" @close="viendo = null" />
  </section>
</template>
