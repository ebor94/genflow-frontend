<script setup>
/**
 * GestionesClienteModal.vue — historial completo de un cliente desde los reportes de
 * Prenecesidad (spec 2026-12-09). Lo pide a GET /gestiones?prosp_id=, que revisa el alcance
 * igual que la ficha. No ofrece "Ver firma". Se parece a GestionesSalaModal, pero esa pide a
 * otra ruta y maneja los cierres propios de una sala.
 */
import { ref, watch } from 'vue';
import { gestionesApi } from '@/api/gestionesApi';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';

const props = defineProps({
  open: { type: Boolean, required: true },
  prospId: { type: Number, default: null },
  cliente: { type: String, default: '' }
});
const emit = defineEmits(['close']);

const { extract } = useApiError();
const LIMITE = 20;

const items = ref([]);
const pagina = ref(0);      // última página cargada; la siguiente es pagina + 1
const hayMas = ref(false);
const cargando = ref(false);
const error = ref(null);    // mensaje de un error que se puede reintentar
let pedido = 0;             // solo se aplica la respuesta del último pedido

async function pedirSiguiente() {
  const id = props.prospId;
  if (!id) return;
  const n = pagina.value + 1;
  const actual = ++pedido;
  cargando.value = true;
  error.value = null;
  try {
    const datos = (await gestionesApi.historial(id, { page: n, limit: LIMITE })).data;
    if (actual !== pedido) return;
    // Si se registró una gestión con la ventana abierta, la página siguiente repite una fila.
    const vistos = new Set(items.value.map((g) => g.gest_id));
    items.value = [...items.value, ...(datos.items || []).filter((g) => !vistos.has(g.gest_id))];
    pagina.value = n;
    hayMas.value = !!datos.hasMore;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

// Al abrir, al cerrar o al cambiar de cliente: lo que esté en camino se descarta y la lista
// vuelve a empezar desde la página 1.
watch(() => [props.open, props.prospId], ([abierto]) => {
  pedido++;
  items.value = [];
  pagina.value = 0;
  hayMas.value = false;
  cargando.value = false;
  error.value = null;
  if (abierto) pedirSiguiente();
}, { immediate: true });
</script>

<template>
  <BaseModal :open="open" title="Gestiones del cliente" @close="emit('close')">
    <div v-if="cliente" data-testid="gestiones-cliente" class="mb-4 text-sm font-semibold text-text1">{{ cliente }}</div>

    <p v-if="cargando && !items.length" data-testid="gestiones-cargando" class="text-sm text-text3">Cargando gestiones…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="gestiones-vacio" class="text-sm text-text3">
      Este cliente todavía no tiene gestiones
    </p>

    <div v-if="items.length" data-testid="gestiones-lista">
      <HistorialItem v-for="g in items" :key="g.gest_id" :gestion="g" :con-ver-firma="false" />
    </div>

    <div v-if="error" data-testid="gestiones-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="gestiones-reintentar"
                  :loading="cargando" @click="pedirSiguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="gestiones-mas"
                  :loading="cargando" @click="pedirSiguiente">Cargar más</BaseButton>
    </div>
  </BaseModal>
</template>
