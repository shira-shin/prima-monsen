// 術者たち：フードの影に目だけが光る。布は動きに遅れ、散るときは紋がほどけて灰になる
import { THREE, D, S, TAU, V, U, NOISE, rnd, clamp, damp, col, PCOL, makeCircle, U_circle } from './common.js';
import { mergeGeometries } from '../vendor/jsm/BufferGeometryUtils.js';
import { T } from './fx.js';

function lathe(profile, folds, depth, seg = 72, flat = .78) {
  const n = profile.length, pos = [], uv = [], ix = [];
  for (let j = 0; j < n; j++) for (let i = 0; i <= seg; i++) {
    const [y, r] = profile[j], a = i / seg * TAU, h = 1 - j / (n - 1), f = depth * h * h;
    const k = 1 + f * (Math.cos(a * folds) * .6 + Math.cos(a * (folds * 2 + 1) + 1.3) * .28 + Math.cos(a * 3 + .7) * .35), z = 1 - (1 - flat) * (1 - h);
    pos.push(Math.sin(a) * r * k, y, Math.cos(a) * r * k * z); uv.push(i / seg, y);
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const smooth = (pts, n) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[1], p[0], 0))); return c.getPoints(n).map(p => [p.y, p.x]); };
const G = {};
function geos() {
  if (G.robe) return G;
  G.robe = lathe(smooth([[.02, .60], [.25, .50], [.6, .37], [.98, .215], [1.2, .245], [1.42, .235], [1.52, .13], [1.6, .10]], 30), 11, .30);
  G.mantle = lathe(smooth([[1.10, .40], [1.25, .355], [1.42, .275], [1.55, .165], [1.62, .125]], 14), 9, .16, 64, .85);
  // 頭巾：後ろへ流れる尖り、前は開いている
  const h = new THREE.SphereGeometry(.185, 44, 34), p = h.attributes.position, keep = [], open = [];
  for (let i = 0; i < p.count; i++) {
    const d = V(p.getX(i), p.getY(i), p.getZ(i)).normalize(), tip = Math.pow(Math.max(0, d.dot(V(0, .78, -.62))), 5), front = Math.max(0, d.z);
    open.push((d.x / .68) ** 2 + ((d.y + .12) / .80) ** 2 < 1 && d.z > 0);
    p.setXYZ(i, d.x * .182 * (1 - tip * .3), 1.755 + d.y * .218 + tip * .09 - Math.max(0, -d.y) * .02, d.z * .20 - tip * .12 + front * .035 * (d.y > 0 ? 1 : .2));
  }
  const ix = h.index.array; for (let i = 0; i < ix.length; i += 3) if (!(open[ix[i]] && open[ix[i + 1]] && open[ix[i + 2]])) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  h.setIndex(keep); h.computeVertexNormals(); G.hood = h;
  G.face = new THREE.SphereGeometry(.158, 24, 18); G.face.scale(.98, 1.15, .95); G.face.translate(0, 1.74, .015);
  // 袖：肩(0)から手首(1)へ。口は広く垂れる
  const s = new THREE.CylinderGeometry(1, 1, 1, 26, 12, true); s.rotateX(Math.PI / 2); s.translate(0, 0, .5); const sp = s.attributes.position;
  for (let i = 0; i < sp.count; i++) { const z = sp.getZ(i), a = Math.atan2(sp.getY(i), sp.getX(i)), r = .078 + .085 * z ** 2.4, f = 1 + .09 * z * Math.cos(a * 5); sp.setXYZ(i, Math.cos(a) * r * f * .85, Math.sin(a) * r * f - Math.max(0, -Math.sin(a)) * z ** 3 * .15, z); }
  s.computeVertexNormals(); G.sleeve = s;
  const f = []; for (let i = 0; i < 4; i++) { const c = new THREE.CapsuleGeometry(.0125, .075, 4, 8); c.rotateX(Math.PI / 2 + .22); c.translate((i - 1.5) * .025, -.012, .095); f.push(c); }
  const th = new THREE.CapsuleGeometry(.014, .05, 4, 8); th.rotateZ(.8); th.rotateX(.9); th.translate(-.052, -.006, .035); f.push(th);
  const pm = new THREE.SphereGeometry(.052, 14, 10); pm.scale(1, .5, 1.15); f.push(pm); G.hand = mergeGeometries(f);
  const st = [new THREE.CylinderGeometry(.018, .013, 1.75, 10)]; for (let i = 0; i < 3; i++) { const c = new THREE.TorusGeometry(.075, .011, 6, 16, 2.1), a = i / 3 * TAU; c.rotateZ(-1.05 + Math.PI / 2); c.rotateY(a); c.translate(0, .93, 0); st.push(c); } G.staff = mergeGeometries(st);
  G.gem = new THREE.OctahedronGeometry(.062); G.gem.scale(1, 1.75, 1);
  G.eye = new THREE.SphereGeometry(.0135, 10, 8); G.eye.scale(1, 1.35, .6);
  return G;
}

