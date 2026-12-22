// Checks the promises the sandbox makes: volume is kept, dry sand slumps, packed walls stand, moats fill, dams hold, breakers wipe castles out.
import assert from 'node:assert'
import * as S from './src/sim.js'
import { N, HALF, BEACHES } from './src/beaches.js'
const flat = { name: 'FLAT', height: () => 5 }, sum = a => a.reduce((x, y) => x + y, 0), at = (x, z) => S.idx(x, z), run = n => { for (let i = 0; i < n; i++) S.step() }
const block = (x0, x1, z0, z1, h, pack, wet) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = at(x, z); S.sand[i] = h; S.pack[i] = pack; S.wet[i] = wet } }

S.load(flat); block(-6, 6, -6, 6, 20, 0, 0); const v = sum(S.sand); run(600)
assert(S.sand[at(0, 0)] < 16.5, 'dry sand slumps'); assert(Math.abs(sum(S.sand) - v) < 5, 'sand is kept')
S.load(flat); block(-6, 6, -6, 6, 17, 1, .5); run(600); assert(S.sand[at(6, 6)] > 16.9, 'packed sand stands')

const trough = dam => { // water on one side of a channel
  S.load(flat); block(-40, 40, -5, 5, 1, 0, .6); if (dam) block(-2, 2, -5, 5, 5, 1, .5)
  for (let z = -4; z <= 4; z++) for (let x = -40; x < -4; x++) S.water[at(x, z)] = 3
  run(900); return S.water[at(20, 0)]
}
assert(trough(false) > .8, 'a channel fills'); assert(trough(true) < .05, 'a dam holds')
S.load(flat); block(-40, 40, -5, 5, 1, 0, .6); for (let z = -7; z <= 7; z++) for (let x = -1; x <= 1; x++) S.gate[at(x, z)] = 9
for (let z = -4; z <= 4; z++) for (let x = -40; x < -4; x++) S.water[at(x, z)] = 3
run(300); assert(S.water[at(20, 0)] < .01, 'a shut gate holds'); S.gate.fill(0); run(600); assert(S.water[at(20, 0)] > .8, 'an open gate lets go')

for (const b of BEACHES) { S.sea.tide = 0; S.load(b); run(700); assert(S.sand.every(Number.isFinite) && S.water.every(w => w >= 0 && w < 30), b.name + ' stays sane'); console.log(b.name, 'wet cells', S.water.reduce((n, w) => n + (w > .1), 0)) }

S.sea.t = 322; S.sea.tide = 0; S.load(BEACHES[0]); const cx = 0; let cz = -40; while (S.sand[at(cx, cz)] < 1.4) cz++
const g = S.sand[at(cx, cz)]; block(cx - 7, cx + 7, cz - 7, cz + 7, g + 13, 1, .5)
for (let z = cz - 13; z <= cz - 10; z++) for (let x = -14; x <= 14; x++) S.sand[at(x, z)] -= 3
const vol = () => { let s = 0; for (let z = cz - 7; z <= cz + 7; z++) for (let x = -7; x <= 7; x++) s += Math.max(0, S.sand[at(x, z)] - g); return s }
const v0 = vol(); let moat = 0; const hist = []
for (let t = 0; t < 150; t++) { S.sea.tide = Math.min(2.8, t * .06); run(30); moat = Math.max(moat, S.water[at(0, cz - 11)]); if (t % 15 === 14) hist.push((vol() / v0).toFixed(2)) }
console.log('moat', moat.toFixed(2), 'castle left every 15 s', hist.join(' '))
assert(moat > .8, 'the moat fills'); assert(vol() < v0 * .1, 'the sea wipes out a castle at the waterline'); assert(+hist[0] > .8, 'but not before a breaker lands')
const inland = tide => { // a keep where the starter castle stands, two minutes on
  S.sea.t = 300; S.sea.tide = tide; S.load(BEACHES[0]); block(-9, 9, 20, 38, 22, 1, .5); run(S.RATE * 120); let s = 0; for (let z = 20; z <= 38; z++) for (let x = -9; x <= 9; x++) s += Math.max(0, S.sand[at(x, z)] - S.base[at(x, z)]); return s / 361 / 16.4
}
const high = inland(2.6), low = inland(-3.5); console.log('keep left at high tide', high.toFixed(2), 'at low tide', low.toFixed(2)); assert(high < .15, 'high tide wipes out a castle further up'); assert(low > .8, 'low tide spares it')
const kinds = new Set(); for (S.sea.t = 0; S.sea.t < 600; S.sea.t += 20) { run(1); for (const r of S.rolls) kinds.add(r.shape[3]) } assert(kinds.size === 4, 'all four kinds of wave come in')
S.sea.t = 295; S.sea.tide = 0; S.load(BEACHES[0]); let teeth = 0, seen = 0 // a breaker's front has to be smooth from cell to cell, or it flickers
const top = (x, z) => S.sand[at(x, z)] + S.water[at(x, z)]
for (let k = 0; k < 120; k++) { run(4); for (let x = -60; x <= 60; x += 10) for (let z = -120; z < -60; z++) if (Math.abs(top(x, z + 1) - top(x, z - 1)) > 1.2) { seen++; teeth += Math.abs(top(x, z - 2) - 4 * top(x, z - 1) + 6 * top(x, z) - 4 * top(x, z + 1) + top(x, z + 2)) } }
console.log('teeth', (teeth / seen).toFixed(2), 'over', seen); assert(seen > 50 && teeth / seen < 1, 'breakers are smooth')
S.load(BEACHES[0]); run(60); const t0 = performance.now(); run(300); console.log('ms per step', ((performance.now() - t0) / 300).toFixed(2))
