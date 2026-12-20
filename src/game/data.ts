import { Color3 } from '@babylonjs/core';
import { tr } from './i18n';

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/* ---------- items ---------- */
export type Slot = 'weapon' | 'armor' | 'amulet';
export interface Item {
  id: number; name: string; slot: Slot;
  rarity: number; // 0 common, 1 rare, 2 epic, 3 legendary
  dmg: number; armor: number; hp: number; crit: number;
  /** Hero level needed to wear it (absent or 0: anyone can). */
  req?: number;
}

const BASES: Record<Slot, string[]> = {
  weapon: ['Kastane', 'Kandyan Sword', 'Keteriya Axe', 'Ilukkola Spear', 'Ancient Kaduwa', 'Patisthana Lance', 'Urumi Blade', 'Lion-Hilt Sabre'],
  armor: ["Warrior's Sash", 'Bronze Scale Coat', 'Royal Guard Plate', 'Temple Guardian Mail', 'Elephant-Hide Vest', 'Lacquered Cuirass', 'Kingsguard Harness'],
  amulet: ['Naga Stone Amulet', 'Moonstone Charm', 'Yaksha Tooth Talisman', 'Lotus Seal', 'Relic of the Old Kings'],
};
export const RARITY_NAMES = ['Common', 'Rare', 'Epic', 'Legendary'];
export const RARITY_COLORS = ['#d8d8d8', '#4f9dff', '#b86bff', '#ff8a2a'];
const MULT = [1, 1.4, 1.9, 2.7];
let nextId = Date.now() % 1e9;
/** The game keeps the hero's level here, so finer loot can ask for a level a little above it. */
export const loot = { hero: 1 };
export const canWear = (it: Item, level: number) => (it.req ?? 0) <= level;

export function genItem(level: number, minRarity = 0, maxRarity = 3): Item {
  const r = Math.random();
  let rarity = r < 0.03 ? 3 : r < 0.13 ? 2 : r < 0.4 ? 1 : 0;
  rarity = Math.min(Math.max(rarity, minRarity), maxRarity);
  const slot = pick<Slot>(['weapon', 'weapon', 'armor', 'armor', 'amulet']);
  const base = pick(BASES[slot]);
  const m = MULT[rarity] * rand(0.85, 1.15);
  const name = rarity === 3 ? `${base} of the First Kings` : rarity === 2 ? `Royal ${base}` : rarity === 1 ? `Blessed ${base}` : base;
  // common gear fits anyone; rare fits now; epic and legendary pieces have to be grown into
  const it: Item = { id: nextId++, name, slot, rarity, dmg: 0, armor: 0, hp: 0, crit: 0, req: rarity === 0 ? 0 : loot.hero + rarity - 1 };
  if (slot === 'weapon') {
    it.dmg = Math.round((4 + level * 2) * m);
    if (rarity >= 2) it.crit = rarity * 2;
  } else if (slot === 'armor') {
    it.armor = Math.round((3 + level * 1.5) * m);
    if (rarity >= 1) it.hp = Math.round(level * 4 * m);
  } else {
    it.hp = Math.round((10 + level * 6) * m);
    it.crit = 2 + rarity * 2;
  }
  return it;
}

export function itemStats(it: Item): string {
  const s: string[] = [];
  if (it.dmg) s.push(tr('+{0} damage', it.dmg));
  if (it.armor) s.push(tr('+{0} armor', it.armor));
  if (it.hp) s.push(tr('+{0} life', it.hp));
  if (it.crit) s.push(tr('+{0}% crit', it.crit));
  return s.join(' · ');
}
export const itemValue = (it: Item) => 5 + (it.dmg + it.armor + Math.round(it.hp / 4)) * (1 + it.rarity);
/** What a market vendor asks for it. */
export const itemPrice = (it: Item) => itemValue(it) * 4;
export const POTION_PRICE = 25;

/* ---------- classes and skills ---------- */
export type SkillKind = 'slash' | 'shot' | 'whirl' | 'leap' | 'roar' | 'flame' | 'volley' | 'nova' | 'blast' | 'ward' | 'dodge' | 'blink';
export interface SkillDef {
  kind: SkillKind; name: string; key: string; code: string; cd: number; mana: number; icon: string;
  mult?: number; r?: number; color?: number[];
}
const KEYS: [string, string][] = [['LMB', 'Attack'], ['Q', 'KeyQ'], ['E', 'KeyE'], ['R', 'KeyR'], ['F', 'KeyF'], ['␣', 'Space']];
const sk = (i: number, kind: SkillKind, name: string, icon: string, cd: number, mana: number, mult = 1, r = 0, color?: number[]): SkillDef =>
  ({ kind, name, icon, cd, mana, mult, r, color, key: KEYS[i]?.[0] ?? '', code: KEYS[i]?.[1] ?? '' });

