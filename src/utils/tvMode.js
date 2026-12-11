export const TV_CANVAS = { width: 1280, height: 720 }

const TV_USER_AGENT = /smart-?tv|tizen|web0s|netcast|hbbtv|googletv|android tv|appletv|crkey|bravia|viera|vidaa/i
const FIRE_TV_USER_AGENT = /\bAFT[A-Z0-9]{1,5}\b/

export const isTvUserAgent = userAgent => {
  if (typeof userAgent !== 'string') return false
  return TV_USER_AGENT.test(userAgent) || FIRE_TV_USER_AGENT.test(userAgent)
}

/** Reads `?tv=1` / `?tv=0` from a query string. Returns null when the parameter is absent or invalid. */
export const getForcedTvMode = search => {
  const match = /[?&]tv=([01])(?:&|$)/.exec(typeof search === 'string' ? search : '')
  return match ? match[1] === '1' : null
}

/**
 * Decides whether TV mode starts on. The query parameter wins and is remembered,
 * then the saved choice, then a television browser's user agent.
 */
export const resolveTvMode = ({ search, saved, userAgent }) => {
  const forced = getForcedTvMode(search)
  if (forced !== null) return { enabled: forced, persist: true }
  if (saved === 'true' || saved === 'false') return { enabled: saved === 'true', persist: false }
  return { enabled: isTvUserAgent(userAgent), persist: false }
}

export const removeTvModeParam = search => {
  const params = new URLSearchParams(typeof search === 'string' ? search : '')
  params.delete('tv')
  const rest = params.toString()
  return rest ? `?${rest}` : ''
}

/** Scale that makes the fixed canvas fill the viewport, whatever CSS resolution the television reports. */
export const getTvScale = (viewportWidth, viewportHeight) => {
  const scale = Math.min(viewportWidth / TV_CANVAS.width, viewportHeight / TV_CANVAS.height)
  return Number.isFinite(scale) && scale > 0 ? Math.max(0.6, scale) : 1
}
