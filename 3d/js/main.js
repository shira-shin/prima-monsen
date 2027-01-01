// PRIMA 3D：一人称の紋戦。戦いの計算は 2D 版と同じ sim.js、ここは「見る・編む・放つ・聞く」を受け持つ
import { THREE, D, SIM, S, TAU, V, U, rnd, clamp, damp, col, PCOL } from './common.js';
import { World } from './world.js'; import { FX, T } from './fx.js'; import { Post } from './post.js'; import { Mage, Boss } from './mages.js'; import { Hands } from './hands.js'; import { Avatar } from './avatar.js'; import { Debris } from './debris.js'; import { createMatter } from './matter.js'; import { Spells } from './spells.js'; import { Audio3 } from './audio.js'; import { Hud } from './hud.js';
import { Weave, FIRST, PK, VK } from './weave-core.js'; import { Affinity, tuneAffinity } from './affinity.js'; import { Guard, GUARD as GD, reforge } from './guard.js'; import { Shell } from './shatter.js';
const $ = s => document.querySelector(s);
// ─── 3D版だけの調整（この画面のメモリの中だけ。2D版のファイルは変わらない） ───
D.WORLD.mp.regen = 9;
// 術の起こりが見えるだけの溜めを、敵にも自分にも等しく置く
Object.assign(D.craft.wind, { base: .30, min: .36, perCost: .0115 }); D.WORLD.cast.recast = .2;
 D.WORLD.magnet.base = 95;
// 一人称は背後が見えない。そのぶん傷を浅くし、間合いを取れば癒えるようにする
Object.assign(D.WORLD.cruel.finish, { mul: 1.1 }); Object.assign(D.WORLD.cruel.bleed, { perSec: .006 }); D.WORLD.cruel.noRegen = 0; Object.assign(D.WORLD.regen, { delay: 4, perSec: .05 }); Object.assign(D.WORLD.bot, { levelMin: 1, levelMax: 4 }); D.WORLD.death.killerHeal = .4; const GUARD = .5;
tuneAffinity(D); const affinity = new Affinity(D, SIM), guard = new Guard();
D.rooms.fall = { name: '星墜ちの儀式場', note: '', R: 1500, bots: 8, motes: 420, springs: 3, rocks: 13 };
const QUAL = {
  low: { tex: 512, shadow: 1024, refl: 512, msaa: 0, particles: 7000, fx: .5, bloom: .42, dpr: .8 },
  mid: { tex: 1024, shadow: 2048, refl: 768, msaa: 4, particles: 14000, fx: .8, bloom: .46, dpr: 1 },
  high: { tex: 2048, shadow: 2048, refl: 1280, msaa: 4, particles: 22000, fx: 1, bloom: .48, dpr: 1.5 }
};
const SAVE = 'prima3d', save = Object.assign({ name: '', ink: 'blue', slots: FIRST, view: 'third', sfx: .9, bgm: .35, sens: 1, quality: 'high', voice: false, calm: false, learned: false, track: '', best: 0, stage: 0 }, (() => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } })());
const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* 保存できない環境 */ } };
if (!QUAL[save.quality]) save.quality = 'high'; if (save.view !== 'first') save.view = 'third'; if (!D.inks[save.ink]) save.ink = 'blue';
const Q = QUAL[save.quality], hud = new Hud(), audio = new Audio3(); audio.vol.sfx = save.sfx; audio.vol.bgm = save.bgm;

let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), powerPreference: 'high-performance' }); } catch (e) { $('#fail').hidden = false; $('#fail').textContent = 'この環境では3D（WebGL2）を開けません。ブラウザのハードウェアアクセラレーションを有効にしてください。'; throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false; renderer.setPixelRatio(1);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 1, .045, 900); cam.rotation.order = 'YXZ';
const world = new World(renderer, scene, Q), fx = new FX(scene, cam, Q), post = new Post(renderer, scene, cam, fx, Q), spells = new Spells(scene, fx), weave = new Weave(); fx.debris = new Debris(scene, Q);
spells.onStick = (p, c) => { fx.debris.burst(p, 9, { speed: 3.6, up: 1.5, size: .13 }); fx.burst(p, c, 14, { speed: 5, up: 1.2, size: .03, grav: 7 }); fx.shake(p, .16); audio.play('steel', p, { v: .6, gap: .05, file: 'stick' }); audio.play('stone', p, { v: .4, gap: .08 }); };
// 折れた刃・倒れた壁が、床に着く
spells.onLand = (p, k) => { audio.play(k > .8 ? 'plate' : 'steel', p, { v: .28 + k * .3, rate: rnd(.75, 1.25), gap: .07, key: 'land', file: 'metalFall' }); if (k > .8) { fx.shake(p, .12); fx.burst(V(p.x, .08, p.z), col('#2c2a34'), 4, { type: T.SMOKE, speed: 1.8, up: .4, gain: .11, life: 1.6, size: .7, end: 2.2 }); } };
// 殻が受けた：鋼は火花と重い響き、光は澄んだ震え
spells.onGuard = (p, matter, frac, loss, d) => { const solid = matter === 'solid'; audio.play(solid ? 'plate' : 'ward', p, { v: .35 + Math.min(.5, frac), rate: solid ? rnd(.85, 1.1) : 1.5, gap: .07, key: 'grd', file: 'guardHit' }); if (loss > .35) audio.play('crack', p, { v: .3 + loss * .4, rate: 1.2 - loss * .4, gap: .12, file: 'crack' }); const back = d ? V(-d.x, .3, -d.z) : V(0, 1, 0); fx.burst(p, solid ? col('#ffd9a0') : col('#ffffff'), solid ? 18 : 9, { speed: 9, dir: back, cone: .9, size: .03, life: .5, gain: 4, grav: 7 }); fx.add({ life: .2, up: k => fx.light(p, col('#ffe2b8'), 50 * (1 - k), 14) }); };
// 砕ける：ひびが走り、一度膨らみ、息を呑む間があって、当たった所から崩れる
spells.onBreak = (at_, p, solid, big, d, c) => {
  const dist = p.distanceTo(cam.position), P = p.clone().setY(1.3), R = big ? 5 : 3; audio.play('crack', P, { v: .8, rate: .8, file: 'crack' }); audio.play('gasp', P, { v: .75 }); if (dist < 17 && clock > stopT) { stopT = clock + .8; ts = .20; tsHold = .20; }
  fx.add({ life: .13, up: k => fx.light(P, c, 90 * k, 22), end: () => {
    audio.play(solid ? 'collapse' : 'shatter', P, { v: 1, file: solid ? 'breakMetal' : 'breakLight', ref: 10, wet: .4, rate: big ? .88 : 1 }); audio.play('boom', P, { v: solid ? .5 : .3, rate: 1.3 }); for (const [w_, v] of [[.55, .5], [1.0, .32]]) audio.play('tinkle', P, { v: solid ? v * .7 : v, delay: w_, rate: solid ? .5 : 1.1, key: 'tk' + w_, wet: .5 });
    if (solid) audio.sweeten('quake', P, big ? 1 : .6); fx.shock(P, R * 1.6, .045, .55); fx.shake(P, solid ? .5 : .34); fx.ringWave(V(P.x, .07, P.z), c, R * 1.7, .8); world.blast(P, big ? 1.4 : 1); fx.burst(P, solid ? col('#ffcf8a') : c, solid ? 70 : 90, { type: solid ? T.SPARK : T.SHARD, speed: 11, dir: V(d.x, .25, d.z), cone: 1.2, size: solid ? .04 : .10, gain: solid ? 4 : 2, grav: 9, life: 1.3, spread: R * .25 }); fx.burst(V(P.x, .15, P.z), col('#34323c'), solid ? 18 : 7, { type: T.SMOKE, speed: 3.4, up: .35, gain: .14, life: 2.4, size: 1.3, end: 2.6, spread: R * .4, drag: 1.8 }); fx.add({ life: .35, up: k => fx.light(P, c, 130 * (1 - k) ** 2, 28) });
  } });
};
// ─── 完全障壁：自分を包む、鋼と光の二重の殻 ───
let gShell = [];
function guardOff(broken, p, d) { for (const q of gShell) fx.add({ obj: q.mesh, ...(broken ? q.break(p, d) : q.fold()) }); gShell = []; }
function guardDo(out) {
  for (const o of out) { const c = col(inkHex()), p = V(o.x * S, 1.3, o.y * S), hp = V(hero.x * S, 1.3, hero.y * S);
    if (o.k === 'raise') { guardOff(false); const k = topKey(); gShell = [new Shell({ r: 1, n: 120, gap: .70, solid: true, k: weave.points ? k : 'divide', c, mine: true }), new Shell({ r: 1, n: 90, solid: false, k, c, mine: true })]; gShell.forEach((q, i) => { q.u.uR.value.set(2.05 + i * .12, 2.45 + i * .1, 2.05 + i * .12); scene.add(q.mesh); }); hands.setPose('guard', 9); audio.play('plate', null, { v: .5, rate: 1.3, file: 'guard' }); audio.play('ward', null, { v: .35, rate: 1.2 }); fx.ringWave(V(hp.x, .07, hp.z), c, 2.6, .4); lastAct = clock; }
    else if (o.k === 'lower') { guardOff(false); hands.setPose('idle', .1); audio.play('ward', null, { v: .2, rate: .7 }); }
    else if (o.k === 'dry') { audio.play('crack', null, { v: .45, file: 'dry' }); }
    else if (o.k === 'block') { for (const q of gShell) q.hit(p); const d = V(o.vx || 0, 0, o.vy || 0); if (d.lengthSq() < 1e-6) d.subVectors(hp, p); spells.onGuard(p, 'solid', .3, 1 - hero.mp / SIM.maxMp(hero), d.normalize()); fx.trauma = Math.min(1, fx.trauma + .22); }
    else if (o.k === 'parry') { for (const q of gShell) q.hit(p); const d = V(o.ax, 0, o.ay); ts = .07; tsHold = .10; stopT = clock + .3; zoom = .8; audio.play('parry', null, { v: .85, file: 'parry', gap: .05 }); audio.play('steel', p, { v: .5, rate: .8 }); fx.shock(p, 3.4, .05, .4); fx.burst(p, c, 40, { speed: 14, dir: d, cone: .6, size: .035, life: .6, gain: 4, drag: 1.5 }); fx.burst(p, col('#ffffff'), 16, { speed: 8, size: .04, life: .3, gain: 5 }); fx.circle(['base', o.a], p, 1.1, c, { dir: d, life: .5, open: .1, light: 30 }); fx.trauma = Math.min(1, fx.trauma + .3); world.blast(p, .5); }
    else if (o.k === 'break') { guardOff(true, hp.clone().add(V(rnd(-1, 1), 0, rnd(-1, 1))), V(0, 0, 0)); spells.onBreak(hp, hp, true, false, V(), c); hands.setPose('recoil', .9); hands.kick = 1.4; hurt = Math.max(hurt, .8); hud.spell('障壁崩壊', '#ff3038'); }
  }
}
// ─── 呼び返し：床に刺さった得物が浮き、灼け直し、いっせいに飛ぶ ───
let calls = [];
function callBack() {
  if (mode !== 'play' || !hero || !hero.alive || guard.on) return; const l = spells.callable(hero.id).slice(-8).filter((_, i) => hero.mp >= (i + 1) * 4); if (!l.length) { audio.play('crack', null, { v: .3, file: 'dry' }); return; }
  hero.mp -= l.length * 4; hands.setPose('grow', .7); lastAct = clock; audio.play('ward', null, { v: .5, rate: .7, file: 'call' }); l.forEach((e, i) => { spells.call(e); calls.push({ e, t: .46 + i * .075 }); audio.play('steel', e.at, { v: .35, rate: 1.3 + i * .05, delay: i * .05, gap: 0, key: 'cb' + i }); fx.debris.burst(e.at, 5, { speed: 2.6, up: 1.4, size: .1 }); });
}
function runCalls(dt) { for (const c of calls) if ((c.t -= dt) <= 0) { const p = c.e.obj.position, t = aimAt(); if (c.e.t < c.e.life) { const s = reforge(w, c.e.src, { x: p.x / S, y: p.z / S }, { x: t.tx, y: t.ty }); s.owner = hero.id; c.e.t = c.e.life; audio.play('whoosh', V(p.x, 1.4, p.z), { v: .7, gap: .03, file: 'whoosh' }); fx.shock(V(p.x, 1.4, p.z), 1.4, .02, .3); } c.done = true; } calls = calls.filter(c => !c.done); }
let farT = 14;
const BOSS_HP = 1.3, BOSS_MP = 7; // 一人で向き合う山場なので、演算体を固くする（3D版だけ）
let hands = null, avatar = null, vb = 0, lagX = 0, lagY = 0, camD = 3.6, hush = 0, lastAct = -9, lastKey = 0, stopT = 0, near = new Set(), w = null, hero = null, mode = 'load', mages = new Map(), yaw = 0, pitch = 0, look = { x: 0, y: 0 }, fire = false, ts = 1, tsHold = 0, slot = -1, hurt = 0, dead = 0, fade = 1, fadeTo = 1, zoom = 0, bob = 0, step = 0, low = 0, tags = new Map(), info = { over: 0, cost: 0 }, run = null, lesson = null, held = {}, tombs = [], kick = 0, last = 0, clock = 0, bossDue = 0, eyeH = 1.62, tap = -1, lastTouch = 0;
function resize() { const r = Math.min(devicePixelRatio || 1, 2) * (Q.dpr > 1 ? Math.min(1, Q.dpr / (devicePixelRatio || 1)) : Q.dpr), a = innerWidth || 1280, b = innerHeight || 720; renderer.setSize(a * r | 0, b * r | 0, false); cam.aspect = a / b; cam.updateProjectionMatrix(); post.size(a * r | 0, b * r | 0); }
addEventListener('resize', resize); resize();

