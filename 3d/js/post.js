// 仕上げ：光が霧に滲む（各光源の散乱を解析的に積分）、床を這う靄、衝撃波の歪み、にじみ、色
import { THREE, U, NOISE, V } from './common.js';
import { UnrealBloomPass } from '../vendor/jsm/UnrealBloomPass.js';
import { FullScreenQuad } from '../vendor/jsm/Pass.js';
const VS = 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(renderer, scene, camera, fx, q) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.fx = fx;
    const o = { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) };
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.c = this.b.clone();
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), q.bloom, .72, .82); this.bloom.renderToScreen = false;
    const v4 = n => Array.from({ length: n }, () => new THREE.Vector4());
    this.u1 = { tS: { value: this.a.texture }, tD: { value: this.a.depthTexture }, uIPV: { value: new THREE.Matrix4() }, uCam: { value: V() }, uLP: { value: fx.lp }, uLC: { value: fx.lc }, uT: U.t, uF: U.flash, uSh: { value: v4(4) }, uAsp: { value: 1 }, uMist: { value: 1 }, uN: { value: q.fog } };
    const NL = fx.lp.length;
    this.q1 = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, uniforms: this.u1, depthTest: false, depthWrite: false, fragmentShader: `uniform sampler2D tS,tD;uniform mat4 uIPV;uniform vec3 uCam,uLP[${NL}],uLC[${NL}];uniform int uN;uniform float uT,uF,uAsp,uMist;uniform vec4 uSh[4];varying vec2 vU;${NOISE}
     void main(){vec2 uv=vU;for(int i=0;i<4;i++){vec2 d=(vU-uSh[i].xy)*vec2(uAsp,1.);float l=length(d);float r=uSh[i].z;if(uSh[i].w!=0.)uv-=normalize(d+1e-5)/vec2(uAsp,1.)*uSh[i].w*exp(-((l-r)*(l-r))/((.03+r*.16)*(.03+r*.16)));}
      uv=clamp(uv,.001,.999);vec3 c=texture2D(tS,uv).rgb;c=min(max(c,0.),vec3(60.));float dp=texture2D(tD,uv).r;
      vec4 w=uIPV*vec4(uv*2.-1.,dp*2.-1.,1.);vec3 rd=w.xyz/w.w-uCam;float dist=min(length(rd),240.);rd=normalize(rd);
      vec3 sc=vec3(0.);for(int i=0;i<${NL};i++){vec3 L=uLP[i]-uCam;float b=dot(L,rd),h=sqrt(max(dot(L,L)-b*b,0.)+.25);sc+=uLC[i]*(atan((dist-b)/h)+atan(b/h))/h;}
      sc*=.00056;sc/=1.+max(max(sc.r,sc.g),sc.b)*1.1;
      float j=h21(gl_FragCoord.xy+fract(uT)*91.),ac=0.;float mx=min(dist,46.);float fn=float(uN);for(int i=0;i<9;i++){if(i>=uN)break;float t=pow((float(i)+j)/fn,1.6)*mx;vec3 p=uCam+rd*t;float dn=exp(-max(p.y,0.)*1.25)*smoothstep(.36,.78,fbm2(p.xz*.16+vec2(uT*.05,uT*.03))+.12*vn2(p.xz*.9-uT*.2));ac+=dn*mx*.0675/fn;}
      float m=(1.-exp(-ac*1.5))*uMist;c=mix(c,vec3(.050,.062,.105)*(1.+uF*7.)+sc*2.6,m*.72);c+=sc;
      gl_FragColor=vec4(c,1.);}` }));
    // uAd：眩しい所だけ瞳を絞る。至近で術が重なっても、白く潰れず色と輪郭が残る
    this.u2 = { tG: { value: this.bloom.renderTargetsVertical[4].texture }, tH: { value: this.bloom.renderTargetsVertical[3].texture }, uAd: { value: 1 }, tS: { value: null }, uT: U.t, uW: { value: 0 }, uHurt: { value: 0 }, uLow: { value: 0 }, uDead: { value: 0 }, uZoom: { value: 0 }, uFade: { value: 1 }, uAsp: this.u1.uAsp, uVeil: { value: 0 }, uHush: { value: 0 }, uTint: { value: new THREE.Color() } };
    this.q2 = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, uniforms: this.u2, depthTest: false, depthWrite: false, fragmentShader: `uniform sampler2D tS,tG,tH;uniform float uAd,uT,uW,uHurt,uLow,uDead,uZoom,uFade,uAsp,uVeil,uHush;uniform vec3 uTint;varying vec2 vU;${NOISE}
     vec3 aces(vec3 v){v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
     void main(){vec2 q=vU-.5;float r=dot(q,q);vec3 c=vec3(0.);float ca=.0016+r*.006+uHurt*.008;
      if(uZoom>.004){for(int i=0;i<8;i++){float k=1.-uZoom*.11*(float(i)+h21(gl_FragCoord.xy))/8.*smoothstep(.02,.35,r);vec2 p=q*k+.5;c+=vec3(texture2D(tS,p+q*ca).r,texture2D(tS,p).g,texture2D(tS,p-q*ca).b);}c/=8.;}
      else c=vec3(texture2D(tS,vU+q*ca).r,texture2D(tS,vU).g,texture2D(tS,vU-q*ca).b);
      vec3 gl=texture2D(tG,vU).rgb*.65+texture2D(tH,vU).rgb*.35;float gm=max(max(gl.r,gl.g),gl.b);c=mix(c,max(c-gl*.55,c*.3),uAd*smoothstep(.1,.6,gm));c/=1.+uAd*2.6*max(gm-.12,0.);
      c*=1.18;c+=uTint*uVeil*smoothstep(.10,.42,r)*(.5+.6*fbm2(vU*vec2(uAsp,1.)*5.+vec2(0.,-uT*.8)));
      // 術が起こる間、世界のほうが暗くなって息をひそめる
      c*=1.-uHush*(.16+.55*smoothstep(.03,.40,r));c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),uHush*.35*smoothstep(.05,.4,r)*(1.-smoothstep(.2,.9,max(c.r,max(c.g,c.b)))));
      c=aces(c);float l=dot(c,vec3(.3,.59,.11));c=mix(c,vec3(l)*vec3(.82,.88,1.),uDead*.85);c=mix(c,c*c*(3.-2.*c),.28);
      vec2 a=vU*vec2(uAsp,1.);float vein=pow(ridge3(vec3(a*4.,1.)),6.)*2.4;float ed=smoothstep(.12,.46,r);float beat=.75+.25*sin(uT*6.);
      c=mix(c,vec3(.24,.008,.018),clamp((uLow*beat*(ed*.62+vein*ed*.9))+uHurt*ed*.75,0.,.93));
      c*=1.-smoothstep(.16,.78,r)*.75;c=mix(c,vec3(1.),uW);c=pow(c,vec3(1./2.2));c+=(h21(gl_FragCoord.xy+fract(uT)*77.)-.5)*.028;gl_FragColor=vec4(c*uFade,1.);}` }));
  }
  size(w, h) { this.a.setSize(w, h); this.b.setSize(w, h); this.c.setSize(w, h); this.bloom.setSize(w, h); this.u1.uAsp.value = w / h; }
  render(dt) {
    const { r, camera: c, u1, fx } = this;
    r.setRenderTarget(this.a); r.clear(); r.render(this.scene, c);
    u1.uIPV.value.copy(c.matrixWorld).multiply(c.projectionMatrixInverse); u1.uCam.value.setFromMatrixPosition(c.matrixWorld);
    for (let i = 0; i < 4; i++) { const s = fx.shocks[i], v = u1.uSh.value[i]; if (!s) { v.set(0, 0, 0, 0); continue; } const d = s.p.distanceTo(c.position), p = s.p.clone().project(c); if (p.z > 1) { v.set(0, 0, 0, 0); continue; } v.set(p.x * .5 + .5, p.y * .5 + .5, Math.min(1.6, s.r * s.t / Math.max(d, 1) / (2 * Math.tan(c.fov * Math.PI / 360))), s.s * (1 - s.t) ** 2 * Math.min(1, 9 / Math.max(d, 3))); }
    r.setRenderTarget(this.b); this.q1.render(r);
    this.bloom.render(r, this.c, this.b, dt, false);
    this.u2.tS.value = this.b.texture; r.setRenderTarget(null); this.q2.render(r);
  }
}
