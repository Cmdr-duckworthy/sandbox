// Sand and water on one grid. Water is shallow-water flow through cell faces; sand slumps to a slope that depends on how damp and how packed it is.
import { N, HALF, clamp, BEACHES } from './beaches.js'
export const DT = 1 / 30, SIZE = N * N
const G = 22, DRY = .004, STEEP = 24, LOOSE = .62 // STEEP: drop per cell that fully packed sand can hold; LOOSE: the same for dry loose sand
const F = () => new Float32Array(SIZE)
export const sand = F(), water = F(), wet = F(), pack = F(), foam = F(), base = F(), gate = F(), agit = F(), vx = F(), vz = F() // gate: extra height only water feels; agit: how hard water is working on the sand
export const cren = new Uint8Array(SIZE) // cells raised into battlements
const qx = F(), qz = F(), out = F()
export const sea = { t: 0, tide: 0, swell: 1.25 }
export const falls = [] // where sand came down this step, for dust and sound
let rim = [], source = [], beach

export const idx = (x, z) => clamp(Math.round(z + HALF), 0, N - 1) * N + clamp(Math.round(x + HALF), 0, N - 1)
export function sample(a, x, z) { // smooth reading between cells
  x = clamp(x + HALF, 0, N - 1.001); z = clamp(z + HALF, 0, N - 1.001); const X = x | 0, Z = z | 0, u = x - X, v = z - Z, i = Z * N + X
  return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + N] * (1 - u) + a[i + N + 1] * u) * v
}
export const surface = (x, z) => sample(sand, x, z) + sample(water, x, z)
// The open sea: four trains of waves at different speeds and angles. Each swells and dies away along the shore to rhythms that never line up again, so there are lulls, crossed waves and sudden big sets.
// Each train: steps of phase per cell towards the shore and along it, speed, height, then the two rhythms. ground.js builds the same sum in GLSL
export const TRAINS = [[.058, .009, .83, 1.7, .173, .071], [.083, -.021, 1.21, 1.35, .239, .113], [.117, .034, 1.67, 1, .311, .197], [.041, -.006, .57, 1.9, .127, .049]]
export const REST = .87 // the average of it all, taken off so the tide stays where it is set
const phase = (n, x, t) => x * TRAINS[n][1] - t * TRAINS[n][2] + n * 2.4 + Math.sin(x * .023 + t * .19 + n) * .9
const surge = (n, x, t) => { const T = TRAINS[n], e = .42 + .95 * Math.sin(t * T[4] + x * .011 + n * 1.9) * Math.sin(t * T[5] - x * .017 + n * 4.1); return e > 0 ? e * T[3] : 0 }
const crest = a => { a = .5 + .5 * Math.sin(a); return a * a * a }
export const wave = (x, z, t) => { let h = -REST; for (let n = 0; n < TRAINS.length; n++) h += surge(n, x, t) * crest(z * TRAINS[n][0] + phase(n, x, t)); return h * sea.swell }
const cols = new Float32Array(N * TRAINS.length * 2) // phase and surge for each column, worked out once a step

export function load(b) { // a fresh beach
  beach = b; rim = []; source = []; for (const a of [water, foam, gate, agit, vx, vz, qx, qz]) a.fill(0); cren.fill(0); falls.length = 0
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
    const h = sand[i] = base[i] = b.height(k - HALF, j - HALF), e = Math.min(k, j, N - 1 - k, N - 1 - j)
    water[i] = Math.max(0, (b.fill?.(k - HALF, j - HALF) ?? sea.tide) - h)
    if (e < 12 && h < -3) rim.push(i, (1 - e / 12) ** 2 * clamp((-3 - h) / 3, 0, 1))
    if (b.river && j > N - 4 && Math.abs(k - HALF) < 60 && h < 5.9) source.push(i)
    pack[i] = 0; wet[i] = h < sea.tide ? 1 : damp(h)
  }
}
const damp = h => clamp(.62 - (h - sea.tide) * .075, .06, .62) // sand near the waterline stays damp
export const hold = i => { const w = wet[i], d = (w < .2 ? 0 : w < .45 ? w * 4 - .8 : w > .85 ? (1 - w) * 6.67 : 1) * .42; return pack[i] > d ? pack[i] : d }

