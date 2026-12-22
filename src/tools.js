// What each tool does to the sand, the preview of it, and undo.
import { N, HALF, clamp, ss } from './beaches.js'
import * as sim from './sim.js'
import { world, near, take, gatesChanged, held, ghost, geos, toolGeos, unit, KINDS, FINDS } from './props.js'
import { cursor } from './ground.js'
import { burst } from './grains.js'
import * as sfx from './audio.js'

const { sand, water, wet, pack, cren, base } = sim
export const TOOLS = [ // need: how many finds unlock it. drag: works while you hold; the others show a preview and build when you let go
  { k: 'dig', name: 'DIG', need: 0, drag: true }, { k: 'pile', name: 'PILE', need: 0, drag: true }, { k: 'smooth', name: 'SMOOTH', need: 0, drag: true }, { k: 'wet', name: 'WATER', need: 0, drag: true },
  { k: 'tower', name: 'TOWER', need: 0 }, { k: 'wall', name: 'WALL', need: 1 }, { k: 'battlement', name: 'BATTLEMENTS', need: 2, drag: true }, { k: 'gate', name: 'SLUICE GATE', need: 10 }, { k: 'decor', name: 'DECOR', need: 0 }, { k: 'hand', name: 'EMPTY HAND', need: 0, drag: true },
]
export const HAND = TOOLS.findIndex(t => t.k === 'hand')
export const RADII = [3, 4.5, 6.5, 9, 13]
export const pick = { tool: 0, size: 2, decor: 'shell', turn: 0 }
export const radius = () => RADII[pick.size]
export const events = { found() {}, refuse() {}, changed() {} } // main.js fills these in
const LIMIT = HALF - 9 // the outermost sand stays put, so it always meets the scenery

function each(x, z, r, f) { // every cell within r, with 1 in the middle falling to 0 at the rim
  for (let j = Math.max(9, Math.ceil(z + HALF - r)); j <= Math.min(N - 10, z + HALF + r); j++) for (let i = Math.max(9, Math.ceil(x + HALF - r)); i <= Math.min(N - 10, x + HALF + r); i++) {
    const d = Math.hypot(i - HALF - x, j - HALF - z) / r; if (d <= 1) f(j * N + i, d, i - HALF, j - HALF)
  }
  grow(x, z, r)
}
const ground = (x, z) => sim.sample(sand, x, z)

// Undo keeps the sand as it was, cut down to the part a stroke touched
const undos = []; let before, area
const LAYERS = [sand, wet, pack, cren], copyProps = () => ({ placed: world.placed.map(o => ({ ...o })), stock: { ...stock.n } })
export const stock = { n: {}, free: false }
const grow = (x, z, r) => { if (!area) return; area[0] = Math.min(area[0], x - r); area[1] = Math.min(area[1], z - r); area[2] = Math.max(area[2], x + r); area[3] = Math.max(area[3], z + r) }
function open() { before = LAYERS.map(a => a.slice()); area = [1e9, 1e9, -1e9, -1e9]; before.props = copyProps() }
function close(kind) {
  if (!before) return
  const pad = 8, x0 = clamp(Math.floor(area[0] + HALF - pad), 0, N), z0 = clamp(Math.floor(area[1] + HALF - pad), 0, N), w = Math.max(0, clamp(Math.ceil(area[2] + HALF + pad), 0, N) - x0), h = Math.max(0, clamp(Math.ceil(area[3] + HALF + pad), 0, N) - z0)
  const parts = area[0] > 1e8 ? null : before.map(a => { const o = new a.constructor(w * h); for (let j = 0; j < h; j++) o.set(a.subarray((z0 + j) * N + x0, (z0 + j) * N + x0 + w), j * w); return o })
  if (parts || kind === 'props') { undos.push({ x0, z0, w, h, parts, props: kind === 'props' ? before.props : null }); if (undos.length > 40) undos.shift() }
  before = area = null; events.changed()
}
export const canUndo = () => undos.length > 0
export const forget = () => { undos.length = 0; before = area = null; stroke = null }
export function undo() {
  const o = undos.pop(); if (!o) return false
  if (o.parts) o.parts.forEach((p, n) => { for (let j = 0; j < o.h; j++) LAYERS[n].set(p.subarray(j * o.w, (j + 1) * o.w), (o.z0 + j) * N + o.x0) })
  if (o.props) { world.placed = o.props.placed; stock.n = o.props.stock; gatesChanged() }
  sfx.pop(300); events.changed(); return true
}

