<script setup>
/**
 * GestionesSalaModal.vue — historial completo del cliente vinculado a una sala de
 * velación en curso, de cualquier asesor y canal (spec 2026-12-03). Lo pide a
 * GET /salas/homenajes/:id/gestiones: el permiso es el de la lista de Salas y no el
 * de la ficha, por eso no ofrece "Ver firma".
 * El encabezado muestra al cliente vinculado (homenaje.cliente.nombre), que puede
 * no ser el contratante ni el solicitante actuales (spec 2026-12-09).
 */
import { ref, watch } from 'vue';
import { salasApi } from '@/api/salasApi';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';

const props = defineProps({
  open: { type: Boolean, required: true },
  homenaje: { type: Object, default: null },
  etiqueta: { type: String, default: '' }
});
const emit = defineEmits(['close', 'recargar']);

const toast = useToastStore();
const { extract } = useApiError();

// Los mismos de CODIGOS_RECARGA en SalasVelacion: la sala ya no está como la lista la muestra.
const CODIGOS_RECARGA = ['HOMENAJE_CERRADO', 'HOMENAJE_NO_ENCONTRADO', 'SIN_ATENDER'];
const LIMITE = 20;

const items = ref([]);
const pagina = ref(0);      // última página cargada; la siguiente es pagina + 1
const hayMas = ref(false);
const cargando = ref(false);
const error = ref(null);    // mensaje de un error que se puede reintentar
let pedido = 0;             // solo se aplica la respuesta del último pedido

async function pedirSiguiente() {
  const id = props.homenaje?.id;
  if (!id) return;
  const n = pagina.value + 1;
  const actual = ++pedido;
  cargando.value = true;
  error.value = null;
  try {
    const datos = (await salasApi.gestiones(id, { page: n, limit: LIMITE })).data;
    if (actual !== pedido) return;
    // Si se registró una gestión con la ventana abierta, la página siguiente empieza
    // una fila más tarde y repite la última que ya se ve: esa se descarta.
    const vistos = new Set(items.value.map((g) => g.gest_id));
    items.value = [...items.value, ...(datos.items || []).filter((g) => !vistos.has(g.gest_id))];
    pagina.value = n;
    hayMas.value = !!datos.hasMore;
  } catch (e) {
    if (actual !== pedido) return;
    if (CODIGOS_RECARGA.includes(e?.response?.data?.error)) {
      toast.warning(extract(e));
      emit('recargar');
      return;
    }
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

// Al abrir, al cerrar o al cambiar de sala: lo que esté en camino se descarta
// y la lista vuelve a empezar desde la página 1.
watch(() => [props.open, props.homenaje?.id], ([abierto]) => {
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
    <div v-if="homenaje" class="mb-4 text-sm">
      <div data-testid="gestiones-cliente" class="font-semibold text-text1">
        {{ homenaje.cliente?.nombre || 'Sin nombre registrado' }}
      </div>
      <div v-if="etiqueta" data-testid="gestiones-etiqueta" class="text-xs text-text3">{{ etiqueta }}</div>
    </div>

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
