<script setup>
/**
 * ReporteNuevos.vue — clientes de Prenecesidad creados en el rango (spec 2026-12-09), con su
 * origen (asesor o lista cargada), cuántas gestiones tienen y la última. De a 50 con "Cargar más".
 * Cada fila es una sola marca: tabla en pantallas anchas y tarjeta en las angostas.
 */
import { ref, watch } from 'vue';
import { reportesApi } from '@/api/reportesApi';
import { useReportePaginado } from '@/composables/useReportePaginado';
import { fmtFechaHora, fmtNumero } from '@/utils/format';

import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import StatusPill from '@/components/common/StatusPill.vue';
import FiltroAsesor from '@/components/reportes/FiltroAsesor.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true }
});

const LIMITE = 50;
const ORIGENES = [
  { value: 'todos',  label: 'Todos' },
  { value: 'asesor', label: 'Registrados por asesor' },
  { value: 'lista',  label: 'De listas cargadas' }
];
const COLUMNAS = 'md:grid md:grid-cols-[8rem_minmax(0,1.3fr)_minmax(0,1fr)_7rem_minmax(0,1fr)_4.5rem_minmax(0,1.6fr)_auto] md:gap-x-3 md:items-center';

const origen = ref('todos');
const asesor = ref('todos');
const viendo = ref(null); // fila cuyo historial está abierto

const { items, datos, pagina, hayMas, cargando, error, siguiente, reiniciar } = useReportePaginado(async (page) => {
  const params = { desde: props.desde, hasta: props.hasta, origen: origen.value, page, limit: LIMITE };
  if (asesor.value !== 'todos') params.asesor_id = Number(asesor.value);
  return (await reportesApi.prenecNuevos(params)).data;
});

// Al montarse y con cada cambio de rango o de filtro, la lista vuelve a la página 1.
watch(() => [props.desde, props.hasta, origen.value, asesor.value], () => reiniciar(), { immediate: true });

const origenDe = (f) => (f.origen?.tipo === 'lista' ? (f.origen.lista_nombre || 'Lista cargada') : 'Asesor');
const ultimaDe = (g) => [fmtFechaHora(g.fecha_hora), g.asesor_nombre || 'Sin asesor', g.resultado_nombre || 'Sin resultado'].join(' · ');
const totalTexto = (n) => `${fmtNumero(n)} ${n === 1 ? 'cliente nuevo' : 'clientes nuevos'}`;
</script>

<template>
  <section>
    <div class="flex flex-wrap items-end gap-3 mb-4">
      <BaseSelect v-model="origen" label="Origen" :options="ORIGENES" data-testid="filtro-origen" class="w-56" />
      <FiltroAsesor v-model="asesor" :asesores="datos?.asesores || []" />
    </div>

    <p v-if="pagina > 0" data-testid="nuevos-total" class="text-sm font-semibold text-text2 mb-2">
      {{ totalTexto(datos?.total || 0) }}
    </p>

    <p v-if="cargando && !items.length" data-testid="nuevos-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="nuevos-vacio" class="text-sm text-text3">
      No hay clientes nuevos en este rango
    </p>

    <ul v-if="items.length" data-testid="nuevos-lista" class="divide-y divide-text3/10 rounded-sv border border-text3/15 bg-white">
      <li aria-hidden="true" class="hidden px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text3" :class="COLUMNAS">
        <span>Creado</span><span>Cliente</span><span>Asesor</span><span>Estado</span>
        <span>Origen</span><span>Gestiones</span><span>Última gestión</span><span></span>
      </li>
      <li v-for="f in items" :key="f.prosp_id" :data-testid="`fila-nuevo-${f.prosp_id}`"
          class="grid gap-1 px-3 py-3 text-sm" :class="COLUMNAS">
        <div class="text-text3"><span class="md:hidden text-text3">Creado: </span><span>{{ fmtFechaHora(f.creado_en) }}</span></div>
        <div>
          <div class="font-semibold text-text1">{{ f.cliente?.nombre || 'Sin nombre' }}</div>
          <div class="text-xs text-text3">{{ f.cliente?.telefono || '—' }}</div>
        </div>
        <div><span class="md:hidden text-text3">Asesor: </span><span data-testid="asesor">{{ f.asesor?.nombre || 'Sin asignar' }}</span></div>
        <div><StatusPill v-if="f.estado?.nombre" :label="f.estado.nombre" :color-hex="f.estado.color || undefined" /></div>
        <div class="text-text2"><span class="md:hidden text-text3">Origen: </span><span data-testid="origen">{{ origenDe(f) }}</span></div>
        <div><span class="md:hidden text-text3">Gestiones: </span><span data-testid="gestiones-total">{{ f.gestiones_total }}</span></div>
        <div class="text-text2">
          <span class="md:hidden text-text3">Última gestión: </span>
          <span data-testid="ultima-gestion">
            <template v-if="f.ultima_gestion">{{ ultimaDe(f.ultima_gestion) }}</template>
            <template v-else>Sin gestiones</template>
          </span>
        </div>
        <div>
          <BaseButton variant="secondary" size="sm" :data-testid="`btn-gestiones-${f.prosp_id}`" @click="viendo = f">
            Ver gestiones
          </BaseButton>
        </div>
      </li>
    </ul>

    <div v-if="error" data-testid="nuevos-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="nuevos-reintentar"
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
