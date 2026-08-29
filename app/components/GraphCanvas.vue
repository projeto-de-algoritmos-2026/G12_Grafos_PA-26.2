<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import cytoscape from 'cytoscape'
import type { ElementDefinition } from 'cytoscape'
import { PREVIEW_NODE_LIMIT, useGraphPreview } from '~/composables/useGraphPreview'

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

const containerRef = ref<HTMLElement | null>(null)
const ready = ref(false)
const { previewElements, previewVersion, expandFrom } = useGraphPreview()

let cy: cytoscape.Core | null = null
let layout: cytoscape.Layouts | null = null
let resizeObserver: ResizeObserver | null = null
let expansionTimer: ReturnType<typeof setTimeout> | null = null
let lastPan = { x: 0, y: 0 }
let lastZoom = 0
let ringRotation = 0
let expandedSinceRender = false

function scheduleExpansion() {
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

  const candidates = cy
    .nodes()
    .filter((node) => {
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

  const orphans = cy.nodes().filter((node) => node.degree(false) === 0)
  if (orphans.nonempty()) cy.remove(orphans)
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

function renderPreview() {
  if (!cy) return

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
        selector: 'edge',
        style: {
          width: 1,
          'line-color': '#475569',
          'curve-style': 'haystack'
        }
      }
    ]
  })

  bindLabelTriggers(cy)

  resizeObserver = new ResizeObserver(() => {
    cy?.resize()
  })
  resizeObserver.observe(containerRef.value!)

  renderPreview()
})

onUnmounted(() => {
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
  <div
    ref="containerRef"
    class="w-full h-full transition-opacity duration-300"
    :class="ready ? 'opacity-100' : 'opacity-0'"
  />
</template>
