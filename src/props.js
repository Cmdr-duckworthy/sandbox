// Finds, decor, boats, wheels, gates and the tools in your hand: small painted models that all get the ink outline.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scene, renderer, skyTime, clock, NOISE } from './render.js'
import { HALF, clamp, hash } from './beaches.js'
import * as sim from './sim.js'
import { burst } from './grains.js'

const { PI } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z)
const tint = (g, c, sway = 0) => { // one flat colour, plus how far the wind moves each point
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, k = new THREE.Color(c), p = g.attributes.position
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [k.r, k.g, k.b][i % 3]), 3))
  g.setAttribute('sway', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => typeof sway === 'function' ? sway(p.getX(i), p.getY(i), p.getZ(i)) : sway), 1)); return g
}
const box = (w, h, d, x, y, z, c, s) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, s)
const rod = (r, a, b, c, r2 = r, n = 6) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); return tint(g.translate(...a.clone().add(b).multiplyScalar(.5).toArray()), c) }
const ball = (r, x, y, z, c, sx = 1, sy = 1, sz = 1, n = 8) => tint(new THREE.SphereGeometry(r, n, 6).scale(sx, sy, sz).translate(x, y, z), c)
const cone = (r, h, x, y, z, c, n = 8, r2 = 0) => tint(new THREE.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z), c)
const fan = (n, r, sweep, y, colors, bulge) => { const parts = []; for (let i = 0; i < n; i++) { const a = -sweep / 2 + sweep * i / n, b = a + sweep / n, m = (a + b) / 2, P = (t, k, h) => [Math.sin(t) * r * k, h, -Math.cos(t) * r * k]
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...P(0, 0, y), ...P(m, .62, y + bulge), ...P(a, .92, y), ...P(0, 0, y), ...P(b, .92, y), ...P(m, .62, y + bulge), ...P(a, .92, y), ...P(m, .62, y + bulge), ...P(m, 1.04, y + .1), ...P(b, .92, y), ...P(m, 1.04, y + .1), ...P(m, .62, y + bulge)], 3)); g.computeVertexNormals(); parts.push(tint(g, colors[i % colors.length])) } return parts }
const WOOD = 0xb5834f, DARKWOOD = 0x664f53, CREAM = 0xf3e4cf, RED = 0xd9542f, GOLD = 0xe8a838, TEAL = 0x4fa0ae, STEEL = 0xa1b0c6, SAND = 0xe2b67c, SAND2 = 0xc99a68, LEAF = 0x5a7a3f
const castle = (r, h, x, z, c = SAND) => [cone(r, h, x, 0, z, c, 10, r * .85), ...[0, 1, 2, 3, 4].map(i => box(r * .42, r * .4, r * .42, x + Math.sin(i * 1.257) * r * .62, h + r * .2, z + Math.cos(i * 1.257) * r * .62, SAND))]
const palm = () => {
  const p = []; let a = V(0, -2, 0)
  for (let i = 0; i < 7; i++) { const b = V(i * i * .22, 4 + i * 5.2, 0); p.push(rod(1.5 - i * .1, a, b, i % 2 ? 0x8c6555 : 0x78605b, 1.35 - i * .1)); a = b }
  for (let i = 0; i < 9; i++) { const t = i * .698, c = Math.cos(t), s = Math.sin(t); let q = a.clone(); for (let j = 1; j < 5; j++) { const r = j * 4.4, n = V(a.x + c * r, a.y + 3.4 * Math.sin(j * .95) - j * j * .52 + (i % 3), s * r), w = [3.4, 4.2, 3.2, .8][j - 1]
    const g = new THREE.BufferGeometry(), l = [-s * w, -.8, c * w]; g.setAttribute('position', new THREE.Float32BufferAttribute([q.x, q.y, q.z, n.x + l[0], n.y + l[1], n.z + l[2], n.x, n.y, n.z, q.x, q.y, q.z, n.x, n.y, n.z, n.x - l[0], n.y + l[1], n.z - l[2]], 3)); g.computeVertexNormals(); p.push(tint(g, [0x7d9a4a, 0xa8b458, 0x5f8048][(i + j) % 3], .25 * j)); q = n } }
  p.push(ball(1, a.x + 1, a.y - 1, .8, 0x5b393f), ball(1, a.x - .7, a.y - 1.2, -.7, 0x5b393f)); return p
}
const tree = () => [rod(1, V(0, -1, 0), V(0, 6, 0), 0x5b393f), ball(5.8, 0, 8, 0, 0xffffff, 1, .85), ball(4, 4, 6.4, 1.5, 0xe8e0e0, 1, .85)]
const star = () => { const p = [ball(.75, 0, .45, 0, 0xf08a50, 1, .55)]; for (let i = 0; i < 5; i++) { const a = i * 1.257; p.push(rod(.62, V(0, .42, 0), V(Math.sin(a) * 2.1, .2, Math.cos(a) * 2.1), i % 2 ? 0xe0603c : 0xf08a50, .16, 5), ball(.17, Math.sin(a), .86, Math.cos(a), CREAM)) } return p }