export interface ClassDef {
  id: string; name: string; blurb: string; hp: number; hpPer: number; dmg: number; dmgPer: number; speed: number; crit: number; regen: number;
  weapon: 'sword' | 'bow' | 'club' | 'staff'; shield: boolean; skills: SkillDef[];
  model: string; gear: [string, string, string, string]; // weapon, shield, headgear, cape mesh names
}
/* ---------- skill tree ---------- */
/** Skill points that must already be spent before skill i can be learned or ranked. Skill 5 is the dodge; 6 to 8 are the extra skills. */
export const SKILL_GATES = [0, 0, 1, 3, 5, 0, 2, 4, 6];
/** The skills that appear in the tree: the basic attack and seven others, of which four fit on the bar. */
export const ACTIVE = [0, 1, 2, 3, 4, 6, 7, 8];
export const BAR_KEYS: [string, string][] = [['Q', 'KeyQ'], ['E', 'KeyE'], ['R', 'KeyR'], ['F', 'KeyF']];
export const SKILL_MAX = 5;
/** Skills that deal no damage only get faster with rank. */
export const UTILITY: SkillKind[] = ['roar', 'ward', 'dodge', 'blink'];
/** What each kind of skill does, in a sentence, for the skill tree. */
export const KIND_DESC: Record<SkillKind, string> = {
  slash: 'A melee strike that hits every foe in front of you.',
  shot: 'Fires a bolt at the point you aim at.',
  whirl: 'Spin for a moment, striking everything around you again and again.',
  leap: 'Leap to the point you aim at and slam the ground, hitting all foes there.',
  roar: 'Stuns nearby foes and raises your damage by 35% for 6 seconds.',
  flame: 'A piercing missile that passes through every foe in its path.',
  volley: 'Looses seven missiles in a wide fan.',
  nova: 'A shockwave around you that damages and briefly stuns.',
  blast: 'Calls down a strike on the area you aim at after a short delay.',
  ward: 'Heals 35% of your life, makes you untouchable for a moment and stuns foes close by.',
  dodge: 'A quick roll out of danger.', blink: 'Vanish and reappear a short way off.',
};
export interface PassiveDef { id: string; name: string; icon: string; text: string; per: number; gate: number; max: number }
export const PASSIVES: PassiveDef[] = [
  { id: 'vigor', name: 'Vigor', icon: '❤️', text: '+{0}% life', per: 8, gate: 2, max: 3 },
  { id: 'ferocity', name: 'Ferocity', icon: '💢', text: '+{0}% damage', per: 6, gate: 2, max: 3 },
  { id: 'precision', name: 'Precision', icon: '🎯', text: '+{0}% critical chance', per: 4, gate: 4, max: 3 },
  { id: 'flow', name: 'Flow of Prana', icon: '💧', text: '+{0}% prana regeneration', per: 15, gate: 4, max: 3 },
  { id: 'iron', name: 'Iron Skin', icon: '🪨', text: '-{0}% damage taken', per: 5, gate: 6, max: 3 },
  { id: 'swift', name: 'Swiftness', icon: '🦶', text: '+{0}% movement speed', per: 4, gate: 6, max: 3 },
];
/** Each class walks its own path through the passives: its own names, and its own strength in each. */
const CLASS_PASSIVES: Record<string, [string, number][]> = {
  warrior: [["Lion's Heart", 10], ['Sword Arm', 5], ['Battle Eye', 3], ['Steady Breath', 12], ['Shield Wall', 6], ['March Drill', 3]],
  ranger: [['Forest Hardiness', 6], ['Keen Arrows', 6], ['Hawk Eye', 6], ["Hunter's Calm", 15], ['Light Step', 4], ["Deer's Pace", 6]],
  mystic: [['Inner Light', 6], ['Burning Mantra', 7], ['Third Eye', 4], ['Deep Meditation', 22], ['Spirit Shell', 4], ['Wind Walk', 4]],
  slayer: [['Mountain Blood', 12], ['Crushing Blows', 7], ["Giant's Bane", 3], ['Slow Breath', 10], ['Stone Skin', 6], ['Long Stride', 3]],
};
export function passivesFor(cls: string): PassiveDef[] {
  const own = CLASS_PASSIVES[cls]; return own ? PASSIVES.map((d, i) => ({ ...d, name: own[i][0], per: own[i][1] })) : PASSIVES;
}

export const CLASSES: ClassDef[] = [
  {
    id: 'warrior', name: 'Warrior', blurb: 'Sword and shield. Tough, direct, and hard to kill.',
    hp: 100, hpPer: 22, dmg: 10, dmgPer: 3, speed: 7.4, crit: 5, regen: 5, weapon: 'sword', shield: true, model: 'Knight', gear: ['1H_Sword', 'Round_Shield', 'Knight_Helmet', 'Knight_Cape'],
    skills: [sk(0, 'slash', 'Slash', '⚔️', 0.42, 0, 1, 3.1), sk(1, 'whirl', 'Angam Whirl', '🌀', 4, 20, 0.95, 3.4), sk(2, 'leap', "Lion's Leap", '🦁', 6, 15, 2.3, 3.8),
      sk(3, 'roar', "King's Roar", '📯', 12, 20), sk(4, 'flame', 'Guardian Flame', '🔥', 5, 25, 1.9, 1.7, [1, 0.5, 0.1]), sk(5, 'dodge', 'Dodge', '💨', 1.5, 0),
      sk(6, 'nova', 'Shield Slam', '🛡️', 5, 20, 1.6, 4.5, [0.9, 0.85, 0.6]), sk(7, 'ward', 'Iron Guard', '🪖', 16, 20), sk(8, 'blast', 'Sky Hammer', '🔨', 7, 30, 3.0, 4, [1, 0.85, 0.4])],
  },
  {
    id: 'ranger', name: 'Ranger', blurb: 'Bow and speed. Fragile, fast, and deadly from range.',
    hp: 85, hpPer: 18, dmg: 9, dmgPer: 3, speed: 8.3, crit: 13, regen: 6, weapon: 'bow', shield: false, model: 'Rogue', gear: ['2H_Crossbow', '', '', 'Rogue_Cape'],
    skills: [sk(0, 'shot', 'Arrow', '🏹', 0.36, 0, 0.9, 0.7, [0.95, 0.9, 0.6]), sk(1, 'volley', 'Fan of Arrows', '🪶', 4, 20, 0.85, 0.7, [0.95, 0.9, 0.6]), sk(2, 'leap', 'Leopard Pounce', '🐆', 5, 12, 1.4, 3),
      sk(3, 'roar', "Hunter's Cry", '🦅', 12, 20), sk(4, 'flame', 'Piercing Shot', '🎯', 5, 25, 2.6, 1.1, [0.6, 1, 0.8]), sk(5, 'dodge', 'Roll', '💨', 1.2, 0),
      sk(6, 'blast', 'Rain of Arrows', '🌧️', 6, 25, 2.6, 4.5, [0.95, 0.9, 0.6]), sk(7, 'ward', 'Forest Veil', '🌿', 16, 20), sk(8, 'nova', 'Caltrop Burst', '✴️', 5, 20, 1.5, 4.5, [0.8, 0.8, 0.7])],
  },
  {
    id: 'mystic', name: 'Mystic', blurb: 'Spirit fire and old rites. Weak in body, ruinous in power.',
    hp: 75, hpPer: 16, dmg: 11, dmgPer: 3.4, speed: 7.4, crit: 7, regen: 9, weapon: 'staff', shield: false, model: 'Mage', gear: ['2H_Staff', '', 'Mage_Hat', 'Mage_Cape'],
    skills: [sk(0, 'shot', 'Spirit Bolt', '✨', 0.5, 0, 1.05, 0.95, [0.6, 0.8, 1]), sk(1, 'nova', 'Naga Nova', '🐍', 5, 25, 1.7, 5.5, [0.4, 1, 0.6]), sk(2, 'blast', 'Falling Star', '☄️', 6, 30, 3.2, 4.5, [1, 0.6, 0.2]),
      sk(3, 'ward', 'Spirit Ward', '🪷', 14, 25), sk(4, 'flame', 'Cobra Fire', '🔥', 5, 25, 2.2, 1.8, [0.5, 1, 0.3]), sk(5, 'blink', 'Blink', '🌫️', 2.5, 5),
      sk(6, 'volley', 'Spirit Fan', '🪭', 4, 20, 0.8, 0.9, [0.6, 0.8, 1]), sk(7, 'roar', 'Mantra of Fury', '🕉️', 12, 20), sk(8, 'whirl', 'Serpent Coil', '➰', 5, 25, 1.0, 3.6)],
  },
  {
    id: 'slayer', name: 'Giant Slayer', blurb: 'A great club and greater strength. Slow, crushing blows.',
    hp: 130, hpPer: 28, dmg: 12, dmgPer: 3.2, speed: 6.7, crit: 5, regen: 4, weapon: 'club', shield: false, model: 'Barbarian', gear: ['2H_Axe', '', 'Barbarian_Hat', 'Barbarian_Cape'],
    skills: [sk(0, 'slash', 'Cleave', '🪓', 0.62, 0, 1.3, 3.9), sk(1, 'nova', 'Earthshaker', '🌋', 5, 20, 1.9, 5, [1, 0.7, 0.3]), sk(2, 'leap', "Giant's Leap", '⛰️', 7, 15, 2.9, 4.6),
      sk(3, 'roar', 'War Cry', '📯', 12, 20), sk(4, 'flame', 'Boulder Throw', '🪨', 6, 25, 2.7, 2, [0.6, 0.55, 0.5]), sk(5, 'dodge', 'Dodge', '💨', 2, 0),
      sk(6, 'whirl', 'Club Storm', '🌪️', 5, 20, 1.1, 4), sk(7, 'ward', 'Stone Hide', '🗿', 16, 20), sk(8, 'blast', 'Mountain Fall', '🏔️', 7, 30, 3.3, 4.5, [0.6, 0.55, 0.5])],
  },
];

