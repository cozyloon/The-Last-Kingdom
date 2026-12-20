import {
  AbstractMesh, ArcRotateCamera, Color3, Color4, ColorCurves, DefaultRenderingPipeline, Engine, GlowLayer, ImageProcessingConfiguration, Matrix, Mesh,
  MeshBuilder, ParticleSystem, PointLight, SSAO2RenderingPipeline, Scene, ShaderMaterial, StandardMaterial, Texture, TransformNode, Vector3,
} from '@babylonjs/core';
import { account } from './account';
import { GameAudio } from './audio';
import { Beast, DANDU, Flyer, MOUNTS, PETS, animateBeast, buildBeast, buildDandu, disposeBeast } from './beasts';
import {
  ACTIVE, BAR_KEYS, KIND_DESC, BOSS_POS, BOUND, CAMP_COUNT, CampDef, HORSE_POS, STABLE_POS, WAY_POS, Weather, ZMIN, inSafe, weatherAt, zoneAt, CLASSES, ClassDef, Custom, DEFAULT_CUSTOM, ELITE_POS, ENEMIES, EnemyDef, Item, PORTAL_POS, POTION_PRICE, RARITY_COLORS,
  REGIONS, SKILL_GATES, SKILL_MAX, SPAWN, SkillDef, Special, UTILITY, VENDOR_NAMES, VENDOR_POS, campsFor, canWear, passivesFor, clamp, customLook, genItem, itemPrice, itemValue, loot, rand,
} from './data';
import { itemName, tr } from './i18n';
import { Input } from './input';
import { Rig, animateRig, buildHumanoid, disposeRig, makeArc, mat, prop, sleepRig } from './models';
import { Msg, Net } from './net';
import { ClueDef, NARRATOR, NpcDef, Role, STORY, Step } from './story';
import { cutFor, intro } from './cuts';
import { roadX } from './road';
import { Decal, makeDecal } from './decal';
import { Mist, makeAura, makeMist } from './shaders';
import { World, buildWorld, makeFlare } from './world';
import { Dot, Hud, TreeNode } from '../ui/hud';

const SAVE_KEY = 'the-last-kingdom-save-v2';
const HERO_KEY = 'the-last-kingdom-hero';
const BAG_SIZE = 24;
/** Cutscene shots: target x, y, z, distance, tilt, swing. The landmark from afar, the plaza, the road, the landmark close. */
const CUTS = [[0, 7, 34, 54, 1.25, 0], [-1.4, 1.6, -280, 18, 1.3, 0.5], [0, 2, 8, 30, 1.32, 0.9], [0, 2, -28, 24, 1.15, -0.7], [0, 9, 36, 34, 1.42, 0.5], [-24, 2, -16, 24, 1.2, -0.4]];
const ROLE_LOOK: Record<Role, { model: string; show: string[]; tint: Color3 }> = {
  ravana: { model: 'Knight', show: ['2H_Sword', 'Knight_Helmet', 'Knight_Cape'], tint: new Color3(1, 0.78, 0.32) },
  rama: { model: 'Rogue', show: ['2H_Crossbow', 'Rogue_Cape'], tint: new Color3(0.5, 0.7, 1) },
};
const ROLE_NAME: Record<Role, [string, string]> = { ravana: ['Ravana', 'King of Lanka'], rama: ['Rama', 'Prince of Ayodhya'] };
/** Where the packs of a 'fight' scene gather: just off the road, on the way north. */
/** Where a chapter's "clear them out" fight happens: a different stretch of the road in each chapter. */
const FIGHT_AT = [[11, -246], [-10, -244], [13, -228], [10, -226], [9, -212], [11, -246]];
const TIER_KEY = 'the-last-kingdom-tier';
const FIGHT_OFF = [[0, 0], [6, 7], [-3, 10]];
/** Places a treasure chest may stand (x, z, royal); each visit to a map uses a random handful of them. */
const CHEST_SPOTS: [number, number, boolean][] = [
  [9, -250, false], [-28, -230, false], [-44, -192, true], [16, -200, false], [30, -214, false], [-22, -176, false], [-34, -142, false], [-46, -90, true],
  [26, -152, false], [-8, -102, false], [24, -72, false], [-26, -124, false], [-22, -42, false], [22, -30, false], [34, -8, true], [-36, -30, false], [12, -112, false], [-40, -214, false],
];
interface Chest { id: string; mesh: AbstractMesh; glow: Mesh; x: number; z: number; royal: boolean; open: boolean; col: { x: number; z: number; r: number } }
const BLUE = new Color3(0.35, 0.7, 1);
/** What each kind of weather does: fog thickness, rain per second, daylight, drifting motes, lightning. */
const WX: Record<Weather, { fog: number; rain: number; hemi: number; bolt?: boolean }> = {
  clear: { fog: 1, rain: 0, hemi: 1 }, rain: { fog: 1.5, rain: 800, hemi: 0.85 }, fog: { fog: 2.4, rain: 0, hemi: 0.9 },
  storm: { fog: 1.8, rain: 1300, hemi: 0.7, bolt: true }, embers: { fog: 1.25, rain: 0, hemi: 0.95 }, dust: { fog: 1.5, rain: 0, hemi: 1.3 }, dark: { fog: 2.2, rain: 0, hemi: 0.5 },
};
interface Marker { root: TransformNode; ring: Mesh; ringMat: ShaderMaterial; beam: Mesh; arrow: Mesh }

type EState = 'idle' | 'chase' | 'windup' | 'cast' | 'pounce' | 'chargeWind' | 'charge' | 'dead';
interface Enemy {
  id: number; kind: string; def: EnemyDef; rig: Rig; hp: number; maxHp: number; dmg: number; state: EState;
  t: number; cd: number; stun: number; special: number; spIdx: number; flash: number; animT: number; atk: number; moving: number;
  bar: Mesh; camp: number; dieT: number; enraged: boolean; dirX: number; dirZ: number; hitSet: Set<number>;
  cast: Special | null; fx: number; fz: number; tx: number; tz: number; dur: number; homeX: number; homeZ: number;
  nx: number; nz: number; nr: number; seen: number;
  /** Its trait's own clock, counter, and time left out of reach. */
  tt: number; n: number; veil: number;
  /** Idle wandering: where it is heading, which way it looks, and how long until it picks again. */
  wx: number; wz: number; wf: number; wt: number;
  /** The fire around a boss or champion. */
  aura?: ShaderMaterial;
}
interface Remote {
  id: number; name: string; rig: Rig | null; x: number; z: number; f: number; tx: number; tz: number; tf: number; y: number;
  moving: number; atk: number; whirl: boolean; hp: number; dead: boolean; animT: number;
  ride: string; mount: Beast | null; mountId: string;
  /** The look they chose, kept so their body can be rebuilt when the tale changes who everyone is. */
  cu?: Partial<Custom>;
}
interface Drop {
  mesh: Mesh; kind: 'gold' | 'potion' | 'item'; item?: Item; amount: number; t: number;
  /** Tossed out of the corpse: 0 leaving it, 1 lying on the ground. */
  fly: number; fx: number; fz: number; tx: number; tz: number;
  /** Ground ring and light beams (items only), and the name plate floating over it. */
  extras: Mesh[]; label: HTMLElement | null; lw: number; pull?: boolean;
}
const GOLD = new Color3(1, 0.82, 0.25), RED = new Color3(1, 0.25, 0.12), MINOR = new Color3(0.75, 0.45, 0.12);
interface Fx { mesh: Mesh; m: StandardMaterial; t: number; life: number; r0: number; r1: number; }
interface Shot { mesh: Mesh; vx: number; vz: number; life: number; dmg: number; friendly: boolean; cosmetic: boolean; pierce: boolean; hit: Set<Enemy>; r: number; ps: ParticleSystem | null; }
interface Hazard { mesh: Mesh; mat: ShaderMaterial; x: number; z: number; r: number; t: number; t0: number; dmg: number; friendly: boolean; color: Color3; }
interface Target { id: number; x: number; z: number; }

export class Game {
  readonly engine: Engine;
  readonly scene: Scene;
  private camera: ArcRotateCamera;
  private world!: World;
  private flare: Texture;
  private input: Input;
  private hud: Hud;
  private rig!: Rig;
  private low: boolean;
  private lamp: PointLight | null = null;
  private barBg: StandardMaterial;
  private barFg: StandardMaterial;
  private sparks: ParticleSystem;
  private blood: ParticleSystem;
  private dust: ParticleSystem;
  private portal: Mesh | null = null;
  private npcs: { def: NpcDef; rig: Rig; mark: Mesh; x: number; z: number; off?: boolean }[] = [];
  /** The figure of legend the hero is playing in this scene (their class and skills stay their own). */
  private role: Role | '' = '';
  private flyY = 0;
  /** A scene fought as a duel: the roaming packs stay away. */
  private duel = false;
  private ally: { rig: Rig; x: number; z: number; t: number; cd: number; atk: number } | null = null;
  private clue: { def: ClueDef; mesh: Mesh; x: number; z: number } | null = null;
  private vendor: { name: string; rig: Rig; mark: Mesh; x: number; z: number } | null = null;
  private shop: Item[] = [];
  private goal!: Marker;
  private goal2!: Marker;
  private stable: { name: string; rig: Rig; mark: Mesh; x: number; z: number } | null = null;
  private mount: Beast | null = null;
  private pet: Beast | null = null;
  private petAt = { x: 0, z: 0, f: 0, moving: 0 };
  private mountCd = 0;
  private lost: { horse: Beast; dog: Beast } | null = null;
  private sidePack = false;
  private campList: CampDef[] = [];
  private rain!: ParticleSystem;
  private mist!: Mist;
  private waves: { d: Decal; t: number }[] = [];
  private motes!: ParticleSystem;
  private zoneId = '';
  private wx = WX.clear;
  private boltT = 6;
  private flash = 0;
  private comicWait = 0;
  /** The Esc menu is open. A solo game stands still; a party's world keeps running, so only the hero stops. */
  paused = false;
  onMenu: (open: boolean) => void = () => {};
  private dlg: { lines: { who: string; role: string; text: string; cine?: boolean; shot?: number }[]; i: number; done?: () => void } | null = null;

  private net: Net | null = null;
  private remotes = new Map<number, Remote>();
  private netT = 0;
  private snapT = 0;
  private nextEnemyId = 1;
  private netStage = 0;
  private netKills = 0;

  private running = false;
  preview = false;
  private time = 0;
  private frame = 0;
  private shake = 0;
  private saveT = 0;
  private stepT = 0;
  private travelCd = 0;
  private camTarget = new Vector3(SPAWN.x, 1, SPAWN.z);

  private enemies: Enemy[] = [];
  private drops: Drop[] = [];
  private fx: Fx[] = [];
  private shots: Shot[] = [];
  private hazards: Hazard[] = [];
  private camps = Array.from({ length: CAMP_COUNT }, () => ({ alive: 0, timer: 99, cleared: false }));

  private custom: Custom = { ...DEFAULT_CUSTOM };
  private cls: ClassDef = CLASSES[0];
  private chapter = 0;
  private prog = { chapter: 0, stages: REGIONS.map(() => 0), kills: REGIONS.map(() => 0), seen: REGIONS.map(() => false), unlocked: 0, chests: [] as string[] };
  private p = {
    x: SPAWN.x, z: SPAWN.z, facing: 0, hp: 100, mana: 100, level: 1, xp: 0, gold: 0, potions: 2, tree: {} as Record<string, number>, bar: [-1, -1, -1, -1],
    mounts: [] as string[], pets: [] as string[], mountId: '', petId: '', riding: false, side: 0,
    bag: [] as Item[], eq: { weapon: null, armor: null, amulet: null } as Record<string, Item | null>,
    cds: [0, 0, 0, 0, 0, 0, 0, 0, 0], atk: -1, rollT: 0, rollX: 0, rollZ: 1, whirlT: 0, whirlTick: 0, whirlMult: 1, whirlR: 3.4,
    leapT: 0, leapFX: 0, leapFZ: 0, leapTX: 0, leapTZ: 0, leapMult: 2, leapR: 3.8, buff: 0, invuln: 0, potCd: 0, dead: false, animT: 0,
  };

