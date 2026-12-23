// The look comes from github.com/Cmdr-duckworthy/pixel-jet: a small half-float picture, then a palette lookup, ordered dither and a one pixel ink outline.
import * as THREE from 'three'
export let W = 640, H = 360 // the picture takes the shape of the screen: at least 640x360, or 360 wide on an upright phone
export const SUN = new THREE.Vector3(-0.8, 0.56, 0.24).normalize()

const LOW = new THREE.Vector2(-0.5, -0.86).normalize() // where the sun sets. Shadows always fall from SUN, higher up, so they stay readable and never crawl
export const NOISE = /* glsl */`
float hs(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
vec3 hex(int c){return pow(vec3((c>>16)&255,(c>>8)&255,c&255)/255.,vec3(2.2));}
float bayer(vec2 f){ivec2 p=ivec2(f);int x=p.x&3,y=p.y&3,q=x^y;return float(((q&1)<<3)|((y&1)<<2)|(q&2)|((y&2)>>1))/16.+.03;}`
// Time of day. Each look: sky low, middle and top (away from the sun, then towards it), distant air, clouds lit and dim, then sun light and sky light.
const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255)
const LOOKS = {
  golden: { sky: [.93, .73, .52, 1, .76, .38, .84, .66, .56, .98, .71, .38, .50, .50, .64, .56, .36, .30, ...[0xf6d08c, 0xffe9a0, 0xa7828a, 0xdc9058].flatMap(rgb)], light: [0xffbc68, 3.9, 0xc8b8d0, 0x9a7050, 2.2], dark: 0, dim: 1 },
  sunset: { sky: [.80, .68, .72, .97, .83, .60, .66, .56, .70, .86, .72, .66, .46, .42, .64, .30, .24, .42, ...[0xdfb8a8, 0xf5d6a1, 0x8a78a0, 0xc19da5].flatMap(rgb)], light: [0xffdcb4, 3.3, 0xb9b0dc, 0x8a7080, 2.1], dark: 0, dim: 1 },
  dusk: { sky: [.46, .36, .56, .85, .47, .42, .32, .27, .48, .52, .33, .50, .20, .19, .38, .10, .08, .20, ...[0x8a6a90, 0xcf7a6a, 0x4a3b63, 0x713f60].flatMap(rgb)], light: [0xd89aa8, 1.6, 0x8f8ace, 0x5a4a70, 1.8], dark: .7, dim: .65 },
  night: { sky: [.17, .22, .42, .20, .26, .46, .11, .14, .32, .13, .17, .36, .07, .07, .17, .025, .035, .10, ...[0x3b436d, 0x55597a, 0x202f5b, 0x273663].flatMap(rgb)], light: [0xa8c0ff, 1.5, 0x6a80c8, 0x343a60, 1.7], dark: 1, dim: .42 },
  dawn: { sky: [.72, .62, .74, .98, .74, .62, .52, .52, .74, .80, .62, .68, .36, .38, .64, .24, .22, .40, ...[0xd7b5ad, 0xf5d6a1, 0x9380a1, 0xc19da5].flatMap(rgb)], light: [0xffc8b0, 2.5, 0xb0b0e0, 0x7a7090, 2], dark: .2, dim: .85 },
  day: { sky: [.80, .86, .88, .93, .90, .80, .56, .72, .84, .66, .78, .84, .30, .50, .70, .20, .30, .46, ...[0xf9f4f3, 0xfffdf5, 0xb0bccb, 0xc5cad6].flatMap(rgb)], light: [0xfff2dc, 3.6, 0xbcd0e8, 0x8a8878, 2.2], dark: 0, dim: 1 },
}
export const DAY = 720 // seconds from one golden hour to the next
const TIMES = [ // when, look, height of the sun and of the moon
  [0, 'golden', .19, -.4], [100, 'golden', .1, -.4], [150, 'sunset', .03, -.4], [200, 'dusk', -.06, -.05], [250, 'night', -.4, .13], [450, 'night', -.4, .2],
  [500, 'dawn', .05, .05], [560, 'day', .42, -.4], [650, 'day', .42, -.4], [DAY, 'golden', .19, -.4],
]
const skyNow = new Float32Array(39) // the ten colours above, then the sun's direction, the moon's, and [dark, dim, storm]
for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms.fogColor) s.uniforms.sky = { value: skyNow } // every fogged material shares this one array
export const skyUniform = { value: skyNow }
// Sky colour doubles as fog colour, so terrain melts into the sky behind it.
export const SKY = /* glsl */`
uniform vec3 sky[13];
vec3 skyCol(vec3 d){
  float y=max(d.y,0.), s=max(dot(normalize(d.xz+1e-5),normalize(vec2(${LOW.x.toFixed(4)},${LOW.y.toFixed(4)}))),0.);
  vec3 c=mix(sky[0],sky[1],s*s);
  c=mix(c,mix(sky[2],sky[3],s*s*s),smoothstep(.02,.3,y));
  c=mix(c,sky[4],smoothstep(.2,.75,y));
  return pow(c,vec3(2.2));
}`
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif'
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogP=transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif'
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogNear;uniform float fogFar;varying vec3 vFogP;${SKY}\n#endif`
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
float fogD=length(vFogP);
gl_FragColor.rgb=mix(gl_FragColor.rgb,sky[5],smoothstep(300.,1900.,fogD)*.42); // violet air before the sky takes over
gl_FragColor.rgb=mix(gl_FragColor.rgb,skyCol(vFogP/fogD),smoothstep(fogNear,fogFar,fogD));
#endif`