/* ---------- looks ---------- */
export interface Look {
  skin: Color3; cloth: Color3; metal: Color3; torso?: Color3; eyes?: Color3;
  weapon?: 'sword' | 'bow' | 'club' | 'staff' | 'none'; shield?: boolean; ghost?: boolean; helm?: boolean; cape?: boolean;
  /** Downloaded character model to use when it has loaded, the accessory meshes to show on it, and a colour wash. */
  model?: string; show?: string[]; tint?: Color3;
}
const c = (r: number, g: number, b: number) => new Color3(r, g, b);

/** Player appearance, chosen in the character creator. Stored and sent over the network as plain data. */
export interface Custom { name: string; cls: number; skin: number; cloth: number; metal: number; helm: boolean; cape: boolean; shield: boolean; }
export const SKINS = ['#a8734f', '#8b5a3c', '#6e4630', '#c08a62', '#553524'];
export const CLOTHS = ['#9e1a14', '#1f4a8a', '#1d6b3a', '#6a2a86', '#b8791a', '#d8d2c2', '#222226'];
export const METALS = ['#d9b866', '#b9bec9', '#8a5a2c', '#3a3a42'];
export const DEFAULT_CUSTOM: Custom = { name: 'Hero', cls: 0, skin: 0, cloth: 0, metal: 0, helm: true, cape: true, shield: true };
export function customLook(cu: Custom): Look {
  const metal = Color3.FromHexString(METALS[cu.metal] ?? METALS[0]); const k = CLASSES[cu.cls] ?? CLASSES[0];
  return {
    skin: Color3.FromHexString(SKINS[cu.skin] ?? SKINS[0]), cloth: Color3.FromHexString(CLOTHS[cu.cloth] ?? CLOTHS[0]),
    metal, torso: k.id === 'mystic' ? undefined : metal.scale(0.72), weapon: k.weapon, shield: k.shield && cu.shield, helm: cu.helm, cape: cu.cape,
    model: k.model, tint: Color3.Lerp(new Color3(1, 1, 1), Color3.FromHexString(CLOTHS[cu.cloth] ?? CLOTHS[0]), cu.cloth === 0 ? 0 : 0.45),
    show: [k.gear[0], ...(k.shield && cu.shield ? [k.gear[1]] : []), ...(cu.helm ? [k.gear[2]] : []), ...(cu.cape ? [k.gear[3]] : [])],
  };
}

/* ---------- enemies ---------- */
export type Special = 'slam' | 'pounce' | 'nova' | 'volley' | 'barrage' | 'charge';
/**
 * What sets one kind of enemy apart in a fight. frenzy: faster as it dies · blink: steps behind you · kite: keeps its distance ·
 * stone: hard skin, cannot be pushed · phase: fades out of reach · lob: stones dropped where you stand · shield: turns blows aside ·
 * leech: heals on a hit · fan: three bolts · lunge: a sudden rush · wail: a scream around itself instead of a blow ·
 * snipe: one slow, long, heavy shot · bomb: a thrown keg · burst: bursts when it dies · salvo: three quick shots ·
 * ambush: fast and deadly on its first strike · poison: a lingering cloud · skirmish: strikes and falls back · rain: arrows from the sky ·
 * brute: a slow blow that hits everyone near · heal: mends its fellows · rally: stronger in a pack · flank: circles round you between blows ·
 * boulder: one great rock · quake: strikes the ground · regen: heals when left alone.
 */
export type Trait = 'frenzy' | 'blink' | 'kite' | 'stone' | 'phase' | 'lob' | 'shield' | 'leech' | 'fan' | 'lunge' | 'wail' | 'snipe' | 'bomb' | 'burst' | 'salvo'
  | 'ambush' | 'poison' | 'skirmish' | 'rain' | 'brute' | 'heal' | 'rally' | 'flank' | 'boulder' | 'quake' | 'regen';
