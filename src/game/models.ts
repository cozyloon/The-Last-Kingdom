import {
  AnimationGroup, AssetContainer, Color3, LoadAssetContainerAsync, Mesh, MeshBuilder, PBRMaterial, Scene, Skeleton, StandardMaterial, Texture, TransformNode,
  VertexBuffer, VertexData,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF/2.0';
import type { Look } from './data';

const cache = new Map<string, StandardMaterial>();

/** Shared flat material, cached by colour. */
export function mat(scene: Scene, color: Color3, o: { emissive?: number; alpha?: number; spec?: number } = {}): StandardMaterial {
  const key = `${color.toHexString()}|${o.emissive ?? 0}|${o.alpha ?? 1}|${o.spec ?? 0}`;
  let m = cache.get(key);
  if (!m) {
    m = new StandardMaterial('m' + key, scene);
    m.diffuseColor = color;
    m.specularColor = new Color3(1, 1, 1).scale(o.spec ?? 0);
    m.specularPower = 48; m.maxSimultaneousLights = 8;
    if (o.emissive) m.emissiveColor = color.scale(o.emissive);
    if (o.alpha !== undefined && o.alpha < 1) m.alpha = o.alpha;
    cache.set(key, m);
  }
  return m;
}

/** One material for every character: colour lives in the vertices, so each limb is a single draw call. */
let bodyM: StandardMaterial | null = null, ghostM: StandardMaterial | null = null;
function bodyMat(scene: Scene, ghost: boolean) {
  if (ghost) {
    if (!ghostM) {
      ghostM = new StandardMaterial('ghost', scene); ghostM.alpha = 0.6; ghostM.emissiveColor = new Color3(0.12, 0.45, 0.3);
      ghostM.specularColor = Color3.Black(); ghostM.maxSimultaneousLights = 8;
    }
    return ghostM;
  }
  if (!bodyM) {
    bodyM = new StandardMaterial('body', scene); bodyM.specularColor = new Color3(0.28, 0.26, 0.22); bodyM.specularPower = 28;
    bodyM.maxSimultaneousLights = 8;
  }
  return bodyM;
}

/** Collects coloured primitives and merges them into one mesh. */
class Group {
  private parts: Mesh[] = [];
  constructor(private scene: Scene) {}
  add(m: Mesh, col: Color3, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scaling.set(sx, sy, sz);
    m.bakeCurrentTransformIntoVertices();
    const n = m.getTotalVertices(); const c = new Float32Array(n * 4); const k = 0.9 + Math.random() * 0.1;
    for (let i = 0; i < n; i++) { c[i * 4] = col.r * k; c[i * 4 + 1] = col.g * k; c[i * 4 + 2] = col.b * k; c[i * 4 + 3] = 1; }
    m.setVerticesData(VertexBuffer.ColorKind, c);
    this.parts.push(m); return this;
  }
  cyl(col: Color3, h: number, dTop: number, dBot: number, x: number, y: number, z: number, rx = 0, rz = 0, sx = 1, sz = 1, tess = 10) {
    return this.add(MeshBuilder.CreateCylinder('c', { height: h, diameterTop: dTop, diameterBottom: dBot, tessellation: tess }, this.scene), col, x, y, z, rx, 0, rz, sx, 1, sz);
  }
  sph(col: Color3, d: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    return this.add(MeshBuilder.CreateSphere('s', { diameter: d, segments: 8 }, this.scene), col, x, y, z, 0, 0, 0, sx, sy, sz);
  }
  box(col: Color3, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0) {
    return this.add(MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, this.scene), col, x, y, z, rx, 0, rz);
  }
  get empty() { return this.parts.length === 0; }
  build(parent: TransformNode, material: StandardMaterial): Mesh {
    const m = Mesh.MergeMeshes(this.parts, true, true)!;
    m.parent = parent; m.material = material; m.isPickable = false;
    return m;
  }
}

