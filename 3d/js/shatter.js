// 殻と崩壊：結界は、はじめから割れ目を持つ板の集まり。張る時は板が飛んで来て噛み合い、
// 受ければ波打ち、削られれば欠け、限界で一度膨らみ、当たった所から順に砕けて、床に跳ねて散る
import { THREE, U, NOISE, V, TAU, rnd, clamp } from './common.js';
import { STUFF, MENV, matterMat } from './matter.js';
const GA = Math.PI * (3 - Math.sqrt(5));
// 半平面で多角形を切る（a·x + b·y + c > 0 の側を残す）
export function clip(poly, a, b, c) { const o = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], u = a * p[0] + b * p[1] + c, v = a * q[0] + b * q[1] + c; if (u >= 0) o.push(p); if (u >= 0 !== v >= 0) { const t = u / (u - v); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; }
// 板の素：多角形（中心からの座標）を厚みのある欠片にする。put(x, y, h) が実際の位置を返す
function slab(out, poly, put, gap, th, seed) {
  let cx = 0, cy = 0; for (const p of poly) { cx += p[0] / poly.length; cy += p[1] / poly.length; } const P = poly.map(p => [cx + (p[0] - cx) * gap, cy + (p[1] - cy) * gap]), n = P.length, mid = put(cx, cy, 0);
  const tri = (a, ea, b, eb, c, ec) => { const N = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); for (const [v, e] of [[a, ea], [b, eb], [c, ec]]) { out.p.push(v.x, v.y, v.z); out.n.push(N.x, N.y, N.z); out.c.push(mid.x, mid.y, mid.z); out.s.push(...seed); out.e.push(e); } };
  const top = put(cx, cy, th), bot = put(cx, cy, -th); for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], ta = put(a[0], a[1], th), tb = put(b[0], b[1], th), ba = put(a[0], a[1], -th), bb = put(b[0], b[1], -th); tri(top, 0, ta, 1, tb, 1); tri(bot, 0, bb, 1, ba, 1); tri(ta, 1, ba, 1, bb, 1); tri(ta, 1, bb, 1, tb, 1); }
}
function pack(o) { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', o.p, 3], ['normal', o.n, 3], ['aC', o.c, 3], ['aS', o.s, 4], ['aE', o.e, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.boundingSphere = new THREE.Sphere(V(), 99); g.userData.shared = true; return g; }
const seedOf = () => [Math.random(), Math.random(), Math.random(), Math.random()], cache = {};
export function domeGeo(n, gap, th) {
  const key = 'd' + [n, gap, th]; if (cache[key]) return cache[key]; const o = { p: [], n: [], c: [], s: [], e: [] }, s = [];
  for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 1.02, a = i * GA + rnd(-.18, .18), r = Math.sqrt(Math.max(0, 1 - y * y)); s.push(V(Math.cos(a) * r, y + rnd(-.02, .02), Math.sin(a) * r).normalize()); }
  for (const q of s) { const u = V(0, 1, 0).cross(q); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize(); const v = q.clone().cross(u); let p = [[-.6, -.6], [.6, -.6], [.6, .6], [-.6, .6]];
    for (const r of s.filter(r => r !== q && r.dot(q) > .5)) { const d = q.clone().sub(r); p = clip(p, u.dot(d), v.dot(d), q.dot(d)); if (p.length < 3) break; } p = clip(p, u.y, v.y, q.y - .005); if (p.length < 3) continue; const put = (x, y, h) => q.clone().addScaledVector(u, x).addScaledVector(v, y).normalize().multiplyScalar(1 + h); slab(o, p, put, gap, th, seedOf()); }
  return cache[key] = pack(o);
}
export function wallGeo(len, hgt, gap, th) {
  len = Math.max(1, Math.round(len * 2) / 2); const key = 'w' + [len, hgt, gap, th]; if (cache[key]) return cache[key]; const o = { p: [], n: [], c: [], s: [], e: [] }, s = [], nx = Math.max(3, Math.round(len / .62)), ny = Math.round(hgt / .62);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) s.push([(i + .5 + (j % 2 ? .25 : -.25) + rnd(-.2, .2)) / nx * len - len / 2, (j + .5 + rnd(-.22, .22)) / ny * hgt]);
  for (const q of s) { let p = [[-len / 2 - q[0], -q[1]], [len / 2 - q[0], -q[1]], [len / 2 - q[0], hgt - q[1]], [-len / 2 - q[0], hgt - q[1]]]; for (const r of s) { const dx = q[0] - r[0], dy = q[1] - r[1], d2 = dx * dx + dy * dy; if (r === q || d2 > 4) continue; p = clip(p, dx, dy, d2 / 2); if (p.length < 3) break; } if (p.length >= 3) slab(o, p, (x, y, h) => V(q[0] + x, q[1] + y, h), gap, th, seedOf()); }
  return cache[key] = pack(o);
}
const VERT = `attribute vec3 aC;attribute vec4 aS;attribute float aE;uniform vec3 uR,uHit,uDir;uniform float uT,uAge,uB,uLoss,uHitT,uSolid,uFlat;varying vec3 vW,vN,vO,vR;varying vec4 vS;varying float vE,vTb;${NOISE}
mat3 rot(vec3 a,float t){float c=cos(t),s=sin(t),k=1.-c;return mat3(c+a.x*a.x*k,a.y*a.x*k+a.z*s,a.z*a.x*k-a.y*s,a.x*a.y*k-a.z*s,c+a.y*a.y*k,a.z*a.y*k+a.x*s,a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,c+a.z*a.z*k);}
void main(){vec3 c=aC*uR,q=(position-aC)*uR,n=uFlat>.5?vec3(0.,0.,1.):normalize(aC/uR),N=normalize(normal/uR);float d=distance(c,uHit);vec3 ax=normalize(aS.xyz-.5+vec3(.001,.002,.003));
 float k=clamp((uAge-aS.x*.20)/.30,0.,1.);k=1.-(1.-k)*(1.-k)*(1.-k);vec3 o=n*(1.-k)*1.5+n*.018*sin(uT*1.6+aS.w*20.);mat3 M=rot(ax,(1.-k)*2.8);q*=.25+.75*k;
 float w=exp(-d*.95)*exp(-uHitT*5.)*cos(uHitT*23.-d*3.1);o-=n*w*.34;vec3 cr=cross(n,c-uHit);M=rot(normalize(cr+vec3(1e-3)),w*.75)*M;
 float g=smoothstep(0.,.10,uLoss-.20-aS.y*.95);q*=1.-g;o+=n*g*.8;vTb=-1.;vec3 at=c+o;
 if(uB>=0.){float sw=smoothstep(0.,.13,uB);at+=n*(.10+.20*exp(-d*.5))*sw;M=rot(ax,.16*sw)*M;float t=max(0.,uB-.13-d*.030-aS.x*.035);vTb=t;
  if(t>0.){float near=exp(-d*.42),G=mix(5.,13.,uSolid);vec3 v=(n*(.75+aS.z*.8)+uDir*(1.7*near+.25)+(aS.xyz-.5)*vec3(1.1,.9,1.1))*(2.2+4.2*aS.w+5.*near);v.y+=1.2+2.2*aS.y;float dr=mix(2.4,.35,uSolid);float h=.05;
   float vy=v.y,y0=max(at.y,h+.001),t1=(vy+sqrt(vy*vy+2.*G*(y0-h)))/G,ta=max(0.,t-t1),tb=min(t,t1);float fl=(1.-exp(-dr*tb))/dr,sl=(1.-exp(-4.5*ta))/4.5*.45;
   vec3 p=at;p.xz+=v.xz*(fl+sl*exp(-dr*t1));float vb=.30*sqrt(vy*vy+2.*G*(y0-h));p.y=ta>0.?h+max(0.,vb*ta-.5*G*ta*ta):y0+vy*t-.5*G*t*t;
   float an=(aS.w-.5)*26.*(tb+(1.-exp(-5.*ta))/5.*.6);M=rot(ax,an)*M;
   // 床に着いた板は、寝る
   if(ta>0.){vec3 z=normalize(M*n);vec3 up=vec3(0.,z.y<0.?-1.:1.,0.);vec3 cx=cross(z,up);float l=length(cx);if(l>1e-3)M=rot(cx/l,asin(clamp(l,0.,1.))*smoothstep(0.,.32,ta))*M;}
   at=p;}}
 vO=position*uR;vE=aE;vS=aS;vec4 W=modelMatrix*vec4(at+M*q,1.);vW=W.xyz;vN=mat3(modelMatrix)*(M*N);vR=normalize(q+vec3(1e-4));gl_Position=projectionMatrix*viewMatrix*W;}`;