// ─── 場面 ───
const inkHex = () => D.inks[save.ink].hex;
function clearWorld() { guard.reset(); for (const q of gShell) { scene.remove(q.mesh); q.mesh.material.dispose(); } gShell = []; calls = []; if (avatar) { if (hands) hands.mount(null); avatar.free(); avatar = null; } near.clear(); for (const m of mages.values()) m.free(); mages.clear(); spells.reset(); tags.clear(); hud.clean(new Set()); for (const t of tombs) world.root.remove(t); tombs = []; }
function makeWorld(room, stage = 0) { clearWorld(); w = SIM.createWorld(room, (Date.now() ^ (Math.random() * 1e6)) & 0xffffff, { stage }); world.build(w); hero = null; }
function enterHero(o = {}) {
  hero = SIM.spawnHero(w, { name: save.name || '名無し', ink: save.ink, crest: 'ring', cries: { win: '', death: '' }, tier: 0, spells: save.slots.map(s => { const q = new Weave(); q.load(s); return q.recipe(); }) });
  let armor = 0; Object.defineProperty(hero, 'bodyArmor', { get: () => guard.on ? 1 : 1 - (1 - GUARD) * (1 - armor), set: v => { armor = v; }, enumerable: true });
  SIM.gain(w, hero, o.mass || 140);
  hero.level = Math.max(hero.level, o.level || 5); hero.xp = Math.max(hero.xp, SIM.xpFor(hero.level)); hero.hp = hero.maxHp; hero.mp = SIM.maxMp(hero);
  // 縁に近い所から、中央の塔を見る。いきなり誰かの足元には出ない
  let best = null, bs = -1; for (let i = 0; i < 40; i++) { const a = rnd(TAU), d = w.R * .74, x = Math.cos(a) * d, y = Math.sin(a) * d; if (w.rocks.some(k => Math.hypot(k.x - x, k.y - y) < k.r + 90)) continue; let n = 1e9; for (const u of w.units) if (u.alive && u !== hero) n = Math.min(n, Math.hypot(u.x - x, u.y - y)); if (n > bs) { bs = n; best = [x, y]; } }
  if (o.at) best = o.at; if (best) { hero.x = best[0]; hero.y = best[1]; } hero.aim = o.aim ?? Math.atan2(-hero.y, -hero.x); yaw = -hero.aim - Math.PI / 2; pitch = .03; w.events.length = 0;
  if (hands) { if (avatar) { hands.mount(null); avatar.free(); avatar = null; } cam.remove(hands.g); hands.g.traverse(q => { if (q.isMesh && !q.geometry.userData.shared) q.geometry.dispose(); }); } hands = new Hands(cam, scene, inkHex()); if (!o.mass) { weave.clear(); slot = -1; } avatar = new Avatar(hero, scene); vb = save.view === 'third' ? 1 : 0; lagX = hero.x; lagY = hero.y; hands.mount(vb > .5 ? avatar.frame : null); hush = 0; sync(); if (weave.points) hands.regrow(); /* 場が替わっても、手の中の術は残る */ dead = 0; fire = false; tap = -1; for (const k in held) held[k] = 0;
}
function pickTrack() { const all = ['battle', ...Array.from({ length: 9 }, (_, i) => 'battle-' + (i + 2))].filter(t => t !== save.track), t = all[Math.random() * all.length | 0]; save.track = t; keep(); return t; }
function begin(kind) {
  save.name = $('#heroName').value.trim(); keep(); $('#title').hidden = true; $('#death').hidden = true; $('#pause').hidden = true; hud.show(true); run = { kills: 0, best: 99, t: 0, boss: 0, casts: 0 }; bossDue = 0; lesson = null; hud.boss(null);
  if (kind === 'lesson') { makeWorld('dojo'); enterHero({ at: [120, -160], aim: 0 }); lesson = { i: 0, n: 0, wait: 0 }; audio.music('waiting'); } else { makeWorld('fall'); enterHero(); audio.music(pickTrack()); hud.notice(D.rooms.fall.name, '魔法は、触れた者から順に壊していく'); }
  hud.slots(save.slots.map(nameOf)); mode = 'play'; fade = 0; fadeTo = 1; lock();
}
const nameOf = s => { const q = new Weave(); return q.load(s) ? q.name() : '―'; };
function lock() { const c = $('#view'); try { const p = c.requestPointerLock && c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* 枠の中では掴めないことがある */ } }
function pause(on) { if (on && mode === 'play') { mode = 'pause'; $('#pause').hidden = false; audio.muffle(true); if (audio.wv) audio.weave({}, 0, 0); document.exitPointerLock && document.exitPointerLock(); } else if (!on && mode === 'pause') { mode = 'play'; $('#pause').hidden = true; audio.muffle(false); keep(); lock(); } }
function toBoss() { const m = { mass: hero.mass, level: hero.level, at: [-w.R * .5, 0] }; fadeTo = 0; bossDue = 0; ts = .25; audio.music(null); audio.hush(5, 0); const r = run; setTimeout(() => { if (run !== r) return; if (!hero || !hero.alive) { fadeTo = 1; return; } makeWorld('special', save.stage); enterHero({ ...m, at: [-w.R * .5, 0] }); hero.level = Math.max(hero.level, 5); run.boss = 1; fade = 0; fadeTo = 1; ts = 1; const b = w.boss; b.boss = { ...b.boss, hp: Math.round(b.boss.hp * BOSS_HP) }; b.maxHp = b.boss.hp; let bh = b.maxHp; Object.defineProperty(b, 'hp', { get: () => bh, set: v => { bh = v > bh ? bh + (v - bh) * .1 : Math.max(v, bh - b.maxHp * .1); }, enumerable: true }); /* 落雷に誘い込めば効くが、一撃で減るのは一割まで。傷もほとんど癒えない */ hud.notice(b.name, D.bosses[b.boss.stage].title); audio.music('boss'); audio.play('toll', null, { v: .9 }); }, 1700); }
function fromBoss() { const m = { mass: hero.mass, level: hero.level }, r = run; setTimeout(() => { if (run !== r || !hero || !hero.alive) return; fadeTo = 0; setTimeout(() => { if (run !== r || !hero) return; makeWorld('fall'); enterHero(m); run.boss = 0; run.next = run.kills + 7; hud.boss(null); fade = 0; fadeTo = 1; audio.music(pickTrack()); }, 1200); }, 5200); }