/** Stops (or resumes) the bone animation of a figure nobody can see. */
export function sleepRig(r: Rig, asleep: boolean) { const g = r.glb?.groups.get(r.glb.cur); if (!g) return; if (asleep) g.pause(); else g.play(true); }
export interface Rig {
  root: TransformNode; body: TransformNode;
  armL: TransformNode; armR: TransformNode; legL: TransformNode; legR: TransformNode;
  elbowL: TransformNode; elbowR: TransformNode; kneeL: TransformNode; kneeR: TransformNode;
  meshes: Mesh[]; ghost: boolean; shield: boolean; glb?: Glb;
}

/** Builds an articulated figure (shoulders, elbows, hips, knees) facing +Z, feet at y = 0. */
export function buildHumanoid(scene: Scene, look: Look): Rig {
  if (look.model && containers.has(look.model)) return buildModel(scene, look);
  const root = new TransformNode('rig', scene);
  const body = new TransformNode('body', scene); body.parent = root;
  const node = (parent: TransformNode, x: number, y: number) => { const p = new TransformNode('p', scene); p.parent = parent; p.position.set(x, y, 0); return p; };
  const ghost = !!look.ghost, armored = !!look.torso, big = look.weapon === 'club' && !!look.eyes;
  const M = bodyMat(scene, ghost);
  const skin = look.skin, cloth = look.cloth, metal = look.metal, dark = cloth.scale(0.65);
  const steel = new Color3(0.82, 0.84, 0.9), hair = new Color3(0.07, 0.06, 0.06);
  const meshes: Mesh[] = [];
  const done = (g: Group, parent: TransformNode) => { if (!g.empty) meshes.push(g.build(parent, M)); };

  /* torso and head */
  const b = new Group(scene);
  if (ghost) {
    // preta: swollen belly, needle neck, trailing shroud
    b.cyl(cloth, 1.2, 0.5, 0.1, 0, 0.5, 0).cyl(skin, 0.5, 0.46, 0.4, 0, 1.38, 0, 0, 0, 1, 0.7)
      .sph(skin, 0.74, 0, 1.08, 0.12).cyl(skin, 0.34, 0.07, 0.09, 0, 1.76, 0).sph(skin, 0.36, 0, 2.02, 0.02, 1, 1.15, 1)
      .box(skin, 0.2, 0.05, 0.1, 0, 1.93, 0.17);
  } else {
    b.sph(cloth, 0.64, 0, 0.96, 0, 1, 0.55, 0.78)
      .cyl(cloth, 0.62, 0.6, 0.92, 0, 0.7, 0, 0, 0, 1, 0.82, 12)
      .box(dark, 0.26, 0.62, 0.04, 0, 0.68, 0.36, -0.14)
      .cyl(metal, 0.1, 0.68, 0.68, 0, 1.02, 0, 0, 0, 1, 0.8, 12)
      .cyl(armored ? look.torso! : skin, 0.64, 0.84, 0.58, 0, 1.36, 0, 0, 0, 1, 0.6, 12)
      .cyl(skin, 0.16, 0.16, 0.19, 0, 1.72, 0)
      .sph(skin, 0.42, 0, 1.93, 0, 0.95, 1.1, 1)
      .box(skin.scale(0.85), 0.06, 0.1, 0.08, 0, 1.9, 0.21);
    if (armored) {
      b.sph(metal, 0.5, 0, 1.44, 0.1, 1.3, 0.95, 0.55).sph(metal, 0.5, 0, 1.42, -0.1, 1.3, 1, 0.5)
        .box(metal, 0.1, 0.5, 0.05, 0, 1.38, 0.27);
    } else {
      b.box(cloth, 0.16, 0.9, 0.05, 0.14, 1.36, 0.2, 0, 0.5).cyl(metal, 0.05, 0.3, 0.3, 0, 1.63, 0, 0, 0, 1, 0.8);
    }
    if (look.helm) {
      b.sph(metal, 0.5, 0, 2.0, -0.01, 1, 0.78, 1.05).cyl(metal, 0.3, 0.02, 0.13, 0, 2.3, 0)
        .box(metal, 0.06, 0.22, 0.2, -0.22, 1.9, 0.02).box(metal, 0.06, 0.22, 0.2, 0.22, 1.9, 0.02)
        .box(metal, 0.5, 0.05, 0.06, 0, 2.0, 0.23);
    } else {
      b.sph(hair, 0.45, 0, 1.99, -0.07, 1, 0.92, 1).sph(hair, 0.19, 0, 2.17, -0.12);
    }
    if (look.cape) b.box(dark, 0.72, 1.15, 0.05, 0, 1.08, -0.31, 0.2);
    if (big) b.sph(metal, 0.6, -0.5, 1.72, 0, 1, 0.8, 1).sph(metal, 0.6, 0.5, 1.72, 0, 1, 0.8, 1).sph(metal, 0.5, 0, 1.2, 0.16, 1.2, 1, 0.7);
  }
  done(b, body);

  /* glowing eyes and runes */
  if (look.eyes) {
    const ey = ghost ? 2.05 : 1.95;
    const e = [MeshBuilder.CreateSphere('e', { diameter: 0.09, segments: 4 }, scene), MeshBuilder.CreateSphere('e', { diameter: 0.09, segments: 4 }, scene)];
    e[0].position.set(-0.1, ey, 0.185); e[1].position.set(0.1, ey, 0.185);
    if (big) { const r = MeshBuilder.CreateCylinder('rune', { height: 0.04, diameter: 0.34, tessellation: 6 }, scene); r.rotation.x = Math.PI / 2; r.position.set(0, 1.3, 0.36); e.push(r); }
    const em = Mesh.MergeMeshes(e, true, true)!; em.parent = body; em.material = mat(scene, look.eyes, { emissive: 1.8 }); em.isPickable = false; meshes.push(em);
  }

  /* arms */
  const thick = big ? 1.5 : ghost ? 0.6 : 1;
  const armL = node(body, -0.48, 1.57), armR = node(body, 0.48, 1.57);
  const elbowL = node(armL, 0, -0.44), elbowR = node(armR, 0, -0.44);
  for (const [sh, el, side] of [[armL, elbowL, -1], [armR, elbowR, 1]] as [TransformNode, TransformNode, number][]) {
    const up = new Group(scene);
    up.sph(skin, 0.25 * thick, 0, 0, 0).cyl(skin, 0.44, 0.2 * thick, 0.16 * thick, 0, -0.22, 0);
    if (armored) up.sph(metal, 0.38, side * 0.03, 0.05, 0, 1, 0.72, 1.05);
    done(up, sh);
    const lo = new Group(scene);
    lo.cyl(skin, 0.42, 0.16 * thick, 0.12 * thick, 0, -0.2, 0).sph(skin, 0.16 * thick, 0, -0.45, 0);
    if (!ghost) lo.cyl(metal, 0.2, 0.18 * thick, 0.15 * thick, 0, -0.24, 0);
    if (side === 1 && look.weapon === 'sword') {
      lo.cyl(dark, 0.22, 0.05, 0.05, 0, -0.45, 0.02, Math.PI / 2).box(metal, 0.3, 0.07, 0.06, 0, -0.45, 0.14)
        .box(steel, 0.05, 0.15, 0.92, 0, -0.45, 0.62).cyl(steel, 0.26, 0, 0.15, 0, -0.45, 1.2, Math.PI / 2, 0, 0.34, 1, 4);
    } else if (side === 1 && look.weapon === 'club') {
      lo.cyl(metal, 1.7, 0.5, 0.16, 0, -0.45, 0.75, Math.PI / 2, 0, 1, 1, 8).sph(metal, 0.6, 0, -0.45, 1.5, 1, 0.9, 1);
    } else if (side === 1 && look.weapon === 'staff') {
      lo.cyl(dark, 2, 0.06, 0.07, 0, -0.45, 0.35, Math.PI / 2).sph(steel, 0.24, 0, -0.45, 1.4).cyl(metal, 0.12, 0.2, 0.08, 0, -0.45, 1.25, Math.PI / 2);
    } else if (side === -1 && look.weapon === 'bow') {
      lo.add(MeshBuilder.CreateTorus('bow', { diameter: 1.15, thickness: 0.05, tessellation: 16 }, scene), metal, 0, -0.45, 0.16, 0, 0, Math.PI / 2, 1, 1, 0.42);
    }
    if (side === -1 && look.shield) {
      lo.cyl(metal, 0.07, 0.76, 0.76, -0.13, -0.26, 0.05, 0, Math.PI / 2, 1, 1, 16)
        .add(MeshBuilder.CreateTorus('rim', { diameter: 0.76, thickness: 0.06, tessellation: 16 }, scene), cloth, -0.13, -0.26, 0.05, 0, 0, Math.PI / 2)
        .sph(steel, 0.22, -0.17, -0.26, 0.05, 0.6, 1, 1);
    }
    done(lo, el);
  }

  /* legs */
  const legL = node(body, -0.17, 0.93), legR = node(body, 0.17, 0.93);
  const kneeL = node(legL, 0, -0.46), kneeR = node(legR, 0, -0.46);
  if (!ghost) {
    for (const [hip, knee] of [[legL, kneeL], [legR, kneeR]] as [TransformNode, TransformNode][]) {
      done(new Group(scene).cyl(skin, 0.48, 0.26 * thick, 0.19 * thick, 0, -0.23, 0), hip);
      done(new Group(scene).cyl(skin, 0.44, 0.18 * thick, 0.13 * thick, 0, -0.22, 0).cyl(metal, 0.09, 0.17 * thick, 0.17 * thick, 0, -0.37, 0)
        .box(skin.scale(0.8), 0.15 * thick, 0.09, 0.3, 0, -0.44, 0.07), knee);
    }
  }
  return { root, body, armL, armR, legL, legR, elbowL, elbowR, kneeL, kneeR, meshes, ghost, shield: !!look.shield };
}

