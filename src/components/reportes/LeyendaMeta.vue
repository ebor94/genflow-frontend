<script setup>
/** Leyenda de las gráficas de ventas: el color de lo que suma a la meta y el de lo que no. */
</script>

<template>
  <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text2" data-testid="leyenda">
    <li class="flex items-center gap-1.5">
      <span class="h-2.5 w-2.5 rounded-sm bg-grafica-meta" aria-hidden="true" />Suma a la meta
    </li>
    <li class="flex items-center gap-1.5">
      <span class="h-2.5 w-2.5 rounded-sm bg-grafica-fuera" aria-hidden="true" />No suma a la meta
    </li>
  </ul>
</template>
