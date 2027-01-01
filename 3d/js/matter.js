// 物質の創造：剣・刀・槍・斧・槌・鎌・輪・晶。どれも金属で、原理ごとに鋼の種類が違う。柄から切先へ、灼けた縁が走りながら形になり、冷えて素材に戻る
import { THREE, U, NOISE, TAU, rnd, col, PCOL } from './common.js';
import { mergeGeometries, toCreasedNormals } from '../vendor/jsm/BufferGeometryUtils.js';
const V2 = (x, y) => new THREE.Vector2(x, y), HP = Math.PI / 2;

// 断面を z に沿って並べて張る。刃は断面で決まる
function loft(secs) {
  const p = [], n = secs[0].pts.length, at = (s, i) => [s.pts[i % n][0], s.pts[i % n][1], s.z];
  for (let j = 0; j < secs.length - 1; j++) for (let i = 0; i < n; i++) { const a = at(secs[j], i), b = at(secs[j], i + 1), c = at(secs[j + 1], i), d = at(secs[j + 1], i + 1); p.push(...a, ...b, ...c, ...b, ...d, ...c); }
  for (const [s, f] of [[secs[0], 1], [secs[secs.length - 1], 0]]) { const m = [0, 0, s.z]; for (const q of s.pts) { m[0] += q[0] / n; m[1] += q[1] / n; } for (let i = 0; i < n; i++) { const a = at(s, i), b = at(s, i + 1); f ? p.push(...m, ...b, ...a) : p.push(...m, ...a, ...b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}
// 両刃：刃先・平・樋（溝）
const twoEdge = (w, t, f, x = 0) => [[w, 0], [w * .70, t * .62], [w * .30, t], [w * .10, t * (1 - f)], [-w * .10, t * (1 - f)], [-w * .30, t], [-w * .70, t * .62], [-w, 0], [-w * .70, -t * .62], [-w * .30, -t], [-w * .10, -t * (1 - f)], [w * .10, -t * (1 - f)], [w * .30, -t], [w * .70, -t * .62]].map(q => [q[0] + x, q[1]]);
// 片刃：+x が刃、-x が棟
const oneEdge = (w, t, x = 0) => [[w, 0], [w * .25, t * .78], [-w * .55, t], [-w, t * .55], [-w, -t * .55], [-w * .55, -t], [w * .25, -t * .78]].map(q => [q[0] + x, q[1]]);
const rod = (r0, r1, z0, z1, seg = 18, x = 0) => { const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, seg, 1); g.rotateX(HP); g.translate(x, 0, (z0 + z1) / 2); return g; };
const ball = (r, z, x = 0, d = 1) => { const g = new THREE.IcosahedronGeometry(r, d); g.translate(x, 0, z); return g; };
// 板物：x-z 平面の輪郭を厚みへ押し出し、面取りを刃にする
const plate = (pts, t, bevel, holes) => { const s = new THREE.Shape(pts.map(q => V2(q[0], q[1]))); if (holes) s.holes.push(new THREE.Path(holes.map(q => V2(q[0], q[1])))); const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: t * .9, bevelSize: bevel, bevelSegments: 2, steps: 1, curveSegments: 1 }); g.translate(0, 0, -t / 2); g.rotateX(HP); return g; };
const arcPts = (cx, cz, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
// 部位：0 刃と身 / 1 金の拵え / 2 革巻き
const BLADE = 0, GOLD = 1, GRIP = 2;
const MAKE = {
  blade() { const s = []; for (let i = 0; i <= 18; i++) { const u = i / 18, tip = u < .84 ? 1 : Math.max(.03, Math.pow(Math.max(0, 1 - (u - .84) / .16), .75)), w = .050 * (1 - .30 * u) * tip * (u < .05 ? 1.18 : 1); s.push({ z: .20 + u * .80, pts: twoEdge(w, .0125 * (1 - .35 * u) * (.35 + .65 * tip), u < .62 ? .55 : .55 * Math.max(0, 1 - (u - .62) / .1)) }); }
    const wing = [-1, 1].map(k => { const q = []; for (let i = 0; i <= 7; i++) { const u = i / 7, r = .017 * (1 - u * .45) + (i === 7 ? .004 : 0); q.push({ z: u, pts: [[r, 0], [r * .7, r * .8], [-r * .7, r * .8], [-r, 0], [-r * .7, -r * .8], [r * .7, -r * .8]] }); } const g = loft(q), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getZ(i), x = p.getX(i); p.setXYZ(i, k * (.01 + u * .135), p.getY(i), .192 + u * u * .052 + x * k * -1); } return g; });
    return [[loft(s), BLADE], [wing[0], GOLD], [wing[1], GOLD], [ball(.030, .192), GOLD], [rod(.0145, .0165, .035, .185), GRIP], [ball(.026, .018), GOLD]]; },
  katana() { const s = [], c = u => -.085 * u * u + .02 * u; for (let i = 0; i <= 20; i++) { const u = i / 20, tip = u < .93 ? 1 : 1 - (u - .93) / .07, w = .0255 * (1 - .22 * u) * (.10 + .90 * tip); s.push({ z: .26 + u * .74, pts: oneEdge(w, .0098 * (1 - .25 * u) * (.3 + .7 * tip), c(u) - (1 - tip) * .018) }); }
    return [[loft(s), BLADE], [rod(.052, .052, .248, .256, 28), GOLD], [rod(.022, .020, .256, .285, 12), GOLD], [rod(.0165, .0175, .02, .248), GRIP], [rod(.0185, .0185, .0, .024), GOLD]]; },
  spear() { const s = []; for (let i = 0; i <= 14; i++) { const u = i / 14, w = .006 + .050 * Math.max(0, Math.sin(Math.min(1, u * 1.02) ** .62 * Math.PI)) ** .9 * (1 - u * .25); s.push({ z: .72 + u * .28, pts: twoEdge(Math.max(.0015, w * (1 - u ** 8)), .013 * (1 - u * .8), .2) }); }
    const w = [-1, 1].map(k => plate([[k * .008, .70], [k * .07, .745], [k * .085, .80], [k * .055, .765], [k * .008, .755]].slice()[k > 0 ? 'slice' : 'reverse'](), .006, .003)); return [[loft(s), BLADE], [w[0], BLADE], [w[1], BLADE], [rod(.017, .013, .64, .73, 14), GOLD], [rod(.0115, .0125, .06, .65, 12), GRIP], [rod(.004, .015, .0, .07, 10), GOLD]]; },
  axe() { const o = [[.010, .745], [.060, .735], [.105, .665], ...arcPts(.03, .80, .215, -.92, .80, 14), [.115, .915], [.060, .870], [.010, .865]], b = [[-.010, .765], [-.010, .845], [-.060, .822], [-.125, .790], [-.060, .785]]; return [[plate(o, .016, .012), BLADE], [plate(b, .014, .007), BLADE], [rod(.022, .022, .69, .91, 12), GOLD], [rod(.0135, .015, .02, .97, 12), GRIP], [ball(.024, .02), GOLD], [rod(.013, .002, .97, 1.05, 8), GOLD]]; },
  hammer() { const h = new THREE.BoxGeometry(.30, .15, .16, 1, 1, 1), box = (x, y, z, cx) => plate([[-x + .02, -z], [x - .02, -z], [x, -z + .02], [x, z - .02], [x - .02, z], [-x + .02, z], [-x, z - .02], [-x, -z + .02]].map(q => [q[0] + cx, q[1] + .84]), y, .012); h.dispose(); return [[box(.17, .11, .075, 0), BLADE], [box(.022, .135, .09, .135), GOLD], [box(.022, .135, .09, -.135), GOLD], [box(.028, .13, .085, 0), GOLD], [rod(.017, .019, .02, .92, 14), GRIP], [ball(.030, .02), GOLD]]; },
  scythe() { const out = arcPts(.03, .42, .58, 1.60, .22, 22), inn = arcPts(-.03, .36, .555, .33, 1.52, 20); return [[plate([...out, ...inn], .010, .008), BLADE], [rod(.021, .021, .90, 1.0, 12), GOLD], [rod(.013, .015, .0, .97, 12), GRIP], [ball(.022, .0), GOLD], [ball(.030, .985), GOLD]]; },
  chakram() { const o = [], q = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, r = .5 - .085 * ((i % 8) / 8); o.push([Math.cos(a) * r, Math.sin(a) * r]); q.push([Math.cos(-a) * .33, Math.sin(-a) * .33]); } const g = plate(o, .016, .012, q), r = new THREE.TorusGeometry(.345, .014, 8, 60); r.rotateX(HP); return [[g, BLADE], [r, GOLD]]; },
  shard() { const P = (x, y, z0, l, r, tx, ty) => { const s = [[z0, .55], [z0 + l * .12, 1], [z0 + l * .70, .88], [z0 + l, .02]].map(([z, k], j) => ({ z, pts: Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU + .3; return [x + Math.cos(a) * r * k + tx * (z - z0), y + Math.sin(a) * r * k * .85 + ty * (z - z0)]; }) })); return loft(s); };
    return [[P(0, 0, 0, 1, .062, 0, 0), BLADE], [P(.05, .02, .08, .58, .040, .20, .05), BLADE], [P(-.05, .015, .05, .66, .038, -.17, .08), BLADE], [P(.01, -.05, .04, .50, .036, .03, -.22), BLADE], [P(-.02, .05, .12, .42, .030, -.05, .26), BLADE]]; },
  // 壁になる柱。根元が z=0
  pillar() { const P = (z, w, t) => ({ z, pts: [[w, 0], [w * .82, t * .62], [w * .34, t], [w * .10, t * .80], [-w * .10, t * .80], [-w * .34, t], [-w * .82, t * .62], [-w, 0], [-w * .82, -t * .62], [-w * .34, -t], [-w * .10, -t * .80], [w * .10, -t * .80], [w * .34, -t], [w * .82, -t * .62]] }), B = (z, h, w, t) => loft([P(z, w, t), P(z + h * .3, w * 1.07, t * 1.18), P(z + h * .7, w * 1.07, t * 1.18), P(z + h, w, t)]); return [[loft([P(0, .15, .085), P(.10, .168, .094), P(.70, .150, .080), P(.86, .100, .058), P(1, .004, .004)]), BLADE], [B(.10, .035, .170, .096), GOLD], [B(.66, .025, .154, .084), GOLD]]; }
};
const cache = {};
export function matterGeo(shape) {
  shape = MAKE[shape] ? shape : { needle: 'spear', arrow: 'spear', shuriken: 'chakram', castle: 'pillar', orb: 'shard' }[shape] || 'shard'; if (cache[shape]) return cache[shape];
  const parts = MAKE[shape]().map(([g, p]) => { if (g.index) g = g.toNonIndexed(); for (const n of Object.keys(g.attributes)) if (n !== 'position') g.deleteAttribute(n); g.setAttribute('aP', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(p), 1)); return g; });
  let g = mergeGeometries(parts); g.computeBoundingBox(); const b = g.boundingBox, L = b.max.z - b.min.z; if (shape !== 'pillar') { g.translate(0, 0, -(b.max.z + b.min.z) / 2); g.scale(1 / L, 1 / L, 1 / L); }
  g = toCreasedNormals(g, shape === 'pillar' ? .25 : .55); const p = g.attributes.position, h = new Float32Array(p.count); for (let i = 0; i < p.count; i++) h[i] = shape === 'pillar' ? p.getZ(i) : shape === 'chakram' ? (Math.atan2(p.getX(i), p.getZ(i)) / TAU + .5) : p.getZ(i) + .5; g.setAttribute('aH', new THREE.BufferAttribute(h, 1)); g.userData.shared = true; g.userData.shape = shape; return cache[shape] = g;
}
// 原理が鋼を決める：動 灼けた黒鉄 / 結 霜の降りた蒼銀 / 分 鍛え重ねた鋼 / 換 隕鉄 / 増 緑青の浮く青銅 / 相 鏡の銀
// [地色, 縁の色, 金属度, 粗さ, 模様]
export const STUFF = {
  motion: ['#5a4840', '#ffb884', 1, .36, 5], bind: ['#7f90a8', '#e4f2ff', 1, .17, 1], divide: ['#d2d8df', '#ffffff', 1, .20, 0],
  convert: ['#575064', '#c79bff', 1, .22, 2], grow: ['#c09a5e', '#eaffc8', 1, .30, 3], phase: ['#dad7e6', '#ffe6f6', 1, .06, 4]
};
// 金属は、映すもので金属に見える。月・縦長の高窓・地平の紅を、磨き具合に応じてぼかして返す
export const MENV = `vec3 menv(vec3 R,float r){float sm=1.-r;float moon=pow(max(dot(R,normalize(vec3(-.55,.62,-.42))),0.),mix(6.,240.,sm*sm));
 float a=atan(R.z,R.x)/6.2832*9.,w=abs(fract(a)-.5)*2.,so=mix(.95,.10,sm);float win=smoothstep(.50+so*.45,.50-so*.45,w)*smoothstep(-.06,.16+so*.3,R.y)*smoothstep(1.02,.60,R.y);
 float hor=exp(-abs(R.y+.02)*mix(4.,15.,sm));return vec3(.64,.75,1.)*(moon*(.7+3.2*sm*sm)+win*.42)+vec3(1.,.40,.20)*hor*.30+vec3(.10,.13,.22)*smoothstep(-.2,1.,R.y)+vec3(.018,.016,.022);}`;
