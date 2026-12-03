<script setup>
/**
 * RegistrarGestion.vue — modal para registrar gestión inmutable.
 * Props: open, prospecto (objeto con prosp_id, prosp_grupo_id, prosp_area_id, persona, productos),
 *        homenajeSalaId (modo sala: canal fijo "visita_sala" y guardado por /sv/salas),
 *        resumenCliente (cliente de otro asesor: muestra resumen y oculta productos)
 * Emit: close, registrada (gestion, o null si la venta ya había quedado registrada), sala-cerrada
 *
 * Incluye editor opcional de productos de interés del cliente.
 * Si se modifican, se guardan antes de registrar la gestión.
 * Catálogos se leen del configStore (bootstrap por área).
 */
import { ref, computed, watch } from 'vue';
import { useConfigStore } from '@/stores/useConfigStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useGestionesStore } from '@/stores/useGestionesStore';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';
import { useTelefono } from '@/composables/useTelefono';
import { prospectosApi } from '@/api/prospectosApi';
import { salasApi } from '@/api/salasApi';
import { ventasApi } from '@/api/ventasApi';
import { AREAS } from '@/utils/areasIds';
import { tieneTipos } from '@/utils/catalogoProductos';
import { lineasIniciales, porDefinir, errorVenta, itemsVenta, nuevaClave, diaVenta } from '@/utils/ventas';
import { fmtCOP, fmtFecha, fmtFechaHora } from '@/utils/format';
import { MOTIVOS_NO_COMPRA, MOTIVO_OTRO, ESTADO_DESCARTADO } from '@/utils/motivosNoCompra';
import { DIAS_DEL_MES } from '@/utils/diaPago';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import SelectorProductos from '@/components/crm/SelectorProductos.vue';
import ProductosVendidos from '@/components/crm/ProductosVendidos.vue';
import FirmaCanvas from '@/components/common/FirmaCanvas.vue';

const props = defineProps({
  open: { type: Boolean, required: true },
  prospecto: { type: Object, default: null },
  homenajeSalaId: { type: Number, default: null },
  resumenCliente: { type: Object, default: null }
});
const emit = defineEmits(['close', 'registrada', 'sala-cerrada']);

const config = useConfigStore();
const auth = useAuthStore();
const gestiones = useGestionesStore();
const toast = useToastStore();
const { notify, extract } = useApiError();
const { capitalizar } = useTelefono();

const modoSala = computed(() => props.homenajeSalaId != null);
// Quien visita el cliente de otro asesor no edita sus productos.
const conProductos = computed(() => !props.resumenCliente);

const ETIQUETAS_CANAL = { llamada: '📞 Llamada', whatsapp: '💬 WhatsApp', presencial: '🤝 Presencial', correo: '✉️ Correo', visita_sala: '🏛️ Visita en sala' };
function etiquetaCanal(canal) { return ETIQUETAS_CANAL[canal] || canal; }

function formVacio() {
  return {
    gest_canal: props.homenajeSalaId != null ? 'visita_sala' : 'llamada',
    gest_resultado_id: '',
    gest_estado_nuevo_id: '',
    gest_motivo_no_compra: '',
    gest_comentario: '',
    gest_duracion_seg: null,
    gest_prox_fecha: '',
    gest_prox_hora: ''
  };
}

const form = ref(formVacio());
const saving = ref(false);

// ─── Productos de interés (editor opcional) ───
const editandoProductos = ref(false);
const productosSel = ref([]); // [{ prod_id, es_principal, nota }]
const productosOriginales = ref([]); // snapshot para detectar cambios

const grupoId = computed(() => props.prospecto?.prosp_grupo_id || null);
const areaId  = computed(() => props.prospecto?.prosp_area_id  || null);

const productosDisponibles = computed(() => {
  const all = config.actual?.productos || [];
  return all
    .filter(p => p.prod_area_id === areaId.value && p.prod_activo)
    .sort((a, b) => (a.prod_orden_display || 0) - (b.prod_orden_display || 0));
});

