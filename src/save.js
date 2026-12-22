// Autosave. Sand is stored as whole numbers, four bytes a cell, so all four beaches fit in the browser's small store.
import * as sim from './sim.js'
import { world } from './props.js'
const KEY = 'pixel-tide', SCALE = 512
const read = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }
export const readGame = () => read(KEY)
export function writeGame(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return true } catch { return false } }
export function writeBeach(name) {
  const b = new Uint8Array(sim.SIZE * 4)
  for (let i = 0, j = 0; i < sim.SIZE; i++, j += 4) { const h = Math.round((sim.sand[i] + 40) * SCALE); b[j] = h & 255; b[j + 1] = h >> 8; b[j + 2] = Math.min(255, sim.water[i] * 20); b[j + 3] = Math.round(sim.wet[i] * 15) << 4 | Math.round(sim.pack[i] * 7) << 1 | sim.cren[i] }
  let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
  const slim = l => l.map(({ k, x, z, y, r, open }) => ({ k, x: +x.toFixed(2), z: +z.toFixed(2), y: y && +y.toFixed(2), r: +r.toFixed(2), open }))
  try { localStorage.setItem(`${KEY}-${name}`, JSON.stringify({ sand: btoa(s), placed: slim(world.placed), hidden: slim(world.hidden), loose: slim(world.loose) })); return true } catch { return false }
}
export function readBeach(name) { // false if there is nothing usable to load
  const o = read(`${KEY}-${name}`); let s; try { s = atob(o.sand) } catch { return false }
  if (s.length !== sim.SIZE * 4 || ![o.placed, o.hidden, o.loose].every(Array.isArray)) return false
  for (let i = 0, j = 0; i < sim.SIZE; i++, j += 4) { const m = s.charCodeAt(j + 3); sim.sand[i] = (s.charCodeAt(j) | s.charCodeAt(j + 1) << 8) / SCALE - 40; sim.water[i] = s.charCodeAt(j + 2) / 20; sim.wet[i] = (m >> 4) / 15; sim.pack[i] = (m >> 1 & 7) / 7; sim.cren[i] = m & 1 }
  Object.assign(world, { placed: o.placed, hidden: o.hidden, loose: o.loose, taken: [] }); return true
}
export const eraseBeach = name => { try { localStorage.removeItem(`${KEY}-${name}`) } catch {} }
