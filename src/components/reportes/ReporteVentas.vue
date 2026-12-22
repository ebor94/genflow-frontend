<script setup>
/**
 * ReporteVentas.vue — ventas de Prenecesidad de un rango (spec 2026-12-11): tarjetas, resumen
 * por la agrupación elegida y detalle venta por venta. Un solo pedido por rango; filtros,
 * agrupación, orden, totales y páginas se hacen aquí (utils/reporteVentas). El Excel lleva las
 * ventas filtradas en el orden del detalle, con la agrupación y el orden del resumen.
 * Dos gráficas (spec 2026-12-11-graficas-ventas) siguen los filtros: ventas en el tiempo y barras
 * de la agrupación; el clic en una barra pone el filtro de esa agrupación.
 * Con `propias` (el asesor que ve sus ventas, spec 2026-12-22) no hay filtro ni agrupación por asesor.
 */
import { ref, reactive, computed, watch } from 'vue';
import { reportesApi } from '@/api/reportesApi';
import { useApiError } from '@/composables/useApiError';
import { useToastStore } from '@/stores/useToastStore';
import { fmtCOP, fmtFecha, fmtNumero } from '@/utils/format';
import { mensajeDeBlob, guardarArchivo } from '@/utils/descargas';
import {
  TODAS, FILTROS, AGRUPACIONES, COLUMNAS_DETALLE,
  porProducto, etiquetaCanal, etiquetaOrigen, textoProductos, valoresDe,
  opcionesDe, filtrar, productosDe, textosFiltros, totales, resumen, filaTotal,
  ordenarResumen, ordenResumenPorOmision, ordenarDetalle
} from '@/utils/reporteVentas';

import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import GestionesClienteModal from '@/components/reportes/GestionesClienteModal.vue';
import GraficaVentasTiempo from '@/components/reportes/GraficaVentasTiempo.vue';
import GraficaVentasGrupos from '@/components/reportes/GraficaVentasGrupos.vue';
import { serieTiempo, barrasDe } from '@/utils/graficaVentas';

const props = defineProps({
  desde: { type: String, required: true },
  hasta: { type: String, required: true },
  propias: { type: Boolean, default: false }
});

const PAGINA = 50;
const ORDENABLES = COLUMNAS_DETALLE.filter((c) => c.ordenable !== false);
const OPC_ORDEN = ORDENABLES.map((c) => ({ value: c.id, label: c.label }));

const { extract } = useApiError();
const toast = useToastStore();

const datos = ref(null);      // respuesta del último rango pedido
const cargando = ref(false);
const error = ref(null);
const bajando = ref(false);
const filtros = reactive(Object.fromEntries(FILTROS.map((f) => [f.id, TODAS])));
const agruparPor = ref('fuente');
const ordenResumen = ref(ordenResumenPorOmision('fuente'));
const columna = ref('fecha');
const sentido = ref('desc');
const visibles = ref(PAGINA);
const viendo = ref(null);     // venta cuyo historial está abierto
let pedido = 0;               // solo se aplica la respuesta del último pedido

async function cargar() {
  const actual = ++pedido;
  datos.value = null;
  cargando.value = true;
  error.value = null;
  try {
    const r = (await reportesApi.prenecVentas({ desde: props.desde, hasta: props.hasta })).data;
    if (actual !== pedido) return;
    datos.value = r;
  } catch (e) {
    if (actual !== pedido) return;
    error.value = extract(e);
  } finally {
    if (actual === pedido) cargando.value = false;
  }
}

// Al montarse y con cada cambio de rango. Los filtros vuelven a Todas: sus valores cambian con el rango.
watch(() => [props.desde, props.hasta], () => {
  FILTROS.forEach((f) => { filtros[f.id] = TODAS; });
  cargar();
}, { immediate: true });

// Cambiar la agrupación vuelve al orden por omisión del resumen.
watch(agruparPor, (a) => { ordenResumen.value = ordenResumenPorOmision(a); });