const conTipos = computed(() => tieneTipos(productosDisponibles.value));

// Un producto inactivo ya no está en el catálogo, pero el interés guardado trae su nombre.
function nombreProducto(prodId) {
  return productosDisponibles.value.find((p) => p.prod_id === prodId)?.prod_nombre
    || (props.prospecto?.productos || []).find((p) => p.pp_prod_id === prodId)?.producto?.prod_nombre
    || 'Producto no disponible';
}

const resultadosDelGrupo = computed(() => {
  const all = config.actual?.resultados || [];
  return all.filter(r => r.resultado_grupo_id === grupoId.value && r.resultado_activo);
});

const estadosDelGrupo = computed(() => {
  const all = config.actual?.estados || [];
  return all.filter(e => e.estado_grupo_id === grupoId.value && e.estado_activo);
});

const resultadoSeleccionado = computed(() =>
  resultadosDelGrupo.value.find(r => r.resultado_id === parseInt(form.value.gest_resultado_id))
);

const requiereFecha = computed(() => {
  if (resultadoSeleccionado.value?.resultado_requiere_fecha) return true;
  const e = estadosDelGrupo.value.find(x => x.estado_id === parseInt(form.value.gest_estado_nuevo_id));
  return e?.estado_requiere_fecha;
});

const opcResultados = computed(() => resultadosDelGrupo.value
  .sort((a, b) => a.resultado_orden - b.resultado_orden)
  .map(r => ({ value: r.resultado_id, label: `${r.resultado_icono || ''} ${r.resultado_nombre}`.trim() })));

const opcEstados = computed(() => [
  { value: '', label: '— sin cambio —' },
  ...estadosDelGrupo.value
    // Quien visita en sala al cliente de otro asesor no puede cerrarle el contrato.
    .filter(e => !(props.resumenCliente && e.estado_es_ganado))
    .sort((a, b) => a.estado_orden - b.estado_orden)
    .map(e => ({ value: e.estado_id, label: e.estado_nombre }))
]);

// ─── Venta al cerrar el contrato (áreas con catálogo por tipos) ───
const estadoGanado = computed(() => estadosDelGrupo.value.find(e => e.estado_es_ganado));
const cierra = computed(() => conProductos.value && conTipos.value
  && !!estadosDelGrupo.value.find(e => e.estado_id === parseInt(form.value.gest_estado_nuevo_id))?.estado_es_ganado);
const lineasVenta = ref([]);
const desdeIntereses = new Set(); // prod_id que entraron a la venta desde los intereses
const claveVenta = ref(nuevaClave()); // una por formulario: reintentar no registra otra venta
const ventasPrevias = ref([]); // las activas, de la más reciente a la más antigua
const diaPago = ref(''); // día del mes en que paga: obligatorio al cerrar (spec 2026-12-03)

// "Contrato firmado" sin cambio de estado no contaba como contrato: el estado pasa solo.
// Si el resultado cambia, se deshace; el que la persona elige a mano no se toca.
const estadoAutomatico = ref(null);
watch(() => form.value.gest_resultado_id, () => {
  if (resultadoSeleccionado.value?.resultado_codigo !== 'CONTRATO') {
    if (estadoAutomatico.value !== null && Number(form.value.gest_estado_nuevo_id) === estadoAutomatico.value) {
      form.value.gest_estado_nuevo_id = '';
    }
    estadoAutomatico.value = null;
  } else if (conProductos.value && conTipos.value && !form.value.gest_estado_nuevo_id && estadoGanado.value) {
    estadoAutomatico.value = estadoGanado.value.estado_id;
    form.value.gest_estado_nuevo_id = estadoAutomatico.value;
  }
});

