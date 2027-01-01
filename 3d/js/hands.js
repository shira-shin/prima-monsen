// 自分の手。原理ごとに結ぶ形（印）が違い、両手のあいだで術が育つ
import { THREE, V, U, NOISE, TAU, rnd, clamp, damp, lerp, PCOL, PIDX, col, makeCircle, U_circle, D } from './common.js';
import { T } from './fx.js';
import { knead, raise, loose, formOf } from './gesture.js'; import { createMatter, SPIN } from './matter.js';
const L = [[.046, .029, .022], [.050, .032, .024], [.047, .030, .023], [.037, .023, .020]], X = [-.033, -.011, .011, .032], Z = [-.050, -.054, -.051, -.043];
// 形： p 位置, r 回転, f 指の曲げ（人差・中・薬・小, 親）, s 指の開き
const P = (p, r, f, s = .06) => ({ p, r, f, s });
const POSE = {
  idle:    [P([.23, -.25, -.44], [.35, .30, .95], [.35, .42, .5, .55, .3])],
  hold:    [P([.175, -.215, -.45], [.55, .42, 1.12], [.42, .5, .55, .55, .25], .1)],
  motion:  [P([.12, -.13, -.56], [.35, .10, .25], [.02, .05, .1, .2, .1], .13), P([.21, -.24, -.40], [.5, .4, 1.2], [.9, 1, 1, 1, .7])],
  bind:    [P([.055, -.17, -.47], [1.05, .75, .95], [1.15, 1.15, 1.15, 1.1, .8], .02)],
  divide:  [P([.035, -.10, -.50], [1.1, .05, 1.52], [.02, .02, .03, .05, .5], 0), P([.17, -.24, -.44], [.2, .3, .3], [.15, .2, .2, .25, .1], .14)],
  convert: [P([.06, -.10, -.47], [.25, .9, .05], [.35, .3, .35, .45, .2], .12), P([.05, -.27, -.47], [-.15, .8, 2.95], [.35, .3, .35, .45, .2], .12)],
  grow:    [P([.13, -.16, -.49], [1.15, .1, 1.05], [.0, .0, .02, .05, -.25], .24)],
  phase:   [P([.045, -.11, -.45], [1.38, .12, .4], [.03, .03, 1.5, 1.5, .95], .02), P([.10, -.21, -.46], [.9, .5, 1.1], [.05, .05, 1.4, 1.4, .9], .03)],
  charge:  [P([.12, -.17, -.38], [1.05, .30, .75], [.28, .24, .3, .4, .15], .16)],
  cast:    [P([.085, -.095, -.66], [1.42, .05, .15], [.04, .0, .03, .1, -.15], .19), P([.19, -.20, -.50], [1.15, .3, .7], [.25, .2, .25, .35, .1], .14)],
  guard:   [P([.13, -.10, -.55], [1.45, .12, .35], [.04, .02, .03, .08, .0], .14)],
  recoil:  [P([.17, -.15, -.36], [1.15, .25, .5], [.35, .35, .4, .45, .2], .12)]
};
function seg(r0, r1, l) { const g = new THREE.CapsuleGeometry(1, 1.0, 6, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = clamp((y + .5), 0, 1), r = lerp(r0, r1, t); p.setXYZ(i, p.getX(i) * r, y > .5 ? l + (y - .5) * r1 : y < -.5 ? (y + .5) * r0 : t * l, p.getZ(i) * r * .92); } g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return g; }
class Hand {
  constructor(side, glove, trim, glow, cloth) {
    this.side = side; this.g = new THREE.Group(); const h = this.h = new THREE.Group(); this.g.add(h); h.scale.x = side; this.f = [];
    const pg = new THREE.SphereGeometry(1, 30, 22), p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = v => Math.sign(v) * Math.pow(Math.abs(v), .62); p.setXYZ(i, k(x) * (.043 - .006 * z * -1 * (z > 0 ? 1 : 0)) * (1 - Math.max(0, z) * .18), k(y) * (.0165 + .004 * Math.max(0, z)) - (y < 0 ? .004 * Math.exp(-((x + .5) ** 2 + z * z) * 3) : 0), k(z) * .051); } pg.computeVertexNormals();
    h.add(new THREE.Mesh(pg, glove));
    for (let i = 0; i < 4; i++) { let par = new THREE.Group(); par.position.set(X[i], .002, Z[i] + .006); h.add(par); const js = [par]; for (let j = 0; j < 3; j++) { const r = [.0108, .0095, .0084][j] * (i === 3 ? .87 : 1), m = new THREE.Mesh(seg(r, r * .9, L[i][j]), glove); par.add(m); if (j < 2) { const kn = new THREE.Mesh(G2.t, j ? glow : trim); kn.scale.setScalar(r * 1.03); kn.position.z = -L[i][j] * .52; par.add(kn); const n = new THREE.Group(); n.position.z = -L[i][j]; par.add(n); par = n; js.push(n); } } this.f.push(js); }
    const t0 = new THREE.Group(); t0.position.set(-.034, -.004, .018); t0.rotation.set(-.25, .85, .35); h.add(t0); const m0 = new THREE.Mesh(seg(.0165, .0125, .044), glove); t0.add(m0); const t1 = new THREE.Group(); t1.position.z = -.044; t0.add(t1); t1.add(new THREE.Mesh(seg(.0122, .0108, .031), glove)); const t2 = new THREE.Group(); t2.position.z = -.031; t1.add(t2); t2.add(new THREE.Mesh(seg(.0108, .009, .025), glove)); this.t = [t0, t1, t2];
    // 手の甲の紋と、手首・袖
    this.sig = makeCircle('great', '#ffffff', { reveal: 1, alpha: .5, gain: 1, size: 512 }); this.sig.rotation.x = -Math.PI / 2; this.sig.position.set(0, .0235, .002); this.sig.scale.setScalar(.030); h.add(this.sig);
    const w = new THREE.Mesh(seg(.027, .024, .075), glove); w.position.z = .115; h.add(w); const cuff = new THREE.Mesh(new THREE.TorusGeometry(.0335, .0042, 10, 40), trim); cuff.position.z = .078; cuff.scale.y = .8; h.add(cuff);
    const pr = [[.105, .063], [.12, .066], [.20, .072], [.34, .085], [.52, .105]].map(q => new THREE.Vector2(q[1], q[0])), sg = new THREE.LatheGeometry(pr.reverse(), 60); sg.rotateX(Math.PI / 2); const sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { const a = Math.atan2(sp.getY(i), sp.getX(i)), z = sp.getZ(i), f = 1 + .055 * Math.cos(a * 7 + z * 9) + .04 * Math.sin(z * 46 + a * 2) - .1 * (Math.sin(a) > 0 ? 1 : 0); sp.setXY(i, sp.getX(i) * f, sp.getY(i) * f - .006); } sg.computeVertexNormals(); this.sleeve = new THREE.Mesh(sg, cloth); h.add(this.sleeve);
    const st = new THREE.Mesh(new THREE.TorusGeometry(.064, .0035, 8, 60), trim); st.position.set(0, -.006, .106); st.scale.y = .95; h.add(st); this.band = st;
    this.c = JSON.parse(JSON.stringify(POSE.idle[0])); this.q = new THREE.Quaternion(); this.g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.receiveShadow = false; } });
  }
  to(P, k, dt, off, M) {
    const c = this.c, e = 1 - Math.exp(-k * dt), s = this.side; for (let i = 0; i < 3; i++) { c.p[i] += ((M ? M(P.p[i], i) : P.p[i]) - c.p[i]) * e; } for (let i = 0; i < 5; i++) c.f[i] += (P.f[i] - c.f[i]) * e; c.s += (P.s - c.s) * e;
    E1.set(P.r[0], P.r[1] * s, -P.r[2] * s, 'YXZ'); Q1.setFromEuler(E1); this.h.quaternion.slerp(Q1, e); this.g.position.set(c.p[0] * s + off.x, c.p[1] + off.y, c.p[2] + off.z);
    this.f.forEach((j, i) => { const b = c.f[i]; j[0].rotation.set(-b * .85, (1.5 - i) * c.s, 0); j[1].rotation.x = -b * 1.15; j[2].rotation.x = -b * .75; }); this.t[1].rotation.x = -c.f[4] * .7; this.t[2].rotation.x = -c.f[4] * .8; this.t[0].rotation.y = .85 - c.f[4] * .5;
  }
}
const E1 = new THREE.Euler(), Q1 = new THREE.Quaternion(), G2 = { t: new THREE.TorusGeometry(1, .16, 8, 24) };

