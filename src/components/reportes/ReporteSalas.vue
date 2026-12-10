<script setup>
/**
 * ReporteSalas.vue — servicios que ingresaron a sala en el rango (spec 2026-12-10): si se
 * gestionaron, su destino final y las ventas que se les cuentan. Un solo pedido por rango;
 * filtros, orden, totales y páginas se hacen aquí (utils/reporteSalas). Tabla en pantallas
 * anchas y tarjetas en las angostas. El Excel lleva las filas filtradas en el orden actual.
 */
import { ref, computed, watch } from 'vue';
import { reportesApi } from '@/api/reportesApi';
import { useApiError } from '@/composables/useApiError';
import { useToastStore } from '@/stores/useToastStore';
import { fmtCOP, fmtFechaHora, fmtNumero } from '@/utils/format';
import { mensajeDeBlob, guardarArchivo } from '@/utils/descargas';
import {
  COLUMNAS, GESTIONES, DESTINOS, TODAS, SIN_DATO,
  etiquetaGestion, textoDestino, filtrar, ordenar, totales, sedesDe
} from '@/utils/reporteSalas';

import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import StatusPill from '@/components/common/StatusPill.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';

const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true }
});

const PAGINA = 50;
const OPC_GESTION = [{ value: TODAS, label: 'Todas' }, ...GESTIONES];
const OPC_DESTINO = [
  { value: TODAS, label: 'Todos' },
  ...DESTINOS.map((d) => ({ value: d, label: d })),
  { value: SIN_DATO, label: 'Sin dato' }
];
const OPC_ORDEN = COLUMNAS.map((c) => ({ value: c.id, label: c.label }));
const CLASE_GESTION = {
  con_visita: 'bg-green-100 text-green-800',
  atendido: 'bg-warning/15 text-text1',
  sin_gestion: 'bg-danger/10 text-danger'
};

const { extract } = useApiError();
const toast = useToastStore();

const datos = ref(null);      // respuesta del último rango pedido
const cargando = ref(false);
const error = ref(null);
const bajando = ref(false);
const sede = ref(TODAS);
const gestion = ref(TODAS);
const destino = ref(TODAS);
const columna = ref('ingreso');
const sentido = ref('desc');
const visibles = ref(PAGINA);
const viendo = ref(null);     // fila cuyo historial está abierto
let pedido = 0;               // solo se aplica la respuesta del último pedido

