<script setup>
/**
 * EditarComercialModal — fuente, punto, prioridad, número de orden (contrato), número de orden
 * de parque, día de pago y nota inicial del prospecto.
 *
 *   <EditarComercialModal v-model:open="show" :prospecto="p" @guardado="cargar" />
 *
 * Envía solo lo que cambió con useProspectosStore().actualizar (PUT /prospectos/:id),
 * que además refresca la ficha activa. Los puntos son los del área (config.actual.puntos:
 * en Prenecesidad incluye Telemercadeo). Fuente o punto vacío se envía como null.
 */
import { ref, computed, watch } from 'vue';
import { useProspectosStore } from '@/stores/useProspectosStore';
import { useConfigStore } from '@/stores/useConfigStore';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';
import { MAX_ORDEN_SERVICIO, limpiarOrden } from '@/utils/ordenServicio';
import { AREAS } from '@/utils/areasIds';
import { DIAS_DEL_MES } from '@/utils/diaPago';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import BaseTextarea from '@/components/ui/BaseTextarea.vue';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  open:      { type: Boolean, required: true },
  prospecto: { type: Object,  required: true }
});
const emit = defineEmits(['update:open', 'guardado']);

const store = useProspectosStore();
const config = useConfigStore();
const toast = useToastStore();
const { notify } = useApiError();

const form = ref({});
const loading = ref(false);

const OPC_PRIORIDAD = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }));

// Si el prospecto tiene una fuente o un punto que ya no está en la lista, se agrega
// al principio para que se vea y no se pierda al guardar otros datos.
function conActual(opciones, id, etiqueta) {
  if (id == null || opciones.some((o) => o.value === String(id))) return opciones;
  return [{ value: String(id), label: etiqueta }, ...opciones];
}

const opcFuentes = computed(() => conActual(
  (config.actual?.fuentes || []).filter((f) => f.fuente_activa)
    .map((f) => ({ value: String(f.fuente_id), label: f.fuente_nombre })),
  props.prospecto?.prosp_fuente_id,
  props.prospecto?.fuente?.fuente_nombre || `Fuente ${props.prospecto?.prosp_fuente_id}`
));

const opcPuntos = computed(() => conActual(
  (config.actual?.puntos || []).filter((p) => p.punto_activo)
    .map((p) => ({ value: String(p.punto_id), label: `${p.punto_codigo} — ${p.punto_nombre}` })),
  props.prospecto?.prosp_punto_id,
  props.prospecto?.punto ? `${props.prospecto.punto.punto_codigo} — ${props.prospecto.punto.punto_nombre}` : `Punto ${props.prospecto?.prosp_punto_id}`
));

function inicial(p) {
  return {
    prosp_fuente_id:    p?.prosp_fuente_id == null ? '' : String(p.prosp_fuente_id),
    prosp_punto_id:     p?.prosp_punto_id == null ? '' : String(p.prosp_punto_id),
    prosp_prioridad:    String(p?.prosp_prioridad ?? 3),
    prosp_orden_servicio: p?.prosp_orden_servicio ?? '',
    prosp_orden_parque: p?.prosp_orden_parque ?? '',
    prosp_dia_pago:     p?.prosp_dia_pago == null ? '' : String(p.prosp_dia_pago),
    prosp_nota_inicial: p?.prosp_nota_inicial ?? ''
  };
}

// El día de pago se fija al cerrar la venta (spec 2026-12-03) y aquí se corrige. Aparece si el
// cliente ya tiene uno, o si es de Prenecesidad con la venta cerrada.
const muestraDiaPago = computed(() => props.prospecto?.prosp_dia_pago != null
  || (props.prospecto?.prosp_area_id === AREAS.PRENEC && !!props.prospecto?.estado?.estado_es_ganado));

watch(() => props.open, (v) => {
  if (v) form.value = inicial(props.prospecto);
}, { immediate: true });