const ventas = computed(() => datos.value?.ventas || []);
const opciones = computed(() => opcionesDe(ventas.value));
// Con propias no se filtra por asesor: siempre sería el mismo.
const selects = computed(() => FILTROS.filter((f) => !(props.propias && f.id === 'asesor')).map((f) => ({
  ...f, opciones: [{ value: TODAS, label: 'Todas' }, ...opciones.value[f.id]]
})));
const agrupaciones = computed(() => (props.propias ? AGRUPACIONES.filter((a) => a.value !== 'asesor') : AGRUPACIONES));
const filtradas = computed(() => filtrar(ventas.value, filtros));
const t = computed(() => totales(filtradas.value));
const filasSinOrden = computed(() => resumen(filtradas.value, agruparPor.value));
const filasResumen = computed(() => ordenarResumen(
  filasSinOrden.value, ordenResumen.value.columna, ordenResumen.value.sentido, agruparPor.value
));
const total = computed(() => filaTotal(filtradas.value, agruparPor.value));
// Gráficas: los periodos salen del rango que devolvió el servidor; las barras, de las filas del resumen.
const serie = computed(() => serieTiempo(filtradas.value, datos.value.desde, datos.value.hasta));
const barras = computed(() => barrasDe(filasSinOrden.value, agruparPor.value));
const ordenadas = computed(() => ordenarDetalle(filtradas.value, columna.value, sentido.value));
const mostradas = computed(() => ordenadas.value.slice(0, visibles.value));
const etiquetaGrupo = computed(() => AGRUPACIONES.find((a) => a.value === agruparPor.value).label);
const colsResumen = computed(() => [
  { id: 'nombre',     label: etiquetaGrupo.value },
  { id: 'cantidad',   label: porProducto(agruparPor.value) ? 'Unidades' : 'Ventas' },
  { id: 'meta',       label: 'Suma a la meta' },
  { id: 'fuera_meta', label: 'No suma a la meta' },
  { id: 'total',      label: 'Total' },
  { id: 'porcentaje', label: '% del total', orden: 'total' } // ordena como Total
]);
const kpis = computed(() => [
  { id: 'ventas',     label: 'Ventas',            valor: fmtNumero(t.value.ventas) },
  { id: 'meta',       label: 'Suma a la meta',    valor: fmtCOP(t.value.meta) },
  { id: 'fuera_meta', label: 'No suma a la meta', valor: fmtCOP(t.value.fuera_meta) },
  { id: 'total',      label: 'Total',             valor: fmtCOP(t.value.total) }
]);
const pct = (p) => (p === null ? '—' : `${p}%`);

// Cambiar un filtro, el orden o el rango vuelve a las primeras 50 ventas.
watch([() => JSON.stringify(filtros), columna, sentido, datos], () => { visibles.value = PAGINA; });

// Clic en una barra de la gráfica: pone el filtro de la agrupación con la clave de esa barra.
function filtrarPorGrupo(clave) {
  filtros[agruparPor.value] = clave;
}

// Detalle: un clic ordena de la A a la Z (o de menor a mayor); otro clic invierte.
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

// Resumen: el primer clic en el nombre ordena de la A a la Z; en un número, de mayor a menor.
function ordenarResumenPor(id) {
  const o = ordenResumen.value;
  ordenResumen.value = o.columna === id
    ? { columna: id, sentido: o.sentido === 'asc' ? 'desc' : 'asc' }
    : { columna: id, sentido: id === 'nombre' ? 'asc' : 'desc' };
}
const ariaSortResumen = (id) => (ordenResumen.value.columna !== id
  ? 'none'
  : (ordenResumen.value.sentido === 'asc' ? 'ascending' : 'descending'));
const flechaResumen = (id) => (ordenResumen.value.columna !== id ? '' : (ordenResumen.value.sentido === 'asc' ? '▲' : '▼'));

