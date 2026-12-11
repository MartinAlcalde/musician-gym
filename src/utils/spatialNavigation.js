export const ARROW_DIRECTIONS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right'
}

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'summary',
  '[tabindex]:not([tabindex="-1"])'
].join(', ')

const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password'])
const LABELLED_INPUT_TYPES = new Set(['radio', 'checkbox', 'file'])
const OFF_AXIS_WEIGHT = 3
const CENTER_WEIGHT = 0.05
const EDGE_TOLERANCE = 2

/**
 * Arrow axes a control needs for its own behaviour, so focus must not leave on them.
 * The other axis stays free: without it a remote with only a D-pad could never leave the control.
 */
export const getNativeArrowAxes = element => {
  if (!element || typeof element.tagName !== 'string') return []
  if (element.isContentEditable) return ['horizontal', 'vertical']

  const tagName = element.tagName.toLowerCase()
  if (tagName === 'textarea') return ['horizontal', 'vertical']
  // A select that can open its picker on Enter needs no arrows; older browsers change the value with them.
  if (tagName === 'select') return typeof element.showPicker === 'function' ? [] : ['vertical']
  if (tagName !== 'input') return []

  const type = (element.getAttribute('type') || 'text').toLowerCase()
  if (type === 'range') return ['horizontal']
  if (type === 'number') return ['vertical']
  if (TEXT_INPUT_TYPES.has(type)) return ['horizontal']
  return []
}

const distanceAhead = (origin, rect, direction) => {
  switch (direction) {
    case 'right': return rect.left - origin.right
    case 'left': return origin.left - rect.right
    case 'down': return rect.top - origin.bottom
    default: return origin.top - rect.bottom
  }
}

const isBeyond = (origin, rect, direction) => {
  switch (direction) {
    case 'right': return rect.left >= origin.right - EDGE_TOLERANCE
    case 'left': return rect.right <= origin.left + EDGE_TOLERANCE
    case 'down': return rect.top >= origin.bottom - EDGE_TOLERANCE
    default: return rect.bottom <= origin.top + EDGE_TOLERANCE
  }
}

const isShiftedTowards = (origin, rect, direction) => {
  switch (direction) {
    case 'right': return rect.left > origin.left + EDGE_TOLERANCE && rect.right > origin.right + EDGE_TOLERANCE
    case 'left': return rect.right < origin.right - EDGE_TOLERANCE && rect.left < origin.left - EDGE_TOLERANCE
    case 'down': return rect.top > origin.top + EDGE_TOLERANCE && rect.bottom > origin.bottom + EDGE_TOLERANCE
    default: return rect.bottom < origin.bottom - EDGE_TOLERANCE && rect.top < origin.top - EDGE_TOLERANCE
  }
}

const offAxisGap = (origin, rect, direction) => {
  const horizontal = direction === 'left' || direction === 'right'
  const [originStart, originEnd, start, end] = horizontal
    ? [origin.top, origin.bottom, rect.top, rect.bottom]
    : [origin.left, origin.right, rect.left, rect.right]
  if (end <= originStart) return originStart - end
  if (start >= originEnd) return start - originEnd
  return 0
}

/**
 * A candidate is ahead when it starts past the origin's edge, or when it overlaps the origin while
 * reaching further that way (a black piano key over a white one). Controls that merely sit side by
 * side at slightly different heights are not above or below each other.
 */
const isAhead = (origin, rect, direction) => (
  isBeyond(origin, rect, direction) ||
  (isShiftedTowards(origin, rect, direction) && offAxisGap(origin, rect, direction) === 0)
)

const centerOffset = (origin, rect, direction) => {
  const horizontal = direction === 'left' || direction === 'right'
  return horizontal
    ? Math.abs((rect.top + rect.bottom) / 2 - (origin.top + origin.bottom) / 2)
    : Math.abs((rect.left + rect.right) / 2 - (origin.left + origin.right) / 2)
}

/**
 * Picks the candidate a D-pad press should move to: the nearest one ahead in that direction,
 * strongly preferring candidates that share a row or column with the origin.
 * Rects are `{ top, right, bottom, left }`; each candidate is `{ rect, ... }`.
 */
export const pickSpatialTarget = (origin, candidates, direction) => {
  let best = null
  let bestScore = Infinity

  for (const candidate of candidates) {
    const rect = candidate.rect
    if (!isAhead(origin, rect, direction)) continue

    // The distance is negative for a candidate that overlaps the origin, which ranks it first.
    const score = distanceAhead(origin, rect, direction) +
      offAxisGap(origin, rect, direction) * OFF_AXIS_WEIGHT +
      centerOffset(origin, rect, direction) * CENTER_WEIGHT

    if (score < bestScore) {
      best = candidate
      bestScore = score
    }
  }

  return best
}

const isVisible = element => {
  if (typeof element.checkVisibility === 'function') {
    if (!element.checkVisibility({ visibilityProperty: true })) return false
  } else if (globalThis.getComputedStyle?.(element).visibility === 'hidden') {
    return false
  }
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

/**
 * The element whose box stands for a control on screen. Radios, checkboxes and file inputs are
 * drawn as part of their label (often as a card with a tiny or hidden input), so the label counts.
 */
export const getNavigationBox = element => {
  if (element.tagName === 'INPUT' && LABELLED_INPUT_TYPES.has(element.type)) {
    return element.closest('label') || element
  }
  return element
}

/** Focusable, enabled and rendered controls inside `scope`, with their rects. */
export const getSpatialCandidates = (scope, exclude = null) => {
  const candidates = []
  for (const element of scope.querySelectorAll(FOCUSABLE_SELECTOR)) {
    if (element === exclude) continue
    if (element.matches(':disabled') || element.closest('[inert], [aria-hidden="true"]')) continue
    if (!isVisible(element)) continue
    candidates.push({ element, rect: getNavigationBox(element).getBoundingClientRect() })
  }
  return candidates
}
