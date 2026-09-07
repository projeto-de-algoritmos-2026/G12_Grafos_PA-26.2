<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import cytoscape from 'cytoscape'
import type { ElementDefinition } from 'cytoscape'
import { edgeId, PREVIEW_NODE_LIMIT, useGraphPreview } from '~/composables/useGraphPreview'
import { useGraph } from '~/composables/useGraph'
import { useActorSelection } from '~/composables/useActorSelection'
import { useShortestPath } from '~/composables/useShortestPath'
import { useEdgeMovies } from '~/composables/useEdgeMovies'

const NODE_SIZE = 20
const NODE_SPACING = 520
const PREVIEW_HEADROOM = 1.35
const LAYOUT_AREA = Math.round(Math.sqrt(PREVIEW_NODE_LIMIT) * NODE_SPACING * PREVIEW_HEADROOM)
const INITIAL_ZOOM = 0.6
const MIN_ZOOM = 0.35
const ZOOM_LABEL_THRESHOLD = 1
const LABEL_FONT_SIZE = 24
const EXPANSION_DEBOUNCE_MS = 250
const RING_ANGLE_SAMPLES = 24
const RING_ROTATION_STEP = Math.PI * (3 - Math.sqrt(5))
const VISIBLE_NODE_TARGET = 48
const RENDERED_ELEMENT_LIMIT = 2500
const ENDPOINT_NODE_SIZE = NODE_SIZE * 2.2
const ENDPOINT_CLASSES = 'endpoint-source endpoint-target'
const PATH_CLASSES = 'path-node path-edge'
const PATH_NODE_SIZE = NODE_SIZE * 1.6
const PATH_EDGE_WIDTH = 14

const containerRef = ref<HTMLElement | null>(null)
const ready = ref(false)
const { previewElements, previewVersion, expandFrom } = useGraphPreview()
const { nodes: actorNodes, adjacency } = useGraph()
const { source, target, selectedIds } = useActorSelection()
const { path } = useShortestPath()
const { showEdge, hide } = useEdgeMovies()

let cy: cytoscape.Core | null = null
let layout: cytoscape.Layouts | null = null
let resizeObserver: ResizeObserver | null = null
let expansionTimer: ReturnType<typeof setTimeout> | null = null
let lastPan = { x: 0, y: 0 }
let lastZoom = 0
let ringRotation = 0
let expandedSinceRender = false

function scheduleExpansion() {
  hide()
  if (expansionTimer !== null) clearTimeout(expansionTimer)
  expansionTimer = setTimeout(() => {
    expansionTimer = null
    expandVisibleRegion()
    enforceRenderedLimit()
  }, EXPANSION_DEBOUNCE_MS)
}

function withRingPositions(elements: ElementDefinition[]): ElementDefinition[] {
  const byAnchor = new Map<string, ElementDefinition[]>()
  for (const element of elements) {
    if (element.data.source !== undefined) continue
    const anchorId: string = element.data.anchor
    const group = byAnchor.get(anchorId)
    if (group) group.push(element)
    else byAnchor.set(anchorId, [element])
  }

  const occupied = cy!.nodes().map((node) => ({ x: node.position().x, y: node.position().y }))
  const placed = new Map<string, { x: number; y: number }>()
  const neighborhood = NODE_SPACING * 3

  for (const [anchorId, group] of byAnchor) {
    const anchor = cy!.getElementById(anchorId)
    if (anchor.empty()) continue

    const base = anchor.position()
    const nearby = occupied.filter(
      (p) => Math.abs(p.x - base.x) <= neighborhood && Math.abs(p.y - base.y) <= neighborhood
    )

    for (const element of group) {
      let best = { x: base.x + NODE_SPACING, y: base.y }
      let bestClearance = -1

      for (let sample = 0; sample < RING_ANGLE_SAMPLES; sample++) {
        const angle = ringRotation + (2 * Math.PI * sample) / RING_ANGLE_SAMPLES
        const candidate = {
          x: base.x + NODE_SPACING * Math.cos(angle),
          y: base.y + NODE_SPACING * Math.sin(angle)
        }

        let clearance = Infinity
        for (const p of nearby) {
          const distance = Math.hypot(p.x - candidate.x, p.y - candidate.y)
          if (distance < clearance) clearance = distance
        }

        if (clearance > bestClearance) {
          bestClearance = clearance
          best = candidate
        }
      }

      placed.set(element.data.id, best)
      nearby.push(best)
      occupied.push(best)
    }
  }

  return elements.map((element) => {
    const position = placed.get(element.data.id)
    return position ? { ...element, position } : element
  })
}