const SANDY = () => wetAt > .5 ? 0xa5764f : 0xefcf98; let wetAt = 0
const BRUSH = {
  hand() {},
  dig(x, z, r, dt) {
    each(x, z, r, (i, d) => { const h = sand[i] - (1 - d * d) * (5 + r) * dt; sand[i] = Math.max(Math.min(sand[i], base[i] - 13), h, -14); pack[i] *= .8; cren[i] = 0; if (base[i] - sand[i] > 1) wet[i] = Math.max(wet[i], .5) })
  },
  pile(x, z, r, dt) { each(x, z, r, (i, d) => { sand[i] = Math.min(58, sand[i] + (1 - d * d) * (4 + r) * dt); pack[i] *= .8; cren[i] = 0 }) },
  smooth(x, z, r, dt) {
    const q = Math.min(1, dt * 9), old = new Map(); each(x, z, r, i => old.set(i, (sand[i] * 2 + sand[i - 1] + sand[i + 1] + sand[i - N] + sand[i + N] + sand[i - 2] + sand[i + 2] + sand[i - 2 * N] + sand[i + 2 * N]) / 10))
    each(x, z, r, (i, d) => { const k = Math.min(1, (1 - d) * 2) * q; sand[i] += (old.get(i) - sand[i]) * k; pack[i] = Math.min(.8, pack[i] + dt * .5); cren[i] = 0 })
  },
  wet(x, z, r, dt) { each(x, z, r, (i, d) => { const k = (1 - d * d) * dt; if (wet[i] < .8) wet[i] = Math.min(.8, wet[i] + k * 2.4); else water[i] += k * 1.5 }) },
  battlement(x, z, r) { // raise every other stretch along the rim of anything steep and packed
    const s = before[0], up = []
    each(x, z, r, (i, d, X, Z) => {
      if (cren[i] || pack[i] < .5 || stroke.done.has(i)) return
      const h = s[i], gx = s[i + 2] - s[i - 2], gz = s[i + 2 * N] - s[i - 2 * N]; let top = h, low = h, crown = false
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const n = i + b * N + a, v = s[n]; if (v > top) top = v; if (v < low) low = v; if (before[3][n]) crown = true }
      if (top - h > .5 || h - low < 2.5 || crown) return
      stroke.done.add(i); const along = Math.abs(gx) > Math.abs(gz) ? Z : X; if (((Math.floor((along + 1.5) / 3) % 2) + 2) % 2) up.push(i)
    })
    for (const i of up) { sand[i] += 2.6; cren[i] = 1; pack[i] = 1 }
    if (up.length) { sfx.pat(); burst(x, ground(x, z) + 1, z, 5, SANDY(), 4) }
  },
}

