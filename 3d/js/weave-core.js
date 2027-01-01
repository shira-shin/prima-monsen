// 術を「その場で編む」規則。画面も音も持たない（scripts/smoke3d.mjs が Node で検証する）
// 1〜6 で原理を重ね、器を選び、段をつなぐと、2D版と同じ術式レシピ（v:3）になる。
export const PK = ['motion', 'bind', 'divide', 'convert', 'grow', 'phase'];
export const VK = ['bolt', 'ray', 'wall', 'field', 'body', 'orbit'];
export const THENS = ['hit', 'end', 'signal'];

// 二つの原理が混ざると、術の「銘」が変わる。組み合わせたことが名前で分かるように
const SOLO = { motion: '疾', bind: '縛', divide: '崩', convert: '蝕', grow: '繚', phase: '幽' };
const PAIR = {
  'motion+bind': '曳鎖', 'motion+divide': '裂空', 'motion+convert': '奔蝕', 'motion+grow': '群奔', 'motion+phase': '幻疾',
  'bind+divide': '砕牢', 'bind+convert': '呪縛', 'bind+grow': '連晶', 'bind+phase': '虚牢',
  'divide+convert': '喰崩', 'divide+grow': '繚乱', 'divide+phase': '虚断',
  'convert+grow': '蝕花', 'convert+phase': '冥蝕', 'grow+phase': '鏡花'
};
const SUFFIX = { bolt: '弾', ray: '閃', wall: '壁', field: '陣', body: '衣', orbit: '輪' };
const DEEP = { bolt: '穿', ray: '天閃', wall: '城', field: '獄', body: '神衣', orbit: '天輪' };

// 「質」を物質にした時に創れる形。選ばなければ、いちばん多い原理が形を決める
export const FORMS = ['blade', 'katana', 'spear', 'axe', 'hammer', 'scythe', 'chakram', 'shard'];
// 大きさ：並・大・巨。大きいほど重く強いが、魔力を大きく食う（値は sim.js の size）
export const BIG = { bolt: [1.25, 2.1, 3], orbit: [1, 2, 3], wall: [1, 1.3, 1.6], field: [1.15, 1.4, 1.6], ray: [1, 1.3, 1.6], body: [1, 1, 1] };
const BORN = { motion: 'spear', bind: 'blade', divide: 'katana', convert: 'scythe', grow: 'axe', phase: 'chakram' };

const blank = vessel => ({ vessel, p: {}, then: 'hit', matter: null, path: 'straight', look: null, big: 0 });
export const ptsOf = s => PK.reduce((n, k) => n + (s.p[k] || 0), 0);
export const topOf = p => PK.filter(k => p[k] > 0).sort((a, b) => p[b] - p[a] || PK.indexOf(a) - PK.indexOf(b));

export function stageName(s) {
  const ks = topOf(s.p), n = ptsOf(s);
  if (!ks.length) return '素' + SUFFIX[s.vessel];
  const [a, b] = ks.slice(0, 2).sort((x, y) => PK.indexOf(x) - PK.indexOf(y));
  return (b ? PAIR[a + '+' + b] : SOLO[a]) + (n >= 4 ? DEEP : SUFFIX)[s.vessel];
}