/** Procedural animation. atk is the attack phase 0..1, or -1 when not attacking. */
export function animateRig(r: Rig, t: number, moving: number, atk: number, dead = false) {
  if (r.glb) return animateModel(r, t, moving, atk, dead);
  const ph = t * 11, s = Math.sin(ph), c = Math.cos(ph);
  r.legL.rotation.x = -s * 0.75 * moving; r.legR.rotation.x = s * 0.75 * moving;
  r.kneeL.rotation.x = 0.06 + Math.max(0, c) * 1.15 * moving; r.kneeR.rotation.x = 0.06 + Math.max(0, -c) * 1.15 * moving;
  if (r.shield) { r.armL.rotation.x = -0.45; r.elbowL.rotation.x = -1.15; }
  else { r.armL.rotation.x = s * 0.6 * moving + (r.ghost ? -1.2 : 0); r.elbowL.rotation.x = -0.2 - 0.35 * moving; }
  if (atk >= 0) {
    // wind up over the shoulder, then cut down through the target
    if (atk < 0.3) { const k = atk / 0.3; r.armR.rotation.x = -0.3 - 2.4 * k; r.elbowR.rotation.x = -1.3 * k; }
    else { const k = 1 - Math.pow(1 - (atk - 0.3) / 0.7, 3); r.armR.rotation.x = -2.7 + 3.1 * k; r.elbowR.rotation.x = -1.3 + 1.2 * k; }
    r.body.rotation.y = (0.45 - atk) * 0.9;
  } else {
    r.armR.rotation.x = -s * 0.6 * moving + (r.ghost ? -1.2 : -0.1); r.elbowR.rotation.x = -0.3 - 0.35 * moving;
    r.body.rotation.y = 0;
  }
  r.body.rotation.x = moving * 0.14;
  r.body.position.y = r.ghost ? 0.35 + Math.sin(t * 3) * 0.12 : moving > 0.1 ? Math.abs(c) * 0.07 - 0.03 : Math.sin(t * 2) * 0.015;
}

