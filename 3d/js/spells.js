// 演算の器（弾・壁・場・環・囮・落雷の予告・魔素）を、毎フレーム3Dの形に写す
import { THREE, D, S, TAU, V, U, NOISE, rnd, clamp, damp, col, PCOL, PIDX, makeCircle, U_circle } from './common.js';
import { T } from './fx.js';
import { Trail } from './trail.js'; import { Shell, snap } from './shatter.js'; import { createMatter, matterMat, matterGeo, SPIN } from './matter.js';
const GEO = {}; const geo = (k, f) => GEO[k] ||= f();
const FACE = 'varying vec3 vP,vN,vV;varying vec2 vU;void main(){vP=position;vU=uv;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-m.xyz;gl_Position=projectionMatrix*m;}';
function plasma(c, c2, a) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: a === 3, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: U.t, uC: { value: c }, uD: { value: c2 }, uA: { value: a } }, vertexShader: FACE,
    fragmentShader: `uniform vec3 uC,uD;uniform float uT;uniform int uA;varying vec3 vP,vN,vV;${NOISE}void main(){float f=abs(dot(normalize(vN),normalize(vV)));vec3 q=normalize(vP)*1.8;float n=fbm3(q*1.4+vec3(0.,0.,uT*2.4)),v=pow(ridge3(q+vec3(uT*.6,0.,uT*1.6)),4.);
      vec3 o=mix(uC,uD,smoothstep(.35,.65,n))*(.5+v*4.)+vec3(1.)*pow(f,uA==3?14.:2.6)*(uA==3?.0:2.6);float al=pow(f,.8)*.5;if(uA==3){o=mix(o,vec3(0.),smoothstep(.45,.85,f))+uC*pow(1.-f,2.)*4.;al=smoothstep(.05,.3,f);}
      if(uA!=3)o*=smoothstep(0.,.3,f);gl_FragColor=vec4(o,al);}` });
}
const long = (c, c2) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: U.t, uC: { value: c }, uD: { value: c2 } }, vertexShader: FACE, fragmentShader: `uniform vec3 uC,uD;uniform float uT;varying vec3 vP,vN,vV;varying vec2 vU;${NOISE}void main(){float f=abs(dot(normalize(vN),normalize(vV)));float n=fbm2(vec2(vU.x*8.,vU.y*5.+uT*6.));gl_FragColor=vec4((mix(uC,uD,n)*(.6+n*2.)+vec3(1.)*pow(f,3.)*2.4)*smoothstep(0.,.35,f),1.);}` });

