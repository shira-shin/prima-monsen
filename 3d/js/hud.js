// 画面の文字。必要な時だけ、必要なことだけを出す
import { D, SIM, S, V, clamp } from './common.js';
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export class Hud {
  constructor() {
    this.el = $('#hud'); this.tags = new Map(); this.q = V(); this.cache = {};
    $('#slots').innerHTML = '<p><b></b><span></span><i></i></p>'.repeat(4); this.cells = [...$('#slots').children];
  }
  set(k, v, f) { if (this.cache[k] !== v) { this.cache[k] = v; f(v); } }
  show(on) { this.el.hidden = !on; $('#tags').hidden = !on; }
  replay(el, cls = 'on') { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  notice(t, sub = '') { const e = $('#notice'); e.innerHTML = esc(t) + (sub ? `<small>${esc(sub)}</small>` : ''); this.replay(e); }
  spell(t, c) { const e = $('#spellName'); e.textContent = t; e.style.setProperty('--ink', c); this.replay(e); }
  feed(t) { const p = document.createElement('p'); p.textContent = t; const f = $('#feed'); f.append(p); while (f.children.length > 2) f.firstChild.remove(); setTimeout(() => p.remove(), 4000); }
  hit(kill) { $('#hitMark').animate([{ opacity: 1, transform: `scale(${kill ? 2.1 : 1.35})`, filter: kill ? 'hue-rotate(0) drop-shadow(0 0 6px #f33)' : 'none' }, { opacity: 0, transform: 'scale(1)' }], { duration: kill ? 520 : 210 }); }
  hurt(a) { const e = $('#hurtDir'); e.style.transform = `rotate(${a}rad)`; e.animate([{ opacity: .95 }, { opacity: 0 }], { duration: 900 }); }
  guide(html) { this.set('guide', html || '', v => { const g = $('#guide'); g.hidden = !v; g.innerHTML = v; }); }
  // 四つの枠：選んでいる術だけ明るく、魔力が足りない枠は沈み、放った直後は下の線が満ちるまで待つ
  arts(hero, slot) {
    const all = hero.spells.map(r => SIM.spellInfo(null, r));
    this.cells.forEach((e, i) => {
      const f = all[i]; this.set('a' + i, f.name + f.color, () => { e.children[0].textContent = i + 1; e.children[1].textContent = f.name; e.style.setProperty('--c', f.color); });
      this.set('o' + i, i === slot, v => e.classList.toggle('on', v)); this.set('d' + i, hero.mp < f.cost, v => e.classList.toggle('dry', v)); this.set('c' + i, clamp(1 - hero.slotCd[i] / D.WORLD.cast.recast, 0, 1).toFixed(2), v => { e.children[2].style.transform = `scaleX(${v})`; });
    });
    const r = hero.spells[slot], cost = all[slot].cost, mis = SIM.misfireChance(r, hero), parts = SIM.partCount(r), cap = SIM.capacityOf(hero);
    this.set('info', mis > 0 ? `制御を超えている　暴発 ${Math.round(mis * 100)}%` : hero.mp < cost ? '魔力が足りない' : '', t => { const e = $('#artInfo'); e.textContent = t; e.classList.toggle('over', mis > 0); });
    return { parts, cap, cost, over: Math.max(0, parts - cap), mis };
  }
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
