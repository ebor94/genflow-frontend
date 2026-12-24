<script setup>
/**
 * SalasVelacion.vue — homenajes en curso en las salas de velación (Homenajes360)
 * para que los asesores de Prenecesidad atiendan al contratante y registren visitas.
 * Cada tarjeta muestra además los datos del servicio (plan, exequias, destino
 * final y observaciones), que llegan en una segunda petición: la lista no los espera.
 * El ser querido, el contratante (el titular) y el solicitante salen de esa segunda
 * petición (ERP); si el ERP no tiene solicitante, sale el contacto de la lista
 * (H360): utils/personasSala, spec 2026-12-09 y 2026-12-24.
 */
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { salasApi } from '@/api/salasApi';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';
import { fmtFecha, fmtRelativo } from '@/utils/format';
import { personasSala } from '@/utils/personasSala';

import BaseButton from '@/components/ui/BaseButton.vue';
import EmptyState from '@/components/common/EmptyState.vue';
import AtenderContratanteModal from '@/components/salas/AtenderContratanteModal.vue';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';
import DatosServicio from '@/components/salas/DatosServicio.vue';
import GestionesSalaModal from '@/components/salas/GestionesSalaModal.vue';

const router = useRouter();
const toast = useToastStore();
const { notify, extract } = useApiError();

const CODIGOS_RECARGA = ['HOMENAJE_CERRADO', 'HOMENAJE_NO_ENCONTRADO', 'SIN_ATENDER'];
const AVISO_ERP = 'No se pudieron leer los datos del ERP. Las exequias de H360 sí se muestran.';
const AVISO_FALLA = 'No se pudieron cargar los datos del servicio.';

const homenajes = ref([]);
const cargando = ref(false);
const atendiendo = ref(null); // homenaje en la ventana de atención
const visita = ref(null);     // { homenajeId, prospecto, resumen } para RegistrarGestion
const viendoGestiones = ref(null); // homenaje cuyo historial del cliente se está viendo
const servicios = ref({});          // datos del servicio por id de homenaje
const cargandoServicios = ref(false);
const avisoServicios = ref(null);
let pedidoServicios = 0;            // solo se aplica la respuesta de la última petición

// Ser querido, contratante y solicitante de cada tarjeta (spec 2026-12-09).
const personasPor = computed(() => Object.fromEntries(
  homenajes.value.map((h) => [h.id, personasSala(h, servicios.value[h.id] || null)])
));

// "Cargando…" con la misma condición que DatosServicio: al recargar, una tarjeta
// que ya tenía datos los conserva.
function textoContratante(h) {
  const { contratante } = personasPor.value[h.id];
  if (contratante) return contratante.nombre;
  return cargandoServicios.value && !servicios.value[h.id] ? 'Cargando…' : 'Sin datos del ERP';
}

async function cargar() {
  cargando.value = true;
  try {
    homenajes.value = (await salasApi.listar()).data || [];
  } catch (e) {
    notify(e);
    return;
  } finally {
    cargando.value = false;
  }
  cargarServicios();
}

// Los datos anteriores se quedan hasta que llegan los nuevos: así una recarga
// después de atender no hace parpadear las tarjetas. Sin toast: el aviso de
// arriba dice qué pasó y deja reintentar.
async function cargarServicios() {
  const pedido = ++pedidoServicios;
  cargandoServicios.value = true;
  try {
    const { erp_error: erpError, servicios: datos } = (await salasApi.servicios()).data;
    if (pedido !== pedidoServicios) return;
    servicios.value = datos || {};
    avisoServicios.value = erpError ? AVISO_ERP : null;
  } catch {
    if (pedido !== pedidoServicios) return;
    avisoServicios.value = AVISO_FALLA;
  } finally {
    if (pedido === pedidoServicios) cargandoServicios.value = false;
  }
}

function etiqueta(h) {
  if (!h.cliente) return 'Sin atender';
  if (h.cliente.es_mio) return `Tu cliente · ${h.cliente.estado_nombre}`;
  return `Cliente de ${h.cliente.duenio_nombre} · ${h.cliente.estado_nombre}`;
}

function claseEtiqueta(h) {
  if (!h.cliente) return 'bg-warning/10 text-warning';
  return h.cliente.es_mio ? 'bg-sage/10 text-sage' : 'bg-cream text-text2';
}

function cuando(fecha) {
  const d = new Date(fecha);
  const hora = d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `hoy ${hora}` : `${fmtFecha(fecha)} ${hora}`;
}

function irAFicha(prospId, homenajeId) {
  router.push({ name: 'prenec-ficha', params: { id: prospId }, query: { homenaje: homenajeId } });
}

function onAtendido(homenaje, data) {
  atendiendo.value = null;
  if (data.es_mio) return irAFicha(data.prosp_id, homenaje.id);
  visita.value = {
    homenajeId: homenaje.id,
    resumen: data.resumen,
    prospecto: {
      prosp_id: data.prosp_id,
      prosp_area_id: data.prosp_area_id,
      prosp_grupo_id: data.prosp_grupo_id,
      persona: { persona_nombre: data.persona_nombre, persona_telefono_principal: data.persona_telefono },
      productos: []
    }
  };
}

async function registrarVisita(h) {
  try {
    const r = await salasApi.atender(h.id);
    onAtendido(h, r.data);
  } catch (e) {
    const codigo = e?.response?.data?.error;
    if (CODIGOS_RECARGA.includes(codigo)) {
      toast.warning(extract(e));
      cargar();
    } else {
      notify(e);
    }
  }
}

function onCerrado() {
  atendiendo.value = null;
  cargar();
}

function onVisitaRegistrada() {
  visita.value = null;
  cargar();
}

