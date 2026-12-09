<script setup>
/**
 * FiltroAsesor.vue — filtro de asesor de los reportes de Prenecesidad (spec 2026-12-09).
 * Las opciones son los asesores del rango con su conteo. El asesor elegido sigue en la lista,
 * con (0), aunque el rango nuevo no lo traiga: así el filtro no queda en blanco.
 */
import { ref, computed } from 'vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';

const props = defineProps({
  modelValue: { type: String, default: 'todos' },
  asesores: { type: Array, default: () => [] } // [{ usr_id, nombre, total }]
});
const emit = defineEmits(['update:modelValue']);

const elegido = ref(null); // { usr_id, nombre } del último asesor elegido

const opciones = computed(() => {
  const lista = props.asesores.map((a) => ({ value: String(a.usr_id), label: `${a.nombre} (${a.total})` }));
  const e = elegido.value;
  if (e && String(e.usr_id) === props.modelValue && !lista.some((o) => o.value === props.modelValue)) {
    lista.push({ value: String(e.usr_id), label: `${e.nombre} (0)` });
  }
  return [{ value: 'todos', label: 'Todos los asesores' }, ...lista];
});

function elegir(valor) {
  const a = props.asesores.find((x) => String(x.usr_id) === valor);
  elegido.value = a ? { usr_id: a.usr_id, nombre: a.nombre } : null;
  emit('update:modelValue', valor);
}
</script>

<template>
  <BaseSelect :model-value="modelValue" label="Asesor" :options="opciones"
              data-testid="filtro-asesor" class="w-64" @update:model-value="elegir" />
</template>
