<script setup>
/**
 * ReportesPrenec.vue — reportes de Prenecesidad para jefes y supervisores (spec 2026-12-09):
 * clientes nuevos, descartados, salas de velación (spec 2026-12-10) y ventas (spec 2026-12-11)
 * de un rango. Solo está montada la pestaña abierta; al cambiar de pestaña, sus filtros vuelven
 * a empezar y el rango se mantiene.
 * El asesor (spec 2026-12-22) ve "Mis ventas": solo el reporte de ventas de lo suyo, sin pestañas.
 */
import { ref, computed } from 'vue';
import { diaLocal } from '@/utils/format';
import { useAuthStore } from '@/stores/useAuthStore';

import BaseInput from '@/components/ui/BaseInput.vue';
import ReporteNuevos from '@/components/reportes/ReporteNuevos.vue';
import ReporteDescartados from '@/components/reportes/ReporteDescartados.vue';
import ReporteSalas from '@/components/reportes/ReporteSalas.vue';
import ReporteVentas from '@/components/reportes/ReporteVentas.vue';

// Mismos atajos que el Panel supervisor, sin el trimestre.
const PRESETS = [
  { label: 'Hoy',     dias: 0,  testid: 'preset-hoy' },
  { label: '7 días',  dias: 6,  testid: 'preset-7' },
  { label: '30 días', dias: 29, testid: 'preset-30' }
];
const PESTANAS = [
  { id: 'nuevos',      label: 'Clientes nuevos' },
  { id: 'descartados', label: 'Descartados' },
  { id: 'salas',       label: 'Salas de velación' },
  { id: 'ventas',      label: 'Ventas' }
];

// Mismos límites que el backend, contando los dos extremos: 366 días; en Salas de velación, 92.
const MAX_DIAS = 366;
const MAX_DIAS_SALAS = 92;

// Jefes y supervisores (la misma lista del menú) ven las cuatro pestañas; los demás, solo sus ventas.
const ROLES_JEFES = ['SUPER_ADMIN', 'GERENTE_GENERAL', 'DIRECTOR_COMERCIAL', 'ADMIN_AREA', 'JEFE_PAP', 'SUPERVISOR', 'COORDINADOR_PREVISION'];

const auth = useAuthStore();
const esJefe = computed(() => ROLES_JEFES.includes(auth.rolCodigo));

const hoy = diaLocal();
const desde = ref(hoy);
const hasta = ref(hoy);
const tab = ref(esJefe.value ? 'nuevos' : 'ventas');

function aplicarPreset(dias) {
  const fin = new Date();
  desde.value = diaLocal(new Date(fin.getTime() - dias * 86400000));
  hasta.value = diaLocal(fin);
}

// Sin las dos fechas, con el rango al revés o pasado del límite, no se consulta.
const aviso = computed(() => {
  if (!desde.value || !hasta.value) return 'Escoge las fechas Desde y Hasta';
  if (desde.value > hasta.value) return 'La fecha Desde no puede ser mayor que Hasta';
  const dias = Math.round((Date.parse(hasta.value) - Date.parse(desde.value)) / 86400000) + 1;
  if (tab.value === 'salas' && dias > MAX_DIAS_SALAS) return `En Salas de velación el rango no puede pasar de ${MAX_DIAS_SALAS} días`;
  if (dias > MAX_DIAS) return `El rango no puede pasar de ${MAX_DIAS} días`;
  return '';
});
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24">
    <header class="mb-5">
      <h1 class="font-serif text-3xl text-brown-deep mb-3">{{ esJefe ? 'Reportes de Prenecesidad' : 'Mis ventas' }}</h1>
      <div class="flex gap-2 items-end flex-wrap mb-3">
        <BaseInput v-model="desde" type="date" label="Desde" data-testid="rango-desde" />
        <BaseInput v-model="hasta" type="date" label="Hasta" data-testid="rango-hasta" />
      </div>
      <div class="flex items-center gap-2 flex-wrap text-xs">
        <span class="text-text3">Rango rápido:</span>
        <button v-for="p in PRESETS" :key="p.label" type="button" :data-testid="p.testid"
                class="px-3 py-1 rounded-full border border-text3/20 hover:border-gold hover:text-gold transition-colors text-text2 font-semibold"
                @click="aplicarPreset(p.dias)">{{ p.label }}</button>
      </div>
      <p v-if="aviso" data-testid="rango-aviso" role="alert"
         class="mt-3 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">{{ aviso }}</p>
    </header>

    <div v-if="esJefe" class="border-b border-text3/15 flex gap-1 mb-5 overflow-x-auto" role="tablist">
      <button v-for="p in PESTANAS" :key="p.id" type="button" role="tab"
              :data-testid="`tab-${p.id}`" :aria-selected="tab === p.id ? 'true' : 'false'"
              class="px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors whitespace-nowrap"
              :class="tab === p.id ? 'border-gold text-gold' : 'border-transparent text-text3 hover:text-text2'"
              @click="tab = p.id">{{ p.label }}</button>
    </div>

    <template v-if="!aviso">
      <ReporteVentas v-if="!esJefe" :desde="desde" :hasta="hasta" propias />
      <ReporteNuevos v-else-if="tab === 'nuevos'" :desde="desde" :hasta="hasta" />
      <ReporteDescartados v-else-if="tab === 'descartados'" :desde="desde" :hasta="hasta" />
      <ReporteSalas v-else-if="tab === 'salas'" :desde="desde" :hasta="hasta" />
      <ReporteVentas v-else :desde="desde" :hasta="hasta" />
    </template>
  </div>
</template>