// Cerrar sin registrar: refresca para no dejar la tarjeta con una etiqueta vieja.
// Si ya se registró, onVisitaRegistrada dejó visita en null y recargó, así que no se repite.
function onVisitaCerrada() {
  const habiaVisita = visita.value !== null;
  visita.value = null;
  if (habiaVisita) cargar();
}

function onSalaCerrada() {
  visita.value = null;
  cargar();
}

// La sala cambió (terminó o perdió el vínculo) mientras se veían sus gestiones.
function onRecargarGestiones() {
  viendoGestiones.value = null;
  cargar();
}

onMounted(cargar);
</script>

<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 py-6 pb-24">
    <div class="flex items-center justify-between gap-3 mb-4">
      <div>
        <h1 class="font-serif text-2xl text-brown-deep">🏛️ Salas de velación</h1>
        <p class="text-sm text-text3">Homenajes en curso para atender al contratante</p>
      </div>
      <BaseButton variant="secondary" size="sm" :loading="cargando" @click="cargar">Recargar</BaseButton>
    </div>

    <div v-if="avisoServicios" data-testid="aviso-servicios" role="status"
         class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-sv border border-warning bg-warning/10 px-3 py-2 text-sm text-text1">
      <span>{{ avisoServicios }}</span>
      <BaseButton variant="secondary" size="sm" data-testid="reintentar-servicios"
                  :loading="cargandoServicios" @click="cargarServicios">Reintentar</BaseButton>
    </div>

    <EmptyState v-if="!cargando && !homenajes.length"
                titulo="No hay homenajes en curso en las salas"
                mensaje="Cuando Homenajes360 registre un homenaje en sala, aparecerá aquí."
                icono="🏛️" />

    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <article v-for="h in homenajes" :key="h.id" :data-testid="`homenaje-${h.id}`" class="sv-card p-4 space-y-2">
        <div class="flex items-center justify-between gap-2 text-xs text-text3">
          <span class="font-semibold truncate">{{ h.sala_nombre }} · {{ h.sede_nombre }}</span>
          <span class="shrink-0">{{ fmtRelativo(h.registrado_at) }}</span>
        </div>
        <div class="font-semibold text-text1">{{ personasPor[h.id].serQuerido || '—' }}</div>
        <div v-if="h.contrato" class="text-xs text-text3">Contrato {{ h.contrato }}</div>
        <DatosServicio :servicio="servicios[h.id] || null" :cargando="cargandoServicios" />
        <div :data-testid="`contratante-${h.id}`" class="text-sm">
          <span class="text-text3">Contratante:</span>
          {{ textoContratante(h) }}
          <span v-if="personasPor[h.id].contratante?.telefono" class="text-text3">· {{ personasPor[h.id].contratante.telefono }}</span>
        </div>
        <div :data-testid="`solicitante-${h.id}`" class="text-sm">
          <span class="text-text3">Solicitante:</span>
          {{ personasPor[h.id].solicitante?.nombre || 'Sin nombre registrado' }}
          <span v-if="personasPor[h.id].solicitante?.telefono" class="text-text3">· {{ personasPor[h.id].solicitante.telefono }}</span>
        </div>
        <span :data-testid="`etiqueta-${h.id}`"
              class="inline-block px-2 py-0.5 rounded-full text-xs font-semibold"
              :class="claseEtiqueta(h)">{{ etiqueta(h) }}</span>
        <ul v-if="h.visitas.length" class="text-xs text-text3 space-y-0.5">
          <li v-for="(v, i) in h.visitas" :key="i">🏛️ {{ v.asesor_nombre }} · {{ cuando(v.fecha_hora) }}</li>
        </ul>
        <div v-if="h.puede_atender || h.cliente" class="pt-1 flex flex-wrap gap-2">
          <template v-if="h.puede_atender">
            <BaseButton v-if="!h.cliente" :data-testid="`btn-atender-${h.id}`"
                        variant="primary" size="sm" :disabled="cargandoServicios"
                        @click="atendiendo = h">Atender contratante</BaseButton>
            <BaseButton v-else-if="h.cliente.es_mio" :data-testid="`btn-ficha-${h.id}`"
                        variant="primary" size="sm" @click="irAFicha(h.cliente.prosp_id, h.id)">Abrir ficha</BaseButton>
            <BaseButton v-else :data-testid="`btn-visita-${h.id}`"
                        variant="secondary" size="sm" @click="registrarVisita(h)">Registrar visita</BaseButton>
          </template>
          <BaseButton v-if="h.cliente" :data-testid="`btn-gestiones-${h.id}`"
                      variant="secondary" size="sm" @click="viendoGestiones = h">Ver gestiones</BaseButton>
        </div>
      </article>
    </div>

    <AtenderContratanteModal :open="!!atendiendo" :homenaje="atendiendo"
                             :servicio="atendiendo ? servicios[atendiendo.id] || null : null"
                             @close="atendiendo = null"
                             @atendido="(data) => onAtendido(atendiendo, data)"
                             @cerrado="onCerrado" />
    <RegistrarGestion :open="!!visita"
                      :prospecto="visita ? visita.prospecto : null"
                      :homenaje-sala-id="visita ? visita.homenajeId : null"
                      :resumen-cliente="visita ? visita.resumen : null"
                      @close="onVisitaCerrada"
                      @registrada="onVisitaRegistrada"
                      @sala-cerrada="onSalaCerrada" />
    <GestionesSalaModal :open="!!viendoGestiones" :homenaje="viendoGestiones"
                        :etiqueta="viendoGestiones ? etiqueta(viendoGestiones) : ''"
                        @close="viendoGestiones = null"
                        @recargar="onRecargarGestiones" />
  </div>
</template>
