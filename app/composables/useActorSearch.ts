import { useGraph } from '~/composables/useGraph'
import type { ActorNode, ActorSearchResult, MovieRef } from '~/types/graph'

export const SEARCH_MIN_CHARS = 2
export const SEARCH_RESULT_LIMIT = 25

type SearchEntry = { actor: ActorNode; key: string }

let index: SearchEntry[] | null = null
let indexedNodes: Map<string, ActorNode> | null = null

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function compareEntries(a: SearchEntry, b: SearchEntry): number {
  if (a.key < b.key) return -1
  if (a.key > b.key) return 1

  const yearA = a.actor.birthYear ?? ''
  const yearB = b.actor.birthYear ?? ''
  if (yearA < yearB) return -1
  if (yearA > yearB) return 1

  if (a.actor.id < b.actor.id) return -1
  if (a.actor.id > b.actor.id) return 1
  return 0
}

function buildIndex(
  nodes: Map<string, ActorNode>,
  adjacency: Map<string, Map<string, MovieRef[]>>
): SearchEntry[] {
  const entries: SearchEntry[] = []

  for (const actor of nodes.values()) {
    if (!adjacency.has(actor.id)) continue
    entries.push({ actor, key: normalize(actor.name) })
  }

  entries.sort(compareEntries)
  return entries
}

export function useActorSearch() {
  const { nodes, adjacency } = useGraph()

  function ensureIndex(): void {
    if (index && indexedNodes === nodes.value) return

    index = buildIndex(nodes.value, adjacency.value)
    indexedNodes = nodes.value
  }

  function searchActors(query: string, excludeId?: string): ActorSearchResult {
    const normalized = normalize(query.trim())
    if (normalized.length < SEARCH_MIN_CHARS) return { results: [], hasMore: false }

    ensureIndex()

    const results: ActorNode[] = []
    let hasMore = false

    for (const entry of index!) {
      if (!entry.key.includes(normalized)) continue
      if (entry.actor.id === excludeId) continue

      if (results.length === SEARCH_RESULT_LIMIT) {
        hasMore = true
        break
      }

      results.push(entry.actor)
    }

    return { results, hasMore }
  }

  return { ensureIndex, searchActors }
}
