// 光・粒子・雷・光線・衝撃波・焦げ跡。魔法の「手触り」はここで作る
import { THREE, U, V, NOISE, TAU, rnd, clamp, ease, PCOL, PIDX, col, circleTex, makeCircle, U_circle } from './common.js';

import { Trail } from './trail.js';
export const T = { GLOW: 0, SPARK: 1, SMOKE: 2, SHARD: 3, PETAL: 4, ASH: 5, RUNE: 6 };
// 粒子：発生時の値だけを送り、動きはすべて頂点シェーダーで解く（数万粒でも軽い）
class Particles {
  constructor(scene, n) {
    this.n = n; this.i = 0; this.lo = n; this.hi = 0;
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const at = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.a = [at('p0', 3), at('v0', 3), at('c0', 4), at('q0', 4), at('q1', 4)];
    for (let i = 0; i < n; i++) this.a[3].array[i * 4] = -99;
    g.instanceCount = n;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, uniforms: { uT: U.t, uAmb: { value: new THREE.Color(.05, .055, .08) } },
      vertexShader: `attribute vec3 p0,v0;attribute vec4 c0,q0,q1;uniform float uT;varying vec2 vU;varying vec4 vC;varying vec4 vI;varying float vSz;${NOISE}
      void main(){vSz=q0.z;float age=uT-q0.x,t=age/q0.y;vI=vec4(t,q0.w,q1.w,0.);if(t<0.||t>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
       float k=q1.x,ty=q0.w;float e=k>0.001?(1.-exp(-k*age))/k:age;vec3 p=p0+v0*e;p.y-=.5*q1.y*age*age;vec3 v=v0*exp(-k*age);v.y-=q1.y*age;
       float tb=ty>4.5&&ty<5.5?.9:ty>1.5&&ty<2.5?.45:ty>3.5&&ty<4.5?.7:.12;float s=q1.w*40.;
       p+=vec3(sin(age*1.7+s),sin(age*1.3+s*2.)*.5,cos(age*1.5+s*1.7))*tb*min(age,1.2);
       if(q1.y>0.)p.y=max(p.y,.03);
       float sz=q0.z*mix(1.,q1.z,t);vec4 mv=viewMatrix*vec4(p,1.);vec2 c=position.xy;
       if(ty>.5&&ty<1.5){vec2 d=(viewMatrix*vec4(v,0.)).xy;float l=length(d);d=l>.001?d/l:vec2(1,0);float len=sz*(1.+min(l*.55,16.));mv.xy+=d*c.x*len+vec2(-d.y,d.x)*c.y*sz;}
       else{float r=s+age*(ty>2.5&&ty<5.5?(q1.w-.5)*9.:(q1.w-.5)*1.2);mat2 m=mat2(cos(r),-sin(r),sin(r),cos(r));vec2 w=c;if(ty>2.5&&ty<5.5)w.x*=cos(age*(3.+q1.w*5.)+s);mv.xy+=m*w*sz;}
       vU=uv;vC=c0;vI.w=-mv.z;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform vec3 uAmb;varying vec2 vU;varying vec4 vC;varying vec4 vI;varying float vSz;uniform float uT;${NOISE}
      void main(){vec2 q=vU*2.-1.;float t=vI.x,ty=vI.y,d=length(q),a=0.,op=0.;vec3 c=vC.rgb;float near=smoothstep(.12,.6,vI.w)*mix(1.,smoothstep(.5,3.,vI.w),step(1.5,ty)*step(.05,vSz));
       if(ty<.5){a=pow(max(0.,1.-d),2.2)*(1.-t);c+=vC.rgb*pow(max(0.,1.-d*2.),3.)*2.;}
       else if(ty<1.5){a=pow(max(0.,1.-abs(q.y)),2.)*pow(max(0.,1.-abs(q.x)),.7)*(1.-t*t);c=mix(c,vec3(max(max(c.r,c.g),c.b))*1.1,.45*(1.-t));}
       else if(ty<2.5){float n=fbm2(q*1.6+vI.z*37.+t*.7);a=smoothstep(.25,.75,n*1.25*(1.-d))*smoothstep(0.,.12,t)*(1.-t);op=1.;c=uAmb*(.5+n)+vC.rgb*pow(1.-t,3.);}
       else if(ty<3.5){float s=max(abs(q.x)*1.9+abs(q.y),0.);a=step(s,1.)*(1.-t*t);op=.6;c=vC.rgb*(.35+1.8*step(q.x*.7+q.y*.3,.0)*(1.-t)+.5*pow(s,6.));}
       else if(ty<4.5){float s=length(vec2(q.x*1.7,q.y*.9+q.x*q.x*.5));a=smoothstep(1.,.8,s)*(1.-t);op=.5;c=vC.rgb*(.6+.7*(1.-s));}
       else if(ty<5.5){a=smoothstep(1.,.5,d+.35*vn2(q*3.+vI.z*50.))*smoothstep(0.,.1,t)*(1.-t);op=.85;c=mix(vC.rgb*2.,vec3(.045,.042,.05),smoothstep(0.,.35,t));}
       else{vec2 g=floor((q*.5+.5)*vec2(3.,5.));float b=step(.48,h21(g+floor(vI.z*97.)*7.));a=b*step(d,1.2)*(1.-t)*(.6+.4*sin(t*40.));}
       a*=vC.a*near;gl_FragColor=vec4(c*a,a*op);}` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh);
  }
  // life 秒数 / size 大きさ / o: drag, grav, end(終わりの大きさの倍率), a
  emit(p, v, c, gain, life, size, type, o = {}) {
    const i = this.i, [A, B, C, Q, W] = this.a; this.i = (i + 1) % this.n;
    A.array[i * 3] = p.x; A.array[i * 3 + 1] = p.y; A.array[i * 3 + 2] = p.z; B.array[i * 3] = v.x; B.array[i * 3 + 1] = v.y; B.array[i * 3 + 2] = v.z;
    C.array[i * 4] = c.r * gain; C.array[i * 4 + 1] = c.g * gain; C.array[i * 4 + 2] = c.b * gain; C.array[i * 4 + 3] = o.a ?? 1;
    Q.array[i * 4] = U.t.value + (o.delay || 0); Q.array[i * 4 + 1] = life; Q.array[i * 4 + 2] = size; Q.array[i * 4 + 3] = type;
    W.array[i * 4] = o.drag ?? 1.5; W.array[i * 4 + 1] = o.grav ?? 0; W.array[i * 4 + 2] = o.end ?? .2; W.array[i * 4 + 3] = Math.random();
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  flush() {
    if (this.hi < this.lo) return;
    for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize); a.needsUpdate = true; }
    this.lo = this.n; this.hi = 0;
  }
}

