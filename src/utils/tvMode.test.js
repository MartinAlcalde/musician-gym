import { describe, expect, it } from 'vitest'
import {
  getForcedTvMode,
  getTvScale,
  isTvUserAgent,
  removeTvModeParam,
  resolveTvMode
} from './tvMode.js'

const DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const WEBOS_UA = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.5359.211 Safari/537.36 WebAppManager'

describe('TV mode activation', () => {
  it('recognizes television browsers by user agent', () => {
    expect(isTvUserAgent(WEBOS_UA)).toBe(true)
    expect(isTvUserAgent('Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36 Chrome/94.0 TV Safari/537.36')).toBe(true)
    expect(isTvUserAgent('Mozilla/5.0 (Linux; Android 11; BRAVIA 4K VH2) AppleWebKit/537.36 Chrome/120.0 Safari/537.36')).toBe(true)
    expect(isTvUserAgent('Mozilla/5.0 (Linux; Android 9; AFTKA) AppleWebKit/537.36 Silk/120.3 like Chrome/120.0 Safari/537.36')).toBe(true)
    expect(isTvUserAgent('Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 CrKey/1.56.500000')).toBe(true)
  })

  it('does not treat computers and phones as televisions', () => {
    expect(isTvUserAgent(DESKTOP_UA)).toBe(false)
    expect(isTvUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1')).toBe(false)
    expect(isTvUserAgent(undefined)).toBe(false)
  })

  it('reads the tv query parameter wherever it sits', () => {
    expect(getForcedTvMode('?tv=1')).toBe(true)
    expect(getForcedTvMode('?tv=0')).toBe(false)
    expect(getForcedTvMode('?lang=es&tv=1')).toBe(true)
    expect(getForcedTvMode('?tv=0&lang=es')).toBe(false)
  })

  it('ignores a missing or malformed tv parameter', () => {
    expect(getForcedTvMode('')).toBeNull()
    expect(getForcedTvMode(undefined)).toBeNull()
    expect(getForcedTvMode('?tv=2')).toBeNull()
    expect(getForcedTvMode('?tv=10')).toBeNull()
    expect(getForcedTvMode('?notv=1')).toBeNull()
  })

  it('lets the query parameter win over the saved choice and the user agent', () => {
    expect(resolveTvMode({ search: '?tv=1', saved: 'false', userAgent: DESKTOP_UA }))
      .toEqual({ enabled: true, persist: true })
    expect(resolveTvMode({ search: '?tv=0', saved: 'true', userAgent: WEBOS_UA }))
      .toEqual({ enabled: false, persist: true })
  })

  it('lets the saved choice win over the user agent', () => {
    expect(resolveTvMode({ search: '', saved: 'true', userAgent: DESKTOP_UA }))
      .toEqual({ enabled: true, persist: false })
    expect(resolveTvMode({ search: '', saved: 'false', userAgent: WEBOS_UA }))
      .toEqual({ enabled: false, persist: false })
  })

  it('falls back to the user agent when nothing valid is saved', () => {
    expect(resolveTvMode({ search: '', saved: null, userAgent: WEBOS_UA })).toEqual({ enabled: true, persist: false })
    expect(resolveTvMode({ search: '', saved: null, userAgent: DESKTOP_UA })).toEqual({ enabled: false, persist: false })
    expect(resolveTvMode({ search: '', saved: 'yes', userAgent: DESKTOP_UA })).toEqual({ enabled: false, persist: false })
  })

  it('removes only the tv parameter from a query string', () => {
    expect(removeTvModeParam('?tv=1')).toBe('')
    expect(removeTvModeParam('?lang=es&tv=0&x=2')).toBe('?lang=es&x=2')
    expect(removeTvModeParam('?lang=es')).toBe('?lang=es')
    expect(removeTvModeParam('')).toBe('')
  })
})

describe('TV canvas scale', () => {
  it('fills 16:9 screens of any reported resolution', () => {
    expect(getTvScale(1920, 1080)).toBe(1.5)
    expect(getTvScale(1280, 720)).toBe(1)
    expect(getTvScale(960, 540)).toBe(0.75)
  })

  it('fits the tighter side on other aspect ratios', () => {
    expect(getTvScale(1920, 900)).toBe(1.25)
    expect(getTvScale(1280, 1024)).toBe(1)
  })

  it('never shrinks below a readable scale or returns an unusable one', () => {
    expect(getTvScale(640, 360)).toBe(0.6)
    expect(getTvScale(0, 0)).toBe(1)
    expect(getTvScale(Number.NaN, 720)).toBe(1)
  })
})