// Only the stretch of each row that has water in it, or next to it, is worked on. from and to hold that stretch.
const from = new Int16Array(N).fill(0), to = new Int16Array(N).fill(-1), lo = new Int16Array(N), hi = new Int16Array(N)
function extent() {
  for (let j = 0; j < N; j++) {
    const s = j * N; let a = 0, b = N - 1
    while (a < N && water[s + a] <= 0) a++
    if (a < N) while (water[s + b] <= 0) b--; else b = -1
    lo[j] = a; hi[j] = b
  }
  for (let j = 0; j < N; j++) {
    const s = j * N, p = j ? j - 1 : j, n = j < N - 1 ? j + 1 : j, b = Math.min(N - 1, Math.max(hi[p], hi[j], hi[n]) + 1); let a = Math.max(0, Math.min(lo[p], lo[j], lo[n]) - 1); if (!b) a = 0
    for (let x = from[j]; x <= to[j]; x++) if (b < 1 || x < a || x > b) { const i = s + x; qx[i] = qz[i] = vx[i] = vz[i] = agit[i] = foam[i] = 0 }
    from[j] = b < 1 ? 0 : a; to[j] = b < 1 ? -1 : b
  }
}

function flow() {
  const k = G * DT
  for (let j = 0; j < N; j++) for (let x = from[j], i = j * N + x; x <= to[j]; x++, i++) {
    const wi = water[i], bi = sand[i] + gate[i], h = bi + wi
    for (let s = 0; s < 2; s++) {
      const q = s ? qz : qx; if (s ? j === N - 1 : x === N - 1) { q[i] = 0; continue }
      const n = i + (s ? N : 1), wn = water[n]
      if (wi < DRY && wn < DRY) { q[i] = 0; continue }
      const bn = sand[n] + gate[n], hn = bn + wn, deep = (h > hn ? h : hn) - (bi > bn ? bi : bn)
      if (deep < DRY) { q[i] = 0; continue }
      let f = q[i] * .998 + k * deep * (h - hn)
      f /= 1 + .02 * (f < 0 ? -f : f) / (deep * deep + .02) // friction bites in thin water
      const top = deep * 13; q[i] = f > top ? top : f < -top ? -top : f
    }
  }
  for (let j = 0; j < N; j++) for (let x = from[j], i = j * N + x; x <= to[j]; x++, i++) { // never pour out more than a cell holds
    if (water[i] <= 0) { out[i] = 0; continue }
    const r = qx[i], d = qz[i], l = x ? qx[i - 1] : 0, u = j ? qz[i - N] : 0
    const o = ((r > 0 ? r : 0) + (d > 0 ? d : 0) - (l < 0 ? l : 0) - (u < 0 ? u : 0)) * DT
    out[i] = o > water[i] ? water[i] / o : 1
  }
  for (let j = 0; j < N; j++) for (let x = from[j], i = j * N + x; x <= to[j]; x++, i++) {
    const r = qx[i], d = qz[i]
    if (r) qx[i] = r * (r > 0 ? out[i] : out[i + 1])
    if (d) qz[i] = d * (d > 0 ? out[i] : out[i + N])
  }
}

