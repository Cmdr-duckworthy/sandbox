// The interface: pictures on the pixel grid, with real (invisible) buttons and sliders lying over them for fingers, keyboards and screen readers.
import { W, H, clock, DAY } from './render.js'
import { BEACHES, clamp } from './beaches.js'
import { sea } from './sim.js'
import { TOOLS, RADII, pick, stock, canUndo } from './tools.js'
import { KINDS, DECOR, FINDS, geos, spinGeos, toolGeos, icon } from './props.js'
import { pen, px, big, wide, panel, key, sign, lines, CREAM, AMBER, INK, PANEL, EDGE, LABEL, TEAL } from './font.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const hud = document.getElementById('hud'), layer = document.getElementById('ui'), status = document.getElementById('status'), pad = document.getElementById('pad'), g = hud.getContext('2d')
export const ui = { mode: 'title', menu: false, total: 0, sound: true, volume: 1, autoTide: true, autoDay: true, beach: 0, touch: false, asked: 0, hint: 0 } // mode: title, play or photo
export const act = {} // what buttons do; main.js fills this in
let iconSize = 0, scale = 1, B = 24, safe = { l: 0, t: 0, r: 640, b: 360 }, dirty = true, widgets = [], toasts = [], named = 0
const nodes = new Map(), icons = {}, maps = []
export const refresh = () => { dirty = true }

export function fit(width) {
  hud.width = W; hud.height = H; scale = width / W; B = Math.max(24, Math.ceil(44 / scale))
  const p = getComputedStyle(pad), n = k => Math.round(parseFloat(p[k]) / scale) || 0
  safe = { l: n('paddingLeft') + 5, t: n('paddingTop') + 5, r: W - n('paddingRight') - 5, b: H - n('paddingBottom') - 5 }; dirty = true; if (iconSize !== (B >= 36 ? 30 : 20)) makeIcons()
}
export function makeIcons() { // twice: small ones for a mouse, larger ones for fingers
  iconSize = B >= 36 ? 30 : 20
  for (const t of TOOLS) icons[t.k] = icon(t.k === 'gate' ? mergeGeometries([geos.gate, spinGeos.gate]) : toolGeos[t.k === 'decor' ? 'castle' : t.k] ?? geos.flag, iconSize)
  icons.decor = icon(geos.star, iconSize); for (const k of DECOR) icons[k] = icon(k === 'wheel' ? mergeGeometries([geos.wheel, spinGeos.wheel.clone().translate(0, 7, 0)]) : geos[k], iconSize)
  if (!maps.length) for (const b of BEACHES) { // little maps
    const c = document.createElement('canvas'); c.width = 40; c.height = 26; const q = c.getContext('2d')
    for (let y = 0; y < 26; y++) for (let x = 0; x < 40; x++) { const h = b.height((x - 19.5) * 8, (y - 13) * 11); q.fillStyle = h < -6 ? '#34608e' : h < -2.5 ? '#4fa0ae' : h < -.3 ? '#8fd6cc' : h < .7 ? '#f9f4f3' : h < 2.5 ? '#c99a68' : h < 9 ? '#e9c49b' : h < 14 ? '#f3d9a4' : '#7d8a4a'; q.fillRect(x, y, 1, 1) }
    maps.push(c)
  }
}
// Everything that finds unlock, in order
const LADDER = [...TOOLS.filter(t => t.need).map(t => ({ need: t.need, name: t.name })), ...Object.values(KINDS).filter(d => d.free).map(d => ({ need: d.free, name: d.name })), ...BEACHES.filter(b => b.need).map(b => ({ need: b.need, name: b.name + (b.name === 'BEACH' ? '' : ' BEACH') }))].sort((a, b) => a.need - b.need)
export const unlockedAt = n => LADDER.filter(l => l.need === n)
const nextUp = () => LADDER.find(l => l.need > ui.total)
export const has = need => stock.free || ui.total >= need