/** Flat ring sector on the ground plane, centred on +Z. half = PI gives a full ring. */
export function makeArc(scene: Scene, inner: number, outer: number, half: number): Mesh {
  const seg = 28; const pos: number[] = []; const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = -half + (2 * half * i) / seg; const s = Math.sin(t), c = Math.cos(t);
    pos.push(s * inner, 0, c * inner, s * outer, 0, c * outer);
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const normals: number[] = []; VertexData.ComputeNormals(pos, idx, normals);
  const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = normals;
  const m = new Mesh('arc', scene); vd.applyToMesh(m); m.isPickable = false;
  return m;
}

/* ---------- downloaded character models (KayKit, CC0) ---------- */
export const MODEL_NAMES = ['Knight', 'Rogue', 'Mage', 'Barbarian', 'Rogue_Hooded', 'Skeleton_Warrior', 'Skeleton_Rogue', 'Skeleton_Mage', 'Skeleton_Minion'];
/** Weapons the skeleton models carry; they are separate files that hang from the hand bones. */
const WEAPON_NAMES = ['Skeleton_Blade', 'Skeleton_Axe', 'Skeleton_Crossbow', 'Skeleton_Staff', 'Skeleton_Shield_Large_A', 'Skeleton_Shield_Small_A'];
const HELD: Record<string, string> = { sword: 'Skeleton_Blade', club: 'Skeleton_Axe', bow: 'Skeleton_Crossbow', staff: 'Skeleton_Staff' };
const MODEL_SCALE = 0.95;
const containers = new Map<string, AssetContainer>();
const modelMats = new Map<string, StandardMaterial>();
const BODY_PART = /_(ArmLeft|ArmRight|Body|Head|Head_Hooded|LegLeft|LegRight|Eyes|Jaw|Skull|Cloak)$/;

