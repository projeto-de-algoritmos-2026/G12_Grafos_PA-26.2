import { computed, ref } from 'vue'
import type { ElementDefinition } from 'cytoscape'
import { useGraph } from '~/composables/useGraph'
import type { ActorNode, MovieRef } from '~/types/graph'

export const PREVIEW_NODE_LIMIT = 150

export function edgeId(a: string, b: string): string {
  return a < b ? `${a}--${b}` : `${b}--${a}`
}

export function buildPreviewElements(
  nodes: Map<string, ActorNode>,
  adjacency: Map<string, Map<string, MovieRef[]>>
): ElementDefinition[] {
  const topIds = [...adjacency.keys()]
    .sort((a, b) => (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0))
    .slice(0, PREVIEW_NODE_LIMIT)

  const topIdSet = new Set(topIds)
  const edges: ElementDefinition[] = []
  const connectedIds = new Set<string>()

  for (let i = 0; i < topIds.length; i++) {
    const a = topIds[i]!
    const neighborsOfA = adjacency.get(a)
    for (let j = i + 1; j < topIds.length; j++) {
      const b = topIds[j]!
      if (neighborsOfA?.has(b)) {
        edges.push({ data: { id: edgeId(a, b), source: a, target: b } })
        connectedIds.add(a)
        connectedIds.add(b)
      }
    }
  }

  const nodeElements: ElementDefinition[] = [...connectedIds]
    .filter((id) => topIdSet.has(id))
    .map((id) => {
      const actor = nodes.get(id)
      return { data: { id, label: actor?.name ?? id } }
    })

  return [...nodeElements, ...edges]
}

function topNeighborsByDegree(
  neighbors: Map<string, MovieRef[]> | undefined,
  adjacency: Map<string, Map<string, MovieRef[]>>,
  isRendered: (id: string) => boolean,
  limit: number
): string[] {
  if (!neighbors || limit <= 0) return []

  const best: { id: string; degree: number }[] = []

  for (const id of neighbors.keys()) {
    if (isRendered(id)) continue
    const degree = adjacency.get(id)?.size ?? 0

    if (best.length < limit) {
      best.push({ id, degree })
      best.sort((a, b) => b.degree - a.degree)
    } else if (degree > best[best.length - 1]!.degree) {
      best[best.length - 1] = { id, degree }
      best.sort((a, b) => b.degree - a.degree)
    }
  }

  return best.map((candidate) => candidate.id)
}

export function selectExpansionElements(
  nodes: Map<string, ActorNode>,
  adjacency: Map<string, Map<string, MovieRef[]>>,
  anchorIds: string[],
  isRendered: (id: string) => boolean,
  budget: number
): ElementDefinition[] {
  if (budget <= 0 || anchorIds.length === 0) return []

  const picked: { id: string; anchorId: string }[] = []
  const pickedIds = new Set<string>()
  const pools: (string[] | undefined)[] = new Array(anchorIds.length)
  const cursors = new Array<number>(anchorIds.length).fill(0)

  while (picked.length < budget) {
    let progressed = false

    for (let i = 0; i < anchorIds.length && picked.length < budget; i++) {
      let pool = pools[i]
      if (!pool) {
        pool = topNeighborsByDegree(adjacency.get(anchorIds[i]!), adjacency, isRendered, budget)
        pools[i] = pool
      }

      while (cursors[i]! < pool.length) {
        const candidateId = pool[cursors[i]!]!
        cursors[i]!++
        if (pickedIds.has(candidateId)) continue

        pickedIds.add(candidateId)
        picked.push({ id: candidateId, anchorId: anchorIds[i]! })
        progressed = true
        break
      }
    }

    if (!progressed) break
  }

  if (picked.length === 0) return []

  const elements: ElementDefinition[] = picked.map(({ id, anchorId }) => ({
    data: { id, label: nodes.get(id)?.name ?? id, anchor: anchorId }
  }))

  const emittedEdges = new Set<string>()
  for (const { id } of picked) {
    const neighbors = adjacency.get(id)
    if (!neighbors) continue

    for (const neighborId of neighbors.keys()) {
      if (!pickedIds.has(neighborId) && !isRendered(neighborId)) continue

      const id2 = edgeId(id, neighborId)
      if (emittedEdges.has(id2)) continue
      emittedEdges.add(id2)

      elements.push({ data: { id: id2, source: id, target: neighborId } })
    }
  }

  return elements
}

const previewVersion = ref(0)

export function resetPreview(): void {
  previewVersion.value++
}

export function useGraphPreview() {
  const { nodes, adjacency } = useGraph()

  const previewElements = computed<ElementDefinition[]>(() =>
    buildPreviewElements(nodes.value, adjacency.value)
  )

  function expandFrom(
    anchorIds: string[],
    isRendered: (id: string) => boolean,
    budget: number
  ): ElementDefinition[] {
    return selectExpansionElements(nodes.value, adjacency.value, anchorIds, isRendered, budget)
  }

  return { previewElements, previewVersion, expandFrom, resetPreview }
}
