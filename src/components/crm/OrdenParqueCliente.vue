<script setup>
/**
 * OrdenParqueCliente.vue — datos de la orden de parque del ERP que el asesor
 * anotó en el cliente (spec 2026-12-16): la orden, el lote o la bóveda, las
 * exhumaciones, la cremación y los responsables.
 *
 *   <OrdenParqueCliente :prosp-id="p.prosp_id" :numero="p.prosp_orden_parque" />
 *
 * Pide GET /prospectos/:id/orden-parque al montarse y cada vez que cambia el
 * cliente o el número. Si algo falla, avisa y deja reintentar: el resto de la
 * ficha sigue igual. Cada bloque sale solo si tiene datos, y en cada uno solo
 * los datos con valor.
 */
import { ref, computed, watch } from 'vue';
import { prospectosApi } from '@/api/prospectosApi';
import { fmtFecha } from '@/utils/format';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  prospId: { type: Number, required: true },
  numero:  { type: String, required: true }
});

const AVISO_ERP = 'No se pudieron leer los datos del ERP.';
const AVISO_FALLA = 'No se pudieron cargar los datos de la orden de parque.';
const SIN_NOMBRE = 'Sin nombre registrado';

const datos = ref(null);
const cargando = ref(false);
const aviso = ref(null);
let pedido = 0;   // solo se aplica la respuesta de la última petición