interface Glb { groups: Map<string, AnimationGroup>; skeletons: Skeleton[]; cur: string; attack: string; node: TransformNode; busy: boolean; }

/* ---------- scenery pieces (KayKit Dungeon Remastered): walls, pillars, barrels, crates ---------- */
export const PROP_NAMES = ['wall', 'wall_cracked', 'wall_broken', 'wall_half', 'wall_endcap', 'wall_arched', 'wall_gated', 'wall_window_open', 'pillar', 'pillar_decorated', 'column',
  'torch_mounted', 'barrel_large', 'barrel_small_stack', 'box_large', 'box_stacked', 'crates_stacked', 'keg', 'rubble_large', 'rubble_half', 'banner_patternA_red', 'banner_shield_yellow',
  'sword_shield_gold', 'coin_stack_large', 'table_medium_broken', 'chest_gold', 'floor_tile_large', 'floor_tile_large_rocks', 'floor_dirt_large'];
const props = new Map<string, Mesh>();
/** One piece of scenery to make instances of, or undefined if it did not load (the world then falls back to plain blocks). */
export const prop = (name: string) => props.get(name);
/** Loads the scenery pieces. Each becomes a single hidden mesh; all of them share one material and one small texture. */
export const NATURE = {
  trees: ['Tree_1_A', 'Tree_1_B', 'Tree_2_A', 'Tree_2_B', 'Tree_2_C', 'Tree_3_A', 'Tree_3_B', 'Tree_4_A', 'Tree_4_B'],
  bare: ['Tree_Bare_1_B', 'Tree_Bare_2_B'],
  bushes: ['Bush_2_B', 'Bush_2_C', 'Bush_3_B', 'Bush_4_B', 'Bush_4_C'],
  rocks: ['Rock_1_E', 'Rock_1_G', 'Rock_1_H', 'Rock_2_C', 'Rock_2_D'],
};
export const MEDIEVAL = ['building_castle_yellow', 'building_tower_A_yellow', 'building_tower_B_yellow', 'building_home_A_yellow', 'building_home_B_yellow', 'building_market_yellow',
  'building_barracks_yellow', 'building_tavern_yellow', 'building_blacksmith_yellow', 'building_well_yellow', 'flag_yellow', 'wall_straight', 'wall_straight_gate', 'wall_corner_A_outside', 'fence_stone_straight'];