// Sampled from the reference art, plus a few saturated leaf, sea and fire tones
const PALETTE = `f9f4f3 dbd2d0 e9c49b cfada1 6e9eab d18f67 a1c0c6 906752 9f8178 b39ca5 4d7792 cf604e b36852 834c4c 8b8396 817275 686077
5f6367 585269 4c495d 4a3b53 375982 a54d45 664f53 78605b 713649 8b403f 65364d 583652 713a30 5b393f 3f3958 32496e 39395a 303e4b 333045 482c28 242133 1d1a2c 110f1c
f3e4cf f5d6a1 cbd5db eecd9a e7c499 e6c8b2 d5b19f dfb893 d7b5ad ceb084 9eb6bc cea9a8 c19da5 bfa873 c48661 b295a7 b4998e a79071 a089a4 9d8887 7197a5 9380a1 9f7960 b16152
958076 857695 8c6555 6f6e84 507392 55597a 425f85 964748 743a45 4e4e6a 34507a 3b436d 273663 2a3d6b 202f5b 1c2850 181d39
c4402f d9542f 8f2a30 e08a35 d9a93c 7d8a4a 5a6b3f 3d5443 2e4a48 4fa0ae 7cc7c4 2f6f96 b0a45c e0603c f08a50 ffe9a0 fffdf5 c5cad6 8f95ab 5d6280
f7e2b8 efcf98 e2b67c c99a68 b07f55 96683f 7d5540 5c3f3a 8fd6cc 5cb9b8 bfe6da
fcc566 f8b552 f2a24c f6d08c eebb7a e8a566 dc9058`.split(/\s+/).map(h => [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)))
const LUT = 48 // nearest-palette lookup cube, so the screen pass costs one texture read
const cube = new Uint8Array(LUT ** 3 * 4)
for (let b = 0, n = 0; b < LUT; b++) for (let g = 0; g < LUT; g++) for (let r = 0; r < LUT; r++, n += 4) {
  const k = 255 / (LUT - 1); let best = 1e9, o
  for (const p of PALETTE) { const x = r * k - p[0], y = g * k - p[1], z = b * k - p[2], m = x * x + 1.6 * y * y + .8 * z * z; if (m < best) { best = m; o = p } }
  cube.set(o, n); cube[n + 3] = 255
}
const lut = new THREE.Data3DTexture(cube, LUT, LUT, LUT); lut.needsUpdate = true

export const canvas = document.getElementById('gl')
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(1)
renderer.setSize(W, H, false)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.BasicShadowMap

