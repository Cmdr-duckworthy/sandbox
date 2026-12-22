// The shape of each beach before anyone digs. fill: where water stands at first, if not at sea level.
// Heights are in cells, the mean sea is 0, and the open sea lies towards -z.
export const N = 320, HALF = N / 2 - .5 // cells along one side of the sandbox, and how far its outermost cells are from the middle
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }
const mix = (a, b, k) => a + (b - a) * k
export const hash = (x, z, s = 0) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s + 1, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
export function noise(x, z, s = 0) {
  const X = Math.floor(x), Z = Math.floor(z); let u = x - X, v = z - Z; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v)
  return mix(mix(hash(X, Z, s), hash(X + 1, Z, s), u), mix(hash(X, Z + 1, s), hash(X + 1, Z + 1, s), u), v)
}
export const fbm = (x, z, s) => noise(x, z, s) * .53 + noise(x * 2.03, z * 2.03, s + 1) * .27 + noise(x * 4.1, z * 4.1, s + 2) * .13 + noise(x * 8.3, z * 8.3, s + 3) * .07

const profile = d => d < 0 ? Math.max(-34, d * .09 - Math.max(0, -d - 130) * .05) : 9.5 * (1 - Math.exp(-d * .0125)) // d: how far inland
function inland(x, z, d) { // dunes, then autumn hills and violet headlands far away
  const r = Math.hypot(x, z), dunes = ss(95, 230, d) * (fbm(x / 60, z / 60, 3) * 26 - 3), hills = ss(230, 700, d) * fbm(x / 260, z / 260, 9) * 150
  const head = ss(520, 1100, Math.abs(x)) * ss(-360, 60, d) * ss(.34, .7, fbm(x / 420, z / 420, 21)) * 430
  return dunes + hills + head * ss(300, 700, r)
}
const lumps = (x, z) => (fbm(x / 34, z / 34, 5) - .5) * 1.5
const coast = x => -52 + (noise(x / 95, 4.5, 7) - .5) * 34 + Math.sin(x / 150) * 12
function mainland(x, z, shift = 0) { const d = z - coast(x) - shift; return profile(d) + lumps(x, z) * ss(-20, 40, d) + inland(x, z, d) }

const RIVER = -99
const rx = z => Math.sin(z / 46) * 15 // the river's course
function channels(x, z) { // 0 to 1: how deep in a channel. One river above, three mouths below
  const w = 9 + Math.max(0, 40 - z) * .03, one = 1 - Math.abs(x - rx(z)) / w, k = ss(45, -45, z)
  return Math.max(z > -8 ? one : 0, z < 48 ? 1 - Math.abs(x - rx(z) - k * 66) / w : 0, z < 48 ? 1 - Math.abs(x - rx(z) + k * 74) / w : 0, one * ss(-70, -8, z))
}
const riverBed = z => mix(-1.6, 5.2, ss(-60, 170, z)) + Math.max(0, z - 170) * .012

export const BEACHES = [
  { name: 'BEACH', need: 0, height: (x, z) => mainland(x, z) },
  { name: 'LAGOON', need: 8, fill: (x, z) => z > -40 ? -.1 : undefined, height(x, z) {
    const h = mainland(x, z, -16), e = Math.hypot((x + 8) / 88, (z - 6) / 46) + (noise(x / 26, z / 26, 31) - .5) * .34
    const pool = mix(-5.5, h, ss(.62, 1.12, e)), pass = ss(13, 5, Math.abs(x - 34 - Math.sin(z / 14) * 5)) * ss(8, -10, z) * ss(-110, -80, z)
    return mix(pool, Math.min(pool, -2.4), pass)
  } },
  { name: 'ISLAND', need: 16, height(x, z) {
    const a = Math.atan2(z, x), r = Math.hypot(x, z * 1.12), R = 104 + Math.sin(a * 3 + 1) * 9 + Math.sin(a * 5) * 5, d = R - r
    const far = ss(420, 900, r) * ss(.56, .74, fbm(x / 330, z / 330, 44)) * 170
    return Math.max(profile(d) * 1.05 + lumps(x, z) * ss(-15, 30, d), -34) + far * 1.25
  } },
  { name: 'DELTA', need: 23, river: true, fill: (x, z) => channels(x, z) > .02 ? Math.max(0, riverBed(z) + 1.1) : undefined, height(x, z) { const h = mainland(x, z, -8), c = channels(x, z); return mix(h, Math.min(h, riverBed(z)), ss(0, .45, c)) } },
]
// Level of the river where there is one, for the scenery beyond the sandbox
export const riverLevel = (b, x, z) => b.river && z > 100 && Math.abs(x - rx(z)) < 13 ? riverBed(z) + 1.7 : RIVER