// ─── 編む ───
const busy = () => !hero || !hero.alive || hero.casting;
function sync() { hands.sync(weave); const s = weave.stages[0], shaped = weave.points && weave.matterOf(s) === 'solid' && (s.vessel === 'bolt' || s.vessel === 'orbit'); hands.vessel = s.vessel; hands.big = shaped ? s.big || 0 : 0; hands.setMatter(shaped ? weave.shapeOf(s) : null, topKey()); }
function changed() { slot = -1; sync(); lastAct = lastKey = clock; }
const third = () => vb > .5;
function setView(v) { save.view = v; keep(); $('#viewSel').value = v; }
// 起こり：足元から魔力の筋が立ちのぼり、掌へ巻き込まれていく
function kindle(k, n) { lastAct = lastKey = clock; const t3 = third(), f = V(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize(), p = V(hero.x * S, 0, hero.y * S); if (!t3) p.addScaledVector(f, 2.3); fx.onset(k, p, t3 ? 2 : 1.7, () => hands.corePos(), n); }
function add(i) {
  if (mode !== 'play' || busy()) return; const k = PK[i], fresh = weave.spent; if (fresh) hands.clear(); if (!weave.add(k)) { audio.play('crack', null, { v: .3 }); return; }
  slot = -1; const n = weave.points; sync(); hands.add(k, n, fx); kindle(k, 3); hud.key(i); audio.play(k, null, { v: .26 + n * .035, rate: 1.12 + n * .035, wet: .5, file: 'add' }); audio.play('hit', null, { v: .16, rate: 1.4 }); note('add', k);
}
function vessel(d) { if (mode !== 'play' || busy()) return; weave.turnVessel(d); changed(); hands.setPose('charge', .22); audio.play('chain', null, { v: .3, rate: 1.4, file: 'turn' }); note('vessel', weave.cur.vessel); }
function resize_(d) { if (mode !== 'play' || busy()) return; const n = weave.turnSize(d); if (n === null) return; slot = -1; sync(); lastAct = lastKey = clock; hands.heat = 1; audio.play('forge', null, { v: .32 + n * .12, rate: 1.35 - n * .28 }); fx.shock(hands.ringPos(), .9 + n * .5, .02 + n * .01, .35); }
function chain() { if (mode !== 'play' || busy()) return; if (!weave.points || !weave.chain()) return; changed(); hands.setPose('guard', .4); audio.play('chain', null, { v: .6, file: 'open' }); audio.play('ward', null, { v: .22 }); fx.shock(hands.ringPos(), 1.2, .03, .4); note('chain'); }
function undo() { if (mode !== 'play' || busy()) return; weave.undo(); changed(); audio.play('phase', null, { v: .25, rate: .8, file: 'undo' }); }
function recallSlot(i) { if (mode !== 'play' || busy()) return; hands.clear(); if (!weave.load(save.slots[i])) return; sync(); slot = i; let n = 0; for (const s of weave.stages) for (const k in s.p) for (let j = 0; j < s.p[k]; j++) { hands.add(k, ++n, fx); if (!j) kindle(k, 2); } audio.play('ward', null, { v: .4 }); audio.play(topKey(), null, { v: .35, wet: .5 }); note('slot'); }
function engrave(i) { if (!weave.points) return; save.slots = save.slots.slice(); save.slots[i] = weave.save(); keep(); hud.slots(save.slots.map(nameOf)); slot = i; audio.play('wall', null, { v: .5, file: 'engrave' }); hud.feed(`「${weave.name()}」を刻んだ`); }
const topKey = () => { const p = weave.stages[0].p; let b = 'motion', n = 0; for (const k in p) if (p[k] > n) { n = p[k]; b = k; } return b; };
const heldT = {};
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && mode !== 'play') { if (e.code === 'Enter' && mode === 'title') $('#start').click(); return; } const c = e.code; if (mode === 'pause' && c === 'Escape' && !e.repeat) { return; }
  if (mode !== 'play') return; if (['Tab', 'Space', 'KeyF', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(c) || e.ctrlKey) e.preventDefault(); if (e.repeat) return; held[c] = 1;
  if (c === 'Escape') pause(true); else if (c.startsWith('Digit') && +c[5] >= 1 && +c[5] <= 6) add(+c[5] - 1); else if (c === 'KeyQ') vessel(-1); else if (c === 'KeyE') vessel(1); else if (c === 'KeyR') chain(); else if (c === 'Tab') undo();
  else if (c === 'KeyT' && !busy()) { if (weave.turnThen()) { changed(); audio.play('chain', null, { v: .3 }); } } else if (c === 'KeyG' && !busy()) { const solid = weave.turnMatter() === 'solid'; changed(); audio.play(solid ? 'forge' : 'glass', null, { v: solid ? .5 : .3, rate: 1.25, file: solid ? 'draw' : undefined }); } else if (c === 'KeyH' && !busy()) { if (weave.turnPath()) { changed(); audio.play('dash', null, { v: .3 }); } }
  else if (c === 'KeyB') setView(save.view === 'third' ? 'first' : 'third'); else if (c === 'KeyF') held.det = 1; else if (c === 'KeyY') callBack(); else if (c === 'Space') held.dodge = 1; else if (c === 'Enter' && lesson) begin('arena'); else if ('ZXCV'.includes(c[3]) && c.length === 4) { heldT[c] = performance.now(); run.slotT = clock; }
});
addEventListener('keyup', e => { const c = e.code; held[c] = 0; if (heldT[c]) { const long = performance.now() - heldT[c] > 550; heldT[c] = 0; if (mode === 'play') { const i = 'ZXCV'.indexOf(c[3]); long ? engrave(i) : recallSlot(i); } } });
addEventListener('blur', () => { for (const k in held) held[k] = 0; fire = false; });
addEventListener('mousemove', e => { if (mode !== 'play') return; if (!document.pointerLockElement && !(e.buttons & 1) && !P3.free) return; const k = .0021 * save.sens, x = clamp(e.movementX, -300, 300), y = clamp(e.movementY, -300, 300); yaw -= x * k; pitch = clamp(pitch - y * k, -1.35, 1.35); look.x += x; look.y += y; });
addEventListener('mousedown', e => { if (mode !== 'play' || e.target !== $('#view')) return; if (!document.pointerLockElement) lock(); if (e.button === 1) { e.preventDefault(); callBack(); return; } if (e.button === 0) { fire = true; tap = clock + .3; } else if (e.button === 2) chain(); });
addEventListener('mouseup', e => { if (e.button === 0) fire = false; }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (mode === 'play') resize_(e.deltaY > 0 ? -1 : 1); }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'play' && !P3.auto && !P3.free) pause(true); });