export const scene = new THREE.Scene()
scene.fog = new THREE.Fog(0xffffff, 500, 2750)
export const camera = new THREE.PerspectiveCamera(45, W / H, .5, 4000)

const sun = new THREE.DirectionalLight(0xffdcb4, 3.3)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.bias = -0.0009
Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 1, far: 900 })
const air = new THREE.HemisphereLight()
scene.add(sun, sun.target, air)
export const clock = { t: 0, dark: 0, dim: 1, storm: 0 } // storm: 0 to 1, set by storm.js; seconds since golden hour began; dark: how lit up lamps are; dim: how much light smoke catches
const mixed = new THREE.Color()
export function setClock(t) {
  t = clock.t = (t % DAY + DAY) % DAY
  let i = 0; while (t >= TIMES[i + 1][0]) i++
  const [t0, a, sun0, moon0] = TIMES[i], [t1, b, sun1, moon1] = TIMES[i + 1], A = LOOKS[a], B = LOOKS[b], k = (t - t0) / (t1 - t0), mix = (x, y) => x + (y - x) * k
  for (let j = 0; j < 30; j++) skyNow[j] = mix(A.sky[j], B.sky[j])
  const w = clock.storm; if (w) for (let j = 0; j < 30; j += 3) { const g = (skyNow[j] + skyNow[j + 1] + skyNow[j + 2]) / 3 * .62; for (let c = 0; c < 3; c++) skyNow[j + c] += (g * (.9 + c * .1) - skyNow[j + c]) * w * .8 }
  for (const [at, y] of [[30, mix(sun0, sun1)], [33, mix(moon0, moon1)]]) { const l = Math.hypot(1, y); skyNow[at] = LOW.x / l; skyNow[at + 1] = y / l; skyNow[at + 2] = LOW.y / l }
  skyNow[38] = w; skyNow[36] = clock.dark = mix(A.dark, B.dark); skyNow[37] = clock.dim = mix(A.dim, B.dim)
  const [s0, si, h0, g0, hi] = A.light, [s1, sj, h1, g1, hj] = B.light
  sun.color.set(s0).lerp(mixed.set(s1), k); sun.intensity = mix(si, sj) * (1 - w * .7); air.color.set(h0).lerp(mixed.set(h1), k); air.groundColor.set(g0).lerp(mixed.set(g1), k); air.intensity = mix(hi, hj) * (1 - w * .15)
}
setClock(0)
export function aimSun(c, half = 420) { // half: how far the shadow map reaches, small for close-ups
  const k = sun.shadow.camera; if (k.right !== half) { k.left = k.bottom = -half; k.right = k.top = half; k.updateProjectionMatrix() }
  const s = half / 1024 * 16 // move in coarse steps so shadow edges do not crawl
  sun.target.position.set(Math.round(c.x / s) * s, Math.round(c.y / s) * s, Math.round(c.z / s) * s)
  sun.position.copy(sun.target.position).addScaledVector(SUN, 420)
}

