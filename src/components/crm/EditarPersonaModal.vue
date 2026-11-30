<script setup>
/**
 * EditarPersonaModal — el asesor corrige los datos personales del cliente.
 *
 *   <EditarPersonaModal v-model:open="show" :persona="persona" :otras-areas="['PAP']" @guardado="cargar" />
 *
 * Envía solo los campos que cambiaron (PUT /personas/:id). El backend pasa el principal
 * anterior al alterno cuando este queda vacío o es el número nuevo, y registra cada
 * cambio. La persona es compartida entre áreas: el aviso lo recuerda.
 */
import { ref, computed, watch } from 'vue';
import dayjs from 'dayjs';
import { personasApi } from '@/api/personasApi';
import { useTelefono } from '@/composables/useTelefono';
import { useToastStore } from '@/stores/useToastStore';
import { useApiError } from '@/composables/useApiError';

import BaseModal from '@/components/ui/BaseModal.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseButton from '@/components/ui/BaseButton.vue';

const props = defineProps({
  open:       { type: Boolean, required: true },
  persona:    { type: Object,  required: true },
  otrasAreas: { type: Array,   default: () => [] }
});
const emit = defineEmits(['update:open', 'guardado']);

const toast = useToastStore();
const { notify } = useApiError();
const { normalizar } = useTelefono();

const CAMPOS = [
  'persona_nombre', 'persona_apellido', 'persona_telefono_principal', 'persona_telefono_alterno',
  'persona_email', 'persona_documento_tipo', 'persona_documento_num', 'persona_direccion',
  'persona_barrio', 'persona_ciudad', 'persona_fecha_nacimiento', 'persona_genero'
];
const TIPOS_DOC = ['CC', 'CE', 'PAS', 'TI', 'NIT'];
const hoy = dayjs().format('YYYY-MM-DD');

const form = ref({});
const loading = ref(false);
const duplicado = ref('');

// Los datos como texto: null se ve vacío. La fecha va al campo date como día.
function inicial(p) {
  const f = {};
  for (const k of CAMPOS) f[k] = p?.[k] == null ? '' : String(p[k]);
  f.persona_fecha_nacimiento = f.persona_fecha_nacimiento.slice(0, 10);
  return f;
}

watch(() => props.open, (v) => {
  if (!v) return;
  form.value = inicial(props.persona);
  duplicado.value = '';
}, { immediate: true });

const cambios = computed(() => {
  const base = inicial(props.persona);
  const c = {};
  for (const k of CAMPOS) {
    const valor = (form.value[k] ?? '').trim();
    if (valor !== base[k].trim()) c[k] = valor;
  }
  return c;
});

// El backend pasa el principal anterior al alterno si este queda vacío o es el número nuevo.
const avisoAlterno = computed(() => {
  const nuevo = normalizar(form.value.persona_telefono_principal);
  if (!nuevo || nuevo === normalizar(props.persona?.persona_telefono_principal)) return false;
  const alterno = (form.value.persona_telefono_alterno ?? '').trim();
  return !alterno || normalizar(alterno) === nuevo;
});

function cerrar() { emit('update:open', false); }

async function guardar() {
  if (loading.value) return;
  if ((form.value.persona_nombre ?? '').trim().length < 2) { toast.warning('Nombres requeridos'); return; }
  if (!(form.value.persona_telefono_principal ?? '').trim()) { toast.warning('Teléfono principal requerido'); return; }
  const c = cambios.value;
  if (!Object.keys(c).length) { cerrar(); return; }

  loading.value = true;
  duplicado.value = '';
  try {
    await personasApi.update(props.persona.persona_id, c);
    toast.success('Datos guardados');
    emit('guardado');
    cerrar();
  } catch (e) {
    if (e?.response?.data?.error === 'DUPLICATE_PHONE') {
      const otra = e.response.data.errors?.persona || {};
      duplicado.value = `Ese teléfono ya es de ${[otra.persona_nombre, otra.persona_apellido].filter(Boolean).join(' ')}`.trim();
    } else {
      notify(e);
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <BaseModal :open="open" title="Editar datos del cliente" max-width="max-w-2xl" @close="cerrar">
    <p v-if="otrasAreas.length" data-testid="aviso-otras-areas"
       class="mb-3 p-3 rounded border-l-4 border-gold bg-gold/5 text-sm text-text2">
      Este cliente también está en {{ otrasAreas.join(', ') }}; los cambios se verán allí.
    </p>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <BaseInput v-model="form.persona_nombre" label="Nombres" required />
      <BaseInput v-model="form.persona_apellido" label="Apellidos" />
      <div>
        <BaseInput v-model="form.persona_telefono_principal" label="Teléfono principal" required inputmode="tel" />
        <p v-if="avisoAlterno" data-testid="aviso-alterno" class="mt-1 text-xs text-text3">El número anterior quedará como alterno</p>
        <p v-if="duplicado" data-testid="error-duplicado" class="mt-1 text-xs text-danger">{{ duplicado }}</p>
      </div>
      <BaseInput v-model="form.persona_telefono_alterno" label="Teléfono alterno" inputmode="tel" />
      <BaseInput v-model="form.persona_email" label="Email" type="email" />
      <div>
        <label class="sv-label" for="editar-persona-doc-tipo">Tipo de documento</label>
        <select id="editar-persona-doc-tipo" v-model="form.persona_documento_tipo" data-testid="campo-documento-tipo" class="sv-input">
          <option value="">Sin dato</option>
          <option v-for="t in TIPOS_DOC" :key="t" :value="t">{{ t }}</option>
        </select>
      </div>
      <BaseInput v-model="form.persona_documento_num" label="Número de documento" />
      <BaseInput v-model="form.persona_ciudad" label="Ciudad" />
      <BaseInput v-model="form.persona_direccion" label="Dirección" class="sm:col-span-2" />
      <BaseInput v-model="form.persona_barrio" label="Barrio" />
      <div>
        <label class="sv-label" for="editar-persona-nacimiento">Fecha de nacimiento</label>
        <input id="editar-persona-nacimiento" v-model="form.persona_fecha_nacimiento" type="date" :max="hoy"
               data-testid="campo-nacimiento" class="sv-input" />
      </div>
      <div>
        <label class="sv-label" for="editar-persona-genero">Género</label>
        <select id="editar-persona-genero" v-model="form.persona_genero" data-testid="campo-genero" class="sv-input">
          <option value="">Sin dato</option>
          <option value="M">Masculino</option>
          <option value="F">Femenino</option>
          <option value="N">No informa</option>
        </select>
      </div>
    </div>

    <template #footer>
      <BaseButton variant="secondary" @click="cerrar">Cancelar</BaseButton>
      <BaseButton variant="primary" :loading="loading" data-testid="guardar" @click="guardar">Guardar</BaseButton>
    </template>
  </BaseModal>
</template>
