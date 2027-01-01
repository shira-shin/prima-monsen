import * as THREE from 'three';
export { THREE };
export const D = window.PRIMA_DATA, SIM = window.PRIMA_SIM;
export const S = 0.05;                        // 演算の1単位 = 5cm
export const TAU = Math.PI * 2;
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const PCOL = {}; export const PIDX = {};
D.principleOrder.forEach((k, i) => { PCOL[k] = new THREE.Color(D.inks[D.principles[k].ink].hex); PIDX[k] = i; });
const cc = new Map();
export const col = h => { if (!cc.has(h)) cc.set(h, new THREE.Color(h)); return cc.get(h); };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const U = { t: { value: 0 }, flash: { value: 0 }, flashDir: { value: V(1, .4, 0).normalize() } };

// pow の底が誤差で負になると黒い点（NaN）が出て、反射やにじみに広がる。ここで必ず塞ぐ
export const NOISE = /* glsl */`
#define pow(a,b) pow(max(a,0.),b)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm2(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn3(p);p=p*2.03+7.1;a*=.5;}return s;}
float ridge3(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*(1.-abs(2.*vn3(p)-1.));p=p*2.1+3.7;a*=.5;}return s;}
`;

// ─── 陣の図柄（原理ごとに違う幾何）。白で描き、色は使う側で付ける ───
const texCache = new Map();
export function circleTex(kind, size = 1024) {
  const key = kind + size;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), R = size / 2;
  let seed = [...kind].reduce((a, ch) => a * 31 + ch.charCodeAt(0) | 0, 7);
  const r = () => { seed = (seed * 1664525 + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 0xffff; };
  g.translate(R, R); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const ring = (rad, w = 2, a = 1) => { g.globalAlpha = a; g.lineWidth = w * size / 1024; g.beginPath(); g.arc(0, 0, rad * R, 0, TAU); g.stroke(); };
  const poly = (n, k, rad, w = 2, rot = 0, a = 1) => {
    g.globalAlpha = a; g.lineWidth = w * size / 1024;
    const gcd = (x, y) => y ? gcd(y, x % y) : x, loops = gcd(n, k);
    for (let l = 0; l < loops; l++) {
      g.beginPath();
      for (let i = 0; i <= n / loops; i++) { const t = rot - Math.PI / 2 + (l + i * k) / n * TAU; g.lineTo(Math.cos(t) * rad * R, Math.sin(t) * rad * R); }
      g.stroke();
    }
  };
  const ticks = (n, a, b, w = 1.5) => { g.globalAlpha = .8; g.lineWidth = w * size / 1024; for (let i = 0; i < n; i++) { const t = i / n * TAU, e = i % 5 ? b : b + (b - a) * .7; g.beginPath(); g.moveTo(Math.cos(t) * a * R, Math.sin(t) * a * R); g.lineTo(Math.cos(t) * e * R, Math.sin(t) * e * R); g.stroke(); } };
  // 読める者のいない文字
  const runes = (rad, h, n, w = 2.4) => {
    g.globalAlpha = .95; g.lineWidth = w * size / 1024;
    for (let i = 0; i < n; i++) {
      if (r() < .08) continue;
      g.save(); g.rotate(i / n * TAU); g.translate(0, -rad * R); g.scale(h * R, h * R); g.lineWidth = w / 512 / h * (size / size);
      g.beginPath();
      const px = [-.34, 0, .34], py = [-.5, -.17, .17, .5];
      g.moveTo(px[1], py[0]); g.lineTo(px[1], py[3]);
      const m = 2 + (r() * 3 | 0);
      for (let j = 0; j < m; j++) { g.moveTo(px[r() * 3 | 0], py[r() * 4 | 0]); g.lineTo(px[r() * 3 | 0], py[r() * 4 | 0]); }
      if (r() < .4) { g.moveTo(.18, py[1]); g.arc(0, py[1], .18, 0, TAU); }
      g.stroke(); g.restore();
    }
  };
  const orbs = (n, rad, s, rot = 0, fill = false) => { g.globalAlpha = 1; g.lineWidth = 2 * size / 1024; for (let i = 0; i < n; i++) { const t = rot - Math.PI / 2 + i / n * TAU; g.beginPath(); g.arc(Math.cos(t) * rad * R, Math.sin(t) * rad * R, s * R, 0, TAU); fill ? g.fill() : g.stroke(); } };
  g.shadowColor = '#fff'; g.shadowBlur = 7 * size / 1024;
  const draw = {
    base() { ring(.97, 4); ring(.94, 1.5, .8); runes(.885, .05, 60); ring(.83, 1.5, .8); ring(.81, 3); ticks(120, .955, .963); },
    motion() { ring(.78, 2); for (let k = 0; k < 6; k++) { g.globalAlpha = 1; g.lineWidth = 3 * size / 1024; g.beginPath(); for (let i = 0; i <= 60; i++) { const q = i / 60, t = k / 6 * TAU + q * 2.5, e = (.14 + q * .62) * R; g.lineTo(Math.cos(t) * e, Math.sin(t) * e); } g.stroke(); } ring(.14, 3); poly(3, 1, .3, 2); orbs(6, .77, .018, .1, true); ticks(72, .7, .73); },
    bind() { ring(.78, 2); poly(6, 1, .76, 3); poly(6, 2, .76, 2); poly(6, 1, .44, 3, Math.PI / 6); orbs(6, .6, .075); orbs(6, .6, .03, 0, true); ring(.25, 3); poly(6, 1, .24, 2); orbs(12, .36, .036); },
    divide() { ring(.78, 2); poly(7, 3, .76, 2.5); poly(7, 2, .5, 1.6); for (let i = 0; i < 21; i++) { const t = i / 21 * TAU; g.lineWidth = 2 * size / 1024; g.globalAlpha = .9; g.beginPath(); let q = .2; g.moveTo(Math.cos(t) * q * R, Math.sin(t) * q * R); while (q < .74) { q += .09 + r() * .07; const j = t + (r() - .5) * .14; g.lineTo(Math.cos(j) * q * R, Math.sin(j) * q * R); } g.stroke(); } ring(.18, 4); },
    convert() { ring(.78, 2); poly(3, 1, .76, 3); poly(3, 1, .76, 3, Math.PI); g.globalAlpha = 1; g.lineWidth = 3 * size / 1024; g.beginPath(); g.arc(0, -.19 * R, .19 * R, -Math.PI / 2, Math.PI / 2); g.arc(0, .19 * R, .19 * R, -Math.PI / 2, Math.PI / 2, true); g.stroke(); ring(.38, 4); orbs(2, .19, .045, 0, true); runes(.46, .04, 30, 2); ring(.53, 1.5); },
    grow() { ring(.78, 2); for (const [n, a, b] of [[5, .76, .22], [8, .52, .15], [13, .32, .08]]) for (let i = 0; i < n; i++) { const t = i / n * TAU - Math.PI / 2, w = Math.PI / n * .9; g.globalAlpha = 1; g.lineWidth = 2.2 * size / 1024; g.beginPath(); g.moveTo(Math.cos(t) * b * R, Math.sin(t) * b * R); for (const d of [1, -1]) { g.moveTo(Math.cos(t) * b * R, Math.sin(t) * b * R); g.quadraticCurveTo(Math.cos(t + w * d) * a * .8 * R, Math.sin(t + w * d) * a * .8 * R, Math.cos(t) * a * R, Math.sin(t) * a * R); } g.stroke(); } ring(.07, 3); orbs(5, .7, .016, Math.PI / 5, true); },
    phase() { for (let i = 0; i < 7; i++) { const t = i * .9, d = .035 * i; g.globalAlpha = 1 - i * .1; g.lineWidth = 2 * size / 1024; g.beginPath(); g.arc(Math.cos(t) * d * R, Math.sin(t) * d * R, (.76 - i * .085) * R, 0, TAU); g.stroke(); } for (let i = 0; i < 8; i++) { const t = i / 8 * TAU, x = Math.cos(t) * .62 * R, y = Math.sin(t) * .62 * R; g.globalAlpha = 1; g.beginPath(); g.arc(x, y, .05 * R, t + .6, t + TAU - .6); g.stroke(); } poly(4, 1, .4, 2); poly(4, 1, .4, 2, Math.PI / 4); },
    // 儀式場の空と床の大陣
    great() { ring(.985, 3); ring(.96, 1.4); runes(.925, .038, 110, 2); ring(.89, 1.4); ring(.875, 2.4); poly(6, 2, .87, 1.8); poly(6, 1, .87, 1.2); ring(.6, 2); runes(.565, .03, 72, 2); ring(.53, 1.2); poly(12, 5, .52, 1); ring(.3, 2); poly(6, 2, .3, 1.5); ring(.15, 1.4); orbs(6, .87, .035); orbs(6, .6, .02, Math.PI / 6); ticks(180, .982, .99); },
    crack() { for (let i = 0; i < 17; i++) { let t = r() * TAU, x = 0, y = 0; g.beginPath(); g.moveTo(0, 0); const n = 5 + (r() * 7 | 0); for (let j = 0; j < n; j++) { t += (r() - .5) * 1.1; const s = R * .1 * (.6 + r()); x += Math.cos(t) * s; y += Math.sin(t) * s; g.lineWidth = (1 - j / n) * 9 * size / 1024 + .7; g.globalAlpha = 1 - j / n * .7; g.lineTo(x, y); g.stroke(); g.beginPath(); g.moveTo(x, y); } } }
  }[kind];
  draw();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  texCache.set(key, t);
  return t;
}