// size: about how far a click may miss it. free: made, not found. float: drifts on water. turn: a part that spins
export const KINDS = {
  shell: { name: 'SHELL', size: 2, geo: () => [...fan(7, 2, 2.5, .35, [0xf3c4b0, 0xfdeee0], .75), ball(.5, 0, .4, .1, 0xe0907c)] },
  conch: { name: 'CONCH', size: 2, geo: () => [0, 1, 2, 3].map(i => tint(new THREE.CylinderGeometry(1.15 - i * .3, 1.3 - i * .3, .9, 9).rotateZ(1.35).translate(-1.2 + i * .85, 1.1 - i * .12, 0), i % 2 ? 0xe9c49b : CREAM)).concat(cone(.4, 1, 0, 0, 0, 0xe0907c).rotateZ(-1.6).translate(1.9, .75, 0), ball(.8, -1.4, .8, .8, 0xe08a70, 1.2, .6, .7)) },
  glass: { name: 'SEA GLASS', size: 2, geo: () => [tint(new THREE.IcosahedronGeometry(1.3, 0).scale(1.2, .55, .85).translate(0, .55, 0), 0x7cc7c4), tint(new THREE.IcosahedronGeometry(.7, 0).scale(1, .6, 1).translate(1.4, .4, .9), 0x9ed8b0)] },
  star: { name: 'STARFISH', size: 2.4, geo: star },
  pebble: { name: 'PEBBLES', size: 2, geo: () => [ball(1.2, 0, .6, 0, 0x8b8396, 1.2, .6, 1), ball(.8, 1.5, .4, .7, 0xb39ca5, 1, .65, 1), ball(.6, .2, .35, 1.6, 0x6f6e84, 1, .7, 1)] },
  drift: { name: 'DRIFTWOOD', size: 4, float: .5, geo: () => [rod(.75, V(-5, .7, 0), V(0, 1.1, .8), 0xb4998e, .9), rod(.9, V(0, 1.1, .8), V(5, .7, -.4), 0xa79071, .45), rod(.35, V(1, 1, .7), V(2.8, 3.4, 1.6), 0xb4998e, .15), rod(.3, V(-2, .9, .4), V(-3, 2.6, -1), 0xa79071, .12)] },
  weed: { name: 'SEAWEED', size: 2, geo: () => [0, 1, 2, 3, 4].map(i => box(.6, 3.4 + i % 3, .25, Math.sin(i * 2.4) * .9, 1.6 + (i % 3) / 2, Math.cos(i * 2.4) * .9, [0x3d5443, 0x5a6b3f, 0x7d8a4a][i % 3], (x, y) => y * .13)) },
  flag: { name: 'FLAG', size: 2, free: 4, geo: () => [rod(.28, V(0, -2, 0), V(0, 9, 0), WOOD), ball(.5, 0, 9.2, 0, GOLD), ...[0, 1, 2, 3].map(i => box(1.35, 3.4 - i * .75, .22, .85 + i * 1.3, 7, 0, i % 2 ? CREAM : RED, () => i * .16 + .04))] },
  parasol: { name: 'PARASOL', size: 5, free: 6, geo: () => [rod(.45, V(0, -3, 0), V(0, 21, 0), CREAM), ball(.8, 0, 21.4, 0, GOLD), ...[...Array(8)].map((_, i) => { const g = new THREE.ConeGeometry(12, 5, 1, 1, true, i * PI / 4, PI / 4).translate(0, 18.4, 0); return tint(g, i % 2 ? CREAM : RED) })] },
  boat: { name: 'BOAT', size: 4, free: 12, float: 1, geo: () => [tint(new THREE.CylinderGeometry(2.3, 1.2, 1.9, 6).scale(1, 1, 2.1).translate(0, .3, 0), 0xb36852), tint(new THREE.CylinderGeometry(2.45, 2.35, .45, 6).scale(1, 1, 2.1).translate(0, 1.4, 0), CREAM), rod(.25, V(0, 1, .4), V(0, 10.5, .4), WOOD), box(.18, 6.4, 3.6, 0, 6, -1.7, CREAM, .1), box(.18, 1.5, 3.6, 0, 7, -1.72, TEAL, .1), box(.18, 4, 2, 0, 4.8, 1.7, 0xf6d08c, .1), box(.2, 1, 1.4, 0, 10.4, -.4, RED, .2)] },
  gate: { name: 'SLUICE GATE', size: 6, geo: () => [box(1.6, 15, 1.8, -6.6, 3.5, 0, WOOD), box(1.6, 15, 1.8, 6.6, 3.5, 0, WOOD), box(15.6, 1.4, 2.2, 0, 11.2, 0, DARKWOOD), box(1, .9, 2.6, -6.6, 12.2, 0, GOLD), box(1, .9, 2.6, 6.6, 12.2, 0, GOLD)], turn: () => [...[0, 1, 2, 3].map(i => box(11.6, 2.4, .9, 0, -2.2 + i * 2.5, 0, i % 2 ? 0xb4998e : WOOD)), box(1, 10.6, 1.3, -3.4, 1.6, 0, DARKWOOD), box(1, 10.6, 1.3, 3.4, 1.6, 0, DARKWOOD), box(2.4, 1, 1.5, 0, 8.2, 0, RED)] },
  wheel: { name: 'WATER WHEEL', size: 6, free: 20, geo: () => [-1, 1].flatMap(s => [rod(.5, V(s * 3.4, -3, 4), V(s * 3.4, 7, 0), WOOD), rod(.5, V(s * 3.4, -3, -4), V(s * 3.4, 7, 0), WOOD)]).concat(rod(.45, V(-4.2, 7, 0), V(4.2, 7, 0), DARKWOOD)), axle: 7, turn: () => { const p = [-1, 1].map(s => tint(new THREE.TorusGeometry(5.6, .42, 4, 12).rotateY(PI / 2).translate(s * 2, 0, 0), RED)); for (let i = 0; i < 8; i++) { const a = i * PI / 4; p.push(box(4.6, 2.6, .4, 0, 5.9, 0, i % 2 ? CREAM : 0xe9c49b).rotateX(a), box(.5, 5.6, .5, -2, 2.8, 0, DARKWOOD).rotateX(a), box(.5, 5.6, .5, 2, 2.8, 0, DARKWOOD).rotateX(a)) } return p } },
  lamp: { name: 'LANTERN', size: 2, free: 26, geo: () => [box(1.9, .5, 1.9, 0, .2, 0, 0x3f3958), box(1.4, 2.4, 1.4, 0, 1.6, 0, 0xffe9a0), cone(1.4, 1.1, 0, 2.8, 0, 0x3f3958, 4), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => box(.28, 2.6, .28, x * .8, 1.6, z * .8, 0x3f3958))] },
}
export const FINDS = ['shell', 'conch', 'glass', 'star', 'pebble', 'drift', 'weed']
export const DECOR = [...FINDS, 'flag', 'parasol', 'boat', 'wheel', 'lamp']
const TOOLS = { // held at the bottom, so they sit on the spot you point at
  dig: () => [tint(new THREE.CylinderGeometry(1.7, .5, 4.4, 6).scale(1, 1, .35).translate(0, 2.2, 0), RED), rod(.4, V(0, 4, 0), V(0, 11, 0), WOOD), box(3, .8, .8, 0, 11.2, 0, GOLD)],
  pile: () => [cone(1.9, 4.4, 0, 0, 0, TEAL, 10, 2.8), cone(2.5, .8, 0, 4, 0, SAND, 10, 1.4), tint(new THREE.TorusGeometry(2.7, .25, 4, 10, PI).translate(0, 4.4, 0), CREAM)],
  smooth: () => [box(5, .6, 2.6, 0, .4, 0, STEEL), rod(.4, V(0, .6, 0), V(0, 2.2, 0), DARKWOOD), rod(.55, V(-1.4, 2.4, 0), V(3.4, 2.4, 0), GOLD)],
  wet: () => [cone(2.1, 3.8, 0, 0, 0, 0x7cb8a8, 10, 1.9), rod(.5, V(1.6, 1, 0), V(4.8, 4, 0), 0x7cb8a8), cone(1, .9, 5, 3.7, 0, CREAM, 8, 1.1), tint(new THREE.TorusGeometry(1.7, .3, 4, 10, PI).rotateZ(PI / 2).translate(-1.6, 2.4, 0), 0x3f6f78)],
  wall: () => [box(11, 4.4, 3.2, 0, 2.2, 0, SAND), box(11.2, .5, 3.4, 0, 1.4, 0, SAND2)],
  tower: () => castle(3.6, 7, 0, 0),
  battlement: () => [box(11, 3.4, 3.2, 0, 1.7, 0, SAND2), ...[-4.2, 0, 4.2].map(x => box(2.4, 2.4, 3.2, x, 4.5, 0, SAND))],
  hand: () => [box(4.4, 4.4, 1.6, 0, 2.2, 0, 0xe9b48c), ...[0, 1, 2, 3].map(i => box(.95, [3, 3.9, 3.6, 2.6][i], 1.3, -1.7 + i * 1.13, 4.4 + [3, 3.9, 3.6, 2.6][i] / 2, 0, i % 2 ? 0xf3c4a0 : 0xe9b48c)), box(1.2, 3, 1.4, 2.8, 2.6, 0, 0xf3c4a0).rotateZ(-.35), box(4.8, 1.6, 2, 0, -.6, 0, TEAL)],
  castle: () => [...castle(2.6, 6, -4, 0), ...castle(2.6, 6, 4, 0), ...castle(3, 9, 0, -1.6, SAND2), box(6, 3.6, 2, 0, 1.8, .6, SAND2)],
}