export interface EnemyDef {
  name: string; hp: number; dmg: number; speed: number; range: number; ranged?: boolean;
  aggro: number; windup: number; atkCd: number; xp: number; scale: number; look: Look;
  elite?: boolean; boss?: boolean; specials?: Special[]; summon?: string; trait?: Trait;
}
const melee = (name: string, look: Look): EnemyDef => ({ name, hp: 42, dmg: 8, speed: 3.3, range: 1.9, aggro: 13, windup: 0.5, atkCd: 1.3, xp: 12, scale: 1, look: { weapon: 'sword', model: 'Skeleton_Warrior', show: ['*'], ...look } });
const ghost = (name: string, look: Look): EnemyDef => ({ name, hp: 24, dmg: 6, speed: 5.4, range: 1.6, aggro: 15, windup: 0.35, atkCd: 1.0, xp: 8, scale: 0.85, look: { weapon: 'none', ghost: true, model: 'Skeleton_Minion', show: ['*'], ...look } });
const ranged = (name: string, look: Look): EnemyDef => ({ name, hp: 30, dmg: 9, speed: 2.9, range: 11, ranged: true, aggro: 16, windup: 0.6, atkCd: 2.0, xp: 14, scale: 1, look: { weapon: 'bow', model: 'Skeleton_Rogue', show: ['*'], ...look } });
const elite = (name: string, specials: Special[], look: Look): EnemyDef => ({ name, hp: 340, dmg: 17, speed: 3.6, range: 2.6, aggro: 20, windup: 0.55, atkCd: 1.4, xp: 130, scale: 1.5, elite: true, specials, look: { weapon: 'sword', shield: true, helm: true, cape: true, model: 'Skeleton_Warrior', show: ['*'], ...look } });
const boss = (name: string, specials: Special[], summon: string, look: Look, scale = 2.6): EnemyDef => ({ name, hp: 1500, dmg: 26, speed: 2.7, range: 4, aggro: 30, windup: 0.8, atkCd: 1.8, xp: 600, scale, boss: true, specials, summon, look: { helm: true, ...look } });

