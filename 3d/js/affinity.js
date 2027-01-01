// 質の相性。光（エネルギー）と鋼（固体）の三すくみを、3D版の戦いに通す（画面も音も持たない。scripts/smoke3d.mjs が検証する）
//   光 → 鋼の結界：熱は鋼を伝って抜ける。結界は残り、奥の相手に弱まった光が届く（貫く）
//   鋼 → 光の結界：質量は光の殻を引き裂く。結界が大きく削れる（剥がす）
//   同じ質どうし ：噛み合って、止まる
// 設置した壁は岩と同じ遮蔽物なので貫けない。ただし、削れ方には同じ相性が出る。
// sim.js は書き換えず、演算の一歩の前（弾）と後（光線）に手を添える
export const AFF = { strip: 2.6, graze: .4, keep: .62, rayStop: 1.5 };
export const relation = (attack, guard) => attack === guard ? 'stop' : attack === 'energy' ? 'pierce' : 'strip';
const hyp = Math.hypot;
export function tuneAffinity(D) { Object.assign(D.craft.clash, { solidOnEnergy: AFF.strip, energyOnSolid: AFF.graze, rayOnSolid: AFF.graze, rayOnEnergy: AFF.rayStop }); }

export class Affinity {
  constructor(D, SIM) { this.D = D; this.SIM = SIM; this.hp = new Map(); }
  // 鋼の結界へ入る光の弾：止められる前に、殻を抜けたことにする
  before(w, dt) {
    const { SIM, D } = this, C = D.craft; this.hp.clear();
    for (const z of w.zones) {
      if (!z.barrier || z.dead || z.matter !== 'solid') continue; this.hp.set(z.id, z.hp);
      for (const s of w.spells) {
        if (s.done || s.kind !== 'proj' || s.state !== 'fly' || s.matter !== 'energy' || s.owner === z.owner || s.passed.includes(z.id) || s.veil > z.bindLv) continue;
        const dx = s.x - z.x, dy = s.y - z.y, d = hyp(dx, dy) || 1; if (d > z.zr + (hyp(s.vx, s.vy) + 60) * dt) continue;
        s.passed.push(z.id); const hit = s.dmg * SIM.touchPower(s.st) * (1 + C.structPer * SIM.echo(s.st.p.divide)) * AFF.graze;
        w.events.push({ type: 'pierce', gate: z.id, x: z.x + dx / d * z.zr, y: z.y + dy / d * z.zr, col: s.col, col2: z.col, vx: s.vx, vy: s.vy, owner: s.owner, foe: z.owner });
        s.dmg *= AFF.keep; SIM.hurtZone(w, z, hit);
      }
    }
  }
  // 光線は一瞬で伸びるので、止まった所を後から読み、続きを奥へ通す
  after(w) {
    const { SIM, D } = this, C = D.craft, ev = w.events; let n = 0;
    for (let i = 0; i < ev.length; i++) {
      const b = ev[i]; if (b.type !== 'beam' || b.gated) continue; const k = ev.findIndex((e, j) => j < i && e.type === 'absorb' && e.kind === 'bulwark' && hyp(e.x - b.x2, e.y - b.y2) < 1); if (k < 0) continue;
      const u = SIM.unitById(w, b.id), z = w.zones.find(q => q.matter === 'solid' && q.barrier && q.owner !== b.id && Math.abs(hyp(q.x - b.x2, q.y - b.y2) - q.zr) < 2 + b.w || q.matter === 'solid' && q.barrier && q.owner !== b.id && hyp(q.x - b.x1, q.y - b.y1) < q.zr && hyp(b.x1 - b.x2, b.y1 - b.y2) < 1); if (!u || !z) continue;
      const took = Math.max(0, (this.hp.get(z.id) ?? z.max) - z.hp); if (took <= 0) continue; this.hp.set(z.id, z.hp);
      const divs = Math.max(0, ...(u.spells || []).filter(Boolean).flatMap(r => r.stages).filter(s => s.vessel === 'ray').map(s => s.p.divide || 0)), pow = took / (AFF.graze * C.ray.structMul * (1 + C.structPer * SIM.echo(divs))) * AFF.keep;
      const len0 = hyp(b.x2 - b.x1, b.y2 - b.y1), aim = len0 > 1 ? Math.atan2(b.y2 - b.y1, b.x2 - b.x1) : u.aim, dx = Math.cos(aim), dy = Math.sin(aim); let far = C.vessels.ray.range * .8;
      const cut = (cx, cy, r) => { const fx = cx - b.x2, fy = cy - b.y2, t = fx * dx + fy * dy, off = hyp(fx - dx * t, fy - dy * t); if (t > 0 && off < r) far = Math.min(far, Math.max(0, t - Math.sqrt(r * r - off * off))); };
      for (const q of w.rocks) cut(q.x, q.y, q.r * .9); for (const g of w.wards) if (g.hp > 0) for (let j = 0; j <= 8; j++) cut(g.ax + (g.bx - g.ax) * j / 8, g.ay + (g.by - g.ay) * j / 8, g.r + g.len / 16);
      const gx = b.x2, gy = b.y2;
      for (const o of [...w.units]) { if (!o.alive || o === u || o.ghost) continue; const fx = o.x - gx, fy = o.y - gy, t = fx * dx + fy * dy; if (t < -1 || t > far || hyp(fx - dx * t, fy - dy * t) > o.r + b.w) continue;
        const dmg = pow * C.ray.mul; SIM.damage(w, o, dmg, u); ev.push({ type: 'hit', x: o.x - dx * o.r * .6, y: o.y - dy * o.r * .6, dmg, col: b.col, rtype: 'ray', a: b.a, b: b.b, target: o.id, owner: u.id, vx: dx, vy: dy, shielded: false, matter: 'energy' }); }
      b.x2 = gx + dx * far; b.y2 = gy + dy * far; b.gated = true; ev[k] = { type: 'pierce', gate: z.id, x: gx, y: gy, col: b.col, col2: z.col, vx: dx * 700, vy: dy * 700, owner: u.id, foe: z.owner }; n++;
    }
    return n;
  }
}