export class FX {
  constructor(scene, camera, q) {
    this.scene = scene; this.camera = camera; this.q = q; this.list = []; this.P = new Particles(scene, q.particles); this.shocks = []; this.trauma = 0; this.white = 0; this.flashV = 0; this.calm = 1;
    this.lights = []; this.want = []; this.lp = []; this.lc = [];
    for (let i = 0; i < q.lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 34, 1.8); scene.add(l); this.lights.push(l); this.lp.push(V()); this.lc.push(V()); }
    this.decals = []; this.dg = new THREE.PlaneGeometry(2, 2); this.dg.rotateX(-Math.PI / 2);
    this.sph = new THREE.SphereGeometry(1, 40, 28); this.cyl = new THREE.CylinderGeometry(1, 1, 1, 36, 40, true); this.cyl.rotateX(Math.PI / 2); this.cyl.translate(0, 0, .5);
    this.tmp = V(); this.tmp2 = V();
  }
  // ─── 光源：毎フレーム欲しいだけ申し込み、近くて強いものから割り当てる ───
  light(p, c, i, r = 26) { this.want.push({ x: p.x, y: p.y, z: p.z, c, i, r }); }
  add(e) { e.t = 0; this.list.push(e); if (e.obj) this.scene.add(e.obj); return e; }
  shake(p, a) { const d = this.camera.position.distanceTo(p); this.trauma = Math.min(1, this.trauma + a * clamp(1.25 - d / 42, 0, 1)); }
  shock(p, r, s, life = .7) { this.shocks.push({ p: p.clone(), r, s, t: 0, life }); if (this.shocks.length > 4) this.shocks.shift(); }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]; e.t += dt; const k = e.t / e.life;
      if (k >= 1) { if (e.obj) { this.scene.remove(e.obj); e.obj.traverse(o => { if (o.material) o.material.dispose(); if (o.userData.own) o.geometry.dispose(); }); } e.end && e.end(); this.list.splice(i, 1); } else e.up && e.up(k, dt, e);
    }
    for (let i = this.shocks.length - 1; i >= 0; i--) { this.shocks[i].t += dt / this.shocks[i].life; if (this.shocks[i].t >= 1) this.shocks.splice(i, 1); }
    const c = this.camera.position;
    for (const w of this.want) w.s = w.i / (18 + (w.x - c.x) ** 2 + (w.y - c.y) ** 2 + (w.z - c.z) ** 2);
    this.want.sort((a, b) => b.s - a.s);
    for (let i = 0; i < this.lights.length; i++) { const l = this.lights[i], w = this.want[i]; if (w) { l.position.set(w.x, w.y, w.z); l.color.copy(w.c); l.intensity = w.i; l.distance = w.r; this.lp[i].set(w.x, w.y, w.z); const n = clamp((Math.hypot(w.x - c.x, w.y - c.y, w.z - c.z) - .7) / 5, .03, 1) * w.i; this.lc[i].set(w.c.r * n, w.c.g * n, w.c.b * n); } else { l.intensity = 0; this.lc[i].set(0, 0, 0); } }
    this.want.length = 0;
    for (const d of this.decals) d.material.uniforms.uK.value += dt / d.userData.life;
    this.trauma = Math.max(0, this.trauma - dt * 1.5); this.white = Math.max(0, this.white - dt * 3.2);
    this.flashV = Math.max(0, this.flashV - dt * 3.4); U.flash.value = this.flashV * this.calm;
    this.P.flush();
  }

  burst(p, c, n, o = {}) {
    const v = this.tmp, { speed = 6, up = .3, type = T.SPARK, gain = 3, life = .8, size = .05, spread = 0, dir = null, cone = .5 } = o;
    n = Math.ceil(n * this.q.fx);
    for (let i = 0; i < n; i++) {
      const z = rnd(-1, 1), a = rnd(TAU), s = Math.sqrt(1 - z * z); v.set(s * Math.cos(a), z, s * Math.sin(a));
      if (dir) { v.multiplyScalar(cone).add(dir).normalize(); }
      v.multiplyScalar(speed * (.25 + Math.random() * .75)); v.y += speed * up * Math.random();
      this.tmp2.set(p.x + rnd(-spread, spread), p.y + rnd(-spread, spread) * .6, p.z + rnd(-spread, spread));
      this.P.emit(this.tmp2, v, c, gain * rnd(.5, 1.2), life * rnd(.4, 1.2), size * rnd(.5, 1.5), type, o);
    }
  }
  // 魔素が一点へ集まる
  gather(p, c, n, r, life = .5, o = {}) {
    for (let i = 0; i < Math.ceil(n * this.q.fx); i++) {
      const z = rnd(-1, 1), a = rnd(TAU), s = Math.sqrt(1 - z * z), d = r * rnd(.5, 1), q = this.tmp.set(p.x + s * Math.cos(a) * d, Math.max(.05, p.y + z * d), p.z + s * Math.sin(a) * d), l = life * rnd(.6, 1);
      this.P.emit(q, this.tmp2.copy(p).sub(q).divideScalar(l), c, o.gain ?? 2.4, l, o.size ?? .035, o.type ?? T.SPARK, { drag: 0, end: .4 });
    }
  }
  // 魔力の筋：地から湧いて、螺旋を描きながら掌へ吸い込まれる
  stream(from, to, c, o = {}) {
    const { life = .6, amp = .7, w = .16, gain = 3 } = o, tr = new Trail(this.scene, c, w, 30), p = from.clone(), ph = rnd(TAU), sg = Math.random() < .5 ? -1 : 1, q = V();
    let k0 = 0; this.add({ life, up: (k1, dt) => { const t = to(); for (let j = 1; j <= 4; j++) { const k = k0 + (k1 - k0) * j / 4, e = k * k * (3 - 2 * k), a = ph + sg * k * 4.2, r = Math.sin(k * Math.PI) * amp * (1 - k * .5); p.lerpVectors(from, t, e); p.x += Math.cos(a) * r; p.z += Math.sin(a) * r; p.y += Math.sin(k * Math.PI) * amp * .5; tr.push(p, .015); } k0 = k1; if (Math.random() < dt * 50) this.P.emit(p, q.set(rnd(-.4, .4), rnd(-.1, .6), rnd(-.4, .4)), c, gain, rnd(.25, .6), w * .22, o.type ?? T.SPARK, { drag: 1.5, end: .4 }); }, end: () => tr.end(this) });
  }
  // 起こり：原理に触れた瞬間、足元の世界が先に応える
  onset(k, p, r, to, n = 4) {
    const c = PCOL[k], ring = (d = 1) => { const a = rnd(TAU); return V(p.x + Math.cos(a) * r * d, .05, p.z + Math.sin(a) * r * d); };
    for (let i = 0; i < n; i++) this.stream(ring(rnd(.6, 1.2)), to, c, { life: rnd(.42, .7), amp: rnd(.4, .9) });
    if (k === 'motion') for (let i = 0; i < 26; i++) { const q = ring(rnd(.5, 1)); this.P.emit(q, V((p.z - q.z) * 1.6, rnd(1.5, 4.5), (q.x - p.x) * 1.6), c, 3.2, rnd(.5, 1.1), rnd(.02, .05), T.SPARK, { drag: 1, grav: -1 }); }
    else if (k === 'bind') for (let i = 0; i < 22; i++) this.P.emit(ring(rnd(.4, 1)), V(0, rnd(.3, 1.4), 0), c, 1.5, rnd(.9, 1.6), rnd(.07, .17), T.SHARD, { drag: 2, end: .7 });
    else if (k === 'divide') for (let i = 0; i < 4; i++) { const q = ring(rnd(.6, 1.3)); this.arc(q, i & 1 ? to() : ring(), c, { w: .008, life: rnd(.12, .3), jag: .22 }); }
    else if (k === 'convert') { this.gather(V(p.x, .9, p.z), c, 34, r * 1.6, .6, { size: .05, gain: 1.8 }); this.shock(V(p.x, 1, p.z), 3, -.02, .5); }
    else if (k === 'grow') for (let i = 0; i < 24; i++) this.P.emit(ring(rnd(.3, 1)), V(rnd(-.4, .4), rnd(.6, 2), rnd(-.4, .4)), c, 1.6, rnd(1, 2), rnd(.05, .12), Math.random() < .6 ? T.PETAL : T.GLOW, { drag: .8, end: .5 });
    else for (let i = 0; i < 14; i++) this.P.emit(ring(rnd(.3, 1)).setY(rnd(.1, 1.8)), V(0, .3, 0), c, 1.3, rnd(.6, 1.1), rnd(.12, .22), T.RUNE, { end: .8 });
  }
  // 原理ごとの手触り：同じ「爆ぜる」でも、焔・氷・裂け目・闇・芽吹き・揺らぎで違う
  flavor(k, p, scale = 1, n = 1) {
    const c = PCOL[k]; if (!c) return; const hot = V;
    if (k === 'motion') { this.burst(p, c, 34 * n, { speed: 9 * scale, life: 1, size: .055, drag: 1.4, grav: 3 }); this.burst(p, col('#ff5a1a'), 9 * n, { speed: 3 * scale, type: T.SMOKE, gain: 2.6, life: 1.1, size: .9 * scale, end: 2.6, drag: 2.2, up: .8 }); }
    else if (k === 'bind') { this.burst(p, c, 26 * n, { speed: 6 * scale, type: T.SHARD, gain: 1.7, life: 1.4, size: .15, drag: .5, grav: 9, end: .8 }); this.burst(p, col('#bfe2ff'), 7 * n, { speed: 1.6 * scale, type: T.SMOKE, gain: .5, life: 1.5, size: 1.1 * scale, end: 2.2, drag: 2 }); }
    else if (k === 'divide') { this.burst(p, c, 40 * n, { speed: 14 * scale, life: .5, size: .04, gain: 4, drag: 3 }); for (let i = 0; i < 3 * n; i++) this.arc(p, V(p.x + rnd(-2, 2) * scale, Math.max(.05, p.y + rnd(-1.2, 1.6) * scale), p.z + rnd(-2, 2) * scale), c, { w: .03, life: rnd(.12, .3) }); }
    else if (k === 'convert') { this.gather(p, c, 46 * n, 3.2 * scale, .55, { gain: 2.6 }); this.burst(p, col('#1a0830'), 8 * n, { speed: 1.4 * scale, type: T.SMOKE, gain: .25, life: 1.3, size: 1.2 * scale, end: .3, drag: 1.4 }); }
    else if (k === 'grow') { this.burst(p, c, 30 * n, { speed: 3.8 * scale, type: T.PETAL, gain: 1.5, life: 2.2, size: .12, drag: 1.7, grav: .5, end: .7, up: .7 }); this.burst(p, col('#e9ffc0'), 18 * n, { speed: 2.4 * scale, type: T.GLOW, gain: 2.2, life: 1.7, size: .09, drag: 1.2, grav: -.6 }); }
    else if (k === 'phase') { for (let i = 0; i < 3; i++) this.ringWave(p, c, (1.4 + i * .8) * scale, .45 + i * .16, { alpha: .6, thin: 1 }); this.burst(p, c, 24 * n, { speed: 3 * scale, type: T.RUNE, gain: 1.3, life: 1, size: .16, drag: 2, grav: -.4, end: .7 }); }
  }
  // ─── 雷：折れ線を帯にして、枝を付ける ───
  arc(a, b, c, o = {}) {
    const { w = .05, life = .22, seg = 14, jag = .16, gain = 5, branch = 0 } = o, L = a.distanceTo(b), pts = [], d = b.clone().sub(a);
    const s1 = V(d.y, d.z, d.x).cross(d).normalize(), s2 = d.clone().cross(s1).normalize();
    for (let i = 0; i <= seg; i++) { const t = i / seg, e = Math.sin(t * Math.PI) ** .5, p = a.clone().addScaledVector(d, t); if (i && i < seg) p.addScaledVector(s1, rnd(-1, 1) * L * jag * e * .5).addScaledVector(s2, rnd(-1, 1) * L * jag * e * .5); pts.push(p); }
    const n = pts.length, pos = new Float32Array(n * 6), nx = new Float32Array(n * 6), uv = new Float32Array(n * 4), ix = [];
    pts.forEach((p, i) => { const q = pts[Math.min(n - 1, i + 1)], r = pts[Math.max(0, i - 1)], t = q.clone().sub(r).normalize(); for (let s = 0; s < 2; s++) { p.toArray(pos, (i * 2 + s) * 3); t.toArray(nx, (i * 2 + s) * 3); uv[(i * 2 + s) * 2] = i / (n - 1); uv[(i * 2 + s) * 2 + 1] = s; } if (i < n - 1) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tan', new THREE.BufferAttribute(nx, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: c }, uW: { value: w * 5 }, uA: { value: gain }, uT: U.t },
      vertexShader: 'attribute vec3 tan;uniform float uW;varying vec2 vU;void main(){vU=uv;vec3 v=normalize(cameraPosition-position);vec3 s=normalize(cross(tan,v)+vec3(1e-5,2e-5,0.));gl_Position=projectionMatrix*viewMatrix*vec4(position+s*(uv.y-.5)*uW,1.);}',
      fragmentShader: 'uniform vec3 uC;uniform float uA;varying vec2 vU;void main(){float d=abs(vU.y-.5)*2.;float core=smoothstep(.26,.08,d),gl=pow(max(0.,1.-d),3.);gl_FragColor=vec4((vec3(1.)*core*1.4+uC*gl)*uA*(1.-vU.x*.25),1.);}' });
    const mesh = new THREE.Mesh(g, m); mesh.userData.own = true; mesh.frustumCulled = false; mesh.renderOrder = 9;
    this.add({ obj: mesh, life, up: k => { m.uniforms.uA.value = gain * (1 - k) * (Math.random() < .25 ? .25 : 1); } });
    for (let i = 0; i < branch; i++) { const p = pts[2 + (Math.random() * (n - 4) | 0)]; this.arc(p, p.clone().add(V(rnd(-1, 1), rnd(-.9, .1), rnd(-1, 1)).multiplyScalar(L * rnd(.12, .3))), c, { w: w * .5, life: life * .8, seg: 8, jag: .25, gain: gain * .6 }); }
  }
  // 地を走る輪
  ringWave(p, c, r, life = .6, o = {}) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: c }, uK: { value: 0 }, uA: { value: o.alpha ?? 1 }, uTh: { value: o.thin ? 26 : 9 } },
      vertexShader: 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 uC;uniform float uK,uA,uTh;varying vec2 vU;${NOISE}void main(){float d=length(vU);float n=vn2(vec2(atan(vU.y,vU.x)*7.,uK*3.));float w=uK*.93;float a=exp(-abs(d-w)*uTh*(1.+n))+smoothstep(0.,w,d)*step(d,w)*.18;gl_FragColor=vec4(mix(uC,vec3(1.),.3*(1.-uK))*a*(1.-uK)*(1.-uK)*uA*3.,1.);}` });
    const q = new THREE.Mesh(this.dg, m); q.position.copy(p); q.position.y = o.y ?? Math.max(.05, p.y); if (o.dir) q.quaternion.setFromUnitVectors(V(0, 1, 0), o.dir); q.scale.setScalar(r); q.renderOrder = 6;
    this.add({ obj: q, life, up: k => { m.uniforms.uK.value = ease(k); } });
  }
  // 焦げ跡。冷えるまで割れ目が光る＝魔法は世界に傷を残す
  scorch(p, r, c, life = 26) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: circleTex('crack') }, uC: { value: c }, uK: { value: 0 } },
      vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D map;uniform vec3 uC;uniform float uK;varying vec2 vU;${NOISE}void main(){vec2 q=vU*2.-1.;float d=length(q);if(uK>1.||d>1.)discard;float n=fbm2(q*4.);float soot=smoothstep(1.,.15,d+n*.5)*.9;float cr=texture2D(map,vU).a;float hot=exp(-uK*7.),fade=1.-smoothstep(.7,1.,uK);
       vec3 e=mix(uC,vec3(1.),hot*.5)*cr*(hot*5.+exp(-uK*2.6)*.6)+uC*hot*smoothstep(.6,0.,d)*1.2;gl_FragColor=vec4(e*fade,max(soot,cr*.8)*fade);}` });
    let d; if (this.decals.length >= 36) { d = this.decals.shift(); d.material.dispose(); d.material = m; } else { d = new THREE.Mesh(this.dg, m); this.scene.add(d); }
    d.position.set(p.x, .02 + Math.random() * .012, p.z); d.rotation.y = rnd(TAU); d.scale.setScalar(r); d.userData.life = life; d.renderOrder = 1; this.decals.push(d);
  }
  // 灼けた球：炎の殻が膨らんで、黒い煙に裂ける
  fireball(p, c, r, life = .55) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: c }, uK: { value: 0 }, uS: { value: rnd(100) } },
      vertexShader: `uniform float uK,uS;varying vec3 vN,vV,vP;${NOISE}void main(){vP=position;float n=fbm3(position*2.4+uS+uK*1.6);vec3 q=position*(1.+(n-.45)*.8);vec4 mv=modelViewMatrix*vec4(q,1.);vN=normalMatrix*normal;vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform vec3 uC;uniform float uK,uS;varying vec3 vN,vV,vP;${NOISE}void main(){float f=abs(dot(normalize(vN),normalize(vV)));float n=ridge3(vP*2.2+uS-uK*2.);float b=smoothstep(uK*1.15-.1,uK*1.15+.35,n);vec3 c=mix(uC*1.2,vec3(1.),pow(b,2.)*(1.-uK));gl_FragColor=vec4(c*b*f*(1.-uK)*(1.-uK)*6.,1.);}` });
    const o = new THREE.Mesh(this.sph, m); o.position.copy(p); o.renderOrder = 7;
    this.add({ obj: o, life, up: k => { m.uniforms.uK.value = k; o.scale.setScalar(r * (.25 + ease(k) * .85)); this.light(p, c, 170 * r * (1 - k) ** 2, 40); } });
  }
  // 一撃が爆ぜる。a が主、b が従の原理：二つの手触りが重なる
  blast(p, c, a, b, r, o = {}) {
    const big = r > 2.2; this.fireball(p, c, r); this.shock(p, r * 3.2, big ? .05 : .022, big ? .75 : .45); this.ringWave(V(p.x, .06, p.z), c, r * 2.7, .75);
    this.burst(p, col('#ffffff'), 14, { speed: 10 * Math.sqrt(r), life: .3, size: .05, gain: 5, drag: 4 });
    this.flavor(a, p, Math.sqrt(r), big ? 1.7 : 1); if (b && b !== 'none' && b !== a) this.flavor(b, p, Math.sqrt(r), big ? 1 : .6);
    this.burst(V(p.x, .2, p.z), col('#201d26'), big ? 16 : 5, { speed: 3 * r, type: T.SMOKE, gain: .1, life: 2.6, size: 1.2 * r, end: 2.4, drag: 2.4, up: .5 });
    if (big) { this.burst(V(p.x, .2, p.z), col('#3a3844'), 30, { speed: 9, type: T.SHARD, gain: .5, life: 1.6, size: .2, grav: 14, drag: .3, up: 1.4, end: 1 }); }
    if (this.debris) this.debris.burst(V(p.x, .12, p.z), big ? 22 : 9, { speed: big ? 8 : 5, up: 1.3, size: big ? .24 : .15 }); if (o.scorch !== false) this.scorch(p, r * 1.25, c, big ? 40 : 18); this.shake(p, big ? .75 : .3);
  }
  // 光線：裂け目から白い芯が走り、螺旋の電弧がまとわりつき、輪が弾ける
  beam(a, b, c, w, ka, kb, mine) {
    c = PCOL[ka] || c; const c2 = PCOL[kb] || col('#ffffff');
    const L = a.distanceTo(b), dir = b.clone().sub(a).normalize(), g = new THREE.Group(); g.position.copy(a); g.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
    const mk = (r, core, gain) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: c }, uD: { value: c2 }, uK: { value: 0 }, uT: U.t, uL: { value: L }, uCore: { value: core }, uG: { value: gain } },
      vertexShader: 'varying vec3 vP;varying vec3 vN,vV;uniform float uL;void main(){vP=position;float z=position.z*uL;float tp=(.12+.88*smoothstep(0.,5.5,z))*(1.-.35*smoothstep(uL-1.5,uL,z));vec4 m=modelViewMatrix*vec4(position.xy*tp,position.z,1.);vN=normalize(normalMatrix*normal);vV=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: `uniform vec3 uC,uD;uniform float uK,uT,uL,uCore,uG;varying vec3 vP,vN,vV;${NOISE}void main(){float f=abs(dot(normalize(vN),normalize(vV)));float z=vP.z*uL,an=atan(vP.y,vP.x);float n=fbm2(vec2(an*2.+z*.55-uT*9.,z*.35-uT*24.));float s=pow(.5+.5*sin(an*2.+z*1.7-uT*38.),7.);
       float e=mix(pow(f,2.4)*(n*1.5+s*.9),smoothstep(.15,.8,f)*1.5,uCore);float head=smoothstep(uK*7.,uK*7.-.12,vP.z);float fade=pow(1.-uK,1.5);
       float near=smoothstep(.7,4.5,length(vV));gl_FragColor=vec4(mix(mix(uC,uD,s*.85),vec3(1.),uCore*.82)*e*head*fade*uG*mix(uCore*.6,1.,near),1.);}` }); const o = new THREE.Mesh(this.cyl, m); o.scale.set(r, r, L); o.userData.r = r; o.frustumCulled = false; o.renderOrder = 8; g.add(o); return o; };
    const parts = [mk(w * .42, 1, 7), mk(w * 1.1, 0, 5), mk(w * 2.5, 0, 1.5)];
    this.add({ obj: g, life: mine ? .8 : .65, up: k => { const s = k < .1 ? .4 + k * 9 : 1.3 * Math.pow(1 - k, .55); for (const o of parts) { o.scale.x = o.scale.y = o.userData.r * s; o.material.uniforms.uK.value = k; } for (const t of [.18, .45, .75, 1]) this.light(this.tmp.copy(a).lerp(b, t), c, 85 * (1 - k) ** 2, 30); } });
    for (let i = 1; i <= Math.min(9, L / 3.2 - .5); i++) this.ringWave(a.clone().addScaledVector(dir, i * 3.2), c, w * (3 + i * .3), .35 + i * .035, { dir, y: a.y + dir.y * i * 3.2, thin: 1, alpha: .7 });
    for (let i = 0; i < 4; i++) this.arc(a.clone().addScaledVector(dir, L * .02), b.clone().add(V(rnd(-.5, .5), rnd(-.4, .4), rnd(-.5, .5))), c, { w: .045, life: rnd(.2, .5), seg: 26, jag: .05 });
    const n = Math.min(70, L * 2.2); for (let i = 0; i < n; i++) { this.tmp.copy(a).addScaledVector(dir, rnd(L)); this.burst(this.tmp, c, 1, { speed: 4, life: 1, size: .045, gain: 3.5, drag: 1.6, grav: 1 }); }
    this.blast(b, c, ka, kb, 1.5); this.shock(a, 4, .04, .4); this.trauma = Math.min(1, this.trauma + (mine ? .6 : 0)); if (!mine) this.shake(b, .4);
    for (let d = 3; d < L; d += 4.5) this.scorch(a.clone().addScaledVector(dir, d), 1, c, 14);
  }
  // 落雷：世界が一瞬、真昼になる。そのあとは音ごと消える
  strike(p, r) {
    const c = col('#cfdcff'), top = V(p.x + rnd(-9, 9), 75, p.z + rnd(-9, 9)); U.flashDir.value.copy(p).sub(this.camera.position).setY(26).normalize(); this.flashV = 1.6;
    for (let i = 0; i < 3; i++) this.arc(top.clone().add(V(rnd(-3, 3), 0, rnd(-3, 3))), V(p.x + rnd(-.5, .5), 0, p.z + rnd(-.5, .5)), c, { w: i ? .12 : .34, life: i ? .4 : .6, seg: 34, jag: .13, gain: 9, branch: i ? 2 : 7 });
    this.blast(V(p.x, .8, p.z), c, 'divide', 'none', r * .55); this.scorch(p, r * 1.1, col('#8fb0ff'), 50); this.white = Math.max(this.white, clamp(1.1 - this.camera.position.distanceTo(p) / 45, 0, .85) * (this.calm < 1 ? .12 : 1));
    this.add({ life: .5, up: k => this.light(V(p.x, 6, p.z), c, 1500 * (1 - k) ** 3, 90) });
  }
  circle(kind, p, r, c, o = {}) {
    const g = new THREE.Group(); g.position.copy(p); if (o.dir) g.quaternion.setFromUnitVectors(V(0, 0, 1), o.dir); else g.rotation.x = -Math.PI / 2;
    const ks = Array.isArray(kind) ? kind : ['base', kind], ms = ks.map((k, i) => { const m = makeCircle(k, c, { gain: o.gain ?? 2.4 }); m.position.z = i * .05; m.scale.setScalar(r * (i ? 1 - i * .02 : 1)); g.add(m); return m; });
    const e = this.add({ obj: g, life: o.life ?? 1.2, up: k => { const q = o.open ?? .3; ms.forEach((m, i) => { U_circle(m, Math.min(1, k / q), k > .7 ? (1 - k) / .3 : 1); m.rotation.z += (i % 2 ? -1 : 1) * .012; }); if (o.follow) { const f = o.follow(); if (f) g.position.copy(f); } if (o.light) this.light(this.tmp.copy(g.position).setY(g.position.y + .5), c, o.light * (1 - k), 18); } });
    return e;
  }
}
