<script setup lang="ts">
import { useShortestPath } from '~/composables/useShortestPath'

const { noPathNotice } = useShortestPath()
</script>

<template>
  <section
    v-if="noPathNotice"
    class="rounded-md border border-gray-800 bg-gray-950/80 p-3"
  >
    <p class="break-words text-sm text-amber-300">
      Nenhum caminho encontrado entre os atores selecionados.
    </p>
  </section>
</template>
