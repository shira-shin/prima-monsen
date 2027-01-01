// 所作：術を練り、起こし、放つまでの体の動き。画面を持たない（scripts/smoke3d.mjs が Node で検証する）
// a は利き手、b はもう一方。[外へ, 上へ, 手前へ] のずれ（m）。twist 体のひねり, lean 前傾, rise 浮き
const sin = Math.sin, cos = Math.cos, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const bump = (u, a, b) => u <= a || u >= b ? 0 : sin((u - a) / (b - a) * PI) ** 2;
const Z = () => ({ a: [0, 0, 0], b: [0, 0, 0], twist: 0, lean: 0, rise: 0 });
// 原理を練る：動は薙ぐ、結は握り込む、分は引き裂く、換は掌を回す、増は掬い上げる、相は顔の前をよぎる
const KNEAD = {
  motion: u => { const e = sin(u * PI), c = cos(u * PI); return { a: [e * (.10 - .22 * c), e * .13 * c, -e * .12], b: [e * .06, -e * .05, e * .07], twist: -e * .42 * c, lean: e * .10, rise: 0 }; },
  bind: u => { const o = bump(u, 0, .5), i = bump(u, .35, 1); return { a: [o * .17 - i * .05, o * .08 - i * .05, i * .05], b: [o * .17 - i * .05, o * .08 - i * .05, i * .05], twist: 0, lean: i * .14, rise: -i * .05 }; },
  divide: u => { const j = bump(u, 0, .42), r = bump(u, .28, 1); return { a: [-j * .07 + r * .25, r * .15, r * .02], b: [-j * .07 + r * .25, -r * .13, r * .02], twist: r * .22, lean: j * .08, rise: 0 }; },
  convert: u => { const e = bump(u, 0, 1), t = u * PI * 2; return { a: [e * .15 * sin(t), e * .17 * cos(t), 0], b: [e * .15 * sin(t), -e * .17 * cos(t), 0], twist: e * .16 * sin(t), lean: e * .05, rise: e * .04 }; },
  grow: u => { const d = bump(u, 0, .5), r = bump(u, .3, 1); return { a: [r * .13, -d * .22 + r * .18, -r * .03], b: [r * .13, -d * .22 + r * .18, -r * .03], twist: 0, lean: d * .16 - r * .08, rise: r * .10 }; },
  phase: u => { const e = bump(u, 0, 1); return { a: [e * (.02 - .16 * u), e * .19, e * .06], b: [e * .10, -e * .10, 0], twist: e * .24 * cos(u * PI), lean: 0, rise: e * .05 }; }
};
// 起こす（k=0→1 溜め）：器ごとに構えが違う
const RAISE = {
  bolt: k => ({ a: [.11 * k, .13 * k, .21 * k], b: [-.02 * k, .03 * k, -.10 * k], twist: .46 * k, lean: -.07 * k, rise: .05 * k }),
  ray: k => ({ a: [.07 * k, -.03 * k, .16 * k], b: [.07 * k, -.03 * k, .16 * k], twist: 0, lean: -.05 * k, rise: .16 * k }),
  wall: k => ({ a: [.05 * k, -.21 * k, .03 * k], b: [.05 * k, -.21 * k, .03 * k], twist: 0, lean: .20 * k, rise: -.05 * k }),
  field: k => ({ a: [.03 * k, .30 * k, .06 * k], b: [.05 * k, -.06 * k, 0], twist: .15 * k, lean: -.09 * k, rise: .20 * k }),
  body: k => ({ a: [-.12 * k, .05 * k, .09 * k], b: [-.12 * k, .05 * k, .09 * k], twist: 0, lean: .13 * k, rise: .08 * k }),
  orbit: k => ({ a: [-.15 * k, .02 * k, .05 * k], b: [.13 * k, .05 * k, .02 * k], twist: -.50 * k, lean: 0, rise: .10 * k })
};
// 放つ（u=0→1）：突く・押し出す・突き上げる・叩きつける・解き放つ・薙ぎ払う
const LOOSE = {
  bolt: e => ({ a: [-.04 * e, .03 * e, -.25 * e], b: [.09 * e, -.09 * e, .17 * e], twist: -.44 * e, lean: .25 * e, rise: 0 }),
  ray: e => ({ a: [-.03 * e, .03 * e, -.23 * e], b: [-.03 * e, .03 * e, -.23 * e], twist: 0, lean: .13 * e, rise: .08 * e }),
  wall: e => ({ a: [.05 * e, .30 * e, -.10 * e], b: [.05 * e, .30 * e, -.10 * e], twist: 0, lean: -.13 * e, rise: .07 * e }),
  field: e => ({ a: [0, -.27 * e, -.08 * e], b: [.10 * e, .06 * e, .06 * e], twist: 0, lean: .32 * e, rise: -.05 * e }),
  body: e => ({ a: [.24 * e, .07 * e, .05 * e], b: [.24 * e, .07 * e, .05 * e], twist: 0, lean: -.17 * e, rise: .13 * e }),
  orbit: e => ({ a: [.28 * e, .05 * e, -.06 * e], b: [-.05 * e, 0, .10 * e], twist: .72 * e, lean: 0, rise: .06 * e })
};
export const knead = (k, u) => u <= 0 || u >= 1 || !KNEAD[k] ? Z() : KNEAD[k](u);
export const raise = (vessel, k) => (RAISE[vessel] || RAISE.bolt)(clamp(k, 0, 1) ** .7);
export const loose = (vessel, u) => { if (u <= 0 || u >= 1) return Z(); const e = u < .16 ? sin(u / .16 * PI / 2) : (1 - (u - .16) / .84) ** 1.8; return (LOOSE[vessel] || LOOSE.bolt)(e); };
// 物質が形になる度合い：編むほど芯が現れ、溜めの終わりに完成する
export const formOf = (n, k) => { if (n <= 0) return 0; const a = Math.min(.98, .66 + n * .12); return a + (1 - a) * Math.min(1, Math.max(0, k) * 1.25); }; // 一つ編めば刃の大半、二つでほぼ完成、溜めで切先まで
