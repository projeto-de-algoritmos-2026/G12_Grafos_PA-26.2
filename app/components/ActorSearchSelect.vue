<script setup lang="ts">
import { computed, ref } from 'vue'
import { SEARCH_MIN_CHARS, SEARCH_RESULT_LIMIT, useActorSearch } from '~/composables/useActorSearch'
import type { ActorNode } from '~/types/graph'

const props = defineProps<{
  label: string
  modelValue: ActorNode | null
  excludeId?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [ActorNode] }>()

const { searchActors } = useActorSearch()

const query = ref('')
const open = ref(false)
const containerRef = ref<HTMLElement | null>(null)

const trimmedQuery = computed(() => query.value.trim())
const belowMinChars = computed(() => trimmedQuery.value.length < SEARCH_MIN_CHARS)

const search = computed(() =>
  belowMinChars.value
    ? { results: [], hasMore: false }
    : searchActors(trimmedQuery.value, props.excludeId)
)

function actorLabel(actor: ActorNode): string {
  return actor.birthYear ? `${actor.name} (${actor.birthYear})` : actor.name
}

function select(actor: ActorNode) {
  emit('update:modelValue', actor)
  query.value = actor.name
  open.value = false
}

function handleFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && containerRef.value?.contains(next)) return
  open.value = false
}
</script>

<template>
  <div ref="containerRef" class="relative flex-1 min-w-0" @focusout="handleFocusOut">
    <label class="block text-xs uppercase tracking-wide text-gray-400 mb-1">{{ label }}</label>
    <input
      v-model="query"
      type="text"
      autocomplete="off"
      placeholder="Digite o nome do ator"
      class="w-full rounded-md border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-gray-100 placeholder-gray-500 outline-none focus:border-sky-500"
      @focus="open = true"
    />
    <p v-if="modelValue" class="mt-1 truncate text-xs text-sky-300">
      Selecionado: {{ actorLabel(modelValue) }}
    </p>
    <p v-else class="mt-1 text-xs text-gray-500">Nenhum ator selecionado</p>

    <div
      v-if="open"
      class="absolute z-20 mt-1 w-full overflow-y-auto rounded-md border border-gray-700 bg-gray-900 shadow-xl max-h-64"
    >
      <p v-if="belowMinChars" class="px-3 py-2 text-xs text-gray-400">
        Digite ao menos {{ SEARCH_MIN_CHARS }} caracteres para buscar.
      </p>
      <p v-else-if="search.results.length === 0" class="px-3 py-2 text-xs text-gray-400">
        Nenhum ator encontrado.
      </p>
      <template v-else>
        <ul>
          <li v-for="actor in search.results" :key="actor.id">
            <button
              type="button"
              class="w-full truncate px-3 py-2 text-left text-sm text-gray-100 hover:bg-gray-800"
              @mousedown.prevent="select(actor)"
            >
              {{ actorLabel(actor) }}
            </button>
          </li>
        </ul>
        <p v-if="search.hasMore" class="border-t border-gray-800 px-3 py-2 text-xs text-gray-400">
          Mais de {{ SEARCH_RESULT_LIMIT }} atores correspondem — refine a busca.
        </p>
      </template>
    </div>
  </div>
</template>
