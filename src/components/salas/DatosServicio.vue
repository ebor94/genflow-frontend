<script setup>
/**
 * DatosServicio.vue — plan, exequias, destino final y observaciones de un
 * homenaje en sala (spec 2026-11-30, bloque 3). Solo muestra: los datos llegan
 * de GET /sv/salas/homenajes/servicios. Sin servicio y sin cargar no pinta
 * nada: en ese caso la pantalla ya muestra el aviso de la falla.
 */
import { ref, computed } from 'vue';
import dayjs from 'dayjs';
import 'dayjs/locale/es';

const props = defineProps({
  servicio: { type: Object, default: null },
  cargando: { type: Boolean, default: false }
});

const LARGO_OBSERVACIONES = 160;
const LINEAS_OBSERVACIONES = 3;

const abierto = ref(false);

function fechaCorta(fecha) {
  if (!fecha) return '';
  const dia = dayjs(fecha);
  const hoy = dayjs();
  if (dia.isSame(hoy, 'day')) return 'hoy';
  if (dia.isSame(hoy.add(1, 'day'), 'day')) return 'mañana';
  return dia.locale('es').format('ddd D MMM');
}

function lineaExequia(e) {
  const linea = [e.tipo, fechaCorta(e.fecha), e.hora, e.lugar].filter(Boolean).join(' · ');
  return e.origen === 'ERP' ? `${linea} (ERP)` : linea;
}

const exequias = computed(() => (props.servicio?.exequias || []).map(lineaExequia));

const destino = computed(() => {
  const d = props.servicio?.destino_final;
  return d ? [d.tipo, d.lugar].filter(Boolean).join(' — ') : '';
});

const observacionLarga = computed(() => {
  const t = props.servicio?.observaciones || '';
  return t.length > LARGO_OBSERVACIONES || t.split('\n').length > LINEAS_OBSERVACIONES;
});

const vacio = computed(() => {
  const s = props.servicio;
  return !s.convenio && !s.tipo_servicio && !exequias.value.length && !destino.value && !s.observaciones;
});
</script>

<template>
  <p v-if="cargando && !servicio" data-testid="servicio-cargando" class="text-xs text-text3 italic">
    Cargando datos del servicio…
  </p>
  <div v-else-if="servicio" data-testid="datos-servicio" class="text-xs text-text2 space-y-1">
    <p v-if="vacio" class="text-text3">Sin datos del servicio</p>
    <template v-else>
      <div v-if="servicio.convenio" data-testid="servicio-convenio">
        <span class="text-text3">Convenio:</span> {{ servicio.convenio }}
      </div>
      <div v-if="servicio.tipo_servicio" data-testid="servicio-tipo">
        <span class="text-text3">Tipo de servicio:</span> {{ servicio.tipo_servicio }}
      </div>
      <div v-if="exequias.length" data-testid="servicio-exequias">
        <span class="text-text3">Exequias:</span> <ul class="space-y-0.5">
          <li v-for="(linea, i) in exequias" :key="i">{{ linea }}</li>
        </ul>
      </div>
      <div v-if="destino" data-testid="servicio-destino">
        <span class="text-text3">Destino final:</span> {{ destino }}
      </div>
      <div v-if="servicio.observaciones" data-testid="servicio-observaciones">
        <span class="text-text3">Observaciones:</span> <p class="whitespace-pre-line break-words" :class="{ 'line-clamp-3': observacionLarga && !abierto }">{{ servicio.observaciones }}</p>
        <button v-if="observacionLarga" type="button" data-testid="ver-mas"
                class="text-sage font-semibold"
                :aria-expanded="abierto ? 'true' : 'false'"
                @click="abierto = !abierto">{{ abierto ? 'Ver menos' : 'Ver más' }}</button>
      </div>
    </template>
  </div>
</template>