export const ENEMIES: Record<string, EnemyDef> = {
  // the wilds between haven and city, in every age
  stalker: { ...melee('Jungle Stalker', { model: 'Rogue_Hooded', show: ['Knife', 'Knife_Offhand', 'Rogue_Cape'], skin: c(0.3, 0.42, 0.24), cloth: c(0.16, 0.26, 0.12), metal: c(0.3, 0.3, 0.2), eyes: c(0.8, 1, 0.3) }), hp: 26, dmg: 7, speed: 5.9, windup: 0.32, atkCd: 0.9, xp: 10, scale: 0.85, specials: ['pounce'] },
  hunter: { ...ranged('Jungle Hunter', { model: 'Rogue_Hooded', show: ['2H_Crossbow', 'Rogue_Cape'], skin: c(0.34, 0.44, 0.26), cloth: c(0.12, 0.3, 0.14), metal: c(0.3, 0.34, 0.2), eyes: c(0.6, 1, 0.3) }), hp: 28, dmg: 9, speed: 3.4, xp: 15 },
  raider: { ...melee('Sand Raider', { model: 'Rogue_Hooded', show: ['Knife', 'Knife_Offhand', 'Rogue_Cape'], skin: c(0.78, 0.66, 0.46), cloth: c(0.62, 0.44, 0.24), metal: c(0.7, 0.6, 0.4), eyes: c(1, 0.75, 0.3) }), hp: 38, dmg: 9, speed: 4.6, windup: 0.4, atkCd: 1.1, xp: 14, specials: ['charge'] },
  dunearcher: { ...ranged('Dune Archer', { model: 'Rogue_Hooded', show: ['2H_Crossbow', 'Rogue_Cape'], skin: c(0.8, 0.7, 0.5), cloth: c(0.5, 0.36, 0.2), metal: c(0.7, 0.6, 0.4), eyes: c(1, 0.8, 0.4) }), hp: 30, dmg: 10, xp: 16, specials: ['volley'] },
  brute: { ...melee('Grave Brute', { skin: c(0.46, 0.36, 0.3), cloth: c(0.3, 0.1, 0.08), metal: c(0.32, 0.3, 0.3), torso: c(0.3, 0.26, 0.24), eyes: c(1, 0.4, 0.1), weapon: 'club', helm: true }), hp: 135, dmg: 15, speed: 2.5, range: 2.4, windup: 0.75, atkCd: 1.7, xp: 36, scale: 1.4, specials: ['slam'] },
  shaman: { ...ranged('Bone Shaman', { model: 'Skeleton_Mage', weapon: 'staff', skin: c(0.6, 0.5, 0.7), cloth: c(0.3, 0.12, 0.4), metal: c(0.6, 0.4, 0.8), eyes: c(0.9, 0.5, 1) }), hp: 40, dmg: 11, xp: 22, specials: ['volley'] },
  champion: { ...elite('The Vault Warden', ['charge', 'nova'], { skin: c(0.4, 0.42, 0.5), cloth: c(0.12, 0.12, 0.3), metal: c(0.5, 0.55, 0.8), torso: c(0.25, 0.27, 0.45), eyes: c(0.5, 0.7, 1) }), hp: 300, xp: 110 },
  // I · Anuradhapura
  cursed: melee('Cursed Warrior', { skin: c(0.62, 0.6, 0.52), cloth: c(0.22, 0.18, 0.28), metal: c(0.35, 0.35, 0.38), eyes: c(0.5, 0.8, 1) }),
  preta: ghost('Preta', { skin: c(0.35, 0.8, 0.55), cloth: c(0.2, 0.5, 0.4), metal: c(0.2, 0.5, 0.4), eyes: c(1, 1, 0.7) }),
  archer: ranged('Yaksha Archer', { skin: c(0.38, 0.24, 0.34), cloth: c(0.5, 0.15, 0.1), metal: c(0.3, 0.2, 0.1), eyes: c(1, 0.85, 0.2) }),
  captain: elite('The Cursed Captain', ['charge'], { skin: c(0.5, 0.45, 0.4), cloth: c(0.4, 0.05, 0.05), metal: c(0.25, 0.22, 0.2), torso: c(0.2, 0.18, 0.18), eyes: c(1, 0.2, 0.1) }),
  guardian: boss('Guardian of the Sacred Stupa', ['slam'], 'preta', { skin: c(0.5, 0.5, 0.46), cloth: c(0.34, 0.33, 0.3), metal: c(0.4, 0.38, 0.34), torso: c(0.44, 0.43, 0.4), eyes: c(1, 0.55, 0.1), weapon: 'club', model: 'Barbarian', show: ['2H_Axe', 'Barbarian_Hat'] }),
  // II · Sigiriya
  sentinel: melee('Rock Sentinel', { skin: c(0.55, 0.42, 0.32), cloth: c(0.45, 0.25, 0.12), metal: c(0.5, 0.36, 0.2), torso: c(0.48, 0.36, 0.26), eyes: c(1, 0.6, 0.2), helm: true }),
  wraith: ghost('Fresco Wraith', { skin: c(0.95, 0.75, 0.4), cloth: c(0.8, 0.45, 0.2), metal: c(0.8, 0.6, 0.2), eyes: c(1, 1, 1) }),
  slinger: ranged('Cursed Slinger', { skin: c(0.5, 0.38, 0.3), cloth: c(0.6, 0.4, 0.15), metal: c(0.35, 0.25, 0.15), eyes: c(1, 0.5, 0.2) }),
  keeper: elite('Keeper of the Mirror Wall', ['nova'], { skin: c(0.7, 0.55, 0.4), cloth: c(0.85, 0.5, 0.15), metal: c(0.9, 0.75, 0.4), torso: c(0.75, 0.6, 0.3), eyes: c(1, 1, 0.6) }),
  lion: boss('The Lion of Kashyapa', ['pounce', 'nova'], 'wraith', { skin: c(0.78, 0.58, 0.28), cloth: c(0.55, 0.2, 0.08), metal: c(0.9, 0.72, 0.3), torso: c(0.7, 0.5, 0.22), eyes: c(1, 0.3, 0.1), weapon: 'none', model: 'Barbarian', show: ['Barbarian_Cape'] }, 2.4),
  // III · Polonnaruwa
  revenant: melee('Royal Revenant', { skin: c(0.5, 0.52, 0.5), cloth: c(0.15, 0.3, 0.4), metal: c(0.6, 0.62, 0.66), torso: c(0.4, 0.42, 0.46), eyes: c(0.4, 1, 0.9), helm: true, shield: true }),
  marsh: ghost('Marsh Preta', { skin: c(0.4, 0.6, 0.75), cloth: c(0.2, 0.35, 0.5), metal: c(0.2, 0.35, 0.5), eyes: c(0.8, 1, 1) }),
  naga: ranged('Naga Cultist', { model: 'Skeleton_Mage', weapon: 'staff', skin: c(0.25, 0.45, 0.3), cloth: c(0.1, 0.25, 0.2), metal: c(0.5, 0.6, 0.2), eyes: c(0.6, 1, 0.2) }),
  warden: elite('Warden of the Great Tank', ['volley'], { skin: c(0.4, 0.5, 0.55), cloth: c(0.1, 0.25, 0.45), metal: c(0.55, 0.6, 0.7), torso: c(0.35, 0.4, 0.5), eyes: c(0.3, 0.9, 1) }),
  general: boss('The Exiled General', ['charge', 'volley'], 'marsh', { skin: c(0.45, 0.4, 0.38), cloth: c(0.3, 0.05, 0.12), metal: c(0.75, 0.75, 0.8), torso: c(0.5, 0.5, 0.56), eyes: c(1, 0.2, 0.3), weapon: 'sword', shield: true, cape: true, model: 'Knight', show: ['1H_Sword', 'Spike_Shield', 'Knight_Helmet', 'Knight_Cape'] }, 2.1),
  // IV · Kandy
  guard: melee('Fallen Kandyan Guard', { skin: c(0.5, 0.36, 0.28), cloth: c(0.85, 0.82, 0.75), metal: c(0.7, 0.2, 0.15), torso: c(0.6, 0.12, 0.1), eyes: c(1, 0.4, 0.3) }),
  hillspirit: ghost('Hill Spirit', { skin: c(0.75, 0.8, 0.95), cloth: c(0.5, 0.55, 0.8), metal: c(0.5, 0.55, 0.8), eyes: c(1, 1, 1) }),
  marksman: ranged('Rebel Marksman', { skin: c(0.46, 0.33, 0.25), cloth: c(0.3, 0.32, 0.2), metal: c(0.25, 0.2, 0.15), eyes: c(1, 0.7, 0.3) }),
  chieftain: elite('The Oath-Breaker', ['charge', 'nova'], { skin: c(0.48, 0.34, 0.26), cloth: c(0.6, 0.08, 0.08), metal: c(0.85, 0.7, 0.3), torso: c(0.3, 0.28, 0.3), eyes: c(1, 0.25, 0.15) }),
  commander: boss('The Cursed Royal Commander', ['nova', 'charge'], 'hillspirit', { skin: c(0.42, 0.3, 0.26), cloth: c(0.7, 0.1, 0.1), metal: c(0.95, 0.78, 0.35), torso: c(0.75, 0.58, 0.25), eyes: c(1, 0.15, 0.1), weapon: 'club', cape: true, model: 'Knight', show: ['2H_Sword', 'Knight_Helmet', 'Knight_Cape'] }, 2.2),
  // V · Galle
  smuggler: melee('Black Tide Smuggler', { skin: c(0.55, 0.42, 0.36), cloth: c(0.15, 0.15, 0.18), metal: c(0.4, 0.4, 0.42), eyes: c(0.4, 1, 0.8) }),
  drowned: ghost('Drowned Sailor', { skin: c(0.3, 0.6, 0.6), cloth: c(0.1, 0.3, 0.35), metal: c(0.1, 0.3, 0.35), eyes: c(0.7, 1, 1) }),
  marine: ranged('Company Musketeer', { skin: c(0.75, 0.6, 0.52), cloth: c(0.12, 0.2, 0.5), metal: c(0.75, 0.75, 0.78), torso: c(0.15, 0.22, 0.55), eyes: c(0.6, 0.9, 1), helm: true }),
  fortcaptain: elite('Captain of the Black Bastion', ['volley', 'charge'], { skin: c(0.7, 0.56, 0.5), cloth: c(0.1, 0.1, 0.14), metal: c(0.7, 0.7, 0.75), torso: c(0.2, 0.2, 0.26), eyes: c(0.3, 1, 0.8) }),
  // the legend, seen from Lanka: Rama's host of the forest, and Ravana's own guard for the scene played as Rama
  vanara: { ...melee('Vanara Warrior', { model: 'Barbarian', show: ['1H_Axe'], weapon: 'sword', skin: c(0.6, 0.42, 0.24), cloth: c(0.4, 0.26, 0.12), metal: c(0.5, 0.4, 0.25), torso: c(0.62, 0.44, 0.24), eyes: c(1, 0.85, 0.4) }), hp: 58, dmg: 12, speed: 3.9, xp: 20 },
  vanarascout: { ...melee('Vanara Leaper', { model: 'Rogue_Hooded', show: ['Knife', 'Knife_Offhand'], skin: c(0.55, 0.4, 0.22), cloth: c(0.3, 0.22, 0.1), metal: c(0.5, 0.4, 0.25), torso: c(0.5, 0.36, 0.18), eyes: c(1, 0.9, 0.5) }), hp: 36, dmg: 10, speed: 6.2, windup: 0.3, atkCd: 0.9, xp: 16, scale: 0.9, specials: ['pounce'] },
  vanaraslinger: { ...ranged('Vanara Rock-Thrower', { model: 'Rogue_Hooded', show: ['Throwable', 'Rogue_Cape'], skin: c(0.6, 0.45, 0.26), cloth: c(0.36, 0.3, 0.14), metal: c(0.5, 0.4, 0.25), torso: c(0.56, 0.42, 0.22), eyes: c(1, 0.85, 0.4) }), hp: 40, dmg: 13, xp: 22, specials: ['volley'] },
  ramaguard: { ...elite('Guardian of Panchavati', ['charge', 'slam'], { model: 'Knight', show: ['1H_Sword', 'Round_Shield', 'Knight_Helmet', 'Knight_Cape'], skin: c(0.7, 0.55, 0.4), cloth: c(0.2, 0.35, 0.7), metal: c(0.8, 0.8, 0.85), torso: c(0.35, 0.5, 0.9), eyes: c(1, 1, 0.8) }), hp: 420, xp: 180 },
  hanuman: { ...elite('Hanuman, Son of the Wind', ['pounce', 'nova', 'slam'], { model: 'Barbarian', show: ['Barbarian_Cape'], weapon: 'none', shield: false, skin: c(0.95, 0.55, 0.2), cloth: c(0.7, 0.3, 0.08), metal: c(0.9, 0.7, 0.3), torso: c(1, 0.6, 0.22), eyes: c(1, 0.9, 0.4) }), hp: 560, dmg: 21, speed: 5.4, range: 2.6, windup: 0.4, atkCd: 1.1, xp: 220, scale: 1.7 },
  lakshmana: { ...elite('Lakshmana, the Unsleeping', ['volley', 'charge'], { model: 'Rogue', show: ['2H_Crossbow', 'Rogue_Cape'], weapon: 'bow', shield: false, skin: c(0.9, 0.75, 0.45), cloth: c(0.7, 0.55, 0.2), metal: c(0.9, 0.75, 0.35), torso: c(1, 0.82, 0.45), eyes: c(1, 0.95, 0.7) }), hp: 520, dmg: 22, speed: 4.2, range: 10, ranged: true, windup: 0.5, atkCd: 1.4, xp: 240, scale: 1.45 },
  rama: { ...boss('Rama, Prince of Ayodhya', ['volley', 'barrage', 'pounce', 'nova'], 'vanara', { skin: c(0.35, 0.5, 0.85), cloth: c(0.9, 0.7, 0.2), metal: c(0.95, 0.8, 0.35), torso: c(0.4, 0.6, 1), eyes: c(1, 1, 0.8), weapon: 'bow', cape: true, model: 'Rogue', show: ['2H_Crossbow', 'Rogue_Cape'] }, 2.1), hp: 2400, dmg: 30, speed: 3.4, range: 11, ranged: true, xp: 1200 },
  rakshasa: { ...melee('Rakshasa Guard', { model: 'Barbarian', show: ['1H_Axe', 'Barbarian_Round_Shield', 'Barbarian_Hat'], weapon: 'sword', skin: c(0.5, 0.2, 0.2), cloth: c(0.35, 0.08, 0.08), metal: c(0.8, 0.6, 0.25), torso: c(0.6, 0.22, 0.2), eyes: c(1, 0.5, 0.1) }), hp: 60, dmg: 12, xp: 20 },
  ravana: { ...boss('Ravana, Ten-Crowned King of Lanka', ['charge', 'barrage', 'nova', 'slam'], 'rakshasa', { skin: c(0.6, 0.3, 0.2), cloth: c(0.6, 0.08, 0.06), metal: c(1, 0.8, 0.3), torso: c(0.95, 0.72, 0.25), eyes: c(1, 0.2, 0.05), weapon: 'sword', shield: true, cape: true, model: 'Knight', show: ['2H_Sword', 'Knight_Helmet', 'Knight_Cape'] }, 2.5), hp: 2400, dmg: 32, xp: 1200 },
  admiral: boss('The Admiral of the Black Tide', ['barrage', 'volley'], 'drowned', { skin: c(0.5, 0.6, 0.58), cloth: c(0.06, 0.08, 0.14), metal: c(0.85, 0.75, 0.4), torso: c(0.1, 0.13, 0.22), eyes: c(0.2, 1, 0.8), weapon: 'sword', cape: true, model: 'Rogue', show: ['Knife', 'Knife_Offhand', 'Rogue_Cape'] }, 2.2),
};
for (const [k, t] of Object.entries({ cursed: 'frenzy', preta: 'blink', archer: 'kite', sentinel: 'stone', wraith: 'phase', slinger: 'lob', revenant: 'shield', marsh: 'leech', naga: 'fan', guard: 'lunge', hillspirit: 'wail', marksman: 'snipe', smuggler: 'bomb', drowned: 'burst', marine: 'salvo', stalker: 'ambush', hunter: 'poison', raider: 'skirmish', dunearcher: 'rain', brute: 'brute', shaman: 'heal', vanara: 'rally', vanarascout: 'flank', vanaraslinger: 'boulder', ramaguard: 'shield', hanuman: 'regen', rakshasa: 'quake' } as Record<string, Trait>)) ENEMIES[k].trait = t;

