<script setup lang="ts">
import { useShortestPath } from '~/composables/useShortestPath'

const { status, canCalculate, calculate } = useShortestPath()
</script>

<template>
  <button
    type="button"
    class="w-full rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-gray-700 disabled:text-gray-400 md:w-auto"
    :disabled="!canCalculate || status === 'calculating'"
    @click="calculate()"
  >
    {{ status === 'calculating' ? 'Calculando...' : 'Calcular caminho' }}
  </button>
</template>
