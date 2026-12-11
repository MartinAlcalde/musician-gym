import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTvMode } from './useTvMode.js'
import { STORAGE_KEYS } from '../utils/constants.js'

const TV_USER_AGENT = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/108.0 Safari/537.36'

const setViewport = (width, height) => {
  window.innerWidth = width
  window.innerHeight = height
}

const root = document.documentElement

describe('useTvMode', () => {
  beforeEach(() => {
    localStorage.clear()
    history.replaceState(null, '', '/')
    setViewport(1920, 1080)
  })

  afterEach(() => {
    history.replaceState(null, '', '/')
  })

  it('stays off by default and leaves the page untouched', () => {
    const { result } = renderHook(() => useTvMode())

    expect(result.current.tvMode).toBe(false)
    expect(root.classList.contains('tv')).toBe(false)
    expect(document.body.style.zoom || '').toBe('')
    expect(localStorage.getItem(STORAGE_KEYS.TV_MODE)).toBeNull()
  })

  it('turns on from ?tv=1, scales the canvas and remembers the choice', () => {
    history.replaceState(null, '', '/?tv=1#singing')
    const { result } = renderHook(() => useTvMode())

    expect(result.current.tvMode).toBe(true)
    expect(root.classList.contains('tv')).toBe(true)
    expect(document.body.style.zoom).toBe('1.5')
    expect(root.style.getPropertyValue('--tv-h')).toBe('720px')
    expect(localStorage.getItem(STORAGE_KEYS.TV_MODE)).toBe('true')
    expect(location.hash).toBe('#singing')
  })

  it('lets ?tv=0 override a saved choice', () => {
    localStorage.setItem(STORAGE_KEYS.TV_MODE, 'true')
    history.replaceState(null, '', '/?tv=0')
    const { result } = renderHook(() => useTvMode())

    expect(result.current.tvMode).toBe(false)
    expect(root.classList.contains('tv')).toBe(false)
    expect(localStorage.getItem(STORAGE_KEYS.TV_MODE)).toBe('false')
  })

  it('restores the saved choice when the URL says nothing', () => {
    localStorage.setItem(STORAGE_KEYS.TV_MODE, 'true')
    const { result } = renderHook(() => useTvMode())

    expect(result.current.tvMode).toBe(true)
    expect(root.classList.contains('tv')).toBe(true)
  })

  it('turns on for a television browser without saving anything', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(TV_USER_AGENT)
    const { result } = renderHook(() => useTvMode())

    expect(result.current.tvMode).toBe(true)
    expect(localStorage.getItem(STORAGE_KEYS.TV_MODE)).toBeNull()
  })

  it('keeps a saved "off" on a television browser', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(TV_USER_AGENT)
    localStorage.setItem(STORAGE_KEYS.TV_MODE, 'false')
    const { result } = renderHook(() => useTvMode())

    expect(result.current.tvMode).toBe(false)
  })

  it('saves a manual toggle and drops the tv parameter but keeps the rest of the URL', () => {
    history.replaceState(null, '', '/?lang=es&tv=1#rhythm')
    const { result } = renderHook(() => useTvMode())

    act(() => result.current.setTvMode(false))

    expect(result.current.tvMode).toBe(false)
    expect(root.classList.contains('tv')).toBe(false)
    expect(document.body.style.zoom || '').toBe('')
    expect(root.style.getPropertyValue('--tv-h')).toBe('')
    expect(localStorage.getItem(STORAGE_KEYS.TV_MODE)).toBe('false')
    expect(location.search).toBe('?lang=es')
    expect(location.hash).toBe('#rhythm')

    act(() => result.current.setTvMode(true))

    expect(result.current.tvMode).toBe(true)
    expect(root.classList.contains('tv')).toBe(true)
    expect(localStorage.getItem(STORAGE_KEYS.TV_MODE)).toBe('true')
  })

  it('refits when the screen size changes and asks layouts to re-measure', () => {
    const onResize = vi.fn()
    window.addEventListener('resize', onResize)
    history.replaceState(null, '', '/?tv=1')
    renderHook(() => useTvMode())
    expect(onResize).toHaveBeenCalled()

    setViewport(960, 600)
    act(() => { window.dispatchEvent(new Event('resize')) })

    expect(document.body.style.zoom).toBe('0.75')
    expect(root.style.getPropertyValue('--tv-h')).toBe('800px')
    window.removeEventListener('resize', onResize)
  })

  it('cleans up after itself on unmount', () => {
    history.replaceState(null, '', '/?tv=1')
    const { unmount } = renderHook(() => useTvMode())
    expect(root.classList.contains('tv')).toBe(true)

    unmount()

    expect(root.classList.contains('tv')).toBe(false)
    expect(document.body.style.zoom || '').toBe('')
    setViewport(1280, 720)
    window.dispatchEvent(new Event('resize'))
    expect(document.body.style.zoom || '').toBe('')
  })
})