function nodesInExtent(extent: { x1: number; y1: number; x2: number; y2: number }) {
  return cy!.nodes().filter((node) => {
    const { x, y } = node.position()
    return x >= extent.x1 && x <= extent.x2 && y >= extent.y1 && y <= extent.y2
  })
}

function expandVisibleRegion() {
  if (!cy) return

  const pan = cy.pan()
  const zoom = cy.zoom()
  const panned = pan.x !== lastPan.x || pan.y !== lastPan.y
  const zoomedOut = zoom < lastZoom
  lastPan = { x: pan.x, y: pan.y }
  lastZoom = zoom

  if (!panned && !zoomedOut) return

  const extent = cy.extent()
  const anchorIds = nodesInExtent(extent).map((node) => node.id())

  if (anchorIds.length === 0) return

  const budget = VISIBLE_NODE_TARGET - anchorIds.length
  if (budget <= 0) return

  const elements = expandFrom(anchorIds, (id) => cy!.getElementById(id).nonempty(), budget)
  if (elements.length === 0) return

  const added = cy.add(withRingPositions(elements))
  expandedSinceRender = true
  ringRotation += RING_ROTATION_STEP

  if (cy.zoom() >= ZOOM_LABEL_THRESHOLD) added.nodes().addClass('show-label')
}

function enforceRenderedLimit() {
  if (!cy) return

  const excess = cy.elements().length - RENDERED_ELEMENT_LIMIT
  if (excess <= 0) return

  const extent = cy.extent()
  const centerX = (extent.x1 + extent.x2) / 2
  const centerY = (extent.y1 + extent.y2) / 2

  const protectedIds = new Set(selectedIds.value)
  for (const actor of path.value?.actors ?? []) protectedIds.add(actor.id)

  const candidates = cy
    .nodes()
    .filter((node) => {
      if (protectedIds.has(node.id())) return false
      const { x, y } = node.position()
      return x < extent.x1 || x > extent.x2 || y < extent.y1 || y > extent.y2
    })
    .map((node) => {
      const { x, y } = node.position()
      return { node, distance: Math.hypot(x - centerX, y - centerY) }
    })
    .sort((a, b) => b.distance - a.distance)

  const doomed: cytoscape.NodeSingular[] = []
  const doomedEdges = new Set<string>()
  let removed = 0

  for (const candidate of candidates) {
    if (removed >= excess) break
    doomed.push(candidate.node)
    removed++
    candidate.node.connectedEdges().forEach((edge) => {
      if (doomedEdges.has(edge.id())) return
      doomedEdges.add(edge.id())
      removed++
    })
  }

  if (doomed.length === 0) return

  cy.remove(cy.collection(doomed))

  const orphans = cy
    .nodes()
    .filter((node) => node.degree(false) === 0 && !protectedIds.has(node.id()))
  if (orphans.nonempty()) cy.remove(orphans)

  hide()
}

function freeSpotInViewport(): { x: number; y: number } {
  const extent = cy!.extent()
  const centerX = (extent.x1 + extent.x2) / 2
  const centerY = (extent.y1 + extent.y2) / 2

  const occupied = nodesInExtent(extent).map((node) => node.position())
  if (occupied.length === 0) return { x: centerX, y: centerY }

  const radius = Math.min(extent.x2 - extent.x1, extent.y2 - extent.y1) / 4
  let best = { x: centerX, y: centerY }
  let bestClearance = -1

  for (let sample = 0; sample < RING_ANGLE_SAMPLES; sample++) {
    const angle = ringRotation + (2 * Math.PI * sample) / RING_ANGLE_SAMPLES
    const candidate = {
      x: centerX + radius * Math.cos(angle),
      y: centerY + radius * Math.sin(angle)
    }

    let clearance = Infinity
    for (const p of occupied) {
      const distance = Math.hypot(p.x - candidate.x, p.y - candidate.y)
      if (distance < clearance) clearance = distance
    }

    if (clearance > bestClearance) {
      bestClearance = clearance
      best = candidate
    }
  }

  return best
}

