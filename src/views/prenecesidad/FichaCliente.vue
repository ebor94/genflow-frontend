<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { useProspectosStore } from '@/stores/useProspectosStore';
import { useGestionesStore } from '@/stores/useGestionesStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useConfigStore } from '@/stores/useConfigStore';
import { useApiError } from '@/composables/useApiError';
import { useTelefono } from '@/composables/useTelefono';
import { useAgenda } from '@/composables/useAgenda';
import { personasApi } from '@/api/personasApi';
import { salasApi } from '@/api/salasApi';
import { detalleInteres } from '@/utils/catalogoProductos';
import { fmtFecha, fmtNacimiento } from '@/utils/format';
import { nombreMotivoNoCompra } from '@/utils/motivosNoCompra';
import { textoDiaPago } from '@/utils/diaPago';

import StatusPill from '@/components/common/StatusPill.vue';
import EmptyState from '@/components/common/EmptyState.vue';
import HistorialItem from '@/components/common/HistorialItem.vue';
import QuickActionRow from '@/components/common/QuickActionRow.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import RegistrarGestion from '@/components/crm/RegistrarGestion.vue';
import VentasCliente from '@/components/crm/VentasCliente.vue';
import AgendarProximaModal from '@/components/crm/AgendarProximaModal.vue';
import ProspectosCrossArea from '@/components/crm/ProspectosCrossArea.vue';
import ReasignarProspectoModal from '@/components/crm/ReasignarProspectoModal.vue';
import EditarPersonaModal from '@/components/crm/EditarPersonaModal.vue';
import EditarComercialModal from '@/components/crm/EditarComercialModal.vue';
import EditarProductosModal from '@/components/crm/EditarProductosModal.vue';
import OrdenServicioCliente from '@/components/crm/OrdenServicioCliente.vue';
import OrdenParqueCliente from '@/components/crm/OrdenParqueCliente.vue';

const route  = useRoute();
const router = useRouter();
const store  = useProspectosStore();
const gestiones = useGestionesStore();
const auth = useAuthStore();
const config = useConfigStore();
const { notify } = useApiError();

const otrosProspectos = ref([]);
const puedeVerHistorial = computed(() => auth.rolNivel <= 3);
const { formato, waLink, saludoWhatsapp } = useTelefono();
const { urgencia } = useAgenda();

const showRegistrar = ref(false);
const showAgendar = ref(false);
const showReasignar = ref(false);
const showEditarPersona = ref(false);
const showEditarComercial = ref(false);
const showEditarProductos = ref(false);

// Visita en sala: solo si ?homenaje= apunta a un homenaje en curso de ESTE cliente.
const visitaSala = ref(null);

async function cargarVisitaSala() {
  visitaSala.value = null;
  const homenajeId = parseInt(route.query.homenaje);
  if (!homenajeId) return;
  try {
    const h = (await salasApi.obtener(homenajeId)).data;
    if (h && h.estado !== 'FINALIZADO' && h.puede_atender && h.cliente?.prosp_id === parseInt(route.params.id)) {
      visitaSala.value = h;
    }
  } catch {
    visitaSala.value = null; // cualquier error: la ficha funciona igual que siempre
  }
}

const p = computed(() => store.activo);
// Al cambiar de cliente, la visita del anterior sigue un momento: solo vale si es de este.
const visitaDeEste = computed(() => (visitaSala.value?.cliente?.prosp_id === p.value?.prosp_id ? visitaSala.value : null));
const persona = computed(() => p.value?.persona);
const GENEROS = { M: 'Masculino', F: 'Femenino', N: 'No informa' };
const documento = computed(() => [persona.value?.persona_documento_tipo, persona.value?.persona_documento_num].filter(Boolean).join(' '));
const convenio = computed(() => {
  const ini = p.value?.prosp_fecha_inicio_convenio;
  const fin = p.value?.prosp_fecha_vencimiento_convenio;
  return `${ini ? fmtFecha(ini) : '—'} – ${fin ? fmtFecha(fin) : '—'}`;
});
const whatsappFicha = computed(() => waLink(
  persona.value?.persona_telefono_principal,
  saludoWhatsapp(persona.value?.persona_nombre, auth.nombreCompleto)
) || '');
const historial = computed(() => gestiones.historial.get(parseInt(route.params.id)) || { items: [], hasMore: false, loading: false });

// Catálogo para corregir una venta, y aviso a la tarjeta de ventas de que debe recargar.
const productosArea = computed(() => (config.actual?.productos || [])
  .filter((x) => x.prod_area_id === p.value?.prosp_area_id && x.prod_activo));
