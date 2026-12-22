// A camera that hangs from a point on the beach: slide it, turn it, tilt it, zoom from the whole bay to single grains.
import { Raycaster, Vector2, Vector3 } from 'three'
import { camera } from './render.js'
import { HALF, clamp } from './beaches.js'
import { surface, sample, sand, sea } from './sim.js'
const NEAR = 8, FAR = 330, REACH = 165
export const view = { x: 0, z: 26, yaw: .35, pitch: .5, dist: 120 } // where the camera is heading
export const now = { ...view, y: 6 } // where it is
export const turn = (dx, dy) => { view.yaw -= dx; view.pitch = clamp(view.pitch + dy, .06, 1.5) }
export const slide = (dx, dz) => { const c = Math.cos(view.yaw), s = Math.sin(view.yaw); view.x = clamp(view.x + dx * c + dz * s, -REACH, REACH); view.z = clamp(view.z - dx * s + dz * c, -REACH, REACH) }
export function zoom(k, at) { // zooming in heads for the spot under the pointer
  const d = clamp(view.dist * k, NEAR, FAR), m = 1 - d / view.dist; view.dist = d
  if (at && m > 0) { view.x = clamp(view.x + (at.x - view.x) * m, -REACH, REACH); view.z = clamp(view.z + (at.z - view.z) * m, -REACH, REACH) }
}
const calm = (x, z) => Math.max(sample(sand, x, z), Math.min(surface(x, z), sea.tide + 2)) // the ground without the breakers, so the view does not ride up and down on them
const floor = (x, z, surface) => Math.abs(x) < HALF && Math.abs(z) < HALF ? surface(x, z) : surface(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)) + Math.max(0, Math.hypot(x, z) - HALF) * .06
export function place(dt) {
  const k = 1 - Math.exp(-dt * 9); for (const a in view) now[a] += (view[a] - now[a]) * k
  now.y += (calm(now.x, now.z) - now.y) * (1 - Math.exp(-dt * 4))
  const c = Math.cos(now.pitch), p = camera.position.set(now.x + Math.sin(now.yaw) * c * now.dist, now.y + 1 + Math.sin(now.pitch) * now.dist, now.z + Math.cos(now.yaw) * c * now.dist)
  let low = 0; for (let i = 1; i <= 6; i++) { const t = i / 6; low = Math.max(low, (floor(now.x + (p.x - now.x) * t, now.z + (p.z - now.z) * t, calm) + 1.6 - now.y - 1) / t) } // rises over anything between it and the middle
  p.y = Math.max(p.y, now.y + 1 + low, floor(p.x, p.z, surface) + 1.6, floor(p.x, p.z - 8, surface) + 1.6) // the lip of a plunging wave reaches 8 ahead of it
  camera.lookAt(now.x, now.y + 1, now.z); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
}
const ray = new Raycaster(), at = new Vector2(), v = new Vector3()
export function pickGround(nx, ny) { // the spot on sand or water under a point on the screen
  ray.setFromCamera(at.set(nx, ny), camera); const { origin: o, direction: d } = ray.ray; let t = 0, was = 0
  for (let i = 0; i < 400; i++) {
    v.copy(o).addScaledVector(d, t); const gap = v.y - (Math.abs(v.x) < HALF + 1 && Math.abs(v.z) < HALF + 1 ? surface(v.x, v.z) : 0)
    if (gap < 0) { for (let a = was, b = t, j = 0; j < 9; j++) { const m = (a + b) / 2; v.copy(o).addScaledVector(d, m); if (v.y < surface(v.x, v.z)) b = m; else a = m } return { x: v.x, z: v.z } }
    was = t; t += Math.max(.3, gap * .3); if (t > 1500) return null
  }
  return null
}
