<script setup>
/**
 * VencidasAsesorModal.vue — clientes vencidos de un asesor en el panel del supervisor
 * (spec 2026-12-23). Los pide a GET /reportes/equipo/vencidas, con la misma condición del número
 * de la tabla, la más vencida primero. Cada cliente trae su última gestión; "Ver gestiones" abre su
 * historial completo (GestionesClienteModal) encima de esta ventana. La carga sigue el patrón de
 * GestionesAsesorModal.
 */
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { reportesApi } from '@/api/reportesApi';
import { useApiError } from '@/composables/useApiError';
import { fmtFecha, fmtFechaHora } from '@/utils/format';
import { iconoCanal } from '@/utils/canales';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  open:   { type: Boolean, required: true },
  asesor: { type: Object, default: null }   // { usrId, nombre, grupoId }
});
const emit = defineEmits(['close']);

const router = useRouter();
const { extract } = useApiError();
const LIMITE = 20;

const items = ref([]);
const total = ref(0);
const hoy = ref('');         // 'YYYY-MM-DD' con que el servidor decidió qué está vencido
const pagina = ref(0);       // última página cargada; la siguiente es pagina + 1
const hayMas = ref(false);
const cargando = ref(false);
const error = ref(null);     // mensaje de un error que se puede reintentar
const historial = ref(null); // cliente cuyo historial se ve encima: { prospId, nombre }
let pedido = 0;              // solo se aplica la respuesta del último pedido

const titulo = computed(() => `Vencidas de ${props.asesor?.nombre || ''}`.trim());
const totalTexto = computed(() => `${total.value} ${total.value === 1 ? 'cliente' : 'clientes'} · al ${fmtFecha(hoy.value)}`);
const textoDias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
// La hora llega como 'HH:MM:SS'; se muestra 'HH:MM'.
const textoDebia = (c) => `Debía: ${fmtFecha(c.prox_fecha)}${c.prox_hora ? `, ${c.prox_hora.slice(0, 5)}` : ''}`;

async function pedirSiguiente() {
  const usrId = props.asesor?.usrId;
  const grupoId = props.asesor?.grupoId;
  if (!usrId || !grupoId) return;
  const n = pagina.value + 1;
  const actual = ++pedido;
  cargando.value = true;
  error.value = null;
  try {
    const datos = (await reportesApi.equipoVencidas({ asesor_id: usrId, grupo_id: grupoId, page: n, limit: LIMITE })).data;
    if (actual !== pedido) return;
    // Si un cliente salió o entró a las vencidas con la ventana abierta, la página siguiente puede repetir una fila.
    const vistos = new Set(items.value.map((c) => c.prosp_id));
    items.value = [...items.value, ...(datos.items || []).filter((c) => !vistos.has(c.prosp_id))];
    total.value = Number(datos.total) || 0;
    hoy.value = datos.hoy || '';
    pagina.value = n;
    hayMas.value = !!datos.hasMore;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

function verHistorial(c) {
  historial.value = { prospId: c.prosp_id, nombre: c.nombre || 'Sin nombre' };
}

function verCliente(c) {
  router.push({ name: 'prenec-ficha', params: { id: c.prosp_id } });
  emit('close');
}

// Al abrir, al cerrar o al cambiar de asesor o de grupo: lo que esté en camino se descarta, el
// historial abierto se cierra y la lista vuelve a empezar desde la página 1.
watch(() => [props.open, props.asesor?.usrId, props.asesor?.grupoId], ([abierto]) => {
  pedido++;
  items.value = [];
  total.value = 0;
  hoy.value = '';
  pagina.value = 0;
  hayMas.value = false;
  cargando.value = false;
  error.value = null;
  historial.value = null;
  if (abierto) pedirSiguiente();
}, { immediate: true });
</script>

<template>
  <BaseModal :open="open" :title="titulo" @close="emit('close')">
    <p v-if="pagina > 0 && total > 0" data-testid="vencidas-total" class="mb-4 text-sm font-semibold text-text2">
      {{ totalTexto }}
    </p>

    <p v-if="cargando && !items.length" data-testid="vencidas-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="pagina > 0 && !items.length" data-testid="vencidas-vacio" class="text-sm text-text3">
      No tiene clientes vencidos.
    </p>

    <ul v-if="items.length" data-testid="vencidas-lista" class="space-y-3">
      <li v-for="c in items" :key="c.prosp_id" :data-testid="`vencida-${c.prosp_id}`"
          class="rounded-sv border border-text3/15 px-3 py-3">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span data-testid="cliente-nombre" class="font-semibold text-text1">{{ c.nombre || 'Sin nombre' }}</span>
          <span data-testid="cliente-telefono" class="text-text3">{{ c.telefono || '—' }}</span>
          <span v-if="c.estado?.estado_nombre" data-testid="cliente-estado" class="text-xs px-2 py-0.5 rounded-full"
                :style="`background:${c.estado.estado_color_hex}1f; color:${c.estado.estado_color_hex}`">{{ c.estado.estado_nombre }}</span>
        </div>
        <div class="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
          <span data-testid="cliente-debia" class="text-text2">{{ textoDebia(c) }}</span>
          <span data-testid="cliente-dias" class="font-semibold text-danger">{{ textoDias(c.dias_vencida) }}</span>
        </div>
        <div v-if="c.ultima_gestion" data-testid="ultima-gestion" class="mt-2 rounded-sv bg-cream px-3 py-2 text-sm">
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-text3">
            <span data-testid="ultima-canal" :title="c.ultima_gestion.gest_canal">{{ iconoCanal(c.ultima_gestion.gest_canal) }}</span>
            <span class="font-semibold text-text2">Última gestión</span>
            <span data-testid="ultima-fecha">{{ fmtFechaHora(c.ultima_gestion.gest_fecha_hora) }}</span>
            <span v-if="c.ultima_gestion.resultado" data-testid="ultima-resultado">· {{ c.ultima_gestion.resultado.resultado_nombre }}</span>
            <span v-if="c.ultima_gestion.estadoNuevo" data-testid="ultima-estado">→ {{ c.ultima_gestion.estadoNuevo.estado_nombre }}</span>
          </div>
          <p v-if="c.ultima_gestion.gest_comentario" data-testid="ultima-comentario" class="mt-1 line-clamp-2 text-text2">{{ c.ultima_gestion.gest_comentario }}</p>
        </div>
        <p v-else data-testid="sin-gestiones" class="mt-2 text-xs text-text3">Sin gestiones</p>
        <div class="mt-2 flex flex-wrap justify-end gap-2">
          <BaseButton variant="secondary" size="sm" :data-testid="`btn-historial-${c.prosp_id}`"
                      @click="verHistorial(c)">Ver gestiones</BaseButton>
          <BaseButton v-if="c.area_codigo === 'PRENEC'" variant="secondary" size="sm"
                      :data-testid="`btn-ver-cliente-${c.prosp_id}`" @click="verCliente(c)">Ver cliente</BaseButton>
        </div>
      </li>
    </ul>

    <div v-if="error" data-testid="vencidas-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="vencidas-reintentar"
                  :loading="cargando" @click="pedirSiguiente">Reintentar</BaseButton>
    </div>
    <div v-else-if="hayMas" class="text-center mt-3">
      <BaseButton variant="ghost" size="sm" data-testid="vencidas-mas"
                  :loading="cargando" @click="pedirSiguiente">Ver más</BaseButton>
    </div>

    <GestionesClienteModal :open="!!historial" :prosp-id="historial?.prospId ?? null"
                           :cliente="historial?.nombre || ''" @close="historial = null" />
  </BaseModal>
</template>
