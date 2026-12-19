import { Item, ZMIN, canWear, POTION_PRICE, RARITY_COLORS, RARITY_NAMES, SkillDef, itemPrice, itemStats, itemValue } from '../game/data';
import { itemName, tr } from '../game/i18n';
import type { Input } from '../game/input';
import type { MapShape } from '../game/world';

const $ = (id: string) => document.getElementById(id)!;
const BAG_CELLS = 24, SHOP_CELLS = 12;
const SLOTS = ['weapon', 'armor', 'amulet'] as const;
/** The map canvases cover the whole playfield (124 units a side) at 3 pixels a unit. */
const MAP = 372, PPU = 3, HALF = 62;
/** The map is a long strip: as wide as before, and reaching from the old city down to the haven. */
const MAPH = (HALF - (ZMIN - 6)) * PPU;

export interface InvView {
  name: string; cls: string; level: number; gold: number; potions: number; dmg: number; armor: number; crit: number; maxHp: number;
  eq: Record<string, Item | null>; bag: Item[];
  chapters: { name: string; era: string; unlocked: boolean; here: boolean }[]; canTravel: boolean;
  chronicle: { title: string; text: string[] }[];
  shop: Item[]; vendor: string; stable: { mounts: BeastRow[]; pets: BeastRow[] };
}
export interface BeastRow { id: string; icon: string; name: string; info: string; price: number; owned: boolean; active: boolean }
export interface InvActions {
  equip(it: Item): void; unequip(slot: string): void; sell(it: Item): void; buyPotion(): void; travel(i: number): void; move(from: number, to: number): void;
  learn(id: string): void; resetTree(): void; assign(id: string, slot: number): void; buy(it: Item): void; beast(kind: 'mount' | 'pet', id: string): void;
}
export interface TreeNode { id: string; icon: string; name: string; kind: string; rank: number; max: number; gate: number; can: boolean; now: string; next: string; slot: number; assignable: boolean; desc: string; need: number; passive: boolean }
export interface TreeView { points: number; nodes: TreeNode[]; bar: { key: string; icon: string; id: string }[] }
/** One button of the skill bar: the skill in it (or nothing yet) and the key that fires it. */
export interface BarSlot { s: SkillDef | null; key: string; code: string }
export type DotKind = 'enemy' | 'elite' | 'npc' | 'talk' | 'goal' | 'portal' | 'ally' | 'loot' | 'shop' | 'stable' | 'side';
export interface Dot { x: number; z: number; k: DotKind; c?: string }
type Src = { bag: number } | { eq: string } | { shop: number };

function icon(it: Item) {
  const n = it.name;
  if (it.slot === 'weapon') return /Axe/.test(n) ? '🪓' : /Spear|Lance/.test(n) ? '🔱' : /Sabre|Urumi/.test(n) ? '⚔️' : '🗡️';
  if (it.slot === 'armor') return /Sash|Vest/.test(n) ? '🥋' : '🛡️';
  return /Seal|Relic/.test(n) ? '🪷' : /Tooth/.test(n) ? '🦷' : '📿';
}
const SLOT_ICON: Record<string, string> = { weapon: '🗡️', armor: '🛡️', amulet: '📿' };
const TAB_NAMES: Record<string, string> = { weapon: 'Weapons', armor: 'Armor', amulet: 'Amulets' };

export class Hud {
  private cds: HTMLElement[] = [];
  private btns: HTMLElement[] = [];
  private skills: BarSlot[] = [];
  private potionCount!: HTMLElement;
  private hpI = $('bars').querySelector('.hp i') as HTMLElement;
  private hpB = $('bars').querySelector('.hp b') as HTMLElement;
  private mpI = $('bars').querySelector('.mp i') as HTMLElement;
  private mpB = $('bars').querySelector('.mp b') as HTMLElement;
  private xpI = $('bars').querySelector('.xp i') as HTMLElement;
  private bossI = $('boss').querySelector('i') as HTMLElement;
  private toastT = 0;
  private partyKey = '';
  private promptKey: string | null = null;
  private mini = ($('minimap') as HTMLCanvasElement).getContext('2d')!;
  private big = ($('bigmap') as HTMLCanvasElement).getContext('2d')!;
  private base = document.createElement('canvas').getContext('2d')!; // the whole chapter map
  private seen = document.createElement('canvas').getContext('2d')!; // where the hero has been
  private view = document.createElement('canvas').getContext('2d')!; // the map, cut down to what has been seen
  private drag: { src: Src; it: Item; x: number; y: number; ghost: HTMLElement | null } | null = null;
  private lastTap = { id: 0, t: 0 };
  invOpen = false;
  mapOpen = false;
  treeOpen = false;
  shopOpen = false;
  stableOpen = false;
  /** Which kind of item the bag is showing. */
  private bagTab: (typeof SLOTS)[number] = 'weapon';
  private lvl = 1;
  private treeSel = '';
  private ptrKey = '';
  private ptsKey = -1;

