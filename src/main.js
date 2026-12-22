import { render, resize, setClock, clock, aimSun, skyTime, warm, W, H, canvas, DAY } from './render.js'
import { sky as clouds } from './clouds.js'
import { BEACHES, N, HALF } from './beaches.js'
import * as sim from './sim.js'
import * as ground from './ground.js'
import * as props from './props.js'
import * as tools from './tools.js'
import { view, now, place, turn } from './camera.js'
import { connect, stepInput, pointer } from './input.js'
import { burst, stepGrains } from './grains.js'
import { ui, act, fit, draw as drawUi, refresh, toast, nameTool, unlockedAt, has } from './ui.js'
import { AMBER, TEAL } from './font.js'
import * as store from './save.js'
import * as sfx from './audio.js'

const { TOOLS, RADII, pick, stock } = tools, TICK = 1 / sim.RATE, TITLE = { x: 0, z: 34, yaw: .5, pitch: .2, dist: 104 }
const saved = store.readGame() ?? {}
let t = 0, left = 0, level = matchMedia('(pointer:coarse)').matches ? 1 : 0, saveIn = 10, warned = false, auto = true, dayT = saved.day ?? 0, phase = saved.phase ?? 0
Object.assign(ui, { total: saved.total ?? 0, sound: saved.sound ?? true, volume: saved.volume ?? 1, autoTide: saved.autoTide ?? true, autoDay: saved.autoDay ?? true, beach: BEACHES[saved.beach] ? saved.beach : 0, returning: !!saved.total || !!saved.beach || !!saved.played, touch: pointer.touch })
stock.n = saved.stock ?? { shell: 2, star: 1 }; stock.free = saved.free ?? false; sim.sea.tide = saved.tide ?? 0; sim.sea.t = Math.random() * 900; sfx.volume(ui.volume, !ui.sound)

function save() {
  const ok = store.writeBeach(BEACHES[ui.beach].name) && store.writeGame({ total: ui.total, sound: ui.sound, volume: ui.volume, autoTide: ui.autoTide, autoDay: ui.autoDay, beach: ui.beach, stock: stock.n, free: stock.free, tide: sim.sea.tide, day: dayT, phase, seed: saved.seed, played: ui.mode !== 'title' || ui.returning })
  saveIn = 12; if (!ok && !warned) { warned = true; toast('THIS BROWSER WILL NOT KEEP YOUR BEACH') }
}
function open(i, fresh = false) { // go to a beach, as it was left or as new
  const b = BEACHES[i]; ui.beach = i; tools.forget(); Object.assign(props.world, { placed: [], hidden: [], loose: [], taken: [] }); sim.load(b); ground.setBeach(b); props.plant(b)
  if (fresh) { store.eraseBeach(b.name); saved.seed = (saved.seed ?? 0) + 1 }
  if (fresh || !store.readBeach(b.name)) { sim.load(b); props.bury(b, i * 100 + (saved.seed ?? 0)); if (i === 0 && !fresh) tools.starter(b) }
  props.gatesChanged(); ground.upload(); ground.upload(); refresh()
}