const HEAD = `uniform vec3 uC,uBase,uHit,uHole,uEye;uniform float uT,uAge,uB,uLoss,uHitT,uHoleT,uMine,uPat,uFar;varying vec3 vW,vN,vO,vR;varying vec4 vS;varying float vE,vTb;${NOISE}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void veil(){vec3 e=vW-cameraPosition;float l=length(e);float f=smoothstep(2.2,.8,l);if(uMine>.5&&uB<0.)f=max(f,smoothstep(.80,.95,dot(e/l,uEye))*.90);if(uMine>.5&&uB<0.)f=max(f,.86*smoothstep(.1,-.8,l-uFar));if(uMine>.5&&uB>=0.)f=max(f,.75*smoothstep(3.6,1.6,l));if(ign(gl_FragCoord.xy)<f)discard;}`;
const METAL = HEAD + MENV + `void main(){veil();vec3 V=normalize(cameraPosition-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;float rim=smoothstep(.90,.96,vE),bv=smoothstep(.70,.90,vE);
 vec2 p2=vO.xz*1.3+vO.y;float br=vn3(vO*vec3(7.,90.,7.)+vS.x*9.),pt=fbm3(vO*3.+vS.w*9.);vec3 b=mix(uBase,vec3(dot(uBase,vec3(.33))),.45)*(.36+.34*br)*(.6+.7*pt)*(.75+.5*vS.y);float ro=.24+.16*br;
 if(uPat>1.5&&uPat<2.5){float q=0.;for(int i=0;i<3;i++){float a=float(i)*1.047+vS.x;q=max(q,smoothstep(.55,.9,sin(dot(vO.xy+vO.zz,vec2(cos(a),sin(a)))*46.)));}b*=.65+.9*q;ro-=q*.08;}
 if(uPat>2.5&&uPat<3.5){float q=smoothstep(.50,.68,fbm3(vO*2.6+vS.x));b=mix(b,vec3(.07,.21,.17),q*.75);ro+=q*.4;}
 // 縁の金、内側の彫り
 b=mix(b,vec3(.80,.55,.24),rim);ro=mix(ro,.20,rim);float gr=smoothstep(.03,.0,abs(vE-.62));b*=1.-gr*.75;N=normalize(N+vR*(bv*.42-gr*.4));
 vec3 R=reflect(-V,N);float fz=pow(1.-max(dot(N,V),0.),4.);vec3 f0=mix(b,vec3(1.),fz*.6);vec3 o=f0*menv(R,ro)*1.25;o+=b*mix(vec3(.5,.6,.9),uC,.5)*(.05+.22*max(0.,N.y*.4+.35));o+=uC*gr*(.40+.30*sin(uT*2.+vS.w*30.))*step(.35,vS.z);
 float d=distance(vO,uHit),hot=exp(-d*1.5)*exp(-uHitT*2.2);float cr=smoothstep(.62,.84,ridge3(vO*1.5+3.))*smoothstep(.12,.7,uLoss);b*=1.-cr;o*=1.-cr*.6;hot+=cr*(.35+.3*sin(uT*7.+vS.x*20.));
 if(uHoleT<2.6){float r=.40*smoothstep(0.,.05,uHoleT)*(1.-smoothstep(1.6,2.6,uHoleT)),q=distance(vO,uHole)+(fbm3(vO*9.)-.5)*.16;if(q<r)discard;hot+=exp(-(q-r)*9.)*exp(-uHoleT*1.1)*1.3;}
 if(uB>=0.){hot+=smoothstep(.70,1.,vE)*exp(-max(vTb,0.)*2.6)*smoothstep(0.,.13,uB)*1.2;float ds=fbm3(vO*5.+vS.x*7.)-smoothstep(2.4,4.2,vTb)*1.05;if(ds<0.)discard;hot+=exp(-ds*26.)*step(2.4,vTb);}
 vec3 bb=mix(vec3(.9,.10,.02),vec3(1.,.60,.20),smoothstep(.1,.5,hot));bb=mix(bb,vec3(1.,.94,.84),smoothstep(.55,1.1,hot));o+=mix(bb,uC*1.2,.38)*hot*hot*5.;
 gl_FragColor=vec4(o,1.);}`;
