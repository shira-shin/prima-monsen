// 重さの加減：画質の段階、起動時の力試し、遊んでいる間の自動調整（Governor は画面を持たないので、そのまま検査できる）
// px 描く画素の上限 / every 水面の反射と影を何コマに一度描き直すか / fog 霧を何歩で積むか / lights 同時に灯る術の光
export const QUAL = {
  low: { tex: 512, shadow: 1024, refl: 384, msaa: 0, particles: 6000, fx: .45, bloom: .42, dpr: 1, px: .92e6, lights: 4, every: 2, fog: 4 },
  mid: { tex: 1024, shadow: 1536, refl: 768, msaa: 2, particles: 14000, fx: .8, bloom: .46, dpr: 1.5, px: 2.1e6, lights: 7, every: 1, fog: 6 },
  high: { tex: 2048, shadow: 2048, refl: 1280, msaa: 4, particles: 22000, fx: 1, bloom: .48, dpr: 1.5, px: 9e6, lights: 10, every: 1, fog: 9 }
};
export const TIERS = ['low', 'mid', 'high'];
// 遊んでいる間に下げていく段。s は縦横の解像度の倍率
export const LEAN = [{ s: 1, every: 1, fog: 9 }, { s: .86, every: 1, fog: 6 }, { s: .74, every: 2, fog: 5 }, { s: .62, every: 2, fog: 4 }, { s: .52, every: 3, fog: 3 }];
// 画面の拡大率（ノートPCでは 1.25〜1.5 が多い）に関わらず、画素の上限を守る
export const ratio = (q, lean, w, h, dpr) => Math.min(dpr || 1, q.dpr, Math.sqrt(q.px / Math.max(1, w * h))) * lean.s;

const SLOW = 21, FINE = 17.8, SPAN = 1200;
// コマの間隔（ミリ秒）を食べて、段を決める。重ければ下げ、長く余っていれば一段だけ戻してみる
export class Governor {
  constructor() { this.lv = 0; this.wait = 8; this.locked = false; this.start = 0; this.good = 0; this.skip = 1; this.trial = 0; this.clear(); }
  clear() { this.buf = []; this.sum = 0; }
  set(lv) { this.lv = lv; this.skip = 1; this.good = 0; this.clear(); return true; }
  // 段が変わったら true
  feed(ms) {
    if (!(ms > 0) || ms > 250) { this.clear(); return false; } // 隠れていた・読み込みで止まった間は数えない
    this.buf.push(ms); this.sum += ms; if (this.sum < SPAN) return false;
    const a = this.buf.sort((x, y) => x - y), n = Math.max(1, Math.floor(a.length * .95)); let s = 0; for (let i = 0; i < n; i++) s += a[i]; const m = s / n; this.clear();
    if (this.skip > 0) { this.skip--; return false; } this.ms = m; if (this.locked) return false;
    const max = LEAN.length - 1;
    if (m > SLOW) {
      if (this.trial) { this.trial = 0; this.wait = Math.min(64, this.wait * 2); return this.set(this.lv + 1); } // 戻してみたら重かった：次に試すまでを倍に延ばす
      if (!this.start) this.start = m;
      if (this.lv < max) return this.set(Math.min(max, this.lv + (m > 40 ? 2 : 1)));
      if (m > this.start * .9) { this.locked = true; return this.set(0); } // 下げても変わらない（省電力で30コマに固定、など）：見た目を戻して、触らない
      return false;
    }
    if (this.trial && --this.trial === 0) { this.start = 0; this.wait = 8; }
    if (m < FINE && this.lv > 0 && !this.trial && ++this.good >= this.wait) { this.trial = 4; return this.set(this.lv - 1); }
    return false;
  }
}
// 起動時の力試し：霧に似た計算を小さな面に描き、いちばん速かった時間で段階を選ぶ。GPU は寝起きが遅いので、0.25秒ほど続けて目を覚まさせる
export function bench(THREE, renderer, noise) {
  const rt = new THREE.WebGLRenderTarget(512, 512), sc = new THREE.Scene(), cam = new THREE.Camera(), geo = new THREE.PlaneGeometry(2, 2), px = new Uint8Array(4);
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;uniform float k;${noise}void main(){float s=0.;for(int i=0;i<24;i++)s+=fbm2(v*9.+float(i)*.7+k);gl_FragColor=vec4(s/24.);}` });
  sc.add(new THREE.Mesh(geo, mat)); let best = 1e9; const t0 = performance.now();
  for (let i = 0; i < 3 || (i < 80 && performance.now() - t0 < 250); i++) { mat.uniforms.k.value = i; const t = performance.now(); renderer.setRenderTarget(rt); for (let j = 0; j < 4; j++) renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); if (i) best = Math.min(best, performance.now() - t); }
  renderer.setRenderTarget(null); rt.dispose(); geo.dispose(); mat.dispose(); return best;
}