  constructor(private input: Input, private actions: InvActions, private refreshInv: () => InvView, private refreshTree: () => TreeView) {
    for (const c of [this.base, this.seen, this.view, this.big]) { c.canvas.width = MAP; c.canvas.height = MAPH; }
    $('btnInv').addEventListener('click', () => this.toggleInv());
    $('btnMap').addEventListener('click', () => this.toggleMap());
    $('minimap').addEventListener('pointerdown', () => this.toggleMap());
    $('invClose').addEventListener('click', () => this.toggleInv(false));
    $('btnTree').addEventListener('click', () => this.toggleTree());
    $('treeClose').addEventListener('click', () => this.toggleTree(false));
    $('treeReset').addEventListener('click', () => { this.actions.resetTree(); this.renderTree(); });
    $('shopPotion').addEventListener('click', () => { this.actions.buyPotion(); this.renderInv(); });
    $('shopClose').addEventListener('click', () => this.toggleShop(false));
    $('stableClose').addEventListener('click', () => this.toggleStable(false));
    $('btnMount').addEventListener('pointerdown', (e) => { this.input.trigger('KeyZ'); e.preventDefault(); });
    // talking, examining and turning the page: one key (T) or one tap
    for (const id of ['prompt', 'dialog', 'comic']) $(id).addEventListener('pointerdown', (e) => { this.input.trigger('KeyT'); e.preventDefault(); e.stopPropagation(); });
    $('comicSkip').addEventListener('pointerdown', (e) => { this.input.trigger('Escape'); e.preventDefault(); e.stopPropagation(); });
    window.addEventListener('pointermove', (e) => this.dragMove(e));
    window.addEventListener('pointerup', (e) => this.dragEnd(e));
    $('inv').addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Builds the skill bar: attack, the four slots the player fills from the skill tree, and the dodge. */
  setSkills(bar: BarSlot[]) {
    const wrap = $('skills'); wrap.innerHTML = ''; this.btns = []; this.cds = []; this.skills = bar; const input = this.input;
    bar.forEach(({ s, key, code }) => {
      const b = document.createElement('button'); b.className = `skill${s ? '' : ' empty'}`;
      b.title = s ? `${tr(s.name)}${s.mana ? ` · ${tr('{0} prana', s.mana)}` : ''}` : tr('Empty slot · put a skill here from the skill tree (K)');
      b.innerHTML = `${s ? s.icon : ''}<small>${key}</small><div class="cd"></div>`;
      if (code === 'Attack') {
        b.addEventListener('pointerdown', (e) => { input.attackHeld = true; e.preventDefault(); });
        const up = () => { input.attackHeld = false; };
        b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
      } else {
        b.addEventListener('pointerdown', (e) => { input.trigger(code); e.preventDefault(); });
      }
      wrap.appendChild(b); this.btns.push(b); this.cds.push(b.querySelector('.cd') as HTMLElement);
    });
    const p = document.createElement('button'); p.className = 'skill'; p.title = tr('Healing potion');
    p.innerHTML = `🧪<small>H</small><em>0</em><div class="cd"></div>`;
    p.addEventListener('pointerdown', (e) => { input.trigger('KeyH'); e.preventDefault(); });
    wrap.appendChild(p); this.potionCount = p.querySelector('em') as HTMLElement;
  }

  show() { $('hud').classList.remove('hidden'); }

  bars(hp: number, maxHp: number, mp: number, maxMp: number, xpFrac: number, level: number, potions: number) {
    this.hpI.style.width = `${(hp / maxHp) * 100}%`; this.hpB.textContent = `${Math.ceil(hp)} / ${maxHp}`;
    this.mpI.style.width = `${(mp / maxMp) * 100}%`; this.mpB.textContent = tr('Prana {0} · Level {1}', Math.floor(mp), level);
    this.xpI.style.width = `${xpFrac * 100}%`;
    this.potionCount.textContent = String(potions);
  }

  cooldowns(fracs: number[], mana: number, locked: boolean[], points: number) {
    fracs.forEach((f, i) => {
      const s = this.skills[i]?.s; if (!this.btns[i]) return;
      this.cds[i].style.height = `${Math.max(0, f) * 100}%`;
      this.btns[i].classList.toggle('nomana', !!s && s.mana > mana); this.btns[i].classList.toggle('locked', locked[i]);
    });
    if (points !== this.ptsKey) { this.ptsKey = points; const b = $('btnTree'); b.classList.toggle('glow', points > 0); b.dataset.pts = points > 0 ? String(points) : ''; }
  }

  /* ---------------- skill tree ---------------- */
  toggleTree(open = !this.treeOpen) {
    if (open) { this.toggleShop(false); this.toggleStable(false); }
    this.treeOpen = open; $('tree').classList.toggle('hidden', !open); if (open) this.renderTree();
  }

  renderTree() {
    if (!this.treeOpen) return;
    const v = this.refreshTree();
    if (!v.nodes.some((x) => x.id === this.treeSel)) this.treeSel = (v.nodes.find((x) => x.can && !x.rank) ?? v.nodes.find((x) => x.can) ?? v.nodes[0]).id;
    const n = v.nodes.find((x) => x.id === this.treeSel)!;
    const pts = $('treePts'); pts.className = v.points > 0 ? 'has' : ''; pts.innerHTML = `<b>${v.points}</b> ${tr(v.points === 1 ? 'point to spend' : 'points to spend')}`;

    // the skill bar: click a slot to place the selected skill there (or to look at what sits in it)
    const strip = $('treeBar'); strip.innerHTML = '';
    v.bar.forEach((b, k) => {
      const d = document.createElement('button'); d.className = `slot${b.id ? '' : ' none'}${b.id === n.id ? ' on' : ''}${n.assignable && b.id !== n.id ? ' target' : ''}`;
      d.innerHTML = `${b.icon || '<span class="plus">＋</span>'}<small>${b.key}</small>`;
      d.title = n.assignable ? (b.id === n.id ? tr('Take off the skill bar') : tr('Put on {0}', b.key)) : '';
      d.addEventListener('click', () => { if (n.assignable) this.actions.assign(n.id, k); else if (b.id) this.treeSel = b.id; this.renderTree(); });
      strip.appendChild(d);
    });
    $('treeBarHint').textContent = n.assignable ? tr('Click a slot to place {0} there.', n.name) : tr('Learn a skill, then click a slot to place it on your bar.');

    // the tree itself, tier by tier
    const rows = $('treeRows'); const scroll = rows.scrollTop; rows.innerHTML = '';
    for (const gate of [...new Set(v.nodes.map((x) => x.gate))].sort((a, b) => a - b)) {
      const list = v.nodes.filter((x) => x.gate === gate); const need = list[0].need;
      const row = document.createElement('div'); row.className = `tier${need > 0 ? ' shut' : ''}`;
      row.innerHTML = `<label>${need > 0 ? `🔒 ${tr('Spend {0} more points to open', need)}` : gate ? tr('Tier open · {0} points spent', gate) : tr('Start')}</label><div class="nodes"></div>`;
      for (const x of list) {
        const w = document.createElement('div'); w.className = 'nodeWrap';
        const b = document.createElement('button'); b.title = `${x.name} — ${x.desc}`;
        b.className = `node${x.rank ? ' on' : ''}${x.can ? ' can' : ''}${x.rank >= x.max ? ' full' : ''}${x.id === n.id ? ' sel' : ''}${x.passive ? ' passive' : ''}`;
        b.innerHTML = `<span>${x.icon}</span><i>${x.rank}/${x.max}</i>${x.slot >= 0 ? `<u>${v.bar[x.slot].key}</u>` : ''}`;
        b.addEventListener('click', () => { this.treeSel = x.id; this.renderTree(); });
        b.addEventListener('contextmenu', (e) => { e.preventDefault(); this.treeSel = x.id; if (x.can) this.actions.learn(x.id); this.renderTree(); });
        w.appendChild(b); const nm = document.createElement('small'); nm.textContent = x.name; w.appendChild(nm);
        row.lastElementChild!.appendChild(w);
      }
      rows.appendChild(row);
    }
    rows.scrollTop = scroll;

    // details of the selected skill, with everything that can be done to it
    const info = $('treeInfo');
    const pips = Array.from({ length: n.max }, (_, k) => `<s class="${k < n.rank ? 'f' : ''}"></s>`).join('');
    info.innerHTML = `<div class="head"><div class="big${n.passive ? ' passive' : ''}">${n.icon}</div><div><b>${escapeHtml(n.name)}</b><small>${escapeHtml(n.kind)}</small><div class="pips">${pips}<em>${tr('Rank {0}/{1}', n.rank, n.max)}</em></div></div></div>`
      + `<p class="desc">${escapeHtml(n.desc)}</p>`
      + `<dl><dt>${tr(n.rank ? 'Now' : 'At rank 1')}</dt><dd>${escapeHtml(n.rank ? n.now : n.next)}</dd>${n.rank && n.next ? `<dt class="next">${tr('Next rank')}</dt><dd class="next">${escapeHtml(n.next)}</dd>` : ''}</dl>`;
    const spend = document.createElement('button'); spend.className = 'spend'; spend.disabled = !n.can;
    spend.textContent = n.rank >= n.max ? tr('Fully ranked') : n.can ? (n.rank ? tr('Rank up · 1 point') : tr('Learn · 1 point')) : n.need > 0 ? tr('Spend {0} more points to open', n.need) : tr('No skill points');
    spend.addEventListener('click', () => { this.actions.learn(n.id); this.renderTree(); });
    info.appendChild(spend);
    const note = document.createElement('p'); note.className = 'note';
    note.textContent = n.passive ? tr('Passives are always active.') : n.id === 's0' ? tr('Your basic attack is always on the left mouse button.') : !n.rank ? tr('Once learned it goes on your skill bar.') : n.slot >= 0 ? tr('On your skill bar: {0}', v.bar[n.slot].key) : tr('Not on your skill bar. Click a slot above to place it.');
    info.appendChild(note);
  }

  /* ---------------- world markers ---------------- */
  /** A name plate for a piece of loot lying on the ground; the game moves it every frame. */
  lootLabel(name: string, rarity: number) {
    const el = document.createElement('span'); el.className = `loot q${rarity}`; el.textContent = name; el.style.display = 'none';
    $('labels').appendChild(el); return el;
  }

  /** The arrow at the edge of the screen that points to an objective out of sight. */
  pointer(o: { ang: number; dist: number; foe: boolean } | null) {
    const el = $('goalPtr'); const key = o ? `${Math.round(o.ang * 30)}:${Math.round(o.dist)}:${o.foe}` : '';
    if (key === this.ptrKey) return; this.ptrKey = key;
    el.classList.toggle('hidden', !o); if (!o) return;
    const r = Math.min(window.innerWidth, window.innerHeight) * 0.36;
    el.style.left = `${window.innerWidth / 2 + Math.cos(o.ang) * r * 1.25}px`; el.style.top = `${window.innerHeight / 2 + Math.sin(o.ang) * r - 20}px`;
    el.classList.toggle('foe', o.foe);
    (el.querySelector('i') as HTMLElement).style.transform = `rotate(${o.ang}rad)`; (el.querySelector('b') as HTMLElement).textContent = `${Math.round(o.dist)} m`;
  }

  quest(era: string, title: string, text: string) {
    const q = $('quest');
    (q.querySelector('small') as HTMLElement).textContent = era;
    (q.querySelector('h4') as HTMLElement).textContent = title; (q.querySelector('p') as HTMLElement).textContent = text;
  }

  /** "Talk to …" / "Examine …" hint when someone or something is in reach. */
  prompt(text: string | null) {
    if (text === this.promptKey) return; this.promptKey = text;
    $('prompt').classList.toggle('hidden', !text); if (text) $('prompt').innerHTML = `<kbd>T</kbd> ${escapeHtml(text)}`;
  }

  /** One line of conversation; null closes the box. */
  dialog(who: string | null, role = '', text = '', i = 1, n = 1) {
    const d = $('dialog'); d.classList.toggle('hidden', !who); if (!who) return;
    (d.querySelector('h4') as HTMLElement).textContent = who; (d.querySelector('small') as HTMLElement).textContent = role;
    (d.querySelector('p') as HTMLElement).textContent = text;
    (d.querySelector('em') as HTMLElement).textContent = `${i} / ${n} · ${tr(i < n ? 'continue' : 'close')} ▸`;
  }

  /* ---------------- comic cutscenes ---------------- */
  /** Opens the comic page (a fresh one when a new sequence begins). */
  comicOpen(fresh: boolean, title: string) {
    $('comic').classList.remove('hidden'); document.body.classList.add('cine');
    if (fresh || $('comicPage').childElementCount >= 4) $('comicPage').innerHTML = '';
    $('comicTitle').textContent = title;
  }
  comicClose() { $('comic').classList.add('hidden'); document.body.classList.remove('cine'); }

  /** Inks a frame of the game into a comic panel and adds it to the page with its caption. */
  comicPanel(frame: HTMLCanvasElement, text: string, i: number, n: number) {
    const W = 480, H = 270; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
    const fw = frame.width, fh = frame.height; const sw = Math.min(fw, (fh * W) / H), sh = (sw * H) / W;
    g.drawImage(frame, (fw - sw) / 2, (fh - sh) / 2, sw, sh, 0, 0, W, H);
    const img = g.getImageData(0, 0, W, H), d = img.data; const lum = new Float32Array(W * H);
    for (let p = 0, q = 0; p < d.length; p += 4, q++) {
      // lift the night scene, then flatten it into a few flat tones
      for (let k = 0; k < 3; k++) { const v = Math.pow(d[p + k] / 255, 0.62) * 1.12; d[p + k] = Math.min(255, Math.round(Math.min(1, v) * 4) * 63.75); }
      lum[q] = (d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11) / 255;
    }
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const q = y * W + x, p = q * 4;
      const gx = lum[q + 1] - lum[q - 1], gy = lum[q + W] - lum[q - W];
      if (Math.abs(gx) + Math.abs(gy) > 0.2) { d[p] = d[p + 1] = d[p + 2] = 12; continue; } // ink line
      if (lum[q] < 0.3 && (x + y) % 4 === 0 && y % 2 === 0) { d[p] *= 0.35; d[p + 1] *= 0.35; d[p + 2] *= 0.35; } // halftone in the shadows
    }
    g.putImageData(img, 0, 0);
    const fig = document.createElement('figure'); fig.className = 'pane'; fig.appendChild(c);
    const cap = document.createElement('figcaption'); cap.textContent = text; fig.appendChild(cap);
    $('comicPage').appendChild(fig);
    $('comicNext').textContent = `${i} / ${n} · ${tr(i < n ? 'continue' : 'close')} ▸`;
  }