function material(ink) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, emissive: 0x2c2a3c })
  m.customProgramCacheKey = () => 'prop' + ink
  m.onBeforeCompile = s => {
    s.uniforms.time = skyTime; s.uniforms.lit = lit
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;uniform float time;varying vec3 vAt;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.4;vAt=(instanceMatrix*vec4(position,1.)).xyz;
      #else
      float ph=0.;vAt=position;
      #endif
      transformed.x+=sin(time*3.1+ph+position.y*.35)*sway;transformed.z+=sin(time*4.7+ph*1.3+position.x*1.1)*sway*1.4;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float lit;varying vec3 vAt;${NOISE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>' + (ink ? '' : '\nfloat leafy=vn(vAt.xz/1.5+vAt.y/1.3)*.6+vn(vAt.xz/.6-vAt.y/.7)*.4;diffuseColor.rgb*=.7+.6*smoothstep(.35,.62,leafy);'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vColor.r>.98&&vColor.g>.78&&vColor.b<.4)totalEmissiveRadiance+=vec3(1.,.62,.25)*(.25+lit*1.6);')
      .replace('#include <dithering_fragment>', ink ? 'if(length(vFogP)<700.)gl_FragColor.a=.5;' : '')
  }
  return m
}
const lit = { value: 0 }, inkMat = material(true), plainMat = material(false)
export const geos = {}, spinGeos = {}
for (const [k, d] of Object.entries(KINDS)) { geos[k] = mergeGeometries(d.geo()); if (d.turn) spinGeos[k] = mergeGeometries(d.turn()) }
export const toolGeos = Object.fromEntries(Object.entries(TOOLS).map(([k, f]) => [k, mergeGeometries(f())]))

