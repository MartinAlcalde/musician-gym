import { useEffect, useRef } from 'react'
import {
  ARROW_DIRECTIONS,
  getNativeArrowAxes,
  getNavigationBox,
  getSpatialCandidates,
  pickSpatialTarget
} from '../utils/spatialNavigation.js'

const TOGGLE_INPUT_SELECTOR = 'input[type="radio"], input[type="checkbox"]'
const REGION_SELECTOR = 'main, aside'

const getScope = () => {
  const modals = document.querySelectorAll('[aria-modal="true"]')
  return modals.length ? modals[modals.length - 1] : document.body
}

const getActiveElement = scope => {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || active === document.body) return null
  return scope.contains(active) ? active : null
}

const getEntryCandidate = (scope, candidates) => {
  const preferred = scope.querySelector('[data-tv-entry]')
  const main = scope.querySelector('main')
  return candidates.find(candidate => candidate.element === preferred) ||
    candidates.find(candidate => main?.contains(candidate.element)) ||
    candidates[0]
}

const getSequentialCandidate = (active, candidates, forward) => {
  const position = Node.DOCUMENT_POSITION_FOLLOWING
  const ordered = candidates.filter(candidate => (
    Boolean(active.compareDocumentPosition(candidate.element) & position) === forward
  ))
  return forward ? ordered[0] : ordered[ordered.length - 1]
}

const inSameRegion = (reference, element) => (
  reference.closest(REGION_SELECTOR) === element.closest(REGION_SELECTOR)
)

const getRenderedRect = element => {
  const rect = getNavigationBox(element).getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 ? rect : null
}

const focusCandidate = element => {
  element.focus()
  getNavigationBox(element).scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
}

/**
 * D-pad navigation for remotes: arrow keys move focus to the nearest control in that direction.
 * Runs in the capture phase because some widgets stop keydown propagation.
 */
export function useSpatialNavigation({ enabled, shouldIgnoreEvent }) {
  const shouldIgnoreRef = useRef(shouldIgnoreEvent)
  const lastFocusedRef = useRef(null)

  useEffect(() => {
    shouldIgnoreRef.current = shouldIgnoreEvent
  }, [shouldIgnoreEvent])

  useEffect(() => {
    if (!enabled) return undefined

    const rememberFocus = event => {
      if (event.target instanceof HTMLElement) lastFocusedRef.current = event.target
    }

    const handleKeyDown = event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (shouldIgnoreRef.current?.(event)) return

      const scope = getScope()
      const active = getActiveElement(scope)

      if (event.key === 'Enter') {
        // Remotes have no Space key, the only key that natively toggles these controls.
        if (active?.matches(TOGGLE_INPUT_SELECTOR) && !active.matches(':disabled')) {
          event.preventDefault()
          active.click()
        } else if (active?.tagName === 'SELECT' && typeof active.showPicker === 'function') {
          try {
            active.showPicker()
            event.preventDefault()
          } catch {
            // The browser refused to open the picker; the select keeps its native behaviour.
          }
        }
        return
      }

      const direction = ARROW_DIRECTIONS[event.key]
      if (!direction) return

      const horizontal = direction === 'left' || direction === 'right'
      const nativeAxes = active ? getNativeArrowAxes(active) : []
      if (nativeAxes.includes(horizontal ? 'horizontal' : 'vertical')) return

      const candidates = getSpatialCandidates(scope, active)
      if (!candidates.length) return

      // Focus drops to the page when the focused control is disabled or removed (a button that
      // starts a question, a closed dialog). Navigation then resumes from that control if it is still there.
      const last = lastFocusedRef.current
      const origin = active ?? (last?.isConnected && scope.contains(last) ? last : null)
      // Up and down stay inside the current landmark (the rail or the workspace); only left and right cross.
      const reachable = horizontal || !origin
        ? candidates
        : candidates.filter(candidate => inSameRegion(origin, candidate.element))

      let target
      if (active) {
        target = pickSpatialTarget(getRenderedRect(active) ?? active.getBoundingClientRect(), reachable, direction)
        // A control that keeps one axis for itself must always be leavable through the other one.
        if (!target && nativeAxes.length) {
          target = getSequentialCandidate(active, candidates, direction === 'right' || direction === 'down')
        }
      } else if (origin) {
        const originRect = getRenderedRect(origin)
        target = candidates.find(candidate => candidate.element === origin) ||
          (originRect ? pickSpatialTarget(originRect, reachable, direction) : getEntryCandidate(scope, candidates))
      } else {
        target = getEntryCandidate(scope, candidates)
      }
      if (!target) return

      event.preventDefault()
      focusCandidate(target.element)
    }

    window.addEventListener('keydown', handleKeyDown, true)
    document.addEventListener('focusin', rememberFocus)

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      document.removeEventListener('focusin', rememberFocus)
    }
  }, [enabled])
}
