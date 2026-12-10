<script setup>
/**
 * HistorialItem.vue — item de timeline de gestión inmutable.
 */
import { ref, computed } from 'vue';
import { fmtFecha, fmtFechaHora, fmtRelativo } from '@/utils/format';
import { iconoCanal } from '@/utils/canales';
import { nombreMotivoNoCompra } from '@/utils/motivosNoCompra';
import VerFirmaModal from '@/components/common/VerFirmaModal.vue';

const props = defineProps({
  gestion: { type: Object, required: true },
  // Desde Salas se apaga: quien ve la sala no siempre tiene al cliente en su alcance,
  // y la imagen de la firma solo sale para quien lo tiene (spec 2026-12-03).
  conVerFirma: { type: Boolean, default: true },
  // En la ventana del supervisor la fecha exacta importa más que "hace 3 días" (spec 2026-12-10).
  fechaCompleta: { type: Boolean, default: false }
});

const color = computed(() => {
  const r = props.gestion.resultado;
  if (!r) return '#8A6A52';
  return r.resultado_es_positivo ? '#2A6E47' : '#B83227';
});

const icono = computed(() => iconoCanal(props.gestion.gest_canal));

const verFirma = ref(false);
</script>

<template>
  <div class="relative pl-8 pb-5 border-l-2"
       :style="`border-left-color: ${color}33`">
    <div class="absolute -left-2 top-0 w-4 h-4 rounded-full flex items-center justify-center text-[10px] bg-white border-2"
         :style="`border-color: ${color}; color: ${color}`">
      {{ icono }}
    </div>
    <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span class="font-semibold text-text1">{{ gestion.resultado?.resultado_nombre || 'Gestión' }}</span>
      <span v-if="gestion.estadoNuevo" class="text-xs px-2 py-0.5 rounded-full"
            :style="`background:${gestion.estadoNuevo.estado_color_hex}1f; color:${gestion.estadoNuevo.estado_color_hex}`">
        → {{ gestion.estadoNuevo.estado_nombre }}
      </span>
      <span class="text-xs text-text3 ml-auto" data-testid="fecha-gestion" :title="fmtFechaHora(gestion.gest_fecha_hora)">
        {{ fechaCompleta ? fmtFechaHora(gestion.gest_fecha_hora) : fmtRelativo(gestion.gest_fecha_hora) }}
      </span>
    </div>
    <p v-if="gestion.gest_comentario" class="text-sm text-text2 mt-1 whitespace-pre-line">{{ gestion.gest_comentario }}</p>
    <p v-if="gestion.gest_motivo_no_compra" data-testid="motivo-no-compra" class="text-xs text-text2 mt-1">Motivo de no compra: {{ nombreMotivoNoCompra(gestion.gest_motivo_no_compra) }}</p>
    <div class="text-xs text-text3 mt-1 flex items-center gap-2">
      <span v-if="gestion.asesor">por {{ gestion.asesor.usr_nombre }} {{ gestion.asesor.usr_apellido }}</span>
      <span v-if="gestion.gest_canal === 'visita_sala'">· Visita en sala</span>
      <span v-if="gestion.gest_duracion_seg">· {{ Math.floor(gestion.gest_duracion_seg / 60) }}m {{ gestion.gest_duracion_seg % 60 }}s</span>
      <span v-if="gestion.gest_prox_fecha">· próx: {{ fmtFecha(gestion.gest_prox_fecha) }} {{ gestion.gest_prox_hora?.slice(0,5) || '' }}</span>
    </div>
    <div v-if="gestion.firma" class="text-xs text-text3 mt-1 flex flex-wrap items-center gap-2">
      <span data-testid="firmada-por">✍️ Firmada por {{ gestion.firma.gf_nombre }}</span>
      <button v-if="conVerFirma" type="button" data-testid="ver-firma" class="text-sage font-semibold hover:underline"
              @click="verFirma = true">Ver firma</button>
    </div>
    <VerFirmaModal v-if="gestion.firma && conVerFirma" :open="verFirma" :gest-id="gestion.gest_id" @close="verFirma = false" />
  </div>
</template>