export function toast(s, colour = CREAM) { toasts = toasts.filter(t => t.s !== s).slice(-2); toasts.push({ s, colour, until: performance.now() + 2600 }); status.textContent = s.toLowerCase(); dirty = true }
export function nameTool() { named = performance.now() + 1500; dirty = true }

function build() { // lay out every button for the current screen
  const w = [], add = (id, label, x, y, ww, h, draw, tap, more) => w.push({ id, label, x: Math.round(x), y: Math.round(y), w: ww, h, draw, tap, ...more }), gap = 2, step = B + gap
  const square = (id, label, x, y, face, tap, more) => add(id, label, x, y, B, B, (q, down) => { key(q.x, q.y, q.w, q.h, more?.on ? '#4c495d' : PANEL, more?.on, down); face(q.x + (B >> 1), q.y + (B >> 1) - (down ? 0 : 1)) }, tap, more)
  const pic = (k, dim) => (x, y) => { g.globalAlpha = dim ? .3 : 1; const h = iconSize >> 1; g.drawImage(icons[k], x - h, y - h); g.globalAlpha = 1 }
  const words = (id, label, x, y, ww, h, s, tap, more = {}) => add(id, label, x, y, ww, h, (q, down) => { key(q.x, q.y, q.w, q.h, more.gold ? AMBER : more.on ? '#4c495d' : PANEL, more.on, down); big(s, q.x + q.w / 2, q.y + (q.h >> 1) - 4, more.gold ? INK : CREAM, 1, 1, !more.gold) }, tap, more)

  if (ui.mode === 'title') {
    const k = W < 500 ? 5 : 7, x = W < 500 ? (W - 180) / 2 : safe.l + 26, y = W < H ? H * .62 : safe.b - B * 2 - 34, bw = W < 500 ? 180 : 130
    words('play', 'Play', x, y, bw, B + 4, ui.returning ? 'CONTINUE' : 'PLAY', act.play, { gold: true })
    words('title-sound', 'Sound', x, y + B + 8, bw, B, ui.sound ? 'SOUND ON' : 'SOUND OFF', act.sound, { pressed: ui.sound })
    return { w, title: { k, x: W < 500 ? W / 2 : x, y: y - (k * 8 + 2) * 2 - 12, align: W < 500 ? 1 : 0 } }
  }
  if (ui.mode === 'photo') {
    const y = safe.b - B, bw = Math.max(70, B)
    words('save', 'Save photo', W / 2 - bw - 2, y, bw, B, 'SAVE', act.save, { gold: true }); words('back', 'Leave photo mode', W / 2 + 2, y, bw, B, 'BACK', act.photo); return { w }
  }
  if (ui.menu) {
    const pw = Math.min(safe.r - safe.l, 330), rh = B + 3, ph = 20 + 46 + rh * 5 + 6, x = Math.round((W - pw) / 2), y = Math.round(clamp((H - ph) / 2, safe.t, H)), iw = pw - 14, x0 = x + 7
    const cw = Math.floor((iw - 6) / 4); let yy = y + 20
    BEACHES.forEach((b, i) => add('beach' + i, `${b.name} beach${has(b.need) ? '' : `, unlocks at ${b.need} finds`}`, x0 + i * (cw + 2), yy, cw, 44, (q, down) => {
      key(q.x, q.y, q.w, q.h, ui.beach === i ? '#4c495d' : PANEL, ui.beach === i, down); const ok = has(b.need); g.globalAlpha = ok ? 1 : .3; g.drawImage(maps[i], q.x + (q.w - 40 >> 1), q.y + 4); g.globalAlpha = 1
      if (ok) big(b.name, q.x + q.w / 2, q.y + 32, ui.beach === i ? AMBER : CREAM, 1); else { sign('lock', q.x + (q.w >> 1), q.y + 17); big(b.need, q.x + q.w / 2, q.y + 32, LABEL, 1) }
    }, () => act.beach(i), { pressed: ui.beach === i, off: !has(b.need) }))
    yy += 47
    const slider = (id, label, value, min, max, set, on, flip, ends, name = `${label} moves by itself`, text = on ? 'AUTO' : 'HELD') => {
      const aw = 50, sw = iw - aw - 38
      add(id, label, x0 + 34, yy, sw, B, q => { const m = q.y + (q.h >> 1), k = (value() - min) / (max - min); big(id.toUpperCase(), x0, m - 3, LABEL); px(q.x, m - 2, q.w, 5, INK); ends(q.x + 1, m - 1, q.w - 2); const X = q.x + 3 + k * (q.w - 7); px(X - 4, m - 7, 9, 15, INK); px(X - 3, m - 6, 7, 13, CREAM); px(X - 3, m + 4, 7, 3, '#b39ca5') }, null, { range: { min, max, step: (max - min) / 200, value, set } })
      words(id + '-auto', name, x0 + iw - aw, yy, aw, B, text, flip, { on, pressed: on }); yy += rh
    }
    slider('tide', 'Tide', () => sea.tide, -4, 4, v => act.tide(v), ui.autoTide, act.autoTide, (x, y, w) => { px(x, y, w, 3, TEAL); px(x + w / 2, y, w / 2, 3, '#34608e') })
    slider('time', 'Time of day', () => clock.t, 0, DAY - 1, v => act.time(v), ui.autoDay, act.autoDay, (x, y, w) => [['#f2a24c', 0], ['#cf604e', .2], ['#32496e', .32], ['#c19da5', .66], ['#9eb6bc', .76], ['#f5d6a1', .95]].forEach(([c, k]) => px(x + w * k, y, w * (1 - k), 3, c)))
    slider('sound', 'Volume', () => ui.sound ? ui.volume : 0, 0, 1, v => act.volume(v), ui.sound, act.sound, (x, y, w) => { px(x, y, w, 3, EDGE); px(x, y, w * (ui.sound ? ui.volume : 0), 3, AMBER) }, 'Sound', ui.sound ? 'ON' : 'OFF')
    const tw = Math.floor((iw - 4) / 3), half = Math.floor((iw - 2) / 2)
    words('free', 'Free build: unlock everything', x0, yy, tw, B, tw > 100 ? 'FREE BUILD' : 'FREE', act.free, { on: stock.free, pressed: stock.free })
    words('reset', 'Start this beach again', x0 + tw + 2, yy, tw, B, ui.asked > performance.now() ? 'SURE...' : 'NEW SAND', act.reset)
    words('help', 'How to play', x0 + 2 * (tw + 2), yy, tw, B, 'HELP', act.help); yy += rh
    words('privacy', 'Privacy policy', x0, yy, half, B, 'PRIVACY', () => act.page('privacy.html')); words('terms', 'Terms and conditions', x0 + half + 2, yy, half, B, 'TERMS', () => act.page('terms.html'))
    add('close', 'Close menu', x + pw - B - 2, y - Math.max(0, B - 20), B, Math.max(20, B), q => sign('close', x + pw - 12, y + 11), act.menu)
    return { w, menu: { x, y, w: pw, h: ph } }
  }
  // Playing
  const n = TOOLS.length, one = n * step - gap + 4 * step + 14 <= safe.r - safe.l, row = one ? n : 5, rows = Math.ceil(n / row), tx = Math.round(one ? Math.max(safe.l, Math.min(W / 2 - (n * step) / 2, safe.r - (n + 4) * step - 12)) : W / 2 - (5 * step - gap) / 2), ty = safe.b - rows * step + gap
  TOOLS.forEach((t, i) => { const ok = has(t.need), on = pick.tool === i; square('tool-' + t.k, `${t.name.toLowerCase()}${ok ? '' : `, unlocks at ${t.need} finds`}`, tx + i % row * step, ty + Math.floor(i / row) * step, (x, y) => { pic(t.k, !ok)(x, y); if (!ok) { sign('lock', x, y - 2); big(t.need, x + 1, y + 4, LABEL, 1) } else if (!ui.touch) big((i + 1) % 10, x - (B >> 1) + 3, y - (B >> 1) + 4, on ? AMBER : LABEL) }, () => act.tool(i), { on, pressed: on, off: !ok }) })
  const sx = one ? safe.r - 4 * step + gap : W / 2 - (4 * step - gap) / 2, decor = TOOLS[pick.tool].k === 'decor', per = Math.min(DECOR.length, Math.floor((safe.r - safe.l + gap) / step)), dr = decor ? Math.ceil(DECOR.length / per) : 0
  const sy = one ? ty : ty - (dr + 1) * step - 3
  square('smaller', 'Smaller', sx, sy, (x, y) => px(x - 3, y - 1, 7, 2, CREAM), () => act.size(-1)); square('bigger', 'Bigger', sx + step, sy, (x, y) => { px(x - 3, y - 1, 7, 2, CREAM); px(x - 1, y - 3, 2, 7, CREAM) }, () => act.size(1))
  add('', '', sx + 2 * step, sy, B, B, q => { const r = 2 + pick.size * 1.7, x = q.x + B / 2, y = q.y + B / 2; for (let i = -r; i <= r; i++) { const h = Math.sqrt(r * r + r * .6 - i * i); px(x + i, y - h, 1, h * 2, INK); px(x + i, y - h + 1, 1, h * 2 - 2, '#efcf98') } })
  square('undo', 'Undo', sx + 3 * step, sy, (x, y) => sign('undo', x, y, canUndo() ? CREAM : EDGE), act.undo, { off: !canUndo() })
  if (decor) DECOR.forEach((k, i) => {
    const d = KINDS[k], found = FINDS.includes(k), left = found && !stock.free ? stock.n[k] ?? 0 : 0, ok = found ? stock.free || left > 0 : has(d.free), on = pick.decor === k, cols = i < per * Math.floor(DECOR.length / per) ? per : DECOR.length % per
    square('decor-' + k, `${d.name.toLowerCase()}${found && !stock.free ? `, ${left} left` : ok ? '' : `, unlocks at ${d.free} finds`}`, W / 2 - (cols * step - gap) / 2 + i % per * step, ty - (dr - Math.floor(i / per)) * step - 3, (x, y) => { pic(k, !ok)(x, y); if (found && !stock.free) big(left, x + (B >> 1) - 3, y + (B >> 1) - 9, left ? CREAM : LABEL, 2); else if (!ok) { sign('lock', x, y - 2); big(d.free, x + 1, y + 4, LABEL, 1) } }, () => act.decor(k), { on, pressed: on, off: !ok && !found })
  })
  let rx = safe.r - B; square('menu', 'Menu', rx, safe.t, (x, y) => sign('menu', x, y), act.menu); rx -= step; square('photo', 'Photo mode', rx, safe.t, (x, y) => sign('photo', x, y), act.photo)
  if (ui.touch) { rx -= step; square('tilt', 'Tilt the camera', rx, safe.t, (x, y) => sign('tilt', x, y), act.tilt) }
  return { w, play: { top: Math.min(sy, ty - dr * step) - 4, mid: one ? tx + (n * step) / 2 : W / 2, cx: tx + pick.tool % row * step + B / 2, ty: ty - dr * step - (dr ? 3 : 0) - (one ? 0 : step + 3) } }
}