export class Weave {
  constructor() { this.clear(); }
  clear(vessel = 'bolt') { this.stages = [blank(vessel)]; this.spent = false; this.next = null; }
  get cur() { return this.stages[this.stages.length - 1]; }
  get points() { return this.stages.reduce((n, s) => n + ptsOf(s), 0); }
  // 放ったあとに原理へ触れると、新しい術を編みはじめる（同じ術は、触れなければ何度でも放てる）
  begin() { if (this.spent) this.clear(this.next || this.stages[0].vessel); }
  add(k) {
    this.begin();
    const p = this.cur.p;
    if ((p[k] || 0) >= 3) return false;
    p[k] = (p[k] || 0) + 1;
    return true;
  }
  turnVessel(d) {
    this.setVessel(VK[(VK.indexOf(this.cur.vessel) + d + VK.length) % VK.length]);
    return this.cur.vessel;
  }
  // 放った後に器を替えても、次に原理へ触れれば新しく編みはじめる（前の術が残って暴発しない）
  setVessel(v) { this.cur.vessel = v; if (this.spent) this.next = v; }
  chain() {
    this.begin();
    if (this.stages.length >= 3) return false;
    this.stages.push(blank('field'));
    return true;
  }
  undo() {
    if (this.stages.length > 1) this.stages.pop(); else this.clear(this.cur.vessel);
    this.spent = false;
  }
  // いまの段の一つ前から、いまの段へ移る条件
  turnThen() {
    if (this.stages.length < 2) return null;
    const s = this.stages[this.stages.length - 2], list = s.vessel === 'ray' ? ['hit'] : THENS;
    s.then = list[(list.indexOf(s.then) + 1) % list.length];
    return s.then;
  }
  // 光 → 剣 → 刀 → 槍 …… と、創る物を替える（壁と円は、光か物質かだけ）
  turnMatter() {
    const s = this.cur, shaped = s.vessel === 'bolt' || s.vessel === 'orbit';
    if (s.vessel === 'ray' || s.vessel === 'body') return 'energy';
    if (this.matterOf(s) !== 'solid') { s.matter = 'solid'; s.look = shaped ? FORMS[0] : null; }
    else { const i = FORMS.indexOf(this.shapeOf(s)); if (shaped && s.look && i < FORMS.length - 1) s.look = FORMS[i + 1]; else if (shaped && !s.look) s.look = FORMS[(i + 1) % FORMS.length]; else { s.matter = 'energy'; s.look = null; } }
    return this.matterOf(s);
  }
  turnSize(d) { const s = this.cur, n = Math.max(0, Math.min(2, (s.big || 0) + d)); if (s.vessel === 'body' || n === (s.big || 0)) return null; return s.big = n; }
  shapeOf(s) { return s.look || BORN[topOf(s.p)[0]] || 'blade'; }
  turnPath() {
    const s = this.cur, list = ['straight', 'seek', 'arc', 'return'];
    if (s.vessel !== 'bolt') return null;
    s.path = list[(list.indexOf(s.path) + 1) % list.length];
    return s.path;
  }
  // 質を選んでいなければ、結が勝つ術は結晶に、ほかは光のままになる
  matterOf(s) {
    if (s.vessel === 'ray' || s.vessel === 'body') return 'energy';
    return s.matter || (topOf(s.p)[0] === 'bind' && s.vessel !== 'field' ? 'solid' : 'energy');
  }
  name() { return this.stages.map(stageName).join('・'); }
  recipe() {
    const stages = this.stages.map(s => {
      const p = s.p, m = p.motion || 0;
      return {
        vessel: s.vessel, p: { ...p }, then: s.then, path: s.path, matter: this.matterOf(s), look: this.matterOf(s) === 'solid' && (s.vessel === 'bolt' || s.vessel === 'orbit') ? this.shapeOf(s) : 'auto',
        // 動の向きは、混ぜた相手で決まる：結・換と混ぜれば引き寄せ、相と混ぜれば回す
        force: m && (p.bind || p.convert) ? 'pull' : m && p.phase ? 'spin' : 'push',
        size: BIG[s.vessel][s.big || 0], time: 1
      };
    });
    return { v: 3, stages, customName: this.name().slice(0, 16) };
  }
  // 刻んだ術（Z X C V）の保存と呼び出し
  save() { return JSON.parse(JSON.stringify(this.stages)); }
  load(stages) {
    if (!Array.isArray(stages) || !stages.length) return false;
    this.stages = stages.slice(0, 3).map(s => {
      const p = {};
      for (const k of PK) { const n = Math.max(0, Math.min(3, Math.round(+(s.p && s.p[k]) || 0))); if (n) p[k] = n; }
      return { ...blank(VK.includes(s.vessel) ? s.vessel : 'bolt'), p, then: THENS.includes(s.then) ? s.then : 'hit',
        matter: ['solid', 'energy'].includes(s.matter) ? s.matter : null, look: FORMS.includes(s.look) ? s.look : null, path: ['straight', 'seek', 'arc', 'return'].includes(s.path) ? s.path : 'straight', big: [1, 2].includes(s.big) ? s.big : 0 };
    });
    this.spent = false;
    return true;
  }
}
// はじめから刻まれている四つの術
export const FIRST = [
  [{ vessel: 'bolt', p: { motion: 1 }, then: 'hit' }, { vessel: 'field', p: { divide: 2 } }],
  [{ vessel: 'ray', p: { divide: 3, motion: 1 } }],
  [{ vessel: 'wall', p: { bind: 3 }, matter: 'solid' }],
  [{ vessel: 'bolt', p: { divide: 2, motion: 1 }, matter: 'solid', look: 'blade' }]
];
