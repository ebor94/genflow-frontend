<script setup>
/**
 * GestionesAsesorModal.vue — gestiones de un asesor en el rango del panel del supervisor
 * (spec 2026-12-10). Las pide a GET /reportes/equipo/gestiones, que devuelve las mismas que
 * cuenta la tabla: el total coincide con el número de la fila. La carga sigue el patrón de
 * GestionesClienteModal. Cada gestión lleva su cliente y, si es de Prenecesidad, "Ver cliente".
 */
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { reportesApi } from '@/api/reportesApi';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';

const props = defineProps({
  open:   { type: Boolean, required: true },
  asesor: { type: Object, default: null },   // { usrId, nombre }
  desde:  { type: String, default: '' },     // 'YYYY-MM-DD'
  hasta:  { type: String, default: '' }
});
const emit = defineEmits(['close']);

const router = useRouter();
const { extract } = useApiError();
const LIMITE = 20;

const items = ref([]);
const total = ref(0);
const pagina = ref(0);      // última página cargada; la siguiente es pagina + 1
const hayMas = ref(false);
const cargando = ref(false);
const error = ref(null);    // mensaje de un error que se puede reintentar
let pedido = 0;             // solo se aplica la respuesta del último pedido

const titulo = computed(() => `Gestiones de ${props.asesor?.nombre || ''}`.trim());
const rango = computed(() => (props.desde === props.hasta ? props.desde : `${props.desde} → ${props.hasta}`));
const totalTexto = computed(() => `${total.value} ${total.value === 1 ? 'gestión' : 'gestiones'} · ${rango.value}`);

async function pedirSiguiente() {
  const usrId = props.asesor?.usrId;
  if (!usrId) return;
  const n = pagina.value + 1;
  const actual = ++pedido;
  cargando.value = true;
  error.value = null;
  try {
    const datos = (await reportesApi.equipoGestiones({
      asesor_id: usrId, desde: props.desde, hasta: props.hasta, page: n, limit: LIMITE
    })).data;
    if (actual !== pedido) return;
    // Si el asesor registró una gestión con la ventana abierta, la página siguiente repite una fila.
    const vistos = new Set(items.value.map((g) => g.gest_id));
    items.value = [...items.value, ...(datos.items || []).filter((g) => !vistos.has(g.gest_id))];
    total.value = Number(datos.total) || 0;
    pagina.value = n;
    hayMas.value = !!datos.hasMore;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

function verCliente(g) {
  router.push({ name: 'prenec-ficha', params: { id: g.cliente.prosp_id } });
  emit('close');
}

// Al abrir, al cerrar o al cambiar de asesor o de rango: lo que esté en camino se descarta y
// la lista vuelve a empezar desde la página 1.
watch(() => [props.open, props.asesor?.usrId, props.desde, props.hasta], ([abierto]) => {
  pedido++;
  items.value = [];
  total.value = 0;
  pagina.value = 0;
  hayMas.value = false;
  cargando.value = false;
  error.value = null;
  if (abierto) pedirSiguiente();
}, { immediate: true });
</script>

<template>
  <BaseModal :open="open" :title="titulo" @close="emit('close')">
    <p v-if="pagina > 0 && total > 0" data-testid="gestiones-asesor-total" class="mb-4 text-sm font-semibold text-text2">
      {{ totalTexto }}
    </p>

    <p v-if="cargando && !items.length" data-testid="gestiones-asesor-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="gestiones-asesor-vacio" class="text-sm text-text3">
      Sin gestiones en este rango
    </p>

    <ul v-if="items.length" data-testid="gestiones-asesor-lista" class="space-y-3">
      <li v-for="g in items" :key="g.gest_id" :data-testid="`gestion-${g.gest_id}`">
        <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span data-testid="cliente-nombre" class="font-semibold text-text1">{{ g.cliente?.nombre || 'Sin nombre' }}</span>
          <span data-testid="cliente-telefono" class="text-text3">{{ g.cliente?.telefono || '—' }}</span>
          <BaseButton v-if="g.cliente?.area_codigo === 'PRENEC'" variant="secondary" size="sm" class="ml-auto"
                      :data-testid="`btn-ver-cliente-${g.gest_id}`" @click="verCliente(g)">Ver cliente</BaseButton>
        </div>
        <HistorialItem :gestion="g" fecha-completa />
      </li>
    </ul>

    <div v-if="error" data-testid="gestiones-asesor-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="gestiones-asesor-reintentar"
                  :loading="cargando" @click="pedirSiguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="gestiones-asesor-mas"
                  :loading="cargando" @click="pedirSiguiente">Cargar más</BaseButton>
    </div>
  </BaseModal>
</template>