  party(list: { name: string; hp: number; dead: boolean }[]) {
    const key = list.map((p) => `${p.name}:${Math.round(p.hp * 20)}:${p.dead}`).join('|');
    if (key === this.partyKey) return; this.partyKey = key;
    $('party').innerHTML = list.map((p) => `<div class="${p.dead ? 'down' : ''}"><i style="width:${Math.max(0, p.hp) * 100}%"></i><span>${escapeHtml(p.name)}</span></div>`).join('');
  }

  room(code: string | null) { $('room').classList.toggle('hidden', !code); if (code) $('room').textContent = code; }

  boss(name: string | null, frac = 0) {
    $('boss').classList.toggle('hidden', !name);
    if (name) { ($('boss').querySelector('span') as HTMLElement).textContent = name; this.bossI.style.width = `${frac * 100}%`; }
  }

  toast(msg: string) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(this.toastT); this.toastT = window.setTimeout(() => t.classList.remove('show'), 3000);
  }

  float(x: number, y: number, text: string, cls: string) {
    const layer = $('float'); if (layer.childElementCount > 40) return;
    const s = document.createElement('span'); s.className = cls; s.textContent = text;
    s.style.left = `${x + (Math.random() - 0.5) * 30}px`; s.style.top = `${y}px`;
    layer.appendChild(s); setTimeout(() => s.remove(), 900);
  }

  /* ---------------- map: explored as you walk, small in the corner and large on Tab ---------------- */
  /** A new chapter: draw its whole map once and forget what was explored. */
  mapReset(shapes: MapShape[], zone: string) {
    const g = this.base, k = PPU; const tx = (x: number) => (x + HALF) * k, tz = (z: number) => (HALF - z) * k;
    g.clearRect(0, 0, MAP, MAPH); g.fillStyle = 'rgba(46, 52, 44, 0.92)'; g.fillRect(0, 0, MAP, MAPH);
    for (const s of shapes) {
      g.fillStyle = s.c; g.strokeStyle = 'rgba(0, 0, 0, 0.55)'; g.lineWidth = 1;
      if (s.k === 'rect') { g.fillRect(tx(s.x - s.w / 2), tz(s.z + s.h / 2), s.w * k, s.h * k); g.strokeRect(tx(s.x - s.w / 2), tz(s.z + s.h / 2), s.w * k, s.h * k); }
      else { g.beginPath(); g.arc(tx(s.x), tz(s.z), s.w * k, 0, 7); g.fill(); g.stroke(); }
    }
    g.strokeStyle = 'rgba(200, 170, 100, 0.8)'; g.lineWidth = 3; g.strokeRect(tx(-56), tz(56), 112 * k, (56 - ZMIN) * k);
    this.seen.clearRect(0, 0, MAP, MAPH);
    $('zone').textContent = zone;
  }
  /** The name of the part of the map the hero is in, under the minimap. */
  zone(text: string) { $('zone').textContent = text; }

  private mark(g: CanvasRenderingContext2D, x: number, y: number, k: DotKind, s: number, c = '#ffd84a') {
    g.lineWidth = 1.5; g.strokeStyle = '#000';
    if (k === 'enemy') { g.fillStyle = '#e04030'; g.beginPath(); g.arc(x, y, 2 * s, 0, 7); g.fill(); }
    else if (k === 'elite') { g.fillStyle = '#ff8a2a'; g.beginPath(); g.arc(x, y, 4 * s, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#000'; g.fillRect(x - 2.2 * s, y - 1 * s, 1.5 * s, 1.5 * s); g.fillRect(x + 0.7 * s, y - 1 * s, 1.5 * s, 1.5 * s); }
    else if (k === 'npc') { g.fillStyle = '#7be08a'; g.beginPath(); g.arc(x, y, 2.6 * s, 0, 7); g.fill(); g.stroke(); }
    else if (k === 'ally') { g.fillStyle = '#6fc3ff'; g.beginPath(); g.arc(x, y, 3 * s, 0, 7); g.fill(); g.stroke(); }
    else if (k === 'loot') { g.fillStyle = c; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y - 3.4 * s); g.lineTo(x + 3 * s, y); g.lineTo(x, y + 3.4 * s); g.lineTo(x - 3 * s, y); g.closePath(); g.fill(); g.stroke(); }
    else if (k === 'stable') { g.fillStyle = '#6fc3ff'; g.beginPath(); g.arc(x, y, 4.2 * s, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#04243a'; g.font = `bold ${7 * s}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('U', x, y + 0.5); }
    else if (k === 'side') { g.fillStyle = '#5ab4ff'; g.beginPath(); g.moveTo(x, y - 5 * s); g.lineTo(x + 4 * s, y); g.lineTo(x, y + 5 * s); g.lineTo(x - 4 * s, y); g.closePath(); g.fill(); g.stroke(); }
    else if (k === 'shop') { g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x, y, 4.2 * s, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#3a2a00'; g.font = `bold ${7 * s}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, y + 0.5); }
    else if (k === 'portal') { g.strokeStyle = '#66ccff'; g.lineWidth = 2.5 * s; g.beginPath(); g.arc(x, y, 4 * s, 0, 7); g.stroke(); }
    else if (k === 'talk') { g.font = `bold ${13 * s}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeText('!', x, y); g.fillStyle = '#ffd84a'; g.fillText('!', x, y); }
    else { g.fillStyle = '#ffd84a'; g.beginPath(); g.moveTo(x, y - 5.5 * s); g.lineTo(x + 4.5 * s, y); g.lineTo(x, y + 5.5 * s); g.lineTo(x - 4.5 * s, y); g.closePath(); g.fill(); g.stroke(); }
  }

  private hero(g: CanvasRenderingContext2D, x: number, y: number, facing: number, s: number) {
    g.save(); g.translate(x, y); g.rotate(facing); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -7 * s); g.lineTo(5 * s, 5 * s); g.lineTo(0, 2 * s); g.lineTo(-5 * s, 5 * s); g.closePath(); g.fill(); g.stroke(); g.restore();
  }

  minimap(px: number, pz: number, facing: number, dots: Dot[]) {
    // uncover the ground around the hero, then keep only the uncovered part of the map
    const sg = this.seen; sg.fillStyle = '#fff'; sg.beginPath(); sg.arc((px + HALF) * PPU, (HALF - pz) * PPU, 17 * PPU, 0, 7); sg.fill();
    const v = this.view; v.globalCompositeOperation = 'source-over'; v.clearRect(0, 0, MAP, MAPH); v.drawImage(sg.canvas, 0, 0);
    v.globalCompositeOperation = 'source-in'; v.drawImage(this.base.canvas, 0, 0); v.globalCompositeOperation = 'source-over';

    const g = this.mini, S = 150, Z = 2.5, R = S / 2; // Z map pixels to a world unit
    g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip();
    g.fillStyle = 'rgba(6, 8, 10, 0.8)'; g.fillRect(0, 0, S, S);
    const sw = (S / Z) * PPU; g.drawImage(v.canvas, (px + HALF) * PPU - sw / 2, (HALF - pz) * PPU - sw / 2, sw, sw, 0, 0, S, S);
    for (const d of dots) {
      let dx = (d.x - px) * Z, dy = -(d.z - pz) * Z; const dist = Math.hypot(dx, dy);
      if ((d.k === 'enemy' || d.k === 'loot') && dist > R) continue;
      if (dist > R - 9) { // far objectives sit on the rim and point the way
        if (d.k === 'enemy' || d.k === 'loot' || d.k === 'npc' || d.k === 'shop' || d.k === 'stable') continue;
        dx *= (R - 9) / dist; dy *= (R - 9) / dist;
      }
      this.mark(g, R + dx, R + dy, d.k, 1, d.c);
    }
    this.hero(g, R, R, facing, 1);
    g.restore();
    g.fillStyle = 'rgba(255, 240, 200, 0.75)'; g.font = 'bold 10px Arial'; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText('N', R, 3);

    if (!this.mapOpen) return;
    const b = this.big; b.clearRect(0, 0, MAP, MAPH); b.drawImage(v.canvas, 0, 0);
    for (const d of dots) if (d.k !== 'enemy' || Math.hypot(d.x - px, d.z - pz) < 30) this.mark(b, (d.x + HALF) * PPU, (HALF - d.z) * PPU, d.k, 1.25, d.c);
    this.hero(b, (px + HALF) * PPU, (HALF - pz) * PPU, facing, 1.3);
  }

  toggleMap(open = !this.mapOpen) { this.mapOpen = open; $('bigmapWrap').classList.toggle('hidden', !open); }

  /* ---------------- inventory: a grid you drag things around in ---------------- */
  toggleInv(open = !this.invOpen) {
    this.invOpen = open; $('inv').classList.toggle('hidden', !open); this.tip(null);
    if (!open && this.shopOpen) { this.shopOpen = false; $('shop').classList.add('hidden'); }
    if (open) this.renderInv();
  }

  /* ---------------- the market vendor's stall ---------------- */
  toggleShop(open = !this.shopOpen) {
    if (open === this.shopOpen) return;
    this.shopOpen = open; $('shop').classList.toggle('hidden', !open); this.tip(null);
    if (open) { this.toggleTree(false); this.toggleStable(false); this.toggleInv(true); } else this.renderInv();
  }

  /* ---------------- the stable: mounts and pets ---------------- */
  mountBtn(show: boolean) { $('btnMount').classList.toggle('hidden', !show); }
  toggleStable(open = !this.stableOpen) {
    if (open === this.stableOpen) return;
    this.stableOpen = open; $('stable').classList.toggle('hidden', !open);
    if (open) { this.toggleTree(false); this.toggleShop(false); this.renderStable(); }
  }
  private renderStable() {
    const v = this.refreshInv(); $('stableGold').innerHTML = `${tr('Gold')} <b>${v.gold}</b>`;
    const fill = (id: string, kind: 'mount' | 'pet', list: BeastRow[]) => {
      const el = $(id); el.innerHTML = '';
      for (const r of list) {
        const d = document.createElement('div'); d.className = `item${r.active ? ' here' : ''}`;
        d.innerHTML = `<span><b>${r.icon} ${escapeHtml(r.name)}</b><small>${escapeHtml(r.info)}</small></span>`;
        const b = document.createElement('button'); b.textContent = r.active ? tr('With you') : r.owned ? tr('Take along') : tr('Buy · {0} gold', r.price);
        b.disabled = r.active || (!r.owned && v.gold < r.price);
        b.addEventListener('click', (e) => { e.stopPropagation(); this.actions.beast(kind, r.id); this.renderStable(); });
        d.appendChild(b); el.appendChild(d);
      }
    };
    fill('stableMounts', 'mount', v.stable.mounts); fill('stablePets', 'pet', v.stable.pets);
  }
  private renderShop(v: InvView) {
    if (!this.shopOpen) return;
    $('shopName').textContent = v.vendor; $('shopGold').innerHTML = `${tr('Gold')} <b>${v.gold}</b> · ${tr('Potions')} <b>${v.potions}</b>`;
    const grid = $('shopGrid'); grid.innerHTML = '';
    for (let i = 0; i < SHOP_CELLS; i++) grid.appendChild(this.cell(v.shop[i] ?? null, { shop: i }, 'sell'));
    const pot = $('shopPotion') as HTMLButtonElement; pot.textContent = `🧪 ${tr('Healing potion')} · ${tr('{0} gold', POTION_PRICE)}`; pot.disabled = v.gold < POTION_PRICE;
  }

  private cell(it: Item | null, src: Src, drop: string) {
    const d = document.createElement('div'); d.className = 'cell'; d.dataset.drop = drop;
    if (!it) return d;
    d.classList.add(`q${it.rarity}`); d.innerHTML = `<span>${icon(it)}</span>`;
    if (!canWear(it, this.lvl)) { d.classList.add('toohigh'); d.innerHTML += `<em>${it.req}</em>`; }
    d.addEventListener('pointerdown', (e) => {
      if (e.button === 2) { this.quick(src, it); return; }
      const now = performance.now(); if (this.lastTap.id === it.id && now - this.lastTap.t < 350) { this.lastTap.t = 0; this.quick(src, it); return; }
      this.lastTap = { id: it.id, t: now };
      this.drag = { src, it, x: e.clientX, y: e.clientY, ghost: null }; this.tip(it, d, 'shop' in src); e.preventDefault();
    });
    d.addEventListener('pointerenter', () => { if (!this.drag) this.tip(it, d, 'shop' in src); });
    d.addEventListener('pointerleave', () => { if (!this.drag) this.tip(null); });
    return d;
  }

  /** Right-click or double-tap: put it on or take it off; at a vendor's stall, buy it or sell it. */
  private quick(src: Src, it: Item) {
    if ('shop' in src) this.actions.buy(it); else if ('bag' in src) { if (this.shopOpen) this.actions.sell(it); else this.actions.equip(it); } else this.actions.unequip(src.eq);
    this.drag = null; this.tip(null); this.renderInv();
  }

  private dragMove(e: PointerEvent) {
    const d = this.drag; if (!d) return;
    if (!d.ghost && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
      d.ghost = document.createElement('div'); d.ghost.className = `cell ghost q${d.it.rarity}`; d.ghost.innerHTML = `<span>${icon(d.it)}</span>`;
      document.body.appendChild(d.ghost); this.tip(null);
    }
    if (d.ghost) {
      d.ghost.style.left = `${e.clientX - 24}px`; d.ghost.style.top = `${e.clientY - 24}px`;
      for (const el of document.querySelectorAll('.cell.over, #shopSell.over')) el.classList.remove('over');
      this.dropTarget(e)?.classList.add('over');
    }
  }

  private dropTarget(e: PointerEvent) {
    const g = this.drag?.ghost; if (g) g.style.display = 'none';
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop]') as HTMLElement | null;
    if (g) g.style.display = ''; return el;
  }

  private dragEnd(e: PointerEvent) {
    const d = this.drag; if (!d) return;
    if (!d.ghost) { this.drag = null; return; } // a plain tap: the tooltip stays up
    const to = this.dropTarget(e)?.dataset.drop ?? ''; d.ghost.remove(); this.drag = null;
    const [kind, arg] = to.split(':');
    if ('shop' in d.src) { if (kind === 'bag' || kind === 'eq') this.actions.buy(d.it); }
    else if ('bag' in d.src) {
      if (kind === 'eq' && arg === d.it.slot) this.actions.equip(d.it);
      else if (kind === 'bag') this.actions.move(d.src.bag, Number(arg));
      else if (kind === 'sell') this.actions.sell(d.it);
    } else if (kind === 'bag' || kind === 'sell') {
      this.actions.unequip(d.src.eq);
      if (kind === 'sell') this.actions.sell(d.it);
    }
    this.renderInv();
  }

  /** Item card beside the hovered cell, with a comparison against what is worn. */
  private tip(it: Item | null, at?: HTMLElement, wares = false) {
    const t = $('tip'); t.classList.toggle('hidden', !it); if (!it || !at) return;
    const worn = this.refreshInv().eq[it.slot]; const isWorn = worn === it;
    const diff = (a: number, b: number, label: string) => (a === b ? '' : `<i class="${a > b ? 'up' : 'dn'}">${a > b ? '+' : ''}${a - b} ${label}</i>`);
    let html = `<b style="color:${RARITY_COLORS[it.rarity]}">${escapeHtml(itemName(it.name))}</b><small>${tr(RARITY_NAMES[it.rarity])} · ${tr(it.slot)}</small><p>${itemStats(it)}</p>`;
    if (it.req) html += `<small class="${canWear(it, this.lvl) ? 'reqok' : 'reqno'}">${tr('Requires level {0}', it.req)}</small>`;
    if (worn && !isWorn) {
      html += `<small>${tr('Equipped')}: ${escapeHtml(itemName(worn.name))}</small><p class="cmp">${diff(it.dmg, worn.dmg, tr('Damage'))}${diff(it.armor, worn.armor, tr('Armor'))}${diff(it.hp, worn.hp, tr('Life'))}${diff(it.crit, worn.crit, tr('Crit'))}</p>`;
    }
    html += `<small>${isWorn ? tr('Equipped') : wares ? `${tr('Costs {0} gold', itemPrice(it))} · ${tr('right-click to buy')}` : tr('Sells for {0} gold', itemValue(it)) + (this.shopOpen ? ` · ${tr('right-click to sell')}` : '')}</small>`;
    t.innerHTML = html;
    const r = at.getBoundingClientRect(); const w = 230;
    t.style.left = `${r.left < w + 20 ? r.right + 8 : Math.min(window.innerWidth - w - 6, r.left - w - 8)}px`; t.style.top = `${Math.max(6, Math.min(window.innerHeight - 190, r.top))}px`;
  }

  renderInv() {
    if (!this.invOpen) return;
    const v = this.refreshInv(); this.lvl = v.level;
    $('invName').textContent = `${v.name} · ${v.cls}`;
    $('invStats').innerHTML =
      `${tr('Level')} <b>${v.level}</b><br>${tr('Life')} <b>${v.maxHp}</b><br>${tr('Damage')} <b>${v.dmg}</b><br>${tr('Armor')} <b>${v.armor}</b><br>${tr('Crit')} <b>${v.crit}%</b><br>${tr('Gold')} <b>${v.gold}</b> · ${tr('Potions')} <b>${v.potions}</b>`;
    const doll = $('invDoll'); doll.innerHTML = '';
    for (const slot of SLOTS) {
      const c = this.cell(v.eq[slot], { eq: slot }, `eq:${slot}`); c.classList.add('slot');
      if (!v.eq[slot]) c.innerHTML = `<span class="dim">${SLOT_ICON[slot]}</span>`;
      const lab = document.createElement('label'); lab.textContent = tr(slot[0].toUpperCase() + slot.slice(1)); c.appendChild(lab); doll.appendChild(c);
    }
    // one tab for each kind of item, so weapons, armor and amulets never mix
    const tabs = $('invTabs'); tabs.innerHTML = '';
    for (const slot of SLOTS) {
      const n = v.bag.filter((it) => it.slot === slot).length;
      const b = document.createElement('button'); b.className = slot === this.bagTab ? 'on' : '';
      b.innerHTML = `${SLOT_ICON[slot]} ${tr(TAB_NAMES[slot])}<i>${n}</i>`;
      b.addEventListener('click', () => { this.bagTab = slot; this.tip(null); this.renderInv(); });
      tabs.appendChild(b);
    }
    $('invCount').textContent = `${v.bag.length} / ${BAG_CELLS}`;
    const bag = $('invBag'); bag.innerHTML = '';
    const mine = v.bag.map((it, i) => ({ it, i })).filter((x) => x.it.slot === this.bagTab);
    for (let k = 0; k < BAG_CELLS; k++) { const m = mine[k]; bag.appendChild(m ? this.cell(m.it, { bag: m.i }, `bag:${m.i}`) : this.cell(null, { bag: v.bag.length }, `bag:${v.bag.length}`)); }
    const ch = $('invCh'); ch.innerHTML = '';
    v.chapters.forEach((c, i) => {
      const d = document.createElement('div'); d.className = `item${c.unlocked ? '' : ' locked'}${c.here ? ' here' : ''}`;
      d.innerHTML = `<span><b>${'I II III IV V VI'.split(' ')[i]} · ${c.name}</b><small>${c.era}${c.here ? ` · ${tr('you are here')}` : c.unlocked ? '' : ` · ${tr('locked')}`}</small></span>`;
      if (c.unlocked && !c.here && v.canTravel) d.addEventListener('click', () => { this.toggleInv(false); this.actions.travel(i); });
      ch.appendChild(d);
    });
    if (!v.canTravel) { const d = document.createElement('div'); d.className = 'item empty'; d.textContent = tr('In a party, the host chooses the chapter.'); ch.appendChild(d); }
    $('invLog').innerHTML = v.chronicle.length
      ? v.chronicle.map((c) => `<details><summary>${escapeHtml(c.title)}</summary>${c.text.map((t) => `<p>${escapeHtml(t)}</p>`).join('')}</details>`).join('')
      : `<p>${tr('Nothing is written yet.')}</p>`;
    this.renderShop(v);
  }
}

function escapeHtml(s: string) { return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); }