export class Hands {
  constructor(camera, scene, ink) {
    this.camera = camera; const g = this.g = new THREE.Group(); camera.add(g); scene.add(camera);
    this.glove = new THREE.MeshPhysicalMaterial({ color: 0x15131a, roughness: .5, metalness: .05, clearcoat: .25, clearcoatRoughness: .5 }); this.glove.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL;${NOISE}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat gr=fbm3(vL*420.);roughnessFactor+=(gr-.5)*.5;diffuseColor.rgb*=.65+.7*gr;'); };
    this.trim = new THREE.MeshStandardMaterial({ color: 0xb98f45, metalness: 1, roughness: .3 }); this.glow = new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: .3, metalness: .7, emissive: 0xffffff, emissiveIntensity: 0 });
    this.cloth = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(ink).multiplyScalar(.12).lerp(new THREE.Color(0x08080c), .4), roughness: .85, sheen: 1, sheenColor: new THREE.Color(ink).multiplyScalar(.35), sheenRoughness: .4, side: THREE.DoubleSide });
    this.R = new Hand(1, this.glove, this.trim, this.glow, this.cloth); this.L = new Hand(-1, this.glove, this.trim, this.glow, this.cloth);
    // rig：手・核・陣・創った物。一人称ではカメラに、三人称では体の胸の前に載せ替える
    this.rig = new THREE.Group(); g.add(this.rig); this.rig.add(this.R.g, this.L.g); this.third = false; this.k = 1; this.gst = knead('', 0); this.act = null; this.vessel = 'bolt'; this.mat = null; this.mk = ''; this.form = 0; this.heat = 0; this.wait = 0; this.mp = V(); this.rx = 0;
    this.pose = 'idle'; this.poseT = 0; this.color = new THREE.Color('#d9cfbd'); this.gl = 0; this.sway = V(); this.kick = 0; this.swap = false; this.over = 0;
    // 両手のあいだの核
    this.core = new THREE.Group(); this.core.position.set(0, -.155, -.60); this.rig.add(this.core);
    this.cu = { uT: U.t, uW: { value: [0, 0, 0, 0, 0, 0] }, uCol: { value: D.principleOrder.map(k => PCOL[k]) }, uN: { value: 0 }, uOver: { value: 0 }, uCh: { value: 0 } };
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 36), new THREE.ShaderMaterial({ uniforms: this.cu, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform float uT,uOver,uCh;varying vec3 vP,vN,vV;${NOISE}void main(){vP=position;float n=fbm3(position*2.2+uT*(.8+uCh*2.));vec3 p=position*(1.+(n-.45)*(.35+uOver*.7));vec4 m=modelViewMatrix*vec4(p,1.);vN=normalMatrix*normal;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `uniform float uT,uW[6],uN,uOver,uCh;uniform vec3 uCol[6];varying vec3 vP,vN,vV;${NOISE}
       void main(){float f=abs(dot(normalize(vN),normalize(vV)));vec3 q=vP*1.7;float a=uT*.9;q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz;q+=vec3(fbm3(q+uT*.4),fbm3(q+5.-uT*.3),fbm3(q+9.))*1.3;
        vec3 c=vec3(0.);float tot=.001;for(int i=0;i<6;i++){float n=vn3(q*1.6+float(i)*13.7+uT*.25);float w=uW[i]*pow(n,3.)*8.;c+=uCol[i]*w;tot+=w;}c/=max(tot,.6);
        float v=pow(ridge3(q*1.5+uT*.3),5.);float rim=pow(1.-f,1.7);float hot=pow(f,3.);float dk=uW[3]*.5;
        vec3 o=c*(.30+v*2.6+rim*1.5)+mix(c,vec3(1.),.8)*pow(hot,2.2)*(.35+uCh*2.6)*(1.-min(dk,.95));o=mix(o,vec3(.9,.05,.06)*(v*4.+rim)+c*.2,uOver*(.4+.4*sin(uT*31.)));
        float al=smoothstep(0.,.35,f)*(.35+min(dk,.6));gl_FragColor=vec4(o*smoothstep(0.,.25,f)*uN,al*uN);}` })); this.core.add(this.ball); this.ball.renderOrder = 11; this.ball.frustumCulled = false;
    this.sats = []; this.circles = []; this.ringG = new THREE.Group(); this.ringG.position.set(0, -.235, -.98); this.rig.add(this.ringG);
    // 光と影は手の届く所だけを照らす
    this.wp = V(); this.wc = V();
  }
  setPose(p, t = .34) { this.pose = p; this.poseT = t; }
  // 視点の切替：frame があれば体へ、無ければカメラへ
  mount(frame) { this.third = !!frame; this.k = frame ? 2.6 : 1; (frame || this.g).add(this.rig); this.rig.position.set(0, 0, 0); for (const h of [this.R, this.L]) { h.sleeve.visible = h.band.visible = !frame; h.g.traverse(o => { if (o.isMesh) o.castShadow = !!frame; }); } if (this.mat) this.mat.castShadow = !!frame; }
  loose(vessel) { this.act = { v: vessel, t: 0 }; this.setPose(vessel === 'body' ? 'grow' : 'cast', .42); if (this.mat) { this.form = 0; this.wait = .28; } }
  // 術が離れる場所：物質ならその物、光なら陣の中心
  muzzle(out = V()) { return this.mat && this.form > .3 ? this.mat.getWorldPosition(out) : this.ringG.getWorldPosition(out); }
  // 創る物を、編んだ段に合わせて差し替える
  setMatter(shape, k) { const key = shape ? shape + k : ''; if (key === this.mk) return; this.mk = key; const f = this.form; if (this.mat) { this.rig.remove(this.mat); this.mat.material.dispose(); this.mat = null; } if (!shape) { this.form = 0; return; } this.mat = createMatter(shape, k); this.mat.castShadow = this.third; this.mat.frustumCulled = false; this.mat.userData.k = k; this.rig.add(this.mat); this.form = Math.min(f, .3); this.heat = 1; this.mat.quaternion.setFromEuler(new THREE.Euler(-1.2, Math.PI, 0, 'YXZ')); }
  corePos(out = this.wc) { return this.core.getWorldPosition(out); }
  ringPos(out = V()) { return this.ringG.getWorldPosition(out); }
  // 原理を一つ重ねる：その原理の印を結び、指先から核へ落とす
  add(k, n, fx) {
    this.swap = !this.swap; this.setPose(k, .62); this.kn = { k, t: 0 }; const i = PIDX[k], c = PCOL[k], solid = k === 'bind' || k === 'divide';
    const g = k === 'bind' ? new THREE.OctahedronGeometry(.0125) : k === 'divide' ? new THREE.TetrahedronGeometry(.015) : k === 'phase' ? new THREE.TorusGeometry(.017, .0016, 6, 30) : k === 'convert' ? new THREE.SphereGeometry(.011, 14, 10) : new THREE.IcosahedronGeometry(.0085, 2);
    const m = k === 'convert' ? new THREE.MeshBasicMaterial({ color: 0x020004 }) : new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(solid ? 2.2 : 3.5), transparent: true, opacity: .95 }), o = new THREE.Mesh(g, m); if (k === 'convert') { const r = new THREE.Mesh(new THREE.TorusGeometry(.017, .0022, 6, 30), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(4) })); o.add(r); }
    o.renderOrder = 12; o.frustumCulled = false; this.core.add(o); this.sats.push({ o, k, t: 0, a: rnd(TAU), tilt: rnd(-1.1, 1.1), v: { motion: 7, bind: 1.6, divide: 4.2, convert: -2.4, grow: 2.4, phase: 1.1 }[k] * rnd(.85, 1.15), from: V(this.swap ? .15 : -.15, .06, .12) });
    const p = this.corePos().clone(); const K = this.k; fx.gather(p, c, 26, .5 * K, .3, { size: .008 * K, gain: 3 }); if (k === 'divide') for (let j = 0; j < 3; j++) fx.arc(p, p.clone().add(V(rnd(-.2, .2), rnd(-.15, .2), rnd(-.2, .2)).multiplyScalar(K)), c, { w: .004 * K, life: .2 });
    this.pulse = 1; fx.trauma = Math.max(fx.trauma, .06 + n * .012);
  }
  clear() { for (const s of this.sats) this.drop(s.o); this.sats.length = 0; for (const c of this.circles) { c.out = .001; } this.old = (this.old || []).concat(this.circles); this.circles = []; }
  // 放ったあと、同じ術がもう一度手の中で組み上がる
  regrow() { this.br = 0; this.sats.forEach(s => { s.t = -rnd(.6); }); for (const c of this.circles) c.r = 0; }
  drop(o) { this.core.remove(o); o.traverse(x => { if (x.material) { x.material.dispose(); x.geometry.dispose(); } }); }
  // 編んだものがそのまま陣の層になる：点を足すほど輪が増え、段をつなぐと奥へもう一枚開く
  sync(weave) {
    const want = []; weave.stages.forEach((s, si) => { const ks = Object.entries(s.p).filter(e => e[1]); if (ks.length || si === weave.stages.length - 1) want.push(['base', si, 0, ks[0] ? ks[0][0] : null]); let j = 1; for (const [k, n] of ks) for (let q = 0; q < n; q++) want.push([k, si, j++, k]); });
    const key = w => w.join('/'), have = new Map(this.circles.map(c => [c.key, c])), next = [];
    for (const w of want) { let c = have.get(key(w)); if (c) have.delete(c.key); else { const m = makeCircle(w[0], w[3] ? PCOL[w[3]] : '#d9cfbd', { gain: 1.25, alpha: .8, order: 10 }); this.ringG.add(m); c = { key: key(w), m, r: 0, si: w[1], j: w[2] }; } next.push(c); }
    this.old = (this.old || []).concat([...have.values()].map(c => (c.out = .001, c))); this.circles = next; this.nStage = weave.stages.length;
    const W = this.cu.uW.value; W.fill(0); let tot = 0; for (const s of weave.stages) for (const k in s.p) { W[PIDX[k]] += s.p[k]; tot += s.p[k]; } this.tot = tot; this.color.setRGB(0, 0, 0); for (const k in PIDX) this.color.add(PCOL[k].clone().multiplyScalar(W[PIDX[k]] ** 2 / Math.max(1, W.reduce((n, v) => n + v * v, 0)))); if (!tot) this.color.set('#d9cfbd');
    const need = {}; for (const s of weave.stages) for (const k in s.p) need[k] = (need[k] || 0) + s.p[k]; for (let i = this.sats.length - 1; i >= 0; i--) { const s = this.sats[i]; if ((need[s.k] = (need[s.k] || 0) - 1) < 0) { this.drop(s.o); this.sats.splice(i, 1); } }
  }
  update(dt, t, st, fx) {
    const { charging, chargeK, vel, look, over } = st, K = this.k, third = this.third; this.over = damp(this.over, over > 0 ? Math.min(1, .3 + over * .25) : 0, 6, dt); this.poseT -= dt; const busy = this.poseT > 0, tot = this.tot || 0;
    // 所作：練る → 起こす → 放つ
    let G = knead('', 0); if (this.act && (this.act.t += dt / .55) < 1) G = loose(this.act.v, this.act.t); else { this.act = null; if (charging) G = raise(this.vessel, chargeK); else if (this.kn && (this.kn.t += dt / .62) < 1) G = knead(this.kn.k, this.kn.t); } this.gst = G;
    const name = busy ? this.pose : charging ? 'charge' : tot ? 'hold' : 'idle', ps = POSE[name] || POSE.idle; let a = ps[0], b = ps[1] || ps[0]; this.kick = Math.max(0, this.kick - dt * 4.5); if (third && name === 'idle') a = b = REST;
    if (!third) { this.sway.x = damp(this.sway.x, clamp(-look.x * .0011, -.04, .04), 10, dt); this.sway.y = damp(this.sway.y, clamp(look.y * .0011, -.04, .04), 10, dt); } else this.sway.set(0, 0, 0);
    const bob = Math.min(1, vel / 9), jr = ((charging ? .0022 + chargeK * .003 : 0) + this.over * .006) * (third ? 1.6 : 1), amp = third ? 1.75 : .72, off = (side, o) => V((this.sway.x + rnd(-jr, jr)) + o[0] * amp * (side ? -1 : 1) + (third ? 0 : Math.cos(t * 5.2) * .007 * bob), this.sway.y + o[1] * amp + (third ? 0 : Math.abs(Math.sin(t * 5.2)) * -.009 * bob) + Math.sin(t * 1.5 + side * 1.3) * (third ? .012 : .0035) + rnd(-jr, jr), o[2] * amp + this.kick * .09 + (third && name === 'idle' ? Math.sin(t * 7 + side * 3.14) * .16 * bob + .06 * bob : 0));
    const map = third && name !== 'idle' ? (v, i) => i === 0 ? v * 1.55 + .03 : i === 1 ? v * 1.15 + .27 : v * 1.02 : null, sp = busy ? (name === 'cast' ? 34 : 17) : 9, lead = this.swap; this.R.to(lead ? a : b, sp, dt, off(0, lead ? G.a : G.b), map); this.L.to(lead ? b : a, sp, dt, off(1, lead ? G.b : G.a), map);
    this.rx = damp(this.rx, third && (tot || charging) ? 1 : 0, 6, dt); if (third) this.rig.position.set(.24 * this.rx, .05 * this.rx, -.02 * this.rx); else this.rig.position.set(0, 0, 0);
    this.gl = damp(this.gl, tot ? 1 + tot * .25 + (charging ? 2 + chargeK * 5 : 0) : .15, 8, dt); this.glow.emissive.copy(this.color); this.glow.emissiveIntensity = this.gl * 1.2; for (const h of [this.R, this.L]) { h.sig.material.uniforms.uC.value.copy(this.color); h.sig.material.uniforms.uA.value = .12 + this.gl * .22; h.sig.rotation.z += dt * (.4 + this.gl * .4); }
    this.pulse = damp(this.pulse || 0, 0, 7, dt); const r = tot ? (.024 + Math.sqrt(tot) * .0125) * (1 + this.pulse * .6 + (charging ? -.15 + chargeK * .5 : 0)) : 0; this.br = damp(this.br || 0, r, 12, dt); this.ball.scale.setScalar(Math.max(.0001, this.br)); this.ball.visible = this.br > .002; this.cu.uN.value = Math.min(1, this.br * 40); this.cu.uOver.value = this.over; this.cu.uCh.value = charging ? chargeK : this.pulse * .5;
    const q = third ? 1.75 : 1; this.core.scale.setScalar(q); this.ringG.scale.setScalar(third ? 2.5 : 1); const cy = (third ? .14 : -.155) + (charging ? .035 * q : 0); this.core.position.set(this.sway.x * .7, damp(this.core.position.y, cy, 8, dt), -(third ? .66 : .60) + this.kick * .06); this.ringG.position.x = 0; this.ringG.position.z = third ? -1.35 : -.98;
    for (const s of this.sats) { s.t = Math.min(1, s.t + dt * 3.4); s.o.visible = s.t > 0; s.a += s.v * dt * (charging ? 2.6 : 1); const e = 1 - Math.pow(1 - Math.max(0, s.t), 3), R = (this.br + .032) * (charging ? 1 - chargeK * .55 : 1), x = Math.cos(s.a) * R, z = Math.sin(s.a) * R; s.o.position.set(x, z * Math.sin(s.tilt), z * Math.cos(s.tilt)).lerp(s.from, 1 - e); if (this.over > .1) s.o.position.add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(.006 * this.over)); s.o.rotation.set(t * 2 + s.a, t * 1.7, 0); }
    this.ringG.position.y = damp(this.ringG.position.y, third ? .16 : charging ? -.14 : -.235, 10, dt); this.matter(dt, t, charging, chargeK, tot, fx); this.ringG.rotation.x = damp(this.ringG.rotation.x, charging || this.kick > .1 ? 0 : -.55, 10, dt);
    const n = this.nStage || 1; for (const c of this.circles) { c.r = Math.min(1, c.r + dt * 2.8); const rel = c.si - (n - 1), sz = (c.j ? .185 * (1 - (c.j - 1) * .085) : .225) * (rel ? .74 : 1) * (charging ? 1 + chargeK * .22 : 1); c.m.scale.setScalar(sz * (.7 + .3 * c.r)); c.m.position.set(0, 0, -c.j * .035 + rel * .30 * -1 - (charging ? chargeK * c.j * .05 : 0)); c.m.rotation.z += dt * (c.j % 2 ? 1 : -1) * (.35 + c.j * .1 + (charging ? 5 : 0)); U_circle(c.m, c.r, (tot ? .5 : .16) * (rel ? .6 : 1)); }
    for (let i = (this.old || []).length - 1; i >= 0; i--) { const c = this.old[i]; c.out += dt * 3.4; c.m.scale.multiplyScalar(1 + dt * 5); U_circle(c.m, 1, .5 * (1 - c.out)); if (c.out >= 1) { this.ringG.remove(c.m); c.m.material.dispose(); this.old.splice(i, 1); } }
    if (tot) { const p = this.corePos(); fx.light(p, this.color, (.35 + tot * .13) * (charging ? 1.6 + chargeK * 4 : 1) * (1 + this.over * rnd(-.6, .8)) * (third ? 9 : 1), (9 + tot) * (third ? 1.5 : 1)); if (charging && Math.random() < dt * 60) fx.gather(p, this.color, 1, .9 * (third ? 2.2 : 1), .3, { size: .011 * K }); if (this.over > .1 && Math.random() < dt * 22 * this.over) { const h = Math.random() < .5 ? this.R : this.L; fx.arc(p, h.g.getWorldPosition(V()).add(V(0, .02, 0)), col('#ff3038'), { w: .0045 * K, life: .13, jag: .4 }); } }
  }
  // 物質の創造：柄から切先へ灼けた縁が走り、溜めの終わりに冷えて素材になる。構えは立てて、放つ直前に狙いへ倒す
  matter(dt, t, charging, k, tot, fx) {
    const m = this.mat; if (!m) return; const third = this.third, u = m.userData.u; this.wait -= dt; const want = this.wait > 0 ? 0 : formOf(tot, charging ? k : 0); this.form = this.form < want ? Math.min(want, this.form + dt * (charging ? 5.5 : .95)) : damp(this.form, want, 12, dt); const moving = want - this.form > .004;
    this.heat = damp(this.heat, moving || (charging && k < .8) ? 1 : charging ? .35 : .55, moving ? 14 : 5, dt); u.uForm.value = this.form; u.uHeat.value = this.heat; u.uGlow.value = .7 + (charging ? k * 2.4 : 0); m.visible = this.form > .02;
    const e = charging ? k * k * (3 - 2 * k) : 0, disc = SPIN[m.userData.shape] === 'disc', L = (third ? 2.0 : .92) * (1 + (this.bigK = damp(this.bigK || 0, this.big || 0, 9, dt)) * (third ? .55 : .30)); m.scale.setScalar(L * (disc ? .62 : 1));
    this.mp.set(third ? .74 : .30, third ? .44 : -.045, third ? -.30 : -.98); if (charging) this.mp.add(V(third ? -.02 : -.06, third ? .22 * e : .10 * e, (third ? .30 : .12) * e)); this.mp.y += (this.bigK || 0) * (third ? .34 : .05); this.mp.x += (this.bigK || 0) * (third ? .12 : .05); this.mp.y += Math.sin(t * 1.9) * .012 * (third ? 1.6 : 1); m.position.lerp(this.mp, 1 - Math.exp(-11 * dt));
    E1.set(disc ? -1.15 * (1 - e) : -1.26 * (1 - e) - .03, disc ? t * 1.2 : 0, 0); Q1.setFromEuler(E1); QY.setFromAxisAngle(UP, Math.PI); Q1.premultiply(QY); if (!disc) Q1.multiply(QZ.setFromAxisAngle(FW, Math.PI / 2 * e + Math.sin(t * .8) * .5)); m.quaternion.slerp(Q1, 1 - Math.exp(-13 * dt));
    if (!m.visible) return; m.updateWorldMatrix(true, false); const s = m.getWorldScale(V()).x, c = PCOL[m.userData.k], K = third ? 1 : .42; if (moving || charging) { const z = clamp(this.form * 1.2 - .1, 0, 1) - .5, f = m.localToWorld(V(0, 0, disc ? 0 : z)); fx.light(f, c, third ? 26 : 2.2, third ? 12 : 6);
      if (Math.random() < dt * 90) fx.gather(f, c, 2, .7 * s, .28, { size: .026 * K, gain: 3 }); if (Math.random() < dt * 60) fx.P.emit(f, V(rnd(-1, 1), rnd(.2, 1.8), rnd(-1, 1)).multiplyScalar(third ? 1.2 : .5), c, 4, rnd(.35, .8), .022 * K, T.SPARK, { drag: 1, grav: 3 }); }
  }
}
const REST = P([.33, -.40, -.02], [-1.15, .15, .35], [.30, .34, .40, .45, .2], .05), QY = new THREE.Quaternion(), QZ = new THREE.Quaternion(), UP = V(0, 1, 0), FW = V(0, 0, 1);
