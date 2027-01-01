// 画面の文字。必要な時だけ、必要なことだけを出す
import { D, SIM, S, V, clamp } from './common.js';
import { PK, ptsOf } from './weave-core.js';
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const THEN = { hit: '触れたら', end: '尽きたら', signal: '合図で' };
const FORM = { blade: '剣', katana: '刀', spear: '槍', axe: '斧', hammer: '槌', scythe: '鎌', chakram: '輪', shard: '晶' };
export class Hud {
  constructor() {
    this.el = $('#hud'); this.tags = new Map(); this.q = V(); this.cache = {};
    $('#keys').innerHTML = PK.map((k, i) => `<span style="--c:${D.inks[D.principles[k].ink].hex}" title="${D.principles[k].name}"><small>${i + 1}</small>${D.principles[k].kanji}<em></em></span>`).join('');
    this.keys = [...document.querySelectorAll('#keys span')];
  }
  set(k, v, f) { if (this.cache[k] !== v) { this.cache[k] = v; f(v); } }
  show(on) { this.el.hidden = !on; $('#tags').hidden = !on; }
  replay(el, cls = 'on') { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  notice(t, sub = '') { const e = $('#notice'); e.innerHTML = esc(t) + (sub ? `<small>${esc(sub)}</small>` : ''); this.replay(e); }
  spell(t, c) { const e = $('#spellName'); e.textContent = t; e.style.setProperty('--ink', c); this.replay(e); }
  feed(t) { const p = document.createElement('p'); p.textContent = t; const f = $('#feed'); f.append(p); while (f.children.length > 2) f.firstChild.remove(); setTimeout(() => p.remove(), 4000); }
  // 使っていない間は、操作の欄を引っ込める
  quiet(keys, slots) { this.set('qk', keys, v => $('#weave').classList.toggle('quiet', v)); this.set('qs', slots, v => $('#slots').classList.toggle('quiet', v)); }
  key(i) { const e = this.keys[i]; e.classList.add('hit'); void e.offsetWidth; requestAnimationFrame(() => requestAnimationFrame(() => e.classList.remove('hit'))); }
  hit(kill) { $('#hitMark').animate([{ opacity: 1, transform: `scale(${kill ? 2.1 : 1.35})`, filter: kill ? 'hue-rotate(0) drop-shadow(0 0 6px #f33)' : 'none' }, { opacity: 0, transform: 'scale(1)' }], { duration: kill ? 520 : 210 }); }
  hurt(a) { const e = $('#hurtDir'); e.style.transform = `rotate(${a}rad)`; e.animate([{ opacity: .95 }, { opacity: 0 }], { duration: 900 }); }
  guide(html) { this.set('guide', html || '', v => { const g = $('#guide'); g.hidden = !v; g.innerHTML = v; }); }
  weave(w, hero, slot) {
    const rec = SIM.normRecipe(w.recipe()), pts = w.points, cap = SIM.capacityOf(hero), parts = pts ? SIM.partCount(rec) : 0, cost = pts ? SIM.recipeCost(rec) : 0, mis = pts ? SIM.misfireChance(rec, hero) : 0;
    const key = JSON.stringify([w.stages, cap, w.spent, slot]);
    this.set('weave', key, () => {
      $('#stages').innerHTML = w.stages.map((s, i) => `${i ? `<small>${THEN[w.stages[i - 1].then]} →</small>` : ''}<span class="st${i === w.stages.length - 1 ? ' cur' : ''}">${D.craft.vessels[s.vessel].name}${PK.filter(k => s.p[k]).map(k => `<u style="color:${D.inks[D.principles[k].ink].hex}">${D.principles[k].kanji.repeat(s.p[k])}</u>`).join('')}${w.matterOf(s) === 'solid' ? ` <small>${s.vessel === 'bolt' || s.vessel === 'orbit' ? FORM[w.shapeOf(s)] : '物'}</small>` : ''}${s.big ? ` <small>${['', '大', '巨'][s.big]}</small>` : ''}${s.path !== 'straight' ? ` <small>${D.craft.paths[s.path].name}</small>` : ''}</span>`).join('');
      $('#weaveName').textContent = pts ? w.name() : ''; const c = w.cur.p; this.keys.forEach((e, i) => { const n = c[PK[i]] || 0; e.classList.toggle('on', n > 0); e.lastElementChild.textContent = n || ''; });
      $('#slots').querySelectorAll('p').forEach((p, i) => p.classList.toggle('on', i === slot));
    });
    this.set('info', pts ? mis > 0 ? `重ねすぎ　暴発 ${Math.round(mis * 100)}%` : hero.mp < cost ? '魔力が足りない' : '' : '', t => { const e = $('#weaveInfo'); e.textContent = t; e.classList.toggle('over', mis > 0); });
    return { parts, cap, cost, over: Math.max(0, parts - cap), mis };
  }
  slots(names) { $('#slots').innerHTML = names.map((n, i) => `<p>${esc(n)}<b>${'ZXCV'[i]}</b></p>`).join(''); this.cache.weave = null; }
  stat(u, w, info, place, tier) {
    const hp = clamp(u.hp / u.maxHp, 0, 1), mp = clamp(u.mp / SIM.maxMp(u), 0, 1);
    this.set('hp', hp.toFixed(3), v => { $('#life .hp i').style.transform = `scaleX(${v})`; $('#life .hp').classList.toggle('low', hp < .35); }); 
    this.set('mp', mp.toFixed(3), v => { $('#life .mp i').style.transform = `scaleX(${v})`; }); this.set('dry', info.cost > u.mp, v => $('#life .mp').classList.toggle('dry', v));
    this.set('lv', `${tier}　Lv ${u.level}`, v => { $('#lv').textContent = v; this.replay($('#lv')); }); this.set('rank', place, v => { $('#rank').innerHTML = v; this.replay($('#rank')); });
    const c = u.casting; $('#castRing').style.strokeDasharray = c ? `${clamp(c.t / c.total, 0, 1)} 1` : '0 1';
  }
  boss(b) { this.set('bossOn', !!b, v => { $('#bossBar').hidden = !v; }); if (b) { this.set('bossN', b.name, v => { $('#bossBar span').textContent = v; }); this.set('bossH', (b.hp / b.maxHp).toFixed(3), v => { $('#bossBar i').style.width = v * 100 + '%'; }); } }
  // 頭上の名・詠唱している術の名・つぶやき
  tag(u, cam, o) {
    let t = this.tags.get(u.id); if (!o) { if (t) t.style.display = 'none'; return; }
    if (!t) { t = document.createElement('div'); t.innerHTML = '<span class="s"></span><span class="c"></span><span class="n"></span><span class="h"><i></i></span>'; $('#tags').append(t); this.tags.set(u.id, t); t.k = {}; }
    this.q.set(u.x * S, o.y, u.y * S).project(cam); if (this.q.z > 1 || Math.abs(this.q.x) > 1.1 || Math.abs(this.q.y) > 1.1) { t.style.display = 'none'; return; }
    t.style.display = ''; t.style.transform = `translate(${((this.q.x * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - this.q.y * .5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; const [s, c, n, h] = t.children, key = [o.say, o.chant, o.name].join('|');
    if (t.k.a !== key) { t.k.a = key; s.textContent = o.say || ''; c.textContent = o.chant ? `『${o.chant}』` : ''; c.style.setProperty('--c', o.col || '#fff'); n.textContent = o.name ? u.name : ''; h.style.visibility = o.name && !u.boss ? '' : 'hidden'; } h.firstChild.style.width = clamp(u.hp / u.maxHp, 0, 1) * 100 + '%';
  }
  clean(ids) { for (const [id, t] of this.tags) if (!ids.has(id)) { t.remove(); this.tags.delete(id); } }
}
export { THEN, ptsOf };