// 布：織り目・金糸の刺繍・裾の宝石・遅れてなびく動き・崩壊
function clothMat(ink, u) {
  const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(ink).multiplyScalar(.10).lerp(new THREE.Color(0x0a0a10), .35), roughness: .84, metalness: .02, sheen: 1, sheenRoughness: .42, sheenColor: new THREE.Color(ink).multiplyScalar(.28), side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uT: U.t });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT,uDis,uSeed,uLift;uniform vec3 uVel;varying vec3 vL;varying vec2 vQ;${NOISE}`)
      .replace('#include <begin_vertex>', `vec3 transformed=position;vL=position;vQ=uv;
        #ifdef SWAY
        {float h=clamp(1.-position.y/1.35,0.,1.);float a=atan(position.x,position.z);transformed-=uVel*h*h*.085;
         transformed.xz*=1.+h*h*(.05*sin(uT*1.7+a*2.+uSeed)+length(uVel.xz)*.022*sin(uT*9.+a*4.+position.y*5.));transformed.y+=h*h*length(uVel.xz)*.012*(1.+sin(a*3.+uT*7.));
         transformed.xz*=1.+h*h*uLift*(.20+.09*sin(a*5.+uT*11.));transformed.y+=h*h*uLift*(.10+.07*sin(a*4.-uT*9.));}
        #endif
        transformed+=normal*uDis*uDis*.25*vn3(position*7.+uT);transformed.y-=uDis*uDis*position.y*.45;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uT,uDis,uSeed,uCast;uniform vec3 uInk;varying vec3 vL;varying vec2 vQ;float gStitch;${NOISE}`)
      .replace('#include <map_fragment>', `
        if(uDis>0.){float dn=fbm3(vL*5.+uSeed)*.8+vL.y*.12;if(dn<uDis*.95)discard;}
        float wv=.82+.18*sin(vQ.x*900.)*sin(vL.y*700.);diffuseColor.rgb*=wv*(.7+.6*fbm3(vL*6.));diffuseColor.rgb*=.5+.5*smoothstep(.0,.35,vL.y);gStitch=0.;
        #ifdef SWAY
        {float y=vL.y;float n=28.;float x=fract(vQ.x*n)-.5;float band=smoothstep(.010,.004,abs(y-.10))+smoothstep(.008,.003,abs(y-.25));float dia=smoothstep(.36,.28,abs(x)*1.05+abs(y-.175)*8.5)-.65*smoothstep(.24,.17,abs(x)*1.05+abs(y-.175)*8.5);
         float vine=smoothstep(.012,.005,abs(abs(fract(vQ.x+.5)-.5)-.028-.012*sin(y*26.)))*step(.27,y)*step(y,1.);gStitch=clamp(band+dia+vine,0.,1.);}
        #endif
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.40,.18),gStitch*.75);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.9,gStitch*.8);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.34,gStitch);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {vec3 rv=normalize(vViewPosition);float rf=pow(1.-abs(dot(normalize(normal),rv)),3.);vec3 rw=inverseTransformDirection(normal,viewMatrix);totalEmissiveRadiance+=vec3(.20,.27,.46)*rf*smoothstep(-.3,.8,rw.y*.6-rw.x*.6+.2)*.55;}
        totalEmissiveRadiance+=uInk*gStitch*(.16+uCast*2.2*(.6+.4*sin(vL.y*18.-uT*14.)));
        if(uDis>0.){float dn=fbm3(vL*5.+uSeed)*.8+vL.y*.12;totalEmissiveRadiance+=mix(uInk,vec3(1.),.4)*exp(-(dn-uDis*.95)*26.)*7.;}`);
  };
  return m;
}
const dark = () => G.dark ||= new THREE.MeshStandardMaterial({ color: 0x0b0a0d, roughness: .55 });
const gold = () => G.gold ||= new THREE.MeshStandardMaterial({ color: 0xb98f45, metalness: 1, roughness: .33 });
const wood = () => G.wood ||= new THREE.MeshStandardMaterial({ color: 0x1b130f, roughness: .6 });

export class Mage {
  constructor(u, scene) {
    geos(); this.id = u.id; this.ink = D.inks[u.ink].hex; const c = this.c = col(this.ink), g = this.g = new THREE.Group(); this.scene = scene; scene.add(g); g.scale.setScalar(1.32);
    this.u = { uDis: { value: 0 }, uSeed: { value: rnd(50) }, uVel: { value: V() }, uInk: { value: c }, uCast: { value: 0 }, uLift: { value: 0 } };
    const robe = clothMat(this.ink, this.u); robe.defines = { ...robe.defines, SWAY: 1 }; const cloth = clothMat(this.ink, this.u); this.mats = [robe, cloth];
    const add = (geo, m, p = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; p.add(o); return o; };
    add(G.robe, robe); add(G.mantle, cloth); add(G.hood, cloth); add(G.face, G.black ||= new THREE.MeshBasicMaterial({ color: 0x010102 }));
    const em = this.em = new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(1, 1, 1), .45).multiplyScalar(5) }); this.eyes = [-1, 1].map(s => { const e = add(G.eye, em); e.position.set(s * .047, 1.752, .158); e.castShadow = false; return e; });
    this.arm = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * .225, 1.40, .01); g.add(a); const sl = add(G.sleeve, cloth, a), h = add(G.hand, dark(), g); return { s, a, sl, h, p: V(s * .3, .95, .25) }; });
    this.staff = new THREE.Group(); add(G.staff, wood(), this.staff); this.gm = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2.6) }); this.gem = add(G.gem, this.gm, this.staff); this.gem.position.y = 1.02; this.gem.castShadow = false; g.add(this.staff);
    const belt = add(G.belt ||= new THREE.TorusGeometry(.205, .017, 8, 40), gold()); belt.rotation.x = Math.PI / 2; belt.scale.y = .86; belt.position.y = .99;
    this.foot = makeCircle('base', this.ink, { reveal: 1, alpha: .28, gain: 1.5, size: 512 }); this.foot.rotation.x = -Math.PI / 2; this.foot.position.y = .05; this.foot.scale.setScalar(1); g.add(this.foot);
    this.v = V(); this.yaw = 0; this.cast = 0; this.throwT = 0; this.seen = 1; this.x = u.x * S; this.z = u.y * S; this.first = true; this.dead = 0; this.em0 = 0; this.hx = this.hz = 0;
  }
  hit(x, z, s) { this.hx = x * Math.min(1, s); this.hz = z * Math.min(1, s); this.throwT = Math.max(this.throwT, .5 * s); }
  update(u, dt, t, fx, vis) {
    const x = u.x * S, z = u.y * S, g = this.g; g.position.set(x, .06 + Math.sin(t * 1.6 + this.id) * .035, z);
    const want = Math.PI / 2 - u.aim; let d = (want - this.yaw) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; this.yaw += this.first ? d : d * (1 - Math.exp(-14 * dt)); this.first = false; 
    const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw), vx = u.vx * S, vz = u.vy * S; this.v.x = damp(this.v.x, clamp(vx * c + vz * s, -9, 9), 6, dt); this.v.z = damp(this.v.z, clamp(-vx * s + vz * c, -9, 9), 6, dt); this.u.uVel.value.copy(this.v);
    const hf = Math.exp(-6 * dt); this.hx *= hf; this.hz *= hf; g.rotation.set(clamp(this.v.z * .017, -.16, .2) + (-this.hx * s + this.hz * c) * .55, this.yaw, clamp(-this.v.x * .017, -.18, .18) - (this.hx * c + this.hz * s) * .5, 'YXZ');
    const casting = !!u.casting; this.cast = damp(this.cast, casting ? 1 : 0, 9, dt); this.throwT = Math.max(0, this.throwT - dt * 2.6); this.u.uCast.value = Math.max(this.cast, this.throwT); this.u.uLift.value = damp(this.u.uLift.value, casting ? .8 : 0, 6, dt);
    // 右手は杖、左手は術。詠唱で掲げ、放つ瞬間に突き出す
    const th = this.throwT, k = this.cast, L = this.arm[0], R = this.arm[1], br = Math.sin(t * 1.4 + this.id) * .015;
    L.p.lerp(V(-.26 + .16 * k + .18 * th, .98 + .36 * k + .4 * th + br, .28 + .22 * k + .42 * th), 1 - Math.exp(-13 * dt)); R.p.lerp(V(.40 + .06 * k, 1.06 + .22 * k + br, .20 + .05 * k), 1 - Math.exp(-9 * dt));
    for (const a of this.arm) { const v = a.p.clone().sub(a.a.position), l = v.length(); a.a.quaternion.setFromUnitVectors(V(0, 0, 1), v.divideScalar(l)); a.sl.scale.set(1, 1, l * .93); a.h.position.copy(a.p); a.h.quaternion.copy(a.a.quaternion); if (a.s < 0 && (k > .1 || th > .1)) a.h.rotateX(-1.1 * Math.max(k, th)); }
    this.staff.position.copy(R.p); this.staff.rotation.set(.10 + .22 * k, 0, -.10); this.gem.rotation.y = t * 1.5; this.gem.position.y = 1.02 + Math.sin(t * 2 + this.id) * .015; this.gm.color.copy(this.c).multiplyScalar(2.2 + k * 7 + th * 9);
    const blink = Math.sin(t * .7 + this.id * 3) > .992 ? .1 : 1; for (const e of this.eyes) e.scale.y = blink; this.foot.rotation.z += dt * (.25 + k * 3); U_circle(this.foot, 1, .28 + k * .7);
    this.seen = damp(this.seen, vis ? 1 : 0, 7, dt); g.visible = this.seen > .04; this.u.uDis.value = vis || this.seen > .97 ? (1 - this.seen) * .8 : (1 - this.seen) * .95;
    if (!g.visible) return;
    const p = V(x, 1.5, z); fx.light(this.gemPos(), this.c, 7 + k * 45 + th * 60, 16);
    // オーラ：魔素を抱えた者ほど、多くを漏らしている
    if (Math.random() < dt * (5 + Math.sqrt(u.mass) * 1.1)) fx.P.emit(V(x + rnd(-.35, .35), rnd(.1, 1.3), z + rnd(-.35, .35)), V(vx * .3, rnd(.7, 1.6), vz * .3), this.c, 1.3, rnd(.8, 1.7), rnd(.05, .13), Math.random() < .6 ? T.GLOW : T.ASH, { drag: .4, end: .3 });
    if (casting && Math.random() < dt * 50) fx.gather(this.handPos(), col(this.castCol || this.ink), 1, 1.3, .4);
    if (u.bleedT > 0 && Math.random() < dt * 12) fx.burst(p, this.c, 1, { speed: 1, type: T.SHARD, gain: 1.4, life: .9, size: .05, grav: 5 });
  }
  handPos() { return this.g.localToWorld(this.arm[0].p.clone().add(V(0, 0, .15))); }
  gemPos() { return this.staff.localToWorld(V(0, 1.02, 0)); }
  // 散る：紋がほどけ、外套が灰に還る
  die(fx, end) {
    const p = this.g.position.clone(), c = this.c; this.foot.visible = false; for (const e of this.eyes) e.visible = false; this.g.visible = true; const yaw = this.staff.rotation.clone();
    fx.burst(V(p.x, 1.2, p.z), c, 60, { speed: 5, type: T.SHARD, gain: 2, life: 2, size: .07, grav: 4, drag: 1 });
    fx.add({ life: 2.3, up: (k, dt) => { this.u.uDis.value = Math.min(1.25, k * 1.4); this.staff.rotation.x = yaw.x + Math.min(1.5, k * k * 9); this.staff.position.y = Math.max(.05, 1.06 - k * k * 6); this.gm.color.multiplyScalar(1 - dt * 2);
      fx.light(V(p.x, 1.1, p.z), c, 46 * (1 - k), 18); for (let i = 0; i < 3; i++) if (Math.random() < 60 * dt) fx.P.emit(V(p.x + rnd(-.35, .35), rnd(.05, 1.8) * (1 - k * .5), p.z + rnd(-.35, .35)), V(rnd(-.6, .6), rnd(.4, 1.9), rnd(-.6, .6)), c, 2, rnd(1.4, 3.4), rnd(.03, .09), T.ASH, { drag: .5, end: .5, grav: -.1 }); }, end: () => { this.free(); end && end(p); } });
  }
  free() { this.scene.remove(this.g); this.mats.forEach(m => m.dispose()); this.em.dispose(); this.gm.dispose(); this.foot.material.dispose(); }
}

// 演算体：折り畳まれた脳と回路。目はなく、観測の輪がこちらを向く
export class Boss {
  constructor(u, scene) {
    this.id = u.id; this.scene = scene; this.c = col('#b784ff'); this.r = u.r * S; const g = this.g = new THREE.Group(); scene.add(g);
    this.U = { uT: U.t, uA: { value: 0 }, uDis: { value: 0 }, uHit: { value: 0 } }; const geo = new THREE.IcosahedronGeometry(1, 60);
    this.m = new THREE.MeshStandardMaterial({ color: 0x120d1c, roughness: .24, metalness: .55 });
    this.m.onBeforeCompile = s => { Object.assign(s.uniforms, this.U);
      const F = `uniform float uT,uA,uDis,uHit;varying vec3 vL;varying float vG;${NOISE}float gy(vec3 p){vec3 q=p*2.1+vec3(fbm3(p*1.6),fbm3(p*1.6+4.),fbm3(p*1.6+9.))*1.9;float n=abs(sin(q.x*3.1+sin(q.y*2.7)*1.3)*.5+sin(q.y*3.3+sin(q.z*2.9)*1.2)*.5);return pow(n,.55)*smoothstep(0.,.11,abs(p.x));}`;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + F).replace('#include <beginnormal_vertex>', `vec3 bp=normalize(position);float g0=gy(bp);vec3 bt=normalize(cross(bp,vec3(.3,1.,.2))),bb=cross(bp,bt);float e=.012;float g1=gy(normalize(bp+bt*e)),g2=gy(normalize(bp+bb*e));vec3 objectNormal=normalize(bp-(bt*(g1-g0)+bb*(g2-g0))/e*.20);`)
        .replace('#include <begin_vertex>', 'vG=g0;vL=bp;vec3 transformed=bp*(.80+g0*.22+.018*sin(uT*1.6+bp.y*5.)+uDis*vn3(bp*5.)*1.2)*vec3(.92,.86,1.12);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + F).replace('#include <map_fragment>', 'if(uDis>0.&&fbm3(vL*5.)<uDis*.9)discard;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
         {float gr=smoothstep(.55,.12,vG);vec3 q=floor(vL*17.);float run=pow(.5+.5*sin(uT*4.-h31(q)*30.),12.);float wire=max(smoothstep(.07,.0,abs(fract(vL.y*17.)-.5)),smoothstep(.07,0.,abs(fract(vL.z*17.)-.5)))*step(.55,h31(q+3.));
         totalEmissiveRadiance+=vec3(.50,.22,1.)*gr*(.9+uA*2.5+.5*sin(uT*2.+vL.z*6.))+vec3(.75,.6,1.)*wire*run*(1.6+uA*3.)+vec3(1.,.8,1.)*uHit*.8;}`); };
    this.b = new THREE.Mesh(geo, this.m); this.b.scale.setScalar(this.r * 1.35); this.b.castShadow = true; g.add(this.b);
    this.rings = []; for (let i = 0; i < 3; i++) { const h = new THREE.Group(), t = new THREE.Mesh(new THREE.TorusGeometry(this.r * (1.9 + i * .42), .045, 8, 120), this.gold = this.gold || new THREE.MeshStandardMaterial({ color: 0x6d5a88, metalness: 1, roughness: .2, emissive: 0x5a2aa8, emissiveIntensity: .6 })); h.add(t);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(.17, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.2, 7) })); lens.position.x = this.r * (1.9 + i * .42); h.add(lens); const c = makeCircle('convert', '#b784ff', { reveal: 1, alpha: .32 - i * .08 }); c.scale.setScalar(this.r * (1.86 + i * .42)); h.add(c); g.add(h); this.rings.push(h); }
    this.throwT = 0; this.seen = 1; this.v = V(); this.hp = u.hp;
  }
  update(u, dt, t, fx, vis) {
    const y = 3.1 + Math.sin(t * .8) * .35; this.g.position.set(u.x * S, y, u.y * S); this.b.rotation.set(Math.sin(t * .3) * .2, Math.PI / 2 - u.aim, Math.sin(t * .23) * .14);
    this.throwT = Math.max(0, this.throwT - dt * 2); this.U.uA.value = damp(this.U.uA.value, u.casting ? 1 : this.throwT, 7, dt); if (u.hp < this.hp - 1) this.U.uHit.value = 1; this.hp = u.hp; this.U.uHit.value *= Math.exp(-9 * dt);
    this.rings.forEach((r, i) => { r.rotation.y = Math.PI / 2 - u.aim + Math.sin(t * (.5 + i * .2)) * .4; r.rotation.x = Math.sin(t * .4 + i * 2) * .7; r.children[0].rotation.z = t * (.4 + i * .2); r.children[2].rotation.z = -t * (.3 + i * .15); });
    this.seen = damp(this.seen, vis ? 1 : 0, 5, dt); this.g.visible = this.seen > .05; this.U.uDis.value = (1 - this.seen) * .8; if (!this.g.visible) return;
    fx.light(this.g.position, this.c, 90 + this.U.uA.value * 160, 40); if (Math.random() < dt * 40) fx.gather(this.g.position, this.c, 1, 5, 1.1, { type: T.RUNE, size: .15, gain: 1.4 });
  }
  handPos() { return this.g.position.clone(); } gemPos() { return this.g.position.clone(); }
  die(fx, end) { const p = this.g.position.clone(); fx.add({ life: 4.5, up: (k, dt) => { this.U.uDis.value = k * 1.1; this.U.uA.value = 2; this.b.rotation.y += dt * k * 5; fx.light(p, this.c, 500 * (1 - k), 60); if (Math.random() < dt * 9) { fx.arc(p, V(p.x + rnd(-9, 9), 0, p.z + rnd(-9, 9)), this.c, { w: .1, branch: 2 }); fx.flavor('convert', p, 1.6, .6); } }, end: () => { fx.blast(p, this.c, 'convert', 'divide', 7); fx.white = fx.calm < 1 ? .1 : .8; this.free(); end && end(p); } }); }
  free() { this.scene.remove(this.g); this.m.dispose(); }
}