// Reintentar conserva lo que ya se ve hasta que llega la respuesta nueva.
async function cargar() {
  const este = ++pedido;
  cargando.value = true;
  try {
    const r = (await prospectosApi.ordenParque(props.prospId)).data;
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
watch(() => [props.prospId, props.numero], () => {
  datos.value = null;
  aviso.value = null;
  cargar();
}, { immediate: true });

const noEncontrada = computed(() => datos.value?.encontrada === false);

// Las fechas llegan del ERP como 'YYYY-MM-DD'.
const fecha = (d) => (d ? fmtFecha(d) : null);
// Une las partes que tienen valor; null si ninguna tiene.
const unir = (...partes) => partes.filter(Boolean).join(' · ') || null;

// Datos de la orden, en este orden y solo los que tienen valor.
const datosOrden = computed(() => {
  const o = datos.value?.orden;
  if (!o) return [];
  const t = o.titular;
  const s = o.ser_querido;
  return [
    { clave: 'fecha', etiqueta: 'Fecha', valor: fecha(o.fecha) },
    { clave: 'sede', etiqueta: 'Sede', valor: o.sede },
    { clave: 'tipo', etiqueta: 'Tipo de servicio', valor: o.tipo_servicio },
    { clave: 'entidad', etiqueta: 'Entidad', valor: o.entidad },
    { clave: 'convenio', etiqueta: 'Convenio', valor: o.convenio },
    { clave: 'titular', etiqueta: 'Titular', valor: t ? unir(t.nombre || SIN_NOMBRE, t.telefono) : null },
    {
      clave: 'ser-querido', etiqueta: 'Ser querido',
      valor: s ? unir(s.nombre || SIN_NOMBRE, s.parentesco, s.fecha_fallecimiento && `falleció el ${fmtFecha(s.fecha_fallecimiento)}`) : null
    },
    { clave: 'destino', etiqueta: 'Destino final', valor: o.destino_final },
    { clave: 'ubicacion', etiqueta: 'Ubicación', valor: o.ubicacion },
    { clave: 'contrato', etiqueta: 'Contrato', valor: o.contrato },
    { clave: 'propietario', etiqueta: 'Propietario', valor: o.propietario },
    { clave: 'vendedor', etiqueta: 'Vendedor', valor: o.vendedor }
  ].filter((d) => d.valor);
});

function vigencia(l) {
  if (!l.inicia && !l.termina) return null;
  return `Vigencia: ${fecha(l.inicia) || '—'} – ${fecha(l.termina) || '—'}`;
}

const lotes = computed(() => (datos.value?.lotes || [])
  .map((l) => ({
    porCedula: l.vinculo === 'cedula',
    texto: unir(l.ubicacion, l.acomodacion, fecha(l.fecha), l.servicio, vigencia(l),
      l.propietario && `Propietario: ${l.propietario}`, l.contrato && `Contrato ${l.contrato}`)
  }))
  .filter((l) => l.texto));

const exhumaciones = computed(() => (datos.value?.exhumaciones || [])
  .map((e) => ({
    porCedula: e.vinculo === 'cedula',
    texto: unir(fecha(e.fecha), e.procedimiento, e.observaciones)
  }))
  .filter((e) => e.texto));

function reclamo(c) {
  const quien = c.nombres_reclama_cenizas ? ` por ${c.nombres_reclama_cenizas}` : '';
  const cuando = c.fecha_reclama_cenizas ? ` el ${fmtFecha(c.fecha_reclama_cenizas)}` : '';
  return quien || cuando ? `Reclamadas${quien}${cuando}` : null;
}

const cremaciones = computed(() => (datos.value?.cremaciones || [])
  .map((c) => unir(fecha(c.fecha), c.destino_cenizas && `Cenizas: ${c.destino_cenizas}`, reclamo(c)))
  .filter(Boolean));

const responsables = computed(() => (datos.value?.responsables || [])
  .filter((r) => r.nombre || r.telefono || r.parentesco || r.email)
  .map((r) => unir(r.nombre || SIN_NOMBRE, r.telefono, r.parentesco, r.email)));
</script>

<template>
  <section class="sv-card p-4 mb-4" data-testid="orden-parque">
    <h3 data-testid="parque-titulo" class="text-xs text-text3 uppercase tracking-wide mb-2">Orden de parque {{ numero }}</h3>

    <div v-if="aviso" data-testid="aviso-parque" role="status"
         class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span data-testid="aviso-parque-texto">{{ aviso }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="reintentar-parque"
                  :loading="cargando" @click="cargar">Reintentar</BaseButton>
    </div>

    <p v-if="cargando && !datos" data-testid="parque-cargando" class="text-xs text-text3 italic">Cargando…</p>

    <p v-if="noEncontrada" data-testid="parque-no-encontrada" class="text-sm text-text2">
      El ERP no tiene la orden de parque {{ numero }}. Revisa el número: las órdenes de parque llevan el cero adelante.
    </p>

    <div class="space-y-3">
      <div v-if="datosOrden.length" data-testid="parque-orden">
        <h4 class="text-xs font-semibold text-text2 mb-1">Orden</h4>
        <dl class="text-sm space-y-1">
          <div v-for="d in datosOrden" :key="d.clave" class="flex gap-2" :data-testid="`parque-${d.clave}`">
            <dt class="text-text3 w-32 shrink-0">{{ d.etiqueta }}</dt>
            <dd class="min-w-0 break-words">{{ d.valor }}</dd>
          </div>
        </dl>
      </div>

      <div v-if="lotes.length" data-testid="parque-lotes">
        <h4 class="text-xs font-semibold text-text2 mb-1">Lote o bóveda</h4>
        <ul class="text-sm space-y-1">
          <li v-for="(l, i) in lotes" :key="i" data-testid="parque-lote" class="break-words">
            <span v-if="l.porCedula" data-testid="lote-por-cedula"
                  class="mr-1 rounded-full bg-gold/10 px-2 py-0.5 text-xs font-semibold text-gold">por cédula</span>
            <span data-testid="lote-texto">{{ l.texto }}</span>
          </li>
        </ul>
      </div>

      <div v-if="exhumaciones.length" data-testid="parque-exhumaciones">
        <h4 class="text-xs font-semibold text-text2 mb-1">Exhumaciones</h4>
        <ul class="text-sm space-y-1">
          <li v-for="(e, i) in exhumaciones" :key="i" data-testid="parque-exhumacion" class="break-words">
            <span v-if="e.porCedula" data-testid="exhumacion-por-cedula"
                  class="mr-1 rounded-full bg-gold/10 px-2 py-0.5 text-xs font-semibold text-gold">por cédula</span>
            <span data-testid="exhumacion-texto">{{ e.texto }}</span>
          </li>
        </ul>
      </div>

      <div v-if="cremaciones.length" data-testid="parque-cremaciones">
        <h4 class="text-xs font-semibold text-text2 mb-1">Cremación</h4>
        <ul class="text-sm space-y-1">
          <li v-for="(c, i) in cremaciones" :key="i" data-testid="parque-cremacion" class="break-words">{{ c }}</li>
        </ul>
      </div>

      <div v-if="responsables.length" data-testid="parque-responsables">
        <h4 class="text-xs font-semibold text-text2 mb-1">Responsables</h4>
        <ul class="text-sm space-y-1">
          <li v-for="(r, i) in responsables" :key="i" data-testid="parque-responsable" class="break-words">{{ r }}</li>
        </ul>
      </div>
    </div>
  </section>
</template>
