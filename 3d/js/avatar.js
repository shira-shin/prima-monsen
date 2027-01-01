// 自分の体：肩越しに見える術者。両手で術を練り、外套は布として揺れる
import { THREE, U, V, NOISE, TAU, rnd, clamp, damp, col, circleTex } from './common.js';
import { Mage } from './mages.js'; import { T } from './fx.js';
const K = 1.25, NX = 15, NY = 19, A = V(), B = V(), C = V();
// 外套：格子の布。肩で留め、体と床に触れ、術の風を受ける
class Cape {
  constructor(scene, ink, glow) {
    this.scene = scene; const n = NX * NY; this.p = Array.from({ length: n }, () => V()); this.o = Array.from({ length: n }, () => V()); this.init = false; this.acc = 0; this.wind = V(); this.up = 0;
    const g = this.geo = new THREE.BufferGeometry(), uv = [], ix = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { uv.push(i / (NX - 1), j / (NY - 1)); if (i < NX - 1 && j < NY - 1) { const a = j * NX + i; ix.push(a, a + NX, a + 1, a + 1, a + NX, a + NX + 1); } }
    this.b = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.u = { uDis: { value: 0 }, uG: { value: 0 }, uC: { value: glow }, uSig: { value: circleTex('great') }, uT: U.t };
    const c = new THREE.Color(ink), m = this.m = new THREE.MeshPhysicalMaterial({ color: c.clone().multiplyScalar(.10).lerp(new THREE.Color(0x08080c), .4), roughness: .82, sheen: 1, sheenRoughness: .38, sheenColor: c.clone().multiplyScalar(.34), side: THREE.DoubleSide });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', 'vec3 transformed=position;vQ=uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vQ;uniform float uDis,uG,uT;uniform vec3 uC;uniform sampler2D uSig;float gSt,gSg;${NOISE}`)
        .replace('#include <map_fragment>', `float dn=fbm3(vec3(vQ*vec2(5.,7.),1.));if(uDis>0.&&dn<uDis*.95)discard;
         // 裾はほつれ、縁に金糸
         float hem=.965+.03*vn2(vec2(vQ.x*60.,1.))-.02*vn2(vec2(vQ.x*9.,4.));if(vQ.y>hem)discard;
         diffuseColor.rgb*=(.80+.20*sin(vQ.x*1500.)*sin(vQ.y*1900.))*(.6+.7*fbm2(vQ*vec2(8.,11.)));
         float ex=min(vQ.x,1.-vQ.x),e=smoothstep(.006,.003,abs(ex-.030))+smoothstep(.006,.003,abs(ex-.075));float y=vQ.y,h=smoothstep(.004,.002,abs(y-.915))+smoothstep(.004,.002,abs(y-.865));float dx=fract(vQ.x*22.)-.5;float di=smoothstep(.40,.33,abs(dx)+abs(y-.89)*20.)-smoothstep(.24,.18,abs(dx)+abs(y-.89)*20.);float dy=fract(vQ.y*30.)-.5;di=max(di,smoothstep(.42,.34,abs(dy)+abs(ex-.0525)*22.)-smoothstep(.26,.18,abs(dy)+abs(ex-.0525)*22.));
         gSt=clamp(e*step(y,.92)+h*step(.03,ex)+max(di,0.),0.,1.);vec2 q=(vQ-vec2(.5,.40))/vec2(.60,.43)+.5;gSg=(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)?texture2D(uSig,q).a:0.;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.40,.18),max(gSt*.8,gSg*.55));`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=max(gSt,gSg)*.8;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.35,max(gSt,gSg));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{vec3 rv=normalize(vViewPosition);float rf=pow(1.-abs(dot(normalize(normal),rv)),3.);vec3 rw=inverseTransformDirection(normal,viewMatrix);totalEmissiveRadiance+=vec3(.20,.27,.46)*rf*smoothstep(-.3,.8,rw.y*.6-rw.x*.6+.2)*.55;}totalEmissiveRadiance+=uC*(gSg*uG*(.8+.25*sin(uT*4.-vQ.y*20.))+gSt*uG*.22);if(uDis>0.)totalEmissiveRadiance+=mix(uC,vec3(1.),.4)*exp(-(dn-uDis*.95)*26.)*6.;'); };
    this.mesh = new THREE.Mesh(g, m); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  pin(g, i, out) { const u = i / (NX - 1) * 2 - 1; return g.localToWorld(out.set(-u * .235, 1.535 - u * u * .075, -.105 + u * u * .115)); }
  step(g, dt, t) {
    const p = this.p, o = this.o, W = i => (.44 + .62 * (i / (NY - 1)) ** .8) * K / (NX - 1), H = 1.40 * K / (NY - 1), fw = A.set(0, 0, 1).transformDirection(g.matrixWorld).clone();
    if (!this.init || p[7].distanceTo(this.pin(g, 7, B)) > 2.4) { this.init = true; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const q = this.pin(g, i, p[j * NX + i]); q.y -= j * H; q.addScaledVector(fw, -.02 * j); o[j * NX + i].copy(q); } }
    const h = 1 / 60; this.last ||= g.position.clone(); const bx = clamp((g.position.x - this.last.x) / Math.max(dt, .004), -9, 9) * h * .021, bz = clamp((g.position.z - this.last.z) / Math.max(dt, .004), -9, 9) * h * .021; this.last.copy(g.position); /* 空気は体について半ば動く：走っても外套は板にならない */ this.acc = Math.min(.05, this.acc + dt);
    while (this.acc >= h) { this.acc -= h;
      for (let j = 1; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i, q = p[k], r = o[k], s = j / NY, a = i * .7 + j * .35, vx = (q.x - r.x) * .972, vy = (q.y - r.y) * .972, vz = (q.z - r.z) * .972; r.copy(q); const w = .5 + .5 * Math.sin(t * 2.1 + a) * Math.cos(t * 1.3 + j * .4);
        q.x += vx + bx + (this.wind.x * (.4 + w) * s * .5 - fw.x * this.up * 7 * s * (.5 + w)) * h * h; q.y += vy + (-10.5 + this.up * 15 * s * (.6 + .6 * w) + this.wind.y * s) * h * h; q.z += vz + bz + (this.wind.z * (.4 + w) * s * .5 - fw.z * this.up * 7 * s * (.5 + w)) * h * h; }
      this.wind.multiplyScalar(.94); for (let i = 0; i < NX; i++) this.pin(g, i, p[i]);
      for (let it = 0; it < 7; it++) {
        for (let j = 0; j < NY; j++) { const w = W(j); for (let i = 0; i < NX; i++) { const k = j * NX + i; if (i < NX - 1) this.tie(p[k], p[k + 1], w, j ? .5 : 0, j ? .5 : 0); if (j < NY - 1) this.tie(p[k], p[k + NX], H, j ? .5 : 0, j ? .5 : 1); if (j < NY - 2 && !(it & 1)) this.tie(p[k], p[k + NX * 2], H * 2, j ? .25 : 0, .25, true); } }
        // 体：高さごとの太さを持つ筒。布は中に入らない
        for (let j = 1; j < NY; j++) for (let i = 0; i < NX; i++) { const q = p[j * NX + i]; if (q.y < .035) q.y = .035; const top = p[i].y - H * j * .30; if (q.y > top) { q.y = top; o[j * NX + i].y = Math.max(o[j * NX + i].y, q.y); } g.worldToLocal(A.copy(q)); const y = A.y, R = y > 1.5 ? .15 : y > 1.1 ? .27 - Math.abs(y - 1.3) * .15 : y > .95 ? .25 : .25 + (.95 - y) * .36, d = Math.hypot(A.x, A.z); if (d < R && y > 0 && y < 1.6) { const z = A.z > .05 ? -1 : 1, f = R / Math.max(d, .01); A.x *= f; A.z *= f * z; if (z < 0) A.z = -Math.abs(A.z); q.copy(g.localToWorld(A)); } }
      } }
    for (let k = 0; k < p.length; k++) p[k].toArray(this.b, k * 3); this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
  tie(a, b, L, wa, wb, bend) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (bend && d > L * .9) return; const f = (d - L) / d; a.x += dx * f * wa; a.y += dy * f * wa; a.z += dz * f * wa; b.x -= dx * f * wb; b.y -= dy * f * wb; b.z -= dz * f * wb; }
  free() { this.scene.remove(this.mesh); this.geo.dispose(); this.m.dispose(); }
}

export class Avatar extends Mage {
  constructor(u, scene) {
    super(u, scene); this.g.scale.setScalar(K); this.g.remove(this.staff); for (const a of this.arm) this.g.remove(a.h); this.glow = new THREE.Color(this.c); this.cape = new Cape(scene, this.ink, this.glow);
    // 胸の前の作業場。向きは一人称の手と同じ（右 +x・上 +y・前 -z）なので、同じ所作がそのまま使える
    this.frame = new THREE.Group(); this.frame.position.set(0, 1.30, 0); this.frame.rotation.y = Math.PI; this.g.add(this.frame); this.lift = 0; this.tw = 0; this.ln = 0; this.show = true; this.hitV = V(); this.face = 0; this.dash = 0; this.stepT = 0; this.gone = false;
  }
  hit(x, z, s) { this.hitV.set(x, 0, z).multiplyScalar(Math.min(1, s)); this.cape.wind.set(x * 160 * s, 40 * s, z * 160 * s); }
  update(u, dt, t, fx, st) {
    const { hands, yaw, charging, k, act, show } = st, g = this.g, vx = u.vx * S_, vz = u.vy * S_, sp = Math.hypot(vx, vz), G = hands.gst; this.show = show; g.visible = this.cape.mesh.visible = show;
    this.lift = damp(this.lift, (charging ? .05 + .10 * k : 0) + G.rise * 1.6, 9, dt); this.tw = damp(this.tw, G.twist, 20, dt); this.ln = damp(this.ln, G.lean, 20, dt); this.hitV.multiplyScalar(Math.exp(-7 * dt));
    const bob = Math.sin(t * 1.7) * .02 + Math.abs(Math.sin(t * 7)) * Math.min(1, sp / 7) * .035; g.position.set(u.x * S_, Math.max(.0, .035 + bob + this.lift), u.y * S_);
    // 術を扱う間は狙う方へ、ただ歩く時は進む方へ体を向ける
    const want = act ? yaw + Math.PI : sp > 1.2 ? Math.atan2(vx, vz) : this.face; let d = (want - this.face) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; if (this.first) this.face = yaw + Math.PI; else this.face += d * (1 - Math.exp(-(act ? 16 : 8) * dt)); this.first = false;
    const c = Math.cos(-this.face), s = Math.sin(-this.face), lx = vx * c + vz * s, lz = -vx * s + vz * c; this.v.x = damp(this.v.x, clamp(lx, -9, 9), 6, dt); this.v.z = damp(this.v.z, clamp(lz, -9, 9), 6, dt); this.u.uVel.value.copy(this.v); const hx = this.hitV.x * c + this.hitV.z * s, hz = -this.hitV.x * s + this.hitV.z * c;
    g.rotation.set(clamp(this.v.z * .026, -.2, .26) + this.ln + hz * .45, this.face + this.tw, clamp(-this.v.x * .024, -.22, .22) - hx * .4, 'YXZ'); this.u.uLift.value = damp(this.u.uLift.value, charging ? .35 + k * .65 : 0, 7, dt); this.u.uCast.value = damp(this.u.uCast.value, charging ? .25 + k * .6 : hands.tot ? .10 : 0, 8, dt);
    if (hands.tot) this.glow.lerp(hands.color, 1 - Math.exp(-5 * dt)); this.cape.u.uG.value = damp(this.cape.u.uG.value, hands.tot ? .35 + hands.tot * .13 + (charging ? k * 3 : 0) : .10, 6, dt); this.cape.up = this.u.uLift.value * 1.0;
    // 回避：体が半ば解けて、影の筋になる
    this.dash = damp(this.dash, u.dashT > 0 ? 1 : 0, u.dashT > 0 ? 30 : 9, dt); if (!this.gone) { this.u.uDis.value = this.dash > .03 ? this.dash * .52 : 0; this.cape.u.uDis.value = this.u.uDis.value; }
    if (show && u.dashT > 0) for (let i = 0; i < 3; i++) fx.P.emit(V(g.position.x + rnd(-.3, .3), rnd(.1, 2), g.position.z + rnd(-.3, .3)), V(vx * .15, rnd(-.2, .4), vz * .15), this.c, 1.4, rnd(.3, .6), rnd(.12, .3), T.GLOW, { drag: 2, end: .3 });
    g.updateMatrixWorld(true); if (show && dt > 0) this.cape.step(g, dt, t); U_foot(this.foot, charging ? .25 + k * .5 : 0); this.foot.rotation.z += dt * (.3 + k * 3);
    if (show && sp > 3 && (this.stepT -= dt * sp) < 0) { this.stepT = 2.4; fx.burst(V(g.position.x, .08, g.position.z), col('#2a2832'), 3, { speed: .8, type: T.SMOKE, gain: .10, life: 1.1, size: .5, end: 2, drag: 2, up: .4 }); }
  }
  // 手首の位置へ袖を伸ばす（手を動かした後に呼ぶ）
  reach(hands) { if (!this.show) return; for (const [a, h] of [[this.arm[0], hands.R], [this.arm[1], hands.L]]) { h.h.localToWorld(A.set(0, 0, .085)); this.g.worldToLocal(A); a.p.copy(A); B.copy(A).sub(a.a.position); const l = B.length(); a.a.quaternion.setFromUnitVectors(C.set(0, 0, 1), B.divideScalar(l)); a.sl.scale.set(.92, .92, l); } }
  gust(dir, s) { this.cape.wind.addScaledVector(dir, s); }
  die(fx, end) { this.gone = true; const c = this.cape; this.g.add(this.staff); this.staff.visible = false; fx.add({ life: 2.2, up: k => { c.u.uDis.value = Math.min(1.1, k * 1.3); } }); super.die(fx, end); }
  free() { this.cape.free(); super.free(); }
}
import { S as S_, U_circle } from './common.js';
const U_foot = (m, a) => U_circle(m, 1, a);