watch(cierra, (v) => {
  if (!v) return;
  // Si cambia de estado y vuelve, conserva lo escrito, menos los intereses que haya quitado.
  const elegidos = new Set(productosSel.value.map(p => p.prod_id));
  const quitados = new Set([...desdeIntereses].filter(id => !elegidos.has(id)));
  quitados.forEach(id => desdeIntereses.delete(id));
  const lineas = lineasVenta.value.filter(l => !quitados.has(l.prod_id));
  const puestas = new Set(lineas.map(l => l.prod_id));
  const nuevas = lineasIniciales(productosSel.value, productosDisponibles.value, props.prospecto?.productos)
    .filter(l => !puestas.has(l.prod_id));
  nuevas.forEach(l => desdeIntereses.add(l.prod_id));
  lineasVenta.value = [...lineas, ...nuevas];
  consultarVentas();
});

async function consultarVentas() {
  const prospId = props.prospecto?.prosp_id;
  try {
    const ventas = (await ventasApi.deProspecto(prospId)).data || [];
    if (prospId === props.prospecto?.prosp_id) ventasPrevias.value = ventas.filter(x => !x.venta_anulada);
  } catch { /* es solo un aviso: sin él se puede cerrar igual */ }
}

const avisoVentasPrevias = computed(() => {
  const n = ventasPrevias.value.length;
  if (!n) return '';
  const total = fmtCOP(ventasPrevias.value.reduce((suma, v) => suma + Number(v.venta_total), 0));
  const fecha = fmtFecha(diaVenta(ventasPrevias.value[0]));
  const cuales = n === 1 ? `una venta de ${total} del ${fecha}` : `${n} ventas por ${total}; la última, del ${fecha}`;
  return `Este cliente ya tiene ${cuales}. Si registras otra, se suman.`;
});

// ¿El prospecto es de Prenecesidad? Lo usa la firma de la visita presencial (pideFirma).
const esDePrenec = computed(() => {
  const areaId = props.prospecto?.prosp_area_id;
  return auth.areasAccesibles.some((a) => a.area_id === areaId && a.area_codigo === 'PRENEC');
});

// Los cuatro canales valen en todas las áreas (spec 2026-12-01). El backend aplica la misma regla.
const opcCanales = [
  { value: 'llamada', label: '📞 Llamada' },
  { value: 'whatsapp', label: '💬 WhatsApp' },
  { value: 'presencial', label: '🤝 Presencial' },
  { value: 'correo', label: '✉️ Correo' }
];

// ─── Firma del cliente en la visita presencial (spec 2026-11-30, bloque 4) ───
// Solo en Prenecesidad y con el canal Presencial: es la constancia de la visita. El
// backend aplica la misma regla y rechaza la gestión sin firma.
// Se decide también por el área del prospecto: auth.areasAccesibles no siempre la trae
// (p. ej. un SUPER_ADMIN) y el backend la exige igual.
const pideFirma = computed(() =>
  (esDePrenec.value || props.prospecto?.prosp_area_id === AREAS.PRENEC)
  && !modoSala.value && form.value.gest_canal === 'presencial');

function firmaVacia() {
  const persona = props.prospecto?.persona;
  const nom = String(persona?.persona_nombre || '').trim();
  const sinNombre = !nom || nom.toLowerCase() === '(sin nombre)';
  return { imagen: '', nombre: sinNombre ? '' : capitalizar(`${nom} ${persona?.persona_apellido || ''}`) };
}
const firma = ref(firmaVacia());

// Al salir de Presencial el recuadro se desmonta; al volver nace en blanco, así que la
// imagen vieja no puede quedar marcada como "registrada". El nombre se conserva.
watch(pideFirma, (visible) => { if (!visible) firma.value.imagen = ''; });

// ─── Motivo de no compra al descartar (spec 2026-12-03) ───
// Solo en Prenecesidad y al pasar a Descartado. Con «Otro», el comentario es obligatorio.
// El backend aplica las mismas reglas.
const pideMotivo = computed(() =>
  (esDePrenec.value || props.prospecto?.prosp_area_id === AREAS.PRENEC)
  && estadosDelGrupo.value.find(e => e.estado_id === parseInt(form.value.gest_estado_nuevo_id))?.estado_codigo === ESTADO_DESCARTADO);
