<script setup>
/**
 * VerFirmaModal.vue — muestra la firma del cliente de una gestión presencial
 * (spec 2026-11-30, bloque 4). La imagen se pide al abrir: el historial solo trae
 * quién firmó y cuándo.
 */
import { ref, watch } from 'vue';
import { gestionesApi } from '@/api/gestionesApi';
import { fmtFechaHora } from '@/utils/format';
import BaseModal from '@/components/ui/BaseModal.vue';

const props = defineProps({
  open: { type: Boolean, required: true },
  gestId: { type: [Number, String], required: true }
});
const emit = defineEmits(['close']);

const estado = ref('cargando'); // cargando | lista | error
const firma = ref(null);
let pedido = 0; // solo se aplica la respuesta de la última apertura

async function cargar() {
  const mio = ++pedido;
  estado.value = 'cargando';
  firma.value = null;
  try {
    const r = await gestionesApi.firma(props.gestId);
    if (mio !== pedido) return;
    firma.value = r.data;
    estado.value = 'lista';
  } catch {
    if (mio !== pedido) return;
    estado.value = 'error';
  }
}

watch(() => props.open, (abierta) => { if (abierta) cargar(); }, { immediate: true });
</script>

<template>
  <BaseModal :open="open" title="Firma del cliente" max-width="max-w-md" cierra-afuera @close="emit('close')">
    <p v-if="estado === 'cargando'" data-testid="firma-cargando" class="text-sm text-text3">Cargando firma…</p>
    <p v-else-if="estado === 'error'" data-testid="firma-error" role="alert" class="text-sm text-danger">No se pudo cargar la firma.</p>
    <figure v-else class="space-y-2">
      <img :src="firma.imagen" :alt="`Firma de ${firma.nombre}`" class="w-full bg-white border border-text3/20 rounded-sv" />
      <figcaption data-testid="firma-pie" class="text-sm text-text2">Firmada por {{ firma.nombre }} · {{ fmtFechaHora(firma.fecha) }}</figcaption>
    </figure>
  </BaseModal>
</template>