const LIGHT = HEAD + `void main(){vec3 V=normalize(cameraPosition-vW),N=normalize(vN);float a=abs(dot(N,V)),f=pow(1.-a,2.);float e=smoothstep(.86,1.,vE);veil();
 float n=fbm3(vO*1.5+vec3(0.,-uT*.6,uT*.25)),gl=pow(max(0.,1.-abs(dot(N,normalize(V+vec3(-.55,.62,-.42))))*3.),6.);
 float o=e*.40+f*.20+n*n*.16+exp(-abs(fract(vO.y*.22-uT*.30)-.5)*30.)*.30;float d=distance(vO,uHit);o+=exp(-abs(d-uHitT*9.)*2.2)*exp(-uHitT*3.2)*1.8+exp(-d*1.6)*exp(-uHitT*5.)*2.;
 float cr=smoothstep(.62,.80,ridge3(vO*1.3+3.))*smoothstep(.08,.7,uLoss);o+=cr*2.4;if(uHoleT<1.4)o+=exp(-abs(distance(vO,uHole)-.4-uHoleT*.8)*7.)*exp(-uHoleT*3.)*4.;
 float k=1.;if(uB>=0.){o+=smoothstep(0.,.13,uB)*exp(-max(vTb,0.)*7.)*(e*2.2+.25);k=1.-smoothstep(.55,1.5+vS.x*.5,vTb);o+=step(0.001,vTb)*(gl*6.+e*.7+step(.95,sin(uT*30.+vS.w*90.))*1.4);}
 vec3 c=mix(uC,vec3(1.),clamp(o*.13-.04,0.,.6));gl_FragColor=vec4(c*o*k*smoothstep(0.,.15,uAge)*.85*(uMine>.5?(uB<0.?1.15:.38):1.),1.);}`;