  constructor(canvas: HTMLCanvasElement, private audio: GameAudio) {
    this.input = new Input(canvas);
    const low = (this.low = this.input.touch);
    this.engine = new Engine(canvas, !low, { stencil: false, powerPreference: 'high-performance' }, false);
    this.baseScale = 1 / Math.min(window.devicePixelRatio || 1, low ? 1.25 : 1.5); this.engine.setHardwareScalingLevel(this.baseScale);
    this.scene = new Scene(this.engine);
    this.scene.skipPointerMovePicking = true;

    this.camera = new ArcRotateCamera('cam', -Math.PI / 2, 0.78, 30, this.camTarget.clone(), this.scene);
    this.camera.fov = 0.6; this.camera.minZ = 1; this.camera.maxZ = 320;
    this.flare = makeFlare(this.scene);

    if (!low) {
      const pipe = new DefaultRenderingPipeline('pipe', true, this.scene, [this.camera]);
      pipe.bloomEnabled = true; pipe.bloomThreshold = 0.55; pipe.bloomWeight = 0.45; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
      pipe.fxaaEnabled = true;
      const ip = pipe.imageProcessing;
      ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      ip.exposure = 1.45; ip.contrast = 1.3;
      ip.vignetteEnabled = true; ip.vignetteWeight = 1.1; ip.vignetteStretch = 0.25;
      const curves = new ColorCurves(); curves.globalSaturation = -12; curves.shadowsHue = 225; curves.shadowsDensity = 35; curves.shadowsSaturation = 25;
      curves.highlightsHue = 32; curves.highlightsDensity = 28; curves.highlightsSaturation = 20;
      ip.colorCurvesEnabled = true; ip.colorCurves = curves;
      try {
        const ssao = new SSAO2RenderingPipeline('ssao', this.scene, { ssaoRatio: 0.5, blurRatio: 1 }, [this.camera]);
        ssao.radius = 1.5; ssao.totalStrength = 0.7; ssao.samples = 12; ssao.maxZ = 120; ssao.expensiveBlur = true; this.ssao = true;
      } catch { /* ambient occlusion is optional */ }
      const glow = new GlowLayer('glow', this.scene, { mainTextureRatio: 0.5, blurKernelSize: 32 });
      glow.intensity = 0.7; this.glow = glow;
      this.lamp = new PointLight('lamp', new Vector3(0, 3, 0), this.scene);
      this.lamp.diffuse = new Color3(1, 0.8, 0.55); this.lamp.specular = Color3.Black(); this.lamp.intensity = 0.7; this.lamp.range = 11;
    } else {
      this.scene.imageProcessingConfiguration.contrast = 1.2; this.scene.imageProcessingConfiguration.exposure = 1.25;
    }

    this.barBg = new StandardMaterial('barBg', this.scene); this.barBg.disableLighting = true; this.barBg.emissiveColor = new Color3(0.04, 0.03, 0.03);
    this.barFg = new StandardMaterial('barFg', this.scene); this.barFg.disableLighting = true; this.barFg.emissiveColor = new Color3(0.75, 0.1, 0.06);
    this.barBg.fogEnabled = this.barFg.fogEnabled = false;

    this.sparks = this.burstSystem(new Color4(1, 0.85, 0.4, 1), new Color4(1, 0.4, 0.1, 1), 0.08, 0.22, 0.35, 9, -14, true);
    this.blood = this.burstSystem(new Color4(0.5, 0.02, 0.02, 1), new Color4(0.25, 0, 0, 1), 0.12, 0.3, 0.55, 5, -16, false);
    this.dust = this.burstSystem(new Color4(0.5, 0.45, 0.38, 0.5), new Color4(0.35, 0.32, 0.28, 0.4), 0.6, 1.6, 0.9, 3.5, 1, false);

    this.goal = this.makeMarker(); this.goal2 = this.makeMarker(); this.buildWeather();
    this.loadHero(); this.load();
    this.buildPlayer();
    this.world = buildWorld(this.scene, low, REGIONS[this.chapter], this.flare);
    this.castShadows(this.rig);
    if (low) { // a phone that struggled last time starts one step above where it ended, so it can recover but does not begin by stuttering
      let t = 0; try { t = Number(localStorage.getItem(TIER_KEY)) || 0; } catch { /* ignore */ }
      this.quality = clamp(Math.floor(t) - 1, 0, 4); if (this.quality) this.phoneTier(this.quality);
    }

    this.hud = new Hud(this.input, {
      equip: (it) => this.equip(it), unequip: (s) => this.unequip(s), sell: (it) => this.sell(it), buyPotion: () => this.buyPotion(),
      travel: (i) => this.travel(i), move: (a, b) => this.moveItem(a, b), learn: (id) => this.learn(id), resetTree: () => this.resetTree(),
      assign: (id, k) => this.assign(id, k), buy: (it) => this.buy(it), beast: (kind, id) => this.takeBeast(kind, id),
    }, () => ({
      name: this.custom.name, cls: tr(this.cls.name), level: this.p.level, gold: this.p.gold, potions: this.p.potions, dmg: this.dmg, armor: this.armor,
      crit: this.crit, maxHp: this.maxHp, eq: this.p.eq, bag: this.p.bag, canTravel: !this.guest,
      chapters: REGIONS.map((r, i) => ({ name: tr(r.name), era: tr(r.era), unlocked: i <= this.prog.unlocked, here: i === this.chapter })),
      chronicle: this.chronicle(), shop: this.shop, vendor: this.vendor?.name ?? '', stable: this.stableView(),
    }), () => this.treeView());

    window.addEventListener('resize', () => this.engine.resize());
    // Esc backs out of whatever is open; with nothing open it brings up the game menu
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || !this.running || e.repeat) return;
      if (this.paused) this.setPaused(false); else if (!this.dlg && !this.hud.invOpen && !this.hud.mapOpen && !this.hud.treeOpen && !this.hud.shopOpen && !this.hud.stableOpen && !this.p.dead) this.setPaused(true);
    });
    window.addEventListener('beforeunload', () => this.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });

    this.engine.runRenderLoop(() => {
      this.acc += this.engine.getDeltaTime();
      if (this.cap30 && this.acc < 31) return; // the weakest phones: a steady thirty frames instead of an uneven forty
      const dt = Math.min(0.05, this.acc / 1000); this.acc = 0;
      if (this.running && !(this.paused && !this.online)) this.update(dt); else if (!this.running) this.idleCamera(dt);
      this.tick++;
      if (this.tick % 10 === 0) this.world.focus(this.camera.target.z);
      if (this.tick % 4 === 0 && this.running) this.world.reveal(this.p.x, this.p.z);
      this.glowOnly(); this.tune();
      if (this.lean >= 1) { this.scene.animationsEnabled = (this.tick & 1) === 0; if (this.lean >= 2 && this.tick % 90 === 0) this.world.calm(); }
      this.scene.render();
      if (this.comicWait > 0 && --this.comicWait === 0 && this.dlg) { // the shot is on screen: ink it into the comic page
        const d = this.dlg; this.hud.comicPanel(canvas, d.lines[d.i].text, d.i + 1, d.lines.length);
      }
    });
  }

  /* ---------------- derived stats ---------------- */
  private sum(k: 'dmg' | 'armor' | 'hp' | 'crit') { return Object.values(this.p.eq).reduce((a, it) => a + (it ? it[k] : 0), 0); }
  get maxHp() { return Math.round((this.cls.hp + this.cls.hpPer * (this.p.level - 1) + this.sum('hp')) * (1 + this.pas('vigor'))); }
  get dmg() { return Math.round((this.cls.dmg + this.cls.dmgPer * (this.p.level - 1) + this.sum('dmg')) * (1 + this.pas('ferocity'))); }
  get armor() { return this.sum('armor'); }
  get crit() { return this.cls.crit + this.sum('crit') + 100 * this.pas('precision'); }

  /* ---------------- skill tree ---------------- */
  private get passives() { return passivesFor(this.cls.id); }
  /** What a passive is worth right now, as a fraction (ranks × the class's own strength in it). */
  private pas(id: string) { return ((this.p.tree[id] ?? 0) * (this.passives.find((d) => d.id === id)?.per ?? 0)) / 100; }
  /** 0 = not learned. The basic attack is always known; the dodge has no ranks. */
  private rank(i: number) { return i === 5 ? 1 : (i === 0 ? 1 : 0) + (this.p.tree[`s${i}`] ?? 0); }
  private get spent() { return Object.values(this.p.tree).reduce((a, b) => a + b, 0); }
  /** One point per level, including the first. */
  get skillPoints() { return this.p.level - this.spent; }
  private cdOf(i: number) { const s = this.cls.skills[i]; return s.cd * (1 - (UTILITY.includes(s.kind) ? 0.08 : 0.05) * Math.max(0, this.rank(i) - 1)); }
  private multOf(i: number) { return (this.cls.skills[i].mult ?? 1) * (1 + 0.12 * Math.max(0, this.rank(i) - 1)); }

  private treeView(): { points: number; nodes: TreeNode[]; bar: { key: string; icon: string; id: string }[] } {
    const pts = this.skillPoints, spent = this.spent; const nodes: TreeNode[] = []; const bar = this.p.bar;
    ACTIVE.forEach((i) => {
      const s = this.cls.skills[i]; const slot = bar.indexOf(i);
      const r = this.rank(i), util = UTILITY.includes(s.kind); const line = (rk: number) => {
        const cd = (s.cd * (1 - (util ? 0.08 : 0.05) * (rk - 1))).toFixed(1);
        return (util ? '' : `${tr('{0}% damage', Math.round((s.mult ?? 1) * (1 + 0.12 * (rk - 1)) * 100))} · `) + tr('Cooldown {0}s', cd) + (s.mana ? ` · ${tr('{0} prana', s.mana)}` : '');
      };
      nodes.push({
        id: `s${i}`, icon: s.icon, name: tr(s.name), kind: i === 0 ? tr('Basic skill') : `${tr('Skill')} · ${slot >= 0 ? BAR_KEYS[slot][0] : tr('not on the skill bar')}`, rank: r, max: SKILL_MAX, gate: SKILL_GATES[i],
        slot, assignable: i > 0 && r > 0, desc: tr(KIND_DESC[s.kind]), need: Math.max(0, SKILL_GATES[i] - spent), passive: false,
        can: pts > 0 && spent >= SKILL_GATES[i] && r < SKILL_MAX, now: r ? line(r) : tr('Not learned'), next: r < SKILL_MAX ? line(r + 1) : '',
      });
    });
    for (const d of this.passives) {
      const r = this.p.tree[d.id] ?? 0;
      nodes.push({ id: d.id, icon: d.icon, name: tr(d.name), kind: tr('Passive'), rank: r, max: d.max, gate: d.gate, slot: -1, assignable: false, desc: `${tr(d.text, d.per)} ${tr('per rank')}`, need: Math.max(0, d.gate - spent), passive: true, can: pts > 0 && spent >= d.gate && r < d.max,
        now: r ? tr(d.text, d.per * r) : tr('Not learned'), next: r < d.max ? tr(d.text, d.per * (r + 1)) : '' });
    }
    return { points: pts, nodes, bar: BAR_KEYS.map(([key], k) => ({ key, icon: bar[k] > 0 ? this.cls.skills[bar[k]].icon : '', id: bar[k] > 0 ? `s${bar[k]}` : '' })) };
  }
  private learn(id: string) {
    const n = this.treeView().nodes.find((x) => x.id === id); if (!n || !n.can) return;
    this.p.tree[id] = (this.p.tree[id] ?? 0) + 1; this.p.hp = Math.min(this.p.hp, this.maxHp); this.audio.rare();
    if (/^s\d$/.test(id)) { // a newly learned skill takes the first free place on the bar
      const i = Number(id.slice(1)), bar = this.p.bar;
      if (i > 0 && this.rank(i) === 1 && !bar.includes(i)) { const k = bar.indexOf(-1); if (k >= 0) bar[k] = i; else this.hud.toast(tr('The skill bar is full · pick a slot for it in the skill tree')); }
      this.syncBar();
    }
    this.save();
  }
  private resetTree() { this.p.tree = {}; this.p.bar = [-1, -1, -1, -1]; this.p.hp = Math.min(this.p.hp, this.maxHp); this.audio.click(); this.syncBar(); this.save(); }
  /** Puts a learned skill in a slot of the bar (swapping if it sat in another), or takes it off again. */
  private assign(id: string, k: number) {
    const i = Number(id.slice(1)), bar = this.p.bar; if (!/^s\d$/.test(id) || i < 1 || this.rank(i) === 0 || k < 0 || k > 3) return;
    if (bar[k] === i) bar[k] = -1; else { const old = bar.indexOf(i); if (old >= 0) bar[old] = bar[k]; bar[k] = i; }
    this.audio.equip(); this.syncBar(); this.save();
  }
  /** Keeps only learned skills on the bar, each once, and seats learned skills that have no place yet. */
  private fixBar() {
    const p = this.p, seen = new Set<number>();
    p.bar = [0, 1, 2, 3].map((k) => { const i = p.bar[k] ?? -1; if (i < 1 || !ACTIVE.includes(i) || this.rank(i) === 0 || seen.has(i)) return -1; seen.add(i); return i; });
    for (const i of ACTIVE) if (i > 0 && this.rank(i) > 0 && !p.bar.includes(i)) { const k = p.bar.indexOf(-1); if (k >= 0) p.bar[k] = i; }
  }
  private syncBar() {
    const s = this.cls.skills, bar = this.p.bar;
    this.hud.setSkills([{ s: s[0], key: 'LMB', code: 'Attack' }, ...BAR_KEYS.map(([key, code], k) => ({ s: bar[k] > 0 ? s[bar[k]] : null, key, code })), { s: s[5], key: '␣', code: 'Space' }]);
  }
  private xpNeed() { return Math.round(50 * Math.pow(this.p.level, 1.5)); }
  private get guest() { return !!this.net && this.net.active && !this.net.isHost; }
  private get online() { return !!this.net && this.net.active; }
  private get myId() { return this.net && this.net.active ? this.net.id : 0; }
  private get stage() { return this.guest ? this.netStage : this.prog.stages[this.chapter]; }
  private get region() { return REGIONS[this.chapter]; }
  private get story() { return STORY[this.chapter]; }
  /** The scene the chapter is on, or null once the chapter is finished. */
  private get step(): Step | null { return this.story.steps[this.stage] ?? null; }
  private get done() { return this.stage >= this.story.steps.length; }
  get regionInfo() { const r = this.region; return { name: r.name, title: r.title, era: r.era, intro: r.intro, index: this.chapter }; }

  /* ---------------- hero ---------------- */
  getCustom(): Custom { return { ...this.custom }; }
  setCustom(cu: Custom) {
    this.custom = { ...cu, name: (cu.name || 'Hero').slice(0, 14) }; this.cls = CLASSES[this.custom.cls] ?? CLASSES[0];
    try { localStorage.setItem(HERO_KEY, JSON.stringify(this.custom)); } catch { /* ignore */ }
    account.saved();
    this.buildPlayer(); this.castShadows(this.rig);
  }
  private loadHero() {
    try { const raw = localStorage.getItem(HERO_KEY); if (raw) this.custom = { ...DEFAULT_CUSTOM, ...JSON.parse(raw) }; } catch { /* ignore */ }
    this.cls = CLASSES[this.custom.cls] ?? CLASSES[0];
  }
  private buildPlayer() {
    if (this.rig) { this.dropShadows(this.rig); disposeRig(this.rig); }
    const look = customLook(this.custom);
    this.rig = buildHumanoid(this.scene, this.role ? { ...look, ...ROLE_LOOK[this.role] } : look);
    this.rig.root.scaling.setAll(this.role === 'ravana' ? 1.3 : 1.12); this.rig.root.position.set(this.p.x, 0, this.p.z);
  }

  /** Called once the downloaded models are in memory: swap the hero over to them. */
  modelsReady() { this.buildPlayer(); this.castShadows(this.rig); }
  /** The scenery pieces have arrived: the map is put up again with them in place of the plain blocks it started with. */
  propsReady() {
    if (this.running) return;
    this.world.dispose(); this.world = buildWorld(this.scene, this.low, this.region, this.flare);
    this.castShadows(this.rig); this.syncBeasts(); this.hud.mapReset(this.world.shapes, tr(this.region.name));
  }

  setPaused(on: boolean) {
    if (!this.running || on === this.paused) return;
    this.paused = on; this.input.attackHeld = false; this.input.endFrame(); // drop keys pressed while the menu was up
    this.hud.prompt(null); if (on) this.save();
    this.onMenu(on);
  }
  get inParty() { return this.online; }
  /** Saves and returns to the title screen (leaving the party, if in one). */
  quit() { this.save(); location.reload(); }

  /* ---------------- lifecycle ---------------- */
  static hasSave() { return !!localStorage.getItem(SAVE_KEY); }
  static clearSave() { localStorage.removeItem(SAVE_KEY); }

  /** Solo play, or co-op when a connected Net is passed in. */
  start(net: Net | null = null) {
    this.net = net; this.preview = false;
    if (net) {
      net.onMsg = (m) => this.onNet(m);
      net.onClose = (why) => { this.hud.toast(why); this.hud.room(null); for (const r of this.remotes.values()) this.removeRemote(r); this.remotes.clear(); };
      this.hud.room(net.code);
    }
    this.fixBar(); this.syncBar();
    this.p.hp = this.maxHp;
    this.loadRegion(this.guest ? 0 : this.prog.chapter, true);
    this.hud.show();
    this.running = true;
    if (this.skillPoints > 0) setTimeout(() => this.hud.toast(tr('You have {0} unspent skill points (K)', this.skillPoints)), 3200);
    if (net) { this.sendHello(); if (net.isHost) net.send({ t: 'meta', ch: this.chapter }); if (net.isHost) this.hud.toast(tr('Party code {0} · share it with your allies', net.code)); }
  }

  private save() {
    if (!this.running) return;
    const p = this.p;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        level: p.level, xp: p.xp, gold: p.gold, potions: p.potions, bag: p.bag, eq: p.eq, tree: p.tree, bar: p.bar, mounts: p.mounts, pets: p.pets, mountId: p.mountId, petId: p.petId, side: p.side, ...this.prog, story: 1,
      }));
    } catch { /* storage unavailable: play on without saving */ }
    account.saved();
  }

  private load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY); if (!raw) return;
      const s = JSON.parse(raw); const p = this.p; const n = REGIONS.length;
      p.level = s.level ?? 1; p.xp = s.xp ?? 0; p.gold = s.gold ?? 0; p.potions = s.potions ?? 2;
      p.mounts = Array.isArray(s.mounts) ? s.mounts : []; p.pets = Array.isArray(s.pets) ? s.pets : []; p.mountId = s.mountId ?? ''; p.petId = s.petId ?? ''; p.side = s.side ?? 0;
      p.bag = s.bag ?? []; p.tree = s.tree && typeof s.tree === 'object' ? s.tree : {}; if (Array.isArray(s.bar)) p.bar = [0, 1, 2, 3].map((k) => (Number.isInteger(s.bar[k]) ? s.bar[k] : -1)); p.eq = { weapon: null, armor: null, amulet: null, ...(s.eq ?? {}) };
      this.prog.chapter = clamp(s.chapter ?? 0, 0, n - 1); this.prog.unlocked = clamp(s.unlocked ?? 0, 0, n - 1);
      if (s.story === 1) {
        this.prog.stages = REGIONS.map((_, i) => clamp(s.stages?.[i] ?? 0, 0, STORY[i].steps.length)); this.prog.kills = REGIONS.map((_, i) => s.kills?.[i] ?? 0);
        this.prog.seen = REGIONS.map((_, i) => !!s.seen?.[i]);
        this.prog.chests = Array.isArray(s.chests) ? s.chests.filter((c: unknown) => typeof c === 'string').slice(-400) : [];
      } else { // a save from before the story existed: finished chapters stay finished, the rest begin their story
        this.prog.stages = REGIONS.map((_, i) => ((s.stages?.[i] ?? 0) >= 3 ? STORY[i].steps.length : 0));
      }
      this.chapter = this.prog.chapter;
    } catch { /* corrupt save: start fresh */ }
  }

  private idleCamera(dt: number) {
    this.time += dt; const cam = this.camera;
    this.rig.root.position.set(this.p.x, 0, this.p.z);
    if (this.preview) { // hero creator: close-up, hero standing to the right of the panel
      cam.alpha = -Math.PI / 2 + 0.25; cam.beta = 1.25; cam.radius = 8.5; cam.target.set(this.p.x - 1.7, 1.25, this.p.z);
      this.rig.root.rotation.y = Math.PI + Math.sin(this.time * 0.6) * 0.7;
      animateRig(this.rig, this.time, 0, (this.time % 4) < 0.3 ? (this.time % 4) / 0.3 : -1);
    } else {
      cam.alpha = -Math.PI / 2 + Math.sin(this.time * 0.12) * 0.5; cam.radius = 46; cam.beta = 1.05; cam.target.set(0, 4, 4);
      this.rig.root.rotation.y = 0; animateRig(this.rig, this.time, 0, -1);
    }
    this.followSun(this.preview ? this.p.x : 0, this.preview ? this.p.z : 4);
    if (this.lamp) this.lamp.position.set(this.p.x, 3, this.p.z - 1.5);
    this.flicker();
  }

  private flicker() {
    this.world.lights.forEach((l, i) => { l.intensity = 1.5 + Math.sin(this.time * 11 + i * 2.1) * 0.18 + Math.sin(this.time * 23 + i) * 0.1; });
  }
  /** Only what actually shines goes through the glow pass; without this the whole view is drawn a second time for it. */
  private glowOnly() {
    const g = this.glow; if (!g) return;
    const act = this.scene.getActiveMeshes(), ids = [-1];
    for (let i = 0; i < act.length; i++) {
      const m = act.data[i], mt = m.material as (StandardMaterial & { emissiveTexture?: unknown }) | null; if (!mt || m.metadata?.dull) continue;
      const c = mt.emissiveColor; if (mt.emissiveTexture || mt.disableLighting || (c && c.r + c.g + c.b > 0.01)) ids.push(m.uniqueId);
    }
    (g as unknown as { _thinEffectLayer: { _includedOnlyMeshes: number[] } })._thinEffectLayer._includedOnlyMeshes = ids;
  }
  private tick = 0; private baseScale = 1; private ssao = false; private quality = 0; private slow = 0; private tuneT = 0;
  /** Watches the frame rate and gives up the costliest effects, one step at a time, on a machine that cannot hold it. */
  private tune() {
    if (this.quality >= (this.low ? 4 : 3) || !this.running || document.hidden || !document.hasFocus()) { this.slow = 0; this.tuneT = 0; return; }
    this.tuneT += this.engine.getDeltaTime() / 1000; if (this.tuneT < 1) return; this.tuneT = 0;
    this.slow = this.engine.getFps() < (this.low ? 42 : 48) ? this.slow + 1 : 0; if (this.slow < (this.low ? 3 : 4)) return;
    this.slow = -3; this.quality++; // a few seconds of grace for the change to show
    if (this.low) { this.phoneTier(this.quality); try { localStorage.setItem(TIER_KEY, String(this.quality)); } catch { /* ignore */ } return; }
    if (this.quality === 1) { if (this.ssao) this.scene.postProcessRenderPipelineManager.detachCamerasFromRenderPipeline('ssao', [this.camera]); else this.quality = 2; }
    if (this.quality === 2) this.engine.setHardwareScalingLevel(this.baseScale * 1.3);
    if (this.quality === 3) { this.engine.setHardwareScalingLevel(this.baseScale * 1.65); if (this.glow) this.glow.isEnabled = false; }
  }
  private acc = 0; private cap30 = false; private lean = 0; private sleepAt = 44;
  /** Phones: what a slow one gives up, step by step. 1: figures move at half rate, no ground mist, softer picture. 2: no fires, motes or heavy rain. 3: softer again. 4: a steady 30 frames. */
  private phoneTier(q: number) {
    this.lean = q; this.engine.setHardwareScalingLevel(this.baseScale * [1, 1.25, 1.55, 1.9, 2.2][Math.min(q, 4)]);
    this.sleepAt = q >= 2 ? 30 : 36; this.cap30 = q >= 4;
    if (q >= 2) { this.world.calm(); this.motes.emitRate = 0; }
  }
  private followSun(x: number, z: number) {
    const map = this.world.shadow?.getShadowMap();
    if (map) { // shadows are redrawn every other frame, and the sun only moves when they are, so they never swim
      if (map.refreshRate !== 0) {
        map.refreshRate = 0; let near: AbstractMesh[] = [], n = 0;
        map.getCustomRenderList = (_pass, list, len) => { // only what stands near the hero can throw a shadow into view
          if (n++ % 12 === 0 && list) {
            near = []; const hx = this.p.x, hz = this.p.z;
            for (let i = 0; i < len; i++) { const m = list[i]; if (!m.isEnabled()) continue; const c = m.getBoundingInfo().boundingSphere.centerWorld; if (Math.abs(c.x - hx) < 52 && Math.abs(c.z - hz) < 52) near.push(m); }
          }
          return near;
        };
      }
      if (this.tick % 2 && this.running) return; map.resetRefreshCounter();
    }
    const s = this.world.sun; s.position.set(x - s.direction.x * 70, -s.direction.y * 70, z - s.direction.z * 70);
  }
  private castShadows(r: Rig) { if (this.world?.shadow) for (const m of r.meshes) this.world.shadow.addShadowCaster(m, false); }
  private dropShadows(r: Rig) { if (this.world?.shadow) for (const m of r.meshes) this.world.shadow.removeShadowCaster(m, false); }

  /* ---------------- chapters ---------------- */
  private clearEntities() {
    for (const e of this.enemies) { disposeRig(e.rig); }
    for (const n of this.npcs) { n.mark.dispose(false, true); disposeRig(n.rig); }
    this.npcs.length = 0; if (this.clue) { this.clue.mesh.dispose(false, true); this.clue = null; }
    if (this.vendor) { this.vendor.mark.dispose(false, true); disposeRig(this.vendor.rig); this.vendor = null; }
    if (this.stable) { this.stable.mark.dispose(false, true); disposeRig(this.stable.rig); this.stable = null; }
    if (this.lost) { disposeBeast(this.lost.horse); disposeBeast(this.lost.dog); this.lost = null; }
    this.sidePack = false;
    this.closeDialog(); this.hud?.toggleShop(false); this.hud?.toggleStable(false);
    for (const d of this.drops) this.freeDrop(d);
    for (const s of this.shots) this.endShot(s);
    for (const h of this.hazards) h.mesh.dispose(false, true);
    for (const f of this.fx) f.mesh.dispose(false, true);
    this.enemies.length = this.drops.length = this.shots.length = this.hazards.length = this.fx.length = 0;
    if (this.portal) { this.portal.dispose(false, true); this.portal = null; }
  }

  private loadRegion(ch: number, first = false) {
    this.clearEntities();
    if (ch !== this.chapter || !this.world) {
      this.world.dispose(); this.chapter = ch;
      this.world = buildWorld(this.scene, this.low, REGIONS[ch], this.flare);
      this.castShadows(this.rig); for (const r of this.remotes.values()) { if (r.rig) this.castShadows(r.rig); this.remoteMount(r, ''); }
    }
    this.chapter = ch; if (!this.guest) this.prog.chapter = ch;
    const p = this.p; p.x = SPAWN.x + (this.myId > 1 ? (this.myId - 2.5) * 2 : 0); p.z = SPAWN.z; p.facing = 0; p.leapT = p.rollT = p.whirlT = 0; p.invuln = 2;
    this.rig.root.position.set(p.x, 0, p.z); this.camTarget.set(p.x, 1, p.z); this.travelCd = 2;
    this.audio.setRegion(this.region.music);
    this.campList = campsFor(this.region); for (const c of this.camps) { c.alive = 0; c.timer = 99; c.cleared = false; }
    p.riding = false; this.syncBeasts(); this.zoneId = '';
    this.buildNpcs(); this.buildChests(); this.restock(); this.hud.mapReset(this.world.shapes, tr(this.region.name)); this.syncSide(); this.syncStep();
    if (!this.guest && this.stage === 0 && !this.prog.seen[ch]) { this.prog.seen[ch] = true; this.narrate(ch === 0 ? [...intro(), ...this.story.prologue] : this.story.prologue); } // a new game opens with the tale of the Seal and the Watch
    this.hud.toast(`${tr(this.region.name)} · ${tr(this.region.era)}`);
    if (!first) this.audio.portal();
    this.save();
  }

  /** Moves the party to another chapter. In co-op only the host may lead. */
  travel(i: number) {
    if (this.guest || i < 0 || i >= REGIONS.length || i > this.prog.unlocked || i === this.chapter) return;
    this.loadRegion(i); this.net?.send({ t: 'region', ch: i }); this.net?.send({ t: 'meta', ch: i });
  }

  private syncPortal() {
    const want = this.done && this.chapter < REGIONS.length - 1;
    if (want && !this.portal) {
      const t = MeshBuilder.CreateTorus('portal', { diameter: 4.4, thickness: 0.35, tessellation: 32 }, this.scene);
      t.rotation.x = Math.PI / 2; t.position.set(PORTAL_POS.x, 2.6, PORTAL_POS.z); t.isPickable = false; t.material = this.fxMat(new Color3(0.4, 0.8, 1), 0.95);
      const d = MeshBuilder.CreateDisc('veil', { radius: 2, tessellation: 32 }, this.scene); d.parent = t; d.rotation.x = -Math.PI / 2; d.isPickable = false;
      d.material = this.fxMat(new Color3(0.15, 0.4, 0.7), 0.45);
      this.portal = t;
    } else if (!want && this.portal) { this.portal.dispose(false, true); this.portal = null; }
  }

  /* ---------------- inventory ---------------- */
  private equip(it: Item) {
    const p = this.p; const i = p.bag.indexOf(it); if (i < 0) return;
    if (!canWear(it, p.level)) { this.hud.toast(tr('Requires level {0}', it.req ?? 0)); return; }
    const old = p.eq[it.slot]; p.bag.splice(i, 1); if (old) p.bag.push(old);
    p.eq[it.slot] = it; p.hp = Math.min(p.hp, this.maxHp); this.audio.equip(); this.save();
  }
  private unequip(slot: string) {
    const p = this.p; const it = p.eq[slot]; if (!it || p.bag.length >= BAG_SIZE) return;
    p.eq[slot] = null; p.bag.push(it); p.hp = Math.min(p.hp, this.maxHp); this.audio.click(); this.save();
  }
  /** Drag and drop inside the bag: swap two cells, or carry an item to the end. */
  private moveItem(from: number, to: number) {
    const b = this.p.bag; if (from === to || from >= b.length) return;
    if (to < b.length) [b[from], b[to]] = [b[to], b[from]]; else b.push(b.splice(from, 1)[0]);
    this.audio.click(); this.save();
  }
  /* ---------------- the market ---------------- */
  private get atVendor() { const v = this.vendor; return !!v && Math.hypot(v.x - this.p.x, v.z - this.p.z) < 8; }
  private sell(it: Item) {
    if (!this.atVendor) return;
    const i = this.p.bag.indexOf(it); if (i < 0) return;
    this.p.bag.splice(i, 1); this.p.gold += itemValue(it); this.shop.push(it); if (this.shop.length > 12) this.shop.shift(); this.audio.coin(); this.save();
  }
  private buy(it: Item) {
    const p = this.p, i = this.shop.indexOf(it); if (i < 0 || !this.atVendor) return;
    if (p.gold < itemPrice(it)) { this.hud.toast(tr('Not enough gold')); return; }
    if (p.bag.length >= BAG_SIZE) { this.hud.toast(tr('Your bag is full')); return; }
    p.gold -= itemPrice(it); this.shop.splice(i, 1); p.bag.push(it); this.audio.coin(); this.save();
  }
  private buyPotion() {
    if (!this.atVendor) return;
    if (this.p.gold < POTION_PRICE) { this.hud.toast(tr('Not enough gold')); return; }
    this.p.gold -= POTION_PRICE; this.p.potions++; this.audio.pickup(); this.save();
  }
  /** Fresh wares on the vendor's mat: mostly plain, a few fine pieces, now and then a treasure. */
  private restock() {
    const il = this.p.level + this.chapter + 1; loot.hero = this.p.level;
    this.shop = [0, 0, 0, 0, 1, 1, 2].map((m) => genItem(il, m)); this.shop.push(genItem(il + 1, Math.random() < 0.25 ? 3 : 1));
  }

  /* ---------------- story: scenes, people, clues ---------------- */
  private questHud() {
    const r = this.region, st = this.step, n = this.story.steps.length; const last = this.chapter === REGIONS.length - 1;
    const era = `${tr('Chapter {0}', 'I II III IV V VI'.split(' ')[this.chapter])} · ${tr(r.era)}`;
    if (!st) return this.hud.quest(era, tr('Chapter complete'), (last ? tr('The Seal holds. Hunt on for relics, or revisit any age from your bag.') : tr('The chronicle has turned its leaf. Step through the gate on the road to {0}.', tr(REGIONS[this.chapter + 1].name))) + this.sideLine());
    const kills = this.guest ? this.netKills : this.prog.kills[this.chapter];
    this.hud.quest(era, `${tr(r.name)}: ${tr(r.title)} · ${this.stage + 1}/${n}`, (st.kind === 'kill' ? `${st.goal} (${Math.min(kills, st.count)} / ${st.count})` : st.goal) + this.sideLine());
  }

  private announce(m: string) { this.hud.toast(m); this.net?.send({ t: 'toast', m }); }

  /** A clear spot at or near the wanted one, so nobody stands inside a wall or a tree. */
  private freeSpot(x: number, z: number) {
    for (let r = 0; r < 12; r += 0.8) for (let a = 0; a < 8; a++) {
      const px = x + Math.cos(a * 0.785) * r, pz = z + Math.sin(a * 0.785) * r;
      if (this.world.colliders.every((c) => Math.hypot(c.x - px, c.z - pz) > c.r + 1)) return { x: px, z: pz };
    }
    return { x, z };
  }

  private buildNpcs() {
    for (const def of this.story.npcs) {
      const s = this.freeSpot(def.x, def.z); const tint = new Color3(...def.tint);
      const rig = buildHumanoid(this.scene, { skin: new Color3(0.72, 0.52, 0.36), cloth: tint.scale(0.7), metal: new Color3(0.5, 0.5, 0.52), weapon: 'none', cape: def.show.length > 0, model: def.model, show: def.show, tint });
      rig.root.position.set(s.x, 0, s.z); rig.root.scaling.setAll(1.12); rig.root.rotation.y = Math.PI; this.castShadows(rig);
      const mark = MeshBuilder.CreatePolyhedron('mark', { type: 1, size: 0.34 }, this.scene);
      mark.parent = rig.root; mark.position.y = 3.2; mark.isPickable = false; mark.material = this.fxMat(new Color3(1, 0.8, 0.25), 0.95);
      this.npcs.push({ def, rig, mark, x: s.x, z: s.z });
    }
    // every town has a trader on the plaza
    const s = this.freeSpot(VENDOR_POS.x, VENDOR_POS.z); const tint = new Color3(0.75, 0.95, 0.6);
    const rig = buildHumanoid(this.scene, { skin: new Color3(0.72, 0.52, 0.36), cloth: tint.scale(0.7), metal: new Color3(0.8, 0.65, 0.3), weapon: 'none', cape: true, model: 'Rogue', show: ['Rogue_Cape'], tint });
    rig.root.position.set(s.x, 0, s.z); rig.root.scaling.setAll(1.12); rig.root.rotation.y = Math.PI; this.castShadows(rig);
    const coin = MeshBuilder.CreateCylinder('coin', { height: 0.09, diameter: 0.62, tessellation: 20 }, this.scene);
    coin.parent = rig.root; coin.position.y = 3.2; coin.rotation.x = Math.PI / 2; coin.isPickable = false; coin.material = this.fxMat(GOLD, 0.95);
    this.vendor = { name: tr(VENDOR_NAMES[this.chapter]), rig, mark: coin, x: s.x, z: s.z };
    // ... and a stable master by the paddock
    const q = this.freeSpot(STABLE_POS.x, STABLE_POS.z); const brown = new Color3(0.95, 0.75, 0.55);
    const rig2 = buildHumanoid(this.scene, { skin: new Color3(0.66, 0.46, 0.32), cloth: brown.scale(0.6), metal: new Color3(0.5, 0.4, 0.3), weapon: 'none', model: 'Barbarian', show: ['Barbarian_Hat'], tint: brown });
    rig2.root.position.set(q.x, 0, q.z); rig2.root.scaling.setAll(1.12); rig2.root.rotation.y = Math.PI; this.castShadows(rig2);
    const shoe = MeshBuilder.CreateTorus('shoe', { diameter: 0.6, thickness: 0.13, tessellation: 16 }, this.scene);
    shoe.parent = rig2.root; shoe.position.y = 3.2; shoe.rotation.x = Math.PI / 2; shoe.isPickable = false; shoe.material = this.fxMat(BLUE, 0.95);
    this.stable = { name: tr('the Stable Master'), rig: rig2, mark: shoe, x: q.x, z: q.z };
  }

  /* ---------------- mounts, pets and the stable ---------------- */
  private get atStable() { const v = this.stable; return !!v && Math.hypot(v.x - this.p.x, v.z - this.p.z) < 8; }
  private stableView() {
    const p = this.p;
    return {
      mounts: MOUNTS.map((m) => ({ id: m.id, icon: m.icon, name: tr(m.name), info: tr('Riding speed +{0}%', Math.round((m.speed - 1) * 100)), price: m.price, owned: p.mounts.includes(m.id), active: p.mountId === m.id })),
      pets: PETS.map((d) => ({ id: d.id, icon: d.icon, name: tr(d.name), info: tr('Follows you and fetches gold and potions'), price: d.price, owned: p.pets.includes(d.id), active: p.petId === d.id })),
    };
  }
  /** At the stable: buy a mount or a pet, or pick which of the ones you own comes along. */
  private takeBeast(kind: 'mount' | 'pet', id: string) {
    const p = this.p, def = kind === 'mount' ? MOUNTS.find((m) => m.id === id) : PETS.find((d) => d.id === id); if (!def || !this.atStable) return;
    const owned = kind === 'mount' ? p.mounts : p.pets;
    if (!owned.includes(id)) {
      if (p.gold < def.price) { this.hud.toast(tr('Not enough gold')); return; }
      p.gold -= def.price; owned.push(id); this.audio.coin();
    } else this.audio.click();
    if (kind === 'mount') p.mountId = id; else p.petId = id;
    this.syncBeasts(); this.save();
  }
  /** Builds the mount and the pet the hero has chosen (again after every change of chapter, since shadows belong to the world). */
  private glow: GlowLayer | null = null;
  private syncBeasts() {
    const p = this.p; const sh = (b: Beast) => { for (const m of b.meshes) { this.world?.shadow?.addShadowCaster(m, false); this.glow?.addExcludedMesh(m); } };
    if (this.mount) { disposeBeast(this.mount); this.mount = null; }
    if (this.pet) { disposeBeast(this.pet); this.pet = null; }
    const fly = this.role === 'ravana', m = fly ? DANDU : MOUNTS.find((x) => x.id === p.mountId), d = PETS.find((x) => x.id === p.petId);
    if (m) { this.mount = 'spec' in m ? buildBeast(this.scene, m.spec) : buildDandu(this.scene); this.mount.root.setEnabled(p.riding); sh(this.mount); } else p.riding = false;
    if (d) { this.pet = buildBeast(this.scene, d.spec); this.petAt = { x: p.x - 1.5, z: p.z - 1.5, f: p.facing, moving: 0 }; sh(this.pet); }
    this.hud?.mountBtn(!!m);
  }
  private toggleMount() {
    const p = this.p; if (p.dead || this.dlg) return;
    if (p.riding) return this.dismount(0.4);
    if (!this.mount) { this.hud.toast(tr('You have no mount yet')); return; }
    if (this.mountCd > 0) { this.hud.toast(tr('Your mount is not ready yet')); return; }
    if (p.leapT > 0 || p.rollT > 0 || p.whirlT > 0) return;
    p.riding = true; p.atk = -1; this.mount.root.setEnabled(true); this.audio.dodge(); this.burst(this.dust, p.x, 0.4, p.z, 14); this.ring(p.x, p.z, 0.5, 3, GOLD, 0.3);
  }
  private dismount(cd: number) {
    const p = this.p; if (!p.riding) return;
    p.riding = false; this.mount?.root.setEnabled(false); this.mountCd = cd; this.flyY = 0; this.collide(p, 0.5); this.burst(this.dust, p.x, 0.4, p.z, 10);
  }
  private updateBeasts(dt: number, moving: number) {
    const p = this.p; this.mountCd -= dt;
    const flying = this.flying; this.flyY += ((flying ? DANDU.height : 0) - this.flyY) * Math.min(1, dt * 2.2);
    if (this.mount && p.riding) {
      const r = this.mount.root; r.position.x = p.x; r.position.z = p.z; r.rotation.y = this.rig.root.rotation.y;
      if (flying) { r.position.y = this.flyY + Math.sin(p.animT * 2) * 0.25; const flap = Math.sin(p.animT * 9) * 0.34; const w = (this.mount as Flyer).wings; w[0].rotation.x = flap; w[1].rotation.x = -flap; }
      else { animateBeast(this.mount, p.animT * 1.3, moving); if (p.leapT > 0) r.position.y = Math.max(0, this.rig.root.position.y - (this.mount.back - 0.42)); } // the horse leaps with its rider
    }
    this.updateAlly(dt);
    if (this.pet) {
      const a = this.petAt, tx = p.x - Math.sin(p.facing) * 1.7 - Math.cos(p.facing) * 1.3, tz = p.z - Math.cos(p.facing) * 1.7 + Math.sin(p.facing) * 1.3;
      const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
      if (d > 32) { a.x = tx; a.z = tz; } else if (d > 0.5) {
        const sp = Math.min(d * 3.5, this.cls.speed * (p.riding ? 2.4 : 1.4)); a.x += (dx / d) * sp * dt; a.z += (dz / d) * sp * dt; a.moving = Math.min(1, sp / 4);
        let dr = Math.atan2(dx, dz) - a.f; while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI; a.f += dr * Math.min(1, dt * 10);
      } else a.moving = 0;
      const r = this.pet.root; animateBeast(this.pet, this.time * 1.4, a.moving); r.position.x = a.x; r.position.z = a.z; r.rotation.y = a.f;
    }
  }

  /* ---------------- Chapter I side quest: the stable master's runaway horse ---------------- */
  private sideLine() {
    const k = this.p.side; if (this.chapter !== 0 || k >= 3) return '';
    return `\n◈ ${k === 0 ? tr('Side quest: speak with the stable master in the haven') : k === 1 ? tr("Side quest: find the runaway horse at the standing stones, east of the King's Road") : tr('Side quest: return to the stable master')}`;
  }
  private sideTarget() {
    const k = this.p.side; if (this.chapter !== 0 || k >= 3 || !this.stable) return null;
    return k === 1 ? { x: HORSE_POS.x, z: HORSE_POS.z, h: 3.3 } : { x: this.stable.x, z: this.stable.z, h: 3 };
  }
  /** Puts the runaway horse and the dog at the standing stones while the hero is looking for them. */
  private syncSide() {
    const want = this.chapter === 0 && this.p.side === 1;
    if (want && !this.lost) {
      const horse = buildBeast(this.scene, MOUNTS[0].spec), dog = buildBeast(this.scene, PETS[0].spec);
      horse.root.position.set(HORSE_POS.x, 0, HORSE_POS.z); horse.root.rotation.y = 2.4; dog.root.position.set(HORSE_POS.x + 1.6, 0, HORSE_POS.z - 1.2); dog.root.rotation.y = 3.6;
      if (this.world.shadow) for (const m of [...horse.meshes, ...dog.meshes]) this.world.shadow.addShadowCaster(m, false);
      this.lost = { horse, dog };
    } else if (!want && this.lost) { disposeBeast(this.lost.horse); disposeBeast(this.lost.dog); this.lost = null; }
    if (this.stable) this.stable.mark.setEnabled(!this.sideTarget() || this.p.side === 1);
    this.questHud();
  }
  private talkStable() {
    const p = this.p, who = this.stable!.name, me = { who: this.custom.name, role: tr(this.cls.name) }; const L = (text: string) => ({ who, role: tr('Keeper of horses and hounds'), text });
    if (this.chapter !== 0 || p.side >= 3) { this.audio.coin(); this.hud.toggleStable(); return; }
    if (p.side === 0) return this.say([
      L(tr("You there, traveller! The dead came over the palisade last night. My best horse bolted up the King's Road with the dog at his heels.")),
      { ...me, text: tr('Which way did they run?') },
      L(tr('North, to the standing stones east of the road, before the river. The cursed prowl there now. Bring him back and he is yours to ride. I am too old to break him again.')),
    ], () => { p.side = 1; this.audio.quest(); this.syncSide(); this.save(); });
    if (p.side === 1) return this.say([L(tr("The standing stones, east of the King's Road, before the river. Mind the dead."))]);
    this.say([
      L(tr('By the Triple Gem, you found him! And that mutt too. Keep them both. They have chosen you.')),
      L(tr('Remember: strike a blow from the saddle and you are on your feet again. And the dog will fetch the gold you miss.')),
      L(tr('If you ever want a faster horse or another companion, my stable is open to you. Here, for your trouble.')),
    ], () => { p.side = 3; p.gold += 150; this.audio.quest(); this.floatAt(p.x, 2.4, p.z, tr('+{0} gold', 150), 'gold'); this.syncSide(); this.save(); this.hud.toggleStable(true); });
  }
  private calmHorse() {
    const p = this.p, who = tr('The runaway horse');
    this.say([
      { who, role: '', text: tr('The bay stallion stamps and shivers among the stones. A village dog stands guard beneath him, hackles up.') },
      { who, role: '', text: tr('You hold out a hand. The dog sniffs it, then wags. The horse lowers his head and lets you take the rope.') },
      { who, role: '', text: tr('You now have a mount and a companion. Press Z to mount or dismount.') },
    ], () => {
      if (!p.mounts.includes('bay')) p.mounts.push('bay'); if (!p.pets.includes('dog')) p.pets.push('dog');
      p.mountId = p.mountId || 'bay'; p.petId = p.petId || 'dog'; p.side = 2; this.audio.levelUp();
      this.syncSide(); this.syncBeasts(); this.save();
    });
  }
  private updateSide(dt: number) {
    const p = this.p, t = this.sideTarget(), g = this.goal2;
    if (!t || this.dlg) g.root.setEnabled(false); else { g.root.setEnabled(true); this.pulse(g, t.x, t.z, t.h, BLUE, false, dt); }
    if (!this.lost) return;
    animateBeast(this.lost.horse, this.time, 0); animateBeast(this.lost.dog, this.time * 1.3, 0); this.lost.horse.head.rotation.y = Math.sin(this.time * 0.8) * 0.3;
    if (!this.guest && !this.sidePack && Math.hypot(HORSE_POS.x - p.x, HORSE_POS.z - p.z) < 34) { // the dead that drove them here
      this.sidePack = true; const k = this.region.kinds;
      [k[0], k[0], 'stalker', 'stalker', 'brute'].forEach((kind, i) => { const s = this.freeSpot(HORSE_POS.x + Math.cos(i * 1.26) * 9, HORSE_POS.z + Math.sin(i * 1.26) * 9); this.spawnEnemy(kind, s.x, s.z, -3); });
    }
  }

  /** Brings the world in line with the current scene: who has something to say, which clue lies waiting, who must be fought. */
  private syncStep() {
    const st = this.step;
    for (const n of this.npcs) { n.mark.setEnabled(false); const w = n.def.when; n.off = !!w && (this.stage < w[0] || this.stage > w[1]); n.rig.root.setEnabled(!n.off); }
    this.setRole(st?.as ?? '');
    if (this.clue && (st?.kind !== 'examine' || st.clue !== this.clue.def.id)) { this.clue.mesh.dispose(false, true); this.clue = null; }
    if (st?.kind === 'examine' && !this.clue) {
      const def = this.story.clues.find((c) => c.id === st.clue)!; const s = this.freeSpot(def.x, def.z);
      const mesh = MeshBuilder.CreateCylinder('clue', { height: 6, diameterTop: 0.1, diameterBottom: 1.1, tessellation: 12 }, this.scene);
      mesh.position.set(s.x, 3, s.z); mesh.isPickable = false; mesh.material = this.fxMat(new Color3(1, 0.8, 0.3), 0.35);
      const core = MeshBuilder.CreateSphere('clueCore', { diameter: 0.7, segments: 8 }, this.scene);
      core.parent = mesh; core.position.y = -2.4; core.isPickable = false; core.material = this.fxMat(new Color3(1, 0.9, 0.5), 0.9);
      this.clue = { def, mesh, x: s.x, z: s.z };
    }
    if (!this.guest) this.stageEnemies();
    this.syncPortal(); this.questHud();
  }

  /**
   * Host only: brings in what the current scene itself calls for. The packs of the road, the marsh, the vault and the city
   * live in their own places all the time (see tickCamps); a fight scene adds its own pack, and the captain and the boss
   * come for their own scenes. Nothing hostile ever stands in the haven or at the waystation, where people talk.
   */
  private stageEnemies() {
    const st = this.step, r = this.region, p = this.p; if (!st || st.kind === 'talk' || st.kind === 'examine') return;
    if (st.kind === 'kill') {
      if (this.enemies.some((e) => e.camp === -2 && e.state !== 'dead') || Math.hypot(this.fightAt[0] - p.x, this.fightAt[1] - p.z) < 27) return;
      const need = st.count - this.prog.kills[this.chapter] + 2;
      for (let i = 0; i < need; i++) {
        const o = FIGHT_OFF[i % FIGHT_OFF.length], s = this.freeSpot(this.fightAt[0] + o[0] + rand(-3.5, 3.5), this.fightAt[1] + o[1] + rand(-3.5, 3.5));
        this.spawnEnemy(r.kinds[[0, 0, 1, 0, 2][i % 5]], s.x, s.z, -2);
      }
      return;
    }
    const kind = st.enemy ?? (st.kind === 'elite' ? r.elite : r.boss), pos = st.at ?? (st.kind === 'elite' ? ELITE_POS : BOSS_POS);
    if (this.enemies.some((e) => e.kind === kind && e.state !== 'dead')) return;
    this.spawnEnemy(kind, pos.x, pos.z);
    if (st.kind === 'elite') for (let i = 0; i < 3; i++) this.spawnEnemy(r.kinds[i === 2 ? 2 : 0], pos.x + Math.cos(i * 2.1) * 4.5, pos.z + Math.sin(i * 2.1) * 4.5);
  }

  /** Host only, a few times a second: packs appear ahead of the party, out of sight, and are put away again far behind it. */
  private tickCamps(el: number) {
    const ts = this.targets(true);
    this.campList.forEach((c, i) => {
      const st = this.camps[i]; let d = 1e9; for (const t of ts) d = Math.min(d, Math.hypot(t.x - c.x, t.z - c.z));
      if (st.alive <= 0) {
        st.timer += el;
        if (!this.duel && d < 52 && d > 29 && !(c.once && st.cleared) && (!st.cleared || st.timer > 50)) this.spawnCamp(i);
      } else if (d > 84) {
        for (let k = this.enemies.length - 1; k >= 0; k--) { const e = this.enemies[k]; if (e.camp === i && e.state !== 'dead') { this.dropShadows(e.rig); disposeRig(e.rig); this.enemies.splice(k, 1); } }
        st.alive = 0; st.timer = 99;
      }
    });
  }

  /** Where the current scene wants the hero to go (shown on the minimap). */
  private objective(): { x: number; z: number } | null {
    const st = this.step; if (!st) return null;
    if (st.kind === 'talk') return this.npcs.find((n) => n.def.id === st.npc) ?? null;
    if (st.kind === 'examine') return this.clue;
    return st.kind === 'elite' ? st.at ?? ELITE_POS : st.kind === 'boss' ? st.at ?? BOSS_POS : { x: this.fightAt[0], z: this.fightAt[1] };
  }

  /** The marker that stands on the current objective: rings spreading on the ground, a shaft of light, an arrow bobbing above. */
  private makeMarker(): Marker {
    const root = new TransformNode('goal', this.scene);
    const part = (m: Mesh, y: number, alpha: number) => { m.parent = root; m.position.y = y; m.isPickable = false; m.material = this.fxMat(GOLD, alpha); return m; };
    const d = makeDecal(this.scene, 1, GOLD); d.mesh.parent = root;
    const beam = part(MeshBuilder.CreateCylinder('goalBeam', { height: 14, diameterTop: 0.25, diameterBottom: 0.6, tessellation: 8 }, this.scene), 7, 0.16);
    const arrow = part(MeshBuilder.CreateCylinder('goalArrow', { height: 1.25, diameterTop: 1, diameterBottom: 0, tessellation: 4 }, this.scene), 4, 0.95);
    root.setEnabled(false); return { root, ring: d.mesh, ringMat: d.mat, beam, arrow };
  }
  private pulse(g: Marker, x: number, z: number, h: number, col: Color3, wide: boolean, dt: number) {
    g.root.position.set(x, 0, z);
    const s = wide ? 3.4 : 1.9; g.ring.scaling.set(s, 1, s); // a steady rune circle on the ground, turning slowly
    g.ringMat.setColor3('color', col); g.ringMat.setFloat('time', this.time); g.ringMat.setFloat('alpha', 0.85);
    const bm = g.beam.material as StandardMaterial; bm.emissiveColor = col; bm.alpha = 0.12;
    g.arrow.position.y = h + 1 + Math.abs(Math.sin(this.time * 3.4)) * 0.6; g.arrow.rotation.y += dt * 2.6; (g.arrow.material as StandardMaterial).emissiveColor = col;
  }

  /** What the marker stands on: the person to speak to, the clue, the foe the scene is about, or the gate onward. */
  private goalTarget(): { x: number; z: number; h: number; foe: boolean } | null {
    const st = this.step, p = this.p;
    if (!st) return this.portal ? { x: PORTAL_POS.x, z: PORTAL_POS.z, h: 5.6, foe: false } : null;
    if (st.kind === 'talk') { const n = this.npcs.find((x) => x.def.id === st.npc); return n ? { x: n.x, z: n.z, h: 3, foe: false } : null; }
    if (st.kind === 'examine') return this.clue ? { x: this.clue.x, z: this.clue.z, h: 2.2, foe: false } : null;
    const want = st.kind === 'elite' ? st.enemy ?? this.region.elite : st.kind === 'boss' ? st.enemy ?? this.region.boss : '';
    let best: Enemy | null = null, bd = 1e9;
    for (const e of this.enemies) {
      if (e.state === 'dead' || (want && e.kind !== want)) continue;
      const d = Math.hypot(e.rig.root.position.x - p.x, e.rig.root.position.z - p.z); if (d < bd) { bd = d; best = e; }
    }
    if (best) return { x: best.rig.root.position.x, z: best.rig.root.position.z, h: 2.5 * best.def.scale, foe: true };
    const o = this.objective(); return o ? { x: o.x, z: o.z, h: 2.5, foe: true } : null;
  }

  private updateGoal(dt: number) {
    const g = this.goal, p = this.p, o = this.dlg ? null : this.goalTarget();
    if (!o) { g.root.setEnabled(false); this.hud.pointer(null); return; }
    g.root.setEnabled(true); this.pulse(g, o.x, o.z, o.h, o.foe ? RED : GOLD, o.foe, dt);
    const sc = this.screen(o.x, 1, o.z); const on = sc.z > 0 && sc.z < 1 && sc.x > 40 && sc.x < window.innerWidth - 40 && sc.y > 70 && sc.y < window.innerHeight - 130;
    this.hud.pointer(on ? null : { ang: Math.atan2(p.z - o.z, o.x - p.x), dist: Math.hypot(o.x - p.x, o.z - p.z), foe: o.foe });
  }

  /** Host only: the scene is finished, move the chapter on. */
  private advance() {
    const ch = this.chapter; if (!this.step) return;
    this.prog.stages[ch]++; this.prog.kills[ch] = 0; this.audio.quest(); this.restock();
    const next = this.step;
    if (next && (next.kind === 'elite' || next.kind === 'boss')) { this.announce(next.toast); if (next.kind === 'boss') { this.shake = 0.8; this.audio.slam(); } }
    if (!next && ch < REGIONS.length - 1) { this.prog.unlocked = Math.max(this.prog.unlocked, ch + 1); this.announce(tr('Chapter complete. A gate opens to {0}', tr(REGIONS[ch + 1].name))); }
    this.syncStep(); this.save(); this.stepCut();
  }

  /** Every objective opens with its own comic panels, drawn at the place it sends the hero to. */
  private stepCut() {
    const at = this.stage, ch = this.chapter, texts = cutFor(ch, at); if (!texts.length) return;
    const show = () => {
      if (this.stage !== at || this.chapter !== ch || this.p.dead) return;
      if (this.dlg) { setTimeout(show, 600); return; }
      const o = this.objective(); this.cutView = o ? [o.x, 2, o.z, 26, 1.18, at % 2 ? 0.6 : -0.6] : null;
      this.say(this.asNarration(texts, at).map((l) => ({ ...l, shot: o ? -1 : l.shot })));
    };
    setTimeout(show, 1100);
  }
  private cutView: number[] | null = null;
  private get fightAt() { const f = FIGHT_AT[this.chapter] ?? FIGHT_AT[0]; return [f[0] + roadX(this.chapter, f[1]), f[1]]; } // beside this chapter's road
  private chests: Chest[] = [];

  /** Treasure chests: a random set of places each time a map is entered; the ones this hero has opened stay gone. */
  private buildChests() {
    for (const c of this.chests) { c.mesh.dispose(); c.glow.dispose(false, true); } this.chests.length = 0;
    const pool = CHEST_SPOTS.map((s, i) => ({ s, i })).filter((c) => !this.prog.chests.includes(`${this.chapter}:${c.i}`));
    for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
    const base = prop('chest_gold');
    for (const { s, i } of pool.slice(0, 9)) {
      const at = this.freeSpot(s[0] + rand(-3, 3), s[1] + rand(-3, 3)); if (inSafe(at.x, at.z)) continue;
      const royal = s[2], k = royal ? 1.5 : 1.05;
      const mesh: AbstractMesh = base ? base.createInstance('chest') : MeshBuilder.CreateBox('chest', { width: 1.3, height: 0.9, depth: 0.9 }, this.scene);
      mesh.position.set(at.x, base ? 0 : 0.45 * k, at.z); mesh.scaling.setAll(k); mesh.rotation.y = rand(0, 6.28); mesh.isPickable = false;
      const glow = MeshBuilder.CreateCylinder('chestGlow', { height: 4.5, diameterTop: 0.05, diameterBottom: 0.7 * k, tessellation: 8 }, this.scene);
      glow.position.set(at.x, 2.6, at.z); glow.isPickable = false; glow.material = this.fxMat(royal ? new Color3(0.8, 0.5, 1) : GOLD, 0.16);
      const col = { x: at.x, z: at.z, r: 0.85 * k }; this.world.colliders.push(col);
      this.chests.push({ id: `${this.chapter}:${i}`, mesh, glow, x: at.x, z: at.z, royal, open: false, col });
    }
  }
  private openChest(c: Chest) {
    const p = this.p, il = p.level + this.chapter; c.open = true; this.prog.chests.push(c.id);
    this.audio.coin(); this.audio.quest(); this.burst(this.sparks, c.x, 1, c.z, 26); this.ring(c.x, c.z, 0.5, c.royal ? 6 : 4, GOLD, 0.5);
    for (let k = 0; k < (c.royal ? 3 : 1); k++) this.drop('gold', c.x, c.z, Math.round(rand(14, 30) * (1 + p.level * 0.3)));
    if (c.royal || Math.random() < 0.5) this.drop('potion', c.x, c.z, 1);
    const items = c.royal ? [genItem(il + 1, 2, 3), genItem(il + 1, 1, 2), genItem(il, 0, 1)] : Math.random() < 0.7 ? [genItem(il, 0, 2)] : [genItem(il, 0, 1), genItem(il, 0, 1)];
    items.forEach((it, k) => this.drop('item', c.x, c.z, 0, it, k, items.length));
    this.hud.toast(tr(c.royal ? 'A royal chest! Treasure spills out' : 'You open the chest'));
    c.glow.setEnabled(false); const cols = this.world.colliders, at = cols.indexOf(c.col); if (at >= 0) cols.splice(at, 1);
    setTimeout(() => c.mesh.setEnabled(false), 900); this.save();
  }

  /** Nobody in sight: each kind keeps itself busy in its own way around the place it guards. */
  private wander(e: Enemy, dt: number) {
    const pos = e.rig.root.position, def = e.def; e.wt -= dt;
    const kind = def.boss ? 4 : def.elite ? 3 : def.look.ghost ? 2 : def.ranged ? 1 : 0;
    if (e.wt <= 0) { // [how far it roams, shortest and longest spell, how often it just stands and looks about]
      const [reach, lo, hi, rest] = [[5.5, 2, 4.5, 0.3], [4, 3, 6, 0.5], [7, 1.2, 2.6, 0.05], [3.5, 3, 6, 0.4], [0, 2.5, 5, 1]][kind];
      e.wt = rand(lo, hi);
      if (Math.random() < rest) { e.wx = pos.x; e.wz = pos.z; e.wf = rand(0, 6.28); }
      else { const a = rand(0, 6.28), r = rand(reach * 0.3, reach); e.wx = e.homeX + Math.cos(a) * r; e.wz = e.homeZ + Math.sin(a) * r; if (inSafe(e.wx, e.wz)) { e.wx = e.homeX; e.wz = e.homeZ; } }
    }
    const dx = e.wx - pos.x, dz = e.wz - pos.z, d = Math.hypot(dx, dz); let want = e.wf;
    if (d > 0.5) {
      const sp = def.speed * (kind === 2 ? 0.5 : kind === 3 ? 0.3 : 0.38);
      pos.x += (dx / d) * sp * dt; pos.z += (dz / d) * sp * dt; e.moving = kind === 2 ? 1 : 0.6; want = e.wf = Math.atan2(dx, dz);
    }
    let turn = want - e.rig.root.rotation.y; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI;
    e.rig.root.rotation.y += turn * Math.min(1, dt * 3.5);
  }
  /** The camera distance the player has chosen with the mouse wheel. */
  private zoom = 30;

  /** Puts the hero into (or out of) a legend's shoes: the look changes, the Dandu Monara waits for Ravana, Hanuman stands with Rama. */
  private setRole(role: Role | '') {
    if (role === this.role) return;
    this.role = role; this.p.riding = false; this.flyY = 0; this.buildPlayer(); this.castShadows(this.rig); this.syncBeasts();
    for (const r of this.remotes.values()) if (r.rig) this.remoteBody(r); // allies change with the tale too
    if (this.ally) { this.dropShadows(this.ally.rig); disposeRig(this.ally.rig); this.ally = null; }
    this.duel = role === 'rama';
    if (this.duel) { // the field is cleared for the last day of the war
      for (const e of this.enemies) { this.dropShadows(e.rig); disposeRig(e.rig); } this.enemies.length = 0; for (const c of this.camps) { c.alive = 0; c.timer = 0; }
      const rig = buildHumanoid(this.scene, { skin: new Color3(0.95, 0.55, 0.2), cloth: new Color3(0.7, 0.3, 0.08), metal: new Color3(0.9, 0.7, 0.3), weapon: 'none', cape: true, model: 'Barbarian', show: ['Barbarian_Cape'], tint: new Color3(1, 0.6, 0.25) });
      rig.root.scaling.setAll(1.3); this.castShadows(rig); this.ally = { rig, x: this.p.x - 2, z: this.p.z - 2, t: 0, cd: 0, atk: -1 };
    }
    if (role === 'ravana') this.hud.toast(tr('You are Ravana, King of Lanka. Press Z to board the Dandu Monara and fly.'));
    else if (role === 'rama') this.hud.toast(tr('The tale turns. You are Rama, and Hanuman fights at your side.'));
  }
  private get flying() { return this.p.riding && this.role === 'ravana'; }
  /** Hanuman, when he fights beside the player: he runs down the nearest foe and strikes it, and otherwise keeps close. */
  private updateAlly(dt: number) {
    const a = this.ally; if (!a) return; const p = this.p; a.t += dt; a.cd -= dt; if (a.atk >= 0) { a.atk += dt; if (a.atk > 0.45) a.atk = -1; }
    if (Math.hypot(a.x - p.x, a.z - p.z) > 34) { a.x = p.x - 2; a.z = p.z - 2; }
    let best: Enemy | null = null, bd = 18;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue; const ep = e.rig.root.position, d = Math.hypot(ep.x - a.x, ep.z - a.z);
      if (d < bd && Math.hypot(ep.x - p.x, ep.z - p.z) < 24) { bd = d; best = e; }
    }
    const tx = best ? best.rig.root.position.x : p.x - 2.2, tz = best ? best.rig.root.position.z : p.z - 2.2, dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), reach = best ? 1.6 + best.def.scale : 1.2;
    let moving = 0;
    if (d > reach) { const sp = Math.min(d * 3, 9.5); a.x += (dx / d) * sp * dt; a.z += (dz / d) * sp * dt; moving = 1; }
    else if (best && a.cd <= 0 && !this.guest) { a.cd = 1.1; a.atk = 0; this.hitEnemy(best, Math.round(this.dmg * 0.6), 0.6); this.burst(this.dust, tx, 1, tz, 8); }
    if (d > 0.2) a.rig.root.rotation.y = Math.atan2(dx, dz);
    a.rig.root.position.set(a.x, 0, a.z); animateRig(a.rig, a.t, moving, a.atk);
  }

  /** A talk or an examination was read to the end. Guests ask the host to move the story on. */
  private finishScene(at: number) {
    if (this.guest) this.net?.send({ t: 'adv', st: at }); else if (this.stage === at) this.advance();
  }

  /** Host only: a kill may finish the current scene. */
  private onKill(e: Enemy) {
    const st = this.step, r = this.region; if (!st) return;
    if (st.kind === 'kill') { if (++this.prog.kills[this.chapter] >= st.count) this.advance(); else { this.questHud(); } }
    else if ((st.kind === 'elite' && e.kind === (st.enemy ?? r.elite)) || (st.kind === 'boss' && e.kind === (st.enemy ?? r.boss))) this.advance();
  }

  private say(lines: { who: string; role: string; text: string; cine?: boolean; shot?: number }[], done?: () => void) {
    this.dlg = { lines, i: 0, done }; this.input.attackHeld = false; this.hud.prompt(null); this.showLine();
  }
  private narrate(texts: string[], done?: () => void) { this.say(this.asNarration(texts, 0), done); }
  /** Narration is told as comic panels: each line gets its own shot of the chapter's world. */
  private asNarration(texts: string[], firstShot: number) {
    return texts.map((text, k) => ({ who: tr(NARRATOR), role: tr(this.region.era), text, cine: true as boolean | undefined, shot: (firstShot + k) % CUTS.length as number | undefined }));
  }
  private showLine() {
    const d = this.dlg!, l = d.lines[d.i]; this.audio.click();
    if (!l.cine) { this.hud.comicClose(); this.hud.dialog(l.who, l.role, l.text, d.i + 1, d.lines.length); return; }
    this.hud.dialog(null); this.hud.comicOpen(d.i === 0 || !d.lines[d.i - 1].cine, `${tr(this.region.name)} · ${l.role}`);
    this.comicWait = 3; // let the new shot reach the screen before it is drawn into a panel
  }
  private closeDialog() { if (this.dlg) { this.dlg = null; this.comicWait = 0; this.hud.dialog(null); this.hud.comicClose(); } }
  private nextLine() {
    const d = this.dlg; if (!d || this.comicWait > 0) return;
    if (++d.i < d.lines.length) return this.showLine();
    this.closeDialog(); d.done?.();
  }

  private talkTo(n: { def: NpcDef }) {
    const st = this.step, d = n.def;
    if (st?.kind !== 'talk' || st.npc !== d.id) return this.say([{ who: d.name, role: d.role, text: d.idle }]);
    const at = this.stage, last = at === this.story.steps.length - 1, ch = this.chapter;
    const lines: { who: string; role: string; text: string; cine?: boolean; shot?: number }[] = st.lines.map((l) => (l.who ? { who: this.role ? tr(ROLE_NAME[this.role][0]) : this.custom.name, role: this.role ? tr(ROLE_NAME[this.role][1]) : tr(this.cls.name), text: l.text } : { who: d.name, role: d.role, text: l.text }));
    if (last) lines.push(...this.asNarration(this.story.epilogue, 3)); // the chronicle carries the tale on to the next age
    this.say(lines, () => {
      this.finishScene(at);
      if (last && ch === REGIONS.length - 1) setTimeout(() => document.getElementById('victory')!.classList.remove('hidden'), 800);
    });
  }

  private examine() {
    const c = this.clue; if (!c) return; const at = this.stage;
    const st = this.step; const told = st?.kind === 'examine' && st.cine ? this.asNarration(c.def.text, 2) : c.def.text.map((text) => ({ who: tr('You examine {0}', c.def.name), role: '', text }));
    this.say(told, () => this.finishScene(at));
  }

  /** Per frame: the dialogue keys, the nearby person or clue, and the little gestures that make them look alive. */
  private updateStory(dt: number) {
    const p = this.p, inp = this.input;
    const v = this.vendor;
    for (const n of [...this.npcs, ...(v ? [v] : []), ...(this.stable ? [this.stable] : [])]) {
      const away = Math.hypot(n.x - this.camera.target.x, n.z - this.camera.target.z) > 48; // nobody is looking: the figure rests, undrawn
      if (!(n as { off?: boolean }).off && away === n.rig.root.isEnabled()) { n.rig.root.setEnabled(!away); sleepRig(n.rig, away); }
      if (away) continue;
      animateRig(n.rig, this.time, 0, -1);
      n.mark.rotation.y += dt * 2; n.mark.position.y = 3.2 + Math.sin(this.time * 3) * 0.12;
      if (Math.hypot(n.x - p.x, n.z - p.z) < 8) { // turn to whoever walks up
        const root = n.rig.root; let dr = Math.atan2(p.x - n.x, p.z - n.z) - root.rotation.y;
        while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI; root.rotation.y += dr * Math.min(1, dt * 5);
      }
    }
    if (this.clue) { this.clue.mesh.rotation.y += dt; this.clue.mesh.scaling.x = this.clue.mesh.scaling.z = 1 + Math.sin(this.time * 4) * 0.15; }
    if (this.hud.shopOpen && (!this.atVendor || p.dead || this.dlg)) this.hud.toggleShop(false);
    if (this.hud.stableOpen && (!this.atStable || p.dead || this.dlg)) this.hud.toggleStable(false);
    if (this.dlg) {
      p.invuln = Math.max(p.invuln, 0.6); // nobody is cut down mid-sentence
      if (inp.consume('KeyT') || inp.consume('Enter')) this.nextLine(); else if (inp.consume('Escape')) this.closeDialog();
      return;
    }
    if (p.dead) return this.hud.prompt(null);
    const npc = this.npcs.find((n) => !n.off && Math.hypot(n.x - p.x, n.z - p.z) < 3.4);
    const clue = this.clue && Math.hypot(this.clue.x - p.x, this.clue.z - p.z) < 3.4 ? this.clue : null;
    const trade = !npc && !clue && v && Math.hypot(v.x - p.x, v.z - p.z) < 3.8 ? v : null;
    const st = this.stable, groom = !npc && !clue && !trade && st && Math.hypot(st.x - p.x, st.z - p.z) < 3.8 ? st : null;
    const horse = !npc && !clue && this.lost && Math.hypot(HORSE_POS.x - p.x, HORSE_POS.z - p.z) < 4
      && !this.enemies.some((e) => e.state !== 'dead' && Math.hypot(e.rig.root.position.x - HORSE_POS.x, e.rig.root.position.z - HORSE_POS.z) < 13);
    const chest = !npc && !clue && !trade && !groom && !horse ? this.chests.find((c) => !c.open && Math.hypot(c.x - p.x, c.z - p.z) < 3.2) : undefined;
    for (const c of this.chests) if (!c.open) c.glow.rotation.y += dt * 1.5;
    this.hud.prompt(chest ? tr('Open the chest') : npc ? tr('Talk to {0}', npc.def.name) : clue ? tr('Examine {0}', clue.def.name) : trade && !this.hud.shopOpen ? tr('Trade with {0}', trade.name)
      : groom && !this.hud.stableOpen ? tr('Talk to {0}', groom.name) : horse ? tr('Calm the horse') : null);
    if (chest && (inp.consume('KeyT') || inp.consume('Enter'))) { this.openChest(chest); return; }
    if ((npc || clue || trade || groom || horse) && (inp.consume('KeyT') || inp.consume('Enter'))) {
      if (npc) this.talkTo(npc); else if (clue) this.examine(); else if (trade) { this.audio.coin(); this.hud.toggleShop(); } else if (groom) this.talkStable(); else this.calmHorse();
    }
  }

  /** The story so far, for the journal in the bag. */
  private chronicle() {
    return REGIONS.map((r, i) => {
      const st = this.guest ? (i === this.chapter ? this.netStage : i < this.chapter ? 99 : -1) : i <= this.prog.unlocked ? this.prog.stages[i] : -1;
      if (st < 0 || (st === 0 && !this.prog.seen[i] && !this.guest)) return null;
      const s = STORY[i]; const text = [...s.prologue];
      if (st >= s.steps.length) text.push(...s.epilogue); else text.push(tr('Now: {0}', s.steps[st].goal));
      return { title: `${tr(r.name)} · ${tr(r.era)}`, text };
    }).filter((x): x is { title: string; text: string[] } => !!x);
  }

  /* ---------------- spawning ---------------- */
  private spawnCamp(i: number) {
    const c = this.campList[i];
    for (const kind of c.list) { const s = this.freeSpot(c.x + rand(-3.5, 3.5), c.z + rand(-3.5, 3.5)); this.spawnEnemy(kind, s.x, s.z, i); }
    this.camps[i].alive = c.list.length; this.camps[i].timer = 0; this.camps[i].cleared = false;
  }

  private spawnEnemy(kind: string, x: number, z: number, camp = -1, id = 0): Enemy {
    const def = ENEMIES[kind];
    const rig = buildHumanoid(this.scene, def.look);
    rig.root.position.set(x, 0, z); rig.root.scaling.setAll(def.scale); rig.root.rotation.y = rand(0, 6);
    this.castShadows(rig);
    const bg = MeshBuilder.CreatePlane('barBg', { width: 1.3, height: 0.16 }, this.scene);
    bg.parent = rig.root; bg.position.y = 2.75; bg.billboardMode = Mesh.BILLBOARDMODE_ALL; bg.material = this.barBg; bg.isPickable = false;
    const fg = MeshBuilder.CreatePlane('barFg', { width: 1.24, height: 0.1 }, this.scene);
    fg.parent = bg; fg.position.z = -0.01; fg.material = this.barFg; fg.isPickable = false;
    bg.setEnabled(false);
    const tier = this.chapter, party = 1 + 0.6 * this.remotes.size;
    const hp = Math.round(def.hp * (1 + tier) * party);
    const e: Enemy = {
      id: id || this.nextEnemyId++, kind, def, rig, hp, maxHp: hp, dmg: def.dmg * (1 + 0.55 * tier), state: 'idle', t: 0, cd: rand(0, 0.6), stun: 0,
      special: 4, spIdx: 0, flash: 0, animT: rand(0, 5), atk: -1, moving: 0, bar: bg, camp, dieT: 0, enraged: false, dirX: 0, dirZ: 1, hitSet: new Set(),
      cast: null, fx: 0, fz: 0, tx: 0, tz: 0, dur: 1, homeX: x, homeZ: z, nx: x, nz: z, nr: 0, seen: 0, tt: rand(1.5, 4), n: 0, veil: 0, wx: x, wz: z, wf: rig.root.rotation.y, wt: rand(0, 3),
    };
    if (def.boss || def.elite) { // great foes stand in rising fire the colour of their eyes; it flares when they are enraged
      const a = makeAura(this.scene, (def.look.eyes ?? RED).scale(0.8).add(new Color3(0.2, 0.05, 0))); a.mesh.parent = rig.root; e.aura = a.mat;
    }
    this.enemies.push(e);
    return e;
  }

  /* ---------------- effects ---------------- */
  private burstSystem(c1: Color4, c2: Color4, minS: number, maxS: number, life: number, power: number, gravity: number, add: boolean) {
    const ps = new ParticleSystem('burst', 300, this.scene);
    ps.particleTexture = this.flare; ps.emitter = new Vector3(0, 1, 0); ps.color1 = c1; ps.color2 = c2; ps.colorDead = new Color4(c2.r * 0.4, c2.g * 0.4, c2.b * 0.4, 0);
    ps.minSize = minS; ps.maxSize = maxS; ps.minLifeTime = life * 0.5; ps.maxLifeTime = life; ps.emitRate = 0; ps.manualEmitCount = 0;
    ps.blendMode = add ? ParticleSystem.BLENDMODE_ADD : ParticleSystem.BLENDMODE_STANDARD; ps.gravity = new Vector3(0, gravity, 0);
    ps.direction1 = new Vector3(-1, 0.4, -1); ps.direction2 = new Vector3(1, 1.6, 1); ps.minEmitPower = power * 0.4; ps.maxEmitPower = power; ps.updateSpeed = 0.016;
    ps.minEmitBox = new Vector3(-0.25, -0.2, -0.25); ps.maxEmitBox = new Vector3(0.25, 0.3, 0.25); ps.start();
    return ps;
  }
  private burst(ps: ParticleSystem, x: number, y: number, z: number, n: number) {
    (ps.emitter as Vector3).set(x, y, z); ps.manualEmitCount = (ps.manualEmitCount > 0 ? ps.manualEmitCount : 0) + (this.low ? Math.ceil(n / 2) : n);
  }
  private fxMat(color: Color3, alpha: number) {
    const m = new StandardMaterial('fx', this.scene);
    m.disableLighting = true; m.emissiveColor = color; m.alpha = alpha; m.backFaceCulling = false; m.fogEnabled = false;
    return m;
  }
  private addArc(x: number, z: number, facing: number, inner: number, outer: number, half: number, color: Color3, life: number, r0 = 1, r1 = 1) {
    const mesh = makeArc(this.scene, inner, outer, half); const m = this.fxMat(color, 0.85);
    mesh.material = m; mesh.position.set(x, 0.3, z); mesh.rotation.y = facing; mesh.scaling.setAll(r0);
    this.fx.push({ mesh, m, t: 0, life, r0, r1 });
  }
  private ring(x: number, z: number, r0: number, r1: number, color: Color3, life: number) { this.addArc(x, z, 0, 0.78, 1, Math.PI, color, life, r0, r1); }
  /** A point of the world in screen pixels; z between 0 and 1 means it is in front of the camera. */
  private screen(x: number, y: number, z: number) {
    const v = Vector3.Project(new Vector3(x, y, z), Matrix.IdentityReadOnly, this.scene.getTransformMatrix(),
      this.camera.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight()));
    const s = this.engine.getHardwareScalingLevel(); return { x: v.x * s, y: v.y * s, z: v.z };
  }
  private floatAt(x: number, y: number, z: number, text: string, cls: string) {
    const v = Vector3.Project(new Vector3(x, y, z), Matrix.IdentityReadOnly, this.scene.getTransformMatrix(),
      this.camera.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight()));
    const s = this.engine.getHardwareScalingLevel();
    this.hud.float(v.x * s, v.y * s, text, cls);
  }
  private addHazard(x: number, z: number, r: number, t: number, dmg: number, friendly: boolean, color = new Color3(1, 0.15, 0.05)) {
    const { mesh, mat } = makeDecal(this.scene, 0, color); mesh.position.x = x; mesh.position.z = z; mesh.scaling.set(r, 1, r);
    this.hazards.push({ mesh, mat, x, z, r, t, t0: Math.max(0.05, t), dmg, friendly, color });
  }
  private addShot(x: number, z: number, vx: number, vz: number, life: number, dmg: number, r: number, color: Color3, o: { friendly?: boolean; cosmetic?: boolean; pierce?: boolean; trail?: boolean } = {}) {
    const mesh = MeshBuilder.CreateSphere('shot', { diameter: Math.max(0.3, r * 0.9), segments: 6 }, this.scene);
    mesh.material = this.fxMat(color, 0.95); mesh.isPickable = false; mesh.position.set(x, 1.2, z);
    let ps: ParticleSystem | null = null;
    if (o.trail && !this.low) {
      ps = new ParticleSystem('trail', 80, this.scene); ps.particleTexture = this.flare; ps.emitter = mesh;
      ps.color1 = new Color4(color.r, color.g, color.b, 1); ps.color2 = new Color4(color.r, color.g * 0.6, color.b * 0.6, 1); ps.colorDead = new Color4(0, 0, 0, 0);
      ps.minSize = r * 0.4; ps.maxSize = r * 1.1; ps.minLifeTime = 0.15; ps.maxLifeTime = 0.4; ps.emitRate = 90; ps.blendMode = ParticleSystem.BLENDMODE_ADD;
      ps.minEmitPower = 0.2; ps.maxEmitPower = 1; ps.direction1 = new Vector3(-1, 0.2, -1); ps.direction2 = new Vector3(1, 1, 1); ps.start();
    }
    this.shots.push({ mesh, vx, vz, life, dmg, friendly: !!o.friendly, cosmetic: !!o.cosmetic, pierce: !!o.pierce, hit: new Set(), r, ps });
  }
  private endShot(s: Shot) { if (s.ps) { s.ps.emitter = s.mesh.position.clone(); s.ps.stop(); s.ps.disposeOnStop = true; } s.mesh.dispose(false, true); }

  /* ---------------- weather: every part of the map has its own sky ---------------- */
  private buildWeather() {
    this.mist = makeMist(this.scene);
    const rain = (this.rain = new ParticleSystem('rain', this.low ? 500 : 1700, this.scene)); rain.particleTexture = this.flare; rain.emitter = new Vector3(0, 0, 0);
    rain.minEmitBox = new Vector3(-32, 16, -24); rain.maxEmitBox = new Vector3(32, 20, 32);
    rain.direction1 = new Vector3(-0.1, -1, 0.02); rain.direction2 = new Vector3(-0.17, -1, 0.08); rain.minEmitPower = 30; rain.maxEmitPower = 38; rain.gravity = Vector3.Zero();
    rain.minLifeTime = 0.45; rain.maxLifeTime = 0.62; rain.minSize = 0.05; rain.maxSize = 0.09; rain.minScaleY = 9; rain.maxScaleY = 15;
    rain.color1 = new Color4(0.7, 0.8, 1, 0.55); rain.color2 = new Color4(0.5, 0.6, 0.85, 0.4); rain.colorDead = new Color4(0.5, 0.6, 0.8, 0);
    rain.blendMode = ParticleSystem.BLENDMODE_ADD; rain.emitRate = 0; rain.updateSpeed = 0.016; rain.start();
    const m = (this.motes = new ParticleSystem('motes', this.low ? 140 : 380, this.scene)); m.particleTexture = this.flare; m.emitter = new Vector3(0, 0, 0);
    m.minEmitBox = new Vector3(-32, 0, -24); m.maxEmitBox = new Vector3(32, 6, 32); m.emitRate = 0; m.updateSpeed = 0.016; m.start();
  }
  private setMotes(w: Weather) {
    const m = this.motes; const set = (c1: number[], c2: number[], s0: number, s1: number, l0: number, l1: number, d1: number[], d2: number[], p0: number, p1: number, add: boolean, rate: number, g = 0) => {
      m.color1 = Color4.FromArray(c1); m.color2 = Color4.FromArray(c2); m.colorDead = new Color4(c2[0], c2[1], c2[2], 0); m.minSize = s0; m.maxSize = s1; m.minLifeTime = l0; m.maxLifeTime = l1;
      m.direction1 = Vector3.FromArray(d1); m.direction2 = Vector3.FromArray(d2); m.minEmitPower = p0; m.maxEmitPower = p1; m.gravity = new Vector3(0, g, 0);
      m.blendMode = add ? ParticleSystem.BLENDMODE_ADD : ParticleSystem.BLENDMODE_STANDARD; m.emitRate = this.lean >= 2 ? 0 : this.low ? rate * 0.4 : rate;
    };
    if (w === 'embers') set([1, 0.6, 0.2, 1], [1, 0.3, 0.05, 1], 0.08, 0.22, 2, 4, [-0.6, 0.4, -0.6], [0.6, 1.4, 0.6], 0.5, 1.5, true, 75, 0.8);
    else if (w === 'dust') set([0.8, 0.65, 0.4, 0.25], [0.7, 0.55, 0.35, 0.16], 0.7, 1.9, 1.5, 3, [5, 0, -1], [9, 0.6, 1], 1, 1.6, false, 70);
    else if (w === 'fog') set([0.75, 0.8, 0.85, 0.075], [0.6, 0.68, 0.72, 0.05], 7, 13, 5, 9, [-0.5, 0, -0.3], [0.6, 0.05, 0.4], 0.3, 0.8, false, 16);
    else m.emitRate = 0;
  }
  private updateWeather(dt: number) {
    const p = this.p, r = this.region, zone = zoneAt(p.x, p.z);
    if (zone.id !== this.zoneId) {
      const first = !this.zoneId; this.zoneId = zone.id; const w = weatherAt(r, zone); this.wx = WX[w]; this.setMotes(w);
      this.hud.zone(`${tr(r.name)} · ${tr(zone.name)}`); if (!first) this.hud.toast(tr(zone.name));
    }
    const k = Math.min(1, dt * 0.9), wx = this.wx, sc = this.scene;
    (this.rain.emitter as Vector3).set(this.camTarget.x, 0, this.camTarget.z); (this.motes.emitter as Vector3).set(this.camTarget.x, 0, this.camTarget.z);
    sc.fogDensity += (Math.min(0.032, r.fog * wx.fog) - sc.fogDensity) * k;
    // ground mist: thick in fog and in the marsh, a breath of it in rain and under the earth, a trace elsewhere
    const mist = this.mist, want = Math.min(1, Math.max(zone.id === 'marsh' ? 0.6 : zone.id === 'vault' ? 0.5 : zone.id === 'jungle' ? 0.3 : 0.08, (wx.fog - 1) * 0.9, wx.rain > 0 ? 0.35 : 0));
    mist.density += (want - mist.density) * k; const mc = new Color3(Math.min(1, sc.fogColor.r * 1.6 + 0.2), Math.min(1, sc.fogColor.g * 1.6 + 0.22), Math.min(1, sc.fogColor.b * 1.6 + 0.25));
    mist.sheets.forEach((s, i) => { s.position.x = this.camTarget.x; s.position.z = this.camTarget.z; s.setEnabled(mist.density > 0.02 && this.lean < 1); mist.mats[i].setFloat('density', mist.density * (this.low ? 0.7 : 1)); mist.mats[i].setColor3('color', mc); });
    this.rain.emitRate += (wx.rain * (this.lean >= 2 ? 0.12 : this.low ? 0.35 : 1) - this.rain.emitRate) * k;
    if (wx.bolt) { this.boltT -= dt; if (this.boltT <= 0) { this.boltT = rand(4, 11); this.flash = 1; setTimeout(() => { if (this.running) this.audio.slam(); }, 400); } }
    this.flash = Math.max(0, this.flash - dt * 3.2);
    const h = this.world.hemi; h.intensity += (r.hemiI * wx.hemi - h.intensity) * k; if (this.flash > 0) h.intensity = r.hemiI * wx.hemi + this.flash * 2.4 * (Math.random() < 0.7 ? 1 : 0.3);
  }

  /* ---------------- aiming ---------------- */
  private nearest(maxDist: number): Enemy | null {
    let best: Enemy | null = null, bd = maxDist;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.rig.root.position.x - this.p.x, e.rig.root.position.z - this.p.z) - e.def.scale * 0.5;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /** Direction and distance to the aim point: the cursor on desktop, the nearest foe on touch. */
  private aim() {
    const p = this.p; let dx = Math.sin(p.facing), dz = Math.cos(p.facing), dist = 7;
    if (this.input.touch) {
      const e = this.nearest(14);
      if (e) { dx = e.rig.root.position.x - p.x; dz = e.rig.root.position.z - p.z; dist = Math.hypot(dx, dz) || 1; dx /= dist; dz /= dist; }
    } else {
      const ray = this.scene.createPickingRay(this.input.mouseX, this.input.mouseY, Matrix.Identity(), this.camera);
      if (ray.direction.y < -0.001) {
        const t = -ray.origin.y / ray.direction.y;
        const ax = ray.origin.x + ray.direction.x * t - p.x, az = ray.origin.z + ray.direction.z * t - p.z;
        const d = Math.hypot(ax, az);
        if (d > 0.05) { dx = ax / d; dz = az / d; dist = d; }
      }
    }
    return { dx, dz, dist };
  }

  /* ---------------- damage ---------------- */
  /** The local player strikes an enemy. Guests report the hit to the host, who owns enemy health. */
  private hitEnemy(e: Enemy, amount: number, knock: number) {
    if (e.state === 'dead') return;
    const crit = Math.random() * 100 < this.crit;
    const full = Math.max(1, Math.round(amount * (crit ? 2 : 1) * (this.p.buff > 0 ? 1.35 : 1)));
    const pos = e.rig.root.position;
    const dmg = this.guest ? full : this.guard(e, full);
    if (dmg < full && e.def.trait !== 'stone') { this.floatAt(pos.x, 2.8 * e.def.scale, pos.z, tr(dmg ? 'Blocked' : 'Miss'), 'dmg'); if (!dmg) return; }
    e.flash = 0.1; for (const m of e.rig.meshes) { m.renderOverlay = true; m.overlayColor = Color3.White(); m.overlayAlpha = 0.65; }
    this.floatAt(pos.x, 2.2 * e.def.scale, pos.z, String(dmg) + (crit ? '!' : ''), crit ? 'crit' : 'dmg');
    if (crit) this.audio.crit(); else this.audio.hit();
    this.burst(this.sparks, pos.x, 1.3 * e.def.scale, pos.z, crit ? 16 : 8);
    if (!e.def.look.ghost) this.burst(this.blood, pos.x, 1.2 * e.def.scale, pos.z, crit ? 10 : 5);
    if (crit) this.shake = Math.max(this.shake, 0.12);
    if (this.guest) { this.net!.send({ t: 'hit', id: e.id, d: dmg, k: knock, x: this.p.x, z: this.p.z }); e.hp = Math.max(1, e.hp - dmg); this.showBar(e); }
    else this.applyDamage(e, dmg, knock, this.p.x, this.p.z, true);
  }

  private showBar(e: Enemy) {
    e.bar.setEnabled(!e.def.boss && !e.def.elite && e.hp < e.maxHp);
    (e.bar.getChildMeshes()[0] as Mesh).scaling.x = clamp(e.hp / e.maxHp, 0.001, 1);
  }

  /** Host only. */
  private applyDamage(e: Enemy, dmg: number, knock: number, fromX: number, fromZ: number, guarded = false) {
    if (e.state === 'dead') return;
    if (!guarded) dmg = this.guard(e, dmg);
    if (dmg <= 0) return;
    const T = e.def.trait; if (T === 'regen') e.tt = 4; else if (T === 'stone') knock = 0;
    e.hp -= dmg; const pos = e.rig.root.position;
    if (e.state === 'idle') e.state = 'chase';
    if (!e.def.boss && knock > 0 && e.state !== 'charge' && e.state !== 'pounce') {
      const dx = pos.x - fromX, dz = pos.z - fromZ, d = Math.hypot(dx, dz) || 1; const k = knock / e.def.scale; pos.x += (dx / d) * k; pos.z += (dz / d) * k;
    }
    this.showBar(e);
    if (e.hp <= 0) this.kill(e);
  }

  /** Host: what an enemy's own defence leaves of a blow. A faded wraith takes nothing, stone skin dulls it, a shield may turn it. */
  private guard(e: Enemy, dmg: number): number {
    const T = e.def.trait;
    if (T === 'phase' && e.veil > 0) return 0;
    if (T === 'stone') return Math.ceil(dmg * 0.55);
    if (T === 'shield' && e.state !== 'windup' && e.state !== 'cast' && e.stun <= 0 && Math.random() < 0.4) return Math.ceil(dmg * 0.15);
    return dmg;
  }
  private setVeil(e: Enemy, v: number) { for (const m of e.rig.meshes) m.visibility = v; }

  /** The signature move of an enemy kind, tried while it hunts. True when it has taken this frame over. */
  private traitMove(e: Enemy, tg: Target, dist: number, dx: number, dz: number, dt: number, speed: number): boolean {
    const pos = e.rig.root.position;
    const cast = (t: number) => { e.state = 'cast'; e.cast = null; e.t = t; e.atk = 0.3; };
    switch (e.def.trait) {
      case 'blink':
        if (e.tt <= 0 && dist > 4 && dist < 15) {
          e.tt = 5; this.burst(this.sparks, pos.x, 1.2, pos.z, 10); pos.x = tg.x + dx * 1.7; pos.z = tg.z + dz * 1.7; this.collide(pos, 0.5);
          this.ring(pos.x, pos.z, 0.4, 2.6, new Color3(0.5, 1, 0.8), 0.3); e.rig.root.rotation.y = Math.atan2(-dx, -dz); e.cd = Math.max(e.cd, 0.45); return true;
        }
        break;
      case 'lunge': if (e.tt <= 0 && dist > 4.5 && dist < 9) { e.tt = 5; e.state = 'chargeWind'; e.t = 0.35; return true; } break;
      case 'flank': // between blows it runs a circle round its prey instead of standing in front of it
        if (e.cd > 0.15 && dist > 2 && dist < 8) { const side = e.n % 2 ? 1 : -1; pos.x += (-dz * side + dx * 0.15) * speed * 1.25 * dt; pos.z += (dx * side + dz * 0.15) * speed * 1.25 * dt; e.moving = 1; return true; }
        break;
      case 'skirmish': if (e.tt > 3.4) { pos.x -= dx * speed * 1.2 * dt; pos.z -= dz * speed * 1.2 * dt; e.moving = 1; return true; } break;
      case 'wail':
        if (dist < 3.6) { if (e.cd <= 0) { e.cd = e.def.atkCd * 1.6; cast(0.8); this.enemyHazard(pos.x, pos.z, 3.8, 0.8, e.dmg * 1.2, true); this.audio.roar(); } return true; }
        break;
      case 'bomb': if (e.tt <= 0 && dist > 4 && dist < 11) { e.tt = 6; cast(0.5); this.enemyHazard(tg.x, tg.z, 3.4, 1.25, e.dmg * 1.6, true); return true; } break;
      case 'heal':
        if (e.tt <= 0) {
          e.tt = 1; let best: Enemy | null = null, low = 0.8;
          for (const o of this.enemies) {
            if (o === e || o.state === 'dead' || o.hp / o.maxHp >= low) continue;
            const op = o.rig.root.position; if (Math.hypot(op.x - pos.x, op.z - pos.z) < 12) { best = o; low = o.hp / o.maxHp; }
          }
          if (best) {
            const op = best.rig.root.position, heal = Math.round(best.maxHp * 0.3); e.tt = 4.5; best.hp = Math.min(best.maxHp, best.hp + heal); this.showBar(best);
            this.floatAt(op.x, 2.4 * best.def.scale, op.z, `+${heal}`, 'heal'); this.ring(op.x, op.z, 0.4, 3, new Color3(0.4, 1, 0.5), 0.5); cast(0.6); return true;
          }
        }
        break;
    }
    return false;
  }

  /** A ranged enemy looses: each kind has its own missile. */
  private traitShot(e: Enemy, tg: Target, dx: number, dz: number) {
    const pos = e.rig.root.position, d = e.dmg, base = Math.atan2(dx, dz); this.audio.arrow();
    switch (e.def.trait) {
      case 'lob': this.enemyHazard(tg.x, tg.z, 2.4, 0.85, d * 1.2, true); break;
      case 'boulder': this.enemyHazard(tg.x, tg.z, 3.8, 1.3, d * 1.5, true); break;
      case 'rain': for (let k = 0; k < 3; k++) this.enemyHazard(tg.x + (k ? rand(-3.5, 3.5) : 0), tg.z + (k ? rand(-3.5, 3.5) : 0), 2, 0.9 + k * 0.25, d, true); break;
      case 'fan': for (let k = -1; k <= 1; k++) this.enemyShot(pos.x, pos.z, Math.sin(base + k * 0.24), Math.cos(base + k * 0.24), d * 0.8); break;
      case 'snipe': this.enemyShot(pos.x, pos.z, dx, dz, d * 1.8, 30); break;
      case 'salvo': this.enemyShot(pos.x, pos.z, dx, dz, d * 0.6, 17); if (++e.n % 3) { e.state = 'windup'; e.t = 0.16; } break;
      case 'poison': this.enemyShot(pos.x, pos.z, dx, dz, d * 0.7); this.enemyHazard(tg.x, tg.z, 2.2, 1.6, d * 0.7, true); break;
      default: this.enemyShot(pos.x, pos.z, dx, dz, d);
    }
  }

  /** A melee enemy's blow lands: each kind strikes in its own way. */
  private traitStrike(e: Enemy, tg: Target, dist: number, targets: Target[]) {
    const pos = e.rig.root.position, def = e.def, T = def.trait, rot = e.rig.root.rotation.y; let dmg = e.dmg * rand(0.85, 1.15);
    this.audio.swing();
    if (T === 'quake') { this.enemyHazard(pos.x + Math.sin(rot) * 2.2, pos.z + Math.cos(rot) * 2.2, 3, 0.55, e.dmg * 1.3, true); return; }
    this.addArc(pos.x, pos.z, rot, def.range * 0.4, def.range + 0.6, 0.9, new Color3(1, 0.3, 0.2), 0.16);
    if (T === 'skirmish') e.tt = 4.6; else if (T === 'flank') e.n++;
    if (T === 'brute') {
      this.shake = Math.max(this.shake, 0.2); this.ring(pos.x, pos.z, 0.6, def.range + 1.6, new Color3(1, 0.5, 0.2), 0.3);
      for (const t of targets) if (Math.hypot(t.x - pos.x, t.z - pos.z) <= def.range + 1.4) this.hurtTarget(t.id, dmg * 1.7);
      return;
    }
    if (T === 'rally') {
      let n = 0; for (const o of this.enemies) { const op = o.rig.root.position; if (o !== e && o.state !== 'dead' && Math.hypot(op.x - pos.x, op.z - pos.z) < 8) n++; }
      dmg *= 1 + Math.min(4, n) * 0.18;
    } else if (T === 'ambush' && e.n++ === 0) dmg *= 2;
    if (dist > def.range + 0.7) return;
    this.hurtTarget(tg.id, dmg);
    if (T === 'leech' && e.hp < e.maxHp) {
      const heal = Math.round(e.maxHp * 0.08); e.hp = Math.min(e.maxHp, e.hp + heal); this.showBar(e);
      this.floatAt(pos.x, 2.4 * def.scale, pos.z, `+${heal}`, 'heal'); this.ring(pos.x, pos.z, 0.4, 2.4, new Color3(0.4, 1, 0.5), 0.4);
    }
  }

  /** Host only. */
  private kill(e: Enemy) {
    const pos = e.rig.root.position;
    if (e.camp >= 0) { const c = this.camps[e.camp]; if (--c.alive <= 0) { c.cleared = true; c.timer = 0; } }
    this.net?.send({ t: 'die', id: e.id, x: pos.x, z: pos.z });
    if (e.def.trait === 'burst') this.enemyHazard(pos.x, pos.z, 3.2, 1, e.dmg * 1.5, true);
    this.deathFx(e); this.onKill(e);
  }

  /** Every client: death animation, then this player's own experience and loot. */
  private deathFx(e: Enemy) {
    if (e.state === 'dead') return;
    e.state = 'dead'; e.dieT = 0; e.bar.setEnabled(false); this.audio.death(!!e.def.look.ghost);
    const pos = e.rig.root.position; const p = this.p; const tier = this.chapter; const big = e.def.elite || e.def.boss;
    this.burst(e.def.look.ghost ? this.sparks : this.blood, pos.x, 1.2 * e.def.scale, pos.z, big ? 40 : 14); this.burst(this.dust, pos.x, 0.4, pos.z, big ? 14 : 4);
    const xp = Math.round(e.def.xp * (1 + 0.8 * tier));
    p.xp += xp; this.floatAt(pos.x, 3 * e.def.scale, pos.z, tr('+{0} xp', xp), 'xp');
    while (p.xp >= this.xpNeed()) {
      p.xp -= this.xpNeed(); p.level++; p.hp = this.maxHp; p.mana = 100;
      this.hud.toast(tr('Level {0} · skill point gained (K)', p.level)); this.audio.levelUp(); this.ring(p.x, p.z, 0.5, 7, new Color3(1, 0.85, 0.3), 0.8);
    }
    const il = p.level + tier; loot.hero = p.level;
    if (big || Math.random() < 0.7) this.drop('gold', pos.x, pos.z, Math.round(rand(3, 9) * (1 + p.level * 0.3) * (big ? 8 : 1)));
    if (big || Math.random() < 0.13) this.drop('potion', pos.x, pos.z, 1);
    // a boss spills a whole hoard: something of every rarity, the legendary among them
    const hoard = e.def.boss ? [genItem(il + 2, 3), genItem(il + 2, 2, 2), genItem(il + 1, 1, 1), genItem(il + 1, 1), genItem(il + 1, 0, 0), genItem(il + 1, 0, 0)]
      : e.def.elite ? [genItem(il + 1, 2, 2), genItem(il + 1, 1, 1), genItem(il, 0, 0)] : Math.random() < 0.2 ? [genItem(il)] : [];
    hoard.forEach((it, k) => this.drop('item', pos.x, pos.z, 0, it, k, hoard.length));
    if (e.def.boss) { this.shake = Math.max(this.shake, 0.5); for (let k = 0; k < 4; k++) this.drop('gold', pos.x, pos.z, Math.round(rand(20, 40) * (1 + p.level * 0.3))); }
  }

  /** Loot is tossed out of the corpse and lands around it; a hoard fans out in a ring so every piece can be seen. */
  private drop(kind: Drop['kind'], x: number, z: number, amount: number, item?: Item, slot = -1, of = 1) {
    let mesh: Mesh; const extras: Mesh[] = []; let label: HTMLElement | null = null;
    const ang = slot >= 0 ? (slot / of) * Math.PI * 2 + 0.5 : rand(0, 6.28), rad = slot >= 0 ? (of > 3 ? 3.4 : of > 1 ? 2.3 : 1.2) : rand(0.7, 1.9);
    const tx = clamp(x + Math.cos(ang) * rad, -BOUND, BOUND), tz = clamp(z + Math.sin(ang) * rad, ZMIN, BOUND);
    if (kind === 'gold') { mesh = MeshBuilder.CreateSphere('gold', { diameter: 0.4, segments: 6 }, this.scene); mesh.material = mat(this.scene, new Color3(1, 0.8, 0.2), { emissive: 0.9 }); }
    else if (kind === 'potion') { mesh = MeshBuilder.CreateSphere('potion', { diameter: 0.45, segments: 6 }, this.scene); mesh.material = mat(this.scene, new Color3(0.9, 0.1, 0.12), { emissive: 0.9 }); }
    else {
      const it = item!, q = it.rarity, col = Color3.FromHexString(RARITY_COLORS[q]);
      if (it.slot === 'weapon') { mesh = MeshBuilder.CreateBox('item', { width: 0.17, height: 1.2, depth: 0.07 }, this.scene); mesh.rotation.z = 0.5; }
      else if (it.slot === 'armor') { mesh = MeshBuilder.CreateCylinder('item', { height: 0.14, diameter: 0.85, tessellation: 6 }, this.scene); mesh.rotation.x = 1.15; }
      else { mesh = MeshBuilder.CreateTorus('item', { diameter: 0.62, thickness: 0.14, tessellation: 18 }, this.scene); mesh.rotation.x = 1.25; }
      mesh.material = mat(this.scene, col, { emissive: 1.1 });
      const add = (m: Mesh, y: number, alpha: number) => { m.position.set(tx, y, tz); m.isPickable = false; m.material = this.fxMat(col, alpha); m.setEnabled(false); extras.push(m); };
      add(MeshBuilder.CreateTorus('lootRing', { diameter: 1.5 + q * 0.25, thickness: 0.07, tessellation: 32 }, this.scene), 0.1, 0.85);
      if (q >= 1) { const h = [0, 6, 11, 17][q]; add(MeshBuilder.CreateCylinder('lootBeam', { height: h, diameterTop: 0.05, diameterBottom: [0, 0.16, 0.24, 0.34][q], tessellation: 8 }, this.scene), h / 2, 0.55); }
      if (q >= 2) add(MeshBuilder.CreateCylinder('lootHalo', { height: q === 3 ? 17 : 11, diameterTop: 0.2, diameterBottom: q === 3 ? 1.3 : 0.9, tessellation: 12 }, this.scene), (q === 3 ? 17 : 11) / 2, 0.13);
      label = this.hud.lootLabel(itemName(it.name), q);
    }
    mesh.isPickable = false; mesh.position.set(x, 1.2, z);
    this.drops.push({ mesh, kind, item, amount, t: rand(0, 3), fly: 0, fx: x, fz: z, tx, tz, extras, label, lw: 0 });
  }
  private freeDrop(d: Drop) { d.mesh.dispose(); for (const m of d.extras) m.dispose(false, true); d.label?.remove(); }

  private hurtPlayer(raw: number) {
    const p = this.p; if (p.invuln > 0 || p.dead || !this.running || inSafe(p.x, p.z) || this.dlg?.lines[this.dlg.i]?.cine) return;
    const dmg = Math.max(1, Math.round(raw * (100 / (100 + this.armor * 3)) * (1 - this.pas('iron'))));
    p.hp -= dmg; this.shake = Math.max(this.shake, 0.25); this.audio.hurt();
    this.floatAt(p.x, 2.6, p.z, `-${dmg}`, 'hurt'); this.burst(this.blood, p.x, 1.4, p.z, 6);
    for (const m of this.rig.meshes) { m.renderOverlay = true; m.overlayColor = new Color3(1, 0.1, 0.05); m.overlayAlpha = 0.5; }
    setTimeout(() => { for (const m of this.rig.meshes) m.renderOverlay = false; }, 110);
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true; this.dismount(3); this.audio.death(); this.input.attackHeld = false;
      document.getElementById('death')!.classList.remove('hidden');
    }
  }

  /** Host: an enemy's blow lands on one of the party. */
  private hurtTarget(id: number, dmg: number) { if (id === this.myId) this.hurtPlayer(dmg); else this.net?.send({ t: 'hurt', to: id, d: dmg }); }

  revive() {
    const p = this.p; const north = p.z > -110; // fallen near the city: rise at the waystation, not back in the haven
    p.dead = false; p.x = north ? WAY_POS.x - 3 : SPAWN.x; p.z = north ? WAY_POS.z : SPAWN.z; p.hp = this.maxHp; p.mana = 100;
    p.gold = Math.floor(p.gold * 0.9); p.invuln = 2; p.leapT = p.rollT = p.whirlT = 0; this.rig.root.position.y = 0; this.rig.root.rotation.x = 0;
    if (!this.online) {
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        e.state = 'idle'; e.cast = null;
        if (e.def.boss || e.def.elite) { e.hp = e.maxHp; e.rig.root.position.set(e.homeX, 0, e.homeZ); e.rig.root.position.y = 0; e.enraged = false; }
      }
      for (const s of this.shots) this.endShot(s); this.shots.length = 0;
      for (const h of this.hazards) h.mesh.dispose(false, true); this.hazards.length = 0;
    }
    this.save();
  }

  private areaHit(x: number, z: number, r: number, amount: number, knock: number) {
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const pos = e.rig.root.position;
      if (Math.hypot(pos.x - x, pos.z - z) < r + e.def.scale * 0.5) this.hitEnemy(e, amount * rand(0.9, 1.1), knock);
    }
  }

  private stunArea(x: number, z: number, r: number, dur: number) {
    if (this.guest) { this.net!.send({ t: 'stun', x, z, r, d: dur }); return; }
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (Math.hypot(e.rig.root.position.x - x, e.rig.root.position.z - z) < r) { e.stun = Math.max(e.stun, e.def.boss ? dur * 0.45 : dur); if (e.state === 'idle') e.state = 'chase'; }
    }
  }

  /* ---------------- skills ---------------- */
  private cast(i: number, a: { dx: number; dz: number; dist: number }) {
    const p = this.p, s = this.cls.skills[i];
    if (p.cds[i] > 0) return;
    if (this.rank(i) === 0) { this.hud.toast(tr('That skill is not learned yet (K)')); p.cds[i] = 0.6; return; }
    if (p.mana < s.mana) { this.hud.toast(tr('Not enough prana')); return; }
    p.cds[i] = this.cdOf(i); p.mana -= s.mana;
    const col = s.color ? Color3.FromArray(s.color) : new Color3(1, 0.9, 0.65); const mult = this.multOf(i), r = s.r ?? 3;
    const face = () => { p.facing = Math.atan2(a.dx, a.dz); p.atk = 0; };
    let ex = 0, ez = 0;
    switch (s.kind) {
      case 'slash':
        face(); this.audio.swing();
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const dx = e.rig.root.position.x - p.x, dz = e.rig.root.position.z - p.z; const d = Math.hypot(dx, dz) || 1;
          if (d < r + e.def.scale * 0.6 && (d < 1.2 || (dx / d) * a.dx + (dz / d) * a.dz > 0.3)) this.hitEnemy(e, this.dmg * mult * rand(0.9, 1.1), 0.5);
        }
        break;
      case 'shot':
        face(); if (this.cls.weapon === 'bow') this.audio.bow(); else this.audio.bolt();
        this.addShot(p.x + a.dx, p.z + a.dz, a.dx * 28, a.dz * 28, 0.7, this.dmg * mult, r, col, { friendly: true });
        break;
      case 'volley':
        face(); this.audio.bow(); this.audio.arrow();
        for (let k = -3; k <= 3; k++) { const an = p.facing + k * 0.14; this.addShot(p.x + Math.sin(an), p.z + Math.cos(an), Math.sin(an) * 26, Math.cos(an) * 26, 0.65, this.dmg * mult, r, col, { friendly: true }); }
        break;
      case 'flame':
        face(); this.audio.fire();
        this.addShot(p.x + a.dx, p.z + a.dz, a.dx * 20, a.dz * 20, 0.9, this.dmg * mult, r, col, { friendly: true, pierce: true, trail: true });
        break;
      case 'whirl': p.whirlT = 0.9; p.whirlTick = 0; p.whirlMult = mult; p.whirlR = r; this.audio.whirl(); break;
      case 'leap': {
        const d = clamp(a.dist, 2, 11);
        p.leapT = 0.45; p.leapFX = p.x; p.leapFZ = p.z; p.leapMult = mult; p.leapR = r;
        p.leapTX = clamp(p.x + a.dx * d, -BOUND, BOUND); p.leapTZ = clamp(p.z + a.dz * d, ZMIN, BOUND);
        face(); p.invuln = Math.max(p.invuln, 0.55); this.audio.dodge(); ex = p.leapTX; ez = p.leapTZ;
        break;
      }
      case 'roar':
        p.buff = 6; this.audio.roar(); this.shake = 0.3; this.ring(p.x, p.z, 0.5, 9, new Color3(1, 0.75, 0.25), 0.55); this.stunArea(p.x, p.z, 9, 2.6);
        break;
      case 'nova':
        p.atk = 0; this.audio.nova(); this.shake = 0.35; this.ring(p.x, p.z, 0.6, r + 0.4, col, 0.4); this.ring(p.x, p.z, 0.3, r * 0.6, col, 0.3);
        this.burst(this.dust, p.x, 0.4, p.z, 20); this.areaHit(p.x, p.z, r, this.dmg * mult, 1.4); this.stunArea(p.x, p.z, r, 0.9);
        break;
      case 'blast': {
        face(); const d = clamp(a.dist, 1, 13); ex = p.x + a.dx * d; ez = p.z + a.dz * d; this.audio.bolt();
        this.addHazard(ex, ez, r, 0.6, this.dmg * mult, true, col);
        break;
      }
      case 'ward': {
        const heal = Math.round(this.maxHp * 0.35); p.hp = Math.min(this.maxHp, p.hp + heal); p.invuln = Math.max(p.invuln, 1.5);
        this.floatAt(p.x, 2.6, p.z, `+${heal}`, 'heal'); this.audio.ward(); this.ring(p.x, p.z, 0.5, 6, new Color3(0.6, 1, 0.8), 0.6); this.stunArea(p.x, p.z, 6, 1.6);
        break;
      }
      case 'dodge': case 'blink': {
        const mv = this.input.move();
        if (mv.len > 0.1) { p.rollX = mv.x / mv.len; p.rollZ = mv.y / mv.len; } else { p.rollX = Math.sin(p.facing); p.rollZ = Math.cos(p.facing); }
        p.facing = Math.atan2(p.rollX, p.rollZ); this.audio.dodge();
        if (s.kind === 'blink') {
          this.ring(p.x, p.z, 0.4, 2.5, new Color3(0.6, 0.8, 1), 0.3); p.x += p.rollX * 8; p.z += p.rollZ * 8; this.collide(p, 0.5);
          this.ring(p.x, p.z, 2.5, 0.4, new Color3(0.6, 0.8, 1), 0.3); p.invuln = Math.max(p.invuln, 0.35);
        } else { p.rollT = 0.28; p.invuln = Math.max(p.invuln, 0.4); }
        break;
      }
    }
    this.skillFx(s, p.x, p.z, p.facing, ex, ez);
    this.net?.send({ t: 'fx', c: this.custom.cls, i, x: p.x, z: p.z, f: p.facing, ex, ez });
  }

  /** The visible part of a skill, shared by the local hero and by allies seen over the network. */
  private skillFx(s: SkillDef, x: number, z: number, f: number, ex: number, ez: number, remote = false) {
    const col = s.color ? Color3.FromArray(s.color) : new Color3(1, 0.9, 0.65); const r = s.r ?? 3;
    if (s.kind === 'slash') this.addArc(x, z, f, 1.3, r, 1.05, col, 0.18);
    if (!remote) return;
    const dx = Math.sin(f), dz = Math.cos(f);
    switch (s.kind) {
      case 'shot': this.addShot(x + dx, z + dz, dx * 28, dz * 28, 0.7, 0, r, col, { cosmetic: true }); break;
      case 'volley': for (let k = -3; k <= 3; k++) { const an = f + k * 0.14; this.addShot(x + Math.sin(an), z + Math.cos(an), Math.sin(an) * 26, Math.cos(an) * 26, 0.65, 0, r, col, { cosmetic: true }); } break;
      case 'flame': this.addShot(x + dx, z + dz, dx * 20, dz * 20, 0.9, 0, r, col, { cosmetic: true, pierce: true, trail: true }); break;
      case 'roar': this.ring(x, z, 0.5, 9, new Color3(1, 0.75, 0.25), 0.55); break;
      case 'nova': this.ring(x, z, 0.6, r + 0.4, col, 0.4); break;
      case 'ward': this.ring(x, z, 0.5, 6, new Color3(0.6, 1, 0.8), 0.6); break;
      case 'blast': this.addHazard(ex, ez, r, 0.6, 0, true, col); break;
      case 'leap': setTimeout(() => { if (this.running) this.ring(ex, ez, 0.6, r + 0.4, new Color3(1, 0.7, 0.3), 0.35); }, 450); break;
      case 'blink': this.ring(x, z, 2.5, 0.4, new Color3(0.6, 0.8, 1), 0.3); break;
    }
  }

  private collide(pos: { x: number; z: number }, r: number) {
    for (const c of this.world.colliders) {
      const dx = pos.x - c.x, dz = pos.z - c.z; const min = c.r + r;
      if (Math.abs(dx) < min && Math.abs(dz) < min) {
        const d = Math.hypot(dx, dz);
        if (d < min && d > 0.0001) { pos.x = c.x + (dx / d) * min; pos.z = c.z + (dz / d) * min; }
      }
    }
    pos.x = clamp(pos.x, -BOUND, BOUND); pos.z = clamp(pos.z, ZMIN, BOUND);
  }

  /* ---------------- main update ---------------- */
  private update(dt: number) {
    const p = this.p, inp = this.input;
    this.time += dt; this.frame++; this.travelCd -= dt;

    this.updateStory(dt); const talking = !!this.dlg || this.paused;
    if (inp.consume('KeyI')) this.hud.toggleInv();
    if (inp.consume('Tab')) this.hud.toggleMap();
    if (inp.consume('KeyK')) this.hud.toggleTree();
    if (inp.consume('KeyZ') && !talking) this.toggleMount();
    if (inp.consume('Escape')) { this.hud.toggleInv(false); this.hud.toggleMap(false); this.hud.toggleTree(false); this.hud.toggleShop(false); this.hud.toggleStable(false); }
    if (inp.consume('KeyM')) this.audio.toggleMute();

    let moving = 0;
    if (!p.dead && !talking) {
      for (let i = 0; i < p.cds.length; i++) p.cds[i] = Math.max(0, p.cds[i] - dt);
      p.mana = Math.min(100, p.mana + this.cls.regen * (1 + this.pas('flow')) * dt); p.hp = Math.min(this.maxHp, p.hp + 0.8 * dt);
      p.buff -= dt; p.invuln -= dt; p.potCd -= dt;

      const a = this.aim();
      if (p.leapT <= 0 && p.rollT <= 0) {
        if (inp.attackHeld && p.cds[0] <= 0 && p.whirlT <= 0) this.cast(0, a);
        BAR_KEYS.forEach(([, code], k) => {
          if (!inp.consume(code)) return;
          if (p.bar[k] > 0) this.cast(p.bar[k], a); else this.hud.toast(tr('Empty slot · put a skill here from the skill tree (K)'));
        });
        if (inp.consume('Space')) this.cast(5, a);
      }
      if (inp.consume('KeyH') && p.potions > 0 && p.potCd <= 0 && p.hp < this.maxHp) {
        p.potions--; p.potCd = 1; const heal = Math.round(this.maxHp * 0.45); p.hp = Math.min(this.maxHp, p.hp + heal);
        this.audio.potion(); this.floatAt(p.x, 2.6, p.z, `+${heal}`, 'heal');
      }

      const mv = inp.move();
      if (p.leapT > 0) {
        p.leapT -= dt; const k = clamp(1 - p.leapT / 0.45, 0, 1);
        p.x = p.leapFX + (p.leapTX - p.leapFX) * k; p.z = p.leapFZ + (p.leapTZ - p.leapFZ) * k;
        const arc = Math.sin(k * Math.PI) * 3.2, m = p.riding ? this.mount : null; // a mounted hero stays in the saddle: the horse makes the leap
        if (m && !this.flying) m.root.position.y = arc;
        this.rig.root.position.y = m ? m.back - 0.42 + (this.flying ? m.root.position.y + arc * 0.3 : arc) : arc;
        if (p.leapT <= 0) {
          if (m && !this.flying) m.root.position.y = 0;
          this.rig.root.position.y = m ? m.back - 0.42 + (this.flying ? m.root.position.y : 0) : 0; this.collide(p, 0.5);
          this.areaHit(p.x, p.z, p.leapR, this.dmg * p.leapMult, 1.5);
          this.ring(p.x, p.z, 0.6, p.leapR + 0.4, new Color3(1, 0.7, 0.3), 0.35); this.burst(this.dust, p.x, 0.4, p.z, 24); this.audio.slam(); this.shake = 0.45;
        }
      } else if (p.rollT > 0) {
        p.rollT -= dt; p.x += p.rollX * 24 * dt; p.z += p.rollZ * 24 * dt; moving = 1; this.collide(p, 0.5);
      } else if (mv.len > 0.08) {
        const sp = this.cls.speed * (1 + this.pas('swift')) * (p.atk >= 0 ? 0.5 : 1) * (p.riding ? (this.flying ? DANDU.speed : MOUNTS.find((m) => m.id === p.mountId)?.speed ?? 1) : 1) * mv.len;
        p.x += (mv.x / mv.len) * sp * dt; p.z += (mv.y / mv.len) * sp * dt; moving = mv.len;
        if (p.atk < 0 && p.whirlT <= 0) p.facing = Math.atan2(mv.x, mv.y);
        if (this.flying) { p.x = clamp(p.x, -BOUND, BOUND); p.z = clamp(p.z, ZMIN, BOUND); } else this.collide(p, 0.5);
        this.stepT -= dt * mv.len; if (this.stepT <= 0) { this.stepT = 0.29; this.audio.step_(); }
      }

      if (p.whirlT > 0) {
        p.whirlT -= dt; p.whirlTick -= dt; p.facing += dt * 22;
        if (p.whirlTick <= 0) { p.whirlTick = 0.3; this.areaHit(p.x, p.z, p.whirlR, this.dmg * p.whirlMult, 0.3); this.ring(p.x, p.z, 1.2, p.whirlR + 0.2, new Color3(0.75, 0.9, 1), 0.28); }
      }
      if (p.atk >= 0) { p.atk += dt / 0.3; if (p.atk >= 1) p.atk = -1; }

      // the gate to the next chapter
      if (this.portal && this.travelCd <= 0 && Math.hypot(p.x - PORTAL_POS.x, p.z - PORTAL_POS.z) < 2) {
        if (this.guest) { this.travelCd = 4; this.hud.toast(tr('Only the party host can lead the way through the gate')); }
        else { this.prog.unlocked = Math.max(this.prog.unlocked, this.chapter + 1); this.travel(this.chapter + 1); return; }
      }
    }

    // player visuals
    p.animT += dt * (0.6 + moving * 0.6);
    const root = this.rig.root; root.position.x = p.x; root.position.z = p.z;
    if (p.leapT <= 0) root.position.y = p.riding && this.mount ? this.mount.back - 0.42 + (this.flying ? this.mount.root.position.y : 0) : 0;
    let dr = p.facing - root.rotation.y; while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI;
    root.rotation.y += dr * Math.min(1, dt * (p.whirlT > 0 ? 60 : 18));
    animateRig(this.rig, p.animT, p.dead || p.riding ? 0 : moving, p.whirlT > 0 ? 0.35 : p.atk, p.dead);
    root.rotation.x = this.rig.glb ? 0 : p.dead ? Math.min(1.5, root.rotation.x + dt * 5) : p.rollT > 0 ? 0.6 : 0;
    if (this.portal) { this.portal.rotation.y += dt * 1.2; this.portal.position.y = 2.6 + Math.sin(this.time * 2) * 0.15; }

    if (this.guest) this.updateGhostEnemies(dt); else this.updateEnemies(dt);
    this.updateRemotes(dt);
    this.updateShots(dt);
    this.updateHazards(dt);
    this.updateDrops(dt);
    this.updateFx(dt);
    this.updateGoal(dt); this.updateSide(dt); this.updateBeasts(dt, moving); this.updateWeather(dt);
    this.updateNet(dt, moving);

    if (!this.guest && this.frame % 60 === 0 && this.step?.kind === 'kill') this.stageEnemies(); // a fight scene never runs dry
    if (!this.guest && this.frame % 20 === 0) this.tickCamps(dt * 20);

    // camera
    const cam = this.camera;
    // mouse wheel: zoom in close on the hero or out over the field; the view eases to the chosen distance and tilts lower as it nears
    this.zoom = clamp(this.zoom + inp.wheel * 2.5, 13, 40);
    cam.radius += (this.zoom - cam.radius) * Math.min(1, dt * 8);
    cam.alpha = -Math.PI / 2; cam.beta = 0.78 + clamp((22 - cam.radius) / 9, 0, 1) * 0.2;
    const f = Math.min(1, dt * 7);
    this.camTarget.x += (p.x - this.camTarget.x) * f; this.camTarget.z += (p.z + 1 - this.camTarget.z) * f;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    cam.target.set(this.camTarget.x + rand(-1, 1) * this.shake, 1 + rand(-1, 1) * this.shake * 0.6, this.camTarget.z + rand(-1, 1) * this.shake);
    const line = this.dlg?.lines[this.dlg.i];
    if (line?.cine) { // comic panel: leave the hero and frame the place the chronicle is speaking of
      const shot = line.shot === -1 && this.cutView ? this.cutView : CUTS[line.shot ?? 0];
      cam.alpha = -Math.PI / 2 + shot[5]; cam.beta = shot[4]; cam.radius = shot[3]; cam.target.set(shot[0], shot[1], shot[2]);
    }
    this.followSun(p.x, p.z); this.flicker();
    if (this.lamp) this.lamp.position.set(p.x, 3, p.z - 1);

    // music follows the fight
    let heat = 0, boss: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.state === 'dead' || (e.state === 'idle' && !this.guest)) continue;
      const near = Math.hypot(e.rig.root.position.x - p.x, e.rig.root.position.z - p.z) < 22;
      if (!near) continue;
      if (!this.guest || e.hp < e.maxHp) heat = Math.max(heat, e.def.boss ? 1 : e.def.elite ? 0.85 : 0.6);
      if (e.def.boss || e.def.elite) boss = e;
    }
    this.audio.intensity += (heat - this.audio.intensity) * Math.min(1, dt * 1.5);
    const zid = zoneAt(p.x, p.z).id;
    this.audio.mood = this.dlg?.lines[this.dlg.i]?.cine ? 'story' : heat >= 1 ? 'boss' : heat >= 0.85 ? 'elite' : heat > 0 ? 'battle' : this.flying ? 'flight'
      : zid === 'vault' ? 'dungeon' : inSafe(p.x, p.z) ? 'town' : zid === 'jungle' ? 'jungle' : zid === 'desert' ? 'desert' : 'explore';

    // HUD
    this.hud.bars(p.hp, this.maxHp, p.mana, 100, p.xp / this.xpNeed(), p.level, p.potions);
    const order = [0, p.bar[0], p.bar[1], p.bar[2], p.bar[3], 5];
    this.hud.cooldowns(order.map((i) => (i < 0 ? 0 : p.cds[i] / this.cdOf(i))), p.mana, order.map((i) => i >= 0 && this.rank(i) === 0), this.skillPoints);
    this.hud.boss(boss ? tr(boss.def.name) : null, boss ? boss.hp / boss.maxHp : 0);
    if (this.frame % 6 === 0) {
      const dots: Dot[] = [];
      for (const e of this.enemies) if (e.state !== 'dead') dots.push({ x: e.rig.root.position.x, z: e.rig.root.position.z, k: e.def.boss || e.def.elite ? 'elite' : 'enemy' });
      for (const d of this.drops) if (d.item) dots.push({ x: d.tx, z: d.tz, k: 'loot', c: RARITY_COLORS[d.item.rarity] });
      if (this.vendor) dots.push({ x: this.vendor.x, z: this.vendor.z, k: 'shop' });
      if (this.stable) dots.push({ x: this.stable.x, z: this.stable.z, k: 'stable' });
      const sq = this.sideTarget(); if (sq) dots.push({ x: sq.x, z: sq.z, k: 'side' });
      for (const r of this.remotes.values()) dots.push({ x: r.x, z: r.z, k: 'ally' });
      const st = this.step;
      for (const n of this.npcs) if (!n.off) dots.push({ x: n.x, z: n.z, k: st?.kind === 'talk' && st.npc === n.def.id ? 'talk' : 'npc' });
      const o = this.objective(); if (o && st?.kind !== 'talk') dots.push({ x: o.x, z: o.z, k: 'goal' });
      if (this.portal) dots.push({ x: PORTAL_POS.x, z: PORTAL_POS.z, k: 'portal' });
      this.hud.minimap(p.x, p.z, p.facing, dots);
      this.hud.party([...this.remotes.values()].map((r) => ({ name: r.name, hp: r.hp, dead: r.dead })));
    }
    this.saveT += dt; if (this.saveT > 8) { this.saveT = 0; this.save(); }
    inp.endFrame();
  }

  /* ---------------- enemy AI (solo and host) ---------------- */
  /** The heroes an enemy may go for. Nobody standing in the haven or at the waystation can be hunted. */
  private targets(all = false): Target[] {
    const list: Target[] = []; if (!this.p.dead && (all || !inSafe(this.p.x, this.p.z))) list.push({ id: this.myId, x: this.p.x, z: this.p.z });
    for (const r of this.remotes.values()) if (!r.dead && (all || !inSafe(r.x, r.z))) list.push({ id: r.id, x: r.x, z: r.z });
    return list;
  }

  private enemyShot(x: number, z: number, dx: number, dz: number, dmg: number, speed = 14) {
    this.addShot(x + dx, z + dz, dx * speed, dz * speed, 1.5, dmg, 0.9, new Color3(0.9, 1, 0.3));
    this.net?.send({ t: 'shot', x: x + dx, z: z + dz, vx: dx * speed, vz: dz * speed, d: dmg });
  }
  private enemyHazard(x: number, z: number, r: number, t: number, dmg: number, minor = false) {
    this.addHazard(x, z, r, t, dmg, false, minor ? MINOR : undefined); this.net?.send({ t: 'haz', x, z, r, d: t, dmg, mi: minor ? 1 : 0 });
  }

  private updateEnemies(dt: number) {
    const targets = this.targets();
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]; const pos = e.rig.root.position; const def = e.def;
      if (e.state === 'dead') { if (this.dying(e, dt)) this.enemies.splice(i, 1); continue; }
      if (e.flash > 0) { e.flash -= dt; if (e.flash <= 0) for (const m of e.rig.meshes) m.renderOverlay = false; }
      e.animT += dt; e.moving = 0;
      if (e.stun > 0) { e.stun -= dt; e.atk = -1; if (e.state === 'windup') e.state = 'chase'; animateRig(e.rig, e.animT * 0.3, 0, -1); continue; }

      // nearest living hero
      let tg: Target | null = null, dist = 1e9;
      for (const t of targets) { const d = Math.hypot(t.x - pos.x, t.z - pos.z); if (d < dist) { dist = d; tg = t; } }
      if (!tg) {
        e.state = e.state === 'pounce' ? 'pounce' : 'idle'; e.atk = -1;
        if (e.state === 'idle') { // nobody to hunt: walk back to where the pack keeps watch
          const hx = e.homeX - pos.x, hz = e.homeZ - pos.z, hd = Math.hypot(hx, hz);
          if (hd > 2.5) { pos.x += (hx / hd) * def.speed * dt; pos.z += (hz / hd) * def.speed * dt; e.rig.root.rotation.y = Math.atan2(hx, hz); e.moving = 1; this.collide(pos, 0.5 * def.scale); }
          animateRig(e.rig, e.animT, e.moving, -1); continue;
        }
      }
      const far = e.state === 'idle' && dist > this.sleepAt; // a pack nobody can see stands still and is not drawn
      if (far === e.rig.root.isEnabled()) { e.rig.root.setEnabled(!far); sleepRig(e.rig, far); }
      if (far) continue;
      const dx = tg ? (tg.x - pos.x) / (dist || 0.001) : 0, dz = tg ? (tg.z - pos.z) / (dist || 0.001) : 1;
      e.cd -= dt; e.special -= dt;
      const T = def.trait; let speed = def.speed * (e.enraged ? 1.35 : 1); e.tt -= dt;
      if (T === 'frenzy') speed *= 1.5 - 0.5 * e.hp / e.maxHp;
      else if (T === 'ambush' && e.n === 0) speed *= 1.7;
      else if (T === 'regen' && e.tt <= 0 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.025 * dt);
      else if (T === 'phase') {
        if (e.veil > 0) { e.veil -= dt; if (e.veil <= 0) this.setVeil(e, 1); }
        else if (e.tt <= 0 && e.state === 'chase') { e.veil = 1.5; e.tt = 5; this.setVeil(e, 0.22); }
      }
      const wind = def.windup * (T === 'snipe' ? 1.9 : T === 'brute' ? 1.6 : 1), reach = def.range + (T === 'snipe' ? 6 : 0);
      const step = (sx: number, sz: number, sp: number) => { pos.x += sx * sp * dt; pos.z += sz * sp * dt; e.moving = 1; };
      const face = (fx: number, fz: number) => {
        let d = Math.atan2(fx, fz) - e.rig.root.rotation.y; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        e.rig.root.rotation.y += d * Math.min(1, dt * 10);
      };

      switch (e.state) {
        case 'idle':
          if (dist < def.aggro) e.state = 'chase'; else this.wander(e, dt);
          break;
        case 'chase': {
          face(dx, dz);
          if (def.boss && e.hp < e.maxHp * 0.5 && !e.enraged) {
            e.enraged = true; e.aura?.setFloat('power', 1); e.aura?.setColor3('color', new Color3(1, 0.22, 0.08)); this.audio.bossRoar(); this.shake = 0.5; this.announce(tr('{0} calls for aid', tr(def.name)));
            for (let k = 0; k < 4; k++) { const s = this.spawnEnemy(def.summon ?? this.region.kinds[1], pos.x + Math.cos(k * 1.57) * 5, pos.z + Math.sin(k * 1.57) * 5); s.state = 'chase'; }
            this.ring(pos.x, pos.z, 1, 9, new Color3(0.4, 1, 0.6), 0.6);
          }
          if (tg && T && this.traitMove(e, tg, dist, dx, dz, dt, speed)) break;
          if (def.specials && e.special <= 0 && dist < 18 && tg) {
            const sp = def.specials[e.spIdx++ % def.specials.length]; const cool = def.boss ? (e.enraged ? 4.2 : 6.5) : 6;
            const wind = e.enraged ? 0.8 : 1;
            if (sp === 'charge') {
              if (dist > 5) { e.state = 'chargeWind'; e.t = 0.55; e.special = cool; } else e.special = 0.5;
            } else {
              e.special = cool; e.cast = sp; e.state = 'cast'; e.atk = 0.3;
              if (sp === 'slam') { e.t = 1.3 * wind; this.enemyHazard(tg.x, tg.z, 6, e.t, e.dmg * 1.7); }
              else if (sp === 'nova') { e.t = 1.2 * wind; this.enemyHazard(pos.x, pos.z, 7.5, e.t, e.dmg * 1.5); }
              else if (sp === 'volley') { e.t = 0.7; }
              else if (sp === 'barrage') {
                e.t = 1.2;
                for (let k = 0; k < 7; k++) this.enemyHazard(tg.x + (k ? rand(-8, 8) : 0), tg.z + (k ? rand(-8, 8) : 0), 3.3, 1 + k * 0.22, e.dmg * 1.3);
              } else if (sp === 'pounce') {
                e.state = 'pounce'; e.dur = e.t = 1.0 * wind; e.fx = pos.x; e.fz = pos.z; e.tx = tg.x; e.tz = tg.z; this.audio.roar();
                this.enemyHazard(tg.x, tg.z, 5, e.t, e.dmg * 1.6);
              }
            }
            break;
          }
          if (def.ranged) {
            if (dist > reach) step(dx, dz, speed); else if (dist < (T === 'kite' ? 8.5 : 5)) step(-dx, -dz, speed * (T === 'kite' ? 1.15 : 0.7));
            if (dist <= reach + 1 && e.cd <= 0) { e.state = 'windup'; e.t = wind; }
          } else {
            if (dist > def.range * 0.75) step(dx, dz, speed);
            if (dist <= def.range && e.cd <= 0) { e.state = 'windup'; e.t = wind; }
          }
          break;
        }
        case 'windup':
          face(dx, dz); e.t -= dt; e.atk = clamp(1 - e.t / wind, 0, 1) * 0.6;
          if (e.t <= 0) {
            e.state = 'chase'; e.cd = def.atkCd * (T === 'frenzy' ? 0.45 + 0.55 * e.hp / e.maxHp : 1); e.atk = -1;
            if (!tg) break;
            if (def.ranged) this.traitShot(e, tg, dx, dz); else this.traitStrike(e, tg, dist, targets);
          }
          break;
        case 'cast':
          face(dx, dz); e.t -= dt; e.atk = 0.3;
          if (e.t <= 0) {
            if (e.cast === 'volley') {
              const base = Math.atan2(dx, dz); this.audio.arrow();
              for (let k = -3; k <= 3; k++) this.enemyShot(pos.x, pos.z, Math.sin(base + k * 0.17), Math.cos(base + k * 0.17), e.dmg * 0.8, 15);
            }
            e.state = 'chase'; e.atk = -1; e.cd = 0.8; e.cast = null;
          }
          break;
        case 'pounce': {
          e.t -= dt; const k = clamp(1 - e.t / e.dur, 0, 1); e.atk = 0.3; e.moving = 1;
          pos.x = e.fx + (e.tx - e.fx) * k; pos.z = e.fz + (e.tz - e.fz) * k; pos.y = Math.sin(k * Math.PI) * 5; face(e.tx - e.fx, e.tz - e.fz);
          if (e.t <= 0) { pos.y = 0; e.state = 'chase'; e.atk = -1; e.cd = 0.8; }
          break;
        }
        case 'chargeWind':
          face(dx, dz); e.t -= dt; e.atk = 0.3;
          if (e.t <= 0) { e.state = 'charge'; e.t = 0.75; e.dirX = dx; e.dirZ = dz; e.hitSet.clear(); this.audio.roar(); }
          break;
        case 'charge':
          step(e.dirX, e.dirZ, speed * 3.6); e.t -= dt; e.atk = 0.3;
          for (const t of targets) if (!e.hitSet.has(t.id) && Math.hypot(t.x - pos.x, t.z - pos.z) < 2.2) { e.hitSet.add(t.id); this.hurtTarget(t.id, e.dmg * 1.4); }
          if (e.t <= 0) { e.state = 'chase'; e.atk = -1; e.cd = 0.6; }
          break;
      }
      for (let j = 0; j < i; j++) { // keep enemies from stacking
        const o = this.enemies[j]; if (o.state === 'dead') continue;
        const op = o.rig.root.position; const ox = pos.x - op.x, oz = pos.z - op.z; const min = 0.55 * (def.scale + o.def.scale);
        if (Math.abs(ox) < min && Math.abs(oz) < min) {
          const d = Math.hypot(ox, oz) || 0.01;
          if (d < min) { const push = (min - d) * 0.5; pos.x += (ox / d) * push; pos.z += (oz / d) * push; op.x -= (ox / d) * push; op.z -= (oz / d) * push; }
        }
      }
      if (e.state !== 'pounce') this.collide(pos, 0.45 * def.scale);
      animateRig(e.rig, e.animT, e.moving, e.atk);
    }
  }

  /** Death animation; returns true once the body is gone. */
  private dying(e: Enemy, dt: number) {
    const D = e.rig.glb ? 1.5 : 0.6; e.dieT += dt;
    if (e.rig.glb) { animateRig(e.rig, e.animT, 0, -1, true); e.rig.root.scaling.setAll(e.def.scale * clamp((D - e.dieT) / 0.3, 0.01, 1)); }
    else { const k = Math.max(0.01, 1 - e.dieT / D); e.rig.root.scaling.setAll(e.def.scale * k); e.rig.root.rotation.x = (1 - k) * 1.4; }
    if (e.dieT < D) return false;
    this.dropShadows(e.rig); disposeRig(e.rig); return true;
  }

  /** Guests: enemies are puppets driven by the host's snapshots. */
  private updateGhostEnemies(dt: number) {
    const k = Math.min(1, dt * 12);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]; const pos = e.rig.root.position;
      if (e.state === 'dead') { if (this.dying(e, dt)) this.enemies.splice(i, 1); continue; }
      if (this.time - e.seen > 1.5) { this.dropShadows(e.rig); disposeRig(e.rig); this.enemies.splice(i, 1); continue; }
      if (e.flash > 0) { e.flash -= dt; if (e.flash <= 0) for (const m of e.rig.meshes) m.renderOverlay = false; }
      e.animT += dt; pos.x += (e.nx - pos.x) * k; pos.z += (e.nz - pos.z) * k;
      let d = e.nr - e.rig.root.rotation.y; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; e.rig.root.rotation.y += d * k;
      animateRig(e.rig, e.animT, e.moving, e.atk);
    }
  }

  private updateShots(dt: number) {
    const p = this.p;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.life -= dt; s.mesh.position.x += s.vx * dt; s.mesh.position.z += s.vz * dt;
      const x = s.mesh.position.x, z = s.mesh.position.z; let done = s.life <= 0;
      if (s.friendly && !s.cosmetic) {
        for (const e of this.enemies) {
          if (e.state === 'dead' || s.hit.has(e)) continue;
          if (Math.hypot(e.rig.root.position.x - x, e.rig.root.position.z - z) < s.r + e.def.scale * 0.5) {
            s.hit.add(e); this.hitEnemy(e, s.dmg * rand(0.9, 1.1), 0.6); if (!s.pierce) { done = true; break; }
          }
        }
      } else if (!s.friendly && !s.cosmetic && !p.dead && Math.hypot(p.x - x, p.z - z) < s.r && this.rig.root.position.y < 1.5 && p.invuln <= 0) {
        this.hurtPlayer(s.dmg); done = true;
      }
      if (done) { this.endShot(s); this.shots.splice(i, 1); }
    }
  }

  private updateHazards(dt: number) {
    const p = this.p;
    for (let i = this.waves.length - 1; i >= 0; i--) { // shockwaves of the great blows
      const w = this.waves[i]; w.t += dt; const k = w.t / 0.55;
      if (k >= 1) { w.d.mesh.dispose(false, true); this.waves.splice(i, 1); continue; }
      w.d.mat.setFloat('fill', k); w.d.mat.setFloat('time', this.time); w.d.mat.setFloat('alpha', 1 - k * k);
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i]; h.t -= dt;
      h.mat.setFloat('fill', clamp(1 - h.t / h.t0, 0, 1)); h.mat.setFloat('time', this.time); // the pool fills as the blow comes; no flashing
      if (h.t > 0) continue;
      this.ring(h.x, h.z, 1, h.r + 0.2, h.friendly ? h.color : new Color3(1, 0.4, 0.1), 0.4);
      if (!h.friendly && h.color !== MINOR && h.r >= 3) { const d = makeDecal(this.scene, 2, new Color3(1, 0.5, 0.15)); d.mesh.position.x = h.x; d.mesh.position.z = h.z; d.mesh.scaling.set(h.r * 1.5, 1, h.r * 1.5); this.waves.push({ d, t: 0 }); } this.burst(this.dust, h.x, 0.4, h.z, 16); this.burst(this.sparks, h.x, 0.6, h.z, 20);
      if (Math.hypot(p.x - h.x, p.z - h.z) < 30) { this.audio.slam(); this.shake = Math.max(this.shake, h.r > 5 ? 0.6 : 0.3); }
      if (h.friendly) { if (h.dmg > 0) this.areaHit(h.x, h.z, h.r, h.dmg, 1.2); }
      else if (Math.hypot(p.x - h.x, p.z - h.z) < h.r && this.rig.root.position.y < 2) this.hurtPlayer(h.dmg);
      h.mesh.dispose(false, true); this.hazards.splice(i, 1);
    }
  }

  private updateDrops(dt: number) {
    const p = this.p; const plates: { el: HTMLElement; x: number; y: number; w: number }[] = [];
    const W = window.innerWidth, H = window.innerHeight;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i], pos = d.mesh.position; d.t += dt;
      if (d.fly < 1) { // in the air
        const k = (d.fly = Math.min(1, d.fly + dt / 0.55));
        pos.set(d.fx + (d.tx - d.fx) * k, 0.6 + Math.sin(k * Math.PI) * 2.8 + (1 - k) * 0.6, d.fz + (d.tz - d.fz) * k); d.mesh.rotation.y += dt * 11;
        if (k >= 1) {
          for (const m of d.extras) m.setEnabled(true);
          if (d.item) {
            const q = d.item.rarity, col = Color3.FromHexString(RARITY_COLORS[q]);
            this.ring(d.tx, d.tz, 0.3, 1.6 + q * 0.6, col, 0.4); this.burst(this.dust, d.tx, 0.3, d.tz, 4);
            if (q >= 2) { this.audio.rare(); this.burst(this.sparks, d.tx, 0.8, d.tz, q === 3 ? 26 : 12); } else this.audio.click();
            if (q === 3) this.shake = Math.max(this.shake, 0.18);
          }
        }
        if (d.label) d.label.style.display = 'none';
        continue;
      }
      pos.y = 0.75 + Math.sin(d.t * 3) * 0.15; d.mesh.rotation.y += dt * 2;
      if (d.item) {
        const q = d.item.rarity, pulse = 1 + Math.sin(d.t * 4) * 0.16;
        d.extras[0].scaling.set(pulse, 1, pulse); d.extras[0].rotation.y -= dt;
        for (let k = 1; k < d.extras.length; k++) { const w = 1 + Math.sin(d.t * 6 + k * 2) * 0.3; d.extras[k].scaling.set(w, 1, w); }
        if (q === 3 && this.frame % 14 === 0) this.burst(this.sparks, pos.x, 1 + rand(0, 2), pos.z, 2);
        if (d.label) {
          const sc = this.screen(pos.x, 1.9, pos.z); const on = sc.z > 0 && sc.z < 1 && sc.x > -80 && sc.x < W + 80 && sc.y > 0 && sc.y < H;
          d.label.style.display = on ? '' : 'none'; if (on) { if (!d.lw) d.lw = d.label.offsetWidth; plates.push({ el: d.label, x: sc.x, y: sc.y, w: d.lw || 160 }); }
        }
      }
      const dx = p.x - pos.x, dz = p.z - pos.z; const dist = Math.hypot(dx, dz);
      if (p.dead) continue;
      if (d.kind !== 'item') { // gold and potions fly to the hero from close by; a pet fetches them from further off
        if (!d.pull && this.pet && Math.hypot(this.petAt.x - pos.x, this.petAt.z - pos.z) < 9) d.pull = true;
        if (dist < 4.5 || d.pull) { const v = d.pull ? 22 : 10; pos.x += (dx / dist) * v * dt; pos.z += (dz / dist) * v * dt; }
      }
      if (dist > 1.5) continue;
      if (d.kind === 'gold') { p.gold += d.amount; this.floatAt(p.x, 2.4, p.z, tr('+{0} gold', d.amount), 'gold'); this.audio.coin(); }
      else if (d.kind === 'potion') { p.potions++; this.floatAt(p.x, 2.4, p.z, tr('+1 potion'), 'heal'); this.audio.pickup(); }
      else {
        if (p.bag.length >= BAG_SIZE) { if (this.frame % 90 === 0) this.hud.toast(tr('Your bag is full')); continue; }
        const it = d.item!; const cur = p.eq[it.slot];
        if (!cur && canWear(it, p.level)) { p.eq[it.slot] = it; this.hud.toast(tr('Equipped {0}', itemName(it.name))); } else { p.bag.push(it); this.hud.toast(tr('Found {0}', itemName(it.name))); }
        if (it.rarity >= 2) this.audio.rare(); else this.audio.pickup();
        this.hud.renderInv();
      }
      this.freeDrop(d); this.drops.splice(i, 1);
    }
    // name plates never cover one another: the lower one stays, the others stack above it
    plates.sort((a, b) => b.y - a.y);
    for (let i = 0; i < plates.length; i++) {
      for (let j = 0; j < i; j++) if (Math.abs(plates[i].x - plates[j].x) < (plates[i].w + plates[j].w) / 2 + 8 && Math.abs(plates[i].y - plates[j].y) < 27) plates[i].y = plates[j].y - 27;
      plates[i].el.style.transform = `translate(-50%, -50%) translate(${Math.round(plates[i].x)}px, ${Math.round(plates[i].y)}px)`;
    }
  }

  private updateFx(dt: number) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.t += dt; const k = Math.min(1, f.t / f.life);
      f.mesh.scaling.setAll(f.r0 + (f.r1 - f.r0) * k); f.m.alpha = 0.85 * (1 - k);
      if (k >= 1) { f.mesh.dispose(false, true); this.fx.splice(i, 1); }
    }
  }

  /* ---------------- co-op ---------------- */
  private sendHello() { this.net?.send({ t: 'hello', cu: this.custom, lv: this.p.level }); }

  private getRemote(id: number): Remote {
    let r = this.remotes.get(id);
    if (!r) {
      r = { id, name: `Hero ${id}`, rig: null, x: SPAWN.x, z: SPAWN.z, f: 0, tx: SPAWN.x, tz: SPAWN.z, tf: 0, y: 0, moving: 0, atk: -1, whirl: false, hp: 1, dead: false, animT: 0, ride: '', mount: null, mountId: '' };
      this.remotes.set(id, r);
    }
    return r;
  }
  /** Builds (or rebuilds) an ally's body: their own hero, or the legend the whole party is playing in this scene. */
  private remoteBody(r: Remote) {
    if (r.rig) { this.dropShadows(r.rig); disposeRig(r.rig); }
    const look = customLook({ ...DEFAULT_CUSTOM, ...r.cu });
    r.rig = buildHumanoid(this.scene, this.role ? { ...look, ...ROLE_LOOK[this.role] } : look);
    r.rig.root.scaling.setAll(this.role === 'ravana' ? 1.3 : 1.12); r.rig.root.position.set(r.x, r.y, r.z); this.castShadows(r.rig);
  }
  private removeRemote(r: Remote) { if (r.rig) { this.dropShadows(r.rig); disposeRig(r.rig); r.rig = null; } this.remoteMount(r, ''); }
  /** Gives an ally the horse they are riding (or takes it away), so the whole party sees it. */
  private remoteMount(r: Remote, id: string) {
    if (r.mountId === id) return;
    if (r.mount) { disposeBeast(r.mount); r.mount = null; }
    const def = MOUNTS.find((m) => m.id === id), fly = id === DANDU.id; r.mountId = def || fly ? id : '';
    if (fly) { r.mount = buildDandu(this.scene); for (const m of r.mount.meshes) this.world?.shadow?.addShadowCaster(m, false); } // an ally flying as Ravana
    if (def) { r.mount = buildBeast(this.scene, def.spec); for (const m of r.mount.meshes) { this.world?.shadow?.addShadowCaster(m, false); this.glow?.addExcludedMesh(m); } }
  }

  private updateRemotes(dt: number) {
    const k = Math.min(1, dt * 12);
    for (const r of this.remotes.values()) {
      if (!r.rig) continue;
      r.x += (r.tx - r.x) * k; r.z += (r.tz - r.z) * k; r.animT += dt * (0.6 + r.moving * 0.6);
      let d = r.tf - r.f; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; r.f += d * (r.whirl ? 1 : k);
      if (r.atk >= 0) { r.atk += dt / 0.3; if (r.atk >= 1) r.atk = -1; }
      const root = r.rig.root; root.position.set(r.x, r.y, r.z); root.rotation.y = r.f;
      root.rotation.x = r.rig.glb ? 0 : r.dead ? Math.min(1.5, root.rotation.x + dt * 5) : 0;
      this.remoteMount(r, r.dead ? '' : r.ride);
      if (r.mount) {
        const b = r.mount.root; b.position.set(r.x, 0, r.z); b.rotation.y = r.f;
        if (r.mountId === DANDU.id) { b.position.y = Math.max(0, r.rig.root.position.y - (r.mount.back - 0.42)); const flap = Math.sin(r.animT * 9) * 0.34, w = (r.mount as Flyer).wings; w[0].rotation.x = flap; w[1].rotation.x = -flap; }
        else animateBeast(r.mount, r.animT * 1.3, r.moving);
      }
      animateRig(r.rig, r.animT, r.dead || r.mount ? 0 : r.moving, r.whirl ? 0.35 : r.atk, r.dead);
    }
  }

  private updateNet(dt: number, moving: number) {
    const net = this.net; if (!net || !net.active) return;
    const p = this.p; const q = (n: number) => Math.round(n * 100) / 100;
    this.netT -= dt;
    if (this.netT <= 0) {
      this.netT = 0.08;
      net.send({ t: 'p', x: q(p.x), z: q(p.z), f: q(p.facing), m: q(moving), w: p.whirlT > 0 ? 1 : 0, y: q(this.rig.root.position.y), h: q(p.hp / this.maxHp), d: p.dead ? 1 : 0, r: p.riding ? (this.flying ? DANDU.id : p.mountId) : '' });
    }
    if (!net.isHost) return;
    this.snapT -= dt;
    if (this.snapT <= 0) {
      this.snapT = 0.1;
      net.send({
        t: 'snap', ch: this.chapter, st: this.prog.stages[this.chapter], k: this.prog.kills[this.chapter],
        e: this.enemies.filter((e) => e.state !== 'dead').map((e) => [e.id, e.kind, q(e.rig.root.position.x), q(e.rig.root.position.z), q(e.rig.root.rotation.y), q(e.hp / e.maxHp), e.moving, q(e.atk)]),
      });
    }
  }

  private onNet(m: Msg) {
    const from = m.from ?? 0; const host = !!this.net && this.net.isHost;
    switch (m.t) {
      case 'peer': this.sendHello(); this.hud.toast(tr('A hero has joined the party')); break;
      case 'left': { const r = this.remotes.get(m.id); if (r) { this.hud.toast(tr('{0} has left the party', r.name)); this.removeRemote(r); this.remotes.delete(m.id); } break; }
      case 'hello': {
        const r = this.getRemote(from); const known = !!r.rig;
        r.name = String(m.cu?.name ?? r.name).slice(0, 14); this.removeRemote(r);
        r.cu = m.cu; this.remoteBody(r);
        if (!known) this.sendHello();
        break;
      }
      case 'p': {
        const r = this.getRemote(from);
        r.tx = m.x; r.tz = m.z; r.tf = m.f; r.moving = m.m; r.whirl = !!m.w; r.y = m.y; r.hp = m.h; r.dead = !!m.d; r.ride = typeof m.r === 'string' ? m.r : '';
        break;
      }
      case 'fx': {
        const s = CLASSES[m.c]?.skills[m.i]; const r = this.remotes.get(from); if (!s) break;
        if (r && s.kind !== 'roar' && s.kind !== 'ward' && s.kind !== 'dodge' && s.kind !== 'blink') r.atk = 0;
        this.skillFx(s, m.x, m.z, m.f, m.ex, m.ez, true);
        break;
      }
      case 'hit': if (host) { const e = this.enemies.find((x) => x.id === m.id); if (e) this.applyDamage(e, clamp(Number(m.d) || 0, 0, 100000), Number(m.k) || 0, m.x, m.z); } break;
      case 'stun': if (host) this.stunArea(m.x, m.z, clamp(m.r, 0, 12), clamp(m.d, 0, 3)); break;
      case 'hurt': if (from === 1) this.hurtPlayer(m.d); break;
      case 'shot': if (from === 1) this.addShot(m.x, m.z, m.vx, m.vz, 1.5, m.d, 0.9, new Color3(0.9, 1, 0.3)); break;
      case 'haz': if (from === 1) this.addHazard(m.x, m.z, m.r, m.d, m.dmg, false, m.mi ? MINOR : undefined); break;
      case 'adv': { const st = this.step; if (host && m.st === this.stage && st && (st.kind === 'talk' || st.kind === 'examine')) this.advance(); break; }
      case 'toast': if (from === 1) this.hud.toast(String(m.m)); break;
      case 'die': if (from === 1) { const e = this.enemies.find((x) => x.id === m.id); if (e) { e.rig.root.position.x = m.x; e.rig.root.position.z = m.z; this.deathFx(e); } } break;
      case 'region': if (from === 1 && m.ch !== this.chapter) this.loadRegion(clamp(m.ch, 0, REGIONS.length - 1)); break;
      case 'snap': {
        if (from !== 1 || host) break;
        if (m.ch !== this.chapter) this.loadRegion(clamp(m.ch, 0, REGIONS.length - 1));
        if (m.st !== this.netStage || m.k !== this.netKills) {
          const n = this.story.steps.length; const done = m.st >= n && this.netStage < n; const moved = m.st !== this.netStage;
          this.netStage = m.st; this.netKills = m.k; if (moved) { this.syncStep(); if (!done) this.stepCut(); } else this.questHud();
          if (done && !this.dlg && this.chapter === REGIONS.length - 1) document.getElementById('victory')!.classList.remove('hidden');
        }
        for (const row of m.e as any[]) {
          let e = this.enemies.find((x) => x.id === row[0]);
          if (!e) { if (!ENEMIES[row[1]]) continue; e = this.spawnEnemy(row[1], row[2], row[3], -1, row[0]); e.state = 'chase'; }
          if (e.state === 'dead') continue;
          e.nx = row[2]; e.nz = row[3]; e.nr = row[4]; e.hp = row[5] * e.maxHp;
          e.moving = row[6]; e.atk = row[7]; e.seen = this.time; this.showBar(e);
        }
        break;
      }
    }
  }
}