async function loadSet(scene: Scene, names: string[], file: (n: string) => string, mat: StandardMaterial) {
  await Promise.all(names.map(async (name) => {
    try {
      const c = await LoadAssetContainerAsync(file(name), scene);
      c.addAllToScene();
      const parts = c.meshes.filter((m) => m.getTotalVertices() > 0) as Mesh[];
      for (const m of parts) m.computeWorldMatrix(true);
      const one = Mesh.MergeMeshes(parts, true, true, undefined, false, false)!;
      // merging bakes in the mirrored glTF root, which reverses the triangle winding
      one.flipFaces(false); one.refreshBoundingInfo();
      one.name = `prop_${name}`; one.material = mat; one.isPickable = false; one.receiveShadows = true; one.setEnabled(false);
      for (const mt of c.materials) mt.dispose(true, true);
      for (const n of [...c.meshes, ...c.transformNodes]) if (n !== one && !n.isDisposed()) n.dispose();
      props.set(name, one);
    } catch (e) { console.warn(`Scenery piece ${name} did not load; plain shapes stand in for it`, e); }
  }));
}
/** Loads the scenery: dungeon pieces (KayKit Dungeon Remastered), trees, bushes and rocks (KayKit Forest Nature) and buildings (KayKit Medieval Hexagon). */
export async function preloadProps(scene: Scene) {
  const mk = (name: string, tex: string, lift: Color3) => {
    const m = new StandardMaterial(name, scene); m.diffuseTexture = new Texture(tex, scene, false, false);
    m.diffuseColor = lift; m.specularColor = new Color3(0.06, 0.06, 0.06); m.maxSimultaneousLights = 8; return m;
  };
  // both palettes are dark for this night lighting, so they are lifted
  await Promise.all([
    loadSet(scene, PROP_NAMES, (n) => `./assets/props/${n}.glb`, mk('prop', './assets/props/dungeon_texture.png', new Color3(2.2, 2.2, 2.3))),
    loadSet(scene, Object.values(NATURE).flat(), (n) => `./assets/nature/${n}_Color1.gltf`, mk('nature', './assets/nature/forest_texture.png', new Color3(0.82, 0.95, 0.8))),
    loadSet(scene, MEDIEVAL, (n) => `./assets/medieval/${n}.gltf`, mk('medieval', './assets/medieval/hexagons_medieval.png', new Color3(1.25, 1.2, 1.1))),
  ]);
  return props.size;
}

/** Loads the character models. Any that fail are simply left out, and the built-in figures are used instead. */
export async function preloadModels(scene: Scene, onProgress: (done: number, total: number) => void) {
  let done = 0;
  await Promise.all(MODEL_NAMES.map(async (name) => {
    try {
      const c = await LoadAssetContainerAsync(`./assets/models/${name}.glb`, scene);
      for (const g of c.animationGroups) g.stop();
      containers.set(name, c);
    } catch (e) { console.warn(`Model ${name} did not load; using the built-in figure`, e); }
    onProgress(++done, MODEL_NAMES.length);
  }).concat(WEAPON_NAMES.map(async (name) => {
    try { containers.set(name, await LoadAssetContainerAsync(`./assets/weapons/${name}.gltf`, scene)); }
    catch (e) { console.warn(`Weapon ${name} did not load; the enemy goes without it`, e); }
  })));
  return containers.size;
}

/** The models ship with glTF PBR materials; without an environment map those render flat, so each is re-lit as a standard material. */
function modelMat(scene: Scene, src: PBRMaterial | null, tint: Color3, ghost: boolean): StandardMaterial {
  const glow = !!src && /glow/i.test(src.name);
  const key = `${src?.uniqueId}|${tint.toHexString()}|${ghost}`; let m = modelMats.get(key);
  if (!m) {
    m = new StandardMaterial('model', scene); m.diffuseTexture = src?.albedoTexture ?? null; m.diffuseColor = tint.scale(1.7); // the night lighting is dim; lift the figures out of it
    m.specularColor = new Color3(0.12, 0.12, 0.12); m.specularPower = 24; m.maxSimultaneousLights = 8; m.backFaceCulling = src?.backFaceCulling ?? true;
    if (glow) { m.emissiveColor = new Color3(1.4, 0.9, 0.3); m.disableLighting = true; }
    if (ghost) { m.alpha = 0.62; m.emissiveColor = tint.scale(0.45); }
    modelMats.set(key, m);
  }
  return m;
}

