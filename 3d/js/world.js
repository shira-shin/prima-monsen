// 儀式場：濡れた黒い石畳、宙に浮く巨石、中央に吊られた結晶塔、紅の縁
import { matterGeo, matterMat } from './matter.js';
import { THREE, D, S, TAU, rnd, V, U, NOISE, circleTex, PCOL, makeCircle } from './common.js';

// ─── 石の質感をGPUで焼く（継ぎ目なし） ───
function bakeStone(renderer, size, slab) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); scene.add(quad);
  const rt = (type, mip) => { const t = new THREE.WebGLRenderTarget(size, size, { type, depthBuffer: false, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); t.texture.anisotropy = 12; return t; };
  const P = `varying vec2 vU;${NOISE}
  float pn(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(h21(mod(i,per)),h21(mod(i+vec2(1,0),per)),f.x),mix(h21(mod(i+vec2(0,1),per)),h21(mod(i+vec2(1,1),per)),f.x),f.y);}
  float pf(vec2 u,float per){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*pn(u*per+float(i)*17.,per);per*=2.;a*=.5;}return s;}
  vec3 vor(vec2 x,float per){vec2 n=floor(x),f=fract(x);vec2 mg,mr;float md=8.,id=0.;
   for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j);vec2 o=h22(mod(n+g,per))*.86+.07;vec2 r=g+o-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;id=h21(mod(n+g,per)+3.);}}
   md=8.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j);vec2 o=h22(mod(n+g,per))*.86+.07;vec2 r=g+o-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
   return vec3(md,id,0.);}
  `;
  const vs = 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position,1.);}';
  const pass = (fs, uni, target) => { quad.material = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: P + fs, uniforms: uni, depthTest: false }); renderer.setRenderTarget(target); renderer.render(scene, cam); quad.material.dispose(); };
  const H = rt(THREE.FloatType, false);
  H.texture.minFilter = H.texture.magFilter = THREE.NearestFilter;
  // r:高さ g:目地 b:板ごとの色 a:ひび
  pass(`uniform float uS;void main(){vec2 u=vU;vec2 w=u+(vec2(pf(u,6.),pf(u+.37,6.))-.5)*.05;
    vec3 v=vor(w*uS,uS);float joint=smoothstep(.0,.045,v.x);float n=pf(u,8.);float fine=pf(u+.21,64.);
    float cr=1.-smoothstep(0.,.022,abs(pf(u+.11,5.)-.5));cr*=smoothstep(.42,.62,pf(u+.77,4.));
    float chip=smoothstep(.56,.72,pf(u+.5,22.));
    float h=joint*.5+(v.y-.5)*.22+n*.42+fine*.12-cr*.28-chip*.10;
    gl_FragColor=vec4(h,joint,v.y,cr);}`, { uS: { value: slab } }, H);
  const albedo = rt(THREE.UnsignedByteType, true), normal = rt(THREE.UnsignedByteType, true), rough = rt(THREE.UnsignedByteType, true);
  const u = { tH: { value: H.texture }, px: { value: 1 / size } };
  pass(`uniform sampler2D tH;uniform float px;void main(){vec4 h=texture2D(tH,vU);float n=pf(vU+.3,10.);float f=pf(vU,90.);
    vec3 c=mix(vec3(.050,.052,.064),vec3(.125,.122,.13),n*.8+h.b*.35);c*=.7+.6*f;c=mix(c,vec3(.16,.13,.10),smoothstep(.6,.8,pf(vU+.63,7.))*.22);
    c*=mix(.22,1.,h.g);c*=1.-.72*h.a;gl_FragColor=vec4(c,1.);}`, u, albedo);
  pass(`uniform sampler2D tH;uniform float px;void main(){float s=5.5*${(size / 1024).toFixed(2)};
    float a=texture2D(tH,vU-vec2(px,0)).r,b=texture2D(tH,vU+vec2(px,0)).r,c=texture2D(tH,vU-vec2(0,px)).r,d=texture2D(tH,vU+vec2(0,px)).r;
    vec3 n=normalize(vec3((a-b)*s,(c-d)*s,1.));gl_FragColor=vec4(n*.5+.5,1.);}`, u, normal);
  pass(`uniform sampler2D tH;uniform float px;void main(){vec4 h=texture2D(tH,vU);float r=.58+.34*pf(vU+.9,14.)-.1*h.g+.2*h.a;gl_FragColor=vec4(mix(.35,1.,h.g)*(1.-.5*h.a),clamp(r,.2,1.),0.,1.);}`, u, rough);
  renderer.setRenderTarget(null); H.dispose();
  return { map: albedo.texture, normalMap: normal.texture, roughnessMap: rough.texture };
}
// 面の向きごとに、実寸で模様を貼る
function worldUV(geo, k) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    for (let j = i; j < i + 3; j++) {
      const x = p.getX(j), y = p.getY(j), z = p.getZ(j);
      if (ay > ax && ay > az) { uv[j * 2] = x * k; uv[j * 2 + 1] = z * k; } else if (ax > az) { uv[j * 2] = z * k; uv[j * 2 + 1] = y * k; } else { uv[j * 2] = x * k; uv[j * 2 + 1] = y * k; }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// 欠けた石柱：段のついた角柱を重ね、角を崩す
function monolithGeo(w, h, d, seedK = 1) {
  const parts = [], n = 2 + (Math.random() * 3 | 0);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const hh = h / n * rnd(.75, 1.25), s = 1 - i * rnd(.04, .12);
    const g = new THREE.BoxGeometry(w * s, hh, d * s * rnd(.85, 1.05), 5, 10, 5), p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j), yy = p.getY(j), z = p.getZ(j);
      const q = Math.sin(x * 2.1 + yy * 1.3 + i * 5 + seedK) * Math.cos(z * 1.7 - yy * .9 + seedK * 2), edge = (Math.abs(x) / (w * s / 2) + Math.abs(z) / (d * s / 2)) / 2;
      const bite = Math.max(0, q - .35) * edge * Math.min(w, d) * .3;
      p.setXYZ(j, x * (1 - bite / w), yy + (yy > hh * .4 ? q * hh * .06 : 0), z * (1 - bite / d));
    }
    g.translate(rnd(-.05, .05) * w, y + hh / 2, rnd(-.05, .05) * d); g.rotateY(rnd(-.03, .03)); y += hh * .985; parts.push(g);
  }
  return parts;
}
import { mergeGeometries } from '../vendor/jsm/BufferGeometryUtils.js';