Object.assign(tools.events, {
  refuse(s) { toast(s); sfx.no() }, changed: refresh,
  found(k) {
    ui.total++; stock.n[k] = (stock.n[k] ?? 0) + 1; sfx.find(); toast(`FOUND ${props.KINDS[k].name}`, TEAL)
    if (!stock.free) for (const u of unlockedAt(ui.total)) { toast(`UNLOCKED ${u.name}`, AMBER); sfx.unlock() }
    if (!props.world.hidden.length) { const n = saved.seed = (saved.seed ?? 0) + 1; props.bury(BEACHES[ui.beach], n * 7 + ui.beach * 100); toast('THE SEA HAS HIDDEN MORE') } // never runs dry
  },
})
const locked = need => has(need) ? false : (toast(`FIND ${need - ui.total} MORE TO UNLOCK`), sfx.no(), true)
Object.assign(act, {
  play() { sfx.start(); sfx.pop(420); ui.mode = 'play'; Object.assign(view, { x: 0, z: 26, yaw: .35, pitch: .52, dist: W < H ? 150 : 118 }); if (!ui.returning) ui.hint = performance.now() + 12000; nameTool(); canvas.parentElement.focus() },
  sound() { ui.sound = !ui.sound; ui.volume ||= .5; sfx.start(); sfx.volume(ui.volume, !ui.sound); sfx.click() },
  volume(v) { ui.volume = v; ui.sound = v > 0; sfx.volume(v, !ui.sound); sfx.tick() },
  menu() { ui.menu = !ui.menu; ui.asked = 0; sfx.click() },
  photo() { ui.mode = ui.mode === 'photo' ? 'play' : 'photo'; ui.menu = false; pointer.looking = ui.mode === 'photo'; sfx.click() },
  save: savePhoto,
  tilt() { const p = view.pitch; view.pitch = p > 1.1 ? .16 : p > .65 ? 1.35 : p > .35 ? .85 : .52; sfx.click() },
  tool(i) { if (locked(TOOLS[i].need)) return; pick.tool = i === pick.tool ? tools.HAND : i; sfx.click(); nameTool() }, // the tool already in hand is put away
  decor(k) { const d = props.KINDS[k]; if (d.free && locked(d.free)) return; pick.decor = k; sfx.click(); nameTool() },
  size(d) { pick.size = Math.max(0, Math.min(RADII.length - 1, pick.size + d)); sfx.click(); refresh() },
  undo() { if (!tools.undo()) sfx.no() },
  beach(i) { if (locked(BEACHES[i].need) || i === ui.beach) return; save(); open(i); ui.menu = false; sfx.unlock(); toast(BEACHES[i].name, AMBER); save() },
  tide(v) { sim.sea.tide = v; ui.autoTide = false }, autoTide() { ui.autoTide = !ui.autoTide; phase = Math.asin(Math.max(-1, Math.min(1, sim.sea.tide / 2.6))) },
  time(v) { dayT = v; ui.autoDay = false }, autoDay() { ui.autoDay = !ui.autoDay },
  free() { stock.free = !stock.free; if (!stock.free && !has(TOOLS[pick.tool].need)) pick.tool = 0; sfx.click() },
  reset() { if (ui.asked < performance.now()) { ui.asked = performance.now() + 4000; toast('PRESS AGAIN TO CLEAR THIS BEACH'); return } ui.asked = 0; open(ui.beach, true); ui.menu = false; save(); toast('A CLEAN BEACH') },
  help() { ui.menu = false; ui.hint = performance.now() + 9000 },
  page(u) { save(); location.href = u },
})
async function savePhoto() { // enlarged in whole steps, so the pixels stay sharp
  render(level); const c = document.createElement('canvas'), g = c.getContext('2d'), K = 3; c.width = W * K; c.height = H * K; g.imageSmoothingEnabled = false; g.drawImage(canvas, 0, 0, c.width, c.height); sfx.shutter()
  const blob = await new Promise(r => c.toBlob(r, 'image/png')), file = new File([blob], `pixel-tide-${Date.now()}.png`, { type: 'image/png' })
  if (ui.touch && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {}) // on a phone this is the way into the photo library
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); toast('PHOTO SAVED')
}
connect(() => ui.mode !== 'title' && !ui.menu, e => { // returns true when the key has been used
  const n = e.code.startsWith('Digit') ? +e.code[5] : 0
  if (e.code === 'Escape' && ui.mode !== 'title') { ui.mode === 'photo' ? act.photo() : act.menu(); refresh(); return true }
  if (ui.mode !== 'play' || ui.menu) return false
  if (e.code === 'KeyZ') act.undo(); else if (e.metaKey || e.ctrlKey) return false
  else if (e.code === 'Digit0') act.tool(tools.HAND); else if (n && TOOLS[n - 1]) act.tool(n - 1); else if (e.code === 'BracketLeft') act.size(-1); else if (e.code === 'BracketRight') act.size(1)
  else if (e.code === 'KeyR') { pick.turn += Math.PI / 8 } else if (e.code === 'KeyP') act.photo(); else if (e.code === 'KeyM') act.menu(); else return false
  refresh(); return true
})

