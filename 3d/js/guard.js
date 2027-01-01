// 完全障壁：鋼と光、両方の質を持つ殻。何も通さないが、魔力を激しく食い、尽きれば砕ける
// 張った一瞬だけ、触れた弾の紋を書き換えて撃ち返す（画面も音も持たない。scripts/smoke3d.mjs が検証する）
export const GUARD = { drain: 15, parry: .24, per: .62, slow: .42, cool: 2.8, r: 42, gain: 7, min: 8, back: 1.35 };
const hyp = Math.hypot;
export class Guard {
  constructor() { this.reset(); }
  reset() { this.on = false; this.t = 0; this.cool = 0; this.held = false; }
  // 受けた衝撃を魔力で払う。払いきれなければ砕ける
  pay(me, v) { me.mp -= v; if (me.mp > 0) return false; me.mp = 0; return true; }
  shatter(me, out) { this.on = false; this.cool = GUARD.cool; out.push({ k: 'break', x: me.x, y: me.y }); }
  step(w, me, hold, dt, SIM) {
    const out = [], fresh = hold && !this.held; this.held = hold; this.cool = Math.max(0, this.cool - dt);
    if (!this.on) { if (fresh && me.alive && !me.casting && this.cool <= 0) { if (me.mp < GUARD.min) out.push({ k: 'dry' }); else { this.on = true; this.t = 0; out.push({ k: 'raise', x: me.x, y: me.y }); } } if (!this.on) return out; }
    if (!hold || !me.alive) { this.on = false; if (me.alive) out.push({ k: 'lower', x: me.x, y: me.y }); return out; }
    this.t += dt; if (this.pay(me, GUARD.drain * dt)) { this.shatter(me, out); return out; }
    for (const s of w.spells) {
      if (s.done || s.owner === me.id || s.kind !== 'proj' && s.kind !== 'lob' || s.state !== 'fly') continue; const dx = s.x - me.x, dy = s.y - me.y, d = hyp(dx, dy) || 1, sp = hyp(s.vx, s.vy);
      if (d - s.size > GUARD.r + (s.kind === 'lob' ? 0 : sp * dt)) continue; if (s.kind === 'lob' && s.t / s.dur < .8) continue; const e = { x: me.x + dx / d * GUARD.r, y: me.y + dy / d * GUARD.r, vx: s.vx, vy: s.vy, col: s.col, a: s.look.a, matter: s.matter };
      if (this.t <= GUARD.parry && s.kind === 'proj') {
        // 弾き返し：紋を自分のものに書き換え、放った者へ返す
        const o = SIM.unitById(w, s.owner), tx = o && o.alive ? o.x : s.x + dx * 9, ty = o && o.alive ? o.y : s.y + dy * 9, a = Math.atan2(ty - s.y, tx - s.x), v = Math.max(620, sp * 1.25);
        Object.assign(s, { owner: me.id, cast: 'back' + w.nextId++, vx: Math.cos(a) * v, vy: Math.sin(a) * v, speed: v, dmg: s.dmg * GUARD.back, hit: [], passed: [], homing: false, returns: false, back: false, tgt: null, traveled: 0, stopAt: Infinity, tx, ty, linked: false }); me.mp = Math.min(SIM.maxMp(me), me.mp + GUARD.gain); out.push({ k: 'parry', ...e, ax: Math.cos(a), ay: Math.sin(a) });
      } else { s.done = true; out.push({ k: 'block', ...e }); if (this.pay(me, s.dmg * SIM.touchPower(s.st) * GUARD.per)) { this.shatter(me, out); return out; } }
    }
    return out;
  }
  // 光線・刃・落雷など、弾でないものを受けた時
  take(me, dmg, e = {}) { const out = [{ k: 'block', x: me.x, y: me.y, ...e }]; if (this.pay(me, dmg * GUARD.per)) this.shatter(me, out); return out; }
}
// 呼び返し：床に刺さった自分の得物を、もう一度弾にする
export function reforge(w, src, from, to, k = .75) {
  const a = Math.atan2(to.y - from.y, to.x - from.x), v = Math.max(760, src.speed || 0), id = w.nextId++;
  const s = { ...src, id, cast: 'call' + id, x: from.x, y: from.y, sx: from.x, sy: from.y, tx: to.x, ty: to.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, speed: v, dmg: src.dmg * k, state: 'fly', kind: 'proj', done: false, hit: [], passed: [], advanced: false, homing: false, returns: false, back: false, tgt: null, traveled: 0, age: .2, t: 0, wait: 0, fuseT: 0, linked: false, stopAt: Infinity, range: 1200 };
  w.spells.push(s); return s;
}