function foot(x, z, r) { let y = ground(x, z); for (let i = 0; i < 12; i++) y = Math.min(y, ground(x + Math.cos(i * .5236) * r, z + Math.sin(i * .5236) * r)); return y } // the ground a shape stands on: beside a narrow wall, but on top of a wide keep
export const towerShape = (r = radius()) => ({ r: r * .72 + 2.4, h: 5 + r * 1.75 })
const raise = (i, h) => { if (h > sand[i]) { water[i] = Math.max(0, water[i] - h + sand[i]); sand[i] = h; pack[i] = 1; wet[i] = Math.max(wet[i], .5); cren[i] = 0 } }
export function tower(x, z, r = radius(), rise) {
  const s = towerShape(r), top = Math.min(58, foot(x, z, s.r + 1.5) + (rise ?? s.h)); if (rise) s.h = rise
  each(x, z, s.r + 1, (i, _, X, Z) => {
    const d = Math.hypot(X - x, Z - z), rim = s.r * .86
    const h = d <= rim ? top : d < s.r + .8 ? top - s.h * ss(rim, s.r + .8, d) : -99 // steep sides that taper, as from a bucket
    raise(i, h)
  })
}
export const wallShape = (r = radius()) => ({ t: 1.2 + r * .28, h: 4 + r * 1.05 })
export function wall(x0, z0, x1, z1, r = radius()) {
  const s = wallShape(r), dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1, a = Math.min(56, foot(x0, z0, s.t + 2.5) + s.h), b = Math.min(56, foot(x1, z1, s.t + 2.5) + s.h), len = Math.sqrt(l2)
  each((x0 + x1) / 2, (z0 + z1) / 2, len / 2 + s.t + 2, (i, _, X, Z) => {
    const k = clamp(((X - x0) * dx + (Z - z0) * dz) / l2, 0, 1), d = Math.hypot(X - x0 - dx * k, Z - z0 - dz * k), top = a + (b - a) * k, h = d <= s.t ? top : d < s.t + .9 ? top - s.h * (d - s.t) / .9 * .8 : -99
    raise(i, h)
  })
}

