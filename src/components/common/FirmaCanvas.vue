<script setup>
/**
 * FirmaCanvas.vue — recuadro para que el cliente firme con el dedo, un lápiz o el mouse
 * (spec 2026-11-30, bloque 4). Entrega la firma como PNG (data URL) por v-model al
 * soltar cada trazo; '' si está vacío. La resolución interna es fija (600 × 300, proporción 2:1,
 * la misma del recuadro en pantalla para que el trazo no se estire) para que el PNG sea
 * pequeño sin importar el tamaño de la pantalla.
 */
import { ref, watch, onMounted } from 'vue';

const props = defineProps({
  modelValue: { type: String, default: '' }
});
const emit = defineEmits(['update:modelValue']);

const ANCHO_INTERNO = 600;
const ALTO_INTERNO = 300;

const lienzo = ref(null);
let ctx = null;
let dibujando = false;
let punteroActivo = null; // un solo dedo a la vez

function borrar() {
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ANCHO_INTERNO, ALTO_INTERNO);
}

function preparar() {
  ctx = lienzo.value?.getContext('2d') || null;
  if (!ctx) return;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  borrar();
}

// De la posición en pantalla a la resolución interna del lienzo.
function punto(e) {
  const r = lienzo.value.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / (r.width || ANCHO_INTERNO)) * ANCHO_INTERNO,
    y: ((e.clientY - r.top) / (r.height || ALTO_INTERNO)) * ALTO_INTERNO
  };
}

function empezar(e) {
  if (!ctx) return;
  if (e.isPrimary === false) return;
  if (e.button !== undefined && e.button !== 0) return;
  dibujando = true;
  punteroActivo = e.pointerId;
  try { lienzo.value.setPointerCapture(e.pointerId); } catch { /* sin captura, el trazo sigue igual */ }
  const { x, y } = punto(e);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 0.1, y + 0.1); // un toque deja un punto
  ctx.stroke();
}

function mover(e) {
  if (!dibujando || e.pointerId !== punteroActivo) return;
  const { x, y } = punto(e);
  ctx.lineTo(x, y);
  ctx.stroke();
}

function terminar(e) {
  if (!dibujando || e?.pointerId !== punteroActivo) return;
  dibujando = false;
  punteroActivo = null;
  emit('update:modelValue', lienzo.value.toDataURL('image/png'));
}

function limpiar() {
  borrar();
  emit('update:modelValue', '');
}

watch(() => props.modelValue, (valor) => { if (!valor) borrar(); });
onMounted(preparar);
</script>

<template>
  <div>
    <div class="flex items-center justify-between min-h-[1.25rem] mb-1">
      <span v-if="modelValue" data-testid="firma-registrada" class="text-xs font-semibold text-sage">✓ Firma registrada</span>
      <button v-if="modelValue" type="button" data-testid="limpiar-firma"
              class="text-xs text-danger hover:underline" @click="limpiar">Limpiar</button>
    </div>
    <div class="relative rounded-sv border-2 overflow-hidden"
         :class="modelValue ? 'border-sage' : 'border-dashed border-text3/40'">
      <canvas ref="lienzo" :width="ANCHO_INTERNO" :height="ALTO_INTERNO"
              aria-label="Recuadro para la firma del cliente"
              class="block w-full h-auto bg-white cursor-crosshair"
              :style="{ aspectRatio: `${ANCHO_INTERNO} / ${ALTO_INTERNO}`, touchAction: 'none' }"
              @pointerdown.prevent="empezar" @pointermove.prevent="mover"
              @pointerup="terminar" @pointerleave="terminar" @pointercancel="terminar" />
      <div v-if="!modelValue" data-testid="firme-aqui"
           class="absolute inset-0 flex items-center justify-center pointer-events-none text-sm text-text3 select-none">✍️ Firme aquí</div>
    </div>
  </div>
</template>
