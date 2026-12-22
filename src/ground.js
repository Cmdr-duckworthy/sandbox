// One surface shows sand and water together, as in pixel-jet: the sandbox grid reads the simulation from two textures, and rings around it carry the same surface out to the horizon.
import * as THREE from 'three'
import { scene, NOISE, skyTime } from './render.js'
import { N, HALF, riverLevel } from './beaches.js'
import * as sim from './sim.js'

const heights = new Float32Array(N * N * 4), marks = new Uint8Array(N * N * 4) // sand and water now, then one step ago; dampness, packing, foam
const tex = (d, f, t, filter) => Object.assign(new THREE.DataTexture(d, N, N, f, t), { minFilter: filter, magFilter: filter, needsUpdate: true })
const heightTex = tex(heights, THREE.RGBAFormat, THREE.FloatType, THREE.NearestFilter), markTex = tex(marks, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter)
export const cursor = new THREE.Vector4(0, 0, 0, 0) // x, z, radius, and how strongly the ring shows
const ats = new Float32Array(8)
export const u = { hTex: { value: heightTex }, mTex: { value: markTex }, time: skyTime, seaT: { value: new THREE.Vector3() }, cursor: { value: cursor }, rolls: { value: ats }, shapes: { value: sim.shapes }, drift: { value: 0 }, blend: { value: 1 } } // seaT: time, tide and swell

const COMMON = `uniform sampler2D hTex,mTex;uniform float time,drift,blend;uniform vec3 seaT;uniform vec4 cursor,rolls[2],shapes[2];
const float HALF=${HALF.toFixed(1)};const int LAST=${N - 1};
vec2 cellAt(ivec2 p){vec4 c=texelFetch(hTex,clamp(p,ivec2(0),ivec2(LAST)),0);return mix(c.ba,c.rg,blend);}
float topAt(ivec2 p){vec2 c=cellAt(p);return c.r+c.g;}
float swell(vec2 p){float t=seaT.x,h=-${sim.REST},a;${sim.TRAINS.map(([kz, kx, w, high, r1, r2], n) => { const f = v => v.toFixed(4); return `
  a=.5+.5*sin(p.y*${f(kz)}+p.x*(${f(kx)})-t*${f(w)}+${f(n * 2.4)}+sin(p.x*.023+t*.19+${f(n)})*.9);h+=max(0.,.42+.95*sin(t*${f(r1)}+p.x*.011+${f(n * 1.9)})*sin(t*${f(r2)}-p.x*.017+${f(n * 4.1)}))*${f(high)}*a*a*a;` }).join('')}
  h*=seaT.z;float b=0.;for(int i=0;i<2;i++){vec4 r=rolls[i];float d=p.y-r.x-p.x*r.z-sin(p.x*.03+r.w)*5.,k=d/(d>0.?shapes[i].x:shapes[i].y);b+=r.y*(.8+.2*sin(p.x*.021+r.w*2.))*exp(-k*k);}
  return seaT.y+h+b*(1.-smoothstep(-110.,-50.,p.y));}`
// Where a vertex sits. Ring vertices start out equal to the edge of the grid, then ease into the open sea and hills
const PLACE = `
#ifdef RING
  vec2 e2=clamp(position.xz,-HALF,HALF);float away=length(position.xz-e2),k2=smoothstep(0.,46.,away);
  vec2 c2=cellAt(ivec2(e2+HALF+.5));float open2=max(swell(position.xz),extra.y);
  float lv=c2.g>0.?mix(c2.r+c2.g,open2,k2):away<.5?-99.:open2;float sd=mix(c2.r,extra.x,k2);
  vec3 spot=vec3(position.x,max(sd,lv),position.z);
#else
  ivec2 p2=ivec2(position.xz+HALF+.5);vec2 c2=cellAt(p2);vec3 spot=vec3(position.x,c2.r+c2.g,position.z);float lip=0.;
  if(c2.g>1.)for(int i=0;i<2;i++)if(shapes[i].z>0.&&abs(position.z-rolls[i].x-position.x*rolls[i].z)<45.){ // the top of a plunging wave is thrown forward over its own foot
    float drop=spot.y-topAt(p2+ivec2(0,7));lip=max(lip,shapes[i].z*smoothstep(3.,8.,drop)*smoothstep(1.,4.,c2.g)*(1.-smoothstep(3.,5.5,seaT.y-c2.r)));}
  spot.z+=lip*8.;spot.y-=lip*lip*1.2;
#endif`