export class Shell {
  // o: flat 壁か / r 半径 / len,hgt 壁の大きさ / solid 鋼か光か / k 原理 / c 色 / mine 自分を包むか / n 板の数 / gap すき間
  constructor(o) {
    const st = STUFF[o.k] || STUFF.divide; this.o = o; this.u = { uT: U.t, uC: { value: o.c }, uBase: { value: new THREE.Color(st[0]) }, uPat: { value: st[4] }, uR: { value: V(1, 1, 1) }, uHit: { value: V(0, -99, 0) }, uHole: { value: V(0, -99, 0) }, uDir: { value: V() }, uEye: { value: V(0, 0, -1) }, uAge: { value: 0 }, uB: { value: -1 }, uLoss: { value: 0 }, uHitT: { value: 9 }, uHoleT: { value: 9 }, uMine: { value: o.mine ? 1 : 0 }, uSolid: { value: o.solid ? 1 : 0 }, uFlat: { value: o.flat ? 1 : 0 }, uFar: { value: 0 } };
    const g = o.flat ? wallGeo(o.len, o.hgt || 3.1, o.gap ?? (o.solid ? .95 : .985), o.solid ? .055 : .012) : domeGeo(o.n || (o.solid ? 240 : 170), o.gap ?? (o.solid ? .92 : .985), o.solid ? .008 : .003);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: o.solid ? METAL : LIGHT, side: THREE.DoubleSide, transparent: !o.solid, depthWrite: o.solid, blending: o.solid ? THREE.NormalBlending : THREE.AdditiveBlending })); this.mesh.frustumCulled = false; this.mesh.renderOrder = o.solid ? 1 : 7; if (!o.flat) this.u.uR.value.setScalar(o.r || 1);
  }
  local(p) { this.mesh.updateWorldMatrix(true, false); return this.mesh.worldToLocal(p.clone()); }
  hit(p) { this.u.uHit.value.copy(this.local(p)); this.u.uHitT.value = 0; }
  hole(p) { this.u.uHole.value.copy(this.local(p)); this.u.uHoleT.value = 0; this.hit(p); }
  step(dt, age, loss, eye, cam) { const u = this.u; u.uAge.value = age; u.uLoss.value += (loss - u.uLoss.value) * (1 - Math.exp(-9 * dt)); u.uHitT.value += dt; u.uHoleT.value += dt; if (eye) u.uEye.value.copy(eye); if (cam) u.uFar.value = cam.distanceTo(this.mesh.position); }
  // 砕く。p は当たった場所、d は力の向き（どちらも世界座標）。以後は fx が時間を進める
  break(p, d) { const u = this.u; if (p) u.uHit.value.copy(this.local(p)); else u.uHit.value.set(0, 1, 0); const q = V(); if (d) { this.mesh.getWorldQuaternion(Q); q.copy(d).setY(Math.max(0, d.y)).normalize().applyQuaternion(Q.invert()); } u.uDir.value.copy(q); u.uB.value = 0; u.uHitT.value = 0; const solid = this.o.solid; return { life: solid ? 4.6 : 2.2, up: (k, dt) => { u.uB.value = k * (solid ? 4.6 : 2.2); u.uHitT.value = u.uB.value; u.uHoleT.value += .016; } }; }
  // ほどける（寿命・自分で下ろした時）：板が外へ離れて薄れる
  fold() { const u = this.u, a = u.uAge.value; return { life: .42, up: k => { u.uAge.value = Math.min(a, .5) * (1 - k); } }; }
}
const Q = new THREE.Quaternion(), W3 = V(), S3 = V(), Q3 = new THREE.Quaternion(), QA = new THREE.Quaternion(), AX = V(), ZZ = V(), UP = V(0, 1, 0);
// 創った物を折る：同じ物を n 片に切り分け、それぞれを落とす。折れ口は灼けている
export function snap(mesh, o = {}) {
  const { n = 3, dir = V(), speed = 5, life = 4.2, up = 1, delay = 0 } = o; mesh.updateWorldMatrix(true, false); mesh.matrixWorld.decompose(W3, Q3, S3); const pillar = mesh.userData.shape === 'pillar', k = mesh.userData.k || 'divide', g = new THREE.Group(), out = []; const cuts = [-9]; for (let i = 1; i < n; i++) cuts.push(i / n + rnd(-.09, .09)); cuts.push(9);
  for (let i = 0; i < n; i++) { const a = Math.max(0, cuts[i]), b = Math.min(1, cuts[i + 1]), z = (a + b) / 2 - (pillar ? 0 : .5), m = new THREE.Mesh(mesh.geometry, matterMat(k, mesh.material.userData.u.uC.value)), u = m.material.userData.u, piv = new THREE.Group(); u.uSeed.value = mesh.material.userData.u.uSeed.value; u.uCut.value.set(cuts[i], cuts[i + 1]); u.uSnap.value = 1; u.uDark.value = mesh.material.userData.u.uDark.value; m.position.z = -z; m.castShadow = true; piv.add(m); piv.scale.copy(S3); piv.quaternion.copy(Q3); piv.position.copy(V(0, 0, z).multiply(S3).applyQuaternion(Q3)).add(W3); g.add(piv);
    const f = pillar ? .25 + i / n : 1; out.push({ piv, u, v: V(dir.x * speed * f + rnd(-1, 1) * speed * .35, speed * up * rnd(.2, .7) * f, dir.z * speed * f + rnd(-1, 1) * speed * .35), ax: V(rnd(-1, 1), rnd(-.4, .4), rnd(-1, 1)).add(V(dir.z, 0, -dir.x).multiplyScalar(1.6)).normalize(), w: rnd(2, 7) * (pillar ? .45 : 1), half: (b - a) / 2 * S3.z, thick: pillar ? .11 * S3.x : .02 * S3.x, hit: 0 }); }
  let T0 = 0; return { obj: g, life: life + delay, up: kk => { const T = kk * (life + delay), dt = clamp(T - T0, 0, .05); T0 = T; if (T < delay) return; for (const q of out) { const p = q.piv; q.v.y -= 13 * dt; p.position.addScaledVector(q.v, dt); ZZ.set(0, 0, 1).applyQuaternion(p.quaternion); const low = Math.abs(ZZ.y) * q.half + q.thick; if (p.position.y < low) { p.position.y = low; if (q.v.y < -1.5) { q.v.y *= -.24; q.w *= .6; q.hit++; if (q.hit === 1 && o.onLand) o.onLand(p.position); } else q.v.y = 0; const fr = Math.exp(-6 * dt); q.v.x *= fr; q.v.z *= fr; q.w *= Math.exp(-3 * dt); /* 立ったままにはならず、倒れる */ AX.crossVectors(UP, ZZ); if (AX.lengthSq() > 1e-5 && Math.abs(ZZ.y) > .04) p.quaternion.premultiply(QA.setFromAxisAngle(AX.normalize(), dt * (1.2 + 4 * (1 - Math.abs(ZZ.y))) * (ZZ.y > 0 ? 1 : -1))); } p.quaternion.premultiply(QA.setFromAxisAngle(q.ax, q.w * dt)); const t = T - delay; q.u.uHeat.value = .5 * Math.exp(-t * 2); q.u.uSnap.value = Math.exp(-t * 1.1); q.u.uGlow.value = Math.exp(-t * 2.5); q.u.uDis.value = t > life - 1.5 ? (t - life + 1.5) / 1.5 * 1.05 : 0; } } };
}
