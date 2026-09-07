import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { useActorSelection } from '~/composables/useActorSelection'
import { useGraph } from '~/composables/useGraph'
import { buildCsr, shortestPath } from '~/utils/dijkstra'
import type { ActorNode, CsrGraph, MovieRef, PathStatus, ShortestPath } from '~/types/graph'

const status = ref<PathStatus>('idle')
const path = shallowRef<ShortestPath | null>(null)
const noPathNotice = ref(false)

let csr: CsrGraph | null = null
let indexedAdjacency: Map<string, Map<string, MovieRef[]>> | null = null
let generation = 0
let noPathTimer: ReturnType<typeof setTimeout> | null = null

const { nodes, adjacency } = useGraph()
const { source, target } = useActorSelection()

const canCalculate = computed(() => source.value !== null && target.value !== null)

function ensureCsr(): void {
  if (csr && indexedAdjacency === adjacency.value) return

  csr = buildCsr(adjacency.value)
  indexedAdjacency = adjacency.value
}

function clearNoPathNotice(): void {
  noPathNotice.value = false
  if (noPathTimer !== null) {
    clearTimeout(noPathTimer)
    noPathTimer = null
  }
}

function showNoPathNotice(): void {
  clearNoPathNotice()
  noPathNotice.value = true
  noPathTimer = setTimeout(() => {
    noPathNotice.value = false
    noPathTimer = null
  }, 5000)
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve())
  })
}

function toActors(ids: string[]): ActorNode[] {
  const actors: ActorNode[] = []
  for (const id of ids) {
    const actor = nodes.value.get(id)
    if (actor) actors.push(actor)
  }
  return actors
}

async function calculate(): Promise<void> {
  if (status.value === 'calculating') return
  if (!source.value || !target.value) return

  const sourceId = source.value.id
  const targetId = target.value.id
  const current = ++generation

  status.value = 'calculating'
  clearNoPathNotice()
  await nextTick()
  await nextFrame()

  if (current !== generation) return

  ensureCsr()
  const result = shortestPath(csr!, sourceId, targetId)

  if (current !== generation) return

  if (!result) {
    path.value = null
    status.value = 'not-found'
    showNoPathNotice()
    return
  }

  const actors = toActors(result.ids)
  path.value = { actors, hops: actors.length - 1, cost: result.cost }
  status.value = 'found'
}

watch([source, target], () => {
  generation++
  path.value = null
  status.value = 'idle'
  clearNoPathNotice()
})

export function useShortestPath() {
  return { status, path, noPathNotice, canCalculate, ensureCsr, calculate }
}