/* ---------- regions: one chapter per era of the island's history ---------- */
export interface RegionDef {
  id: string; name: string; title: string; era: string; intro: string;
  sky: number[]; fog: number; hemi: number[]; hemiI: number; sun: number[]; sunI: number;
  grass: string[]; leaf: number[][]; trees: number; palms: boolean;
  kinds: [string, string, string]; elite: string; boss: string;
  music: { root: number; scale: number[]; step: number };
}
const S_BHAIRAV = [0, 1, 4, 5, 7, 8, 11, 12, 13, 16], S_KAFI = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15];
const S_TODI = [0, 1, 3, 6, 7, 8, 11, 12, 13, 15], S_MINOR = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15];

export const REGIONS: RegionDef[] = [
  {
    id: 'anuradhapura', name: 'Anuradhapura', title: 'The Fallen Kingdom', era: 'c. 140 BCE · Reign of Dutugamunu',
    intro: 'The dead walk the sacred city, and the stone guardian of the great stupa has turned on the living.',
    sky: [0.09, 0.12, 0.17], fog: 0.011, hemi: [0.5, 0.58, 0.85], hemiI: 1.0, sun: [1, 0.74, 0.5], sunI: 1.7,
    grass: ['#46502f', '#5a6a36', '#333d24', '#6a6540', '#40402a', '#748650'], leaf: [[0.16, 0.3, 0.14], [0.24, 0.34, 0.12]], trees: 46, palms: false,
    kinds: ['cursed', 'preta', 'archer'], elite: 'captain', boss: 'guardian',
    music: { root: 146.83, scale: S_BHAIRAV, step: 0.3 },
  },
  {
    id: 'sigiriya', name: 'Sigiriya', title: 'The Fortress of Blood', era: '477–495 CE · Reign of Kashyapa I',
    intro: 'A king who feared his own brother built a palace in the sky. His fear never left the rock.',
    sky: [0.16, 0.11, 0.09], fog: 0.009, hemi: [0.75, 0.6, 0.5], hemiI: 0.95, sun: [1, 0.6, 0.32], sunI: 2.0,
    grass: ['#5a5230', '#6f6a38', '#453c22', '#7a6a3c', '#4a4428', '#8a8048'], leaf: [[0.26, 0.32, 0.12], [0.36, 0.34, 0.12]], trees: 34, palms: false,
    kinds: ['sentinel', 'wraith', 'slinger'], elite: 'keeper', boss: 'lion',
    music: { root: 164.81, scale: S_TODI, step: 0.28 },
  },
  {
    id: 'polonnaruwa', name: 'Polonnaruwa', title: 'The Empire of Kings', era: '1153–1186 CE · Reign of Parakramabahu I',
    intro: 'Not one drop of rain was to reach the sea unused. Now the great tank gives back its drowned.',
    sky: [0.08, 0.13, 0.15], fog: 0.012, hemi: [0.5, 0.75, 0.8], hemiI: 1.0, sun: [0.9, 0.9, 0.75], sunI: 1.5,
    grass: ['#3c5234', '#4f6a40', '#2a3c26', '#5a6a48', '#33442c', '#6a8658'], leaf: [[0.12, 0.3, 0.2], [0.18, 0.36, 0.16]], trees: 50, palms: false,
    kinds: ['revenant', 'marsh', 'naga'], elite: 'warden', boss: 'general',
    music: { root: 130.81, scale: S_KAFI, step: 0.3 },
  },
  {
    id: 'kandy', name: 'Kandy', title: 'The Last Kingdom', era: '1594 CE · The hill kingdom defies Portugal at Danture',
    intro: 'Mist hides the passes. The kingdom in the hills has never fallen, and something wants it to.',
    sky: [0.13, 0.16, 0.2], fog: 0.017, hemi: [0.65, 0.72, 0.9], hemiI: 1.05, sun: [0.85, 0.85, 0.95], sunI: 1.2,
    grass: ['#2f5236', '#3f6a44', '#22402a', '#4a6a50', '#2a4630', '#5a8a62'], leaf: [[0.1, 0.28, 0.2], [0.14, 0.34, 0.24]], trees: 60, palms: false,
    kinds: ['guard', 'hillspirit', 'marksman'], elite: 'chieftain', boss: 'commander',
    music: { root: 146.83, scale: S_MINOR, step: 0.27 },
  },
  {
    id: 'galle', name: 'Galle', title: 'The Colonial Coast', era: '1640 CE · The Dutch take the fort from Portugal',
    intro: 'Cannon smoke over the ramparts, and a black tide that brings back every sailor the sea has taken.',
    sky: [0.1, 0.13, 0.18], fog: 0.01, hemi: [0.6, 0.7, 0.9], hemiI: 1.05, sun: [1, 0.8, 0.6], sunI: 1.6,
    grass: ['#5a5a3c', '#6a6a44', '#44442e', '#7a7450', '#504c34', '#8a8660'], leaf: [[0.14, 0.34, 0.16], [0.2, 0.4, 0.14]], trees: 30, palms: true,
    kinds: ['smuggler', 'drowned', 'marine'], elite: 'fortcaptain', boss: 'admiral',
    music: { root: 123.47, scale: S_MINOR, step: 0.26 },
  },
  {
    id: 'lanka', name: 'Lankapura', title: 'The Tale of Ravana', era: 'Before the chronicles · The legend of the Ramayana',
    intro: 'You are Ravana, ten-crowned king of Lanka, master of the flying Dandu Monara. An army of the forest is coming for your island.',
    sky: [0.2, 0.1, 0.08], fog: 0.009, hemi: [0.9, 0.62, 0.45], hemiI: 1.0, sun: [1, 0.55, 0.25], sunI: 2.0,
    grass: ['#4a5a2c', '#5f6e34', '#374422', '#746a3a', '#44482a', '#86904c'], leaf: [[0.14, 0.36, 0.14], [0.2, 0.42, 0.12]], trees: 44, palms: true,
    kinds: ['vanara', 'vanarascout', 'vanaraslinger'], elite: 'hanuman', boss: 'rama',
    music: { root: 110, scale: S_BHAIRAV, step: 0.27 },
  },
];