// ─── 狙い：視線の先の地面。照準のすぐそばに敵がいれば、手が少しだけ導かれる ───
function aimAt() {
  const f = V(0, 0, -1).applyQuaternion(cam.quaternion), p = cam.position, cx = p.x / S, cy = p.z / S, fl = Math.hypot(f.x, f.z) || 1, back = ((hero.x - cx) * f.x + (hero.y - cy) * f.z) / fl; let d = f.y < -.01 ? Math.min(62, -p.y / f.y * fl) : 62; d = Math.max(d, back * S + 1.2); const a = Math.atan2(f.z, f.x); let tx = cx + Math.cos(a) * d / S, ty = cy + Math.sin(a) * d / S, on = null, bs = .085;
  for (const u of w.units) { if (!u.alive || u === hero || !SIM.visibleTo(hero, u)) continue; const dx = u.x - cx, dy = u.y - cy, q = Math.hypot(dx, dy); if (q * S > 60 || (dx * f.x + dy * f.z) / fl < back) continue; let da = Math.atan2(dy, dx) - a; da = Math.atan2(Math.sin(da), Math.cos(da)); const h = u.boss ? 3.1 : 1.1, el = Math.atan2(h - p.y, q * S) - pitch, e = Math.max(0, Math.hypot(da, el * .55) - (u.boss ? 2.4 : .5) / (q * S)); if (e < bs) { bs = e; on = u; } }
  if (on && weave.stages[0].vessel !== 'wall') { const q = Math.hypot(on.x - hero.x, on.y - hero.y), lead = weave.stages[0].vessel === 'bolt' ? q / 900 : 0; tx = on.x + on.vx * lead * .7; ty = on.y + on.vy * lead * .7; } return { tx, ty, on };
}
let target = null;
function control(dt) {
  const ix = hero.input, a = -yaw - Math.PI / 2, f = (held.KeyW ? 1 : 0) - (held.KeyS ? 1 : 0), r = (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0); ix.mx = Math.cos(a) * f - Math.sin(a) * r; ix.my = Math.sin(a) * f + Math.cos(a) * r;
  guardDo(guard.step(w, hero, !!(held.ShiftLeft || held.ShiftRight), dt, SIM)); if (guard.on) { ix.mx *= GD.slow; ix.my *= GD.slow; }
  const t = aimAt(); target = t.on; ix.tx = t.tx; ix.ty = t.ty; ix.aim = Math.atan2(t.ty - hero.y, t.tx - hero.x); ix.dodge = !!held.dodge; ix.detonate = !!held.det; if (held.det) audio.play('chain', null, { v: .5 }); held.dodge = held.det = 0; ix.recall = false; ix.slot = 0; ix.cast = false;
  // tap：短く叩いただけのクリックも、詠唱の直前のクリックも、少しの間覚えておいて必ず放つ
  if (!guard.on && (fire || clock < tap) && !hero.casting && weave.points && hero.slotCd[0] <= 0 && hero.dashT <= 0) { if (info.cost > hero.mp) { if (clock - (run.dry || 0) > .9) { run.dry = clock; audio.play('crack', null, { v: .45, file: 'dry' }); if (clock - (run.dryT ?? -99) > 6) { run.dryT = clock; hud.feed('魔力が足りない'); } } } else { hero.spells[0] = SIM.normRecipe(weave.recipe()); ix.cast = true; tap = -1; } }
}

