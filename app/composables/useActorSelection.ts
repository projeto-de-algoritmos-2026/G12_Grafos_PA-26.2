import { computed, ref } from 'vue'
import type { ActorNode, ActorRole } from '~/types/graph'

const source = ref<ActorNode | null>(null)
const target = ref<ActorNode | null>(null)

const selectedIds = computed(() =>
  [source.value?.id, target.value?.id].filter((id): id is string => id !== undefined)
)

function selectActor(role: ActorRole, actor: ActorNode | null): void {
  if (role === 'source') source.value = actor
  else target.value = actor
}

export function useActorSelection() {
  return { source, target, selectedIds, selectActor }
}