export let stroke = null
const reachable = (x, z) => { const inside = Math.abs(x) < LIMIT && Math.abs(z) < LIMIT; if (!inside) events.refuse('TOO FAR OUT'); return inside }
export function start(p) { // p: the spot on the ground under the pointer
  const t = TOOLS[pick.tool]; if (!reachable(p.x, p.z)) return
  open(); stroke = { t, x: p.x, z: p.z, x0: p.x, z0: p.z, moved: false, done: new Set(), time: 0, kind: '' }
  if (t.drag) apply(1 / 60)
}
export function move(p) { if (!stroke) return; stroke.x = clamp(p.x, -LIMIT, LIMIT); stroke.z = clamp(p.z, -LIMIT, LIMIT); if (Math.hypot(stroke.x - stroke.x0, stroke.z - stroke.z0) > 2.5) stroke.moved = true }
function apply(dt) {
  const { t, x, z } = stroke, r = radius(), n = Math.max(1, Math.min(8, Math.ceil(Math.hypot(x - (stroke.lx ?? x), z - (stroke.lz ?? z)) / (r * .5)))), lx = stroke.lx ?? x, lz = stroke.lz ?? z
  for (let i = 1; i <= n; i++) BRUSH[t.k](lx + (x - lx) * i / n, lz + (z - lz) * i / n, r, dt / n * Math.min(n, 2.5))
  stroke.lx = x; stroke.lz = z; collect(x, z, t.k === 'hand' ? 4 : r)
}
const bare = o => ground(o.x, o.z) < o.y + 1.4 // no longer under the sand
function collect(x, z, r) { // anything uncovered or washed up under the brush is yours
  const n = world.taken.length
  for (const o of [...world.loose]) if (Math.hypot(o.x - x, o.z - z) < r + 1.5) take(o, world.loose, () => events.found(o.k))
  for (const o of [...world.hidden]) if (Math.hypot(o.x - x, o.z - z) < r && bare(o)) { take(o, world.hidden, () => events.found(o.k)); burst(o.x, o.y + 2, o.z, 14, 0xffe9a0, 8) }
  if (world.taken.length > n) stroke.got = true
}
export function step(dt) { // once per frame while a tool is held down
  if (!stroke?.t.drag) return
  stroke.time += dt; apply(dt); const { x, z, t } = stroke, y = ground(x, z), r = radius(); wetAt = wet[sim.idx(x, z)]
  if (t.k === 'dig' || t.k === 'pile') { if (Math.random() < dt * 34) burst(x + (Math.random() - .5) * r, y + (t.k === 'pile' ? 3 : 1), z + (Math.random() - .5) * r, 2, SANDY(), t.k === 'dig' ? 9 : 3); sfx.scrape(t.k) }
  else if (t.k === 'wet') { burst(x + (Math.random() - .5) * r, y + 5, z + (Math.random() - .5) * r, 1, 0x9edcd0, 2); sfx.pour() }
  else if (t.k === 'smooth') sfx.scrape('smooth')
}
const has = k => KINDS[k].free !== undefined || stock.free || (stock.n[k] ?? 0) > 0
const spend = (k, n) => { if (FINDS.includes(k) && !stock.free) stock.n[k] = (stock.n[k] ?? 0) - n }
export function end() {
  if (!stroke) return
  const { t, x, z, x0, z0, moved } = stroke; let kind = ''
  if (!t.drag) collect(x, z, 3)
  const old = !moved && !stroke.got && near(x0, z0)
  if (old?.k === 'gate' && t.k !== 'dig') { old.open = !old.open; gatesChanged(); sfx.clunk(); kind = 'props' } // any tool can work a gate
  else if (t.k === 'tower') { tower(x, z); puff(x, z, towerShape().r); sfx.thump() }
  else if (t.k === 'wall') { if (moved) { wall(x0, z0, x, z); for (let i = 0; i <= 6; i++) puff(x0 + (x - x0) * i / 6, z0 + (z - z0) * i / 6, 2); sfx.thump() } else events.refuse('DRAG TO DRAW A WALL') }
  else if (t.k === 'gate' || t.k === 'decor' || t.k === 'hand' && old) {
    const k = t.k === 'gate' ? 'gate' : pick.decor
    if (old && t.k !== 'gate') { world.placed.splice(world.placed.indexOf(old), 1); spend(old.k, -1); sfx.pop(520); kind = 'props'; burst(x0, ground(x0, z0) + 2, z0, 6, 0xfffdf5) }
    else if (world.placed.length >= 200) events.refuse('THE BEACH IS FULL')
    else if (!has(k)) events.refuse('NONE LEFT. DIG FOR MORE')
    else { spend(k, 1); world.placed.push({ k, x: x0, z: z0, r: angle(), age: 0 }); if (k === 'gate') gatesChanged(); sfx.pop(420); kind = 'props'; burst(x0, ground(x0, z0) + 1, z0, 6, SANDY(), 5) }
  }
  stroke = null; close(kind)
}
const puff = (x, z, r) => { wetAt = 0; for (let i = 0; i < 9; i++) { const a = i * .7; burst(x + Math.cos(a) * r, ground(x + Math.cos(a) * (r + 2), z + Math.sin(a) * (r + 2)) + 1, z + Math.sin(a) * r, 2, SANDY(), 7) } }
export function cancel() { if (!stroke) return; const changed = area[0] < 1e8; stroke = null; close(''); if (changed) undo() } // a second finger came down: that was never a stroke
const angle = () => stroke?.moved ? Math.atan2(stroke.x - stroke.x0, stroke.z - stroke.z0) : pick.turn