const comentarioObligatorio = computed(() => pideMotivo.value && form.value.gest_motivo_no_compra === MOTIVO_OTRO);
// Si cambia el estado, el motivo elegido no se arrastra.
watch(() => form.value.gest_estado_nuevo_id, () => { form.value.gest_motivo_no_compra = ''; });

const constancia = computed(() => ({
  asesor: capitalizar(auth.nombreCompleto),
  fecha: fmtFecha(new Date(), 'D [de] MMMM [de] YYYY')
}));

function inicializar() {
  form.value = formVacio();
  firma.value = firmaVacia();
  estadoAutomatico.value = null;
  // Cargar productos actuales del prospecto
  const actuales = (props.prospecto?.productos || []).map(p => ({
    prod_id:      p.pp_prod_id,
    es_principal: !!p.pp_es_principal,
    nota:         p.pp_nota || null
  }));
  productosSel.value = JSON.parse(JSON.stringify(actuales));
  productosOriginales.value = JSON.parse(JSON.stringify(actuales));
  editandoProductos.value = false;
  lineasVenta.value = [];
  desdeIntereses.clear();
  claveVenta.value = nuevaClave();
  ventasPrevias.value = [];
  diaPago.value = props.prospecto?.prosp_dia_pago ? String(props.prospecto.prosp_dia_pago) : '';
}

// Si cambia el cliente con la ventana abierta, empieza de cero: lo escrito era del anterior.
// Un refresco del mismo cliente no borra nada.
watch([() => props.open, () => props.prospecto?.prosp_id], ([abierta]) => {
  if (abierta) inicializar();
});

function estaSeleccionado(prodId) {
  return productosSel.value.some(p => p.prod_id === prodId);
}

function esPrincipal(prodId) {
  return productosSel.value.find(p => p.prod_id === prodId)?.es_principal;
}

function toggleProducto(prodId) {
  const i = productosSel.value.findIndex(p => p.prod_id === prodId);
  if (i >= 0) {
    productosSel.value.splice(i, 1);
  } else {
    // Si es el primer producto, marcarlo principal
    const esPrimero = productosSel.value.length === 0;
    productosSel.value.push({ prod_id: prodId, es_principal: esPrimero, nota: null });
  }
}

function marcarPrincipal(prodId) {
  // Desmarcar los demás, marcar este
  productosSel.value = productosSel.value.map(p => ({
    ...p,
    es_principal: p.prod_id === prodId
  }));
}

const productosCambiaron = computed(() => {
  if (productosSel.value.length !== productosOriginales.value.length) return true;
  const orig = new Map(productosOriginales.value.map(p => [p.prod_id, p.es_principal]));
  for (const p of productosSel.value) {
    if (!orig.has(p.prod_id)) return true;
    if (orig.get(p.prod_id) !== p.es_principal) return true;
  }
  return false;
});

