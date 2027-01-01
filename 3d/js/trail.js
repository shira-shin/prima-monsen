// 尾：通った跡に魔力が残り、ほどけていく
import { THREE, U, V, NOISE } from './common.js';
export class Trail {
  constructor(scene, c, w, n = 20) {
    this.n = n; this.w = w; this.pts = []; const g = this.geo = new THREE.BufferGeometry(); this.p = new Float32Array(n * 6); this.tn = new Float32Array(n * 6); const uv = new Float32Array(n * 4), ix = [];
    for (let i = 0; i < n; i++) { uv.set([i / (n - 1), 0, i / (n - 1), 1], i * 4); if (i < n - 1) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('tan', new THREE.BufferAttribute(this.tn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: c }, uW: { value: w }, uA: { value: 1 }, uT: U.t }, vertexShader: 'attribute vec3 tan;uniform float uW;varying vec2 vU;varying float vD;void main(){vU=uv;vD=length(cameraPosition-position);vec3 s=normalize(cross(tan,cameraPosition-position)+1e-5);gl_Position=projectionMatrix*viewMatrix*vec4(position+s*(uv.y-.5)*uW*(1.-uv.x*.55),1.);}',
      fragmentShader: `uniform vec3 uC;uniform float uA,uT;varying vec2 vU;varying float vD;${NOISE}void main(){float d=abs(vU.y-.5)*2.;float n=fbm2(vec2(vU.x*7.-uT*6.,vU.y*3.));float a=pow(1.-d,1.6)*pow(1.-vU.x,1.4)*(.45+n*1.3)*smoothstep(0.,.07,vU.x)*smoothstep(.8,4.,vD);gl_FragColor=vec4((uC*2.+vec3(1.)*pow(1.-d,7.)*(1.-vU.x)*1.8)*a*uA,1.);}` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh); this.scene = scene; this.acc = 0;
  }
  push(p, dt) { this.acc += dt; if (!this.pts.length) for (let i = 0; i < this.n; i++) this.pts.push(p.clone()); if (this.acc > .014) { this.acc = 0; const q = this.pts.pop(); q.copy(p); this.pts.unshift(q); } else this.pts[0].copy(p);
    const t = V(); for (let i = 0; i < this.n; i++) { const a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(this.n - 1, i + 1)], q = this.pts[i]; t.copy(a).sub(b); if (t.lengthSq() < 1e-8) t.set(0, 1, 0); for (let s = 0; s < 2; s++) { q.toArray(this.p, (i * 2 + s) * 3); t.toArray(this.tn, (i * 2 + s) * 3); } } this.geo.attributes.position.needsUpdate = this.geo.attributes.tan.needsUpdate = true; }
  end(fx) { fx.add({ life: .35, up: k => { this.m.uniforms.uA.value = 1 - k; }, end: () => { this.scene.remove(this.mesh); this.geo.dispose(); this.m.dispose(); } }); }
}

