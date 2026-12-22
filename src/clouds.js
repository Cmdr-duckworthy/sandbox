// Clouds with real depth. A small pass marches rays through a repeating block of noise and keeps three numbers per pixel: how lit, how thick, how far.
// A full-size quad inside the scene then colours them, breaks the edges into dither, and writes their distance, so jets, trails and smoke pass in front and behind like anything else.
import * as THREE from 'three'
import { scene, camera, renderer, clock, passes, skyUniform, NOISE, SKY, W, H } from './render.js'

export const sky = { drift: 0, flash: new THREE.Vector4(0, 0, 0, 0) } // drift: how far the wind has carried them; flash: where lightning is lighting them up, and how much
const N = 32, SPAN = 8192 // SPAN: after this much drift everything repeats
const cells = (n, seed) => { // rounded blobs on an n by n by n grid that tiles
  const hash = (x, y, z, k) => { const s = Math.sin((x + n) % n * 127.1 + (y + n) % n * 311.7 + (z + n) % n * 74.7 + k * 53.3 + seed) * 43758.5453; return s - Math.floor(s) }
  const pts = new Float32Array(n ** 3 * 3); for (let i = 0; i < n ** 3; i++) for (let k = 0; k < 3; k++) pts[i * 3 + k] = hash(i % n, Math.floor(i / n) % n, Math.floor(i / n / n), k)
  return (x, y, z) => {
    x *= n; y *= n; z *= n; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let best = 9
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const i = ((X + a + n) % n + (Y + b + n) % n * n + (Z + c + n) % n * n * n) * 3, dx = X + a + pts[i] - x, dy = Y + b + pts[i + 1] - y, dz = Z + c + pts[i + 2] - z
      best = Math.min(best, dx * dx + dy * dy + dz * dz)
    }
    return 1 - Math.min(1, Math.sqrt(best))
  }
}
const a = cells(4, 1), b = cells(8, 2), c = cells(13, 3), data = new Uint8Array(N ** 3 * 2)
for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, w = z / N; data[i++] = 255 * (a(u, v, w) * .65 + b(u, v, w) * .35); data[i++] = 255 * (b(u, w, v) * .45 + c(u, v, w) * .55) }
const noise = new THREE.Data3DTexture(data, N, N, N); Object.assign(noise, { format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, needsUpdate: true })