const CAP = 220, meshes = {}, spins = {}
const many = (g, n, mat = inkMat) => { const m = new THREE.InstancedMesh(g, mat, n); Object.assign(m, { castShadow: true, receiveShadow: true, frustumCulled: false, count: 0 }); scene.add(m); return m }
for (const k in geos) { meshes[k] = many(geos[k], CAP); if (spinGeos[k]) spins[k] = many(spinGeos[k], CAP) }

// Things in the world. placed: decor you put down. hidden: still under the sand. loose: washed up, waiting. taken: on their way into your pocket
export const world = { placed: [], hidden: [], loose: [], taken: [] }
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = V(0, 0, 0), s3 = V(1, 1, 1)
function put(mesh, x, y, z, ry, s = 1, rx = 0, rz = 0) { if (mesh.count >= CAP) return; q.setFromEuler(e.set(rx, ry, rz)); mesh.setMatrixAt(mesh.count++, m4.compose(v.set(x, y, z), q, s3.setScalar(s))) }

export function bury(b, seed, count = 26) { // hide finds where there is dry or shallow sand
  world.hidden = []; world.loose = []; world.taken = []
  for (let i = 0; world.hidden.length < count && i < 400; i++) {
    const x = (hash(i, seed, 1) - .5) * 270, z = (hash(i, seed, 2) - .5) * 270, h = b.height(x, z); if (h < -2 || h > 12) continue
    world.hidden.push({ k: FINDS[hash(i, seed, 3) * FINDS.length | 0], x, z, y: h - 1.6 - hash(i, seed, 4) * 3.6, r: hash(i, seed, 5) * 6 })
  }
}
export function gatesChanged() { // shut gates are walls that only water feels
  sim.gate.fill(0)
  for (const o of world.placed) if (o.k === 'gate' && !o.open) for (let t = -7; t <= 7; t += .5) for (let w = -.8; w <= .8; w += .8) sim.gate[sim.idx(o.x + Math.cos(o.r) * t + Math.sin(o.r) * w, o.z - Math.sin(o.r) * t + Math.cos(o.r) * w)] = 7
}
export const near = (x, z, list = world.placed, extra = 0) => { let best, bd = 1e9; for (const o of list) { const d = Math.hypot(o.x - x, o.z - z) - KINDS[o.k].size - extra; if (d < 0 && d < bd) { bd = d; best = o } } return best }
export function take(o, list, then) { list.splice(list.indexOf(o), 1); world.taken.push({ ...o, y: Math.max(o.y ?? -99, sim.sample(sim.sand, o.x, o.z)), t: 0, then }) }