export function preview(p, t, camDist) { // the ring on the sand, the see-through shape and the tool itself
  const T = TOOLS[pick.tool], r = radius(), big = Math.min(2.2, Math.max(.8, camDist / 95)); held.visible = ghost.visible = false; cursor.w = 0
  if (!p) return
  const s = stroke, x = s && !T.drag && T.k !== 'tower' ? s.x0 : p.x, z = s && !T.drag && T.k !== 'tower' ? s.z0 : p.z, y = ground(x, z)
  const hover = !s && near(x, z), on = hover && (hover.k === 'gate' || T.k === 'decor' || T.k === 'hand') ? hover : T.k === 'hand' ? near(x, z, world.loose, 2) ?? near(x, z, world.hidden.filter(bare), 2) : null
  if (on) { cursor.set(on.x, on.z, KINDS[on.k].size + 2, 1); return }
  if (T.k === 'tower') { const q = towerShape(); cursor.set(x, z, q.r + 1.2, 1); ghost.geometry = unit.tower; ghost.scale.set(q.r, q.h, q.r); ghost.position.set(x, foot(x, z, q.r + 1.5), z); ghost.rotation.y = 0; ghost.visible = true; return }
  if (T.k === 'wall') {
    const q = wallShape(); cursor.set(p.x, p.z, q.t + 1.4, 1); ghost.geometry = unit.wall; const dx = s ? s.x - s.x0 : 0, dz = s ? s.z - s.z0 : 0, l = Math.hypot(dx, dz)
    ghost.scale.set(q.t * 2, q.h, l + q.t * 2); ghost.position.set(x + dx / 2, Math.min(foot(x, z, q.t + 2.5), foot(p.x, p.z, q.t + 2.5)), z + dz / 2); ghost.rotation.y = Math.atan2(dx, dz); ghost.visible = true; return
  }
  if (T.k === 'gate' || T.k === 'decor') { const k = T.k === 'gate' ? 'gate' : pick.decor; cursor.set(x, z, KINDS[k].size + 1.5, 1); ghost.geometry = geos[k]; ghost.scale.setScalar(1); ghost.position.set(x, KINDS[k].float ? sim.surface(x, z) : y, z); ghost.rotation.y = angle(); ghost.visible = true; return }
  if (T.k === 'hand') { cursor.set(p.x, p.z, 1.5, 1); return }
  cursor.set(p.x, p.z, r, 1); held.visible = true; held.geometry = toolGeos[T.k]; held.scale.setScalar(big)
  const busy = s ? Math.sin(t * 17) : 0, lift = (s ? 0 : 2.4 + Math.sin(t * 2.2) * .35) * big; held.position.set(p.x, Math.max(sim.surface(p.x, p.z), y) + lift + busy * .7, p.z)
  held.rotation.set(T.k === 'dig' ? .5 + busy * .25 : 0, .7, T.k === 'wet' ? -.55 * !!s : T.k === 'pile' ? 2.2 * !!s : T.k === 'dig' ? -.35 : 0)
  if (T.k === 'pile' && s) held.position.y += 6 * big; if (T.k === 'wet') { held.position.x -= 4 * big; held.position.y += 4 * big }
}

export function starter(b) { // a small castle to begin with, so there is something for the tide to reach
  let z = 20; while (b.height(0, z) < 4.6 && z < 90) z++
  const s = 17, c = [[-s, z - s], [s, z - s], [s, z + s], [-s, z + s]]
  before = LAYERS.map(a => a.slice()); area = [0, 0, 0, 0]
  for (let i = 0; i < 4; i++) wall(...c[i], ...c[(i + 1) % 4], 4)
  for (const [x, y] of c) tower(x, y, 4.5, 15); tower(0, z + 1, 9, 17); tower(0, z + 1, 4.5, 11)
  before = LAYERS.map(a => a.slice()); stroke = { done: new Set() }; for (const [x, y] of [...c, [0, z + 1]]) BRUSH.battlement(x, y, 11); for (let i = 0; i < 4; i++) { const [a, d] = c[i], [e, f] = c[(i + 1) % 4]; BRUSH.battlement((a + e) / 2, (d + f) / 2, 11) }
  for (let i = -31; i <= 31; i++) for (const [x, y] of [[i, -31], [i, 31], [-31, i], [31, i]]) BRUSH.dig(x, z + y, 4.5, .1)
  world.placed.push({ k: 'flag', x: 0, z: z + 1, r: .5 }, ...c.slice(0, 2).map(([x, y]) => ({ k: 'flag', x, z: y, r: .5 })), { k: 'parasol', x: 54, z: z + 16, r: 0 }, { k: 'shell', x: -6, z: z + 22, r: 1 }, { k: 'star', x: 7, z: z + 23, r: 2 }, { k: 'drift', x: -56, z: z - 8, r: .4 }, { k: 'boat', x: 30, z: -88, r: 1 })
  stroke = before = area = null
}