async function submit() {
  if (!form.value.gest_resultado_id) {
    toast.warning('Selecciona un resultado'); return;
  }
  if (requiereFecha.value && !form.value.gest_prox_fecha) {
    toast.warning('Este resultado requiere agendar próxima gestión'); return;
  }
  if (pideMotivo.value) {
    if (!form.value.gest_motivo_no_compra) { toast.warning('Escoge el motivo de no compra'); return; }
    if (comentarioObligatorio.value && !String(form.value.gest_comentario || '').trim()) {
      toast.warning('Escribe el motivo en el comentario'); return;
    }
  }
  // Validar máx 1 principal
  const principales = productosSel.value.filter(p => p.es_principal).length;
  if (principales > 1) {
    toast.warning('Solo puede haber un producto principal'); return;
  }
  if (cierra.value) {
    const falta = errorVenta(lineasVenta.value);
    if (falta) { toast.warning(falta); return; }
    if (!diaPago.value) { toast.warning('Escoge el día de pago'); return; }
  }
  if (pideFirma.value) {
    if (!firma.value.imagen) { toast.warning('Falta la firma del cliente'); return; }
    if (firma.value.nombre.trim().length < 2) { toast.warning('Escribe el nombre de quien firma'); return; }
  }
  // Lo que se envía se decide aquí: si algo cambia mientras se guarda, no se mezcla.
  const prospId = props.prospecto?.prosp_id;
  const homenajeId = props.homenajeSalaId;
  const productos = productosSel.value;
  const base = {
    gest_resultado_id: parseInt(form.value.gest_resultado_id),
    gest_estado_nuevo_id: form.value.gest_estado_nuevo_id ? parseInt(form.value.gest_estado_nuevo_id) : null,
    gest_comentario: form.value.gest_comentario || null,
    gest_prox_fecha: form.value.gest_prox_fecha || null,
    gest_prox_hora:  form.value.gest_prox_hora || null
  };
  if (cierra.value) base.venta = { clave: claveVenta.value, items: itemsVenta(lineasVenta.value), dia_pago: Number(diaPago.value) };
  if (pideMotivo.value) base.gest_motivo_no_compra = form.value.gest_motivo_no_compra;
  const gestion = {
    gest_prosp_id: prospId,
    gest_canal: form.value.gest_canal,
    gest_duracion_seg: form.value.gest_duracion_seg || null,
    ...base
  };
  if (pideFirma.value) gestion.firma = { imagen: firma.value.imagen, nombre: firma.value.nombre.trim() };

  saving.value = true;
  try {
    // 1) Si los productos cambiaron, guardarlos primero
    if (conProductos.value && productosCambiaron.value) {
      await prospectosApi.actualizarProductos(prospId, productos);
      toast.info(`Productos actualizados (${productos.length})`);
    }

    // 2) Registrar gestión
    const g = homenajeId != null
      ? (await salasApi.registrarVisita(homenajeId, base)).data
      : await gestiones.registrar(gestion);
    toast.success('Gestión registrada');
    emit('registrada', g);
    emit('close');
  } catch (e) {
    const codigo = e?.response?.data?.error;
    if (homenajeId != null && (codigo === 'HOMENAJE_CERRADO' || codigo === 'HOMENAJE_NO_ENCONTRADO')) {
      // El homenaje terminó mientras el formulario estaba abierto: avisar y soltar el modo sala.
      toast.warning(extract(e));
      emit('sala-cerrada');
      emit('close');
    } else if (base.venta && codigo === 'CONFLICT') {
      // Un intento anterior sí se guardó, aunque su respuesta no llegó.
      toast.info('La venta ya había quedado registrada con lo que se envió primero. Revísala en la ficha.');
      emit('registrada', null);
      emit('close');
    } else {
      notify(e);
      // Pudo haberse guardado sin que llegara la respuesta: el aviso sale antes de reintentar.
      if (base.venta) await consultarVentas();
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" title="Registrar gestión" max-width="max-w-xl" @close="emit('close')">
    <div v-if="prospecto?.persona" class="mb-4 pb-3 border-b border-text3/10">
      <div class="text-xs text-text3">Sobre el prospecto:</div>
      <div class="font-semibold text-text1">
        {{ prospecto.persona.persona_nombre }} {{ prospecto.persona.persona_apellido || '' }}
      </div>
      <div class="text-xs text-text3">{{ prospecto.persona.persona_telefono_principal }}</div>
    </div>

    <div v-if="resumenCliente" data-testid="resumen-cliente-sala"
         class="sv-card border border-gold/30 bg-gold/5 p-3 mb-4 text-sm space-y-1">
      <div>
        <span class="text-text3">Cliente de</span>{{ ' ' }}<strong>{{ resumenCliente.duenio_nombre || '—' }}</strong>
        · {{ resumenCliente.estado_nombre || '—' }}
      </div>
      <div v-if="resumenCliente.prox_gestion_fecha">
        <span class="text-text3">Próxima gestión:</span> {{ fmtFecha(resumenCliente.prox_gestion_fecha) }}
      </div>
      <div v-if="resumenCliente.ultima_gestion">
        <span class="text-text3">Última gestión:</span>
        {{ fmtFechaHora(resumenCliente.ultima_gestion.fecha_hora) }}
        · {{ etiquetaCanal(resumenCliente.ultima_gestion.canal) }}
        · {{ resumenCliente.ultima_gestion.resultado_nombre || 'sin resultado' }}
      </div>
    </div>

    <form @submit.prevent="submit" class="space-y-4">
      <BaseSelect v-if="!modoSala" v-model="form.gest_canal" label="Canal" :options="opcCanales" required />
      <div v-else data-testid="canal-fijo-sala" class="text-sm text-text2">
        Canal: <strong>🏛️ Visita en sala</strong>
      </div>
      <BaseSelect v-model="form.gest_resultado_id" label="Resultado *" :options="opcResultados" required />
      <BaseSelect v-model="form.gest_estado_nuevo_id" label="Cambiar estado a..." :options="opcEstados"
                  @update:model-value="estadoAutomatico = null" />
      <div v-if="pideMotivo">
        <label class="sv-label" for="registrar-motivo">Motivo de no compra<span class="text-danger ml-0.5">*</span></label>
        <select id="registrar-motivo" v-model="form.gest_motivo_no_compra" data-testid="campo-motivo" class="sv-input">
          <option value="" disabled>Seleccione...</option>
          <option v-for="m in MOTIVOS_NO_COMPRA" :key="m.codigo" :value="m.codigo">{{ m.nombre }}</option>
        </select>
      </div>

      <BaseTextarea v-model="form.gest_comentario" label="Comentario / observaciones" rows="3"
                    :required="comentarioObligatorio" />
      <p v-if="comentarioObligatorio" data-testid="aviso-otro" class="text-xs text-warning -mt-2">Escribe el motivo en el comentario</p>
      <div v-if="pideFirma" data-testid="seccion-firma" class="space-y-2 border-t border-text3/10 pt-3">
        <div class="text-sm font-semibold text-text1">✍️ Firma del cliente</div>
        <p data-testid="texto-constancia" class="text-sm text-text2">
          Firmo como constancia de que <strong>{{ constancia.asesor }}</strong> de Los Olivos me visitó hoy, <strong>{{ constancia.fecha }}</strong>. Esta firma se guarda solo como constancia de la visita.
        </p>
        <FirmaCanvas v-model="firma.imagen" />
        <BaseInput v-model="firma.nombre" label="Nombre de quien firma" autocomplete="off" />
      </div>

      <div v-if="form.gest_canal === 'llamada'" class="grid grid-cols-2 gap-3">
        <BaseInput v-model.number="form.gest_duracion_seg" label="Duración (segundos)" type="number" inputmode="numeric" placeholder="120" />
      </div>

      <div v-if="requiereFecha" class="sv-card border border-warning/40 bg-warning/5 p-3">
        <div class="text-xs text-warning font-semibold mb-2">⚠️ Este resultado requiere próxima gestión</div>
        <div class="grid grid-cols-2 gap-3">
          <BaseInput v-model="form.gest_prox_fecha" label="Fecha" type="date" required />
          <BaseInput v-model="form.gest_prox_hora"  label="Hora"  type="time" />
        </div>
      </div>

      <!-- Venta: reemplaza a los intereses mientras se cierra el contrato -->
      <div v-if="cierra" data-testid="venta" class="border-t border-text3/10 pt-3 space-y-2">
        <div class="text-sm font-semibold text-text1">🧾 Productos vendidos</div>
        <p v-if="avisoVentasPrevias" data-testid="venta-previa" class="text-xs text-warning">{{ avisoVentasPrevias }}</p>
        <ProductosVendidos v-model="lineasVenta" :productos="productosDisponibles"
                           :por-definir="porDefinir(productosSel, productosDisponibles)" />
        <div>
          <label class="sv-label" for="registrar-dia-pago">Día de pago de cada mes<span class="text-danger ml-0.5">*</span></label>
          <select id="registrar-dia-pago" v-model="diaPago" data-testid="campo-dia-pago" class="sv-input">
            <option value="" disabled>Seleccione...</option>
            <option v-for="d in DIAS_DEL_MES" :key="d" :value="String(d)">{{ d }}</option>
          </select>
        </div>
        <p v-if="productosCambiaron" data-testid="intereses-sin-guardar" class="text-xs text-text3">También se guardarán los cambios en los productos de interés.</p>
      </div>

      <!-- Editor de productos de interés -->
      <div v-else-if="conProductos" class="border-t border-text3/10 pt-3">
        <div class="flex items-center justify-between mb-2">
          <div>
            <div class="text-sm font-semibold text-text1">🛒 Productos de interés</div>
            <div class="text-xs text-text3">
              {{ productosSel.length }} seleccionado{{ productosSel.length === 1 ? '' : 's' }}
              <span v-if="productosCambiaron" class="text-warning font-semibold ml-1">· hay cambios sin guardar</span>
            </div>
          </div>
          <button type="button"
                  class="text-xs text-area-emp underline hover:text-brown-warm"
                  @click="editandoProductos = !editandoProductos">
            {{ editandoProductos ? 'Ocultar' : 'Editar' }}
          </button>
        </div>

        <!-- Vista compacta cuando no se edita -->
        <div v-if="!editandoProductos && productosSel.length" class="flex flex-wrap gap-1.5">
          <span v-for="p in productosSel" :key="p.prod_id"
                class="px-2 py-1 rounded-full text-xs font-medium"
                :class="p.es_principal ? 'bg-gold text-white' : 'bg-cream border border-text3/30 text-text2'">
            <span v-if="p.es_principal">⭐ </span>
            {{ nombreProducto(p.prod_id) }}
          </span>
        </div>
        <div v-if="!editandoProductos && !productosSel.length" class="text-xs text-text3 italic">
          Sin productos registrados
        </div>

        <!-- Editor expandido -->
        <SelectorProductos v-if="editandoProductos && conTipos" v-model="productosSel"
                           :productos="productosDisponibles" :actuales="prospecto?.productos || []" />
        <div v-else-if="editandoProductos" class="space-y-2 max-h-56 overflow-y-auto pr-1">
          <p class="text-xs text-text3 mb-2">
            Marca los productos de interés del cliente. Marca la estrella ⭐ del producto principal.
          </p>
          <label v-for="prod in productosDisponibles" :key="prod.prod_id"
                 class="flex items-center gap-2 p-2 rounded-sv hover:bg-cream/40 cursor-pointer transition-colors">
            <input type="checkbox"
                   :checked="estaSeleccionado(prod.prod_id)"
                   @change="toggleProducto(prod.prod_id)"
                   class="w-4 h-4 accent-gold" />
            <div class="flex-1 min-w-0">
              <div class="text-sm font-medium text-text1 truncate">{{ prod.prod_nombre }}</div>
              <div class="text-xs text-text3">
                {{ prod.prod_categoria || 'Sin categoría' }}
                <span v-if="prod.prod_precio_base">· {{ new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(prod.prod_precio_base) }}</span>
              </div>
            </div>
            <button v-if="estaSeleccionado(prod.prod_id)"
                    type="button"
                    @click.prevent="marcarPrincipal(prod.prod_id)"
                    class="shrink-0 px-2 py-1 rounded text-xs font-bold transition-colors"
                    :class="esPrincipal(prod.prod_id)
                      ? 'bg-gold text-white'
                      : 'bg-cream border border-text3/30 text-text3 hover:text-gold'"
                    :title="esPrincipal(prod.prod_id) ? 'Es principal' : 'Marcar principal'">
              ⭐
            </button>
          </label>
        </div>
      </div>
    </form>

    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">Cancelar</BaseButton>
      <BaseButton variant="primary" :loading="saving" @click="submit">Registrar</BaseButton>
    </template>
  </BaseModal>
</template>