export const skyTime = { value: 0 }
const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  uniforms: { time: skyTime, sky: skyUniform },
  fragmentShader: `varying vec3 d;uniform float time;${NOISE}${SKY}
  void main(){
    vec3 n=normalize(d),c=skyCol(n);float s=dot(n,sky[10]),mo=dot(n,sky[11]),dark=sky[12].x;
    if(dark>.05&&n.y>.02){ // stars: one here and there in a grid, each about a pixel
      vec2 g=n.xz/(n.y+.35)*95.;float h=hs(floor(g));
      if(h>.955&&length(fract(g)-.5)<.24)c=mix(c,mix(hex(0x7197a5),hex(0xfffdf5),step(.985,h)),dark*smoothstep(.02,.2,n.y));
    }
    // Brushed cirrus: noise stretched along one wind direction on a flat cloud deck
    vec2 p=n.xz/(max(n.y,0.)+.1);p=mat2(.88,.47,-.47,.88)*p;p.x+=time*.004;
    float a=vn(vec2(p.x*.5,p.y*5.))*.55+vn(vec2(p.x*1.1+7.,p.y*13.))*.3+vn(vec2(p.x*2.6,p.y*31.))*.15;
    float m=vn(p*.55+3.)*.35,q=a+m-.17,up=smoothstep(.03,.16,n.y);
    vec3 lit=pow(mix(sky[6],sky[7],smoothstep(.2,.95,max(s,mo*dark))),vec3(2.2)),dim=pow(mix(sky[8],sky[9],smoothstep(.1,.9,s)),vec3(2.2));
    c=mix(c,dim,smoothstep(.47,.4,q)*up*.55);
    c=mix(c,lit,smoothstep(.54,.6,q)*up*.8);
    c=mix(c,mix(lit,hex(0xf3e4cf),.6*(1.-dark)),smoothstep(.66,.69,q)*up*.8);
    float up2=smoothstep(-.02,.0,n.y);
    c=mix(c,hex(0x55597a),smoothstep(.985,.9985,mo)*.6*dark);
    if(mo>.9986&&n.y>0.)c=vn(n.xy*70.+3.)>.62?hex(0xc5cad6):hex(0xfffdf5);
    c=mix(c,hex(0xf5d6a1),smoothstep(.985,.9925,s)*.9*up2);
    if(s>.9938&&n.y>0.)c=n.y>.128?hex(0xfffdf5):mix(hex(0xf9ecd0),hex(0xf5d6a1),step(.5,fract(n.y*85.))*.6);
    gl_FragColor=vec4(mix(c,skyCol(n),sky[12].z*.95),1.);}`, // a storm hides the sun and everything else up there
}))
sky.renderOrder = -10
sky.frustumCulled = false
scene.add(sky)

const target = new THREE.WebGLRenderTarget(W, H, {
  type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
})
const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: {
    t: { value: target.texture },
    lut: { value: lut },
  },
  vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `precision highp sampler3D;uniform sampler2D t;uniform sampler3D lut;${NOISE}
  float jet(ivec2 p){return step(abs(texelFetch(t,clamp(p,ivec2(0),textureSize(t,0)-1),0).a-.5),.02);} // tools and decor write alpha .5
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    vec3 c=pow(clamp(texelFetch(t,p,0).rgb,0.,1.),vec3(1./2.2));
    if(jet(p)<.5&&jet(p+ivec2(1,0))+jet(p-ivec2(1,0))+jet(p+ivec2(0,1))+jet(p-ivec2(0,1))>0.)c=vec3(.08,.07,.13);
    c+=(bayer(gl_FragCoord.xy)-.5)*.034;
    gl_FragColor=vec4(texelFetch(lut,ivec3(clamp(c,0.,1.)*${LUT - 1}.+.5),0).rgb,1.);
  }`,
}))
post.frustumCulled = false
const postScene = new THREE.Scene().add(post)

export function resize(w, h) {
  const s = h > w ? w / 360 : Math.min(w / 640, h / 360)
  W = Math.min(1280, Math.round(w / s)); H = Math.min(900, Math.round(h / s))
  renderer.setSize(W, H, false); target.setSize(W, H); camera.aspect = W / H
}

export const passes = [] // drawn before the picture itself, each given the level of detail
export const stats = { calls: 0, triangles: 0 }
export const warm = () => { renderer.setRenderTarget(target); renderer.compile(scene, camera); renderer.setRenderTarget(null) } // build every shader up front, so the first explosion does not stutter
let odd = false
renderer.shadowMap.autoUpdate = false
export function render(level = 0) { // level: detail, 0 is full
  odd = !odd; renderer.shadowMap.needsUpdate = level < 1 || odd // redrawing the shadows is about half of all the drawing, so phones do it every other frame
  if (level > 1 && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; renderer.shadowMap.needsUpdate = true }
  sky.position.copy(camera.position)
  for (const p of passes) p(level)
  renderer.setRenderTarget(target)
  renderer.render(scene, camera)
  stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles
  renderer.setRenderTarget(null)
  renderer.render(postScene, camera)
}