export function matterMat(k, c = PCOL[k]) {
  const s = STUFF[k] || STUFF.divide, m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .3 });
  const u = m.userData.u = { uT: U.t, uForm: { value: 1 }, uHeat: { value: 0 }, uDis: { value: 0 }, uCut: { value: new THREE.Vector2(-9, 9) }, uSnap: { value: 0 }, uDark: { value: 1 }, uCrack: { value: 0 }, uGlow: { value: 1 }, uSeed: { value: rnd(40) }, uC: { value: c }, uBase: { value: new THREE.Color(s[0]) }, uEdge: { value: new THREE.Color(s[1]) }, uMR: { value: new THREE.Vector3(s[2], s[3], s[4]) } };
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, u);
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float aP,aH;uniform float uForm,uHeat;varying vec3 vO;varying float vPt,vH;').replace('#include <begin_vertex>', 'vO=position;vPt=aP;vH=aH;vec3 transformed=position;{float f=uForm*1.32-.12-aH;transformed+=normal*.010*uHeat*exp(-abs(f)*14.);}');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uT,uForm,uHeat,uDis,uCrack,uGlow,uSeed,uSnap,uDark;uniform vec2 uCut;uniform vec3 uC,uBase,uEdge,uMR;varying vec3 vO;varying float vPt,vH;float gMe,gRo,gFr,gGl,gDn,gHot,gBrk;${NOISE}${MENV}
      float glyph(vec2 p,float id){float g=0.;for(int i=0;i<3;i++){float a=h11(id*3.1+float(i)*1.7)*6.28;g=max(g,smoothstep(.20,.06,abs(dot(p,vec2(cos(a),sin(a)))-(h11(id*1.3+float(i)*7.)-.5)*.9)));}return g*step(max(abs(p.x),abs(p.y)),.92);}`)
      .replace('#include <map_fragment>', `
      gFr=uForm*1.32-.12-vH-(fbm3(vO*13.+uSeed)-.45)*.20;if(gFr<0.)discard;gDn=1.;if(uDis>0.){gDn=fbm3(vO*9.+uSeed)-uDis*.95;if(gDn<0.)discard;}
      gBrk=1.;if(uCut.x>-8.||uCut.y<8.){float j=(fbm3(vO*vec3(24.,24.,5.)+uSeed)-.5)*.13+(vn3(vO*60.)-.5)*.02;gBrk=min(vH+j-uCut.x,uCut.y-vH-j);if(gBrk<0.)discard;}
      vec3 b=uBase;gMe=uMR.x;gRo=uMR.y;gGl=0.;gHot=0.;float pt=uMR.z;
      if(vPt<.5){
        if(pt<.5){float d=sin(vO.z*95.+fbm3(vO*vec3(30.,30.,8.)+uSeed)*22.);b*=.74+.18*smoothstep(-.4,.7,d);gRo+=.09*d+.10*(vn3(vO*vec3(260.,260.,14.))-.5);}
        else if(pt<1.5){float d=sin(vO.z*70.+fbm3(vO*vec3(26.,26.,7.)+uSeed)*16.),fr=ridge3(vO*vec3(26.,26.,17.)+fbm3(vO*9.)*2.+uSeed)*smoothstep(.42,.70,fbm3(vO*6.+uSeed));b*=.78+.16*smoothstep(-.3,.6,d);b=mix(b,vec3(.62,.72,.86),pow(fr,4.)*.45);gRo+=.30*pow(fr,3.)+.05*d;gHot=pow(ridge3(vO*5.+uSeed),12.)*.25;}
        else if(pt<2.5){float q=0.,l;vec2 e=vec2(vO.x+vO.y*.7,vO.z);for(int i=0;i<3;i++){float a=float(i)*1.0472+.35;l=dot(e,vec2(cos(a),sin(a)))*85.;q=max(q,smoothstep(.35,.85,sin(l+vn2(vec2(floor(l/6.28),float(i)))*5.))*step(.35,vn2(vec2(floor(l/6.28)*3.1,e.y*9.+float(i)*4.))));}b*=.55+1.15*q;gRo-=q*.10;gHot=pow(ridge3(vO*6.+uSeed),10.)*.5;}
        else if(pt<3.5){float q=fbm3(vO*vec3(70.,70.,12.)+uSeed),e=smoothstep(.50,.66,fbm3(vO*9.+uSeed)+.10*vn3(vO*60.));b*=.60+.7*q;b=mix(b,vec3(.13,.36,.29)*(.6+q),e*.85);gMe=1.-e*.75;gRo+=(q-.5)*.2+e*.42;}
        else if(pt<4.5){float q=sin(vO.z*30.+vO.x*40.+fbm3(vO*6.+uT*.12)*9.);b=mix(b,uC,.05+.05*q);}
        else{float q=ridge3(vO*7.+uSeed),hm=vn3(vO*vec3(34.,34.,26.)+uSeed);b*=.45+.75*hm;gRo+=.22*(vn3(vO*70.)-.5)+.12*hm;gHot=pow(q,8.)*1.5*(.7+.3*sin(uT*3.+vO.z*9.));}
        float sc=smoothstep(.93,1.,vn3(vO*vec3(16.,16.,330.)+uSeed))+smoothstep(.95,1.,vn3(vO*vec3(300.,40.,30.)+uSeed));b*=1.+sc*.5;gRo+=sc*.10;
        {float tp=uHeat*1.5+(fbm3(vO*7.+uSeed)-.5)*.5-abs(vO.x)*2.;vec3 tc=mix(vec3(1.05,.86,.50),vec3(.72,.42,.95),smoothstep(.25,.55,tp));tc=mix(tc,vec3(.45,.62,1.15),smoothstep(.50,.80,tp));b*=mix(vec3(1.),tc,smoothstep(.05,.30,tp)*.7);}
        float x=vO.x/.0095,z=vO.z*46.;gGl=glyph(vec2(x,fract(z)*2.-1.),floor(z)+floor(uSeed))*smoothstep(.62,.50,vH)*step(.18,vH);b=mix(b,b*.18,gGl);gRo=mix(gRo,.6,gGl);
      }else if(vPt<1.5){float q=vn3(vO*150.);b=mix(vec3(.62,.44,.19),vec3(.30,.20,.09),smoothstep(.35,.8,fbm3(vO*40.)));gMe=1.;gRo=.30+.2*q;}
      else{float w=abs(fract(vO.z*46.+atan(vO.y,vO.x)*.3183)-.5)*2.;b=vec3(.055,.036,.034)*(.35+.9*smoothstep(0.,.35,w));gMe=0.;gRo=.72;}
      float cr=smoothstep(.95-.16*uCrack,.985,ridge3(vO*4.+7.+uSeed))*step(.02,uCrack)*(.35+.65*uCrack);b*=uDark;b*=1.-cr*.7;gHot+=cr*1.5;diffuseColor.rgb=b;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRo,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMe;')
      .replace('#include <emissivemap_fragment>', `
      {vec3 W=inverseTransformDirection(normal,viewMatrix),Vw=inverseTransformDirection(normalize(vViewPosition),viewMatrix),R=reflect(-Vw,W);R=normalize(R+vec3(sin(vO.z*7.+vO.x*30.)*.16,vO.z*.55-.12,cos(vO.z*5.)*.14));float fz=pow(1.-max(dot(W,Vw),0.),3.);float sm=1.-gRo;
       // 夜の広間でも刃が読めるよう、映り込みを自前で足す
       vec3 f0=mix(vec3(.05),diffuseColor.rgb,gMe);f0=mix(f0,vec3(1.),fz*.45*sm);totalEmissiveRadiance+=f0*(menv(R,clamp(gRo,.03,1.))*1.15+uC*(.10+.22*smoothstep(.3,-.7,R.y)))+(uEdge*fz*(.05+.20*sm)+uC*fz*.16)*uDark;
       totalEmissiveRadiance+=uC*gGl*uGlow*(.8+.45*sin(uT*5.-vO.z*22.))*1.25+uC*gHot*(.7+uGlow*.5);
       float hot=max(max(exp(-gFr*13.)*uHeat,exp(-gDn*24.)*step(.001,uDis)),exp(-gBrk*mix(17.,75.,step(uDark,.9)))*uSnap*step(gBrk,.5)*mix(1.,.62,step(uDark,.9)));vec3 hc=mix(vec3(.95,.13,.03),vec3(1.,.58,.18),smoothstep(.08,.5,hot));hc=mix(hc,vec3(1.,.86,.62),smoothstep(.75,1.,hot));hc=mix(hc,uC*1.2,.18);totalEmissiveRadiance+=hc*(hot*hot*3.2+uHeat*uHeat*.05);}`);
  };
  return m;
}
// 一つの物を創る。set(form, heat) で形成と熱を動かす
export function createMatter(shape, k, c) {
  const mesh = new THREE.Mesh(matterGeo(shape), matterMat(k, c)); mesh.castShadow = true; mesh.userData.u = mesh.material.userData.u; mesh.userData.shape = mesh.geometry.userData.shape; mesh.userData.k = k; return mesh;
}
export const topPrinciple = p => { let b = 'divide', n = 0; for (const k in p) if (p[k] > n) { n = p[k]; b = k; } return b; };
// 飛び方：刃物は切先から、重い物は回りながら、輪は水平に
export const SPIN = { axe: 'tumble', hammer: 'tumble', scythe: 'tumble', chakram: 'disc', spear: 'roll', shard: 'roll' };
