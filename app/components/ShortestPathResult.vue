<script setup lang="ts">
import { useShortestPath } from '~/composables/useShortestPath'
import type { ActorNode } from '~/types/graph'

const { status, path } = useShortestPath()

function actorLabel(actor: ActorNode): string {
  return actor.birthYear ? `${actor.name} (${actor.birthYear})` : actor.name
}
</script>

<template>
  <section
    v-if="status === 'found' && path"
    class="rounded-md border border-gray-800 bg-gray-950/80 p-3"
  >
    <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
      <span>Saltos: <strong class="text-gray-100">{{ path.hops }}</strong></span>
      <span>Custo total: <strong class="text-gray-100">{{ path.cost }}</strong></span>
    </div>
    <ol class="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1 text-sm text-gray-100">
      <li v-for="(actor, position) in path.actors" :key="actor.id" class="flex gap-2 break-words">
        <span class="shrink-0 text-gray-500">{{ position + 1 }}.</span>
        <span class="min-w-0">{{ actorLabel(actor) }}</span>
      </li>
    </ol>
  </section>
</template>
