<script setup lang="ts">
import { onMounted } from 'vue'
import { useActorSearch } from '~/composables/useActorSearch'
import { useActorSelection } from '~/composables/useActorSelection'

const { ensureIndex } = useActorSearch()
const { source, target, selectActor } = useActorSelection()

onMounted(() => {
  ensureIndex()
})
</script>

<template>
  <div
    class="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center p-3 sm:p-4"
  >
    <div
      class="pointer-events-auto flex w-full max-w-3xl flex-col gap-3 rounded-lg border border-gray-800 bg-gray-900/90 p-3 backdrop-blur md:flex-row md:gap-4 md:p-4"
    >
      <ActorSearchSelect
        label="Ator de origem"
        :model-value="source"
        :exclude-id="target?.id"
        @update:model-value="selectActor('source', $event)"
      />
      <ActorSearchSelect
        label="Ator de destino"
        :model-value="target"
        :exclude-id="source?.id"
        @update:model-value="selectActor('target', $event)"
      />
    </div>
  </div>
</template>
