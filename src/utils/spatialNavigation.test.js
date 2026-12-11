import { afterEach, describe, expect, it } from 'vitest'
import {
  getNativeArrowAxes,
  getNavigationBox,
  getSpatialCandidates,
  pickSpatialTarget
} from './spatialNavigation.js'

const rect = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height })
const named = (name, ...box) => ({ name, rect: rect(...box) })
const pick = (origin, candidates, direction) => pickSpatialTarget(origin.rect, candidates, direction)?.name ?? null

const place = (element, left, top, width, height) => {
  element.getBoundingClientRect = () => ({ ...rect(left, top, width, height), width, height })
  return element
}

describe('pickSpatialTarget', () => {
  const grid = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((name, index) => (
    named(name, (index % 3) * 120, Math.floor(index / 3) * 60, 100, 40)
  ))
  const others = name => grid.filter(candidate => candidate.name !== name)
  const cell = name => grid.find(candidate => candidate.name === name)

  it('moves to the neighbour in each direction of a grid', () => {
    expect(pick(cell('e'), others('e'), 'up')).toBe('b')
    expect(pick(cell('e'), others('e'), 'down')).toBe('h')
    expect(pick(cell('e'), others('e'), 'left')).toBe('d')
    expect(pick(cell('e'), others('e'), 'right')).toBe('f')
  })

  it('returns nothing past the edge of the grid', () => {
    expect(pick(cell('a'), others('a'), 'up')).toBeNull()
    expect(pick(cell('a'), others('a'), 'left')).toBeNull()
    expect(pick(cell('i'), others('i'), 'down')).toBeNull()
    expect(pick(cell('i'), others('i'), 'right')).toBeNull()
  })

  it('prefers an aligned control over a nearer one off to the side', () => {
    const origin = named('origin', 0, 0, 100, 40)
    const aligned = named('aligned', 0, 240, 100, 40)
    const diagonal = named('diagonal', 220, 60, 100, 40)
    expect(pick(origin, [diagonal, aligned], 'down')).toBe('aligned')
  })

  it('still reaches a control off to the side when it is the only one ahead', () => {
    const origin = named('origin', 0, 0, 100, 40)
    const diagonal = named('diagonal', 220, 60, 100, 40)
    expect(pick(origin, [diagonal], 'down')).toBe('diagonal')
    expect(pick(origin, [diagonal], 'right')).toBe('diagonal')
  })

  it('does not treat a staggered side-by-side control as above or below', () => {
    const select = named('select', 600, 530, 400, 40)
    const neighbour = named('neighbour', 300, 510, 280, 30)
    const start = named('start', 600, 322, 400, 52)
    expect(pick(select, [neighbour], 'up')).toBeNull()
    expect(pick(select, [neighbour, start], 'up')).toBe('start')
    expect(pick(select, [neighbour, start], 'left')).toBe('neighbour')
  })

  it('ignores a control at the same position as the origin', () => {
    const origin = named('origin', 0, 0, 100, 40)
    const twin = named('twin', 0, 0, 100, 40)
    for (const direction of ['up', 'down', 'left', 'right']) {
      expect(pick(origin, [twin], direction)).toBeNull()
    }
  })

  it('walks a piano keyboard chromatically, black keys included', () => {
    const white = (name, index) => named(name, index * 64, 0, 62, 236)
    const black = (name, afterIndex) => named(name, afterIndex * 64 + 62 - 18 + 1, 0, 36, 146)
    const keys = [
      white('C', 0), black('C#', 0), white('D', 1), black('D#', 1), white('E', 2),
      white('F', 3), black('F#', 3), white('G', 4)
    ]
    const walk = direction => {
      const order = direction === 'right' ? ['C'] : ['G']
      for (;;) {
        const current = keys.find(key => key.name === order[order.length - 1])
        const next = pick(current, keys.filter(key => key !== current), direction)
        if (!next) return order
        order.push(next)
      }
    }
    expect(walk('right')).toEqual(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G'])
    expect(walk('left')).toEqual(['G', 'F#', 'F', 'E', 'D#', 'D', 'C#', 'C'])
  })
})

describe('getNativeArrowAxes', () => {
  const input = type => {
    const element = document.createElement('input')
    if (type) element.type = type
    return element
  }

  it('keeps the axis each control uses for itself', () => {
    expect(getNativeArrowAxes(input('range'))).toEqual(['horizontal'])
    expect(getNativeArrowAxes(input('number'))).toEqual(['vertical'])
    expect(getNativeArrowAxes(input('text'))).toEqual(['horizontal'])
    expect(getNativeArrowAxes(input())).toEqual(['horizontal'])
    expect(getNativeArrowAxes(document.createElement('textarea'))).toEqual(['horizontal', 'vertical'])
  })

  it('frees every arrow on controls that do not need them', () => {
    expect(getNativeArrowAxes(document.createElement('button'))).toEqual([])
    expect(getNativeArrowAxes(input('radio'))).toEqual([])
    expect(getNativeArrowAxes(input('checkbox'))).toEqual([])
    expect(getNativeArrowAxes(input('file'))).toEqual([])
    expect(getNativeArrowAxes(null)).toEqual([])
  })

  it('frees a select only when its picker can be opened instead', () => {
    const withPicker = document.createElement('select')
    withPicker.showPicker = () => {}
    const withoutPicker = document.createElement('select')
    Object.defineProperty(withoutPicker, 'showPicker', { value: undefined })

    expect(getNativeArrowAxes(withPicker)).toEqual([])
    expect(getNativeArrowAxes(withoutPicker)).toEqual(['vertical'])
  })
})

describe('getNavigationBox', () => {
  it('uses the label of radios, checkboxes and file inputs drawn as cards', () => {
    for (const type of ['radio', 'checkbox', 'file']) {
      const label = document.createElement('label')
      const control = document.createElement('input')
      control.type = type
      label.append(control)
      expect(getNavigationBox(control)).toBe(label)
    }
  })

  it('uses the control itself otherwise', () => {
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    const label = document.createElement('label')
    const text = document.createElement('input')
    label.append(text)
    const button = document.createElement('button')

    expect(getNavigationBox(checkbox)).toBe(checkbox)
    expect(getNavigationBox(text)).toBe(text)
    expect(getNavigationBox(button)).toBe(button)
  })
})

describe('getSpatialCandidates', () => {
  let scope = null
  const find = name => scope.querySelector(`[data-name="${name}"]`)
  const names = candidates => candidates.map(candidate => candidate.element.dataset.name)

  const build = () => {
    scope = document.createElement('div')
    scope.innerHTML = `
      <button data-name="visible">Visible</button>
      <button data-name="disabled" disabled>Disabled</button>
      <button data-name="collapsed">Collapsed</button>
      <div aria-hidden="true"><button data-name="hidden">Hidden</button></div>
      <div inert><button data-name="inert">Inert</button></div>
      <span data-name="plain">Not focusable</span>
      <span data-name="tabbable" tabindex="0">Focusable</span>
      <span data-name="untabbable" tabindex="-1">Skipped</span>
      <label data-name="card"><input data-name="radio" type="radio" /></label>
    `
    document.body.append(scope)
    for (const element of scope.querySelectorAll('[data-name]')) place(element, 10, 10, 80, 30)
    place(find('collapsed'), 0, 0, 0, 0)
    place(find('radio'), 0, 0, 1, 1)
    place(find('card'), 200, 10, 300, 60)
  }

  afterEach(() => {
    scope?.remove()
    scope = null
  })

  it('lists enabled, rendered, focusable controls only', () => {
    build()
    expect(names(getSpatialCandidates(scope))).toEqual(['visible', 'tabbable', 'radio'])
  })

  it('leaves out the excluded control and measures card inputs by their label', () => {
    build()
    const candidates = getSpatialCandidates(scope, find('visible'))
    expect(names(candidates)).toEqual(['tabbable', 'radio'])
    expect(candidates[1].rect).toMatchObject(rect(200, 10, 300, 60))
  })
})