// El Excel usa el rango que se cargó, no el que esté escrito en los campos.
async function descargar() {
  const { desde, hasta } = datos.value;
  bajando.value = true;
  try {
    const r = await reportesApi.prenecVentasExcel({
      desde,
      hasta,
      ids: ordenadas.value.map((v) => v.venta_id),
      agrupar_por: agruparPor.value,
      orden_resumen: { ...ordenResumen.value },
      productos: productosDe(filtros),
      filtros_texto: textosFiltros(filtros, opciones.value)
    });
    if (r.data?.type?.includes('json')) {
      toast.error((await mensajeDeBlob(r.data)) || 'No se pudo descargar el Excel');
      return;
    }
    guardarArchivo(r, `ventas-prenec-${desde}-a-${hasta}.xlsx`);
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
    <div class="flex flex-wrap items-end gap-3 mb-4">
      <BaseSelect v-for="f in selects" :key="f.id" v-model="filtros[f.id]" :label="f.label" :aria-label="f.label"
                  :options="f.opciones" :data-testid="`filtro-${f.id}`" class="w-44" />
      <BaseSelect v-model="agruparPor" label="Agrupar por" aria-label="Agrupar por" :options="agrupaciones"
                  data-testid="agrupar-por" class="w-44" />
      <BaseButton variant="secondary" size="sm" class="ml-auto" data-testid="btn-excel"
                  :loading="bajando" :disabled="!ordenadas.length" @click="descargar">Descargar Excel</BaseButton>
    </div>

    <dl v-if="datos" data-testid="ventas-kpis" class="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-4">
      <div v-for="k in kpis" :key="k.id" class="rounded-sv border border-text3/15 bg-white px-3 py-2">
        <dt class="text-xs text-text3">{{ k.label }}</dt>
        <dd :data-testid="`kpi-${k.id}`" class="text-base font-semibold text-text1">{{ k.valor }}</dd>
      </div>
    </dl>

    <p v-if="cargando" data-testid="ventas-cargando" class="text-sm text-text3">Cargando…</p>
    <p v-else-if="datos && !ventas.length" data-testid="ventas-vacio" class="text-sm text-text3">No hay ventas en este rango</p>
    <p v-else-if="datos && !filtradas.length" data-testid="ventas-sin-coincidencias" class="text-sm text-text3">Ninguna venta coincide con los filtros</p>

    <template v-if="filtradas.length">
      <div class="grid gap-4 lg:grid-cols-2 mb-6" data-testid="ventas-graficas">
        <GraficaVentasTiempo :serie="serie" />
        <GraficaVentasGrupos :barras="barras.barras" :otros="barras.otros" :agrupar-por="agruparPor"
                             @filtrar="filtrarPorGrupo" />
      </div>

      <h2 class="text-sm font-semibold text-text2 mb-2">Resumen</h2>
      <div class="overflow-x-auto rounded-sv border border-text3/15 bg-white mb-6">
        <table data-testid="ventas-resumen" class="w-full min-w-[44rem] text-sm">
          <thead>
            <tr class="text-left text-xs font-semibold uppercase tracking-wide text-text3">
              <th v-for="c in colsResumen" :key="c.id" scope="col" :aria-sort="ariaSortResumen(c.id)"
                  class="px-3 py-2 whitespace-nowrap" :class="c.id === 'nombre' ? '' : 'text-right'">
                <button type="button" :data-testid="`orden-resumen-${c.id}`"
                        class="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text1"
                        :class="ordenResumen.columna === c.id ? 'text-text1' : ''" @click="ordenarResumenPor(c.orden || c.id)">
                  {{ c.label }}<span aria-hidden="true">{{ flechaResumen(c.id) }}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-text3/10">
            <tr v-for="f in filasResumen" :key="f.clave" data-testid="fila-resumen">
              <td class="px-3 py-2 font-semibold text-text1">{{ f.nombre }}</td>
              <td class="px-3 py-2 text-right">{{ fmtNumero(f.cantidad) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(f.meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(f.fuera_meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(f.total) }}</td>
              <td class="px-3 py-2 text-right">{{ pct(f.porcentaje) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr data-testid="fila-resumen-total" class="border-t border-text3/20 font-semibold text-text1">
              <td class="px-3 py-2">{{ total.nombre }}</td>
              <td class="px-3 py-2 text-right">{{ fmtNumero(total.cantidad) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(total.meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(total.fuera_meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap">{{ fmtCOP(total.total) }}</td>
              <td class="px-3 py-2 text-right">{{ pct(total.porcentaje) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h2 class="text-sm font-semibold text-text2 mb-2">Detalle</h2>
      <div class="md:hidden flex items-end gap-2 mb-2">
        <BaseSelect v-model="columna" label="Ordenar por" aria-label="Ordenar por" :options="OPC_ORDEN"
                    data-testid="orden-columna" class="flex-1" />
        <BaseButton variant="secondary" size="sm" data-testid="orden-sentido" @click="invertir">{{ sentido === 'asc' ? 'Ascendente' : 'Descendente' }}</BaseButton>
      </div>

      <div class="hidden md:block overflow-x-auto rounded-sv border border-text3/15 bg-white">
        <table data-testid="ventas-detalle" class="w-full min-w-[92rem] text-sm">
          <thead>
            <tr class="text-left text-xs font-semibold uppercase tracking-wide text-text3">
              <th v-for="c in COLUMNAS_DETALLE" :key="c.id" scope="col"
                  :aria-sort="c.ordenable === false ? undefined : ariaSort(c.id)" class="px-3 py-2 whitespace-nowrap">
                <button v-if="c.ordenable !== false" type="button" :data-testid="`orden-${c.id}`"
                        class="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text1"
                        :class="columna === c.id ? 'text-text1' : ''" @click="ordenarPor(c.id)">
                  {{ c.label }}<span aria-hidden="true">{{ flecha(c.id) }}</span>
                </button>
                <span v-else>{{ c.label }}</span>
              </th>
              <th scope="col" class="px-3 py-2"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-text3/10">
            <tr v-for="v in mostradas" :key="v.venta_id" :data-testid="`fila-venta-${v.venta_id}`" class="align-top">
              <td class="px-3 py-2 whitespace-nowrap text-text3">{{ fmtFecha(v.fecha) }}</td>
              <td class="px-3 py-2 font-semibold text-text1">{{ v.cliente.nombre || 'Sin nombre' }}</td>
              <td class="px-3 py-2">{{ v.cliente.orden || '—' }}</td>
              <td class="px-3 py-2">{{ v.asesor.nombre }}</td>
              <td class="px-3 py-2">{{ v.grupo.nombre }}</td>
              <td class="px-3 py-2" data-testid="fuente">{{ v.fuente?.nombre || 'Sin fuente' }}</td>
              <td class="px-3 py-2">{{ v.punto?.nombre || 'Sin punto' }}</td>
              <td class="px-3 py-2" data-testid="canal">{{ v.canal ? etiquetaCanal(v.canal) : 'Sin canal' }}</td>
              <td class="px-3 py-2" data-testid="origen">
                {{ etiquetaOrigen(v.origen.tipo) }}
                <div v-if="v.origen.lista_nombre" class="text-xs text-text3">{{ v.origen.lista_nombre }}</div>
              </td>
              <td class="px-3 py-2" data-testid="productos">{{ textoProductos(v.items) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap" data-testid="meta">{{ fmtCOP(valoresDe(v.items).meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap" data-testid="fuera_meta">{{ fmtCOP(valoresDe(v.items).fuera_meta) }}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap font-semibold" data-testid="total">{{ fmtCOP(valoresDe(v.items).total) }}</td>
              <td class="px-3 py-2">
                <BaseButton variant="secondary" size="sm" :data-testid="`btn-gestiones-${v.venta_id}`" @click="viendo = v">Ver gestiones</BaseButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="md:hidden divide-y divide-text3/10 rounded-sv border border-text3/15 bg-white">
        <li v-for="v in mostradas" :key="v.venta_id" :data-testid="`tarjeta-venta-${v.venta_id}`"
            class="px-3 py-3 text-sm space-y-1">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-semibold text-text1">{{ v.cliente.nombre || 'Sin nombre' }}</div>
              <div class="text-xs text-text3">{{ fmtFecha(v.fecha) }} · Orden {{ v.cliente.orden || '—' }}</div>
            </div>
            <span class="font-semibold text-text1 whitespace-nowrap">{{ fmtCOP(valoresDe(v.items).total) }}</span>
          </div>
          <div class="text-text2"><span class="text-text3">Asesor: </span>{{ v.asesor.nombre }} · {{ v.grupo.nombre }}</div>
          <div class="text-text2"><span class="text-text3">Fuente: </span>{{ v.fuente?.nombre || 'Sin fuente' }} · {{ v.punto?.nombre || 'Sin punto' }}</div>
          <div class="text-text2"><span class="text-text3">Canal: </span>{{ v.canal ? etiquetaCanal(v.canal) : 'Sin canal' }} · {{ etiquetaOrigen(v.origen.tipo) }}<template v-if="v.origen.lista_nombre"> ({{ v.origen.lista_nombre }})</template></div>
          <div class="text-text2"><span class="text-text3">Productos: </span>{{ textoProductos(v.items) }}</div>
          <div class="text-text2">
            <span class="text-text3">Suma a la meta: </span>{{ fmtCOP(valoresDe(v.items).meta) }}
            · <span class="text-text3">No suma: </span>{{ fmtCOP(valoresDe(v.items).fuera_meta) }}
          </div>
          <BaseButton variant="secondary" size="sm" @click="viendo = v">Ver gestiones</BaseButton>
        </li>
      </ul>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-text3">
        <span data-testid="ventas-mostrando">Mostrando {{ fmtNumero(mostradas.length) }} de {{ fmtNumero(ordenadas.length) }} ventas</span>
        <BaseButton v-if="mostradas.length < ordenadas.length" variant="ghost" size="sm" data-testid="btn-ver-mas"
                    @click="visibles += PAGINA">Ver más</BaseButton>
      </div>
    </template>

    <div v-if="error" data-testid="ventas-error" role="alert"
         class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ error }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="ventas-reintentar" :loading="cargando" @click="cargar">Reintentar</BaseButton>
    </div>

    <GestionesClienteModal :open="!!viendo" :prosp-id="viendo?.cliente?.prosp_id ?? null"
                           :cliente="viendo?.cliente?.nombre || ''" @close="viendo = null" />
  </section>
</template>