const PUFF = `float low,high;
float puff(vec3 p,bool fine){
  float h=(p.y-low)/(high-low);if(h<0.||h>1.)return 0.;
  vec3 q=vec3(p.x+drift,p.y,p.z);
  float c=texture(n3,vec3(q.x/4096.,.37,q.z/4096.)).r+texture(n3,vec3(q.x/8192.+.5,.71,q.z/8192.)).r*.6; // where the clouds are
  c=smoothstep(.62-storm*.22,.92-storm*.24,c);if(c<.02)return 0.;
  float s=texture(n3,vec3(q.x,q.y*1.25,q.z)/1024.).r;if(fine)s=s*.72+texture(n3,vec3(q.x,q.y*1.1,q.z)/341.3333).g*.34;
  float top=mix(.25,1.,c);
  return clamp((s+c*.45-.72-smoothstep(top*.35,top,h)*.55)*9.,0.,1.)*smoothstep(0.,.05,h-storm*(.3-s*.45));
}
void layer(){low=mix(430.,370.,storm);high=mix(800.,1120.,storm);}`
const RAY = 'varying vec3 ray;uniform mat4 unproject,world;void main(){vec4 v=unproject*vec4(position.xy,1.,1.);ray=mat3(world)*(v.xyz/v.w);gl_Position=vec4(position.xy,0.,1.);}'
const shared = { unproject: { value: camera.projectionMatrixInverse }, world: { value: camera.matrixWorld }, storm: { value: 0 }, flash: { value: sky.flash } }
const small = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
const march = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  vertexShader: `precision highp sampler3D;varying float inside;uniform sampler3D n3;uniform vec3 eye;uniform float drift,storm;${PUFF}${RAY.replace('main(){', 'main(){layer();inside=0.;for(int i=0;i<8;i++)inside+=puff(eye+60.*(vec3(i&1,(i>>1)&1,i>>2)*2.-1.),false)/8.;')}`,
  uniforms: { ...shared, n3: { value: noise }, eye: { value: new THREE.Vector3() }, drift: { value: 0 }, light: { value: new THREE.Vector3() }, steps: { value: 32 } },
  fragmentShader: `precision highp sampler3D;varying vec3 ray;varying float inside;uniform sampler3D n3;uniform vec3 eye,light;uniform float drift,storm,steps;uniform vec4 flash;${NOISE}
  ${PUFF}
  void main(){
    layer();
    vec3 d=normalize(ray);float t0=0.,t1=2700.;
    if(abs(d.y)<1e-3)d.y=1e-3;
    float a=(low-eye.y)/d.y,b=(high-eye.y)/d.y;t0=max(min(a,b),0.);t1=min(max(a,b),2700.);
    float t=t0,thick=0.,lit=0.,far=2700.,glow=0.;
    if(t1>t0){
      float grow=.075*32./steps;t+=(12.+t*grow)*bayer(gl_FragCoord.xy);
      for(int i=0;i<40;i++){
        if(float(i)>=steps||t>t1||thick>.96)break;
        vec3 p=eye+d*t;float len=12.+t*grow,m=puff(p,true);
        if(m>.01){
          float sh=puff(p+light*45.,false)*.8+puff(p+light*110.,false)*.5; // what stands between here and the light
          float h=(p.y-low)/(high-low),l=exp(-sh*1.9)*.75+h*.45*(1.-storm*.4);
          float o=(1.-exp(-m*len*.034))*smoothstep(30.,230.+storm*350.,t)*(1.-thick); // thins out around you, and all of it turns to a veil while you are inside, so nobody is blind for long
          lit+=l*o;vec3 e=p-flash.xyz;glow+=o*flash.w*exp(-dot(e,e)/160000.);thick+=o;if(thick>.3&&far>2699.)far=t;
        }
        t+=len*(m>.01?.75:1.15);
      }
    }
    gl_FragColor=vec4(thick>0.?lit/thick:0.,thick*(1.-.55*smoothstep(0.,.5,inside)),far,thick>0.?glow/thick:0.);
  }`,
}))
march.frustumCulled = false
const marchScene = new THREE.Scene().add(march)
const show = new THREE.Mesh(march.geometry, new THREE.ShaderMaterial({
  transparent: true, blending: THREE.NoBlending, vertexShader: RAY, uniforms: { ...shared, sky: skyUniform, t: { value: small.texture }, size: { value: new THREE.Vector2() }, deep: { value: new THREE.Vector2() }, ahead: { value: new THREE.Vector3() } },
  fragmentShader: `varying vec3 ray;uniform sampler2D t;uniform vec2 size,deep;uniform vec3 ahead;uniform float storm;uniform vec4 flash;${NOISE}${SKY}
  void main(){
    vec2 uv=gl_FragCoord.xy/size;vec4 c=texture2D(t,uv),n=texelFetch(t,ivec2(uv*vec2(textureSize(t,0))),0);
    float b=bayer(gl_FragCoord.xy);if(n.z>2699.||smoothstep(.3,.62,c.g)<b)discard;
    vec3 d=normalize(ray);float s=dot(d,sky[10]),mo=dot(d,sky[11]),dark=sky[12].x,near=smoothstep(.1,.95,max(s,mo*dark));
    vec3 lit=pow(mix(sky[6],sky[7],near),vec3(2.2)),dim=pow(mix(sky[8],sky[9],smoothstep(.1,.9,s)),vec3(2.2));
    float l=floor(clamp(n.r,0.,1.2)*5.+(b-.5)*.7+.5)/5.; // a few flat tones, dithered into each other
    vec3 k=mix(dim*.62,dim,smoothstep(.1,.45,l));k=mix(k,lit,smoothstep(.45,.8,l));k=mix(k,mix(lit,vec3(1.),.45*(1.-dark)),smoothstep(.85,1.05,l));
    k*=mix(vec3(1.),vec3(.78,.8,.86),storm);k+=vec3(.75,.8,1.)*n.a;
    k=mix(k,skyCol(d),smoothstep(900.,2650.,n.z)*.85);
    gl_FragColor=vec4(k,1.);
    float z=n.z*dot(d,ahead);gl_FragDepth=clamp((deep.x*z-deep.y)/z*.5+.5,0.,1.);
  }`,
}))
show.frustumCulled = false; show.renderOrder = -5; scene.add(show)

const LEVELS = [[2, 32], [2, 24], [3, 20], [4, 14]] // how much smaller than the picture, and how many steps, for each level of detail
passes.push(level => {
  const [k, steps] = LEVELS[level], w = Math.ceil(W / k), h = Math.ceil(H / k), u = march.material.uniforms, s = skyUniform.value, m = camera.projectionMatrix.elements
  if (small.width !== w || small.height !== h) small.setSize(w, h)
  camera.updateMatrixWorld(); u.eye.value.copy(camera.position); u.steps.value = steps; u.drift.value = sky.drift % SPAN; shared.storm.value = clock.storm
  const moon = s[31] < 0; u.light.value.set(s[moon ? 33 : 30], Math.max(.45, s[moon ? 34 : 31]), s[moon ? 35 : 32]).normalize()
  show.material.uniforms.size.value.set(W, H); show.material.uniforms.deep.value.set(-m[10], -m[14]); camera.getWorldDirection(show.material.uniforms.ahead.value)
  renderer.setRenderTarget(small); renderer.render(marchScene, camera)
})
