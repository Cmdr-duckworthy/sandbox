// Flying sand, drops and glints: single pixels that fall, bounce once and are gone.
import * as THREE from 'three'
import { scene } from './render.js'
import * as sim from './sim.js'
const MAX = 700, pos = new Float32Array(MAX * 3).fill(-999), col = new Float32Array(MAX * 3), vel = new Float32Array(MAX * 3), life = new Float32Array(MAX), geo = new THREE.BufferGeometry(), k = new THREE.Color()
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false })); points.frustumCulled = false; scene.add(points)
let next = 0
export function burst(x, y, z, n, colour, speed = 6) {
  k.set(colour)
  for (let j = 0; j < n; j++) {
    const i = next++ % MAX, a = Math.random() * 6.3, v = speed * (.3 + Math.random() * .7), s = .85 + Math.random() * .3; life[i] = .5 + Math.random() * .5
    pos.set([x + (Math.random() - .5) * 2, y, z + (Math.random() - .5) * 2], i * 3); vel.set([Math.cos(a) * v * .6, v * 1.3, Math.sin(a) * v * .6], i * 3); col.set([k.r * s, k.g * s, k.b * s], i * 3)
  }
}
export function stepGrains(dt) {
  for (let i = 0; i < MAX; i++) if (life[i] > 0) {
    const j = i * 3; life[i] -= dt; vel[j + 1] -= 22 * dt; for (let c = 0; c < 3; c++) pos[j + c] += vel[j + c] * dt
    if (life[i] <= 0) pos[j + 1] = -999; else if (vel[j + 1] < 0 && pos[j + 1] < sim.surface(pos[j], pos[j + 2])) { vel[j + 1] *= -.25; vel[j] *= .4; vel[j + 2] *= .4 }
  }
  geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true
}