const cambios = computed(() => {
  const base = inicial(props.prospecto);
  const f = form.value;
  const c = {};
  if (f.prosp_fuente_id !== base.prosp_fuente_id) c.prosp_fuente_id = f.prosp_fuente_id ? Number(f.prosp_fuente_id) : null;
  if (f.prosp_punto_id !== base.prosp_punto_id) c.prosp_punto_id = f.prosp_punto_id ? Number(f.prosp_punto_id) : null;
  if (f.prosp_prioridad !== base.prosp_prioridad) c.prosp_prioridad = Number(f.prosp_prioridad);
  const orden = limpiarOrden(f.prosp_orden_servicio);
  if (orden !== limpiarOrden(base.prosp_orden_servicio)) c.prosp_orden_servicio = orden || null;
  // La orden de parque lleva el cero adelante: se limpia de espacios y se envía tal cual (spec 2026-12-16).
  const parque = limpiarOrden(f.prosp_orden_parque);
  if (parque !== limpiarOrden(base.prosp_orden_parque)) c.prosp_orden_parque = parque || null;
  if (f.prosp_dia_pago !== base.prosp_dia_pago) c.prosp_dia_pago = f.prosp_dia_pago ? Number(f.prosp_dia_pago) : null;
  const nota = (f.prosp_nota_inicial ?? '').trim();
  if (nota !== base.prosp_nota_inicial.trim()) c.prosp_nota_inicial = nota;
  return c;
});

function cerrar() { emit('update:open', false); }

async function guardar() {
  if (loading.value) return;
  const c = cambios.value;
  if (!Object.keys(c).length) { cerrar(); return; }
  loading.value = true;
  try {
    await store.actualizar(props.prospecto.prosp_id, c);
    toast.success('Datos guardados');
    emit('guardado');
    cerrar();
  } catch (e) {
    notify(e);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" title="Editar datos comerciales" @close="cerrar">
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label class="sv-label" for="editar-comercial-fuente">Fuente</label>
        <select id="editar-comercial-fuente" v-model="form.prosp_fuente_id" data-testid="campo-fuente" class="sv-input">
          <option value="">Sin fuente</option>
          <option v-for="o in opcFuentes" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </div>
      <div>
        <label class="sv-label" for="editar-comercial-punto">Punto</label>
        <select id="editar-comercial-punto" v-model="form.prosp_punto_id" data-testid="campo-punto" class="sv-input">
          <option value="">Sin punto</option>
          <option v-for="o in opcPuntos" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </div>
      <BaseSelect v-model="form.prosp_prioridad" label="Prioridad (1-5)" :options="OPC_PRIORIDAD" data-testid="campo-prioridad" />
      <div>
        <label class="sv-label" for="editar-comercial-orden">Número de orden (contrato)</label>
        <input id="editar-comercial-orden" v-model="form.prosp_orden_servicio" data-testid="campo-orden"
               class="sv-input" :maxlength="MAX_ORDEN_SERVICIO" placeholder="Ej. 42662" autocomplete="off" />
      </div>
      <div>
        <label class="sv-label" for="editar-comercial-orden-parque">N.º orden de parque</label>
        <input id="editar-comercial-orden-parque" v-model="form.prosp_orden_parque" data-testid="campo-orden-parque"
               class="sv-input" :maxlength="MAX_ORDEN_SERVICIO" autocomplete="off"
               aria-describedby="editar-comercial-orden-parque-ayuda" />
        <p id="editar-comercial-orden-parque-ayuda" data-testid="ayuda-orden-parque" class="text-xs text-text3 mt-1">
          Con el cero adelante, ej. 024132
        </p>
      </div>
      <div v-if="muestraDiaPago">
        <label class="sv-label" for="editar-comercial-dia-pago">Día de pago (cada mes)</label>
        <select id="editar-comercial-dia-pago" v-model="form.prosp_dia_pago" data-testid="campo-dia-pago" class="sv-input">
          <option value="">Sin día</option>
          <option v-for="d in DIAS_DEL_MES" :key="d" :value="String(d)">{{ d }}</option>
        </select>
      </div>
    </div>
    <BaseTextarea v-model="form.prosp_nota_inicial" label="Nota inicial" class="mt-3" data-testid="campo-nota" />

    <template #footer>
      <BaseButton variant="secondary" @click="cerrar">Cancelar</BaseButton>
      <BaseButton variant="primary" :loading="loading" data-testid="guardar" @click="guardar">Guardar</BaseButton>
    </template>
  </BaseModal>
</template>