const FRAG = `
  vec3 p=vW,view=vW-cameraPosition;float dist=length(view);
  float sandY,level,damp,packed,foam;
#ifdef RING
  sandY=vS.x;level=vS.y;foam=0.;packed=0.;damp=clamp(.62-(sandY-seaT.y)*.075,.06,1.);if(level>sandY)damp=1.;
#else
  vec2 g2=vG.xy+HALF;ivec2 b2=ivec2(floor(g2));vec2 f2=g2-vec2(b2);float ws=0.,ls=0.;sandY=0.;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){vec2 c=cellAt(b2+ivec2(i,j));float w=(i==0?1.-f2.x:f2.x)*(j==0?1.-f2.y:f2.y);sandY+=c.r*w;if(c.g>.01){ws+=w;ls+=w*(c.r+c.g);}}
  level=ws>.001?ls/ws:-99.;if(ws<.999&&p.y>level+.3)level=-99.; // water never climbs the wall beside it
  vec4 mk=texture2D(mTex,(g2+.5)/${N}.);damp=mk.r;packed=mk.g;foam=max(mk.b,smoothstep(.82,1.,vG.z)*.8);
#endif
  float deep=level-sandY,up=clamp(vUp,0.,1.);float fine=1.-smoothstep(60.,240.,dist),close=1.-smoothstep(14.,70.,dist);
  float steep=0.;
#ifndef RING
  vec3 flatN=normalize(cross(dFdx(p),dFdy(p)));steep=(1.-smoothstep(.6,.8,abs(flatN.y)));
#endif
  vec3 c;
  // Sand: warm broad strokes, ripples, then single grains once the camera is close
  float broad=vn(p.xz/19.)*.6+vn(p.xz/vec2(5.,8.))*.4,grain=hs(floor(p.xz*4.)+floor(p.y*4.)*17.),speck=hs(floor(p.xz*13.)+floor(p.y*13.)*31.);
  vec3 dry=mix(hex(0xf0d3a0),hex(0xdcab74),smoothstep(.32,.7,broad)),moist=mix(hex(0xcb9c6c),hex(0xa87848),smoothstep(.3,.72,broad));
  float rip=sin(p.z*1.15+vn(p.xz/9.)*7.+p.x*.22);dry=mix(dry,hex(0xf9e6bd),smoothstep(.72,.95,rip)*.5*fine*(1.-packed)*(1.-steep));
  float dampK=smoothstep(.2,.8,damp+(broad-.5)*.22);
  c=mix(dry,moist,dampK*(1.-.55*packed));
  c*=1.+(grain-.5)*.17*fine+(speck-.5)*.24*close;
  if(speck>.985)c=mix(c,speck>.9925?hex(0xfffdf5):hex(0x7d5540),close*.8);
  c=mix(c,c*(.84+.2*step(.42,fract(p.y*.62+vn(p.xz/5.)*.7))),steep*fine*.75); // packed layers show on cut faces
  c=mix(c,c*vec3(1.03,1.,.95),packed*.6);
#ifdef RING
  float dab=vn(p.xz/vec2(9.,15.)+p.y/11.),b=vn(p.xz/38.),h=sandY;
  vec3 grass=mix(hex(0x8f9150),hex(0xb9a55c),smoothstep(.3,.7,b+(dab-.5)*.5));grass=mix(grass,hex(0x6d7d48),smoothstep(.62,.7,dab)*.6);
  float off=max(abs(p.x),abs(p.z))-HALF;c=mix(c,grass,smoothstep(11.,18.,h+(b-.5)*12.+(dab-.5)*6.)*smoothstep(20.,110.,off+(dab-.5)*50.));
  float stroke=vn(vec2(p.x/40.+p.y/18.,p.z/40.-p.y/30.))*.6+vn(vec2(p.x/13.-p.y/7.,p.z/13.+p.y/9.))*.4;
  vec3 rock=mix(hex(0x5d5882),hex(0xa99ab4),smoothstep(.3,.68,stroke));rock=mix(rock,hex(0xcfada1),smoothstep(.66,.7,stroke)*.5);
  vec3 wood=mix(hex(0x8a4a30),hex(0xb0603a),smoothstep(.35,.7,vn(p.xz/17.)));wood=mix(wood,hex(0x5a6b3f),smoothstep(.55,.62,vn(p.xz/70.+4.)));
  c=mix(c,wood,smoothstep(30.,46.,h+(b-.5)*20.)*.85);
  c=mix(c,rock,(1.-smoothstep(.76,.86,up+(dab-.5)*.12))*step(20.,h));c=mix(c,rock,smoothstep(150.,210.,h+b*60.));
#endif
  vec3 look=normalize(view),toSun=normalize(vec3(sky[10].x,max(sky[10].y,.05),sky[10].z));float sunny=max(dot(normalize(view.xz),normalize(toSun.xz)),0.);
  bool isWater=deep>.012;
  if(isWater){
    float brush=vn(vec2(p.x/90.,p.z/26.)+time*.03)*.6+vn(vec2(p.x/30.,p.z/9.)-time*.05)*.4,small=vn(vec2(p.x/7.+time*.25,p.z/2.6-time*.4)),d=deep+(brush-.5)*3.*smoothstep(1.,5.,deep)+(small-.5)*.5*smoothstep(.2,1.5,deep);
    vec3 sea=mix(hex(0x34608e),hex(0x24396a),smoothstep(.3,.7,brush));
    sea=mix(hex(0x3f86a0),sea,smoothstep(5.,13.,d));sea=mix(hex(0x5cb9b8),sea,smoothstep(2.2,6.5,d));sea=mix(hex(0x9edcd0),sea,smoothstep(.3,3.2,d));
    c=mix(c*.92,sea,smoothstep(-.1,1.15,deep)*.86+.06);
    c=mix(c,mix(hex(0x7cc7c4),hex(0xdbe4ee),.3),smoothstep(.62,.7,small)*fine*.35*smoothstep(.1,.6,deep));
    float lod=exp2(floor(log2(max(dist,40.)/90.)));vec2 cell=floor(p.xz/(lod*vec2(2.4,.8)));
    float tw=hs(cell+floor(time*2.5+hs(cell+3.)*7.)*.61),path=smoothstep(.9,1.,sunny)*smoothstep(50.,500.,dist);path*=path;
    c=mix(c,skyCol(reflect(look,vec3(0.,1.,0.))),(.04+.26*pow(1.-abs(look.y),3.))*smoothstep(.05,.6,deep));
    if(tw>.991-.2*path)c=mix(hex(0xdbe4ee),hex(0xffe9c0),max(path,.4));
    float face=smoothstep(3.,6.,deep)*steep;c=mix(c,mix(hex(0x2f7f92),hex(0x6fd0c4),smoothstep(.35,.65,vn(vec2(p.x/7.,p.y/2.2-time*1.5)))),face*.75); // light comes through the steep face of a breaker
    vec2 slow=vec2(time*.2,-time*.5);float lace=vn(p.xz/1.7+slow),lace2=vn(p.xz/.8+9.);
    for(int i=0;i<2;i++){float d=p.z-rolls[i].x-p.x*rolls[i].z,w=rolls[i].y>0.?smoothstep(-34.,-14.,d)*(1.-smoothstep(12.,26.,d)):0.;if(w>0.){vec2 q=vec2(p.x,d+p.y*.8);lace=mix(lace,vn(q/1.7+slow),w);lace2=mix(lace2,vn(q/.8+9.),w);}} // white water travels with its wave
    float f=foam+(1.-smoothstep(.03,.34,deep))*(.5+.35*sin(time*.7+p.x*.05+brush*6.));
#ifdef RING
    f=(1.-smoothstep(.2,.8,deep))*.8;if(sin(deep*3.2+time*1.1+brush*7.)>.93&&deep<3.)f=1.;
#endif
    if(f*(.62+.6*lace+.25*lace2)>.55)c=mix(hex(0xf9f4f3),hex(0xcfe6e2),step(f*(.62+.6*lace),.6+.32*smoothstep(.45,.9,foam)));
  }else{
    // Wet sheen: soaked flat sand mirrors the sky, with a sparkle here and there
    float sheen=smoothstep(.72,.98,damp)*(1.-steep)*smoothstep(.75,.95,up);
    c=mix(c,skyCol(reflect(look,normalize(vec3(0.,1.,0.)+vec3(small3(p.xz)*.12,0.,0.)))),sheen*(.16+.5*pow(1.-abs(look.y),2.)));
    vec2 sc=floor(p.xz*(dist<60.?3.:1.));float s=hs(sc+floor(time*1.6+hs(sc+5.)*9.)*.37);
    if(s>.9975-.004*sheen-.003*smoothstep(.8,1.,sunny)&&fine>.2)c=mix(c,hex(0xfffdf5),.55+.45*sheen);
  }
  float cs=smoothstep(.5,.66,vn(p.xz/170.+vec2(drift*.6,drift*.2))*.7+vn(p.xz/60.+drift)*.3);c*=1.-.3*cs*(1.-sky[12].x); // cloud shadows
  float mark=0.;
#ifndef RING
  if(cursor.w>0.){float r=length(p.xz-cursor.xy),w=max(.28,dist*.0021);if(abs(r-cursor.z)<w&&fract(atan(p.z-cursor.y,p.x-cursor.x)*2.5465+time*.4)<.62)mark=1.;}
#endif
  if(mark>0.){c=hex(0xfffdf5);totalEmissiveRadiance+=c*.45;}
  if(isWater){float own=.58*(1.-.55*sky[12].x)*smoothstep(0.,1.2,deep);totalEmissiveRadiance+=c*own;c*=1.-own*.9;} // the sea keeps its own blue under a golden sky
  diffuseColor.rgb=c;`