let washed = 12
export function washUp(dt) { // now and then a wave leaves something behind
  if ((washed -= dt) > 0 || world.loose.length > 5) return
  const x = Math.round((Math.random() - .5) * 240); let z = -130; while (z < 60 && sim.water[sim.idx(x, z)] > .15) z++
  if (z > 55 || z < -120 || sim.water[sim.idx(x, z)] > .15) { washed = 2; return }
  washed = 18 + Math.random() * 22; world.loose.push({ k: FINDS[Math.random() * FINDS.length | 0], x, z: z - 1, r: Math.random() * 6 })
}

export function animate(dt, t) {
  lit.value = clock.dark; for (const m of [...Object.values(meshes), ...Object.values(spins)]) m.count = 0
  for (const o of world.placed) {
    const d = KINDS[o.k], i = sim.idx(o.x, o.z), ground = sim.sample(sim.sand, o.x, o.z), w = sim.water[i]
    let y = ground, rx = 0, rz = 0
    if (d.float) {
      const afloat = w > (d.float > .9 ? .9 : .6); o.vx ??= 0; o.vz ??= 0
      if (afloat) {
        y = sim.surface(o.x, o.z); const k = Math.min(1, dt * 1.4), breeze = d.float > .9 ? 1.5 : .3
        o.vx += (sim.vx[i] * .9 + Math.sin(t * .13 + o.r * .1) * breeze - o.vx) * k; o.vz += (sim.vz[i] * .9 + Math.cos(t * .09) * breeze - o.vz) * k
        const nx = o.x + o.vx * dt, nz = o.z + o.vz * dt, deep = sim.water[sim.idx(nx, nz)]
        if (Math.abs(nx) > HALF - 16 || Math.abs(nz) > HALF - 16) { o.vx = -Math.sign(o.x) * 2 * (Math.abs(nx) > HALF - 16); o.vz = -Math.sign(o.z) * 2 * (Math.abs(nz) > HALF - 16); o.x += o.vx * dt; o.z += o.vz * dt }
        else if (deep > .5) { o.x = nx; o.z = nz } else { o.vx *= -.4; o.vz *= -.4 }
        const v = Math.hypot(o.vx, o.vz); if (v > .5) { const a = Math.atan2(o.vx, o.vz); o.r += Math.atan2(Math.sin(a - o.r), Math.cos(a - o.r)) * Math.min(1, dt * v * .3) }
        rx = Math.sin(t * 1.7 + o.x) * .06 + (sim.surface(o.x, o.z - 3) - sim.surface(o.x, o.z + 3)) * .1; rz = Math.sin(t * 1.3 + o.z) * .08
      } else { o.vx = o.vz = 0; rz = d.float > .9 ? .22 : 0 }
    }
    o.y = o.y === undefined || o.y < y - 9 ? y : o.y + (y - o.y) * Math.min(1, dt * 9)
    const pop = Math.min(1, (o.age = (o.age ?? 1) + dt * 4)); put(meshes[o.k], o.x, o.y, o.z, o.r, .6 + pop * .4 + Math.sin(pop * PI) * .25, rx, rz)
    if (o.k === 'gate') { o.lift = (o.lift ?? 0) + ((o.open ? 7.5 : 0) - (o.lift ?? 0)) * Math.min(1, dt * 5); put(spins.gate, o.x, o.y + o.lift, o.z, o.r) }
    if (o.k === 'wheel') {
      const f = w > .25 ? sim.vx[i] * Math.sin(o.r) + sim.vz[i] * Math.cos(o.r) : 0; o.speed = (o.speed ?? 0) + (f * .55 - (o.speed ?? 0)) * Math.min(1, dt * 1.5); o.spin = (o.spin ?? 0) - o.speed * dt
      put(spins.wheel, o.x, o.y + 7, o.z, o.r, 1, o.spin); if (Math.abs(o.speed) > .4 && Math.random() < dt * 9) burst(o.x, o.y + 2, o.z, 2, 0xcfe6e2, 5)
    }
  }
  for (const o of world.loose) { o.y = sim.sample(sim.sand, o.x, o.z); put(meshes[o.k], o.x, o.y, o.z, o.r); if (Math.random() < dt * .8) burst(o.x, o.y + 2, o.z, 1, 0xfffdf5, 1.5) }
  for (const o of world.hidden) { // a tiny glint gives buried things away
    const y = sim.sample(sim.sand, o.x, o.z); if (y < o.y + 1.3) put(meshes[o.k], o.x, o.y, o.z, o.r); else if (Math.random() < dt * .16) burst(o.x, y + .5, o.z, 1, 0xffe9a0, 1.2)
  }
  for (const o of world.taken) { o.t += dt * 1.1; put(meshes[o.k], o.x, o.y + 9 * (1 - (1 - Math.min(1, o.t * 1.6)) ** 3), o.z, o.r + o.t * 9, (1.5 - Math.max(0, o.t - .75) * 6) * Math.min(1, o.t * 5)); if (o.t >= 1) o.then?.() }
  if (world.taken.length) world.taken = world.taken.filter(o => o.t < 1)
  for (const m of [...Object.values(meshes), ...Object.values(spins)]) { m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true }
}