export class World {
  constructor(renderer, scene, q) {
    this.renderer = renderer; this.scene = scene; this.q = q; this.root = new THREE.Group(); scene.add(this.root);
    const stone = bakeStone(renderer, q.tex, 5); this.stone = stone;
    scene.fog = new THREE.FogExp2(0x0a0c16, .0095);
    this.hemi = new THREE.HemisphereLight(0x5a6da8, 0x0b0910, .55); scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0x9fb4ff, 1.5); this.moonDir = V(-.55, .62, -.42).normalize();
    this.moon.castShadow = true; this.moon.shadow.mapSize.set(q.shadow, q.shadow);
    const sc = this.moon.shadow.camera; sc.left = sc.bottom = -38; sc.right = sc.top = 38; sc.near = 5; sc.far = 170; this.moon.shadow.bias = -.0006; this.moon.shadow.normalBias = .05;
    scene.add(this.moon, this.moon.target);
    this.makeEnv(); this.makeSky(); this.makeFloor();
  }
  makeEnv() {
    const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 p;${NOISE}void main(){float h=p.y*.5+.5;vec3 c=mix(vec3(.008,.007,.012),vec3(.05,.065,.12),smoothstep(.4,1.,h));c+=vec3(.5,.62,1.)*pow(max(0.,dot(p,normalize(vec3(-.55,.62,-.42)))),14.)*1.6;c+=vec3(.16,.02,.03)*exp(-abs(p.y)*9.)*.6;c*=.6+.8*fbm3(p*3.);gl_FragColor=vec4(c,1.);}` }));
    s.add(box);
    const g = new THREE.PMREMGenerator(this.renderer); this.scene.environment = g.fromScene(s, .03).texture; this.scene.environmentIntensity = .9; g.dispose();
  }
  makeSky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: U.t, uF: U.flash, uFD: U.flashDir, uDoom: { value: 0 } },
      vertexShader: 'varying vec3 p;void main(){p=normalize(position);vec4 q=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=q.xyww;}',
      fragmentShader: `uniform float uT,uF,uDoom;uniform vec3 uFD;varying vec3 p;${NOISE}
      void main(){vec3 d=normalize(p);float y=max(d.y,.02);vec2 u=d.xz/(y+.22);
       float a=length(u),tw=1.2/(1.+a*.7);float s=sin(tw+uT*.006),c=cos(tw+uT*.006);u=mat2(c,-s,s,c)*u;
       float n=fbm2(u*1.5+uT*.012+fbm2(u*2.2-uT*.02)*1.4),n2=fbm2(u*4.+n*2.-uT*.03);
       float cl=smoothstep(.25,.85,n*.75+n2*.35);
       vec3 base=mix(vec3(.010,.013,.030),vec3(.055,.070,.125),cl);
       base+=vec3(.26,.34,.62)*pow(max(dot(d,normalize(vec3(-.55,.62,-.42))),0.),10.)*(1.-cl*.7)*.55;
       float eye=exp(-a*1.7);base+=vec3(.16,.28,.72)*eye*(.35+.65*n2)*.75;
       base+=vec3(.20,.03,.045)*exp(-max(d.y,0.)*8.)*(.4+n*.6);
       base=mix(base,vec3(.12,.05,.20)*(.3+cl)+vec3(.25,.05,.4)*eye,uDoom*.75);
       float fl=pow(max(dot(d,uFD),0.),3.);base+=vec3(.75,.82,1.)*uF*(fl*2.2*(1.-cl*.55)+.10+fl*cl*pow(n2,3.)*7.);
       vec2 sp=d.xz/y*70.;float st=step(.9965,h21(floor(sp)))*smoothstep(.5,.1,length(fract(sp)-.5))*(1.-cl);base+=st*vec3(.7,.8,1.)*.7*smoothstep(.1,.4,d.y);
       gl_FragColor=vec4(base,1.);}` });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), m); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
  }
  makeFloor() {
    const q = this.q; this.refl = new THREE.WebGLRenderTarget(q.refl, q.refl * .5625 | 0, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.reflCam = new THREE.PerspectiveCamera(); this.reflM = new THREE.Matrix4();
    const mat = new THREE.MeshStandardMaterial({ map: this.stone.map, normalMap: this.stone.normalMap, roughnessMap: this.stone.roughnessMap, aoMap: null, metalness: 0, roughness: 1, color: 0xffffff });
    mat.normalScale.set(1.1, 1.1);
    const u = this.floorU = { tRefl: { value: this.refl.texture }, uRM: { value: this.reflM }, uR: { value: 80 }, uT: U.t, uWake: { value: .35 }, tGreat: { value: circleTex('great', 2048) }, uNode: { value: D.principleOrder.map(k => PCOL[k].clone()) }, uNodeA: { value: 0 }, uPulse: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -99, 0)) } };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW;uniform sampler2D tRefl,tGreat;uniform mat4 uRM;uniform float uR,uT,uWake;uniform vec4 uPulse[4];uniform vec3 uNode[6];${NOISE}
        float gInlay,gWet;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 far2=texture2D(map,vMapUv*.23+.31).rgb;diffuseColor.rgb*=.55+far2*7.;
          float big=fbm2(vW.xz*.09);gWet=smoothstep(.38,.62,big+.12*vn2(vW.xz*.7));
          vec2 gu=vW.xz/uR;float gd=length(gu);
          gInlay=gd<1.?texture2D(tGreat,gu*.5+.5).a:0.;gInlay*=smoothstep(.12,.5,fbm2(vW.xz*.35+9.)+.12);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.5,gWet);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.37,.15),gInlay*.8);
          diffuseColor.rgb*=1.-.75*smoothstep(1.,1.12,gd);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.13,gWet*.88);roughnessFactor=mix(roughnessFactor,.32,gInlay);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=gInlay*.85;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,normalize(vNormal),gWet*.72));')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {float pulse=.5+.5*sin(gd*22.-uT*.9);float an=atan(gu.y,gu.x);
           totalEmissiveRadiance+=vec3(1.,.66,.26)*gInlay*(.10+.55*pow(pulse,6.))*uWake;
           for(int i=0;i<4;i++){float a=uT-uPulse[i].z;if(a<0.||a>4.)continue;float d=distance(vW.xz,uPulse[i].xy)-a*24.;float q=exp(-max(d,0.)*1.6)*exp(min(d,0.)*.22)*exp(-a*1.1)*uPulse[i].w;totalEmissiveRadiance+=vec3(1.,.70,.32)*gInlay*q*3.2;}
           for(int i=0;i<6;i++){float a=-1.5708+float(i)*1.0472;float nd=length(gu-vec2(cos(a),sin(a))*.6)*uR;totalEmissiveRadiance+=uNode[i]*exp(-abs(nd-7.5)*5.)*.8+uNode[i]*exp(-nd*.35)*.05;}
           totalEmissiveRadiance+=vec3(.8,.07,.10)*exp(-abs(gd-1.)*uR*.7)*(.5+.5*fbm2(vec2(an*20.,uT*.4)));}`)
        .replace('#include <opaque_fragment>', `
          vec4 rc=uRM*vec4(vW,1.);vec2 ru=rc.xy/rc.w;vec3 wn=inverseTransformDirection(normal,viewMatrix);
          float vd=length(cameraPosition-vW);vec3 vv=(cameraPosition-vW)/vd;ru+=wn.xz*.055*(1.-gWet*.45);
          float fr=.035+.965*pow(1.-max(dot(vv,normalize(mix(vec3(0,1,0),wn,.4))),0.),5.);
          float lod=mix(4.6,.9,gWet);vec3 rf=vec3(0.);
          rf+=textureLod(tRefl,ru,lod).rgb*.4;rf+=textureLod(tRefl,ru+vec2(0.,.006),lod).rgb*.2;rf+=textureLod(tRefl,ru-vec2(0.,.006),lod).rgb*.2;rf+=textureLod(tRefl,ru+vec2(.004,.012),lod+.7).rgb*.2;
          outgoingLight+=min(rf,vec3(14.))*fr*mix(.5,1.25,gWet)*(1.-smoothstep(1.02,1.2,gd));
          #include <opaque_fragment>`);
    };
    const g = new THREE.CircleGeometry(170, 96); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 11, p.getZ(i) / 11);
    this.floor = new THREE.Mesh(g, mat); this.floor.receiveShadow = true; this.scene.add(this.floor);
  }
  // 部屋に合わせて組み直す
  build(w) {
    const R = w.R * S; this.R = R; this.floorU.uR.value = R;
    this.root.traverse(o => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); }); this.root.clear(); this.floaters = []; this.spin = [];
    const mat = this.wallMat ||= new THREE.MeshStandardMaterial({ map: this.stone.map, normalMap: this.stone.normalMap, roughnessMap: this.stone.roughnessMap, color: 0xb9bfd6, roughness: .95, metalness: .05 });
    const add = (geos, cast) => { const g = worldUV(mergeGeometries(geos.map(x => { const y = x.index ? x.toNonIndexed() : x; y.deleteAttribute('uv'); y.deleteAttribute('normal'); return y; })), .11); const m = new THREE.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = true; this.root.add(m); return m; };
    // 縁の外に立つ巨石の輪
    let batch = [];
    for (let i = 0; i < 64; i++) {
      const a = i / 64 * TAU + rnd(-.04, .04), d = R * 1.09 + Math.pow(Math.random(), 1.4) * 62, ww = rnd(4, 11), h = rnd(9, 26) + (d - R) * rnd(.4, 1.15);
      for (const g of monolithGeo(ww, h, rnd(4, 10), i)) { g.rotateY(-a + rnd(-.25, .25)); g.rotateZ(rnd(-.035, .035)); g.translate(Math.cos(a) * d, -1, Math.sin(a) * d); batch.push(g); }
    }
    add(batch);
    // 折れた門
    batch = [];
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + Math.PI / 6, d = R * 1.045, set = [];
      for (const s of [-1, 1]) for (const g of monolithGeo(3, 15 + (i * 7 % 5), 3, i + s)) { g.translate(0, 0, s * 6.5); set.push(g); }
      if (i % 2) for (const g of monolithGeo(3.2, 15, 3, i)) { g.rotateX(Math.PI / 2); g.translate(0, 15.5, -7.5); set.push(g); }
      for (const g of set) { g.rotateY(-a); g.translate(Math.cos(a) * d, -.3, Math.sin(a) * d); batch.push(g); }
    }
    add(batch);
    // 宙に留まる石：古い紋が、まだ落ちることを許していない
    for (let i = 0; i < 26; i++) {
      const a = rnd(TAU), d = rnd(R * .55, R * 1.75), h = rnd(5, 17), m = add(monolithGeo(rnd(2.5, 6), h, rnd(2.5, 6), i * 3));
      m.geometry.translate(0, -h / 2, 0); m.position.set(Math.cos(a) * d, rnd(19, 62), Math.sin(a) * d); m.rotation.set(Math.PI + rnd(-.18, .18), rnd(TAU), rnd(-.14, .14));
      this.floaters.push({ m, y: m.position.y, p: rnd(TAU), s: rnd(.1, .3) });
    }
    // 墓標：誰かの紋の抜け殻（演算の岩と同じ場所・同じ太さ）
    this.graves = [];
    for (const k of w.rocks) this.addTomb(k.x * S, k.y * S, k.r * S, k.id);
    this.makeSpire(); this.makeRings(R); this.makeEdge(R); this.makeNodes(w, R); this.makeRelics(R); this.makeCandles(w, R);
  }
  crystalMat(color, power = 1) {
    return new THREE.ShaderMaterial({ uniforms: { uT: U.t, uC: { value: new THREE.Color(color) }, uP: { value: power }, uF: U.flash }, transparent: true, depthWrite: true,
      vertexShader: 'varying vec3 vN,vW,vL;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vL=position;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float uT,uP,uF;uniform vec3 uC;varying vec3 vN,vW,vL;${NOISE}
       void main(){vec3 v=normalize(cameraPosition-vW),n=normalize(vN);float f=pow(1.-abs(dot(v,n)),2.4);
        vec3 rv=refract(-v,n,.72);vec3 q=vL*.35+rv*2.2;float vein=pow(ridge3(q*1.3+vec3(0.,uT*.05,0.)),5.);float deep=fbm3(q*2.+uT*.04);
        vec3 r=reflect(-v,n);float sp=pow(max(dot(r,normalize(vec3(-.55,.62,-.42))),0.),50.);
        vec3 c=uC*(.05+deep*.22+vein*1.5*(.7+.3*sin(uT*.7+vL.y*.2)))+mix(uC,vec3(1.),.55)*f*.75+vec3(1.)*sp*1.6+uF*uC*.5;
        gl_FragColor=vec4(c*uP,clamp(.62+f*.4+vein*.3,0.,1.));}` });
  }
  hexCrystal(r, h, tip = .3, sides = 6) {
    const pts = [[0, 0], [r * .72, h * .05], [r, h * .25], [r * .93, h * (1 - tip)], [0, h]].map(p => new THREE.Vector2(p[0], p[1]));
    const g = new THREE.LatheGeometry(pts, sides).toNonIndexed(); g.computeVertexNormals(); return g;
  }
  makeSpire() {
    const g = this.spire = new THREE.Group(), m = this.crystalMat('#6f9dff', 1.15); g.position.y = 13;
    const main = new THREE.Mesh(this.hexCrystal(5.4, 62, .42), m); g.add(main);
    const low = new THREE.Mesh(this.hexCrystal(5.2, 9, .95), m); low.rotation.x = Math.PI; low.position.y = 2.6; g.add(low);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, c = new THREE.Mesh(this.hexCrystal(rnd(.8, 2), rnd(12, 32), .4), m); c.position.set(Math.cos(a) * 5, rnd(1, 9), Math.sin(a) * 5); c.rotation.set(Math.sin(a) * .22, a, -Math.cos(a) * .22); g.add(c); }
    // 空へ抜ける一本の光
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.35, 1.4, 190, 20, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: U.t },
      vertexShader: 'varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: `uniform float uT;varying vec2 vU;varying vec3 vN,vV;${NOISE}void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),1.6);float n=.6+.5*vn2(vec2(vU.x*8.,vU.y*30.-uT*4.));gl_FragColor=vec4(mix(vec3(.3,.5,1.),vec3(1.),f*f)*f*n*(1.-vU.y*.7)*1.5,1.);}` }));
    beam.position.y = 150; g.add(beam);
    this.shards = [];
    for (let i = 0; i < 34; i++) { const s = new THREE.Mesh(this.hexCrystal(rnd(.12, .5), rnd(.6, 2.6), .45, 5), m); g.add(s); this.shards.push({ m: s, a: rnd(TAU), r: rnd(8, 17), y: rnd(-4, 34), v: rnd(.03, .12), t: rnd(TAU) }); }
    this.root.add(g);
  }
  makeRings(R) {
    this.skyRings = [];
    const gold = this.goldMat ||= new THREE.MeshStandardMaterial({ color: 0xc59a4a, metalness: 1, roughness: .28, emissive: 0x7a5218, emissiveIntensity: .55 });
    for (const [r, y, tx, tz, v] of [[46, 92, .10, .05, .02], [66, 104, -.07, .09, -.014], [94, 118, .05, -.06, .009]]) {
      const g = new THREE.Group(); g.position.y = y; g.rotation.set(tx, 0, tz);
      const inner = new THREE.Group(); g.add(inner);
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, .32, 8, 160), gold); t.rotation.x = Math.PI / 2; inner.add(t);
      const c = makeCircle('great', '#ffc46a', { reveal: 1, alpha: .17, gain: 1.2, size: 2048 }); c.scale.setScalar(r); c.rotation.x = Math.PI / 2; inner.add(c);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, o = new THREE.Mesh(new THREE.OctahedronGeometry(1.4), gold); o.scale.y = 2.3; o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); inner.add(o); }
      this.root.add(g); this.skyRings.push({ g: inner, v, c });
    }
  }
  makeEdge(R) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 26, 128, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: U.t },
      vertexShader: 'varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float uT;varying vec2 vU;varying vec3 vW;${NOISE}void main(){float y=vU.y;float n=fbm2(vec2(vU.x*90.,y*5.-uT*.35));float s=pow(n,2.2)*exp(-y*3.6)*1.5;float near=smoothstep(26.,3.,distance(cameraPosition,vW));
       float lat=smoothstep(.93,1.,sin(vU.x*500.+n*3.)*.5+.5)*near;gl_FragColor=vec4(vec3(.62,.05,.09)*(s*.55+near*s*1.8+lat*.35*exp(-y*3.)),1.);}` }));
    m.position.y = 13; this.root.add(m);
  }
  makeNodes(w, R) {
    this.nodes = [];
    for (const n of w.nodes) {
      const c = makeCircle(n.k, PCOL[n.k], { reveal: 1, alpha: .45, gain: 1.1 }); c.rotation.x = -Math.PI / 2; c.position.set(n.x * S, .035, n.y * S); c.scale.setScalar(7.3); this.root.add(c);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(7.3, 7.3, 16, 48, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: U.t, uC: { value: PCOL[n.k] } },
        vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform float uT;uniform vec3 uC;varying vec2 vU;${NOISE}void main(){float n=vn2(vec2(vU.x*44.,vU.y*3.-uT*.5));gl_FragColor=vec4(uC*pow(n,4.)*exp(-vU.y*4.5)*.55,1.);}` }));
      col.position.set(n.x * S, 8, n.y * S); this.root.add(col); this.nodes.push({ k: n.k, x: n.x * S, z: n.y * S, c });
    }
  }
  // 六振りの巨剣：六つの原理を最初に編んだ者たちの得物。節点の向こう、縁の外に突き立っている
  makeRelics(R) {
    this.relics = []; const shape = { motion: 'spear', bind: 'blade', divide: 'katana', convert: 'scythe', grow: 'axe', phase: 'blade' }, M = this.relicMat ||= {};
    for (const n of this.nodes) { const k = n.k, m = new THREE.Mesh(matterGeo(shape[k]), M[k] ||= matterMat(k)), a = Math.atan2(n.z, n.x), L = { scythe: 30, axe: 27, spear: 38 }[shape[k]] || 34, d = R * 1.10, u = m.material.userData.u;
      m.userData.keep = true; m.scale.setScalar(L); m.position.set(Math.cos(a) * d, L * .5 - (shape[k] === 'scythe' || shape[k] === 'axe' ? 2 : L * .16), Math.sin(a) * d); const heavy = shape[k] === 'scythe' || shape[k] === 'axe';
      // 刃は下へ。鎌と斧は柄を突き、刃を高く掲げる
      m.quaternion.setFromUnitVectors(V(0, 0, 1), V(Math.cos(a) * rnd(-.10, .22) + rnd(-.05, .05), heavy ? 1 : -1, Math.sin(a) * rnd(-.10, .22)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -a + Math.PI / 2)); u.uGlow.value = .55; u.uForm.value = 1; m.castShadow = false; this.root.add(m); this.relics.push({ m, k, u, g: 0 }); }
  }
  // 宙に留まる灯：燭台のない蝋燭。爆風で炎が倒れ、近ければ消え、やがて誰にも触れられずに点く
  makeCandles(w, R) {
    const n = this.q.particles > 10000 ? 260 : 130, g = new THREE.LatheGeometry([[0, 0], [.055, 0], [.062, .02], [.058, .30], [.066, .315], [.050, .33], [.020, .318], [0, .318]].map(p => new THREE.Vector2(...p)), 12), pos = new Float32Array(n * 4), D_ = new THREE.Object3D();
    const wax = this.waxMat ||= new THREE.MeshStandardMaterial({ color: 0xcdbb98, roughness: .55, emissive: 0xff8a34, emissiveIntensity: .10 }), im = this.candles = new THREE.InstancedMesh(g, wax, n); im.frustumCulled = false; let i = 0, guard = 0;
    while (i < n && guard++ < 5000) { const clump = rnd() < .75, a = rnd(TAU), d = Math.sqrt(rnd(.04, 1.05)) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, m = clump ? 3 + rnd(6) | 0 : 1, y = rnd(3.6, 12) + (d > R * .8 ? rnd(6) : 0); if (w.rocks.some(k => Math.hypot(k.x * S - x, k.y * S - z) < k.r * S + 1)) continue;
      for (let j = 0; j < m && i < n; j++, i++) { const s = rnd(.8, 1.7), px = x + rnd(-1.6, 1.6), pz = z + rnd(-1.6, 1.6), py = y + rnd(-1.1, 1.1); D_.position.set(px, py, pz); D_.scale.set(s, s * rnd(.7, 1.9), s); D_.rotation.y = rnd(TAU); D_.updateMatrix(); im.setMatrixAt(i, D_.matrix); pos.set([px, py + .33 * D_.scale.y, pz, rnd(100)], i * 4); } }
    im.count = i; this.root.add(im);
    const q = new THREE.PlaneGeometry(1, 1), f = new THREE.InstancedBufferGeometry(); f.index = q.index; f.setAttribute('position', q.attributes.position); f.setAttribute('p', new THREE.InstancedBufferAttribute(pos, 4)); f.instanceCount = i; this.blasts ||= Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -99)); this.blastS ||= [0, 0, 0, 0];
    this.flames = new THREE.Mesh(f, this.flameMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: U.t, uB: { value: this.blasts }, uS: { value: this.blastS } },
      vertexShader: `attribute vec4 p;uniform float uT,uS[4];uniform vec4 uB[4];varying vec2 vU;varying float vL,vSeed;${NOISE}void main(){vU=position.xy;vSeed=p.w;vec3 lean=vec3(sin(uT*1.1+p.w)*.05,0.,cos(uT*.9+p.w)*.05);vL=1.;
       for(int i=0;i<4;i++){float a=uT-uB[i].w;if(a<0.||a>14.)continue;vec3 d=p.xyz-uB[i].xyz;float l=length(d);float arr=a-l/26.;float s=uS[i]*exp(-l*.09);if(arr>0.){lean+=normalize(d)*s*2.2*exp(-arr*3.)*cos(arr*11.);float out_=step(.42,s);vL*=1.-out_*(1.-smoothstep(3.+fract(p.w)*7.,3.6+fract(p.w)*7.,arr));}}
       vec4 m=viewMatrix*vec4(p.xyz,1.);float h=position.y+.42;vec3 up=(viewMatrix*vec4(normalize(vec3(0.,1.,0.)+lean),0.)).xyz;m.xyz+=vec3(position.x*.34,0.,0.)+up*h*.44;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 vU;varying float vL,vSeed;uniform float uT;${NOISE}void main(){vec2 u=vU;float n=vn2(vec2(u.x*5.+vSeed,u.y*4.-uT*4.));float fl=.86+.14*sin(uT*13.+vSeed*7.)*vn2(vec2(uT*3.,vSeed));float y=(u.y+.34)/.62;float w=.17*pow(clamp(y+.10,0.,1.),.45)*pow(clamp(1.-y,0.,1.),.75)*(1.+(n-.5)*.5);float b=smoothstep(w,w*.25,abs(u.x+(n-.5)*.06*y))*step(0.,y+.1)*step(y,1.);
       vec3 c=mix(vec3(.25,.42,1.)*.7,vec3(1.,.62,.20),smoothstep(-.02,.22,y));c=mix(c,vec3(1.,.93,.72),smoothstep(.15,.4,y)*smoothstep(w,0.,abs(u.x)));float halo=pow(max(0.,1.-length(u-vec2(0.,-.12))*2.),3.);gl_FragColor=vec4((c*b*3.4+vec3(1.,.50,.16)*halo*.42)*fl*vL,1.);}` })); this.flames.frustumCulled = false; this.flames.renderOrder = 5; this.root.add(this.flames);
  }
  // 爆風：灯が倒れて消え、床の金の象嵌に波紋が走る
  blast(p, s) { const i = this.bi = ((this.bi ?? -1) + 1) % 4; if (this.blasts) { this.blasts[i].set(p.x, p.y, p.z, U.t.value); this.blastS[i] = s; } this.floorU.uPulse.value[i].set(p.x, p.z, U.t.value, Math.min(1.6, s)); }
  // その原理が深く編まれるほど、遠くの巨剣が応える
  answer(k, v) { const q = (this.relics || []).find(x => x.k === k); if (q) q.g = Math.max(q.g, v); }
  // 墓標は、倒した相手の色を残して増えていく
  addTomb(x, z, r, seed = 0, color = null) {
    const g = new THREE.Group(), n = color ? 5 : 8, geos = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rnd(.5), rr = i ? r * rnd(.35, .75) : 0, h = (i ? rnd(1.1, 2.1) : 2.7) * r, c = this.hexCrystal(r * (i ? rnd(.25, .42) : .55), h, rnd(.12, .35));
      c.rotateZ(i ? -Math.cos(a) * rnd(.08, .3) : rnd(-.06, .06)); c.rotateX(i ? Math.sin(a) * rnd(.08, .3) : 0); c.translate(Math.cos(a) * rr, -.15 * r, Math.sin(a) * rr); geos.push(c);
    }
    geos.forEach(q => { q.deleteAttribute('uv'); q.deleteAttribute('normal'); });
    const geo = worldUV(mergeGeometries(geos), .22);
    let m = this.wallMat;
    if (color) m = this.crystalMat(color, .75);
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); g.position.set(x, 0, z); this.root.add(g);
    if (color) this.graves.push({ g, t: 0, m });
    return g;
  }
  reflect(camera, hide) {
    const c = this.reflCam, R = this.renderer, p = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    c.position.set(p.x, -p.y, p.z); c.up.set(up.x, -up.y, up.z);
    c.lookAt(p.x + f.x, -(p.y + f.y), p.z + f.z); c.near = camera.near; c.far = camera.far; c.projectionMatrix.copy(camera.projectionMatrix); c.updateMatrixWorld();
    this.reflM.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // 床より下を切り取る
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), .02).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), m = c.projectionMatrix, e = m.elements;
    const qv = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(qv)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    c.projectionMatrixInverse.copy(m).invert();
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); this.floor.visible = false;
    const sh = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false;
    R.setRenderTarget(this.refl); R.clear(); R.render(this.scene, c); R.setRenderTarget(null);
    R.shadowMap.autoUpdate = sh; hide.forEach((o, i) => { o.visible = vis[i]; }); this.floor.visible = true;
  }
  update(dt, cam, t) {
    this.sky.position.copy(cam.position);
    const k = 4; this.moon.target.position.set(Math.round(cam.position.x / k) * k, 0, Math.round(cam.position.z / k) * k); this.moon.position.copy(this.moon.target.position).addScaledVector(this.moonDir, 85);
    this.hemi.intensity = .55 + U.flash.value * 2.4;
    for (const f of this.floaters || []) { f.m.position.y = f.y + Math.sin(t * f.s + f.p) * 1.1; f.m.rotation.y += dt * f.s * .05; }
    for (const s of this.shards || []) { s.a += s.v * dt; s.m.position.set(Math.cos(s.a) * s.r, s.y + Math.sin(t * .4 + s.t) * .8, Math.sin(s.a) * s.r); s.m.rotation.set(s.t + t * .15, t * .2, 0); }
    for (const r of this.skyRings || []) r.g.rotation.y += r.v * dt;
    for (const q of this.relics || []) { q.g = Math.max(0, q.g - dt * .5); q.u.uGlow.value = .55 + q.g * 4; }
    for (const n of this.nodes || []) n.c.rotation.z += dt * .06;
    for (const g of this.graves || []) if (g.t < 1) { g.t = Math.min(1, g.t + dt * .55); const e = 1 - Math.pow(1 - g.t, 3); g.g.scale.set(.4 + .6 * e, Math.max(.01, e), .4 + .6 * e); g.m.uniforms.uP.value = .75 + (1 - e) * 4; }
  }
}