function ensureNodeRendered(id: string): cytoscape.NodeSingular | null {
  if (!cy) return null

  const existing = cy.getElementById(id)
  if (existing.nonempty()) return existing as cytoscape.NodeSingular

  const elements: ElementDefinition[] = [
    {
      data: { id, label: actorNodes.value.get(id)?.name ?? id },
      position: freeSpotInViewport()
    }
  ]

  const neighbors = adjacency.value.get(id)
  if (neighbors) {
    for (const neighborId of neighbors.keys()) {
      if (cy.getElementById(neighborId).empty()) continue
      const edge = edgeId(id, neighborId)
      if (cy.getElementById(edge).nonempty()) continue
      elements.push({ data: { id: edge, source: id, target: neighborId } })
    }
  }

  cy.add(elements)
  ringRotation += RING_ROTATION_STEP

  return cy.getElementById(id) as cytoscape.NodeSingular
}

function syncEndpoints() {
  if (!cy) return

  cy.nodes().removeClass(ENDPOINT_CLASSES)

  const endpoints: [string | undefined, string][] = [
    [source.value?.id, 'endpoint-source'],
    [target.value?.id, 'endpoint-target']
  ]

  for (const [id, className] of endpoints) {
    if (!id) continue
    ensureNodeRendered(id)?.addClass(className)
  }
}

function syncPathHighlight() {
  if (!cy) return

  hide()
  cy.elements().removeClass(PATH_CLASSES)

  const actors = path.value?.actors
  if (!actors || actors.length === 0) return

  for (const actor of actors) ensureNodeRendered(actor.id)

  const missing: ElementDefinition[] = []
  const pathEdgeIds: string[] = []

  for (let step = 1; step < actors.length; step++) {
    const from = actors[step - 1]!.id
    const to = actors[step]!.id
    const id = edgeId(from, to)
    if (cy.getElementById(id).empty()) missing.push({ data: { id, source: from, target: to } })
    pathEdgeIds.push(id)
  }

  if (missing.length > 0) cy.add(missing)

  for (const actor of actors) cy.getElementById(actor.id).addClass('path-node')
  for (const id of pathEdgeIds) cy.getElementById(id).addClass('path-edge')
}

function bindLabelTriggers(instance: cytoscape.Core) {
  const labelsForced = () => instance.zoom() >= ZOOM_LABEL_THRESHOLD

  instance.on('mouseover', 'node', (event) => {
    event.target.addClass('show-label')
  })

  instance.on('mouseout', 'node', (event) => {
    if (!labelsForced()) event.target.removeClass('show-label')
  })

  instance.on('tap', 'node', (event) => {
    if (!labelsForced()) event.target.toggleClass('show-label')
  })

  instance.on('tap', (event) => {
    if (event.target === instance && !labelsForced()) {
      instance.nodes().removeClass('show-label')
    }
  })

  let labelsForcedNow = labelsForced()

  instance.on('zoom', () => {
    const forced = labelsForced()
    if (forced === labelsForcedNow) return
    labelsForcedNow = forced
    instance.nodes().toggleClass('show-label', forced)
  })
}

function bindEdgeTooltip(instance: cytoscape.Core) {
  instance.on('mouseover', 'edge.path-edge', (event) => {
    const edge = event.target as cytoscape.EdgeSingular
    showEdge(edge.source().id(), edge.target().id(), event.renderedPosition)
  })

  instance.on('mouseout', 'edge.path-edge', () => {
    hide()
  })
}