// ─── 起きたことを、光と音にする ───
const at = (e, y = 1.15) => V(e.x * S, y, e.y * S), FHIT = k => k + 'Hit';
const unit = id => SIM.unitById(w, id), isMe = id => hero && id === hero.id;
const WHISPER = ['……あれが、{n}か', '{n}の紋を見たら、退け', '近づくな。{n}だ', 'また一人、{n}に散らされた', '{n}……名は、覚えた'];
function handPos(u) { if (!u) return null; if (hero && u.id === hero.id) return hands.muzzle(); const m = mages.get(u.id); return m ? m.handPos() : null; }
function onEvent(e) {
  switch (e.type) {
    case 'chant': { const me = isMe(e.id), u = unit(e.id), n = e.parts; if (me) { audio.play('charge', null, { v: .26 + n * .035, rate: clamp(1.35 / Math.max(.2, e.t), .9, 3.2), wet: .3, file: 'charge' }); zoom = .25; lastAct = clock; audio.sweeten('gather', null, .8); if (hands.mat) audio.play('forge', null, { v: .55, rate: clamp(.55 / Math.max(.2, e.t), .8, 1.7), file: 'forge' }); const pp = V(hero.x * S, .07, hero.y * S); fx.circle(['base', e.a, ...(e.b !== 'none' ? [e.b] : [])], pp, 1.5 + n * .16, col(e.col), { life: e.t + .4, open: .6, light: 9, gain: 1.05, follow: () => hero && V(hero.x * S, .07, hero.y * S) }); break; }
      const m = mages.get(e.id); if (!m || !u) break; m.castCol = e.col; tags.set(e.id, { ...(tags.get(e.id) || {}), chant: e.name, col: e.col, cT: e.t + .9 }); const dir = V(Math.cos(u.aim), 0, Math.sin(u.aim)); if (m.seen > .3) fx.circle(['base', e.a, ...(e.b !== 'none' ? [e.b] : [])], m.handPos(), .55 + n * .1, col(e.col), { dir, life: e.t + .45, open: .55, follow: () => mages.has(e.id) ? m.handPos() : null, light: 26 }); audio.play('charge', at(u), { v: .4, rate: clamp(1.35 / Math.max(.2, e.t), .9, 3), file: 'charge', key: 'ch' + e.id }); break; }
    case 'cast': { const me = isMe(e.id), m = mages.get(e.id), u = unit(e.id), p = me ? null : at(u || e), v = me ? .75 : .7; if (m) m.throwT = 1; audio.play(e.a, p, { v, file: e.a }); { const m2 = { motion: 'flame', divide: 'spark' }; for (const q of new Set([e.a, e.b])) if (m2[q]) audio.play(m2[q], p, { v: v * .65, key: m2[q] + (me ? 'm' : '') }); } if (e.b !== 'none' && e.b !== e.a) audio.play(e.b, p, { v: v * .6, file: e.b, delay: .03 }); if (e.rtype === 'bolt') audio.play('dash', p, { v: v * .5, key: 'dsh' + (me ? 'm' : '') });
      if (me) { run.casts++; lastAct = clock; if (weave.stages[0].vessel === 'body') audio.sweeten('aura', null, 1); for (const s of weave.stages) for (const q in s.p) if (s.p[q] >= 2) world.answer(q, s.p[q] * .33); const q = hands.muzzle(V()), K = third() ? 2.2 : 1, solid = !!hands.mat; hands.loose(weave.stages[0].vessel); hands.kick = 1; const pts = weave.points, c = PCOL[e.a], f = V(0, 0, -1).applyQuaternion(cam.quaternion); fx.trauma = Math.min(1, fx.trauma + .1 + pts * .055); zoom = .35 + pts * .07; { const ft = V(hero.x * S, .1, hero.y * S); fx.debris.release(ft, f); avatar.gust(f, -60 - pts * 14); fx.burst(ft, col('#2c2a34'), 9, { type: T.SMOKE, speed: 4, up: .25, gain: .13, life: 1.5, size: .8, end: 2.4, drag: 2.4 }); fx.ringWave(ft, c, 2.2 + pts * .3, .5, { alpha: .6 }); if (solid) { audio.play('steel', null, { v: .4, rate: 1.25 - (weave.stages[0].big || 0) * .25, file: 'steel' }); audio.play('whoosh', null, { v: .6, rate: 1 - (weave.stages[0].big || 0) * .2, file: 'whoosh' }); } } fx.shock(q, 2 + pts * .35, .03 + pts * .006, .42); fx.burst(q, c, solid ? 14 : 20 + pts * 9, { speed: 9, dir: f, cone: .75, size: .022 * K, life: .7, gain: solid ? 1.5 : third() ? 2.2 : 3.4, drag: 2, spread: third() ? .22 : 0 }); if (e.b !== 'none') fx.burst(q, PCOL[e.b], 14, { speed: 6, dir: f, cone: 1, size: .02 * K, life: .8, gain: solid ? 1.3 : 2.6, drag: 2, spread: third() ? .2 : 0 }); fx.add({ life: .28, up: k => fx.light(q, c, 60 * (1 - k), 22) }); { const nm = P3.auto ? e.name : weave.name(); if (nm !== run.last && !lesson) { run.last = nm; hud.spell(nm, D.inks[D.principles[e.a].ink].hex); } } weave.spent = true; hands.regrow(); if (save.voice) audio.say(weave.name()); audio.play('hit', null, { v: .3 + pts * .05, rate: .8 }); note('cast', weave); } else if (p) { const q = m && m.handPos(); if (q) { fx.burst(q, col(e.col), 18, { speed: 7, dir: V(Math.cos(e.aim), 0, Math.sin(e.aim)), cone: .7, size: .04 }); } } break; }
    case 'misfire': { const me = isMe(e.id), p = me ? hands.corePos().clone() : at(e); if (me) { hands.setPose('recoil', .8); hands.kick = 1.4; hud.spell('暴発', '#ff3038'); fx.trauma = .8; hurt = 1; weave.spent = true; hands.regrow(); for (let i = 0; i < 9; i++) fx.arc(p, p.clone().add(V(rnd(-1, 1), rnd(-.6, .7), rnd(-1, 1))), col('#ff3038'), { w: .012, life: rnd(.2, .5) }); fx.burst(p, col('#ff3038'), 60, { speed: 4, size: .02 }); note('misfire'); } else fx.blast(p, col('#ff3038'), 'convert', 'divide', 1); audio.play('glass', me ? null : p, { v: .8, file: 'crack' }); audio.play('boom', me ? null : p, { v: .7, rate: 1.3 }); break; }
    case 'activate': { const p = at(e, e.rtype === 'field' ? .5 : 1), r = clamp(e.r * S * .42, .7, 3.4); if (e.deploy === 'burst') { fx.flavor(e.a, p, r * .7, 1.2); if (e.b !== 'none') fx.flavor(e.b, p, r * .7, .7); fx.ringWave(p, col(e.col), e.r * S * 1.5, .7); fx.shock(p, e.r * S * 1.3, .03, .6); world.blast(p, .55); audio.play(e.a, p, { v: .7, file: FHIT(e.a) }); } else { fx.blast(p, col(e.col), e.a, e.b, r); fx.circle(['base', e.a], V(p.x, .09, p.z), e.r * S, col(e.col), { life: .9, open: .16 }); world.blast(p, r > 2 ? 1.3 : .8); audio.play(r > 2 ? 'bigBoom' : 'boom', p, { v: .85, file: r > 2 ? 'bigBoom' : 'boom', ref: 8 }); audio.play(e.a, p, { v: .6, file: FHIT(e.a) }); } break; }
    case 'beam': { const me = isMe(e.id), u = unit(e.id), a = me ? hands.ringPos().clone().add(V(third() ? 0 : .34, third() ? 0 : -.16, 0).applyQuaternion(cam.quaternion)) : handPos(u) || V(e.x1 * S, 1.3, e.y1 * S), b = V(e.x2 * S, 1.05, e.y2 * S); spells.impact(b, V().subVectors(b, a).setY(0)); fx.beam(a, b, col(e.col), Math.max(.16, e.w * S * .5), e.a, e.b === 'none' ? null : e.b, me && !third()); audio.play('beam', me ? null : a, { v: me ? .85 : .8, file: me ? 'beam' : 'beam2', ref: 11, gap: .12, wet: .4 }); audio.play('thunder', b, { v: .3, rate: 1.7, gap: .12 }); break; }
    case 'hit': { const p = at(e, 1.2), me = isMe(e.owner), mine = isMe(e.target), pw = clamp(e.dmg / 34, .15, 1), tm = mine ? avatar : mages.get(e.target); if (mine && guard.on) { guardDo(guard.take(hero, e.dmg, { x: hero.x - (e.vx || 0) * GD.r, y: hero.y - (e.vy || 0) * GD.r, vx: e.vx, vy: e.vy, a: e.a })); break; } if (e.matter === 'solid') { spells.mark(e); audio.play('steel', p, { v: .6, rate: rnd(.85, 1.15), gap: .06 }); } if (tm && tm.hit) tm.hit(e.vx || 0, e.vy || 0, .35 + pw * .65); if (pw > .3) fx.debris.burst(V(p.x, .1, p.z), 5, { speed: 4, size: .1 }); fx.burst(p, col(e.col), 10 + pw * 16, { speed: 11, dir: V(e.vx || 0, .15, e.vy || 0), cone: .55, size: .05, life: .6, gain: 4, drag: 2 }); if (me && !mine) { fx.trauma = Math.min(1, fx.trauma + .10 + pw * .22); if (clock > stopT) { stopT = clock + .22; ts = .12; tsHold = .025 + pw * .05; } } fx.flavor(e.a, p, .65, .55); if (e.b !== 'none' && e.b !== e.a) fx.flavor(e.b, p, .5, .35); fx.burst(p, col('#ffffff'), 8, { speed: 7, life: .25, size: .04, gain: 4 }); fx.add({ life: .22, up: k => fx.light(p, col(e.col), 60 * (1 - k), 16) }); audio.play('hit', mine ? null : p, { v: .55, gap: .05 }); audio.play(e.matter === 'solid' ? 'crack' : e.a, p, { v: .4, file: FHIT(e.a), gap: .07, key: 'h' + e.a });
      if (me && !mine) { hud.hit(); const t = tags.get(e.target) || {}; t.see = 2.2; tags.set(e.target, t); } if (mine) { const s = clamp(e.dmg / 22, .15, 1); hurt = Math.max(hurt, s); fx.trauma = Math.min(1, fx.trauma + s * .55); audio.play('hurt', null, { v: .5 + s * .4, file: s > .6 ? 'hurt' : undefined, gap: .09 }); const o = unit(e.owner), q = o || e; hud.hurt(Math.atan2(q.y - hero.y, q.x - hero.x) + yaw + Math.PI / 2); } break; }
    case 'kill': onKill(e); break;
    case 'zone': { const p = at(e, .6); if (e.kind === 'field') { audio.play('ward', p, { v: .4, file: e.rtype === 'bulwark' ? 'ward' : 'open' }); } else if (e.kind === 'wall') { if (e.matter === 'solid') audio.play('plate', p, { v: .6, rate: .7, delay: .16 }); audio.play(e.matter === 'solid' ? 'wall' : 'ward', p, { v: .8, file: e.matter === 'solid' ? 'wall' : 'ward' }); } else audio.play('chain', p, { v: .5, file: 'draw' }); break; }
    // 結界と壁は、描く側（spells）が崩す。ここで直に鳴らすのは、折れた周回の刃だけ
    case 'wardBreak': { spells.broke(e); if (!e.big && e.r === 14) { const p = at(e, 1.2); fx.burst(p, col('#ffd9a0'), 20, { speed: 9, size: .03, gain: 4, grav: 7, life: .6 }); audio.play('steel', p, { v: .7, rate: .8 }); } break; }
    case 'clash': case 'cancel': case 'pierce': case 'fuse': case 'enchant': case 'resonate': { const p = at(e, 1.2), c = col(e.col);
      if (e.gate) { // 光が鋼を抜ける
        spells.pierced(e); const d = V(e.vx, 0, e.vy).normalize(); audio.play('sear', p, { v: .8, file: 'pierce', gap: .06 }); fx.burst(p, col('#ffc070'), 26, { speed: 8, dir: d.clone().negate(), cone: .8, size: .03, gain: 4, grav: 8, life: .8 }); fx.burst(p, c, 24, { speed: 13, dir: d, cone: .22, size: .05, gain: 3, life: .4, drag: 2 }); fx.add({ life: .5, up: k => fx.light(p, col('#ff9a4a'), 45 * (1 - k), 12) }); if (isMe(e.owner) && !run.gate) { run.gate = 1; hud.feed('光は、鋼の殻を抜ける'); } break; }
      if (e.type === 'clash') { fx.shock(p, 3.4, .03, .4); fx.shake(p, .25); audio.play('steel', p, { v: .6, rate: .9, gap: .06 }); fx.burst(p, col('#fff2d8'), 26, { speed: 13, size: .035, life: .5, grav: 6 }); } fx.burst(p, c, 16, { speed: 9, size: .05 }); if (e.col2) fx.burst(p, col(e.col2), 14, { speed: 8, size: .05 }); fx.ringWave(p, c, 1.6, .35, { y: 1.2, thin: 1 }); fx.add({ life: .2, up: k => fx.light(p, c, 70 * (1 - k), 18) }); audio.play(e.type === 'clash' ? 'crack' : e.type === 'resonate' ? 'ward' : 'hit', p, { v: .6 }); break; }
    case 'absorb': case 'catch': case 'drain': { const p = at(e, 1.2); if (e.kind === 'bulwark' || e.kind === 'solid') { spells.mark(e); break; } fx.gather(p, col(e.col || '#b784ff'), 16, 1.6, .4); audio.play('drain', p, { v: .4, file: 'drain', gap: .12 }); break; }
    case 'ricochet': case 'splat': case 'fizzle': case 'phased': fx.burst(at(e, 1.1), col(e.col), e.type === 'fizzle' ? 8 : 18, { speed: 4, size: .045, grav: 4 }); if (e.type === 'splat') { fx.scorch(at(e, 0), .7, col(e.col), 12); audio.play('hit', at(e), { v: .45, rate: .8 }); } break;
    case 'buff': { const p = at(e, .1), c = col(e.col), me = isMe(e.id); fx.circle(['base', e.kind], V(p.x, .1, p.z), 1.5, c, { life: 1.1, light: 20 }); fx.gather(V(p.x, 1, p.z), c, 40, 2.4, .7); audio.play(e.kind, me ? null : p, { v: .5, file: e.kind }); break; }
    case 'heal': if (Math.random() < .3) fx.burst(at(e, .8), PCOL.grow, 3, { type: T.PETAL, speed: 1.4, up: 1, size: .07, life: 1.3, spread: .4, gain: 1.4 }); break;
    case 'chainBlast': fx.arc(V(e.x1 * S, 1.2, e.y1 * S), V(e.x2 * S, 1.2, e.y2 * S), col(e.col), { w: .07, life: .4 }); break;
    case 'decoyPop': fx.flavor('phase', at(e, 1.2), 1.3); audio.play('phase', at(e), { v: .6, file: 'phaseHit' }); break;
    case 'dodge': { const me = isMe(e.id), p = at(e, 1); if (me) { zoom = 1; audio.play('dash', null, { v: .55, file: 'dash' }); audio.sweeten('cloak', null, .4); note('dodge'); } else { fx.burst(p, col(D.inks[e.ink].hex), 26, { type: T.GLOW, speed: 2, size: .22, life: .5, spread: .4, gain: 1 }); audio.play('dash', p, { v: .4, file: 'cloak' }); } break; }
    case 'strikeWarn': audio.play('charge', at(e, 1), { v: .5, rate: .8, ref: 14, file: 'strikeWarn' }); if (hero && Math.hypot(e.x - hero.x, e.y - hero.y) < e.r + 60) hud.feed('空が、こちらを見ている'); break;
    case 'strike': { const p = at(e, 0), d = p.distanceTo(cam.position); fx.strike(p, e.r * S); world.blast(V(p.x, 1, p.z), 1.6); if (guard.on && hero && Math.hypot(e.x - hero.x, e.y - hero.y) < e.r) guardDo(guard.take(hero, 60, { x: hero.x, y: hero.y - GD.r })); audio.play('thunder', V(p.x, 4, p.z), { v: 1, ref: 24, far: 400, wet: .5, file: 'thunder', key: 'thunderbolt' }); audio.hush(d < 30 ? 2.8 : 1.2); break; }
    case 'pickup': if (hero && Math.hypot(e.x - hero.x, e.y - hero.y) < 170) audio.play('mote', null, { v: .10, rate: rnd(.8, 1.25), gap: .07, wet: .6 }); break;
    case 'level': if (isMe(e.id)) { fx.circle(['base', 'great'], V(hero.x * S, .1, hero.y * S), 3.4, col(inkHex()), { life: 2, light: 30 }); audio.play('ward', null, { v: .5, rate: .75, file: 'growHit' }); if (e.capUp) hud.feed(`制御が ${e.cap} に広がった`); } break;
    case 'surge': fx.burst(at(e, .3), col('#ffe9b0'), 60, { speed: 7, up: 2.2, size: .07, life: 1.8, grav: 2 }); fx.ringWave(at(e, .1), col('#ffd36a'), 6, 1.2); audio.play('grow', at(e), { v: .4, rate: .6 }); break;
    case 'sever': fx.burst(at(e, 1.1), col('#d9cfbd'), 8, { size: .03 }); break;
    case 'detonate': if (isMe(e.id)) hands.setPose('bind', .3); break;
    case 'bossLearn': hud.notice(`${D.craft.vessels[e.vessel].name}は、読まれた`, '術の形を変えろ'); audio.play('toll', at(e, 3), { v: .7, rate: 1.4 }); break;
    case 'bossDecoy': fx.flavor('phase', at(e, 3), 3, 2); audio.play('phase', at(e, 3), { v: .8, rate: .6, file: 'phase' }); break;
    case 'node': if (isMe(e.id) && e.k) { hud.feed(`${D.principles[e.k].name}の節点　${D.principles[e.k].kanji}の術が深まる`); audio.play('ward', null, { v: .3, rate: .6 }); } break;
  }
}
function tomb(x, z, hex) { const t = world.addTomb(x, z, rnd(.36, .5), 0, hex); tombs.push(t); if (tombs.length > 26) { const o = tombs.shift(); world.root.remove(o); o.traverse(q => { if (q.geometry) q.geometry.dispose(); }); world.graves = world.graves.filter(g => g.g !== o); } }
function onKill(e) {
  const hex = D.inks[e.ink].hex, p = at(e, 1.1), mine = isMe(e.killer), me = isMe(e.victim), m = mages.get(e.victim), boss = m instanceof Boss; if (m) { mages.delete(e.victim); m.die(fx, q => tomb(q.x, q.z, hex)); }
  if (me) { dead = .01; if (avatar && third()) { const av = avatar; hands.mount(null); hands.g.visible = false; avatar = null; av.die(fx); } const fd = V(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize(); tomb(p.x + fd.x * 3, p.z + fd.z * 3, hex); hands.setPose('recoil', 9); fire = false; ts = .22; tsHold = 1.4; hurt = 1; audio.play('bigBoom', null, { v: .55, rate: .7 }); audio.play('toll', null, { v: .8, delay: .5, file: 'toll' }); audio.hush(6, .05); audio.muffle(true); const k = e.killerName, best = run.kills; if (best > save.best) { save.best = best; } keep(); $('#deathBy').textContent = k ? `${k}「${e.winCry || '……'}」` : '空に、撃たれた'; $('#deathStat').textContent = `散らした術者 ${run.kills}　放った術 ${run.casts}　最多 ${save.best}`; setTimeout(() => { if (dead) { mode = 'dead'; $('#death').hidden = false; document.exitPointerLock && document.exitPointerLock(); } }, 2600); return; }
  fx.shock(p, 7, .05, .9); fx.ringWave(V(p.x, .07, p.z), col(hex), 7, 1.2); fx.flavor('phase', p, 1.2, .6); audio.play('dust', p, { v: .8, ref: 9 }); world.blast(p, .7);
  if (mine) { run.kills++; hud.hit(true); ts = .16; tsHold = boss ? 1.1 : .2; stopT = clock + .4; audio.play('toll', null, { v: .42, rate: 1 + Math.min(run.kills, 12) * .012, file: 'kill' }); audio.hush(boss ? 6 : 1.9); if (boss) hud.notice(e.victimName, e.deathCry || '');
    if (boss) { save.stage = Math.min(D.bosses.length - 1, save.stage + 1); keep(); fromBoss(); } else { const next = run.next || 7; if (!run.boss && !lesson && run.kills >= next && bossDue <= 0) bossDue = 4.5; const by = w.units.filter(u => u.alive && u.bot && u !== hero && mages.has(u.id)).sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y))[0]; if (by && run.kills % 4 === 3) { const t = tags.get(by.id) || {}; t.say = WHISPER[(run.kills + (Math.random() * 2 | 0)) % WHISPER.length].replace('{n}', hero.name); t.sT = 4; tags.set(by.id, t); } }
  }
}