// The tool in your hand, and the see-through preview of what it will make
export const held = new THREE.Mesh(toolGeos.dig, inkMat); held.castShadow = true; held.visible = false; held.frustumCulled = false; scene.add(held)
const ghostMat = new THREE.MeshLambertMaterial({ color: 0xffe9a0, emissive: 0x9a7040, side: THREE.DoubleSide })
ghostMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nivec2 gp=ivec2(gl_FragCoord.xy);if(((gp.x+gp.y)&1)==0)discard;') }
export const ghost = new THREE.Mesh(geos.flag, ghostMat); ghost.visible = false; ghost.frustumCulled = false; scene.add(ghost)
export const unit = { tower: new THREE.CylinderGeometry(.86, 1, 1, 20).translate(0, .5, 0), wall: new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0) }

// Scenery beyond the sandbox: palms behind the beach, autumn woods on the hills
const palms = many(mergeGeometries(palm()), 60, plainMat), trees = many(mergeGeometries(tree()), 1500, plainMat)
trees.castShadow = false
const LEAVES = [0x4d6340, 0x7d8a4a, 0xc99232, 0xd97a30, 0xd2552c, 0xb83a2e, 0x9a2c34].map(h => new THREE.Color(h))
export function plant(b) {
  palms.count = trees.count = 0
  for (let i = 0; i < 900 && palms.count < 46; i++) {
    const x = (hash(i, 5, 71) - .5) * 900, z = (hash(i, 6, 72) - .5) * 900, h = b.height(x, z); if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 8 || h < 5 || h > 24 || hash(i, 7, 73) > .55) continue
    q.setFromAxisAngle(v.set(0, 1, 0), hash(i, 8, 74) * 6.3); palms.setMatrixAt(palms.count++, m4.compose(v.set(x, h - .5, z), q, s3.setScalar(.8 + hash(i, 9, 75) * .6)))
  }
  for (let i = 0; i < 9000 && trees.count < 1500; i++) {
    const a = hash(i, 1, 81) * 6.2832, r = 230 + hash(i, 2, 82) ** 1.5 * 1100, x = Math.cos(a) * r, z = Math.sin(a) * r, h = b.height(x, z); if (h < 22 || h > 170) continue
    q.setFromAxisAngle(v.set(0, 1, 0), i); trees.setColorAt(trees.count, LEAVES[clamp(hash(Math.floor(x / 90), Math.floor(z / 90), 83) * 5 + hash(i, 3, 84) * 2 | 0, 0, 6)])
    trees.setMatrixAt(trees.count++, m4.compose(v.set(x, h - 1, z), q, s3.setScalar(1 + hash(i, 4, 85) * .9 + r / 1600)))
  }
  for (const m of [palms, trees]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true }
}

