export type ActorNode = {
  id: string
  name: string
  birthYear?: string
}

export type MovieRef = {
  id: string
  title: string
}

export type Graph = {
  nodes: Map<string, ActorNode>
  adjacency: Map<string, Map<string, MovieRef[]>>
}

export type GraphDataset = {
  actors: ActorNode[]
  coActing: [string, string, MovieRef[]][]
}

export type ActorRole = 'source' | 'target'

export type ActorSearchResult = {
  results: ActorNode[]
  hasMore: boolean
}

export type DijkstraState = {
  dist: Uint32Array
  prev: Uint32Array
  stamp: Uint32Array
  epoch: number
}

export type CsrGraph = {
  ids: string[]
  index: Map<string, number>
  offset: Uint32Array
  neighbor: Uint32Array
  weight: Uint8Array
  state: DijkstraState
}

export type ShortestPath = {
  actors: ActorNode[]
  hops: number
  cost: number
}

export type PathStatus = 'idle' | 'calculating' | 'found' | 'not-found'

export type EdgeMoviesTooltip = {
  sourceName: string
  targetName: string
  titles: string[]
  extraCount: number
}
