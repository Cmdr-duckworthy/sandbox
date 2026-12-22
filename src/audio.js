// Every sound is made from one noise buffer and a few oscillators, the same way pixel-jet does it.
let ctx, out, noise, surf, hiss, muted = false, level = 1, voices = 0
const last = {}
const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g }
const filter = (type, f, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }
function chain(...n) { n.reduce((a, b) => (a.connect(b), b)); return n.at(-1) }
function loop(type, f, q) { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const b = filter(type, f, q), g = gain(0); chain(s, b, g, out); s.start(0, Math.random() * 2); return { f: b.frequency, g: g.gain } }

// Browsers only allow audio after a click or key press, so main.js calls this from those.
export function start() {
  if (ctx) return resume()
  try { navigator.audioSession.type = 'ambient' } catch {} // iPhone: play along with the player's own music instead of stopping it
  try { ctx = new AudioContext() } catch { return }
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const a = noise.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
  out = gain(loud()); const limit = ctx.createDynamicsCompressor(); chain(out, limit, ctx.destination); surf = loop('lowpass', 420, .4); hiss = loop('bandpass', 2600, .4)
}
export const pause = () => { if (ctx?.state === 'running') ctx.suspend() }
export const resume = () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}) }
const loud = () => muted ? 0 : .8 * level ** 2 // squared, so the slider sounds even
export function volume(v, m) { level = v; muted = m; if (ctx) out.gain.setTargetAtTime(loud(), ctx.currentTime, .03) }
export function sea(crest, close) { // crest: 0 to 1 as a wave comes in. close: how near the listener is to the shore
  if (!ctx) return
  const t = ctx.currentTime; surf.g.setTargetAtTime((.05 + crest * .17) * close, t, .3); surf.f.setTargetAtTime(260 + crest * 520, t, .3); hiss.g.setTargetAtTime(crest * crest * .035 * close, t, .4)
}
function hit({ vol, dur, f0, f1, type = 'lowpass', q = .7, thump = 0, attack = .004 }) {
  if (!ctx || voices > 24) return
  const t = ctx.currentTime, g = gain(0), b = filter(type, f0, q), s = ctx.createBufferSource(); s.buffer = noise; s.loop = true
  b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const env = (g, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + d) }
  env(g, vol, dur); chain(s, b, g, out); s.start(t, Math.random() * 2); s.stop(t + dur + .02)
  if (thump) { const o = ctx.createOscillator(), og = gain(0); o.frequency.setValueAtTime(thump, t); o.frequency.exponentialRampToValueAtTime(thump * .4, t + dur); env(og, vol, dur); chain(o, og, out); o.start(t); o.stop(t + dur) }
  voices++; s.onended = () => voices--
}
const every = (k, s) => { if (!ctx || ctx.currentTime - (last[k] ?? -9) < s) return false; last[k] = ctx.currentTime; return true }
function note(f, dur, vol, wait = 0, type = 'triangle', to = f) {
  if (!ctx) return
  const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime + wait; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur); chain(o, g, out); o.start(t); o.stop(t + dur + .02)
}
export const scrape = k => every('scrape', k === 'smooth' ? .2 : .13) && hit(k === 'dig' ? { vol: .2, dur: .16, f0: 2400, f1: 700, type: 'bandpass', q: 1.1 } : k === 'pile' ? { vol: .13, dur: .2, f0: 4200, f1: 1900, type: 'bandpass', q: .8 } : { vol: .1, dur: .26, f0: 1300, f1: 2100, type: 'bandpass', q: 1.4, attack: .08 })
export const pour = () => every('pour', .07) && (hit({ vol: .08, dur: .12, f0: 1900, f1: 900, type: 'bandpass', q: 3 }), note(500 + Math.random() * 700, .06, .03, 0, 'sine', 900 + Math.random() * 500))
export const pat = () => every('pat', .07) && hit({ vol: .28, dur: .09, f0: 1100, f1: 260, thump: 190 })
export const thump = () => hit({ vol: .5, dur: .22, f0: 1300, f1: 140, thump: 125 })
export const slide = () => every('slide', .22) && hit({ vol: .12, dur: .4, f0: 1700, f1: 380, attack: .05 })
export const crash = near => every('crash', 1.1) && (hit({ vol: .5 * near, dur: 1.5, f0: 900, f1: 90, attack: .12, thump: 62 }), hit({ vol: .13 * near, dur: 2.2, f0: 3400, f1: 900, type: 'bandpass', q: .5, attack: .25 }))
export const clunk = () => { hit({ vol: .35, dur: .13, f0: 1500, f1: 200, thump: 160 }); hit({ vol: .15, dur: .4, f0: 700, f1: 1600, type: 'bandpass', q: 2, attack: .1 }) }
export const pop = f => note(f, .11, .12, 0, 'triangle', f * 1.7)
export const click = () => note(820, .04, .05, 0, 'square', 620)
export const tick = () => every('tick', .12) && click() // so a new volume can be heard
export const no = () => note(240, .12, .08, 0, 'triangle', 170)
export const find = () => [659, 784, 988].forEach((f, i) => note(f, .22, .1, i * .075))
export const unlock = () => [523, 659, 784, 1047].forEach((f, i) => note(f, .34, .11, i * .11))
export const shutter = () => { hit({ vol: .3, dur: .05, f0: 4200, f1: 1600, type: 'bandpass', q: 3 }); setTimeout(hit, 90, { vol: .25, dur: .06, f0: 3000, f1: 1200, type: 'bandpass', q: 3 }) }
export const gull = () => every('gull', 9) && [0, .28, .5].forEach((w, i) => note(1500 - i * 90, .2, .014, w, 'sawtooth', 980))