function buildModel(scene: Scene, look: Look): Rig {
  const root = new TransformNode('rig', scene);
  const inst = containers.get(look.model!)!.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true });
  const node = new TransformNode('model', scene); node.parent = root; node.scaling.setAll(MODEL_SCALE);
  for (const n of inst.rootNodes) { n.parent = node; n.setEnabled(true); }
  const base = look.tint ?? (() => {
    const c = look.ghost ? look.skin : look.torso ?? look.skin; const mx = Math.max(c.r, c.g, c.b, 0.01);
    return Color3.Lerp(new Color3(1, 1, 1), c.scale(1 / mx), look.ghost ? 0.9 : 0.7);
  })();
  const show = look.show ?? []; const meshes: Mesh[] = [];
  for (const m of node.getChildMeshes(false) as Mesh[]) {
    if (!m.getTotalVertices()) continue; // the file's own root node
    m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
    if (!BODY_PART.test(m.name) && !show.includes('*') && !show.includes(m.name)) { m.setEnabled(false); continue; }
    m.material = modelMat(scene, m.material as PBRMaterial | null, base, !!look.ghost); meshes.push(m);
  }
  if (look.model!.startsWith('Skeleton_')) {
    const hold = (hand: string, weapon: string | undefined) => {
      const src = weapon ? containers.get(weapon)?.meshes.find((m) => m.getTotalVertices() > 0) as Mesh | undefined : undefined;
      const slot = node.getChildTransformNodes(false).find((n) => n.name === hand);
      if (!src || !slot) return;
      const w = src.clone('held', slot)!; w.isPickable = false; w.alwaysSelectAsActiveMesh = true; w.setEnabled(true);
      w.material = modelMat(scene, src.material as PBRMaterial | null, base, !!look.ghost); meshes.push(w);
    };
    hold('handslot.r', HELD[look.weapon ?? '']);
    if (look.shield) hold('handslot.l', look.helm ? 'Skeleton_Shield_Large_A' : 'Skeleton_Shield_Small_A');
  }
  const groups = new Map<string, AnimationGroup>();
  for (const g of inst.animationGroups) { g.stop(); g.enableBlending = true; g.blendingSpeed = 0.14; groups.set(g.name, g); }
  const attack = look.weapon === 'sword' ? '1H_Melee_Attack_Slice_Diagonal' : look.weapon === 'club' ? '2H_Melee_Attack_Chop'
    : look.weapon === 'bow' ? '2H_Ranged_Shoot' : look.weapon === 'staff' ? 'Spellcast_Shoot' : 'Unarmed_Melee_Attack_Punch_A';
  const rig: Rig = {
    root, body: node, armL: node, armR: node, legL: node, legR: node, elbowL: node, elbowR: node, kneeL: node, kneeR: node,
    meshes, ghost: !!look.ghost, shield: !!look.shield, glb: { groups, skeletons: inst.skeletons, cur: '', attack, node, busy: false },
  };
  animateModel(rig, 0, 0, -1, false);
  return rig;
}

function play(g: Glb, name: string, loop: boolean, speed = 1) {
  if (g.cur === name) return;
  const next = g.groups.get(name); if (!next) return;
  g.groups.get(g.cur)?.stop();
  next.start(loop, speed); g.cur = name; g.busy = !loop;
  if (!loop) next.onAnimationGroupEndObservable.addOnce(() => { if (g.cur === name) g.busy = false; });
}

function animateModel(r: Rig, t: number, moving: number, atk: number, dead: boolean) {
  const g = r.glb!;
  if (r.ghost) g.node.position.y = 0.3 + Math.sin(t * 3) * 0.12;
  if (dead) { if (g.cur !== 'Death_A') play(g, 'Death_A', false, 1.2); return; }
  if (g.cur === 'Death_A') { g.cur = ''; g.busy = false; }
  if (atk >= 0) {
    if (g.cur !== g.attack || !g.busy) { g.cur = ''; play(g, g.attack, false, 1.9); }
    return;
  }
  if (g.busy && g.cur === g.attack) return; // let the swing finish
  if (moving > 0.1) play(g, 'Running_A', true, 1.15); else play(g, 'Idle', true);
}

/** Frees a figure, including the cloned skeleton and animations of a downloaded model. */
export function disposeRig(r: Rig) {
  if (r.glb) { for (const g of r.glb.groups.values()) g.dispose(); for (const s of r.glb.skeletons) s.dispose(); }
  r.root.dispose(false, false);
}