const versionVentas = ref(0);

// Otras áreas donde el cliente tiene prospectos activos: aviso al editar sus datos personales.
const otrasAreas = computed(() => [...new Set(otrosProspectos.value
  .filter((o) => o.prosp_area_id !== p.value?.prosp_area_id)
  .map((o) => o.area?.area_nombre)
  .filter(Boolean))]);

async function cargar() {
  const id = parseInt(route.params.id);
  // Con otro cliente, la tarjeta de ventas ya recarga porque cambia su prospId.
  const mismoCliente = store.activo?.prosp_id === id;
  try {
    await store.fetchOne(id);
    if (mismoCliente) versionVentas.value += 1;
    await gestiones.fetchHistorial(id, { reset: true });
    // Cross-área: prospectos del cliente en otras áreas
    if (store.activo?.prosp_persona_id) {
      const r = await personasApi.prospectosActivos(store.activo.prosp_persona_id);
      otrosProspectos.value = r.data || [];
    }
  } catch (e) { notify(e); }
  await cargarVisitaSala();
}

onMounted(cargar);
watch(() => route.params.id, cargar);

async function cargarMas() {
  await gestiones.fetchHistorial(parseInt(route.params.id));
}

function llamar() {
  router.push({ name: 'prenec-llamada', params: { id: p.value.prosp_id } });
}
</script>