function sync() { // match the real controls to the drawn ones
  const seen = new Set()
  for (const q of widgets.w) {
    if (!q.id) continue; seen.add(q.id); let n = nodes.get(q.id)
    if (!n) {
      n = document.createElement(q.range ? 'input' : 'button'); if (q.range) { n.type = 'range'; n.oninput = () => { n.q.range.set(+n.value); dirty = true } } else { n.type = 'button'; n.onclick = () => { n.q.tap?.(); dirty = true } }
      n.onpointerdown = () => { n.down = true; dirty = true }; n.onpointerup = n.onpointerleave = n.onpointercancel = () => { if (n.down) { n.down = false; dirty = true } }
      nodes.set(q.id, n); layer.append(n)
    }
    n.q = q; q.node = n; n.setAttribute('aria-label', q.label); n.title = ui.touch ? '' : q.label; Object.assign(n.style, { left: q.x * scale + 'px', top: q.y * scale + 'px', width: q.w * scale + 'px', height: q.h * scale + 'px' })
    if (q.pressed !== undefined) n.setAttribute('aria-pressed', !!q.pressed); if (!q.range) n.setAttribute('aria-disabled', !!q.off)
    if (q.range) { const r = q.range; n.min = r.min; n.max = r.max; n.step = r.step; if (!n.down) n.value = r.value() }
  }
  for (const [k, n] of nodes) if (!seen.has(k)) { n.remove(); nodes.delete(k) }
}

