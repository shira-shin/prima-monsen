// 持ち術：2D版と同じ保存（prima-io-v1 の spells）を読み、手の中の術として見せる形にする
// 術を組むのは2D版の術式台（../index.html#forge=枠 を枠の中で開く）。画面も音も持たない（scripts/smoke3d.mjs が検証する）
export const PK = ['motion', 'bind', 'divide', 'convert', 'grow', 'phase'];
export const VK = ['bolt', 'ray', 'wall', 'field', 'body', 'orbit'];
export const STORE = 'prima-io-v1';
export const ptsOf = s => PK.reduce((n, k) => n + (s.p[k] || 0), 0);

// 4つの術を読む。保存が無い・壊れている枠は、2D版と同じ初期の術で埋める
export function readArts(D, SIM, store) {
  let raw = null; try { raw = JSON.parse(store.getItem(STORE) || 'null'); } catch { /* 保存が使えない */ }
  const o = raw && typeof raw === 'object' ? raw : {}, list = Array.isArray(o.spells) ? o.spells : [];
  return { spells: D.defaultSpells.map((d, i) => SIM.normRecipe(list[i] || d)), name: typeof o.name === 'string' ? o.name : '', ink: D.inks[o.ink] ? o.ink : '', voiceURI: typeof o.voiceURI === 'string' ? o.voiceURI : '' };
}

// 前の3D版で「刻んだ術」を、術式台の術に直す。2D版の術をまだ持っていない人だけ、一度きり
const SIZES = { bolt: [1.25, 2.1, 3], orbit: [1, 2, 3], wall: [1, 1.3, 1.6], field: [1.15, 1.4, 1.6], ray: [1, 1.3, 1.6], body: [1, 1, 1] };
// 前の版の初期の4つ（自分で刻んだものではないので移さない）
const OLD_FIRST = '[[{"vessel":"bolt","p":{"motion":1},"then":"hit"},{"vessel":"field","p":{"divide":2}}],[{"vessel":"ray","p":{"divide":3,"motion":1}}],[{"vessel":"wall","p":{"bind":3},"matter":"solid"}],[{"vessel":"bolt","p":{"divide":2,"motion":1},"matter":"solid","look":"blade"}]]';
export function convertSlots(slots, D, SIM, store) {
  if (!Array.isArray(slots) || !slots.length || JSON.stringify(slots) === OLD_FIRST) return false;
  let raw = null; try { raw = JSON.parse(store.getItem(STORE) || 'null'); } catch { return false; }
  if (raw && Array.isArray(raw.spells)) return false;
  const one = st => {
    if (!Array.isArray(st) || !st.length) return null;
    return SIM.normRecipe({ v: 3, stages: st.slice(0, 3).map(s => {
      const v = VK.includes(s && s.vessel) ? s.vessel : 'bolt', p = (s && s.p) || {}, top = PK.filter(k => p[k] > 0).sort((a, b) => p[b] - p[a])[0], solid = s.matter ? s.matter === 'solid' : top === 'bind' && v !== 'field';
      return { vessel: v, p, then: s.then || 'hit', path: s.path || 'straight', matter: solid ? 'solid' : 'energy', look: solid && s.look || 'auto', force: p.motion && (p.bind || p.convert) ? 'pull' : p.motion && p.phase ? 'spin' : 'push', size: SIZES[v][s.big] || SIZES[v][0], time: 1 };
    }) });
  };
  const spells = D.defaultSpells.map((d, i) => one(slots[i]) || SIM.normRecipe(d));
  try { store.setItem(STORE, JSON.stringify({ ...(raw || {}), spells })); } catch { return false; }
  return true;
}

// 手の中の術。点は0.1刻みなので、陣の輪と手元の印は丸めた数で見せる（術そのものは rec のまま）
export class Held {
  constructor() { this.clear(); }
  clear() { this.rec = null; this.spent = false; this.stages = [{ vessel: 'bolt', p: {}, matter: 'energy', look: 'orb', size: 1 }]; }
  take(rec, SIM) {
    this.rec = rec; this.spent = false;
    this.stages = rec.stages.map((s, i) => { const p = {}; for (const k of PK) if (s.p[k] > 0) p[k] = Math.max(1, Math.round(s.p[k])); return { vessel: s.vessel, p, matter: s.matter, look: SIM.visualShapeOf(rec, i), size: s.size }; });
  }
  get points() { return this.stages.reduce((n, s) => n + ptsOf(s), 0); }
  // 手に持つ物：固体の弾と環だけ
  get shape() { const s = this.stages[0]; return this.rec && s.matter === 'solid' && (s.vessel === 'bolt' || s.vessel === 'orbit') ? s.look : null; }
  get big() { const z = this.stages[0].size; return !this.shape || z < 1.6 ? 0 : z < 2.5 ? 1 : 2; }
  get top() { const p = this.stages[0].p; return PK.filter(k => p[k]).sort((a, b) => p[b] - p[a] || PK.indexOf(a) - PK.indexOf(b))[0] || 'motion'; }
}