<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 py-6 pb-24">
    <button @click="router.back()" class="text-sm text-text3 hover:text-text1 mb-3">← Volver</button>

    <div v-if="!p" class="text-text3 text-center py-12">Cargando ficha...</div>

    <template v-else>
      <!-- Header -->
      <header class="sv-card p-5 mb-4">
        <div class="flex items-start justify-between gap-4 mb-3">
          <div class="flex items-center gap-3">
            <div class="w-14 h-14 rounded-full bg-gold/15 text-gold font-bold flex items-center justify-center text-xl">
              {{ (persona?.persona_nombre || '?').charAt(0).toUpperCase() }}
            </div>
            <div>
              <h1 class="font-serif text-2xl text-brown-deep">
                {{ persona?.persona_nombre }} {{ persona?.persona_apellido || '' }}
              </h1>
              <p class="text-sm text-text3">{{ formato(persona?.persona_telefono_principal) }}</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <StatusPill v-if="p.estado" :label="p.estado.estado_nombre" :color-hex="p.estado.estado_color_hex || '#8A6A52'" />
            <span v-if="p.prosp_motivo_no_compra" data-testid="motivo-no-compra" class="text-xs text-text3">Motivo: {{ nombreMotivoNoCompra(p.prosp_motivo_no_compra) }}</span>
            <BaseButton v-if="auth.puedeReasignar" variant="secondary" size="sm" @click="showReasignar = true">
              🔄 Reasignar
            </BaseButton>
          </div>
        </div>

        <QuickActionRow
          :telefono="persona?.persona_telefono_principal"
          :whatsapp="whatsappFicha"
          @registrar="showRegistrar = true"
          @agendar="showAgendar = true"
        />
      </header>

      <!-- Visita en sala de velación -->
      <section v-if="visitaDeEste" data-testid="aviso-visita-sala"
               class="sv-card p-4 mb-4 border-l-4 border-gold bg-gold/5 text-sm">
        🏛️ Visita en sala — {{ visitaSala.sala_nombre }}, {{ visitaSala.sede_nombre }} · homenaje de {{ visitaSala.nombre_ser_querido }}
      </section>

      <!-- Próxima gestión -->
      <section v-if="p.prosp_prox_gestion_fecha" class="sv-card p-4 mb-4 flex items-center justify-between"
               :class="urgencia(p.prosp_prox_gestion_fecha) === 'vencida'
                       ? 'border-l-4 border-danger bg-danger/5'
                       : 'border-l-4 border-warning bg-warning/5'">
        <div>
          <div class="text-xs text-text3 uppercase tracking-wide">Próxima gestión</div>
          <div class="font-semibold text-text1">
            {{ fmtFecha(p.prosp_prox_gestion_fecha) }} {{ p.prosp_prox_gestion_hora?.slice(0,5) || '' }}
          </div>
        </div>
        <BaseButton variant="ghost" size="sm" @click="showAgendar = true">Reagendar</BaseButton>
      </section>

      <!-- Datos -->
      <section class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div class="sv-card p-4">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-xs text-text3 uppercase tracking-wide">Contacto</h3>
            <button v-if="persona" type="button" data-testid="editar-contacto" aria-label="Editar datos de contacto"
                    class="text-xs text-gold hover:text-gold-bright font-semibold" @click="showEditarPersona = true">✏️ Editar</button>
          </div>
          <dl class="text-sm space-y-1.5">
            <div class="flex"><dt class="text-text3 w-28">Teléfono</dt><dd>{{ formato(persona?.persona_telefono_principal) }}</dd></div>
            <div v-if="persona?.persona_telefono_alterno" class="flex"><dt class="text-text3 w-28">Alterno</dt><dd>{{ formato(persona.persona_telefono_alterno) }}</dd></div>
            <div v-if="persona?.persona_email" class="flex"><dt class="text-text3 w-28">Email</dt><dd>{{ persona.persona_email }}</dd></div>
            <div v-if="persona?.persona_direccion" class="flex"><dt class="text-text3 w-28">Dirección</dt><dd>{{ persona.persona_direccion }}</dd></div>
            <div v-if="persona?.persona_barrio" class="flex"><dt class="text-text3 w-28">Barrio</dt><dd>{{ persona.persona_barrio }}</dd></div>
            <div v-if="persona?.persona_documento_num" class="flex" data-testid="dato-documento"><dt class="text-text3 w-28">Documento</dt><dd>{{ documento }}</dd></div>
            <div v-if="persona?.persona_ciudad" class="flex" data-testid="dato-ciudad"><dt class="text-text3 w-28">Ciudad</dt><dd>{{ persona.persona_ciudad }}</dd></div>
            <div v-if="persona?.persona_fecha_nacimiento" class="flex" data-testid="dato-nacimiento"><dt class="text-text3 w-28">Nacimiento</dt><dd>{{ fmtNacimiento(persona.persona_fecha_nacimiento) }}</dd></div>
            <div v-if="GENEROS[persona?.persona_genero]" class="flex" data-testid="dato-genero"><dt class="text-text3 w-28">Género</dt><dd>{{ GENEROS[persona.persona_genero] }}</dd></div>
          </dl>
        </div>

        <div class="sv-card p-4">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-xs text-text3 uppercase tracking-wide">Comercial</h3>
            <button type="button" data-testid="editar-comercial" aria-label="Editar datos comerciales"
                    class="text-xs text-gold hover:text-gold-bright font-semibold" @click="showEditarComercial = true">✏️ Editar</button>
          </div>
          <dl class="text-sm space-y-1.5">
            <div class="flex"><dt class="text-text3 w-28">Asesor</dt><dd>{{ p.asesor?.usr_nombre }} {{ p.asesor?.usr_apellido }}</dd></div>
            <div v-if="p.fuente" class="flex"><dt class="text-text3 w-28">Fuente</dt><dd>{{ p.fuente.fuente_nombre }}</dd></div>
            <div v-if="p.punto" class="flex"><dt class="text-text3 w-28">Punto</dt><dd>{{ p.punto.punto_nombre }}</dd></div>
            <div v-if="p.lista" class="flex"><dt class="text-text3 w-28">Lista</dt><dd>{{ p.lista.lista_nombre }}</dd></div>
            <div class="flex"><dt class="text-text3 w-28">Prioridad</dt><dd>{{ p.prosp_prioridad }} / 5</dd></div>
            <div v-if="p.prosp_orden_servicio" class="flex" data-testid="dato-orden"><dt class="text-text3 w-28">N.º de orden</dt><dd>{{ p.prosp_orden_servicio }}</dd></div>
            <div v-if="p.prosp_orden_parque" class="flex" data-testid="dato-orden-parque"><dt class="text-text3 w-28">Orden de parque</dt><dd>{{ p.prosp_orden_parque }}</dd></div>
            <div v-if="p.prosp_dia_pago" class="flex" data-testid="dato-dia-pago"><dt class="text-text3 w-28">Día de pago</dt><dd>{{ textoDiaPago(p.prosp_dia_pago) }}</dd></div>
            <div v-if="p.prosp_created_at" class="flex" data-testid="dato-creado"><dt class="text-text3 w-28">Creado</dt><dd>{{ fmtFecha(p.prosp_created_at) }}</dd></div>
            <div v-if="p.prosp_sap_contrato_id" class="flex" data-testid="dato-sap"><dt class="text-text3 w-28">Contrato SAP</dt><dd>{{ p.prosp_sap_contrato_id }}</dd></div>
            <div v-if="p.prosp_fecha_inicio_convenio || p.prosp_fecha_vencimiento_convenio" class="flex" data-testid="dato-convenio"><dt class="text-text3 w-28">Convenio</dt><dd>{{ convenio }}</dd></div>
          </dl>
        </div>
      </section>

      <!-- Orden de servicio del ERP (spec 2026-12-01) -->
      <OrdenServicioCliente v-if="p.prosp_orden_servicio" :prosp-id="p.prosp_id" :contrato="p.prosp_orden_servicio" />

      <!-- Orden de parque del ERP (spec 2026-12-16) -->
      <OrdenParqueCliente v-if="p.prosp_orden_parque" :prosp-id="p.prosp_id" :numero="p.prosp_orden_parque" />

      <!-- Productos -->
      <section class="sv-card p-4 mb-4">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs text-text3 uppercase tracking-wide">Productos de interés</h3>
          <button type="button" data-testid="editar-productos" aria-label="Editar productos de interés"
                  class="text-xs text-gold hover:text-gold-bright font-semibold" @click="showEditarProductos = true">✏️ Editar</button>
        </div>
        <div v-if="p.productos?.length" class="flex flex-wrap gap-2">
          <span v-for="pp in p.productos" :key="pp.pp_id" data-testid="interes"
                class="px-3 py-1 text-xs rounded-full bg-gold/10 text-gold border border-gold/30 font-semibold">
            <span v-if="pp.pp_es_principal">⭐</span>
            {{ pp.producto?.prod_nombre }}
            <span v-if="detalleInteres(pp)" class="font-normal">· {{ detalleInteres(pp) }}</span>
          </span>
        </div>
        <p v-else data-testid="sin-productos" class="text-sm text-text3">Sin productos de interés</p>
      </section>

      <VentasCliente :prosp-id="p.prosp_id" :productos="productosArea" :puede-corregir="auth.puedeReasignar" :version="versionVentas" />

      <!-- Nota inicial -->
      <section v-if="p.prosp_nota_inicial" class="sv-card p-4 mb-4">
        <h3 class="text-xs text-text3 uppercase tracking-wide mb-2">Nota inicial</h3>
        <p class="text-sm text-text2 whitespace-pre-line">{{ p.prosp_nota_inicial }}</p>
      </section>

      <!-- Cross-área: prospectos en otras áreas -->
      <section v-if="otrosProspectos.length > 1" class="mb-4">
        <ProspectosCrossArea
          :prospectos="otrosProspectos"
          :ocultar-area-id="p.prosp_area_id"
          tono="info"
        />
      </section>

      <!-- Historial -->
      <section class="sv-card p-4">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-serif text-lg text-brown-deep">Historial de gestiones</h3>
          <div class="flex items-center gap-3">
            <span class="text-xs text-text3">{{ historial.total }} total</span>
            <RouterLink v-if="puedeVerHistorial && p.prosp_persona_id"
                        :to="{ name: 'cliente-historial', params: { personaId: p.prosp_persona_id } }"
                        class="text-xs text-gold hover:text-gold-bright font-semibold">
              🔍 Ver historial cross-área
            </RouterLink>
          </div>
        </div>
        <EmptyState v-if="!historial.items.length && !historial.loading" titulo="Sin gestiones aún" mensaje="Registra la primera para comenzar el historial." icono="📋" />
        <div v-else class="space-y-0">
          <HistorialItem v-for="g in historial.items" :key="g.gest_id" :gestion="g" />
        </div>
        <div v-if="historial.hasMore" class="text-center mt-3">
          <BaseButton variant="ghost" size="sm" :loading="historial.loading" @click="cargarMas">Cargar más</BaseButton>
        </div>
      </section>

      <RegistrarGestion :open="showRegistrar" :prospecto="p"
                        :homenaje-sala-id="visitaDeEste ? visitaDeEste.id : null"
                        @close="showRegistrar = false" @registrada="cargar"
                        @sala-cerrada="visitaSala = null" />
      <AgendarProximaModal :open="showAgendar" :prospecto="p" @close="showAgendar = false" @actualizado="cargar" />
      <ReasignarProspectoModal :open="showReasignar" :prospecto="p" @close="showReasignar = false" @reasignado="cargar" />
      <EditarPersonaModal v-if="persona" v-model:open="showEditarPersona" :persona="persona"
                          :otras-areas="otrasAreas" @guardado="cargar" />
      <EditarComercialModal v-model:open="showEditarComercial" :prospecto="p" @guardado="cargar" />
      <EditarProductosModal v-model:open="showEditarProductos" :prospecto="p" :productos="productosArea"
                            @guardado="cargar" />
    </template>
  </div>
</template>