/* ---------- the map: a long road from the haven in the south to the old city in the north ---------- */
export const BOUND = 56;
/** The southern edge of the map (the northern edge and both sides are at BOUND). */
export const ZMIN = -300;
export const SPAWN = { x: 0, z: -286 };
export const VENDOR_POS = { x: 9, z: -282 };
export const STABLE_POS = { x: -10, z: -284 };
/** Where the stable master's runaway horse waits (Chapter I side quest). */
export const HORSE_POS = { x: 20, z: -205 };
/** The walled vault west of the King's Road: this map's dungeon. */
export const VAULT_POS = { x: -36, z: -218 };
/** The waystation under the city wall, and the place a hero who falls in the north rises again. */
export const WAY_POS = { x: 3, z: -64 };
/** Enemies never follow a hero in here, and nothing can hurt them here. */
export const SAFE = [{ x: 0, z: -282, r: 25 }, { x: WAY_POS.x, z: WAY_POS.z, r: 12 }];
export const inSafe = (x: number, z: number) => SAFE.some((c) => Math.hypot(c.x - x, c.z - z) < c.r);

export type Weather = 'clear' | 'rain' | 'fog' | 'storm' | 'embers' | 'dust' | 'dark';
export interface ZoneDef { id: string; name: string; from: number; to: number; x0?: number; x1?: number }
export const ZONES: ZoneDef[] = [
  { id: 'haven', name: 'The Haven', from: ZMIN - 10, to: -258 },
  { id: 'road', name: "The King's Road", from: -258, to: -166 },
  { id: 'marsh', name: 'The Drowned Marsh', from: -166, to: -56 },
  { id: 'city', name: 'The Old City', from: -56, to: BOUND + 10 },
];
const VAULT_ZONE: ZoneDef = { id: 'vault', name: 'The Sunken Vault', from: 0, to: 0 };
/** The wild lands west of the road: rain forest beside the King's Road, and dry sands beside the marsh. */
export const JUNGLE: ZoneDef = { id: 'jungle', name: 'The Whispering Jungle', from: -256, to: -170, x0: -999, x1: -13 };
export const DESERT: ZoneDef = { id: 'desert', name: 'The Dry Sands', from: -158, to: -68, x0: -999, x1: -15 };
export const inZone = (q: ZoneDef, x: number, z: number, pad = 0) => z >= q.from - pad && z < q.to + pad && x >= (q.x0 ?? -999) && x < (q.x1 ?? 999) + pad;
export const zoneAt = (x: number, z: number) =>
  Math.abs(x - VAULT_POS.x) < 11 && Math.abs(z - VAULT_POS.z) < 11 ? VAULT_ZONE : inZone(JUNGLE, x, z) ? JUNGLE : inZone(DESERT, x, z) ? DESERT : ZONES.find((q) => z >= q.from && z < q.to) ?? ZONES[0];
