<script setup>
/**
 * AgeCard.vue — tarjeta de gestión en agenda
 * Props: prospecto (con persona, estado y asesor), whatsapp (enlace de WhatsApp),
 *        mostrarAsesor (línea "Asesor: …"; solo el panel del día, para quien ve varios asesores)
 * Emite: abrir, llamar
 */
import { computed } from 'vue';
import { useAgenda } from '@/composables/useAgenda';
import { useTelefono } from '@/composables/useTelefono';
import { useAuthStore } from '@/stores/useAuthStore';
import StatusPill from './StatusPill.vue';
import IconoWhatsapp from './IconoWhatsapp.vue';
import { etiquetaAsesor } from '@/utils/nombres';

const props = defineProps({
  prospecto: { type: Object, required: true },
  // Solo el panel del día lo activa; la agenda y SVC no muestran WhatsApp.
  whatsapp: { type: Boolean, default: false },
  // Solo el panel del día lo activa, para quien ve varios asesores.
  mostrarAsesor: { type: Boolean, default: false }
});
const emit = defineEmits(['abrir', 'llamar']);

const { urgencia, colorUrgencia } = useAgenda();
const { formato, linkTel, waLink, saludoWhatsapp, primerNombre } = useTelefono();

const u = computed(() => urgencia(props.prospecto.prosp_prox_gestion_fecha));
const color = computed(() => colorUrgencia(u.value));
const hora = computed(() => props.prospecto.prosp_prox_gestion_hora?.slice(0, 5) || '—');
const p = computed(() => props.prospecto.persona);
const auth = useAuthStore();
const enlaceWhatsapp = computed(() => props.whatsapp && waLink(
  p.value?.persona_telefono_principal,
  saludoWhatsapp(p.value?.persona_nombre, auth.nombreCompleto)
));
const etiquetaWhatsapp = computed(() => {
  const nombre = primerNombre(p.value?.persona_nombre);
  return `WhatsApp${nombre ? ` de ${nombre}` : ''} (se abre en otra pestaña)`;
});
</script>

<template>
  <div class="sv-card p-3 flex items-center gap-3 border-l-4 hover:shadow-sv-pop transition-shadow cursor-pointer"
       :style="`border-left-color: ${color}`"
       @click="emit('abrir', prospecto)">
    <div class="text-xs text-text3 font-semibold min-w-[40px]">{{ hora }}</div>
    <div class="flex-1 min-w-0">
      <div class="font-semibold text-text1 truncate">
        {{ p?.persona_nombre }} {{ p?.persona_apellido || '' }}
      </div>
      <div class="text-xs text-text3 flex items-center gap-2 mt-0.5">
        <span>{{ formato(p?.persona_telefono_principal) }}</span>
        <span v-if="prospecto.estado">·</span>
        <StatusPill v-if="prospecto.estado"
                    :label="prospecto.estado.estado_nombre"
                    :color-hex="prospecto.estado.estado_color_hex || color" />
      </div>
      <div v-if="mostrarAsesor" data-testid="asesor" class="text-xs text-text3 mt-0.5 truncate">
        {{ etiquetaAsesor(prospecto.asesor) }}
      </div>
    </div>
    <a v-if="enlaceWhatsapp" :href="enlaceWhatsapp" target="_blank" rel="noopener" @click.stop
       data-testid="whatsapp" :aria-label="etiquetaWhatsapp"
       class="sv-btn-secondary py-1 px-3 text-xs">
      <IconoWhatsapp class="w-4 h-4 text-[#128C7E]" />
    </a>
    <a :href="linkTel(p?.persona_telefono_principal)"
       @click.stop
       class="sv-btn-secondary py-1 px-3 text-xs">
      📞
    </a>
  </div>
</template>