// ─── 手ほどき：六つの所作だけ ───
const LESSON = [
  ['<b>1</b> を押す<small>「動」が指に宿る。手の中を見よ</small>', (t, k) => t === 'add' && k === 'motion'],
  ['人形へ向け、<b>左クリック</b><small>編んだものは、放たねばならない</small>', t => t === 'cast'],
  ['<b>3</b> を三度、<b>1</b> を一度<small>「分」と「動」。混ざれば、別のものになる</small>', () => (weave.stages[0].p.divide || 0) >= 3 && (weave.stages[0].p.motion || 0) >= 1],
  ['<b>E</b> で器を「線」に替え、放つ', (t, x) => t === 'cast' && x.stages[0].vessel === 'ray'],
  ['<b>Q</b> で「弾」へ。<b>1</b> → <b>R</b> → <b>3</b> <b>3</b> 、放つ<small>「弾」が触れた所で、「円」が開く</small>', (t, x) => t === 'cast' && x.stages.length > 1],
  ['<b>Space</b> でかわす<small>空が赤く描かれたら、そこに雷が落ちる</small>', t => t === 'dodge'],
  ['重ねすぎれば、手の中で砕ける<small>「制御」を超えた術は暴発する。六つの原理と六つの器を試したら <b>Enter</b> で儀式場へ</small>', () => false]
];
function note(t, x) { if (!lesson) return; const L = LESSON[lesson.i]; if (L && L[1](t, x) && !lesson.wait) lesson.wait = lesson.i === 0 || lesson.i === 2 ? .25 : .9; }

