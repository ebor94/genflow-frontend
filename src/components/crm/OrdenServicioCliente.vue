<script setup>
/**
 * OrdenServicioCliente.vue — datos de la orden de servicio del ERP que el asesor
 * anotó en el prospecto (spec 2026-12-01): los mismos de las tarjetas de salas
 * (DatosServicio), el ser querido y el contratante (el titular) de la orden, y el
 * solicitante: el del ERP o, si el ERP no lo tiene, el de H360 (spec 2026-12-24).
 * Las personas las decide el backend.
 *
 *   <OrdenServicioCliente :prosp-id="p.prosp_id" :contrato="p.prosp_orden_servicio" />
 *
 * Pide GET /prospectos/:id/orden-servicio al montarse y cada vez que cambia el
 * número. Si algo falla, avisa y deja reintentar: el resto de la ficha sigue igual.
 */
import { ref, computed, watch } from 'vue';
import { prospectosApi } from '@/api/prospectosApi';
import DatosServicio from '@/components/salas/DatosServicio.vue';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  prospId:  { type: Number, required: true },
  contrato: { type: String, required: true }
});

const AVISO_ERP = 'No se pudieron leer los datos del ERP.';
const AVISO_FALLA = 'No se pudieron cargar los datos de la orden.';

const datos = ref(null);
const cargando = ref(false);
const aviso = ref(null);
let pedido = 0;   // solo se aplica la respuesta de la última petición

// Reintentar conserva lo que ya se ve (por ejemplo, las exequias de H360) hasta
// que llega la respuesta nueva.
async function cargar() {
  const este = ++pedido;
  cargando.value = true;
  try {
    const r = (await prospectosApi.ordenServicio(props.prospId)).data;
    if (este !== pedido) return;
    datos.value = r || null;
    aviso.value = r?.erp_error ? AVISO_ERP : null;
  } catch {
    if (este !== pedido) return;
    aviso.value = AVISO_FALLA;
  } finally {
    if (este === pedido) cargando.value = false;
  }
}

// Otro cliente u otro número: lo anterior ya no vale.
watch(() => [props.prospId, props.contrato], () => {
  datos.value = null;
  aviso.value = null;
  cargar();
}, { immediate: true });

const noEncontrada = computed(() => datos.value?.encontrada === false);
// Si el ERP no conoce la orden, solo se muestran datos si H360 tiene exequias.
const mostrarServicio = computed(() => !noEncontrada.value || !!datos.value?.servicio?.exequias?.length);
</script>

<template>
  <section class="sv-card p-4 mb-4" data-testid="orden-servicio">
    <h3 data-testid="orden-titulo" class="text-xs text-text3 uppercase tracking-wide mb-2">Contrato {{ contrato }}</h3>

    <div v-if="aviso" data-testid="aviso-orden" role="status"
         class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ aviso }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="reintentar-orden"
                  :loading="cargando" @click="cargar">Reintentar</BaseButton>
    </div>

    <p v-if="noEncontrada" data-testid="orden-no-encontrada" class="text-sm text-text2 mb-2">
      El ERP no tiene la orden {{ contrato }}. Revisa el número.
    </p>

    <div v-if="datos?.ser_querido" data-testid="orden-ser-querido" class="text-sm mb-1">
      <span class="text-text3">Ser querido:</span> {{ datos.ser_querido }}
    </div>

    <DatosServicio v-if="mostrarServicio" :servicio="datos?.servicio || null" :cargando="cargando" />

    <div v-if="datos?.contratante" data-testid="orden-contratante" class="text-sm mt-1">
      <span class="text-text3">Contratante:</span>
      {{ datos.contratante.nombre || 'Sin nombre registrado' }}
      <span v-if="datos.contratante.telefono" class="text-text3">· {{ datos.contratante.telefono }}</span>
    </div>

    <div v-if="datos?.solicitante" data-testid="orden-solicitante" class="text-sm mt-1">
      <span class="text-text3">Solicitante:</span>
      {{ datos.solicitante.nombre || 'Sin nombre registrado' }}
      <span v-if="datos.solicitante.telefono" class="text-text3">· {{ datos.solicitante.telefono }}</span>
    </div>
  </section>
</template>