let turn = 0
function soak() { // move the water, carry loose sand with it, wet the ground, make foam
  for (let j = turn & 3; j < N; j += 4) for (let x = 0, i = j * N; x < N; x++, i++) if (water[i] <= 0) { const a = damp(sand[i]), k = wet[i]; wet[i] = k + (a - k) * (k > a ? .0044 : .016) }
  for (let j = 0; j < N; j++) for (let x = from[j], i = j * N + x; x <= to[j]; x++, i++) {
    const l = x ? qx[i - 1] : 0, u = j ? qz[i - N] : 0, r = qx[i], d = qz[i]
    let w = water[i]
    if (w <= 0 && !l && !u && !r && !d) { agit[i] = agit[i] < .01 ? 0 : agit[i] * .9; foam[i] = foam[i] < .01 ? 0 : foam[i] * .9; vx[i] = vz[i] = 0; continue }
    const was = w; w += (l + u - r - d) * DT
    if (w < .1) w -= .009 * DT + w * .02 // a thin film drains into the sand
    if (w < DRY) w = 0
    water[i] = w
    const m = 2 * (w > .12 ? w : .12), sx = vx[i] = (l + r) / m, sz = vz[i] = (u + d) / m, v = Math.sqrt(sx * sx + sz * sz)
    if (w > .02) wet[i] = Math.min(1, wet[i] + .2)
    const a = agit[i] += (Math.min(1, v * .3 * Math.min(1, w * 2.5)) - agit[i]) * .2
    const churn = w > 3 ? 0 : (v > 2.6 ? (v - 2.6) * .05 : 0) + (w - was > .03 ? (w - was - .03) * 2.2 : 0)
    foam[i] = Math.min(1, foam[i] * .965 + (w > .02 ? churn : 0))
    if (a > .2) pack[i] = Math.max(0, pack[i] - a * DT * .06)
    if (w > .1) { const e = base[i] - sand[i]; sand[i] += e * a * (1 - pack[i]) * DT * (e < 0 ? .25 : .012) } // waves wash heaps away, and fill holes far more slowly
  }
  for (let j = 0; j < N - 1; j++) for (let x = from[j], i = j * N + x; x <= to[j]; x++, i++) for (let s = 0; s < 2; s++) { // grains roll along the bed
    const q = s ? qz[i] : qx[i]; if (q < .05 && q > -.05 || water[i] > 6) continue
    const n = i + (s ? N : 1), a = q > 0 ? i : n, b = q > 0 ? n : i, v = (q > 0 ? q : -q) / Math.max(.15, water[a]); if (v < 1) continue
    const m = Math.min(.04, (v - 1) * .004 * Math.min(1, water[a] * 2) * (1 - .92 * pack[a])); sand[a] -= m; sand[b] += m
  }
}

const DIRS = [[1, 1], [N + 1, 1.41], [N, 1], [N - 1, 1.41]]
function pair(i, n, len) { // two neighbours too steep for loose sand
  const up = sand[i] > sand[n], hi = up ? i : n, lo = up ? n : i, a = sand[hi] - sand[lo], w = water[lo]
  if (w > .05) { // water at the foot soaks in and washes the wall loose
    wet[hi] += (.93 - wet[hi]) * .02; if (agit[lo] > .1) pack[hi] = Math.max(0, pack[hi] - agit[lo] * DT * .7)
  }
  const h = hold(hi), lim = (LOOSE + STEEP * h * h) * len; if (a <= lim) return
  const m = Math.min(.6, (a - lim) * .3)
  sand[hi] -= m; sand[lo] += m; pack[hi] = Math.max(0, pack[hi] - m * .25); pack[lo] = Math.max(0, pack[lo] - m * .5); if (m > .05) cren[hi] = 0
  wet[lo] += (wet[hi] - wet[lo]) * Math.min(1, m)
  if (m > .3 && falls.length < 24) falls.push(hi)
}
function slump() { // two of the four directions each step, sweeping one way and then the other
  for (let s = turn & 1; s < 4; s += 2) {
    const [o, len] = DIRS[s], L = LOOSE * len, a = o === N - 1 ? 1 : 0, b = o === 1 || o === N + 1 ? N - 1 : N, J = o === 1 ? N : N - 1
    for (let r = 0; r < J; r++) { const j = turn & 2 ? J - 1 - r : r; for (let i = j * N + a, e = j * N + b; i < e; i++) { const d = sand[i] - sand[i + o]; if (d > L || d < -L) pair(i, i + o, len) } }
  }
}

export function step() {
  sea.t += DT; falls.length = 0; turn++
  if (rim.length) for (let x = 0, c = 0; x < N; x++) for (let n = 0; n < TRAINS.length; n++) { cols[c++] = phase(n, x - HALF, sea.t); cols[c++] = surge(n, x - HALF, sea.t) }
  for (let r = 0; r < rim.length; r += 2) { // the open sea: waves come in and echoes fade out
    const i = rim[r], z = (i / N | 0) - HALF; let H = -REST
    for (let n = 0, c = i % N * TRAINS.length * 2; n < TRAINS.length; n++, c += 2) if (cols[c + 1]) H += cols[c + 1] * crest(z * TRAINS[n][0] + cols[c])
    water[i] = Math.max(0, water[i] + (sea.tide + H * sea.swell - sand[i] - water[i]) * rim[r + 1])
  }
  for (const i of source) water[i] = Math.max(water[i], 1.7)
  extent(); flow(); soak(); slump()
}
