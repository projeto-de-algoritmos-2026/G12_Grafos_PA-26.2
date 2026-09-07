<script setup lang="ts">
import { computed } from 'vue'
import { useEdgeMovies } from '~/composables/useEdgeMovies'

const CARD_WIDTH = 256
const CARD_HEIGHT = 224
const CURSOR_OFFSET = 16
const EDGE_MARGIN = 8

const { hovered, position } = useEdgeMovies()

function clamp(value: number, limit: number): number {
  return Math.min(Math.max(value + CURSOR_OFFSET, EDGE_MARGIN), Math.max(limit, EDGE_MARGIN))
}

const cardStyle = computed(() => {
  const width = typeof window === 'undefined' ? CARD_WIDTH + EDGE_MARGIN * 2 : window.innerWidth
  const height = typeof window === 'undefined' ? CARD_HEIGHT + EDGE_MARGIN * 2 : window.innerHeight

  return {
    left: `${clamp(position.value.x, width - CARD_WIDTH - EDGE_MARGIN)}px`,
    top: `${clamp(position.value.y, height - CARD_HEIGHT - EDGE_MARGIN)}px`,
    width: `${CARD_WIDTH}px`
  }
})
</script>

<template>
  <div
    v-if="hovered"
    class="pointer-events-none absolute z-20 rounded-md border border-gray-800 bg-gray-950/95 p-3 backdrop-blur"
    :style="cardStyle"
  >
    <p class="break-words text-xs font-semibold text-gray-100">
      {{ hovered.sourceName }} ↔ {{ hovered.targetName }}
    </p>
    <div class="mt-2 min-h-16">
      <ul v-if="hovered.titles.length > 0" class="space-y-1 text-xs text-gray-300">
        <li v-for="title in hovered.titles" :key="title" class="break-words">
          {{ title }}
        </li>
      </ul>
      <p v-else class="text-xs text-gray-500">
        Nenhum filme em comum registrado
      </p>
    </div>
    <p v-if="hovered.extraCount > 0" class="mt-1 text-xs text-gray-500">
      +{{ hovered.extraCount }} mais
    </p>
  </div>
</template>
