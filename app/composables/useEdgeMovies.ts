import { ref, shallowRef } from 'vue'
import { useGraph } from '~/composables/useGraph'
import type { EdgeMoviesTooltip } from '~/types/graph'

const MAX_TITLES = 3

const hovered = shallowRef<EdgeMoviesTooltip | null>(null)
const position = ref<{ x: number, y: number }>({ x: 0, y: 0 })

const { nodes, adjacency } = useGraph()

function actorName(id: string): string {
  return nodes.value.get(id)?.name ?? id
}

function showEdge(sourceId: string, targetId: string, at: { x: number, y: number }): void {
  const movies = adjacency.value.get(sourceId)?.get(targetId) ?? []
  const titles = movies
    .map((movie) => movie.title)
    .sort((a, b) => a.localeCompare(b))

  hovered.value = {
    sourceName: actorName(sourceId),
    targetName: actorName(targetId),
    titles: titles.slice(0, MAX_TITLES),
    extraCount: Math.max(titles.length - MAX_TITLES, 0)
  }
  position.value = { x: at.x, y: at.y }
}

function hide(): void {
  hovered.value = null
}

export function useEdgeMovies() {
  return { hovered, position, showEdge, hide }
}
