import { useCallback, useEffect, useState } from 'react'
import { STORAGE_KEYS } from '../utils/constants.js'
import { getTvScale, removeTvModeParam, resolveTvMode } from '../utils/tvMode.js'

const loadSavedTvMode = () => {
  try {
    return localStorage.getItem(STORAGE_KEYS.TV_MODE)
  } catch (error) {
    console.warn('Could not load the TV mode preference:', error)
    return null
  }
}

const saveTvMode = enabled => {
  try {
    localStorage.setItem(STORAGE_KEYS.TV_MODE, String(enabled))
  } catch (error) {
    console.warn('Could not save the TV mode preference:', error)
  }
}

// Components that measure their own layout (the piano) only re-measure on resize.
const notifyLayoutChange = () => window.dispatchEvent(new Event('resize'))

const getInitialTvMode = () => resolveTvMode({
  search: globalThis.location?.search,
  saved: loadSavedTvMode(),
  userAgent: globalThis.navigator?.userAgent
})

/**
 * TV mode lays the app out on a fixed 1280×720 canvas and zooms the body to fill the screen,
 * so it looks the same on televisions that report 960, 1280 or 1920 CSS pixels.
 */
export function useTvMode() {
  const [initial] = useState(getInitialTvMode)
  const [tvMode, setTvModeState] = useState(initial.enabled)

  useEffect(() => {
    if (initial.persist) saveTvMode(initial.enabled)
  }, [initial])

  useEffect(() => {
    if (!tvMode) return undefined

    const root = document.documentElement
    const fit = () => {
      const scale = getTvScale(window.innerWidth, window.innerHeight)
      document.body.style.zoom = String(scale)
      // Viewport units ignore the zoom, so full-height layouts read the canvas height from here.
      root.style.setProperty('--tv-h', `${Math.floor(window.innerHeight / scale)}px`)
    }

    root.classList.add('tv')
    fit()
    window.addEventListener('resize', fit)
    notifyLayoutChange()

    return () => {
      window.removeEventListener('resize', fit)
      root.classList.remove('tv')
      root.style.removeProperty('--tv-h')
      document.body.style.zoom = ''
      notifyLayoutChange()
    }
  }, [tvMode])

  const setTvMode = useCallback(enabled => {
    setTvModeState(enabled)
    saveTvMode(enabled)

    // A leftover ?tv= would force the previous state again on the next load.
    const search = removeTvModeParam(location.search)
    if (search !== location.search) {
      history.replaceState(null, '', `${location.pathname}${search}${location.hash}`)
    }
  }, [])

  return { tvMode, setTvMode }
}