// ─── 毎フレーム ───
function syncUnits(dt) {
  const ids = new Set(); for (const u of w.units) { if (!u.alive || u === hero) continue; ids.add(u.id); let m = mages.get(u.id); if (!m) { m = u.boss ? new Boss(u, scene) : new Mage(u, scene); mages.set(u.id, m); if (mode === 'play' && !u.dummy && w.t > 6) fx.circle(['base', 'phase'], V(u.x * S, .1, u.y * S), 1.8, col(D.inks[u.ink].hex), { life: 1.6, light: 26 }); } const vis = !hero || SIM.visibleTo(hero, u); m.update(u, dt, clock, fx, vis);
    const t = tags.get(u.id) || {}, q = Math.hypot(u.x - cam.position.x / S, u.y - cam.position.z / S) * S; if (t.cT > 0) t.cT -= dt; if (t.see > 0) t.see -= dt; if (t.sT > 0) t.sT -= dt; const on = target === u || t.see > 0; hud.tag(u, cam, mode === 'play' && vis && q < 55 && (on || (t.cT > 0 && q < 20) || t.sT > 0) ? { y: u.boss ? 7.4 : 2.3, name: on && !u.boss, chant: t.cT > 0 && (on || q < 20) ? t.chant : '', col: t.col, say: t.sT > 0 ? t.say : '' } : null); }
  for (const [id, m] of mages) if (!ids.has(id)) { m.free(); mages.delete(id); } hud.clean(ids);
}
function frame(now, forced) {
  const raw = forced ?? Math.min(.05, (now - last) / 1000 || .016); last = now; if (mode === 'pause' || mode === 'load') { if (mode === 'pause') draw(0); return; }
  if (tsHold > 0) tsHold -= raw; else ts = damp(ts, bossDue < 0 ? .25 : 1, 5, raw); const dt = raw * ts; clock += dt; U.t.value = clock;
  if (hero && hero.alive && mode === 'play') { if (P3.auto) { SIM.autoThink(w, hero, dt); yaw = damp(yaw, yaw + Math.atan2(Math.sin(-hero.aim - Math.PI / 2 - yaw), Math.cos(-hero.aim - Math.PI / 2 - yaw)), 9, raw); } else control(raw); }
  const pick = Math.max(1, Math.ceil(dt / .034)); for (let i = 0; i < pick; i++) { affinity.before(w, dt / pick); SIM.step(w, dt / pick); affinity.after(w); } if (w.boss && w.boss.alive && hero && hero.alive) hero.mp = Math.min(SIM.maxMp(hero), hero.mp + BOSS_MP * dt);  if (lesson && hero) { hero.hp = hero.maxHp; }
  // 目の位置
  if (hero && mode !== 'title') {
    const sp = Math.hypot(hero.vx, hero.vy) * S, mv = hero.alive ? sp : 0; bob += mv * raw * .95; const s = Math.floor(bob / Math.PI); if (s !== step && mv > 1) { step = s; audio.play('hit', null, { v: .07, rate: .5, key: 'step', wet: .5 }); } if (dead) dead = Math.min(1, dead + raw * .45); eyeH = damp(eyeH, dead ? (vb > .5 ? 1.5 : .35) : 1.62, dead ? 2.4 : 9, raw); const sh = fx.trauma ** 2 * (save.calm ? .3 : 1), n = k => Math.sin(clock * 47 * k + k * 9) * Math.sin(clock * 31 * k);
    cam.position.set(hero.x * S, eyeH + Math.abs(Math.sin(bob)) * .035 * Math.min(1, mv / 6), hero.y * S); const strafe = (hero.vx * -Math.sin(-yaw - Math.PI / 2) + hero.vy * Math.cos(-yaw - Math.PI / 2)) * S;
    cam.rotation.set(pitch + n(1.1) * sh * .035 + kick, yaw + n(.9) * sh * .035, n(1.3) * sh * .05 - strafe * .0022 + dead * (vb > .5 ? .12 : .5)); shoulder(raw); kick = damp(kick, 0, 9, raw); zoom = damp(zoom, 0, 4.2, raw); const fov = 72 + zoom * 9 + (hero.casting ? -4 * clamp(hero.casting.t / hero.casting.total, 0, 1) : 0); if (Math.abs(cam.fov - fov) > .02) { cam.fov = fov; cam.updateProjectionMatrix(); }
  } else { const a = clock * .035, r = world.R * .62; cam.position.set(Math.cos(a) * r, 2.6, Math.sin(a) * r); cam.lookAt(0, 9, 0); }
  cam.updateMatrixWorld(true); world.update(dt, cam, clock); fx.debris.update(dt, hero ? V(hero.x * S, 0, hero.y * S) : V());
  const evs = w.events.splice(0); for (const e of evs) if (mode !== 'title' || e.type === 'kill') { try { onEvent(e); } catch (x) { P3.errors.push(e.type + ': ' + x.message); console.error(e.type, x); } }
  // 出来事を先に読む：散った者の姿は、崩れる演出へ渡してから片づける
  spells.me = hero && hero.id; (spells.eye ||= V()).set(0, 0, -1).applyQuaternion(cam.quaternion); syncUnits(dt); spells.step(w, dt, clock, o => !hero || SIM.visibleSpell(hero, o), handPos, hero && !third() && hero.id);
  if (hero && hands && mode !== 'title') play(raw, dt); fx.update(dt); audio.listener(cam, V(0, 0, -1).applyQuaternion(cam.quaternion)); fade = damp(fade, fadeTo, 3.4, raw); draw(raw);
}
// 肩越しの目：右肩の後ろ。体には少し遅れて付き、墓標に当たれば寄る
function shoulder(raw) {
  vb = damp(vb, save.view === 'third' ? 1 : 0, 15, raw); if (vb > .995) vb = 1; if (vb < .005) vb = 0; const e = 1 - Math.exp(-15 * raw); lagX += (hero.x - lagX) * e; lagY += (hero.y - lagY) * e; if (Math.hypot(hero.x - lagX, hero.y - lagY) > 260) { lagX = hero.x; lagY = hero.y; }
  if (!vb) return; const c = hero.casting, k = c ? clamp(c.t / c.total, 0, 1) : 0, f = V(0, 0, -1).applyQuaternion(cam.quaternion), rt = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize(), pv = V(lagX * S, dead ? eyeH : 2.12, lagY * S), side = .92, want = dead ? 5.4 : w.boss ? 4.5 : 3.9; camD = damp(camD, want - k * .75 + zoom * .55, 7, raw);
  // 遮る物
  let d = camD; for (let i = 1; i <= 12; i++) { const q = camD * i / 12, x = (pv.x + rt.x * side - f.x * q) / S, y = (pv.z + rt.z * side - f.z * q) / S; if (Math.hypot(x, y) > w.R - 8 || w.rocks.some(o => Math.hypot(o.x - x, o.y - y) < o.r + 7)) { d = Math.max(.9, camD * (i - 1) / 12); break; } }
  shoulder.d = d < (shoulder.d ?? d) ? d : damp(shoulder.d ?? d, d, 5, raw); pv.addScaledVector(rt, side).addScaledVector(f, -shoulder.d); pv.y = Math.max(.35, pv.y) + Math.max(0, 2.4 - shoulder.d) * .62; /* 追い詰められたら、頭の上から見下ろす */ cam.position.lerp(pv, vb);
}
function play(raw, dt) {
  runCalls(dt); gShell.forEach((q, i) => { q.mesh.position.set(hero.x * S, -.05, hero.y * S); q.mesh.rotation.y += dt * (i ? -.25 : .4); q.step(dt, guard.t + .02, 1 - hero.mp / SIM.maxMp(hero) > .55 ? (.45 - hero.mp / SIM.maxMp(hero)) * .9 : 0, spells.eye, cam.position); }); if (guard.on) fx.light(V(hero.x * S, 1.4, hero.y * S), col(inkHex()), 16, 9);
  // 遠雷：雲の底が、時々だけ光る
  if (!save.calm && (farT -= dt) < 0) { farT = rnd(16, 38); const a = rnd(TAU); U.flashDir.value.set(Math.cos(a), .35, Math.sin(a)).normalize(); fx.flashV = Math.max(fx.flashV, .42); audio.play('thunder', V(cam.position.x + Math.cos(a) * 40, 30, cam.position.z + Math.sin(a) * 40), { v: .30, rate: .55, delay: rnd(1.2, 2.6), ref: 24, far: 400, wet: .7, file: 'farThunder', key: 'far' }); }
  const c = hero.casting, k = c ? clamp(c.t / c.total, 0, 1) : 0; if (avatar && hands.third !== third()) hands.mount(third() ? avatar.frame : null);
  hush = damp(hush, c ? .35 + .65 * k : 0, c ? 7 : 16, raw); post.u2.uHush.value = hush * (save.calm ? .5 : 1);
  // 溜め：石が浮き、魔力の筋が絶えず流れ込む
  if (c && hero.alive) { lastAct = clock; const t3 = third(), hp = V(hero.x * S, 0, hero.y * S), n = weave.points; if (Math.random() < dt * (12 + n * 5)) fx.debris.lift(hp, t3 ? 2 : 2.8); if (Math.random() < dt * (4 + n)) { const a = rnd(TAU), rr = rnd(2, 3.6), ks = PK.filter(q => weave.stages.some(s => s.p[q])); fx.stream(V(hp.x + Math.cos(a) * rr, .05, hp.z + Math.sin(a) * rr), () => hands.muzzle(V()), PCOL[ks[Math.random() * ks.length | 0]] || col(inkHex()), { life: rnd(.35, .55), amp: rnd(.4, .8), w: .10 }); } }
  if (avatar) avatar.update(hero, dt, clock, fx, { hands, yaw, charging: !!c, k, act: !!c || fire || clock - lastAct < 1.7, show: third() && !dead });
  // 掠めた弾は、風を切って鳴る
  for (const s of w.spells) { if (s.owner === hero.id || s.done || near.has(s.id) || s.kind === 'orbiter') continue; if (Math.hypot(s.x - hero.x, s.y - hero.y) < 52) { near.add(s.id); audio.play('whoosh', V(s.x * S, 1.3, s.y * S), { v: .75, gap: .05 }); fx.trauma = Math.min(1, fx.trauma + .08); } } if (near.size > 400) near.clear(); info = hud.weave(weave, hero, slot); hud.quiet(clock - lastKey > 5 && !lesson, clock - (run.slotT ?? 0) > 9 && !lesson); hands.g.visible = mode === 'play' && dead < .5 && !(dead && save.view === 'third'); hands.update(raw, clock, { charging: !!c, chargeK: k, vel: Math.hypot(hero.vx, hero.vy) * S, look, over: weave.points ? info.over : 0 }, fx); if (avatar && third()) { avatar.g.updateMatrixWorld(true); avatar.reach(hands); } look.x *= Math.exp(-14 * raw); look.y *= Math.exp(-14 * raw);
  const W = {}; if (hero.alive && !weave.spent) for (const s of weave.stages) for (const q in s.p) W[q] = (W[q] || 0) + s.p[q]; audio.weave(W, info.over, k); run.t += dt; if (hero.place && hero.place < run.best) run.best = hero.place;
  hud.stat(hero, w, info, lesson || !run.kills ? '' : `<b>${run.kills}</b> 散`, D.tiers[SIM.tierOf(SIM.runPoints(hero.peak, run.kills, run.best))].name); hud.boss(w.boss && w.boss.alive ? w.boss : null); $('#cross').classList.toggle('on', !!target);
  low = damp(low, hero.alive ? clamp(1 - hero.hp / hero.maxHp / .38, 0, 1) : 0, 4, raw); if (hero.alive) audio.muffle(low > .25); if (low > .15 && clock - lastTouch > 1.05 - low * .35) { lastTouch = clock; audio.play('hurt', null, { v: .22 + low * .2, rate: .55, key: 'heart' }); audio.play('hurt', null, { v: .14 + low * .15, rate: .5, delay: .19, key: 'heart2' }); }
  const body = w.zones.find(z => z.kind === 'body' && z.owner === hero.id && !z.dead); post.u2.uVeil.value = damp(post.u2.uVeil.value, body ? .34 : 0, 5, raw); if (body) post.u2.uTint.value.copy(col(body.col));
  if (lesson) { const L = LESSON[lesson.i]; hud.guide(L[0]); if (lesson.wait > 0 && (lesson.wait -= raw) <= 0) { lesson.wait = 0; lesson.i = Math.min(LESSON.length - 1, lesson.i + 1); if (lesson.i === LESSON.length - 1) { save.learned = true; keep(); } audio.play('ward', null, { v: .3, rate: 1.2 }); } } else hud.guide('');
  if (bossDue > 0 && hero.alive && (bossDue -= raw) <= 0) { hud.notice('観測された', '何かが、こちらを見つけた'); toBoss(); }
}
function draw(raw) {
  const u = post.u2; hurt = Math.max(0, hurt - raw * 1.9); u.uHurt.value = hurt; u.uLow.value = low; u.uDead.value = dead; u.uW.value = Math.min(.9, fx.white); u.uZoom.value = clamp(zoom, 0, 1); u.uFade.value = fade; renderer.info.reset();
  const hide = [fx.P.mesh]; if (hands) hide.push(hands.g); world.reflect(cam, hide); post.render(raw);
}
// 初めて使う光で止まらないように、すべての効果を一度見えない所で描いておく
function warm() {
  const sh = [[1, 0], [0, 0], [1, 1], [0, 1]].map(([solid, flat], i) => { const q = new Shell({ solid: !!solid, flat: !!flat, len: 5, r: 1, k: 'bind', c: col('#5aa9ff') }); q.mesh.position.set(i * 3 - 4, 0, 2); scene.add(q.mesh); q.step(.016, 1, .3, V(0, 0, -1)); return q; }); setTimeout(() => sh.forEach(q => { scene.remove(q.mesh); q.mesh.material.dispose(); }), 0);
  const p = V(0, 2, 0), c = col('#5aa9ff'); for (const k of PK) fx.flavor(k, p, 1, .1); fx.blast(p, c, 'motion', 'bind', 2.5); fx.beam(p, V(9, 1, 0), c, .3, 'divide', 'motion', true); fx.strike(V(4, 0, 4), 4); fx.circle(['base', ...PK, 'great'], p, 1, c); tomb(0, 0, '#5aa9ff');
  for (const [i, k] of PK.entries()) { const m = createMatter(['spear', 'blade', 'katana', 'scythe', 'axe', 'chakram'][i], k); m.position.set(i - 3, 1, 4); scene.add(m); setTimeout(() => { scene.remove(m); m.material.dispose(); }, 0); } fx.debris.burst(p, 4, { metal: true }); fx.debris.burst(p, 4); fx.debris.update(.016, p); const av = new Avatar({ id: -1, ink: save.ink, x: 0, y: 0, vx: 0, vy: 0, dashT: 0 }, scene); const h = new Hands(cam, scene, inkHex()); PK.forEach((k, i) => h.add(k, i + 1, fx)); weave.stages[0].p = { motion: 1, bind: 1, divide: 1 }; h.sync(weave); av.update({ x: 0, y: 0, vx: 0, vy: 0, dashT: 0 }, .016, 1, fx, { hands: h, yaw: 0, charging: false, k: 0, act: true, show: true }); h.update(.016, 1, { charging: true, chargeK: .5, vel: 0, look, over: 1 }, fx); weave.clear();
  const b = SIM.createWorld('special', 1, { stage: 0 }), bm = new Boss(b.boss, scene), mk = (v, m) => ({ id: 'w' + v + m, kind: 'proj', state: 'fly', x: 0, y: 0, vx: 1, vy: 0, size: 8, shape: v, look: { a: 'convert', b: 'grow' }, col: '#5aa9ff', matter: m, age: 1, si: 1 });
  const fake = { spells: [mk('orb', 'energy'), mk('needle', 'solid'), mk('blade', 'energy'), { id: 'wo', kind: 'orbiter', x: 0, y: 0, ang: 0, size: 9, col: '#5aa9ff', look: { a: 'bind', b: 'none' } }], units: [], motes: [], strikes: [{ id: 'ws', x: 0, y: 0, r: 60, t: .1, delay: 1 }], decoys: [{ id: 'wd', x: 0, y: 0, col: '#5aa9ff' }], zones: [{ id: 'wz', kind: 'field', x: 0, y: 0, zr: 90, t: .3, life: 2, st: { p: { bind: 1, convert: 1 } }, look: { a: 'convert', b: 'bind' }, col: '#5aa9ff', barrier: true, hp: 1, max: 2 }], wards: ['solid', 'energy'].map(m => ({ id: 'ww' + m, matter: m, x: 0, y: 0, ax: -40, ay: 0, bx: 40, by: 0, len: 80, hp: 5, max: 9, col: '#5aa9ff', look: { a: 'bind' } })) };
  spells.step(fake, .016, 1, () => true, () => null, 0); cam.position.set(0, 3, 14); cam.lookAt(0, 2, 0); cam.updateMatrixWorld(true); fx.update(.016); draw(.016); spells.reset(); bm.free(); av.free(); cam.remove(h.g); for (const e of fx.list) e.t = e.life; fx.update(.016); fx.trauma = fx.white = fx.flashV = 0; for (const d of fx.decals) d.material.uniforms.uK.value = 2; for (const t of tombs) world.root.remove(t); tombs = []; const q0 = fx.P.a[3]; for (let i = 0; i < fx.P.n; i++) q0.array[i * 4] = -99; q0.clearUpdateRanges(); q0.needsUpdate = true; clearWorld();
}
const P3 = window.P3 = { auto: false, free: false, errors: [], get w() { return w; }, get hero() { return hero; }, get mode() { return mode; }, weave, fx, hud, audio, cam, world, post, spells, renderer, save, mages, get hands() { return hands; }, begin, add, vessel, chain, recallSlot, toBoss, look(a, b) { yaw = a; pitch = b; }, fire(v) { fire = v; }, get info() { return info; }, get avatar() { return avatar; }, setView, guard, affinity, sync, callBack, sizeUp: resize_, held,
  // 検証用：表示が隠れていても決まった刻みで進める
  run(n, dt = 1 / 60) { P3.manual = true; const t0 = performance.now(); for (let i = 0; i < n; i++) frame(last + dt * 1000, dt); return (performance.now() - t0) / n; } };
