// 石くれ：床が割れて飛び、浮き、落ちて転がる。数は決め打ちの器を使い回す
import { THREE, V, TAU, rnd, clamp } from './common.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S3 = V(), AX = V();
class Pool {
  constructor(scene, geo, mat, n) {
    this.n = n; this.i = 0; this.m = new THREE.InstancedMesh(geo, mat, n); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.castShadow = true; this.m.receiveShadow = true; this.m.frustumCulled = false; scene.add(this.m);
    this.a = Array.from({ length: n }, () => ({ p: V(0, -9, 0), v: V(), r: 0, w: 0, ax: V(1, 0, 0), s: V(), t: 1, life: 0, fl: null })); M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) this.m.setMatrixAt(i, M);
  }
  one(p, v, s, life, fl = null) { const q = this.a[this.i]; this.i = (this.i + 1) % this.n; q.p.copy(p); q.v.copy(v); q.r = rnd(TAU); q.w = rnd(-12, 12); q.ax.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); q.s.set(s * rnd(.6, 1.3), s * rnd(.5, 1), s * rnd(.6, 1.3)); q.t = 0; q.life = life; q.fl = fl; return q; }
  step(dt, center) {
    for (let i = 0; i < this.n; i++) { const q = this.a[i]; if (q.t >= q.life) { if (q.s.x) { q.s.set(0, 0, 0); M.makeScale(0, 0, 0); this.m.setMatrixAt(i, M); } continue; } q.t += dt;
      if (q.fl) { const f = q.fl; f.a += dt * (.5 + f.h * .4); const k = 1 - Math.exp(-3.4 * dt); q.p.x += (center.x + Math.cos(f.a) * f.r - q.p.x) * k; q.p.z += (center.z + Math.sin(f.a) * f.r - q.p.z) * k; q.p.y += (center.y + f.h - q.p.y) * k * .6; q.r += dt * f.w; if (q.t > q.life - .1) { q.fl = null; q.life = q.t + 2.4; q.v.set(0, 0, 0); } }
      else { q.v.y -= 15 * dt; q.p.addScaledVector(q.v, dt); q.r += q.w * dt; const g = q.s.y * .5; if (q.p.y < g) { q.p.y = g; if (q.v.y < -1.2) { q.v.y *= -.34; q.w *= .55; } else { q.v.y = 0; q.w *= Math.exp(-9 * dt); } const d = Math.exp(-5 * dt); q.v.x *= d; q.v.z *= d; } }
      const k = clamp((q.life - q.t) / .5, 0, 1); M.compose(q.p, Q.setFromAxisAngle(q.ax, q.r), S3.copy(q.s).multiplyScalar(k)); this.m.setMatrixAt(i, M); }
    this.m.instanceMatrix.needsUpdate = true;
  }
}
export class Debris {
  constructor(scene, q) {
    const g = new THREE.IcosahedronGeometry(.6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = V().fromBufferAttribute(p, i), k = 1 + .30 * Math.sin(a.x * 9 + a.y * 5) * Math.cos(a.z * 8 + a.y * 3); p.setXYZ(i, a.x * k, a.y * k * .75, a.z * k); } g.computeVertexNormals();
    this.stone = new Pool(scene, g, new THREE.MeshStandardMaterial({ color: 0x3b3a42, roughness: .92 }), q.particles > 10000 ? 260 : 120);
    const s = new THREE.TetrahedronGeometry(.6, 0); s.scale(1.7, .22, .7); this.metal = new Pool(scene, s, new THREE.MeshStandardMaterial({ color: 0xc4ccd6, metalness: 1, roughness: .22, emissive: 0x2a3340 }), 110); this.c = V(); this.v = V();
  }
  burst(p, n, o = {}) { const { speed = 5, up = 1, size = .12, dir = null, spread = .3, metal = false, life = 4 } = o; for (let i = 0; i < n; i++) { const a = rnd(TAU), s = speed * rnd(.25, 1); this.v.set(Math.cos(a) * s, speed * up * rnd(.3, 1), Math.sin(a) * s); if (dir) this.v.addScaledVector(dir, speed * rnd(.3, 1.1)); this.c.set(p.x + rnd(-spread, spread), Math.max(.04, p.y + rnd(-spread, spread) * .3), p.z + rnd(-spread, spread)); (metal ? this.metal : this.stone).one(this.c, this.v, size * rnd(.35, 1.5), life * rnd(.6, 1)); } }
  // 術の起こり：足元の石が、重さを忘れて浮く
  lift(c, r = 1.6) { const a = rnd(TAU), d = r * rnd(.5, 1); this.c.set(c.x + Math.cos(a) * d, .04, c.z + Math.sin(a) * d); this.stone.one(this.c, this.v.set(0, 0, 0), rnd(.06, .2), 3, { a, r: d, h: rnd(.25, 1.7), w: rnd(-3, 3) }); }
  // 放つ：浮いていた石が、いちどに弾け飛ぶ
  release(c, dir) { for (const q of this.stone.a) if (q.fl) { q.fl = null; q.life = q.t + rnd(2, 3.4); q.v.set(q.p.x - c.x, 0, q.p.z - c.z).normalize().multiplyScalar(rnd(2, 5)).addScaledVector(dir, rnd(-1, 3)); q.v.y = rnd(.5, 3); q.w = rnd(-14, 14); } }
  update(dt, center) { this.stone.step(dt, center); this.metal.step(dt, center); }
}