// 陣：回りながら描かれ、縁が白く灼ける。reveal 0→1 で描き上がる
const circleGeo = new THREE.PlaneGeometry(2, 2);
export function makeCircle(kind, color, o = {}) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: o.depthTest !== false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { map: { value: circleTex(kind, o.size || 1024) }, uC: { value: new THREE.Color(color) }, uR: { value: o.reveal ?? 0 }, uA: { value: o.alpha ?? 1 }, uGain: { value: o.gain ?? 2 }, uT: U.t },
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D map;uniform vec3 uC;uniform float uR,uA,uGain,uT;varying vec2 vU;${NOISE}
    void main(){vec2 q=vU*2.-1.;float d=length(q);if(d>1.)discard;
     float a=atan(q.y,q.x)/6.28318+.5;float k=fract(a*3.+d*.35);
     float w=uR*1.15;float vis=smoothstep(w,w-.12,k);float edge=smoothstep(.1,0.,abs(k-w+.06))*step(uR,.995);
     float tx=texture2D(map,vU).a;float fl=.8+.2*vn2(vec2(d*9.-uT*3.,a*20.));
     float halo=exp(-abs(d-.88)*16.)*.10+exp(-d*5.)*.09;
     vec3 c=uC*(tx*fl*vis+halo*uR)+mix(uC,vec3(1.),.75)*tx*edge*2.5+vec3(1.)*pow(tx,3.)*vis*.35;
     gl_FragColor=vec4(c*uA*uGain,1.);}`
  });
  const mesh = new THREE.Mesh(circleGeo, m); mesh.renderOrder = o.order ?? 5; mesh.frustumCulled = false;
  return mesh;
}
export const U_circle = (m, r, a) => { m.material.uniforms.uR.value = r; if (a !== undefined) m.material.uniforms.uA.value = a; };