renderer.setAnimationLoop(t => { if (!P3.manual) frame(t); });

// ─── 入口 ───
$('#inks').innerHTML = D.inkOrder.map(k => `<button role="radio" style="--c:${D.inks[k].hex}" data-k="${k}" aria-label="${D.inks[k].name}" aria-checked="${k === save.ink}"></button>`).join('');
$('#inks').onclick = e => { const k = e.target.dataset.k; if (!k) return; save.ink = k; for (const b of $('#inks').children) b.setAttribute('aria-checked', b.dataset.k === k); keep(); }; $('#heroName').value = save.name;
let sound = null; const wake = async () => { if (sound) return sound; $('#entry').hidden = true; $('#loading').hidden = false; sound = audio.init(p => { $('#loading i').style.width = p * 100 + '%'; }); try { await audio.c.resume(); await sound; } catch (e) { console.warn('音を開けません', e); } $('#loading').hidden = true; $('#entry').hidden = false; note2(); };
function note2() { $('#sfxNote').textContent = audio.nFiles ? `録音の効果音 ${audio.nFiles} 個を重ねています` : /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '3d/sfx に効果音ラボの音を置くと、重ねて鳴ります' : ''; }
$('#start').onclick = async () => { lock(); await wake(); begin(save.learned ? 'arena' : 'lesson'); }; $('#lesson').onclick = async () => { lock(); await wake(); begin('lesson'); };
$('#again').onclick = () => { audio.muffle(false); begin('arena'); }; $('#resume').onclick = () => pause(false); $('#leave').onclick = () => { $('#pause').hidden = true; hud.show(false); audio.muffle(false); audio.music('opening'); if (hands) { hands.mount(null); hands.g.visible = false; } post.u2.uHush.value = 0; hero = null; run = null; dead = 0; low = 0; bossDue = 0; fadeTo = 1; ts = 1; lesson = null; makeWorld('fall'); mode = 'title'; $('#title').hidden = false; };
$('#vSfx').value = save.sfx; $('#vBgm').value = save.bgm; $('#sens').value = save.sens; $('#quality').value = save.quality; $('#voice').checked = save.voice; $('#viewSel').value = save.view; $('#viewSel').onchange = e => setView(e.target.value); $('#calm').checked = save.calm; const calm = () => { fx.calm = save.calm ? .25 : 1; }; calm(); $('#calm').onchange = e => { save.calm = e.target.checked; calm(); keep(); };
$('#vSfx').oninput = e => { audio.vol.sfx = save.sfx = +e.target.value; audio.setVol(); keep(); }; $('#vBgm').oninput = e => { audio.vol.bgm = save.bgm = +e.target.value; audio.setVol(); keep(); }; $('#sens').oninput = e => { save.sens = +e.target.value; keep(); }; $('#voice').onchange = e => { save.voice = e.target.checked; keep(); }; $('#quality').onchange = e => { save.quality = e.target.value; keep(); location.reload(); };
hud.show(false); setTimeout(() => { $('#loading i').style.width = '40%'; makeWorld('fall'); warm(); makeWorld('fall'); mode = 'title'; $('#loading').hidden = true; $('#entry').hidden = false; P3.ready = true; }, 60);
