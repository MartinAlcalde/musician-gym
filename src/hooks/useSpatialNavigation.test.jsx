import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useSpatialNavigation } from './useSpatialNavigation.js'

// jsdom does no layout, so every control gets its position by hand.
const LAYOUT = {
  Rail: [0, 300, 200, 40],
  Scale: [260, 0, 300, 40],
  Start: [260, 100, 200, 40],
  Next: [500, 100, 200, 40],
  Tempo: [260, 200, 440, 20],
  cardA: [260, 300, 200, 60],
  cardB: [500, 300, 200, 60],
  Close: [300, 50, 40, 40],
  Confirm: [300, 150, 200, 40]
}

const toRect = ([left, top, width, height]) => ({ left, top, width, height, right: left + width, bottom: top + height })

const Fixture = ({ enabled = true, shouldIgnoreEvent, startDisabled = false, dialog = false }) => {
  useSpatialNavigation({ enabled, shouldIgnoreEvent })
  return (
    <>
      <aside>
        <button type="button">Rail</button>
      </aside>
      <main>
        <select aria-label="Scale" defaultValue="major">
          <option value="major">Major</option>
          <option value="minor">Minor</option>
        </select>
        <button type="button" data-tv-entry disabled={startDisabled}>Start</button>
        <button type="button">Next</button>
        <input type="range" aria-label="Tempo" min="40" max="200" defaultValue="84" />
        <label data-testid="cardA"><input type="radio" name="exercise" value="a" aria-label="A" defaultChecked /></label>
        <label data-testid="cardB"><input type="radio" name="exercise" value="b" aria-label="B" /></label>
      </main>
      {dialog && (
        <div role="dialog" aria-modal="true">
          <button type="button">Close</button>
          <button type="button">Confirm</button>
        </div>
      )}
    </>
  )
}

const layOut = () => {
  for (const [name, box] of Object.entries(LAYOUT)) {
    const element = name.startsWith('card') ? screen.queryByTestId(name) : screen.queryByLabelText(name) ?? screen.queryByText(name)
    if (element) element.getBoundingClientRect = () => toRect(box)
  }
  for (const radio of screen.getAllByRole('radio')) radio.getBoundingClientRect = () => toRect([0, 0, 1, 1])
}

const setup = props => {
  const view = render(<Fixture {...props} />)
  layOut()
  return view
}

/** Presses a key on the focused control (or the page) and reports whether the app consumed it. */
const press = key => !fireEvent.keyDown(document.activeElement ?? document.body, { key })
const focused = () => document.activeElement

