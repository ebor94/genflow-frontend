<script setup>
/**
 * AtenderContratanteModal.vue — confirma la atención de un homenaje en sala: se
 * atiende al contratante del ERP (el titular) o, sin él, al solicitante (el del ERP
 * o, sin él, el de H360), con la misma regla del backend (utils/personasSala, spec
 * 2026-12-09 y 2026-12-24).
 * Props: open, homenaje (item de GET /sv/salas/homenajes), servicio (sus datos del
 *        ERP, item de GET /sv/salas/homenajes/servicios)
 * Emit: close, atendido (respuesta de POST …/atender), cerrado (el homenaje ya no está en curso)
 * La validez del teléfono la decide el backend; si responde 422, se piden los datos.
 * Al escribir datos se manda también el origen ('ERP' | 'ERP_SOLICITANTE' | 'H360') de
 * la persona mostrada: lo escrito solo completa a esa persona. Si el backend responde
 * PERSONA_CAMBIO (el ERP contestó distinto), se emite cerrado para recargar la pantalla.
 */
import { ref, computed, watch } from 'vue';
import { salasApi } from '@/api/salasApi';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';
import { personasSala } from '@/utils/personasSala';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  open: { type: Boolean, required: true },
  homenaje: { type: Object, default: null },
  servicio: { type: Object, default: null }
});
const emit = defineEmits(['close', 'atendido', 'cerrado']);

const toast = useToastStore();
const { notify, extract } = useApiError();

const CODIGOS_DATOS = ['NOMBRE_REQUERIDO', 'TELEFONO_REQUERIDO'];
// PERSONA_CAMBIO: el ERP contestó distinto de lo que muestra la pantalla; se cierra y se
// recarga para ver a quién se atiende.
const CODIGOS_CERRADO = ['HOMENAJE_CERRADO', 'HOMENAJE_NO_ENCONTRADO', 'PERSONA_CAMBIO'];

const nombre = ref('');
const telefono = ref('');
const pedirDatos = ref(false);
const guardando = ref(false);

const personas = computed(() => personasSala(props.homenaje, props.servicio));
const aAtender = computed(() => personas.value.aAtender);
const rol = computed(() => (aAtender.value.origen === 'ERP' ? 'contratante' : 'solicitante'));
const faltanDatos = computed(() => !aAtender.value.nombre || !aAtender.value.telefono);
const mostrarCampos = computed(() => faltanDatos.value || pedirDatos.value);

watch(() => props.open, (abierto) => {
  if (!abierto) return;
  nombre.value = aAtender.value.nombre || '';
  telefono.value = aAtender.value.telefono || '';
  pedirDatos.value = false;
}, { immediate: true });

async function confirmar() {
  if (mostrarCampos.value && (!nombre.value.trim() || !telefono.value.trim())) {
    toast.warning(`Escribe el nombre y el teléfono del ${rol.value}`);
    return;
  }
  guardando.value = true;
  try {
    const datos = mostrarCampos.value
      ? { nombre: nombre.value.trim(), telefono: telefono.value.trim(), origen: aAtender.value.origen }
      : {};
    const r = await salasApi.atender(props.homenaje.id, datos);
    emit('atendido', r.data);
  } catch (e) {
    const codigo = e?.response?.data?.error;
    if (CODIGOS_DATOS.includes(codigo)) {
      pedirDatos.value = true;
      toast.warning(extract(e));
    } else if (CODIGOS_CERRADO.includes(codigo)) {
      toast.warning(extract(e));
      emit('cerrado');
    } else {
      notify(e);
    }
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" title="Atender contratante" max-width="max-w-md" @close="emit('close')">
    <div v-if="homenaje" class="space-y-3">
      <div class="text-xs text-text3">{{ homenaje.sala_nombre }} · {{ homenaje.sede_nombre }}</div>
      <div class="text-sm">Homenaje de <strong>{{ personas.serQuerido || '—' }}</strong></div>

      <div data-testid="persona-a-atender" class="sv-card p-3">
        <div class="text-xs text-text3">{{ rol === 'contratante' ? 'Contratante' : 'Solicitante' }}</div>
        <div class="font-semibold text-text1">{{ aAtender.nombre || 'Sin nombre registrado' }}</div>
        <div class="text-sm text-text2">{{ aAtender.telefono || 'Sin teléfono registrado' }}</div>
      </div>
      <p v-if="aAtender.origen !== 'ERP'" data-testid="nota-solicitante" class="text-xs text-text3">
        Sin contratante en el ERP: se atiende al solicitante.
      </p>

      <div v-if="mostrarCampos" data-testid="campos-contratante" class="space-y-3">
        <p class="text-xs text-warning">Completa los datos del {{ rol }} para crear el cliente.</p>
        <BaseInput v-model="nombre" :label="`Nombre del ${rol}`" required />
        <BaseInput v-model="telefono" label="Teléfono" type="tel" required />
      </div>
    </div>

    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">Cancelar</BaseButton>
      <BaseButton variant="primary" :loading="guardando" @click="confirmar">Atender</BaseButton>
    </template>
  </BaseModal>
</template>
