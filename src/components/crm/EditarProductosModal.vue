<script setup>
/**
 * EditarProductosModal — los productos de interés del prospecto.
 *
 *   <EditarProductosModal v-model:open="show" :prospecto="p" :productos="productosArea" @guardado="cargar" />
 *
 * Usa SelectorProductos, el mismo del alta. Guarda con PUT /prospectos/:id/productos,
 * que conserva el precio ofrecido de los que siguen. Si la lista no cambió
 * (productos, principal y notas), se cierra sin llamar al backend.
 */
import { ref, watch } from 'vue';
import { prospectosApi } from '@/api/prospectosApi';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import SelectorProductos from '@/components/crm/SelectorProductos.vue';

const props = defineProps({
  open:      { type: Boolean, required: true },
  prospecto: { type: Object,  required: true },
  productos: { type: Array,   default: () => [] }
});
const emit = defineEmits(['update:open', 'guardado']);

const toast = useToastStore();
const { notify } = useApiError();

const lista = ref([]);
const loading = ref(false);

function inicial(p) {
  return (p?.productos || []).map((pp) => ({
    prod_id: pp.pp_prod_id, es_principal: !!pp.pp_es_principal, nota: pp.pp_nota ?? null
  }));
}

// Para comparar sin importar el orden.
const firma = (l) => JSON.stringify(l.map((x) => [Number(x.prod_id), !!x.es_principal, x.nota || ''])
  .sort((a, b) => a[0] - b[0]));

watch(() => props.open, (v) => {
  if (v) lista.value = inicial(props.prospecto);
}, { immediate: true });

function cerrar() { emit('update:open', false); }

async function guardar() {
  if (loading.value) return;
  if (firma(lista.value) === firma(inicial(props.prospecto))) { cerrar(); return; }
  loading.value = true;
  try {
    await prospectosApi.actualizarProductos(props.prospecto.prosp_id, lista.value);
    toast.success('Datos guardados');
    emit('guardado');
    cerrar();
  } catch (e) {
    notify(e);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" title="Editar productos de interés" max-width="max-w-2xl" @close="cerrar">
    <SelectorProductos v-model="lista" :productos="productos" :actuales="prospecto.productos || []" />

    <template #footer>
      <BaseButton variant="secondary" @click="cerrar">Cancelar</BaseButton>
      <BaseButton variant="primary" :loading="loading" data-testid="guardar" @click="guardar">Guardar</BaseButton>
    </template>
  </BaseModal>
</template>
