import { ref, shallowRef } from 'vue'
import type { ActorNode, GraphDataset, MovieRef } from '~/types/graph'

const status = ref<'idle' | 'loading' | 'success' | 'error'>('idle')
const error = ref<string | null>(null)
const nodes = shallowRef<Map<string, ActorNode>>(new Map())
const adjacency = shallowRef<Map<string, Map<string, MovieRef[]>>>(new Map())

async function loadGraph(): Promise<void> {
  if (status.value === 'loading' || status.value === 'success') return

  status.value = 'loading'
  error.value = null

  try {
    const response = await fetch('/data/graph.json')
    if (!response.ok) {
      throw new Error(`Falha ao buscar graph.json: HTTP ${response.status}`)
    }

    const data = (await response.json()) as GraphDataset
    if (!Array.isArray(data.actors) || !Array.isArray(data.coActing)) {
      throw new Error('Formato inválido de graph.json: "actors" e "coActing" devem ser arrays')
    }

    const nextNodes = new Map<string, ActorNode>()
    for (const actor of data.actors) {
      nextNodes.set(actor.id, actor)
    }

    const nextAdjacency = new Map<string, Map<string, MovieRef[]>>()
    for (const [idA, idB, movies] of data.coActing) {
      let neighborsA = nextAdjacency.get(idA)
      if (!neighborsA) {
        neighborsA = new Map<string, MovieRef[]>()
        nextAdjacency.set(idA, neighborsA)
      }
      neighborsA.set(idB, movies)

      let neighborsB = nextAdjacency.get(idB)
      if (!neighborsB) {
        neighborsB = new Map<string, MovieRef[]>()
        nextAdjacency.set(idB, neighborsB)
      }
      neighborsB.set(idA, movies)
    }

    nodes.value = nextNodes
    adjacency.value = nextAdjacency
    status.value = 'success'
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Erro desconhecido ao carregar o grafo'
    status.value = 'error'
  }
}

export function useGraph() {
  return { status, error, nodes, adjacency, loadGraph }
}