export function step(dt) { // everything that moves, once per frame
  t += dt; skyTime.value = t; clouds.drift += dt * 9; ground.u.drift.value = t * .012
  if (ui.autoTide) { phase += dt * Math.PI * 2 / 260; sim.sea.tide += (Math.sin(phase) * 2.6 - sim.sea.tide) * Math.min(1, dt * .5) }
  if (ui.autoDay) dayT = (dayT + dt) % DAY; setClock(dayT)
  left = Math.min(left + dt, TICK * 2.5)
  while (left >= TICK) { left -= TICK; sim.step(); ground.upload(); if (sim.falls.length > 3) sfx.slide(); for (let i = 0; i < sim.falls.length; i += 5) { const c = sim.falls[i]; burst(c % N - HALF, sim.sand[c] + .5, (c / N | 0) - HALF, 1, 0xefcf98, 3) }
    if (sim.breaks.length > 5) sfx.crash(Math.max(.2, 1 - now.dist / 400)); for (const c of sim.breaks) burst(c % N - HALF, sim.sand[c] + sim.water[c] + .5, (c / N | 0) - HALF, 2, 0xf4f7f5, 9) }
  if (ui.mode === 'title') { Object.assign(view, TITLE, { yaw: .5 + Math.sin(t * .06) * .5 }); if (W < H) view.dist = 150 }
  const p = stepInput(dt); if (ui.touch !== pointer.touch) { ui.touch = pointer.touch; refresh() }
  ground.between(left / TICK)
  place(dt); tools.preview(ui.mode === 'play' && !ui.menu ? p : null, t, now.dist); props.animate(dt, t); props.washUp(dt); stepGrains(dt)
  sfx.sea(Math.max(0, Math.min(1, (sim.wave(now.x, -50, sim.sea.t) + .3) / 3)), Math.max(.15, 1 - Math.max(0, now.z + 40) / 260 - now.dist / 900)); if (clock.dark < .4 && Math.random() < dt * .03) sfx.gull()
  if (ui.mode !== 'title' && (saveIn -= dt) < 0) save()
}
export function draw() { const half = now.dist < 45 ? 60 : now.dist < 130 ? 130 : 240; aimSun({ x: now.x * (half < 240), y: 6, z: now.z * (half < 240) }, half); render(level); drawUi() }

const holder = canvas.parentElement
const refit = () => { const { width, height } = holder.getBoundingClientRect(); if (!width || !height) return; resize(width, height); fit(width) }
open(ui.beach); setClock(dayT); refit(); Object.assign(view, TITLE); Object.assign(now, TITLE); new ResizeObserver(refit).observe(holder); warm()
document.addEventListener('visibilitychange', () => { if (document.hidden) { tools.end(); if (ui.mode !== 'title') save(); sfx.pause() } else sfx.resume() }); addEventListener('pagehide', () => { if (ui.mode !== 'title') save() })
addEventListener('pointerdown', () => sfx.start(), { capture: true })

let last = 0, slow = 0, frames = 0
function frame(ms) {
  if (auto) requestAnimationFrame(frame); const dt = Math.min(.1, (ms - last) / 1000); last = ms
  if (!auto) return
  step(dt); draw(); frames++; slow += dt
  if (frames === 90) { if (slow / 90 > 1 / 42 && level < 3) level++; frames = slow = 0 } // slow machines get simpler clouds and shadows
}
requestAnimationFrame(ms => { last = ms; frame(ms) })
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) window.game = { step, draw, ui, act, view, now, sim, tools, props, pick, stock, open, pointer, set auto(v) { auto = v }, set day(v) { dayT = v }, set level(v) { level = v }, get level() { return level } } // for shots.mjs
