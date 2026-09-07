import type { CsrGraph, MovieRef } from '~/types/graph'

const HEAP_INITIAL_CAPACITY = 1024

let heapKey = new Uint32Array(HEAP_INITIAL_CAPACITY)
let heapPriority = new Uint32Array(HEAP_INITIAL_CAPACITY)
let heapSize = 0

function heapReset(): void {
  heapSize = 0
}

function heapGrow(): void {
  const nextKey = new Uint32Array(heapKey.length * 2)
  const nextPriority = new Uint32Array(heapPriority.length * 2)
  nextKey.set(heapKey)
  nextPriority.set(heapPriority)
  heapKey = nextKey
  heapPriority = nextPriority
}

function heapPush(key: number, priority: number): void {
  if (heapSize === heapKey.length) heapGrow()

  let child = heapSize++
  heapKey[child] = key
  heapPriority[child] = priority

  while (child > 0) {
    const parent = (child - 1) >> 1
    if (heapPriority[parent]! <= priority) break
    heapKey[child] = heapKey[parent]!
    heapPriority[child] = heapPriority[parent]!
    heapKey[parent] = key
    heapPriority[parent] = priority
    child = parent
  }
}

function heapPop(): void {
  heapSize--
  if (heapSize === 0) return

  const key = heapKey[heapSize]!
  const priority = heapPriority[heapSize]!

  let parent = 0
  for (;;) {
    let child = parent * 2 + 1
    if (child >= heapSize) break
    if (child + 1 < heapSize && heapPriority[child + 1]! < heapPriority[child]!) child++
    if (heapPriority[child]! >= priority) break
    heapKey[parent] = heapKey[child]!
    heapPriority[parent] = heapPriority[child]!
    parent = child
  }

  heapKey[parent] = key
  heapPriority[parent] = priority
}

function edgeWeight(movies: MovieRef[]): number {
  return Math.max(1, Math.round((1 / Math.max(1, movies.length)) * 100))
}

export function buildCsr(adjacency: Map<string, Map<string, MovieRef[]>>): CsrGraph {
  const ids: string[] = []
  const index = new Map<string, number>()

  for (const id of adjacency.keys()) {
    index.set(id, ids.length)
    ids.push(id)
  }

  const n = ids.length
  const offset = new Uint32Array(n + 1)

  for (let i = 0; i < n; i++) {
    let degree = 0
    for (const neighborId of adjacency.get(ids[i]!)!.keys()) {
      if (index.has(neighborId)) degree++
    }
    offset[i + 1] = offset[i]! + degree
  }

  const arcs = offset[n]!
  const neighbor = new Uint32Array(arcs)
  const weight = new Uint8Array(arcs)

  for (let i = 0; i < n; i++) {
    let cursor = offset[i]!
    for (const [neighborId, movies] of adjacency.get(ids[i]!)!) {
      const target = index.get(neighborId)
      if (target === undefined) continue
      neighbor[cursor] = target
      weight[cursor] = edgeWeight(movies)
      cursor++
    }
  }

  return {
    ids,
    index,
    offset,
    neighbor,
    weight,
    state: {
      dist: new Uint32Array(n),
      prev: new Uint32Array(n),
      stamp: new Uint32Array(n),
      epoch: 0
    }
  }
}

export function shortestPath(
  csr: CsrGraph,
  sourceId: string,
  targetId: string
): { ids: string[]; cost: number } | null {
  const source = csr.index.get(sourceId)
  const target = csr.index.get(targetId)
  if (source === undefined || target === undefined) return null

  const { dist, prev, stamp } = csr.state
  const epoch = ++csr.state.epoch

  dist[source] = 0
  prev[source] = source
  stamp[source] = epoch

  heapReset()
  heapPush(source, 0)

  let found = false

  while (heapSize > 0) {
    const node = heapKey[0]!
    const priority = heapPriority[0]!
    heapPop()

    if (priority > dist[node]!) continue

    if (node === target) {
      found = true
      break
    }

    const end = csr.offset[node + 1]!
    for (let arc = csr.offset[node]!; arc < end; arc++) {
      const next = csr.neighbor[arc]!
      const candidate = priority + csr.weight[arc]!
      if (stamp[next] === epoch && candidate >= dist[next]!) continue

      dist[next] = candidate
      prev[next] = node
      stamp[next] = epoch
      heapPush(next, candidate)
    }
  }

  if (!found) return null

  const ids: string[] = []
  for (let node = target; ; node = prev[node]!) {
    ids.push(csr.ids[node]!)
    if (node === source) break
  }
  ids.reverse()

  return { ids, cost: dist[target]! }
}