function renderPreview() {
  if (!cy) return

  hide()

  if (expansionTimer !== null) clearTimeout(expansionTimer)
  expansionTimer = null
  layout?.stop()
  cy.off('viewport', scheduleExpansion)

  ready.value = false

  cy.elements().remove()
  cy.add(previewElements.value)

  ringRotation = 0
  expandedSinceRender = false

  layout = cy.layout({
    name: 'cose',
    boundingBox: { x1: 0, y1: 0, w: LAYOUT_AREA, h: LAYOUT_AREA },
    fit: false,
    nodeOverlap: 20,
    componentSpacing: 100,
    padding: 30
  })

  layout.one('layoutstop', () => {
    if (!cy) return

    cy.zoom(INITIAL_ZOOM)
    cy.center()
    syncEndpoints()
    syncPathHighlight()
    ready.value = true

    lastPan = { ...cy.pan() }
    lastZoom = cy.zoom()
    cy.on('viewport', scheduleExpansion)
  })

  layout.run()
}

watch(previewVersion, () => {
  if (!expandedSinceRender) return
  renderPreview()
})

watch(selectedIds, () => {
  syncEndpoints()
})

watch(path, () => {
  syncPathHighlight()
})

onMounted(() => {
  cy = cytoscape({
    container: containerRef.value,
    minZoom: MIN_ZOOM,
    textureOnViewport: true,
    style: [
      {
        selector: 'node',
        style: {
          'background-color': '#38bdf8',
          width: NODE_SIZE,
          height: NODE_SIZE,
          label: ''
        }
      },
      {
        selector: 'node.show-label',
        style: {
          label: 'data(label)',
          color: '#e2e8f0',
          'font-size': LABEL_FONT_SIZE,
          'text-valign': 'center',
          'text-halign': 'right',
          'text-margin-x': 8,
          'text-outline-color': '#0f172a',
          'text-outline-width': 3
        }
      },
      {
        selector: 'node.path-node',
        style: {
          'background-color': '#a855f7',
          width: PATH_NODE_SIZE,
          height: PATH_NODE_SIZE,
          'border-width': 3,
          'border-color': '#0f172a',
          'z-index': 5
        }
      },
      {
        selector: 'node.endpoint-source, node.endpoint-target',
        style: {
          width: ENDPOINT_NODE_SIZE,
          height: ENDPOINT_NODE_SIZE,
          'border-width': 4,
          'border-color': '#0f172a',
          label: 'data(label)',
          color: '#f8fafc',
          'font-size': LABEL_FONT_SIZE,
          'font-weight': 'bold',
          'text-valign': 'center',
          'text-halign': 'right',
          'text-margin-x': 10,
          'text-outline-color': '#0f172a',
          'text-outline-width': 4,
          'z-index': 10
        }
      },
      {
        selector: 'node.endpoint-source',
        style: {
          'background-color': '#22c55e'
        }
      },
      {
        selector: 'node.endpoint-target',
        style: {
          'background-color': '#f97316'
        }
      },
      {
        selector: 'edge',
        style: {
          width: 1,
          'line-color': '#475569',
          'curve-style': 'haystack'
        }
      },
      {
        selector: 'edge.path-edge',
        style: {
          width: PATH_EDGE_WIDTH,
          'line-color': '#a855f7',
          'curve-style': 'bezier',
          'z-index': 5
        }
      }
    ]
  })

  bindLabelTriggers(cy)
  bindEdgeTooltip(cy)

  resizeObserver = new ResizeObserver(() => {
    cy?.resize()
  })
  resizeObserver.observe(containerRef.value!)

  renderPreview()
})

onUnmounted(() => {
  hide()
  if (expansionTimer !== null) clearTimeout(expansionTimer)
  expansionTimer = null
  layout?.stop()
  layout = null
  resizeObserver?.disconnect()
  resizeObserver = null
  cy?.destroy()
  cy = null
})
</script>

<template>
  <div class="relative w-full h-full">
    <div
      ref="containerRef"
      class="w-full h-full transition-opacity duration-300"
      :class="ready ? 'opacity-100' : 'opacity-0'"
    />
    <EdgeMoviesPopover />
  </div>
</template>