const HELP = touch => touch ? ['ONE FINGER USES THE TOOL', 'TWO FINGERS MOVE, PINCH TO ZOOM', 'TWIST TO TURN'] : ['LEFT DRAG USES THE TOOL', 'RIGHT DRAG LOOKS, WHEEL ZOOMS', 'WASD MOVES, Q AND E TURN']
export function draw() {
  const now = performance.now(); if (toasts.some(t => t.until < now)) { toasts = toasts.filter(t => t.until >= now); dirty = true }
  if (named && now > named) { named = 0; dirty = true } if (ui.hint && now > ui.hint) { ui.hint = 0; dirty = true } if (ui.menu && (ui.autoDay || ui.autoTide)) dirty = true
  if (!dirty) return; dirty = false
  pen(g); widgets = build(); sync(); g.clearRect(0, 0, W, H)
  const { title: T, menu: M, play: P } = widgets
  if (T) ['PIXEL', 'TIDE'].forEach((s, i) => big(s, T.x, T.y + i * (T.k * 8 + 2), CREAM, T.align, T.k))
  if (M) { px(0, 0, W, H, 'rgba(17,15,28,.45)'); panel(M.x, M.y, M.w, M.h); big('BEACHES', M.x + 8, M.y + 8, AMBER) }
  for (const q of widgets.w) q.draw(q, q.node?.down)
  if (P) {
    const n = nextUp(), a = `${ui.total}`, w = 34 + wide(a), top = safe.t; panel(safe.l, top, Math.max(w, n && !stock.free ? wide(n.name) + 34 : 0), n && !stock.free ? 38 : 24); g.drawImage(icons.shell, safe.l + 4, top + 2, 20, 20); big(a, safe.l + 27, top + 9)
    if (n && !stock.free) { const prev = LADDER.filter(l => l.need <= ui.total).at(-1)?.need ?? 0, bw = Math.max(w, wide(n.name) + 34) - 12; sign('lock', safe.l + 11, top + 27, AMBER); big(n.name, safe.l + 20, top + 23, LABEL); px(safe.l + 6, top + 33, bw, 1, INK); px(safe.l + 6, top + 33, bw * (ui.total - prev) / (n.need - prev), 1, AMBER) }
    const label = named && TOOLS[pick.tool]; if (label) { const s = label.k === 'decor' ? KINDS[pick.decor].name : label.name, x = clamp(P.cx - wide(s) / 2, safe.l, safe.r - wide(s)); px(x - 4, P.ty - 15, wide(s) + 8, 12, INK); big(s, x, P.ty - 13, AMBER, 0, 1, false) }
    if (ui.hint) { const l = HELP(ui.touch), w = Math.max(...l.map(s => wide(s))) + 18, h = l.length * 12 + 12, x = Math.round(W / 2 - w / 2), y = Math.round(H * (W < H ? .2 : .24)); panel(x, y, w, h); l.forEach((s, i) => big(s, W / 2, y + 9 + i * 12, i ? CREAM : AMBER, 1)) }
  }
  let ty = safe.t + (W < 500 ? B + 24 : 6); for (const t of toasts) for (const s of lines(t.s, Math.floor((W - 40) / 6))) { px(W / 2 - wide(s) / 2 - 6, ty - 3, wide(s) + 12, 13, INK); big(s, W / 2, ty, t.colour, 1, 1, false); ty += 15 }
}