function material(ring) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), defs = ring ? '#define RING\nattribute vec2 extra;varying vec2 vS;\n' : ''
  m.customProgramCacheKey = () => 'ground' + ring // three.js would otherwise take both for the same shader
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${defs}varying vec3 vW,vG;varying float vUp;${COMMON}`)
      .replace('#include <beginnormal_vertex>', PLACE + (ring ? '\nvS=vec2(sd,lv);vec3 objectNormal=normal;if(lv>sd||away<30.)objectNormal=vec3(0.,1.,0.);'
        : '\nvec3 objectNormal=normalize(vec3(topAt(p2-ivec2(1,0))-topAt(p2+ivec2(1,0)),2.,topAt(p2-ivec2(0,1))-topAt(p2+ivec2(0,1))));') + 'vUp=objectNormal.y;')
      .replace('#include <begin_vertex>', 'vec3 transformed=spot;vW=spot;' + (ring ? '' : 'vG=vec3(position.xz,lip);'))
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${ring ? '#define RING\nvarying vec2 vS;\n' : ''}varying vec3 vW,vG;varying float vUp;${COMMON}${NOISE}\nfloat small3(vec2 p){return vn(p*.6)-.5;}`)
      .replace('#include <normal_fragment_begin>', ring ? 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;' : `vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;
        {vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(dot(fn,vViewPosition)<0.)fn=-fn;normal=normalize(mix(normal,fn,(1.-smoothstep(.66,.86,vUp))));}`)
      .replace('#include <color_fragment>', FRAG)
      .replace('#include <dithering_fragment>', ring ? '' : 'if(mark>0.)gl_FragColor.a=.5;')
  }
  return m
}
const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
depth.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + COMMON).replace('#include <begin_vertex>', PLACE + '\nvec3 transformed=spot;') }

const pos = new Float32Array(N * N * 3), index = new Uint32Array((N - 1) * (N - 1) * 6)
for (let j = 0, i = 0, k = 0; j < N; j++) for (let x = 0; x < N; x++, i++) {
  pos[i * 3] = x - HALF; pos[i * 3 + 2] = j - HALF
  if (x < N - 1 && j < N - 1) { index.set((x + j) & 1 ? [i, i + N, i + 1, i + 1, i + N, i + N + 1] : [i, i + N, i + N + 1, i, i + N + 1, i + 1], k); k += 6 } // the diagonals alternate, so round towers look the same from every side
}
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(index, 1))
geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * N * 3), 3))
export const box = new THREE.Mesh(geo, material(false)); Object.assign(box, { frustumCulled: false, castShadow: true, receiveShadow: true, customDepthMaterial: depth }); scene.add(box)

const PER = (N - 1) * 4, STEPS = [1]; while (STEPS.at(-1) < 17) STEPS.push(STEPS.at(-1) * 1.075 + .012)
const edge = i => { const s = Math.floor(i / (N - 1)) % 4, t = i % (N - 1); return s === 0 ? [t, 0] : s === 1 ? [N - 1, t] : s === 2 ? [N - 1 - t, N - 1] : [0, N - 1 - t] }
const ringGeo = new THREE.BufferGeometry(), RV = PER * STEPS.length
{
  const p = new Float32Array(RV * 3), ix = new Uint32Array(PER * (STEPS.length - 1) * 6)
  for (let r = 0, i = 0; r < STEPS.length; r++) for (let k = 0; k < PER; k++, i++) { const [x, z] = edge(k); p[i * 3] = (x - HALF) * STEPS[r]; p[i * 3 + 2] = (z - HALF) * STEPS[r] }
  for (let r = 0, n = 0; r < STEPS.length - 1; r++) for (let k = 0; k < PER; k++, n += 6) { const a = r * PER + k, b = r * PER + (k + 1) % PER; ix.set([a, b, a + PER, b, b + PER, a + PER], n) }
  ringGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); ringGeo.setIndex(new THREE.BufferAttribute(ix, 1))
  ringGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(RV * 3), 3)); ringGeo.setAttribute('extra', new THREE.BufferAttribute(new Float32Array(RV * 2), 2))
}
const ring = new THREE.Mesh(ringGeo, material(true)); ring.frustumCulled = false; ring.receiveShadow = true; scene.add(ring)

export function setBeach(b) { // work out the scenery around a new beach
  const { position: p, normal: q, extra: e } = ringGeo.attributes, n = new THREE.Vector3()
  for (let i = 0; i < RV; i++) {
    const x = p.array[i * 3], z = p.array[i * 3 + 2], h = b.height(x, z), d = 4
    e.array[i * 2] = h; e.array[i * 2 + 1] = riverLevel(b, x, z)
    n.set(h - b.height(x + d, z), d, h - b.height(x, z + d)).normalize().toArray(q.array, i * 3)
  }
  q.needsUpdate = e.needsUpdate = true
}
export function upload() {
  const { sand, water, wet, pack, foam } = sim
  for (let i = 0, j = 0, k = 0; i < sim.SIZE; i++, j += 4, k += 4) { heights[j + 2] = heights[j]; heights[j + 3] = heights[j + 1]; heights[j] = sand[i]; heights[j + 1] = water[i]; marks[k] = wet[i] * 255; marks[k + 1] = pack[i] * 255; marks[k + 2] = foam[i] * 255 }
  heightTex.needsUpdate = markTex.needsUpdate = true
}
export function between(k) { // the simulation moves in steps; the picture glides from the last one to the newest. k: how far along
  const late = (1 - k) * sim.DT; u.blend.value = k; u.seaT.value.set(sim.sea.t - late, sim.sea.tide, sim.sea.swell); ats.set(sim.ats); ats[0] -= late * sim.PACE; ats[4] -= late * sim.PACE
}