describe('useSpatialNavigation', () => {
  it('gives focus to the primary action on the first arrow press', () => {
    setup()

    expect(press('ArrowDown')).toBe(true)
    expect(focused()).toBe(screen.getByText('Start'))
  })

  it('moves focus to the nearest control in the pressed direction', () => {
    setup()
    screen.getByText('Start').focus()

    press('ArrowRight')
    expect(focused()).toBe(screen.getByText('Next'))
    press('ArrowDown')
    expect(focused()).toBe(screen.getByLabelText('Tempo'))
    press('ArrowUp')
    press('ArrowUp')
    expect(focused()).toBe(screen.getByLabelText('Scale'))
  })

  it('leaves the key alone when nothing lies that way', () => {
    setup()
    screen.getByText('Next').focus()

    expect(press('ArrowRight')).toBe(false)
    expect(focused()).toBe(screen.getByText('Next'))
  })

  it('does nothing while it is disabled', () => {
    setup({ enabled: false })
    screen.getByText('Start').focus()

    expect(press('ArrowRight')).toBe(false)
    expect(focused()).toBe(screen.getByText('Start'))
  })

  it('stops listening when it is turned off', () => {
    const { rerender } = setup()
    screen.getByText('Start').focus()

    rerender(<Fixture enabled={false} />)

    expect(press('ArrowRight')).toBe(false)
    expect(focused()).toBe(screen.getByText('Start'))
  })

  it('keeps a slider adjustable sideways and lets focus leave it up and down', () => {
    setup()
    const tempo = screen.getByLabelText('Tempo')
    tempo.focus()

    expect(press('ArrowRight')).toBe(false)
    expect(press('ArrowLeft')).toBe(false)
    expect(focused()).toBe(tempo)

    expect(press('ArrowUp')).toBe(true)
    expect(focused()).not.toBe(tempo)
  })

  it('moves across radio cards without selecting them, and selects with Enter', () => {
    setup()
    const [first, second] = screen.getAllByRole('radio')
    first.focus()

    press('ArrowRight')
    expect(focused()).toBe(second)
    expect(first.checked).toBe(true)

    expect(press('Enter')).toBe(true)
    expect(second.checked).toBe(true)
  })

  it('moves focus off a select with arrows and opens its picker with Enter', () => {
    setup()
    const scale = screen.getByLabelText('Scale')
    scale.showPicker = vi.fn()
    scale.focus()

    expect(press('Enter')).toBe(true)
    expect(scale.showPicker).toHaveBeenCalledTimes(1)

    expect(press('ArrowDown')).toBe(true)
    expect(focused()).toBe(screen.getByText('Start'))
    expect(scale.value).toBe('major')
  })

  it('leaves a select to the browser when it cannot open the picker', () => {
    setup()
    const scale = screen.getByLabelText('Scale')
    Object.defineProperty(scale, 'showPicker', { value: undefined })
    scale.focus()

    expect(press('ArrowDown')).toBe(false)
    expect(press('Enter')).toBe(false)
    expect(focused()).toBe(scale)
    expect(press('ArrowRight')).toBe(true)
    expect(focused()).not.toBe(scale)
  })

  it('crosses between the rail and the workspace only sideways', () => {
    setup()
    const cardA = screen.getAllByRole('radio')[0]
    cardA.focus()

    expect(press('ArrowDown')).toBe(false)
    expect(focused()).toBe(cardA)

    press('ArrowLeft')
    expect(focused()).toBe(screen.getByText('Rail'))
    expect(press('ArrowUp')).toBe(false)
    expect(focused()).toBe(screen.getByText('Rail'))
    press('ArrowRight')
    expect(focused()).toBe(cardA)
  })

  it('stays inside an open dialog', () => {
    setup({ dialog: true })

    press('ArrowDown')
    expect(focused()).toBe(screen.getByText('Close'))
    press('ArrowDown')
    expect(focused()).toBe(screen.getByText('Confirm'))
    expect(press('ArrowDown')).toBe(false)
    expect(press('ArrowLeft')).toBe(false)
    expect(focused()).toBe(screen.getByText('Confirm'))
  })

  it('resumes next to a control that lost focus by being disabled', () => {
    const { rerender } = setup()
    const start = screen.getByText('Start')
    start.focus()
    start.blur()
    rerender(<Fixture startDisabled />)
    expect(focused()).toBe(document.body)

    press('ArrowRight')
    expect(focused()).toBe(screen.getByText('Next'))
  })

  it('returns to the control that lost focus when it is usable again', () => {
    setup()
    const next = screen.getByText('Next')
    next.focus()
    next.blur()

    press('ArrowDown')
    expect(focused()).toBe(next)
  })

  it('gives priority to keys the app claims for itself', () => {
    const shouldIgnoreEvent = vi.fn(event => event.key === 'ArrowRight')
    setup({ shouldIgnoreEvent })
    screen.getByText('Start').focus()

    expect(press('ArrowRight')).toBe(false)
    expect(focused()).toBe(screen.getByText('Start'))
    expect(press('ArrowDown')).toBe(true)
    expect(shouldIgnoreEvent).toHaveBeenCalledTimes(2)
  })

  it('ignores arrows pressed with a modifier', () => {
    setup()
    const start = screen.getByText('Start')
    start.focus()

    expect(fireEvent.keyDown(start, { key: 'ArrowRight', shiftKey: true })).toBe(true)
    expect(focused()).toBe(start)
  })
})