// Menu pictures are the models themselves, drawn very small and inked
export function icon(geo, size) {
  const rt = new THREE.WebGLRenderTarget(size, size), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(), m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, fog: false })), l = new THREE.DirectionalLight(0xfff2dc, 2.6)
  geo.computeBoundingSphere(); const { center: c, radius: r } = geo.boundingSphere, k = r * .98
  Object.assign(cam, { left: -k, right: k, top: k, bottom: -k, near: .1, far: r * 8 }); cam.position.copy(c).add(V(.55, .6, 1).setLength(r * 3)); cam.lookAt(c); cam.updateProjectionMatrix(); l.position.set(-2, 4, 3); sc.add(m, l, new THREE.HemisphereLight(0xdcd8ff, 0x8a7060, 2))
  const px = new Uint8Array(size * size * 4), old = renderer.getClearAlpha(), auto = renderer.shadowMap.needsUpdate; renderer.setClearAlpha(0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, size, size, px); renderer.setRenderTarget(null); renderer.setClearAlpha(old); renderer.shadowMap.needsUpdate = auto
  rt.dispose(); m.material.dispose()
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), on = (x, y) => x >= 0 && y >= 0 && x < size && y < size && px[((size - 1 - y) * size + x) * 4 + 3] > 99
  const tone = a => Math.round(255 * Math.round(Math.pow(a / 255, 1 / 2.2) * 12) / 12)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = ((size - 1 - y) * size + x) * 4; if (on(x, y)) g.fillStyle = `rgb(${tone(px[i])},${tone(px[i + 1])},${tone(px[i + 2])})`; else if (on(x + 1, y) || on(x - 1, y) || on(x, y + 1) || on(x, y - 1)) g.fillStyle = '#110f1c'; else continue; g.fillRect(x, y, 1, 1) }
  return cv
}