async function cargar() {
  const actual = ++pedido;
  datos.value = null;
  cargando.value = true;
  error.value = null;
  try {
    const r = (await reportesApi.prenecSalas({ desde: props.desde, hasta: props.hasta })).data;
    if (actual !== pedido) return;
    datos.value = r;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

// Al montarse y con cada cambio de rango. La sede vuelve a Todas: las sedes cambian con el rango.
watch(() => [props.desde, props.hasta], () => {
  sede.value = TODAS;
  cargar();
}, { immediate: true });

const filas = computed(() => datos.value?.filas || []);
const erpError = computed(() => !!datos.value?.erp_error);
const opcionesSede = computed(() => [{ value: TODAS, label: 'Todas' }, ...sedesDe(filas.value)]);
// Sin datos del ERP el filtro de destino se esconde y no se aplica.
const filtradas = computed(() => filtrar(filas.value, {
  sede: sede.value, gestion: gestion.value, destino: erpError.value ? TODAS : destino.value
}));
const ordenadas = computed(() => ordenar(filtradas.value, columna.value, sentido.value));
const mostradas = computed(() => ordenadas.value.slice(0, visibles.value));
const t = computed(() => totales(filtradas.value));
const kpis = computed(() => [
  { id: 'servicios',   label: 'Servicios',            valor: fmtNumero(t.value.servicios) },
  { id: 'con_visita',  label: 'Con visita',           valor: fmtNumero(t.value.con_visita) },
  { id: 'atendido',    label: 'Atendidos sin visita', valor: fmtNumero(t.value.atendido) },
  { id: 'sin_gestion', label: 'Sin gestión',          valor: fmtNumero(t.value.sin_gestion) },
  { id: 'porcentaje',  label: '% gestionado',         valor: t.value.porcentaje === null ? '—' : `${t.value.porcentaje}%` },
  {
    id: 'ventas', label: 'Ventas',
    valor: `${fmtNumero(t.value.ventas)} ${t.value.ventas === 1 ? 'venta' : 'ventas'} por ${fmtCOP(t.value.valor)}`
  }
]);

// Cambiar un filtro, el orden o el rango vuelve a las primeras 50 filas.
watch([sede, gestion, destino, columna, sentido, datos], () => { visibles.value = PAGINA; });

function ordenarPor(id) {
  if (columna.value === id) {
    sentido.value = sentido.value === 'asc' ? 'desc' : 'asc';
  } else {
    columna.value = id;
    sentido.value = 'asc';
  }
}
const invertir = () => { sentido.value = sentido.value === 'asc' ? 'desc' : 'asc'; };
const ariaSort = (id) => (columna.value !== id ? 'none' : (sentido.value === 'asc' ? 'ascending' : 'descending'));
const flecha = (id) => (columna.value !== id ? '' : (sentido.value === 'asc' ? '▲' : '▼'));

// El Excel usa el rango que se cargó, no el que esté escrito en los campos.
async function descargar() {
  const { desde, hasta } = datos.value;
  bajando.value = true;
  try {
    const r = await reportesApi.prenecSalasExcel({ desde, hasta, ids: ordenadas.value.map((f) => f.homenaje_sala_id) });
    if (r.data?.type?.includes('json')) {
      toast.error((await mensajeDeBlob(r.data)) || 'No se pudo descargar el Excel');
      return;
    }
    guardarArchivo(r, `salas-velacion-${desde}-a-${hasta}.xlsx`);
  } catch (e) {
    const data = e?.response?.data;
    const msg = data instanceof Blob ? await mensajeDeBlob(data) : null;
    toast.error(msg || extract(e));
  } finally {
    bajando.value = false;
  }
}
</script>

<template>
  <section>
    <p v-if="erpError" data-testid="salas-erp-aviso" role="status"
       class="mb-3 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">No se pudo leer el destino final del ERP; esa columna sale vacía.</p>

    <div class="flex flex-wrap items-end gap-3 mb-4">
      <BaseSelect v-model="sede" label="Sede" :options="opcionesSede" data-testid="filtro-sede" class="w-48" />
      <BaseSelect v-model="gestion" label="Gestión" :options="OPC_GESTION" data-testid="filtro-gestion" class="w-52" />
      <BaseSelect v-if="!erpError" v-model="destino" label="Destino final" :options="OPC_DESTINO"
                  data-testid="filtro-destino" class="w-48" />
      <BaseButton variant="secondary" size="sm" class="ml-auto" data-testid="btn-excel"
                  :loading="bajando" :disabled="!ordenadas.length" @click="descargar">Descargar Excel</BaseButton>
    </div>

    <dl v-if="datos" data-testid="salas-totales" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-4">
      <div v-for="k in kpis" :key="k.id" class="rounded-sv border border-text3/15 bg-white px-3 py-2">
        <dt class="text-xs text-text3">{{ k.label }}</dt>
        <dd :data-testid="`total-${k.id}`" class="text-base font-semibold text-text1">{{ k.valor }}</dd>
      </div>
    </dl>

    <p v-if="cargando" data-testid="salas-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="datos && !filas.length" data-testid="salas-vacio" class="text-sm text-text3">No hay servicios en sala en este rango</p>
    <p v-else-if="datos && !ordenadas.length" data-testid="salas-sin-coincidencias" class="text-sm text-text3">Ningún servicio coincide con los filtros</p>

    <template v-if="mostradas.length">
      <div class="md:hidden flex items-end gap-2 mb-2">
        <BaseSelect v-model="columna" label="Ordenar por" :options="OPC_ORDEN" data-testid="orden-columna" class="flex-1" />
        <BaseButton variant="secondary" size="sm" data-testid="orden-sentido" @click="invertir">{{ sentido === 'asc' ? 'Ascendente' : 'Descendente' }}</BaseButton>
      </div>

      <div class="hidden md:block overflow-x-auto rounded-sv border border-text3/15 bg-white">
        <table data-testid="salas-tabla" class="w-full min-w-[80rem] text-sm">
          <thead>
            <tr class="text-left text-xs font-semibold uppercase tracking-wide text-text3">
              <th v-for="c in COLUMNAS" :key="c.id" scope="col" :aria-sort="ariaSort(c.id)" class="px-3 py-2 whitespace-nowrap">
                <button type="button" :data-testid="`orden-${c.id}`"
                        class="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text1"
                        :class="columna === c.id ? 'text-text1' : ''" @click="ordenarPor(c.id)">
                  {{ c.label }}<span aria-hidden="true">{{ flecha(c.id) }}</span>
                </button>
              </th>
              <th scope="col" class="px-3 py-2"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-text3/10">
            <tr v-for="f in mostradas" :key="f.homenaje_sala_id" :data-testid="`fila-sala-${f.homenaje_sala_id}`" class="align-top">
              <td class="px-3 py-2 whitespace-nowrap text-text3">{{ fmtFechaHora(f.ingreso) }}</td>
              <td class="px-3 py-2">{{ f.sede?.nombre || '—' }}</td>
              <td class="px-3 py-2">{{ f.sala || '—' }}</td>
              <td class="px-3 py-2 font-semibold text-text1">{{ f.ser_querido || '—' }}</td>
              <td class="px-3 py-2">{{ f.contrato || '—' }}</td>
              <td class="px-3 py-2" data-testid="destino">{{ textoDestino(f.destino_final) || '—' }}</td>
              <td class="px-3 py-2">
                <span data-testid="gestion" class="inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
                      :class="CLASE_GESTION[f.gestion]">{{ etiquetaGestion(f.gestion) }}</span>
              </td>
              <td class="px-3 py-2" data-testid="visitas">{{ f.visitas }}</td>
              <td class="px-3 py-2" data-testid="asesores">{{ f.asesores.join(', ') || '—' }}</td>
              <td class="px-3 py-2">{{ f.ultimo_resultado || '—' }}</td>
              <td class="px-3 py-2">
                <StatusPill v-if="f.estado?.nombre" :label="f.estado.nombre" :color-hex="f.estado.color || undefined" />
                <span v-else>—</span>
              </td>
              <td class="px-3 py-2 whitespace-nowrap" data-testid="ventas">
                {{ f.ventas.total ? fmtCOP(f.ventas.total) : '—' }}
                <div v-if="f.ventas.cantidad > 1" class="text-xs text-text3">{{ f.ventas.cantidad }} ventas</div>
              </td>
              <td class="px-3 py-2">
                <BaseButton v-if="f.cliente?.ver_gestiones" variant="secondary" size="sm"
                            :data-testid="`btn-gestiones-${f.homenaje_sala_id}`" @click="viendo = f">Ver gestiones</BaseButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="md:hidden divide-y divide-text3/10 rounded-sv border border-text3/15 bg-white">
        <li v-for="f in mostradas" :key="f.homenaje_sala_id" :data-testid="`tarjeta-sala-${f.homenaje_sala_id}`"
            class="px-3 py-3 text-sm space-y-1">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-semibold text-text1">{{ f.ser_querido || '—' }}</div>
              <div class="text-xs text-text3">{{ fmtFechaHora(f.ingreso) }} · {{ [f.sede?.nombre, f.sala].filter(Boolean).join(' · ') || '—' }}</div>
            </div>
            <span class="inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
                  :class="CLASE_GESTION[f.gestion]">{{ etiquetaGestion(f.gestion) }}</span>
          </div>
          <div class="text-text2"><span class="text-text3">Contrato: </span>{{ f.contrato || '—' }}</div>
          <div class="text-text2"><span class="text-text3">Destino final: </span>{{ textoDestino(f.destino_final) || '—' }}</div>
          <div class="text-text2"><span class="text-text3">Visitas: </span>{{ f.visitas }} · {{ f.asesores.join(', ') || 'Sin asesor' }}</div>
          <div class="text-text2"><span class="text-text3">Último resultado: </span>{{ f.ultimo_resultado || '—' }}</div>
          <div class="flex flex-wrap items-center gap-2">
            <StatusPill v-if="f.estado?.nombre" :label="f.estado.nombre" :color-hex="f.estado.color || undefined" />
            <span class="text-text2"><span class="text-text3">Ventas: </span>{{ f.ventas.total ? fmtCOP(f.ventas.total) : '—' }}<template v-if="f.ventas.cantidad > 1"> ({{ f.ventas.cantidad }})</template></span>
          </div>
          <BaseButton v-if="f.cliente?.ver_gestiones" variant="secondary" size="sm" @click="viendo = f">Ver gestiones</BaseButton>
        </li>
      </ul>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-text3">
        <span data-testid="salas-mostrando">Mostrando {{ fmtNumero(mostradas.length) }} de {{ fmtNumero(ordenadas.length) }} servicios</span>
        <BaseButton v-if="mostradas.length < ordenadas.length" variant="ghost" size="sm" data-testid="btn-ver-mas"
                    @click="visibles += PAGINA">Ver más</BaseButton>
      </div>
    </template>

    <div v-if="error" data-testid="salas-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="salas-reintentar" :loading="cargando" @click="cargar">Reintentar</BaseButton>
    </div>

    <GestionesClienteModal :open="!!viendo" :prosp-id="viendo?.cliente?.prosp_id ?? null"
                           :cliente="viendo?.cliente?.nombre || ''" @close="viendo = null" />
  </section>
</template>