function boltMesh(s, c, c2) {
  const g = new THREE.Group(), r = s.size * S * 1.15, sh = s.shape, ud = g.userData; let m;
  // 物質：創った物そのものが飛ぶ。灼けたまま放たれ、飛びながら冷える
  if (s.matter === 'solid') {
    m = createMatter(sh === 'orb' ? 'shard' : sh, s.look.a, PCOL[s.look.a]); const L = clamp(r * 4.9, 1.15, 3), kind = SPIN[m.userData.shape], h = new THREE.Group(); m.scale.setScalar(L * (kind === 'disc' ? .62 : 1)); h.add(m); g.add(h); m.userData.u.uHeat.value = 1;
    Object.assign(ud, { m: h, mat: m, L, kind, solid: true }); h.rotation.z = kind === 'tumble' ? Math.PI / 2 : kind === 'disc' ? rnd(-.3, .3) : rnd(TAU); return g;
  }
  if (sh === 'orb' || sh === 'shard') { m = new THREE.Mesh(geo('ball', () => new THREE.SphereGeometry(1, 30, 22)), plasma(c, c2, PIDX[s.look.a])); m.scale.setScalar(r * 1.05); }
  else if (['blade', 'katana', 'scythe', 'axe'].includes(sh)) { m = new THREE.Mesh(geo('cres', () => { const q = new THREE.RingGeometry(.82, 1.35, 50, 3, -1.25, 2.5), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), l = Math.hypot(p.getX(i), p.getY(i)), k = Math.cos(a / 1.25 * 1.57), e = 1.35 - (1.35 - l) * k; p.setXYZ(i, Math.cos(a) * e - 1, Math.sin(a) * e, 0); } q.rotateX(Math.PI / 2); q.rotateY(-Math.PI / 2); return q; }), long(c, c2)); m.scale.setScalar(r * 3.1); m.rotation.z = rnd(-.7, .7); }
  else { m = new THREE.Mesh(geo('lance', () => { const q = new THREE.LatheGeometry([[0, -2.6], [.16, -2.1], [.12, -.6], [.42, .15], [.30, .7], [0, 3.1]].map(p => new THREE.Vector2(...p)), 6); q.rotateX(Math.PI / 2); return q; }), long(c, c2)); m.scale.setScalar(r * (sh === 'needle' ? .8 : 1)); m.scale.z *= 1.15; ud.roll = 7; }
  g.add(m); ud.m = m;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c.clone().multiplyScalar(1.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); halo.scale.setScalar(r * 6.5); g.add(halo);
  return g;
}
function glowTex() { return geo('glow', () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(.18, 'rgba(255,255,255,.32)'); q.addColorStop(.5, 'rgba(255,255,255,.06)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }); }

const FIELD = `uniform vec3 uC;uniform float uT,uAge,uK,uHp;uniform int uA;varying vec3 vP,vN,vV;varying vec2 vU;${NOISE}`;
export class Spells {
  constructor(scene, fx) {
    this.scene = scene; this.fx = fx; this.bolts = new Map(); this.zones = new Map(); this.wards = new Map(); this.orbs = new Map(); this.clones = new Map(); this.warns = new Map(); this.struck = []; this.hits = []; this.broken = []; this.left = []; this.onStick = null;
    const n = 900, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); this.mp = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.mp.setUsage(THREE.DynamicDrawUsage); g.setAttribute('p', this.mp); this.mg = g; this.mn = n;
    this.motes = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: U.t }, vertexShader: 'attribute vec4 p;uniform float uT;varying vec2 vU;varying float vS;void main(){vU=uv*2.-1.;float s=fract(p.w*7.13);vS=.55+.45*sin(uT*(1.+s*2.)+s*40.);vec4 m=viewMatrix*vec4(p.x,p.y+.12*sin(uT*1.3+s*30.),p.z,1.);m.xy+=position.xy*(.15+.045*min(p.w,2.5));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec2 vU;varying float vS;void main(){float d=length(vU);float st=max(0.,1.-abs(vU.x)*14.)*max(0.,1.-abs(vU.y))+max(0.,1.-abs(vU.y)*14.)*max(0.,1.-abs(vU.x));float a=pow(max(0.,1.-d),4.)*3.+st*.35*(1.-d);gl_FragColor=vec4(vec3(1.,.93,.78)*max(a,0.)*vS*1.5,1.);}' })); this.motes.frustumCulled = false; this.motes.renderOrder = 4; scene.add(this.motes);
  }
  reset() { for (const m of [this.zones, this.wards]) for (const v of m.values()) if (v.sh) this.kill(v.sh.mesh); this.hits.length = this.broken.length = this.struck.length = 0; for (const e of this.left) e.t = e.life; this.left = []; for (const m of [this.bolts, this.zones, this.wards, this.orbs, this.clones, this.warns]) { for (const v of m.values()) { v.trail && v.trail.end(this.fx); this.kill(v.g); } m.clear(); } }
  // 物が当たった場所。ここで消えた物は刺さらず、砕ける
  mark(e) { this.struck.push({ x: e.x, y: e.y, t: .25 }); }
  // 力の加わった場所と向き。結界は、ここから波打ち、ここから砕ける
  impact(p, d) { this.hits.push({ p: p.clone(), d: d.clone().normalize(), t: .5 }); if (this.hits.length > 24) this.hits.shift(); }
  near(p, r) { let b = null, m = r; for (const h of this.hits) { const d = Math.hypot(h.p.x - p.x, h.p.z - p.z); if (d < m) { m = d; b = h; } } return b; }
  broke(e) { this.broken.push({ x: e.x, y: e.y, t: .3 }); }
  wasBroken(x, y) { const i = this.broken.findIndex(b => Math.hypot(b.x - x, b.y - y) < 30); return i >= 0 && !!this.broken.splice(i, 1); }
  // 光が鋼の結界を抜けた：灼けた穴が残る
  pierced(e) { const v = this.zones.get(e.gate); if (v && v.sh) v.sh.hole(V(e.x * S, 1.25, e.y * S)); }
  // 呼び返せる得物（床に刺さっている、自分の物）
  callable(id) { return this.left.filter(e => e.src && e.src.owner === id && e.t > .3 && e.t < e.life * .70 && !e.called); }
  call(e) { e.called = true; }
  // 外れた物は床へ突き立ち、冷えて、灰になる
  stick(v, dir) {
    const g = v.g, ud = g.userData, m = ud.mat, u = m.userData.u, p0 = g.position.clone(), q0 = g.quaternion.clone(), disc = ud.kind === 'disc', d = V(dir.x, 0, dir.z).normalize(), tip = V(d.x * .62 + rnd(-.12, .12), -1, d.z * .62 + rnd(-.12, .12)).normalize(), at = V(p0.x + d.x * 1.1, 0, p0.z + d.z * 1.1), p1 = at.clone().addScaledVector(tip, -ud.L * (disc ? .16 : .34)), q1 = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), tip), r0 = ud.m.rotation.clone(); let hit = false;
    const life = v.mine ? 12 : 6, y0 = p1.y; const e = { obj: g, life, src: v.src, at: p1, up: k => { const T_ = k * life; if (e.called) { const c = e.lift = Math.min(1, (e.lift || 0) + .034); g.position.y = y0 + (1 - (1 - c) ** 2) * 1.5; g.rotation.z += .05 + c * .25; u.uHeat.value = c; u.uGlow.value = 1 + c * 2; return; } const a = Math.min(1, T_ / .11); g.position.lerpVectors(p0, p1, a); g.quaternion.slerpQuaternions(q0, q1, a); if (ud.kind === 'tumble') m.rotation.y = lerpA(ud.spinA || 0, a); if (a >= 1 && !hit) { hit = true; this.onStick && this.onStick(at, v.c, u.uC.value); } if (hit) { g.rotation.z += Math.sin(T_ * 60) * .02 * Math.exp(-T_ * 7); u.uHeat.value *= .97; u.uGlow.value = Math.max(0, 1 - T_ / 3.5) + (v.mine ? .12 : 0); } if (k > .72) { u.uDis.value = (k - .72) / .28 * 1.05; if (Math.random() < .5) this.fx.P.emit(V(p1.x + rnd(-.2, .2), p1.y * rnd(.3, 1.6), p1.z + rnd(-.2, .2)), V(rnd(-.3, .3), rnd(.3, 1.1), rnd(-.3, .3)), v.c, 1.6, rnd(.8, 1.8), rnd(.03, .06), T.ASH, { drag: .5, end: .5 }); } }, end: () => { this.left = this.left.filter(x => x !== e); } };
    this.left.push(e); if (this.left.length > 16) { const o = this.left.find(x => x.t < x.life * .7); if (o) o.t = o.life * .72; } this.fx.add(e);
  }
  kill(g) { if (!g) return; this.scene.remove(g); g.traverse(o => { if (o.material && o.material !== this.keep) o.material.dispose(); if (o.userData.own) o.geometry.dispose(); }); }
  step(w, dt, t, vis, handPos, heroId) {
    const fx = this.fx, seen = new Set(), P = fx.P; for (const k of ['struck', 'hits', 'broken']) this[k] = this[k].filter(q => (q.t -= dt) > 0);
    for (const s of w.spells) {
      if (s.done) continue; seen.add(s.id); const c = PCOL[s.look.a] || col(s.col), b2 = s.look.b !== 'none' ? PCOL[s.look.b] : c;
      if (s.kind === 'orbiter') { this.orbit(s, w, dt, t, c); continue; }
      let v = this.bolts.get(s.id); if (!v) { const g = boltMesh(s, c, b2); this.scene.add(g); v = { g, c, dir: V(0, 0, 1), age: 0, off: V(), trail: new Trail(this.scene, b2, s.size * S * (g.userData.solid ? 1.5 : 3)), seed: rnd(TAU) }; const u = w.units.find(q => q.id === s.owner), from = s.si === 0 && s.age < .12 ? handPos(u) : null; if (from) v.off.copy(from).sub(V(s.x * S, 1.25, s.y * S)); this.bolts.set(s.id, v); }
      v.src = s; v.mine = s.owner === heroId || this.me === s.owner;
      let y = 1.25; if (s.kind === 'lob' && s.state === 'fly') { const k = clamp(s.t / s.dur, 0, 1); y = 1.25 * (1 - k) + .3 * k + 4 * k * (1 - k) * Math.hypot(s.tx - s.sx, s.ty - s.sy) * S * .32; }
      if (s.state === 'wait') y = 1.1 + Math.sin(t * 5 + v.seed) * .1; v.off.multiplyScalar(Math.exp(-7 * dt)); const p = v.g.position, ox = p.x, oy = p.y, oz = p.z, fresh = !v.on; p.set(s.x * S, y, s.y * S).add(v.off); v.on = true;
      const show = vis(s); v.g.visible = v.trail.mesh.visible = show; const dir = fresh ? V(s.vx, 0, s.vy).normalize() : V(p.x - ox, p.y - oy, p.z - oz); if (dir.lengthSq() > 1e-7) v.g.quaternion.setFromUnitVectors(V(0, 0, 1), v.dir.copy(dir.normalize()));
      const m = v.g.userData.m, ud = v.g.userData; if (ud.roll) m.rotation.z += ud.roll * dt; if (ud.solid) { v.age += dt; const o = ud.mat, u = o.userData.u; u.uHeat.value = Math.max(.12, Math.exp(-v.age * 3.2)); u.uGlow.value = 1.6; g_(v.g, .55 + .45 * Math.min(1, v.age / .12)); if (ud.kind === 'tumble') o.rotation.y = ud.spinA = (ud.spinA || 0) + dt * 17; else if (ud.kind === 'disc') o.rotation.y += dt * 26; else if (ud.kind === 'roll') m.rotation.z += dt * 5; if (show && Math.random() < dt * 40) P.emit(V(p.x + rnd(-.2, .2), p.y + rnd(-.1, .1), p.z + rnd(-.2, .2)), V(rnd(-.6, .6), rnd(-.2, .8), rnd(-.6, .6)), c, 3, rnd(.3, .7), .035, T.SPARK, { drag: 1, grav: 4 }); } v.trail.push(p, dt); if (!show) continue;
      fx.light(p, c, (ud.solid ? 15 : 26) * (.6 + s.size / 10) * (s.state === 'wait' ? .8 + .7 * Math.sin(t * 9) : 1), 20); const r = s.size * S;
      for (const [k, n] of [[s.look.a, 70], [s.look.b, 34]]) { if (k === 'none' || Math.random() > dt * n * (ud.solid ? .3 : 1)) continue; const q = V(p.x + rnd(-r, r), p.y + rnd(-r, r), p.z + rnd(-r, r)), bv = V(-s.vx * S * .12 + rnd(-1, 1), rnd(-.6, 1), -s.vy * S * .12 + rnd(-1, 1)), cc = PCOL[k];
        if (k === 'motion') P.emit(q, bv, cc, 3.4, rnd(.3, .8), rnd(.03, .07), T.SPARK, { drag: 1, grav: 1 }); else if (k === 'bind') P.emit(q, bv.multiplyScalar(.5), cc, 1.6, rnd(.6, 1.2), rnd(.05, .11), T.SHARD, { drag: 1, grav: 2.5, end: .6 }); else if (k === 'divide') { P.emit(q, bv.multiplyScalar(2), cc, 4, .25, .035, T.SPARK, { drag: 3 }); if (Math.random() < .12) fx.arc(p, V(p.x + rnd(-1, 1), p.y + rnd(-1, .7), p.z + rnd(-1, 1)), cc, { w: .018, life: .12, seg: 7 }); } else if (k === 'convert') fx.gather(p, cc, 1, 1.5, .3, { size: .03 }); else if (k === 'grow') P.emit(q, bv.multiplyScalar(.6), cc, 1.6, rnd(.8, 1.7), rnd(.05, .11), T.PETAL, { drag: 1.4, grav: .4, end: .6 }); else P.emit(q, V(), cc, .8, .4, r * 4, T.GLOW, { end: 1.6, drag: 0 }); }
    }
    for (const [id, v] of this.bolts) if (!seen.has(id)) { v.trail.end(fx); this.bolts.delete(id); const near = this.struck.some(q => Math.hypot(q.x * S - v.g.position.x, q.y * S - v.g.position.z) < 3.2); this.impact(v.g.position, v.dir); if (v.g.userData.solid && v.g.visible && v.age > .05) { const p = v.g.position; if (near) { fx.debris && fx.debris.burst(p, 6, { metal: true, speed: 6, up: .9, size: .10, dir: v.dir }); const m = v.g.userData.mat; fx.add(snap(m, { n: v.g.userData.kind === 'disc' ? 3 : 2 + (Math.random() * 2 | 0), dir: V(-v.dir.x * .5 + rnd(-.4, .4), 0, -v.dir.z * .5 + rnd(-.4, .4)), speed: 5, up: 1.1, onLand: q => this.onLand && this.onLand(q, .5) })); this.kill(v.g); } else this.stick(v, v.dir); } else this.kill(v.g); }
    for (const [id, v] of this.orbs) if (!seen.has(id)) { if (v.mat && fx.debris) fx.debris.burst(v.g.position, 5, { metal: true, speed: 4, size: .14 }); fx.burst(v.g.position, v.c, 8, { type: T.SHARD, speed: 3, gain: 1.6, size: .07, grav: 6 }); v.trail.end(fx); this.kill(v.g); this.orbs.delete(id); }
    this.fields(w, dt, t, vis, heroId); this.walls(w, dt, t, vis); this.others(w, dt, t);
    const a = this.mp.array; let i = 0; for (const m of w.motes) { if (i >= this.mn) break; a[i * 4] = m.x * S; a[i * 4 + 1] = .5; a[i * 4 + 2] = m.y * S; a[i * 4 + 3] = m.v + ((m.x * 13.7 + m.y) % 1) * .1; i++; } this.mg.instanceCount = i; this.mp.needsUpdate = true;
  }
  orbit(s, w, dt, t, c) {
    let v = this.orbs.get(s.id); if (!v) { const solid = s.matter === 'solid', g = new THREE.Group(), m = solid ? createMatter(s.shape || 'blade', s.look.a, PCOL[s.look.a]) : new THREE.Mesh(geo('oblade', () => { const q = new THREE.LatheGeometry([[0, -.75], [.10, -.62], [.13, 0], [.10, .5], [0, 1.15]].map(p => new THREE.Vector2(...p)), 4); q.scale(1, 1, .32); return q; }), long(c, c)); const k = Math.sqrt(s.size / 12); if (solid) m.scale.setScalar(k * (SPIN[m.userData.shape] === 'disc' ? 1.1 : 1.75)); else m.scale.set(k * 1.4, k, k * 1.4); const h = new THREE.Group(); h.add(m); g.add(h); if (solid) m.rotation.x = SPIN[m.userData.shape] === 'disc' ? 0 : -Math.PI / 2; this.scene.add(g); v = { g, c, t: 0, mat: solid ? m : null, disc: solid && SPIN[m.userData.shape] === 'disc', trail: new Trail(this.scene, c, solid ? .4 : .7, 14) }; this.orbs.set(s.id, v); }
    const p = v.g.position; p.set(s.x * S, 1.15 + Math.sin(t * 2.5 + s.ang * 2) * .14, s.y * S); v.g.rotation.set(0, -s.ang, 0); v.t += dt; if (v.mat) { const u = v.mat.userData.u, f = Math.min(1, v.t / .55); u.uForm.value = f; u.uHeat.value = Math.max(f < 1 ? 1 : 0, u.uHeat.value * Math.exp(-2.4 * dt), s.hitT > .35 ? .5 : 0); if (v.disc) v.mat.rotation.y += dt * 14; v.g.children[0].rotation.set(.42, 0, s.hitT > .35 ? .9 : .10); } else v.g.children[0].rotation.set(.28, t * 1.2, s.hitT > .35 ? .7 : .16); v.trail.push(p, dt); fx_(this.fx, p, c, 10);
    if (Math.random() < dt * 14) this.fx.P.emit(p, V(rnd(-.4, .4), rnd(-.2, .8), rnd(-.4, .4)), c, 2.2, .7, .04, T.SPARK, { drag: 1 });
  }
  fields(w, dt, t, vis, heroId) {
    const seen = new Set(), fx = this.fx;
    for (const z of w.zones) {
      if (z.dead) continue; seen.add(z.id); const c = PCOL[z.look.a] || col(z.col), r = z.zr * S, a = z.look.a; let v = this.zones.get(z.id);
      if (!v) { const g = new THREE.Group(); v = { g, c }; if (z.kind === 'field') { const uni = v.u = { uT: U.t, uC: { value: c }, uAge: { value: 0 }, uK: { value: 0 }, uHp: { value: 1 }, uA: { value: PIDX[a] } };
          const ks = ['base', ...Object.keys(z.st.p).filter(k => z.st.p[k] > 0).sort((p, q) => z.st.p[q] - z.st.p[p]).slice(0, 2)]; v.cs = ks.map((k, i) => { const m = makeCircle(k, k === 'base' ? z.col : PCOL[k], { gain: 2 }); m.rotation.x = -Math.PI / 2; m.position.y = .06 + i * .03; m.scale.setScalar(1 - i * .16); g.add(m); return m; });
          if (z.barrier) { v.sh = new Shell({ r, solid: z.matter === 'solid', k: a, c, mine: z.owner === heroId || this.me === z.owner }); v.sh.u.uR.value.set(r, r * .82, r); v.sh.mesh.position.set(z.x * S, 0, z.y * S); this.scene.add(v.sh.mesh); v.hp = z.hp; v.mt = z.matter; }
          const dome = new THREE.Mesh(geo('dome', () => new THREE.SphereGeometry(1, 72, 36, 0, TAU, 0, Math.PI / 2)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: uni, vertexShader: FACE,
            fragmentShader: FIELD + `float hex(vec2 p){p.x*=1.1547;p.y+=mod(floor(p.x),2.)*.5;p=abs(fract(p)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}
             void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.);float an=atan(vP.z,vP.x);float o;vec3 c=uC;float inn=smoothstep(0.,.12,uAge);
              if(uA==1||uHp<1.5){vec2 h=vec2(an*4.,vP.y*7.);float e=smoothstep(.12,.0,hex(h));float cr=smoothstep(uHp*.9+.05,1.,ridge3(vP*3.));o=f*.9+e*(.28+f)+cr*(1.-min(uHp,1.))*3.;o+=.5*exp(-abs(vP.y-fract(uT*.35))*24.);}
              else if(uA==0){float n=fbm2(vec2(an*4.+uT*5.+vP.y*4.,vP.y*5.));o=pow(n,2.5)*2.6*(1.-vP.y);}
              else if(uA==2){float n=pow(ridge3(vP*2.6+vec3(0.,-uT*2.2,uT*.5)),7.);o=n*4.*(.4+f)+f*.12;}
              else if(uA==3){float n=fbm2(vec2(an*3.-uT*3.-vP.y*6.,vP.y*3.-uT*1.4));o=pow(n,2.)*1.6*f+f*.5;}
              else if(uA==4){float n=vn2(vec2(an*22.,vP.y*5.-uT*1.4));o=pow(n,5.)*2.*(1.-vP.y)+f*.2;}
              else {float n=sin(vP.y*42.+uT*3.+sin(an*6.+uT)*2.);o=f*(.5+.5*n)*.9;}
              gl_FragColor=vec4(mix(c,vec3(1.),clamp(o*.22,0.,.6))*o*inn*uK*.85,1.);}` })); dome.scale.y = a === 'bind' || z.barrier ? .85 : .7; dome.renderOrder = 7; if (!z.barrier) g.add(dome); else dome.material.dispose();
          if (a === 'convert') { v.hole = new THREE.Mesh(geo('ball', () => new THREE.SphereGeometry(1, 30, 22)), plasma(c, col('#ff5fd0'), 3)); v.hole.renderOrder = 8; g.add(v.hole); } }
        this.scene.add(g); this.zones.set(z.id, v); }
      const show = vis(z); v.g.visible = show;
      if (z.kind === 'body') { const u = w.units.find(q => q.id === z.owner); if (!u || !show || u.id === heroId) continue; for (const k in z.st.p) if (z.st.p[k] && Math.random() < dt * 26 * z.st.p[k]) { const an = rnd(TAU); this.fx.P.emit(V(u.x * S + Math.cos(an) * .6, rnd(.05, 1.6), u.y * S + Math.sin(an) * .6), V(-Math.sin(an) * 1.8, rnd(.6, 1.8), Math.cos(an) * 1.8), PCOL[k], 2.2, rnd(.5, 1.1), rnd(.05, .1), { grow: T.PETAL, bind: T.SHARD, phase: T.RUNE }[k] ?? T.SPARK, { drag: 1, end: .4 }); } this.fx.light(V(u.x * S, 1, u.y * S), c, 14, 12); continue; }
      const k = clamp(z.t / .22, 0, 1), left = clamp((z.life - z.t) / .4, 0, 1); v.g.position.set(z.x * S, 0, z.y * S); v.g.scale.setScalar(r * (.3 + .7 * (1 - (1 - k) ** 3))); v.u.uAge.value = z.t; v.u.uK.value = left; v.u.uHp.value = z.barrier ? clamp(z.hp / z.max, 0, 1) : 2; v.cs.forEach((m, i) => { U_circle(m, Math.min(1, k * 1.2), left * .8); m.rotation.z += dt * (i % 2 ? -1 : 1) * (a === 'motion' ? 2.6 : .6); });
      if (v.sh) { const m = v.sh.mesh; m.visible = show; m.position.set(z.x * S, 0, z.y * S); if (z.hp < v.hp - .01) { const h = this.near(m.position, r + 3), q = h ? h.p : V(z.x * S + rnd(-1, 1) * r, 1.4, z.y * S + rnd(-1, 1) * r); v.sh.hit(q); v.last = h; this.onGuard && this.onGuard(q, v.mt, (v.hp - z.hp) / z.max, 1 - z.hp / z.max, h && h.d); } v.hp = z.hp; v.sh.step(dt, z.t, 1 - clamp(z.hp / z.max, 0, 1), this.eye, fx.camera.position); }
      if (v.hole) { v.hole.position.y = 1.5 / r; v.hole.scale.setScalar((.5 + .06 * Math.sin(t * 13)) / r * k * left); } if (!show) continue;
      fx.light(V(z.x * S, 1.1, z.y * S), c, (z.barrier ? 16 : a === 'convert' ? 45 : 80) * left * (.8 + .2 * Math.sin(t * 17)), 26);
      const cx = z.x * S, cz = z.y * S, A = () => { const an = rnd(TAU), d = Math.sqrt(Math.random()) * r; return [cx + Math.cos(an) * d, cz + Math.sin(an) * d, an, d]; };
      for (const kk in z.st.p) { const n = z.st.p[kk]; if (!n) continue; const cc = PCOL[kk]; if (kk === 'motion' && Math.random() < dt * 60) { const [x, y, an, d] = A(), sp = z.st.force === 'pull' ? -1 : 1; this.fx.P.emit(V(x, rnd(.1, 1.6), y), V(-Math.sin(an) * 5 + Math.cos(an) * 3 * sp, rnd(.5, 2), Math.cos(an) * 5 + Math.sin(an) * 3 * sp), cc, 2.6, .7, .05, T.SPARK, { drag: .5 }); }
        else if (kk === 'divide' && Math.random() < dt * 15) { const [x, y] = A(); fx.arc(V(x, 0, y), V(x + rnd(-.7, .7), rnd(1, 3), y + rnd(-.7, .7)), cc, { w: .035, life: .16, seg: 9, jag: .3 }); fx.burst(V(x, .1, y), cc, 3, { speed: 5, up: 1.4, life: .5, size: .035, grav: 6 }); }
        else if (kk === 'bind' && Math.random() < dt * 26) { const [x, y] = A(); this.fx.P.emit(V(x, .05, y), V(0, rnd(.4, 1.4), 0), cc, 1.4, 1.4, .1, T.SHARD, { end: .5 }); } else if (kk === 'convert' && Math.random() < dt * 60) fx.gather(V(cx, 1.5, cz), cc, 1, r, .7, { size: .05 });
        else if (kk === 'grow' && Math.random() < dt * 50) { const [x, y] = A(); this.fx.P.emit(V(x, .05, y), V(rnd(-.3, .3), rnd(.6, 1.7), rnd(-.3, .3)), cc, 1.8, rnd(1, 2), rnd(.06, .13), Math.random() < .5 ? T.PETAL : T.GLOW, { drag: .4, end: .4 }); } else if (kk === 'phase' && Math.random() < dt * 26) { const [x, y] = A(); this.fx.P.emit(V(x, rnd(.1, 2), y), V(0, .3, 0), cc, 1.2, 1.1, .2, T.RUNE, { end: 1 }); } }
    }
    for (const [id, v] of this.zones) if (!seen.has(id)) { if (v.sh) this.finish(v.sh, v.g.position.clone(), v.last, true); this.kill(v.g); this.zones.delete(id); }
  }
  // 終わり方は二つ。砕けたのか、役目を終えてほどけたのか
  finish(sh, at, last, big) {
    const m = sh.mesh; if (this.wasBroken(at.x / S, at.z / S)) { const h = last || this.near(at, 9); this.fx.add({ obj: m, ...sh.break(h ? h.p : null, h ? h.d : V(rnd(-1, 1), 0, rnd(-1, 1))) }); this.onBreak && this.onBreak(at, h ? h.p : at, sh.o.solid, big, h ? h.d : V(), sh.o.c); } else this.fx.add({ obj: m, ...sh.fold() });
  }
  walls(w, dt, t, vis) {
    const seen = new Set(), fx = this.fx;
    for (const g of w.wards) {
      if (g.hp <= 0) continue; seen.add(g.id); const c = PCOL[g.look.a] || col(g.col), len = g.len * S; let v = this.wards.get(g.id);
      if (!v) { const o = new THREE.Group(); v = { g: o, t: 0, c, solid: g.matter === 'solid' };
        if (v.solid) { // 床を割って、素材そのものがせり上がる。分なら剣の列、ほかは柱
          v.sp = []; const k = g.look.a, sword = k === 'divide', n = Math.ceil(len / (sword ? .52 : .50)); v.ms = []; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const m = matterMat(k, c), s = new THREE.Mesh(matterGeo(sword ? (i % 3 ? 'blade' : 'katana') : 'pillar'), m); m.userData.u.uHeat.value = 1; if (!sword) m.userData.u.uDark.value = .55; v.ms.push(m.userData.u); const e = 1 - Math.abs(i / Math.max(1, n - 1) - .5) * .7, h = rnd(2.1, 3.5) * (sword ? 1.25 : 1) * e * (j ? .62 : 1); s.position.set((i + .5) * len / n - len / 2 + rnd(-.08, .08), 0, j ? rnd(.28, .5) * (i % 2 ? 1 : -1) : rnd(-.12, .12));
            // +z を上へ。剣は切先を上に
            s.rotation.set(-Math.PI / 2 + rnd(-.13, .13) + (j ? .26 * (i % 2 ? 1 : -1) : 0), rnd(-.12, .12), sword ? rnd(-.3, .3) : rnd(TAU), 'XYZ'); const wd = sword ? h * 1.25 : rnd(1.5, 2.5); s.scale.set(wd, wd, h); s.userData = { h, d: Math.abs(i / n - .5) * .26 + j * .05, up: sword, shape: sword ? 'blade' : 'pillar', k }; s.castShadow = s.receiveShadow = true; v.sp.push(s); o.add(s); } }
        else { v.sh = new Shell({ flat: true, len, hgt: 3.1, solid: false, k: g.look.a, c }); v.sh.mesh.position.set(g.x * S, 0, g.y * S); v.sh.mesh.rotation.y = -Math.atan2(g.by - g.ay, g.bx - g.ax); this.scene.add(v.sh.mesh); const mc = makeCircle(g.look.a, g.col, { gain: 1.3, reveal: 1 }); mc.position.y = 1.6; mc.scale.setScalar(1.2); o.add(mc); v.mc = mc; }
        this.scene.add(o); this.wards.set(g.id, v); if (v.solid) { fx.burst(V(g.x * S, .2, g.y * S), c, 26, { type: T.SHARD, speed: 5, up: 1.2, size: .12, grav: 9, life: 1.3, gain: 1.4, spread: len * .3 }); fx.burst(V(g.x * S, .2, g.y * S), col('#30303c'), 10, { type: T.SMOKE, speed: 2.4, size: 1.2, gain: .12, end: 2, life: 1.8, spread: len * .3 }); fx.shake(V(g.x * S, 1, g.y * S), .34); if (fx.debris) for (let i = 0; i < 5; i++) { const q = i / 4 - .5, a = Math.atan2(g.by - g.ay, g.bx - g.ax); fx.debris.burst(V(g.x * S + Math.cos(a) * len * q, .1, g.y * S + Math.sin(a) * len * q), 5, { speed: 3.6, up: 1.3, size: .17 }); } } v.hp = g.hp; }
      v.t += dt; v.g.visible = vis(g); v.g.position.set(g.x * S, 0, g.y * S); v.g.rotation.y = -Math.atan2(g.by - g.ay, g.bx - g.ax); const hp = clamp(g.hp / g.max, 0, 1);
      if (v.solid) { for (const s of v.sp) { const k = clamp((v.t - s.userData.d) / .17, 0, 1), y = (1 - (1 - k) ** 3) * (1 + .10 * Math.sin(k * Math.PI)); s.position.y = s.userData.h * (s.userData.up ? y * .86 - .5 : y - 1.04); s.visible = k > 0; const kc = s.userData.kick || 0; if (kc > .01) { s.userData.kick = kc * Math.exp(-6 * dt); s.position.z = (s.userData.z0 ??= s.position.z) + Math.sin(t * 38) * .10 * kc; } } for (const mu of v.ms) { mu.uCrack.value = damp(mu.uCrack.value, 1 - hp, 6, dt); mu.uHeat.value = damp(mu.uHeat.value, 0, 2.2, dt); mu.uGlow.value = damp(mu.uGlow.value, .7, 5, dt); if (g.hp < v.hp - .5) mu.uGlow.value = 1.7; } } else { v.sh.mesh.visible = v.g.visible; v.sh.mesh.position.set(g.x * S, 0, g.y * S); v.sh.step(dt, v.t, 1 - hp, this.eye); v.mc.rotation.z += dt; v.mc.visible = hp > .35; }
      if (g.hp < v.hp - .01) { const h = this.near(v.g.position, len / 2 + 3), q = h ? h.p : v.g.position.clone().setY(1.3); if (v.sh) v.sh.hit(q); else { const lp = v.g.worldToLocal(q.clone()); for (const s of v.sp) { const d = Math.abs(s.position.x - lp.x); s.userData.kick = Math.max(s.userData.kick || 0, Math.exp(-d * 1.2)); } } v.last = h; this.onGuard && this.onGuard(q, g.matter, (v.hp - g.hp) / g.max, 1 - hp, h && h.d); } v.hp = g.hp; if (!v.solid) fx.light(V(g.x * S, 1.3, g.y * S), c, 14, 14); else if (v.t < 1.2) fx.light(V(g.x * S, .3, g.y * S), c, 30 * (1 - v.t / 1.2), 14);
    }
    for (const [id, v] of this.wards) if (!seen.has(id)) {
      const at = v.g.position.clone();
      if (v.sh) this.finish(v.sh, at, v.last, false);
      else if (this.wasBroken(at.x / S, at.z / S)) {
        // 鋼の壁：当たった所から順に折れ、力の向きへ倒れる
        const h = v.last || this.near(at, 9), d = h ? h.d : V(rnd(-1, 1), 0, rnd(-1, 1)).normalize(), hp = h ? h.p : at, q = V(); let i = 0; for (const s of v.sp) { if (!s.visible) continue; s.getWorldPosition(q); const far = Math.hypot(q.x - hp.x, q.z - hp.z), near = Math.exp(-far * .45); fx.add(snap(s, { n: near > .35 ? 3 : 2, dir: d, speed: 2 + 5.5 * near, up: .5 + near, delay: far * .035, life: rnd(3.4, 4.6), onLand: i++ % 4 === 0 ? z => this.onLand && this.onLand(z, 1) : null })); }
        this.onBreak && this.onBreak(at, hp, true, false, d, v.c);
      } else for (const s of v.sp) { const u = s.material.userData.u; this.scene.attach(s); const wp = s.position.clone(); fx.add({ obj: s, life: .9, up: k => { s.position.y = wp.y - k * k * 1.6; u.uDis.value = k * 1.05; } }); }
      this.kill(v.g); this.wards.delete(id);
    }
  }
  others(w, dt, t) {
    const seen = new Set(), fx = this.fx;
    for (const s of w.strikes) { seen.add(s.id); let v = this.warns.get(s.id); if (!v) { const g = new THREE.Group(), c = ['base', 'divide'].map((k, i) => { const m = makeCircle(k, '#ff3a4a', { gain: 2.6 }); m.rotation.x = -Math.PI / 2; m.position.y = .08 + i * .02; m.scale.setScalar(s.r * S); g.add(m); return m; }); g.position.set(s.x * S, 0, s.y * S); this.scene.add(g); v = { g, c }; this.warns.set(s.id, v); } const k = s.t / s.delay; v.c.forEach((m, i) => { U_circle(m, Math.min(1, k * 1.5), .4 + k); m.rotation.z += dt * (i ? -3 : 1.5) * (1 + k * 4); }); fx.light(V(s.x * S, .8, s.y * S), col('#ff3a4a'), 40 * k, 18); if (Math.random() < k * dt * 30) fx.arc(V(s.x * S + rnd(-1, 1) * s.r * S, 0, s.y * S + rnd(-1, 1) * s.r * S), V(s.x * S + rnd(-2, 2), rnd(2, 6), s.y * S + rnd(-2, 2)), col('#dfe6ff'), { w: .03, life: .12 }); if (Math.random() < dt * 60) fx.P.emit(V(s.x * S + rnd(-1, 1) * s.r * S, .05, s.y * S + rnd(-1, 1) * s.r * S), V(0, rnd(3, 9) * k, 0), col('#ff7a80'), 2, .6, .035, T.SPARK, { drag: .3 }); }
    for (const [id, v] of this.warns) if (!seen.has(id)) { this.kill(v.g); this.warns.delete(id); }
    const cs = new Set(); for (const d of w.decoys) { cs.add(d.id); let v = this.clones.get(d.id); if (!v) { const m = new THREE.Mesh(geo('ghost', () => new THREE.CapsuleGeometry(.34, 1.15, 8, 24)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: U.t, uC: { value: col(d.col) } }, vertexShader: FACE, fragmentShader: `uniform vec3 uC;uniform float uT;varying vec3 vP,vN,vV;${NOISE}void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6);float s=.6+.4*sin(vP.y*60.-uT*9.);gl_FragColor=vec4(uC*(f*2.*s+.12*fbm3(vP*4.+uT)),1.);}` })); const g = new THREE.Group(); m.position.y = d.boss ? 3.1 : 1; m.scale.setScalar(d.boss ? 2.8 : 1); g.add(m); this.scene.add(g); v = { g }; this.clones.set(d.id, v); } v.g.position.set(d.x * S, 0, d.y * S); }
    for (const [id, v] of this.clones) if (!cs.has(id)) { this.kill(v.g); this.clones.delete(id); }
  }
}
const fx_ = (fx, p, c, i) => fx.light(p, c, i, 11), g_ = (g, k) => g.scale.setScalar(k), lerpA = (a, k) => { const n = Math.round(a / TAU) * TAU; return a + (n - a) * k; };