/** Weather on the King's Road, in the marsh and in the old city, chapter by chapter. */
const WEATHER: Record<string, [Weather, Weather, Weather]> = {
  anuradhapura: ['rain', 'fog', 'embers'], sigiriya: ['dust', 'fog', 'storm'], polonnaruwa: ['rain', 'fog', 'storm'],
  kandy: ['fog', 'rain', 'storm'], galle: ['storm', 'fog', 'embers'], lanka: ['embers', 'fog', 'embers'],
};
export const weatherAt = (r: RegionDef, zone: ZoneDef): Weather =>
  zone.id === 'haven' ? 'clear' : zone.id === 'vault' ? 'dark' : zone.id === 'jungle' ? 'rain' : zone.id === 'desert' ? 'dust' : WEATHER[r.id][zone.id === 'road' ? 0 : zone.id === 'marsh' ? 1 : 2];

export interface CampDef { x: number; z: number; list: string[]; once?: boolean }
const T: number[][] = [[0, 0, 1], [0, 1, 1], [0, 0, 2], [2, 0, 1, 1], [0, 0, 2, 2], [0, 0, 0], [1, 1, 1, 2], [0, 2, 0]];
const CAMP_POS = [[14, -24], [-16, -32], [22, 2], [-34, 16], [26, 22], [-12, 8], [34, -38], [-46, -12]];
/** Every pack on the map: the old city's own, the prowlers of the road, the haunts of the marsh, and the vault's keepers. */
export const campsFor = (r: RegionDef): CampDef[] => {
  const [a, b, c] = r.kinds;
  return [
    ...CAMP_POS.map(([x, z], i) => ({ x, z, list: T[i].map((k) => r.kinds[k]) })),
    { x: 14, z: -240, list: ['stalker', 'stalker', 'stalker'] }, { x: -20, z: -240, list: ['stalker', 'hunter', 'stalker'] }, { x: -30, z: -196, list: ['brute', 'hunter', 'stalker'] }, { x: -14, z: -186, list: [a, c, 'stalker'] },
    { x: 36, z: -226, list: ['brute', 'stalker', 'stalker'] }, { x: -44, z: -184, list: ['hunter', 'hunter', 'stalker'] }, { x: 40, z: -180, list: ['stalker', 'stalker', c] },
    { x: -4, z: -150, list: [b, b, b] }, { x: -36, z: -146, list: ['raider', 'raider', 'dunearcher'] }, { x: 18, z: -138, list: ['shaman', b, b] }, { x: -30, z: -118, list: ['raider', 'raider', 'raider', 'dunearcher'] }, { x: 24, z: -104, list: ['brute', b] },
    { x: -4, z: -92, list: [b, b, c, 'shaman'] }, { x: -46, z: -100, list: ['dunearcher', 'dunearcher', 'raider'] }, { x: 38, z: -84, list: [c, c, b] }, { x: -38, z: -80, list: ['brute', 'raider', 'dunearcher'] },
    { x: VAULT_POS.x - 3, z: VAULT_POS.z, list: ['champion', 'brute', 'shaman', 'stalker'], once: true },
  ];
};
export const CAMP_COUNT = campsFor(REGIONS[0]).length;
export const VENDOR_NAMES = ['Tilaka the Trader', 'Kitti the Trader', 'Vijaya the Trader', 'Banda the Trader', 'Hendrik the Trader'];
export const ELITE_POS = { x: -24, z: -16 };
export const BOSS_POS = { x: 0, z: 8 };
export const PORTAL_POS = { x: 0, z: -2 };
export const LANDMARK = { x: 0, z: 36 };
