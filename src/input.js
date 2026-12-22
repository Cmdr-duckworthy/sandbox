// Mouse: left works the tool, right turns, wheel zooms. Touch: one finger works the tool; two slide, pinch and twist.
import { view, turn, slide, zoom, pickGround } from './camera.js'
import * as tools from './tools.js'
const screen = document.getElementById('screen'), touches = new Map(), keys = new Set()
export const pointer = { x: 0, y: 0, over: false, touch: matchMedia('(pointer:coarse)').matches, looking: false } // looking: photo mode, where dragging turns the camera
let mode = '', wait = 0, pair, onKey = () => {}, active = () => true
const spot = () => pickGround(pointer.x, pointer.y)
const aim = e => { const r = screen.getBoundingClientRect(); pointer.x = (e.clientX - r.left) / r.width * 2 - 1; pointer.y = 1 - (e.clientY - r.top) / r.height * 2 }
const begin = () => { const p = spot(); mode = 'tool'; if (p) tools.start(p) }
const two = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), a: Math.atan2(b.y - a.y, b.x - a.x) } }

screen.addEventListener('pointerdown', e => {
  if (!active()) return
  screen.setPointerCapture(e.pointerId); aim(e); pointer.touch = e.pointerType === 'touch'; pointer.over = true
  if (pointer.touch) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touches.size === 1) { mode = pointer.looking ? 'turn' : 'wait'; wait = performance.now() } // a short wait shows whether a second finger is coming
    else if (touches.size === 2) { tools.cancel(); mode = 'pair'; pair = two() }
  } else mode = e.button === 2 || pointer.looking && e.button === 0 ? 'turn' : e.button === 1 ? 'slide' : (begin(), 'tool')
})
screen.addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId), dx = t ? e.clientX - t.x : e.movementX, dy = t ? e.clientY - t.y : e.movementY
  if (t) { if (mode === 'wait' && Math.hypot(dx, dy) < 7) return; if (mode === 'wait') begin(); t.x = e.clientX; t.y = e.clientY }
  if (!touches.size || touches.size === 1) aim(e)
  pointer.over = true; const s = view.dist / screen.clientHeight
  if (mode === 'turn') turn(dx * .006, dy * .005)
  else if (mode === 'slide') slide(-dx * s, -dy * s * 1.3)
  else if (mode === 'pair' && touches.size === 2) {
    const n = two(); let a = n.a - pair.a; a = Math.atan2(Math.sin(a), Math.cos(a))
    slide(-(n.x - pair.x) * s, -(n.y - pair.y) * s * 1.3); zoom(pair.d / n.d); turn(-a, 0); pair = n
  }
})
const up = e => {
  if (e.type === 'pointercancel') tools.cancel(); else if (mode === 'wait') { begin(); tools.end() } else if (mode === 'tool') tools.end()
  touches.delete(e.pointerId); if (touches.size === 1 && mode === 'pair') mode = 'rest'; if (!touches.size) mode = ''
  if (pointer.touch) pointer.over = false
}
screen.addEventListener('pointerup', up); screen.addEventListener('pointercancel', up)
screen.addEventListener('pointerleave', () => { if (!mode) pointer.over = false })
screen.addEventListener('contextmenu', e => e.preventDefault())
screen.addEventListener('wheel', e => { e.preventDefault(); if (active()) zoom(Math.exp(Math.max(-90, Math.min(90, e.deltaY * (e.deltaMode ? 30 : 1))) * (e.ctrlKey ? .008 : .0022)), spot()) }, { passive: false })
addEventListener('keydown', e => { if (e.altKey || e.target.matches?.('input') && e.code.startsWith('Arrow')) return; if (!e.repeat && onKey(e) || e.metaKey || e.ctrlKey) return; keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault() })
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear())

export function connect(isActive, key) { active = isActive; onKey = key }
export function stepInput(dt) {
  if (mode === 'wait' && performance.now() - wait > 110) begin()
  const on = (...k) => +k.some(c => keys.has(c)), s = view.dist * dt * (on('ShiftLeft', 'ShiftRight') ? 1.6 : .75)
  if (active()) { slide((on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft')) * s, (on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp')) * s); turn((on('KeyE') - on('KeyQ')) * dt * 1.6, 0) }
  const p = pointer.over && !pointer.looking && mode !== 'turn' && mode !== 'pair' && mode !== 'slide' && active() ? spot() : null
  if (mode === 'tool' && p) tools.move(p); if (mode === 'tool') tools.step(dt)
  return pointer.touch && mode !== 'tool' ? null : p
}
