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
