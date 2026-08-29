<script setup lang="ts">
const { status, error } = useGraph()
</script>

<template>
  <div
    v-if="status === 'idle' || status === 'loading'"
    class="min-h-screen flex items-center justify-center bg-gray-950 text-gray-100"
  >
    <p class="text-lg animate-pulse">Carregando dados do IMDb...</p>
  </div>
  <div
    v-else-if="status === 'error'"
    class="min-h-screen flex items-center justify-center bg-gray-950 text-red-400"
  >
    <p class="text-lg">Não foi possível carregar os dados: {{ error }}</p>
  </div>
  <slot v-else />
</template>
