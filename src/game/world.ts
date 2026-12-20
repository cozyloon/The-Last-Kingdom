import {
  Color3, Color4, DirectionalLight, DynamicTexture, HemisphericLight, Material, Matrix, Mesh, MeshBuilder, ParticleSystem, PointLight,
  Quaternion, Scene, ShadowGenerator, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData,
} from '@babylonjs/core';
import { NATURE, prop } from './models';
import { makeWater } from './shaders';
import { BRIDGE_Z, roadX } from './road';
import { BOUND, ELITE_POS, HORSE_POS, LANDMARK, RegionDef, SPAWN, STABLE_POS, VAULT_POS, VENDOR_POS, WAY_POS, ZMIN, rand, DESERT, JUNGLE, inZone, REGIONS } from './data';

export interface Collider { x: number; z: number; r: number; }
export interface MapShape { k: 'rect' | 'circle'; x: number; z: number; w: number; h: number; c: string; }
export interface World {
  colliders: Collider[]; shadow: ShadowGenerator | null; sun: DirectionalLight; hemi: HemisphericLight; lights: PointLight[]; shapes: MapShape[];
  /** Shows only the stretch of the map around z, so the far end of the road costs nothing while nobody is there. */
  focus(z: number): void;
  /** Hides the tree tops that stand between the camera and the hero at (x, z). */
  reveal(x: number, z: number): void;
  /** Puts out the fire particles (slow phones). */
  calm(): void;
  dispose(): void;
}

type Ctx = CanvasRenderingContext2D;
function speckle(g: Ctx, s: number, n: number, colors: string[], min: number, max: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length]; g.globalAlpha = rand(0.08, 0.35);
    const w = rand(min, max);
    g.beginPath(); g.ellipse(rand(0, s), rand(0, s), w, w * rand(0.4, 1), rand(0, 3), 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

/** Soft round sprite used by every particle system. */
export function makeFlare(scene: Scene): Texture {
  const t = new DynamicTexture('flare', 64, scene, true); const g = t.getContext() as unknown as Ctx;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); t.update(); t.hasAlpha = true;
  return t;
}

export function buildWorld(scene: Scene, lowSpec: boolean, region: RegionDef, flare: Texture): World {
  const hooks: (() => void)[] = [];
  const m0 = scene.meshes.length, l0 = scene.lights.length, p0 = scene.particleSystems.length;
  const colliders: Collider[] = []; const casters: Mesh[] = []; const lights: PointLight[] = []; const shapes: MapShape[] = [];
  const texs: Texture[] = []; const mats: StandardMaterial[] = [];
  const zones: Collider[] = []; const rects: number[][] = [];

  /* ---- atmosphere ---- */
  const sky = Color3.FromArray(region.sky);
  scene.clearColor = new Color4(sky.r, sky.g, sky.b, 1);
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor = sky; scene.fogDensity = region.fog;
  const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
  hemi.intensity = region.hemiI; hemi.diffuse = Color3.FromArray(region.hemi); hemi.groundColor = new Color3(0.3, 0.26, 0.22); hemi.specular = Color3.Black();
  const sun = new DirectionalLight('sun', new Vector3(-0.7, -0.72, 0.42).normalize(), scene);
  sun.intensity = region.sunI; sun.diffuse = Color3.FromArray(region.sun); sun.specular = Color3.FromArray(region.sun).scale(0.8);
  let shadow: ShadowGenerator | null = null;
  if (!lowSpec) {
    shadow = new ShadowGenerator(2048, sun);
    shadow.usePercentageCloserFiltering = true; shadow.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    shadow.bias = 0.002; shadow.normalBias = 0.02; shadow.darkness = 0.12;
    sun.autoUpdateExtends = false; sun.orthoLeft = -38; sun.orthoRight = 38; sun.orthoTop = 38; sun.orthoBottom = -38;
    sun.shadowMinZ = 1; sun.shadowMaxZ = 160;
  }

  /* ---- procedural textures, each with a normal map derived from its own brightness ---- */
  const canvasTex = (size: number, draw: (g: Ctx, s: number) => void, u = 1, v = u, bump = 0): DynamicTexture => {
    const t = new DynamicTexture('tex', size, scene, true); const g = t.getContext() as unknown as Ctx;
    draw(g, size); t.update(); t.uScale = u; t.vScale = v; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 4;
    texs.push(t);
    if (bump > 0 && !lowSpec) {
      const src = g.getImageData(0, 0, size, size).data; const n = new DynamicTexture('nrm', size, scene, true);
      const ng = n.getContext() as unknown as Ctx; const out = ng.createImageData(size, size); const o = out.data;
      const h = (x: number, y: number) => { const i = (((y + size) % size) * size + ((x + size) % size)) * 4; return (src[i] + src[i + 1] + src[i + 2]) / 765; };
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const dx = (h(x + 1, y) - h(x - 1, y)) * bump, dy = (h(x, y + 1) - h(x, y - 1)) * bump; const l = 1 / Math.hypot(dx, dy, 1); const i = (y * size + x) * 4;
        o[i] = (-dx * l * 0.5 + 0.5) * 255; o[i + 1] = (-dy * l * 0.5 + 0.5) * 255; o[i + 2] = (l * 0.5 + 0.5) * 255; o[i + 3] = 255;
      }
      ng.putImageData(out, 0, 0); n.update(); n.uScale = u; n.vScale = v; n.wrapU = n.wrapV = Texture.WRAP_ADDRESSMODE; n.anisotropicFilteringLevel = 4;
      texs.push(n); (t as any).nrm = n;
    }
    return t;
  };
  const texMat = (tex: Texture, tint = new Color3(1, 1, 1), spec = 0.1) => {
    const m = new StandardMaterial('w_tex', scene); m.diffuseTexture = tex; m.diffuseColor = tint;
    if ((tex as any).nrm) m.bumpTexture = (tex as any).nrm;
    m.specularColor = new Color3(spec, spec, spec); m.specularPower = 24; m.maxSimultaneousLights = lowSpec ? 4 : 8; mats.push(m); return m;
  };
  const cmCache = new Map<string, StandardMaterial>();
  const cm = (r: number, g: number, b: number, emissive = 0, alpha = 1, spec = 0) => {
    const key = [r, g, b, emissive, alpha, spec].join(); let m = cmCache.get(key);
    if (!m) {
      m = new StandardMaterial('w_col', scene); m.diffuseColor = new Color3(r, g, b); m.specularColor = new Color3(spec, spec, spec);
      if (emissive) m.emissiveColor = new Color3(r, g, b).scale(emissive); if (alpha < 1) m.alpha = alpha;
      m.maxSimultaneousLights = lowSpec ? 4 : 8; cmCache.set(key, m); mats.push(m);
    }
    return m;
  };
  const G = region.grass;
  const grassTex = canvasTex(1024, (g, s) => {
    g.fillStyle = G[0]; g.fillRect(0, 0, s, s);
    speckle(g, s, 2600, G.slice(1), 4, 26); speckle(g, s, 5000, [G[5], '#161a10'], 1, 3);
  }, 12, 24, 2.5);
  const stoneTex = canvasTex(512, (g, s) => {
    g.fillStyle = '#8a8274'; g.fillRect(0, 0, s, s);
    speckle(g, s, 900, ['#6f695e', '#a39a88', '#5c574e', '#7d8469'], 3, 22); speckle(g, s, 2500, ['#3f3b35', '#b8b09e'], 1, 2);
    g.strokeStyle = 'rgba(40,36,30,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) { g.beginPath(); let x = rand(0, s), y = rand(0, s); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += rand(-40, 40); y += rand(-40, 40); g.lineTo(x, y); } g.stroke(); }
  }, 2, 2, 3);
  const pave = (u: number, v: number) => canvasTex(512, (g, s) => {
    const n = 4, w = s / n;
    for (let i = -1; i <= n; i++) for (let j = 0; j < n; j++) {
      const c = 95 + Math.floor(rand(0, 40)); g.fillStyle = `rgb(${c},${c - 6},${c - 18})`; g.fillRect(i * w + (j % 2) * w * 0.5, j * w, w, w);
    }
    speckle(g, s, 700, ['#55504a', '#bdb5a0', '#4f5a3c'], 2, 14);
    g.strokeStyle = 'rgba(20,18,15,0.85)'; g.lineWidth = 6;
    for (let j = 0; j <= n; j++) { g.beginPath(); g.moveTo(0, j * w); g.lineTo(s, j * w); g.stroke(); }
    for (let j = 0; j < n; j++) for (let i = 0; i <= n; i++) { const x = i * w + (j % 2) * w * 0.5; g.beginPath(); g.moveTo(x, j * w); g.lineTo(x, (j + 1) * w); g.stroke(); }
  }, u, v, 4);
  const brickTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#6e4a36'; g.fillRect(0, 0, s, s); speckle(g, s, 300, ['#8a5b40', '#4f3528', '#5d6a44'], 3, 16);
    g.strokeStyle = 'rgba(25,18,14,0.9)'; g.lineWidth = 4;
    for (let j = 0; j <= 8; j++) {
      g.beginPath(); g.moveTo(0, j * 32); g.lineTo(s, j * 32); g.stroke();
      for (let i = 0; i <= 4; i++) { const x = i * 64 + (j % 2) * 32; g.beginPath(); g.moveTo(x, j * 32); g.lineTo(x, j * 32 + 32); g.stroke(); }
    }
  }, 1, 1, 4);
  const woodTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#5a3d26'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) { g.strokeStyle = i % 2 ? 'rgba(30,18,10,0.5)' : 'rgba(120,85,50,0.4)'; g.lineWidth = rand(1, 4); const x = rand(0, s); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + rand(-8, 8), s); g.stroke(); }
  }, 1, 1, 3);

  const grassM = texMat(grassTex, new Color3(1, 1, 1), 0);
  const stoneM = texMat(stoneTex), whiteM = texMat(stoneTex, new Color3(1.5, 1.45, 1.35)), darkM = texMat(stoneTex, new Color3(0.6, 0.6, 0.62));
  const brickM = texMat(brickTex), woodM = texMat(woodTex, new Color3(1, 1, 1), 0.05);

  /* ---- builder helpers ---- */
  const fix = (m: Mesh, cast = true, receive = false) => { m.isPickable = false; m.receiveShadows = receive; if (cast) casters.push(m); m.freezeWorldMatrix(); return m; };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: StandardMaterial, ry = 0, cast = true) => {
    const b = MeshBuilder.CreateBox('box', { width: w, height: h, depth: d }, scene); b.position.set(x, y, z); b.rotation.y = ry; b.material = m; return fix(b, cast, true);
  };
  const cyl = (h: number, dTop: number, dBot: number, x: number, y: number, z: number, m: StandardMaterial, tess = 16, cast = true) => {
    const c = MeshBuilder.CreateCylinder('cyl', { height: h, diameterTop: dTop, diameterBottom: dBot, tessellation: tess }, scene); c.position.set(x, y, z); c.material = m; return fix(c, cast, true);
  };
  const flat = (w: number, d: number, x: number, z: number, m: Material, y = 0.03) => {
    const g = MeshBuilder.CreateGround('flat', { width: w, height: d }, scene); g.position.set(x, y, z); g.material = m; return fix(g, false, true);
  };
  const disc = (r: number, x: number, z: number, m: Material, y = 0.025) => {
    const d = MeshBuilder.CreateDisc('disc', { radius: r, tessellation: 40 }, scene); d.rotation.x = Math.PI / 2; d.position.set(x, y, z); d.material = m; return fix(d, false, true);
  };
  /** Stands one scenery piece in the world (nothing if the pieces did not load). */
  const put = (name: string, x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx, cast = true) => {
    const base = prop(name); if (!base) return null;
    const i = inst(base, cast); i.position.set(x, y, z); i.rotation.y = ry; i.scaling.set(sx, sy, sz); i.freezeWorldMatrix(); return i;
  };
  const WALLS = ['wall', 'wall', 'wall_cracked', 'wall', 'wall_broken', 'wall_cracked'];
  const wall = (x: number, z: number, len: number, rot: number, h: number, m = brickM, thick = 0.9) => {
    if (prop('wall') && m !== woodM && m.diffuseTexture) { // masonry: built from wall pieces, each four wide and four high
      const cols = Math.max(1, Math.round(len / 4)), rows = Math.max(1, Math.round(h / 4.4)), w = len / cols, rh = h / rows, low = h < 2.6;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const d = -len / 2 + (i + 0.5) * w, top = j === rows - 1;
        put(top && (low || Math.random() < 0.3) ? WALLS[2 + Math.floor(Math.random() * 4)] : 'wall', x + Math.cos(rot) * d, j * rh, z - Math.sin(rot) * d, rot, w / 4, rh / 4, Math.max(0.8, thick));
      }
    } else box(len, h, thick, x, h / 2, z, m, rot);
    const n = Math.ceil(len / 1.2), r = Math.max(0.75, thick * 0.6);
    for (let i = 0; i < n; i++) { const d = -len / 2 + (i + 0.5) * (len / n); colliders.push({ x: x + Math.cos(rot) * d, z: z - Math.sin(rot) * d, r }); }
  };
  const inst = (base: Mesh, cast: boolean) => { const i = base.createInstance('i'); i.isPickable = false; if (cast) casters.push(i as unknown as Mesh); return i; };
  const proto = (m: Mesh, material: StandardMaterial) => { m.material = material; m.isPickable = false; m.setEnabled(false); return m; };

  const pillarBase = proto(MeshBuilder.CreateBox('pillar', { width: 0.55, height: 1, depth: 0.55 }, scene), darkM);
  const pillar = (x: number, z: number, h: number, lean = 0) => {
    const stone = prop(h > 3.2 && Math.random() < 0.25 ? 'pillar_decorated' : 'pillar');
    if (stone) { const p = inst(stone, true); p.position.set(x, 0, z); p.scaling.set(0.5, h / 4, 0.5); p.rotation.z = lean; p.rotation.y = Math.floor(rand(0, 4)) * Math.PI / 2 + rand(-0.08, 0.08); p.freezeWorldMatrix(); }
    else { const p = inst(pillarBase, true); p.position.set(x, h / 2, z); p.scaling.y = h; p.rotation.z = lean; p.rotation.y = rand(-0.1, 0.1); p.freezeWorldMatrix(); }
    colliders.push({ x, z, r: 0.5 });
  };
  const rockBase = proto(MeshBuilder.CreateIcoSphere('rock', { radius: 1, subdivisions: 2, flat: true }, scene), darkM);
  const pick = (names: string[]) => prop(names[Math.floor(Math.random() * names.length)]);
  const rock = (x: number, z: number, r: number, tall = 0.7) => {
    const stone = pick(NATURE.rocks);
    if (stone) {
      const e = stone.getBoundingInfo().boundingBox.extendSize, f = (r * 1.05) / Math.max(e.x, e.z), k = inst(stone, true);
      k.position.set(x, -0.05, z); k.scaling.set(f, f * (tall / 0.7) * rand(0.75, 1), f); k.rotation.y = rand(0, 6); k.freezeWorldMatrix();
      colliders.push({ x, z, r: r * 0.92 }); return;
    }
    const k = inst(rockBase, true); k.position.set(x, r * tall * 0.4, z); k.scaling.set(r, r * tall, r * rand(0.8, 1.15)); k.rotation.y = rand(0, 6); k.freezeWorldMatrix();
    colliders.push({ x, z, r: r * 0.92 });
  };
  const trunkBase = proto(MeshBuilder.CreateCylinder('trunk', { height: 1, diameterTop: 0.5, diameterBottom: 0.85, tessellation: 7 }, scene), cm(0.22, 0.16, 0.11));
  const L = region.leaf;
  const leafBases = L.map((c) => proto(MeshBuilder.CreateIcoSphere('leaf', { radius: 1, subdivisions: 2, flat: true }, scene), cm(c[0], c[1], c[2])));
  const frondBase = (() => { const f = MeshBuilder.CreateBox('frond', { width: 0.55, height: 0.05, depth: 3.2 }, scene); f.position.z = 1.6; f.bakeCurrentTransformIntoVertices(); return proto(f, cm(L[0][0], L[0][1] * 1.2, L[0][2])); })();
  const canopy: { m: { isVisible: boolean }; x: number; y: number; z: number; r: number; off: boolean }[] = [];
  const tree = (x: number, z: number, s: number, collide: boolean) => {
    if (region.palms) {
      const h = rand(5.5, 8) * s; const t = inst(trunkBase, collide); t.position.set(x, h / 2, z); t.scaling.set(0.45, h, 0.45); t.rotation.z = rand(-0.08, 0.08); t.freezeWorldMatrix();
      if (collide) colliders.push({ x, z, r: 0.4 });
      for (let i = 0; i < 7; i++) { const f = inst(frondBase, collide); f.position.set(x, h, z); f.rotation.y = i * 0.9 + rand(0, 0.3); f.rotation.x = rand(0.25, 0.6); f.scaling.setAll(s); f.freezeWorldMatrix(); if (collide) canopy.push({ m: f, x, y: h, z, r: 2.6 * s, off: false }); }
      return;
    }
    const model = pick(Math.random() < 0.1 ? NATURE.bare : NATURE.trees);
    if (model) { // a whole tree in one piece
      const e = model.getBoundingInfo().boundingBox.extendSize, f = s * rand(1.0, 1.3) * Math.min(1.25, 5.2 / (e.y * 2) + 0.35), t = inst(model, collide);
      t.position.set(x, 0, z); t.scaling.setAll(f); t.rotation.y = rand(0, 6); t.freezeWorldMatrix();
      if (collide) { colliders.push({ x, z, r: 0.6 * s }); canopy.push({ m: t, x, y: e.y * 1.3 * f, z, r: Math.max(e.x, e.z) * f, off: false }); }
      return;
    }
    const h = rand(3, 4.6) * s; const t = inst(trunkBase, collide); t.position.set(x, h / 2, z); t.scaling.set(s, h, s); t.freezeWorldMatrix();
    if (collide) colliders.push({ x, z, r: 0.7 * s });
    for (let i = 0; i < 4; i++) {
      const l = inst(leafBases[i % leafBases.length], collide); const r = rand(1.4, 2.3) * s;
      l.position.set(x + rand(-1.2, 1.2) * s, h + rand(-0.2, 1.5) * s, z + rand(-1.2, 1.2) * s); l.scaling.set(r, r * rand(0.6, 0.85), r); l.rotation.y = rand(0, 6); l.freezeWorldMatrix();
      if (collide) canopy.push({ m: l, x: l.position.x, y: l.position.y, z: l.position.z, r, off: false });
    }
  };
  const fireM = cm(1, 0.55, 0.15, 2);
  const brazier = (x: number, z: number, light: boolean) => {
    cyl(1.3, 0.35, 0.7, x, 0.65, z, darkM, 8); cyl(0.35, 1.1, 0.4, x, 1.45, z, cm(0.25, 0.18, 0.1, 0, 1, 0.5), 10);
    const e = MeshBuilder.CreateSphere('ember', { diameter: 0.7, segments: 6 }, scene); e.position.set(x, 1.62, z); e.scaling.y = 0.5; e.material = fireM; fix(e, false);
    colliders.push({ x, z, r: 0.6 });
    const ps = new ParticleSystem('fire', lowSpec ? 18 : 50, scene);
    ps.particleTexture = flare; ps.emitter = new Vector3(x, 1.7, z);
    ps.minEmitBox = new Vector3(-0.25, 0, -0.25); ps.maxEmitBox = new Vector3(0.25, 0, 0.25);
    ps.color1 = new Color4(1, 0.7, 0.2, 1); ps.color2 = new Color4(1, 0.3, 0.05, 1); ps.colorDead = new Color4(0.3, 0.05, 0, 0);
    ps.minSize = 0.35; ps.maxSize = 0.9; ps.minLifeTime = 0.3; ps.maxLifeTime = 0.9; ps.emitRate = lowSpec ? 16 : 45;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD; ps.gravity = new Vector3(0, 2.5, 0);
    ps.direction1 = new Vector3(-0.3, 1.2, -0.3); ps.direction2 = new Vector3(0.3, 2.2, 0.3); ps.minEmitPower = 0.5; ps.maxEmitPower = 1.2; ps.updateSpeed = 0.016; ps.start();
    if (light && !lowSpec) {
      const pl = new PointLight('pl', new Vector3(x, 2.6, z), scene);
      pl.diffuse = new Color3(1, 0.55, 0.2); pl.specular = new Color3(1, 0.6, 0.3); pl.intensity = 1.7; pl.range = 20; lights.push(pl);
    }
  };
  const waterMat = (r: number, g: number, b: number) => makeWater(scene, new Color3(r, g, b), sun.direction, sun.diffuse); // rippling, lit water (see shaders.ts)
  const pond = (x: number, z: number, w: number, d: number, rim = stoneM, col = [0.05, 0.16, 0.2]) => {
    flat(w, d, x, z, waterMat(col[0], col[1], col[2]), 0.12);
    box(w + 2, 0.5, 1, x, 0.25, z + d / 2 + 0.5, rim); box(w + 2, 0.5, 1, x, 0.25, z - d / 2 - 0.5, rim);
    box(1, 0.5, d, x + w / 2 + 0.5, 0.25, z, rim); box(1, 0.5, d, x - w / 2 - 0.5, 0.25, z, rim);
    const r = Math.min(w, d) / 2 + 0.6, n = Math.max(1, Math.round(Math.max(w, d) / r));
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (Math.max(w, d) - Math.min(w, d)); colliders.push(w >= d ? { x: x + t, z, r } : { x, z: z + t, r }); }
    rects.push([x - w / 2 - 2, x + w / 2 + 2, z - d / 2 - 2, z + d / 2 + 2]);
    shapes.push({ k: 'rect', x, z, w, h: d, c: 'rgba(40,110,140,0.8)' });
  };
  /** Open water along the eastern edge, behind a stone embankment. */
  const shore = (col: number[]) => {
    flat(90, 520, 86, -120, waterMat(col[0], col[1], col[2]), 0.1); box(2.4, 1.1, 368, 40.5, 0.55, -122, stoneM);
    for (let z = ZMIN - 4; z <= BOUND + 4; z += 1.6) colliders.push({ x: 40.5, z, r: 1.3 });
    rects.push([38, 200, -500, 200]); shapes.push({ k: 'rect', x: 51, z: -122, w: 20, h: 368, c: 'rgba(40,110,140,0.8)' });
  };
  /** The middle of this chapter's road at z (each chapter's road winds its own way: see road.ts). */
  const chapter = Math.max(0, REGIONS.indexOf(region)), cx = (z: number) => roadX(chapter, z);
  const free = (x: number, z: number, pad: number) =>
    !(Math.abs(x - cx(z)) < 6.5 && z < 22) && Math.hypot(x, z - 8) > 14.5 && zones.every((c) => Math.hypot(c.x - x, c.z - z) > c.r) &&
    rects.every((r) => x < r[0] || x > r[1] || z < r[2] || z > r[3]) && colliders.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + pad);

  /* ---- shared skeleton: ground, processional road, arena, gate ---- */
  const ground = MeshBuilder.CreateGround('ground', { width: 260, height: 520, subdivisions: 2 }, scene); ground.position.z = -120; ground.material = grassM; fix(ground, false, true);
  flat(8, 68, 0, -14, texMat(pave(2, 17), new Color3(1, 1, 1), 0.2));
  disc(13, 0, 8, texMat(pave(6, 6), new Color3(1, 1, 1), 0.2));
  shapes.push({ k: 'rect', x: 0, z: -14, w: 8, h: 68, c: 'rgba(160,150,125,0.5)' }, { k: 'circle', x: 0, z: 8, w: 13, h: 0, c: 'rgba(160,150,125,0.4)' });
  const gateM = region.id === 'galle' ? whiteM : brickM;
  wall(-9, -47, 9, 0, 2.6, gateM); wall(9, -47, 9, 0, 2.2, gateM); wall(-22, -47, 12, 0, 1.4, gateM); wall(23, -47, 13, 0, 1.8, gateM);
  for (const s of [-1, 1]) { box(1.4, 4.4, 1.4, s * 4.9, 2.2, -47, stoneM); colliders.push({ x: s * 4.9, z: -47, r: 1 }); }
  brazier(-5.4, -40, true); brazier(5.4, -40, false); brazier(-5.4, -22, false); brazier(5.4, -22, true);
  brazier(-9, 0, false); brazier(9, 0, false); brazier(-7.5, 17.5, true); brazier(7.5, 17.5, true);

  const lx = LANDMARK.x, lz = LANDMARK.z, ex = ELITE_POS.x, ez = ELITE_POS.z;
  const ruins = () => ([[16, -10, 8, 1.2, 1.9], [34, 12, 10, 0.3, 2.3], [-20, 24, 9, -0.5, 1.7], [-42, 2, 11, 1.5, 2.1], [10, 26, 6, 0.9, 1.3], [-8, -30, 6, 0.2, 1.2]] as number[][])
    .forEach(([x, z, l, r, h]) => { if (free(x, z, 2)) wall(x, z, l, r, h); });

  /* ---- chapter landmarks ---- */
  if (region.id === 'anuradhapura') {
    ([[15, 0.9, 0.45], [13.6, 0.9, 1.35], [12.3, 0.9, 2.25]] as number[][]).forEach(([r, h, y]) => cyl(h, r * 2, r * 2, lx, y, lz, stoneM, 56));
    const dome = MeshBuilder.CreateSphere('dome', { diameter: 22.5, slice: 0.5, segments: 28 }, scene); dome.position.set(lx, 2.7, lz); dome.material = whiteM; fix(dome);
    box(5.2, 3, 5.2, lx, 15.25, lz, whiteM); cyl(9.5, 0.35, 3.6, lx, 21.5, lz, whiteM, 20);
    const pin = MeshBuilder.CreateSphere('pin', { diameter: 1.1, segments: 10 }, scene); pin.position.set(lx, 26.65, lz); pin.material = cm(1, 0.78, 0.3, 1.2); fix(pin, false);
    colliders.push({ x: lx, z: lz, r: 15.5 }); zones.push({ x: lx, z: lz, r: 22 }); shapes.push({ k: 'circle', x: lx, z: lz, w: 15, h: 0, c: 'rgba(230,225,205,0.85)' });
    box(7, 4.6, 2, lx, 2.3, lz - 14.6, brickM);
    for (let i = 0; i < 3; i++) box(5 - i * 0.4, 0.3, 0.7, lx, 0.15 + i * 0.3, lz - 16.6 + i * 0.7, stoneM, 0, false);
    const moonTex = canvasTex(512, (g, s) => {
      const bands = ['#8f887a', '#6d675c', '#a0988a', '#746e62', '#958d7e', '#5f5a51', '#a8a090'];
      bands.forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(s / 2, s / 2, (s / 2) * (1 - i / bands.length), 0, 7); g.fill(); });
      g.strokeStyle = 'rgba(30,26,22,0.7)'; g.lineWidth = 3;
      for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * s * 0.3, s / 2 + Math.sin(a) * s * 0.3); g.lineTo(s / 2 + Math.cos(a) * s * 0.49, s / 2 + Math.sin(a) * s * 0.49); g.stroke(); }
    }, 1, 1, 3);
    disc(2.6, lx, lz - 18.2, texMat(moonTex, new Color3(1.15, 1.1, 1)), 0.05);
    for (const s of [-1, 1]) { box(1, 2.3, 0.4, lx + s * 3.6, 1.15, lz - 17.4, darkM); colliders.push({ x: lx + s * 3.6, z: lz - 17.4, r: 0.7 }); }
    // hall of pillars
    flat(24, 17, ex, ez, texMat(pave(6, 4), new Color3(0.8, 0.8, 0.85), 0.2), 0.02); rects.push([ex - 14, ex + 14, ez - 11, ez + 11]);
    shapes.push({ k: 'rect', x: ex, z: ez, w: 24, h: 17, c: 'rgba(90,90,100,0.7)' });
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) {
      if (Math.random() < 0.18 || (i >= 2 && i <= 4 && j >= 1 && j <= 3)) continue;
      pillar(ex - 9 + i * 3, ez - 6 + j * 3, Math.random() < 0.3 ? rand(1, 2.4) : rand(3.4, 4), rand(-0.05, 0.05));
    }
    brazier(ex + 7, ez + 7.5, false); brazier(ex - 7, ez + 7.5, false);
    pond(32, -14, 11, 7); ruins();
  } else if (region.id === 'sigiriya') {
    const rockM = texMat(stoneTex, new Color3(1.35, 0.92, 0.62), 0.05);
    box(38, 30, 30, lx, 15, lz + 12, rockM); box(30, 34, 24, lx - 2, 17, lz + 13, rockM, 0.15);
    const cap = MeshBuilder.CreateSphere('cap', { diameter: 2, segments: 12 }, scene); cap.position.set(lx, 31, lz + 12); cap.scaling.set(21, 7, 16); cap.material = rockM; fix(cap);
    box(22, 1.2, 14, lx, 36.5, lz + 12, brickM);
    colliders.push({ x: lx, z: lz + 12, r: 17 }, { x: lx - 12, z: lz + 9, r: 11 }, { x: lx + 12, z: lz + 9, r: 11 });
    zones.push({ x: lx, z: lz + 10, r: 27 }); shapes.push({ k: 'rect', x: lx, z: lz + 12, w: 38, h: 30, c: 'rgba(200,140,90,0.85)' });
    for (const s of [-1, 1]) { // the lion's paws
      const paw = MeshBuilder.CreateSphere('paw', { diameter: 2, segments: 10 }, scene); paw.position.set(lx + s * 6, 1.6, lz - 9); paw.scaling.set(2.6, 2, 3.6); paw.material = rockM; fix(paw);
      for (let k = -1; k <= 1; k++) cyl(1.6, 0, 0.9, lx + s * 6 + k * 1.3, 0.8, lz - 12.6, whiteM, 6);
      colliders.push({ x: lx + s * 6, z: lz - 9, r: 3.2 });
    }
    for (let i = 0; i < 7; i++) box(7, 0.4, 0.9, lx, 0.2 + i * 0.4, lz - 9 + i * 0.9, stoneM, 0, false);
    colliders.push({ x: lx, z: lz - 4.5, r: 4 });
    pond(-15, -12, 7, 10); pond(15, -12, 7, 10); pond(32, -16, 9, 9);
    // boulder garden and the mirror wall
    for (let i = 0; i < 11; i++) { if (i === 2 || i === 7) continue; const a = (i / 11) * Math.PI * 2; rock(ex + Math.cos(a) * 11.5, ez + Math.sin(a) * 10, rand(2, 3.2), 1.1); }
    wall(ex, ez - 13, 24, 0, 3.2, cm(0.95, 0.6, 0.25, 0.15, 1, 1), 0.8);
    rects.push([ex - 14, ex + 14, ez - 14, ez + 12]); shapes.push({ k: 'circle', x: ex, z: ez, w: 10, h: 0, c: 'rgba(120,100,80,0.7)' });
    brazier(ex + 6, ez - 9, false); brazier(ex - 6, ez - 9, false); ruins();
  } else if (region.id === 'polonnaruwa') {
    const T = 1.8; // a seven-storey palace, now three storeys of brick
    wall(lx, lz + 14, 32, 0, 10, brickM, T); wall(lx - 16, lz + 4, 20, Math.PI / 2, 8.5, brickM, T); wall(lx + 16, lz + 4, 20, Math.PI / 2, 6.5, brickM, T);
    wall(lx - 10.5, lz - 6, 11, 0, 7.5, brickM, T); wall(lx + 10.5, lz - 6, 11, 0, 5, brickM, T); wall(lx - 5, lz + 5, 10, Math.PI / 2, 6, brickM, T); wall(lx + 6, lz + 8, 8, 0, 4, brickM, T);
    flat(30, 20, lx, lz + 4, texMat(pave(7, 5), new Color3(0.75, 0.7, 0.65), 0.15), 0.02);
    zones.push({ x: lx, z: lz + 4, r: 24 }); shapes.push({ k: 'rect', x: lx, z: lz + 4, w: 32, h: 20, c: 'rgba(150,95,70,0.85)' });
    for (const s of [-1, 1]) { box(1, 2.3, 0.4, lx + s * 5.5, 1.15, lz - 8, darkM); colliders.push({ x: lx + s * 5.5, z: lz - 8, r: 0.7 }); }
    // council chamber
    flat(23, 15, ex, ez, texMat(pave(6, 4), new Color3(0.85, 0.85, 0.8), 0.2), 0.02);
    for (let i = 0; i < 9; i++) { pillar(ex - 10.5 + i * 2.62, ez - 6.8, rand(3.2, 4)); if (i !== 4) pillar(ex - 10.5 + i * 2.62, ez + 6.8, Math.random() < 0.3 ? rand(1, 2) : rand(3.2, 4)); }
    for (let j = 1; j < 5; j++) { pillar(ex - 10.5, ez - 6.8 + j * 2.72, rand(3, 4)); pillar(ex + 10.5, ez - 6.8 + j * 2.72, rand(1.5, 4)); }
    rects.push([ex - 14, ex + 14, ez - 10, ez + 10]); shapes.push({ k: 'rect', x: ex, z: ez, w: 24, h: 16, c: 'rgba(90,90,100,0.7)' });
    shore([0.06, 0.2, 0.22]); ruins();
  } else if (region.id === 'kandy') {
    const roofM = cm(0.5, 0.2, 0.12);
    box(30, 1, 15, lx, 0.5, lz + 2, stoneM);
    for (let i = 0; i < 10; i++) for (const j of [-5.5, -1.8, 1.8, 5.5]) cyl(5, 0.45, 0.55, lx - 12.6 + i * 2.8, 3.5, lz + 2 + j, woodM, 8);
    const roof = (h: number, top: number, bot: number, y: number) => {
      const r = MeshBuilder.CreateCylinder('roof', { height: h, diameterTop: top, diameterBottom: bot, tessellation: 4 }, scene);
      r.rotation.y = Math.PI / 4; r.bakeCurrentTransformIntoVertices(); r.scaling.x = 1.75; r.position.set(lx, y, lz + 2); r.material = roofM; fix(r);
    };
    roof(2.6, 17, 25, 7.3); roof(3.4, 1, 15, 10.3);
    for (let i = -2; i <= 2; i++) colliders.push({ x: lx + i * 6.2, z: lz + 2, r: 7.8 });
    zones.push({ x: lx, z: lz + 2, r: 26 }); shapes.push({ k: 'rect', x: lx, z: lz + 2, w: 30, h: 15, c: 'rgba(170,90,60,0.85)' });
    cyl(6, 7, 7.4, 19, 3, 22, whiteM, 8); cyl(3.6, 0.3, 9.6, 19, 7.8, 22, roofM, 8); colliders.push({ x: 19, z: 22, r: 4 });
    pond(33, -14, 16, 11, whiteM, [0.08, 0.2, 0.26]);
    // stockade
    const stake = proto(MeshBuilder.CreateCylinder('stake', { height: 3.4, diameterTop: 0.1, diameterBottom: 0.55, tessellation: 6 }, scene), woodM);
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2; if (Math.abs(a - Math.PI * 0.5) < 0.22 || Math.abs(a - Math.PI * 1.5) < 0.22 || a < 0.2 || a > 6.08) continue;
      const s = inst(stake, true); const x = ex + Math.cos(a) * 12, z = ez + Math.sin(a) * 11; s.position.set(x, 1.7, z); s.rotation.z = rand(-0.08, 0.08); s.freezeWorldMatrix(); colliders.push({ x, z, r: 0.5 });
    }
    rects.push([ex - 14, ex + 14, ez - 13, ez + 13]); shapes.push({ k: 'circle', x: ex, z: ez, w: 11, h: 0, c: 'rgba(110,80,50,0.7)' });
    brazier(ex + 5, ez - 6, false); brazier(ex - 5, ez - 6, false);
    const hill = cm(0.08, 0.14, 0.14);
    for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + 0.3; cyl(rand(42, 70), 0, rand(60, 90), Math.cos(a) * 125, 22, -120 + Math.sin(a) * 290, hill, 7, false); }
    ruins();
  } else if (region.id === 'galle') {
    const iron = cm(0.08, 0.08, 0.09, 0, 1, 0.6);
    cyl(4.5, 30, 32, lx, 2.25, lz, darkM, 5); cyl(1, 31, 31, lx, 5, lz, stoneM, 5);
    cyl(20, 3.2, 4.8, lx, 15, lz, whiteM, 20); cyl(0.5, 6, 6, lx, 24.5, lz, darkM, 16); cyl(2.6, 2.6, 2.6, lx, 26, lz, cm(1, 0.9, 0.6, 1.6), 12, false); cyl(2, 0, 3.6, lx, 28.3, lz, cm(0.5, 0.1, 0.08), 12);
    if (!lowSpec) { const pl = new PointLight('lamp', new Vector3(lx, 12, lz - 17), scene); pl.diffuse = new Color3(1, 0.9, 0.6); pl.intensity = 1.2; pl.range = 30; lights.push(pl); }
    colliders.push({ x: lx, z: lz, r: 16 }); zones.push({ x: lx, z: lz, r: 22 }); shapes.push({ k: 'circle', x: lx, z: lz, w: 15, h: 0, c: 'rgba(120,120,130,0.85)' });
    wall(lx - 32, lz + 2, 36, 0, 4.5, darkM, 3.2); wall(lx + 27, lz + 2, 24, 0, 4.5, darkM, 3.2);
    for (const x of [-40, -30, -20, 22, 32]) box(0.7, 0.7, 2.6, x, 5.1, lz + 1.4, iron);
    // warehouse yard: crates, barrels and guns
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2; if (Math.abs(a - Math.PI * 0.5) < 0.3 || a < 0.3 || a > 5.98) continue;
      const x = ex + Math.cos(a) * 11.5 + rand(-0.6, 0.6), z = ez + Math.sin(a) * 10 + rand(-0.6, 0.6);
      if (i % 3 === 0) { cyl(1.5, 1, 1, x, 0.75, z, woodM, 10); colliders.push({ x, z, r: 0.7 }); }
      else { const s = rand(1.2, 1.9); box(s, s, s, x, s / 2, z, woodM, rand(0, 1)); if (i % 4 === 1) box(s * 0.7, s * 0.7, s * 0.7, x, s * 1.35, z, woodM, rand(0, 1)); colliders.push({ x, z, r: s * 0.75 }); }
    }
    for (const dx of [-5, 0, 5]) { box(0.9, 0.6, 1.4, ex + dx, 0.4, ez - 11.5, woodM); box(0.4, 0.4, 2.4, ex + dx, 0.95, ez - 11.2, iron); colliders.push({ x: ex + dx, z: ez - 11.5, r: 0.9 }); }
    rects.push([ex - 14, ex + 14, ez - 13, ez + 12]); shapes.push({ k: 'circle', x: ex, z: ez, w: 10.5, h: 0, c: 'rgba(110,80,50,0.7)' });
    brazier(ex + 6, ez + 6, false); brazier(ex - 6, ez + 6, false);
    shore([0.04, 0.14, 0.24]); box(14, 0.4, 3, 48, 0.9, -12, woodM); for (const x of [43, 48, 53]) cyl(2.4, 0.35, 0.35, x, 0.2, -10.4, woodM, 6);
    wall(16, -10, 8, 1.2, 1.9, whiteM); wall(-20, 24, 9, -0.5, 1.7, whiteM); wall(-42, 2, 11, 1.5, 2.1, whiteM);
  } else if (region.id === 'lanka') {
    const gold = cm(0.95, 0.72, 0.22, 0.08, 1, 0.5), goldD = cm(0.7, 0.48, 0.14, 0.05, 1, 0.3), red = cm(0.6, 0.1, 0.08), teal = cm(0.1, 0.75, 0.7, 0.35);
    // Ravana's golden palace: a castle keep on gilded terraces, flanked by towers, with a colonnade before it
    const build = (name: string, x: number, y: number, z: number, k: number, ry = 0, r = 0) => {
      const src = prop(name); if (!src) return false;
      const m = inst(src, true); m.position.set(x, y, z); m.scaling.setAll(k); m.rotation.y = ry; m.freezeWorldMatrix(); if (r) colliders.push({ x, z, r }); return true;
    };
    box(34, 1.6, 18, lx, 0.8, lz + 2, stoneM); box(26, 1.8, 13, lx, 2.5, lz + 3, goldD);
    for (let i = 0; i < 9; i++) cyl(4.2, 0.6, 0.75, lx - 12 + i * 3, 3.7, lz - 5.4, gold, 10);
    box(27, 0.7, 2.4, lx, 6.1, lz - 5.4, goldD);
    if (build('building_castle_yellow', lx, 3.4, lz + 4, 6.5, Math.PI)) {
      for (const sx of [-1, 1]) { build('building_tower_B_yellow', lx + sx * 14.5, 1.6, lz + 3, 5.5, Math.PI); build('building_tower_A_yellow', lx + sx * 21, 0, lz + 2, 5, Math.PI, 2.6); build('flag_yellow', lx + sx * 9.5, 3.4, lz - 2.2, 4.5, Math.PI); }
    } else {
      box(17, 2.2, 9, lx, 4.5, lz + 4, gold);
      for (const [w, y] of [[13, 6.6], [9, 8.4], [5, 10.2]]) { const r = MeshBuilder.CreateCylinder('roof', { height: 1.9, diameterTop: w * 0.55, diameterBottom: w, tessellation: 4 }, scene); r.rotation.y = Math.PI / 4; r.bakeCurrentTransformIntoVertices(); r.scaling.x = 1.5; r.position.set(lx, y, lz + 4); r.material = y > 8 ? gold : red; fix(r); }
      cyl(3.4, 0, 1.3, lx, 12.8, lz + 4, gold, 8);
      for (const sx of [-1, 1]) { cyl(9, 1.6, 2.4, lx + sx * 19, 4.5, lz + 2, goldD, 8); cyl(2.6, 0, 3, lx + sx * 19, 10.3, lz + 2, red, 8); colliders.push({ x: lx + sx * 19, z: lz + 2, r: 2.2 }); }
    }
    for (let i = -2; i <= 2; i++) colliders.push({ x: lx + i * 7, z: lz + 2, r: 8.6 });
    zones.push({ x: lx, z: lz + 2, r: 26 }); shapes.push({ k: 'rect', x: lx, z: lz + 2, w: 34, h: 18, c: 'rgba(220,170,60,0.9)' });
    if (!lowSpec) { const pl = new PointLight('lamp', new Vector3(lx, 7, lz - 9), scene); pl.diffuse = new Color3(1, 0.75, 0.35); pl.intensity = 1.3; pl.range = 30; lights.push(pl); }
    // the city quarter along the road inside the gate: houses, a market, a barracks, a tavern, a well
    ([['building_home_B_yellow', 13, -38, 4.6, 0.4, 2.2], ['building_home_A_yellow', 20, -30, 4.6, -0.5, 2.4], ['building_market_yellow', 14, -24, 4.4, 1.6, 2.6], ['building_tavern_yellow', -14, -36, 4.6, -0.3, 2.8],
      ['building_barracks_yellow', -15, -5, 4.6, 1.2, 3.2], ['building_blacksmith_yellow', 15, 4, 4.4, -1.4, 2.8], ['building_home_B_yellow', -40, -30, 4.6, 2, 2.2], ['building_home_A_yellow', 42, 4, 4.6, 0.9, 2.4],
      ['building_well_yellow', 9, -12, 4, 0, 1.4], ['building_home_B_yellow', 44, -22, 4.6, -1, 2.2]] as [string, number, number, number, number, number][])
      .forEach(([n, x, z, k, ry, r]) => { if (free(x, z, r + 0.5) && build(n, x, 0, z, k, ry, r)) rects.push([x - r - 1, x + r + 1, z - r - 1, z + r + 1]); });
    // Kumbhakarna's hall: a ring of pillars around his bed of stone
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; if (Math.abs(a - Math.PI * 1.5) < 0.4) continue; pillar(ex + Math.cos(a) * 11, ez + Math.sin(a) * 10, i % 3 ? 5.2 : 3.4); }
    box(7, 0.9, 3.4, ex, 0.45, ez + 6.5, stoneM); colliders.push({ x: ex - 2, z: ez + 6.5, r: 1.8 }, { x: ex + 2, z: ez + 6.5, r: 1.8 });
    rects.push([ex - 14, ex + 14, ez - 13, ez + 13]); shapes.push({ k: 'circle', x: ex, z: ez, w: 10.5, h: 0, c: 'rgba(110,80,50,0.7)' });
    brazier(ex + 6, ez - 6, false); brazier(ex - 6, ez - 6, false);
    // the Ashoka grove where Sita is held: flowering trees in a ring, a stone seat, a low fence
    const gx = 30, gz = -14, bloom = cm(0.95, 0.3, 0.12, 0.1), bloom2 = cm(1, 0.55, 0.15, 0.1);
    flat(15, 15, gx, gz, cm(0.1, 0.17, 0.08), 0.035); rects.push([gx - 9, gx + 9, gz - 9, gz + 9]);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2; if (Math.abs(a - Math.PI) < 0.45) continue;
      const x = gx + Math.cos(a) * 6.6, z = gz + Math.sin(a) * 6.6; cyl(3, 0.3, 0.5, x, 1.5, z, woodM, 7); colliders.push({ x, z, r: 0.5 });
      for (let k = 0; k < 3; k++) { const b = MeshBuilder.CreateIcoSphere('bloom', { radius: rand(1, 1.5), subdivisions: 1, flat: true }, scene); b.position.set(x + rand(-0.7, 0.7), 3.2 + k * 0.6, z + rand(-0.7, 0.7)); b.scaling.y = 0.7; b.material = k === 1 ? bloom2 : bloom; fix(b, false); }
    }
    box(2.6, 0.6, 1, gx + 2.4, 0.3, gz, stoneM); colliders.push({ x: gx + 2.4, z: gz, r: 1 });
    brazier(gx - 3, gz + 4, false); brazier(gx - 3, gz - 4, false);
    shapes.push({ k: 'circle', x: gx, z: gz, w: 7, h: 0, c: 'rgba(200,90,50,0.7)' });
    // the landing ground of the Dandu Monara: scorched earth, a ramp and guide posts
    const mx = -34, mz = 16;
    cyl(0.06, 15, 15, mx, 0.05, mz, cm(0.1, 0.08, 0.07), 24, false); cyl(0.07, 9, 9, mx, 0.06, mz, cm(0.2, 0.12, 0.08), 20, false);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const x = mx + Math.cos(a) * 8.4, z = mz + Math.sin(a) * 8.4; cyl(2.6, 0.2, 0.3, x, 1.3, z, woodM, 6); cyl(0.4, 0.5, 0.5, x, 2.8, z, teal, 8, false); colliders.push({ x, z, r: 0.4 }); }
    box(5, 0.3, 2.2, mx + 4.5, 0.5, mz - 5, woodM, 0.6); rects.push([mx - 10, mx + 10, mz - 10, mz + 10]);
    shapes.push({ k: 'circle', x: mx, z: mz, w: 7.5, h: 0, c: 'rgba(60,160,150,0.6)' });
    // the hermitage of Panchavati, deep in the western forest: a thatched hut, a fire, and the line Lakshmana drew
    const hx = -36, hz = -204; rects.push([hx - 7, hx + 7, hz - 7, hz + 7]);
    flat(11, 11, hx, hz, cm(0.24, 0.2, 0.13), 0.035); box(4.4, 2.4, 3.6, hx, 1.2, hz + 2.6, woodM); colliders.push({ x: hx, z: hz + 2.6, r: 2.6 });
    { const r = MeshBuilder.CreateCylinder('roof', { height: 2.2, diameterTop: 0, diameterBottom: 7, tessellation: 4 }, scene); r.rotation.y = Math.PI / 4; r.position.set(hx, 3.5, hz + 2.6); r.material = cm(0.5, 0.4, 0.18); fix(r); }
    cyl(0.05, 6.4, 6.4, hx, 0.06, hz - 0.6, cm(0.9, 0.85, 0.7, 0.25), 28, false); cyl(0.06, 5.9, 5.9, hx, 0.065, hz - 0.6, cm(0.24, 0.2, 0.13), 28, false);
    brazier(hx + 3.4, hz - 1, false); shapes.push({ k: 'circle', x: hx, z: hz, w: 5, h: 0, c: 'rgba(200,180,120,0.7)' });
    ruins();

  }

  /* ---- the long road south: haven, King's Road, vault, river, marsh, waystation ---- */
  const east = region.id === 'polonnaruwa' || region.id === 'galle' ? 36 : BOUND - 3; // those two have the sea on their eastern side
  const roadM = texMat(pave(2, 62), new Color3(0.95, 0.92, 0.85), 0.15);
  { // the road is a ribbon laid along the chapter's own line, as wide across the bends as on the straight
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], z0 = -304, z1 = -48, n = (z1 - z0) / 2;
    for (let i = 0; i <= n; i++) {
      const z = z0 + i * 2, x = cx(z), slope = (cx(z + 0.5) - cx(z - 0.5)), hw = 4 * Math.sqrt(1 + slope * slope);
      pos.push(x - hw, 0.03, z, x + hw, 0.03, z); uv.push(0, i / n, 1, i / n); nor.push(0, 1, 0, 0, 1, 0);
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const road = new Mesh('road', scene), vd = new VertexData(); vd.positions = pos; vd.uvs = uv; vd.normals = nor; vd.indices = idx; vd.applyToMesh(road);
    roadM.backFaceCulling = false; road.material = roadM; fix(road, false, true);
    for (let z = z0 + 4; z < z1; z += 8) shapes.push({ k: 'rect', x: cx(z), z, w: 8, h: 8.6, c: 'rgba(160,150,125,0.5)' });
  }
  const houseM = region.id === 'galle' ? whiteM : brickM, thatch = cm(0.42, 0.26, 0.14);

  // the haven: a walled village where the chapter begins, with its market stall and its stable
  const hz = SPAWN.z + 4;
  disc(12, 0, hz, texMat(pave(6, 6), new Color3(1, 1, 1), 0.2)); zones.push({ x: 0, z: hz, r: 26 }); shapes.push({ k: 'circle', x: 0, z: hz, w: 12, h: 0, c: 'rgba(160,150,125,0.4)' });
  const hut = (x: number, z: number, ry: number, w = 5, d = 4.2) => {
    box(w, 2.6, d, x, 1.3, z, houseM, ry);
    const r = MeshBuilder.CreateCylinder('roof', { height: 2.3, diameterTop: 0.4, diameterBottom: Math.max(w, d) * 1.55, tessellation: 4 }, scene);
    r.rotation.y = ry + Math.PI / 4; r.position.set(x, 3.75, z); r.material = thatch; fix(r);
    colliders.push({ x, z, r: Math.max(w, d) * 0.62 }); shapes.push({ k: 'rect', x, z, w, h: d, c: 'rgba(150,95,70,0.85)' });
  };
  hut(-18, hz + 10, 0.2); hut(18, hz + 11, -0.3); hut(-21, hz - 9, -0.15); hut(20, hz - 8, 0.25); hut(-8, hz - 15, 0, 6, 4); hut(9, hz - 15, 0, 6, 4);
  box(2.8, 0.9, 1.2, VENDOR_POS.x + 3, 0.45, VENDOR_POS.z, woodM); colliders.push({ x: VENDOR_POS.x + 3, z: VENDOR_POS.z, r: 1.3 });
  box(3.6, 0.12, 2.4, VENDOR_POS.x + 3, 2.7, VENDOR_POS.z, cm(0.7, 0.2, 0.15)); for (const dx of [-1.6, 1.6]) cyl(2.7, 0.14, 0.14, VENDOR_POS.x + 3 + dx, 1.35, VENDOR_POS.z + 1, woodM, 6);
  for (let i = 0; i < 12; i++) { // the paddock
    const a = (i / 12) * Math.PI * 2; if (a > 5.5 || a < 0.5) continue;
    const x = STABLE_POS.x - 6 + Math.cos(a) * 4.2, z = STABLE_POS.z + Math.sin(a) * 4.2; cyl(1.4, 0.2, 0.26, x, 0.7, z, woodM, 6); colliders.push({ x, z, r: 0.35 });
  }
  cyl(1.1, 1.5, 1.5, STABLE_POS.x - 6, 0.55, STABLE_POS.z - 1, cm(0.75, 0.62, 0.25), 10); colliders.push({ x: STABLE_POS.x - 6, z: STABLE_POS.z - 1, r: 0.9 });
  brazier(-5.4, hz + 10, false); brazier(5.4, hz + 10, false); brazier(-5.4, hz - 9, false); brazier(5.4, hz - 9, false);
  wall(-19, -258, 26, 0, 2, woodM, 0.6); wall(19, -258, 26, 0, 2, woodM, 0.6);
  for (const sx of [-1, 1]) { box(1, 3.8, 1, sx * 5.4, 1.9, -258, woodM); colliders.push({ x: sx * 5.4, z: -258, r: 0.8 }); }
  box(11.8, 0.5, 0.7, 0, 3.9, -258, woodM, 0, false);

  // the King's Road: wayside fires, fallen walls, the standing stones
  brazier(cx(-240) + 5.6, -240, false); brazier(cx(-214) - 5.6, -214, false); brazier(cx(-188) + 5.6, -188, false);
  ([[-22, -238, 8, 0.4, 1.6], [28, -216, 10, 1.3, 2], [-12, -198, 7, -0.6, 1.4], [30, -184, 9, 0.2, 1.8], [-48, -206, 9, 1.1, 1.7]] as number[][]).forEach(([x, z, l, r, h]) => { const c = cx(z), gap = l / 2 + 6; wall(Math.abs(x - c) < gap ? c + (x < c ? -gap : gap) : x, z, l, r, h); }); // a wall the road would run through stands beside it instead
  zones.push({ x: HORSE_POS.x, z: HORSE_POS.z, r: 7 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.4; if (i === 5) continue; pillar(HORSE_POS.x + Math.cos(a) * 5.5, HORSE_POS.z + Math.sin(a) * 5.5, rand(2.2, 3.6), rand(-0.12, 0.12)); }

  // the sunken vault: a walled keep off the road, entered from the east
  const vx = VAULT_POS.x, vz = VAULT_POS.z;
  flat(22, 22, vx, vz, texMat(pave(5, 5), new Color3(0.5, 0.5, 0.6), 0.2), 0.02); rects.push([vx - 15, vx + 15, vz - 15, vz + 15]);
  flat(20, 3, vx + 21, vz, cm(0.36, 0.34, 0.3), 0.025); rects.push([vx + 11, -4, vz - 3, vz + 3]);
  wall(vx, vz + 11, 23, 0, 5, darkM, 1.4); wall(vx, vz - 11, 23, 0, 5, darkM, 1.4); wall(vx - 11, vz, 22, Math.PI / 2, 5, darkM, 1.4);
  wall(vx + 11, vz + 7, 8, Math.PI / 2, 5, darkM, 1.4); wall(vx + 11, vz - 7, 8, Math.PI / 2, 5, darkM, 1.4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pillar(vx + sx * 5, vz + sz * 5, 4.6);
  box(3.2, 1, 1.6, vx - 8, 0.5, vz, stoneM); colliders.push({ x: vx - 8, z: vz, r: 1.5 });
  brazier(vx + 9, vz + 4.5, false); brazier(vx + 9, vz - 4.5, false); brazier(vx - 8, vz + 7, false); brazier(vx - 8, vz - 7, false);
  shapes.push({ k: 'rect', x: vx, z: vz, w: 22, h: 22, c: 'rgba(70,70,95,0.85)' });
  // the vault's furnishings: a hoard by the altar, stores along the walls, banners and torches
  const solid = (name: string, x: number, z: number, r: number, ry = rand(0, 6), s = 1) => { if (put(name, x, 0, z, ry, s)) colliders.push({ x, z, r }); };
  put('chest_gold', vx - 8, 1.17, vz, Math.PI / 2, 1.1); put('coin_stack_large', vx - 8, 1, vz + 1.1, 0.4); put('coin_stack_large', vx - 8.3, 1, vz - 1.05, 2);
  solid('barrel_large', vx - 9, vz + 9, 1); solid('barrel_small_stack', vx - 7.2, vz + 9.2, 1); solid('crates_stacked', vx + 8.6, vz + 9, 1.2); solid('box_large', vx + 6.6, vz + 9.3, 0.9);
  solid('crates_stacked', vx - 9, vz - 9, 1.2); solid('keg', vx - 7, vz - 9.3, 0.9); solid('barrel_large', vx + 8.8, vz - 9, 1); solid('table_medium_broken', vx + 5.5, vz - 8.6, 1.3, 0.2);
  solid('rubble_half', vx + 1, vz + 9.2, 1.6, 0); solid('sword_shield_gold', vx - 9.9, vz + 3.2, 0.5, Math.PI / 2);
  for (const dz of [-6, 6]) put('banner_patternA_red', vx - 10.25, 0.6, vz + dz, Math.PI / 2, 1.2, 1.2, 1.2, false);
  for (const dz of [-3.2, 3.2]) put('banner_shield_yellow', vx - 10.25, 0.9, vz + dz, Math.PI / 2, 1.1, 1.1, 1.1, false);
  for (const dx of [-6, 0, 6]) { put('torch_mounted', vx + dx, 2.3, vz + 10.25, Math.PI, 1.3, 1.3, 1.3, false); put('torch_mounted', vx + dx, 2.3, vz - 10.25, 0, 1.3, 1.3, 1.3, false); }
  // stores at the market stall, the stable and the waystation
  solid('crates_stacked', VENDOR_POS.x + 3.4, VENDOR_POS.z - 1.2, 1.1); solid('barrel_large', VENDOR_POS.x + 3.2, VENDOR_POS.z + 1.4, 0.9, 0, 0.8); solid('box_large', VENDOR_POS.x - 2.6, VENDOR_POS.z - 2.4, 0.8);
  solid('keg', STABLE_POS.x - 3, STABLE_POS.z - 1.5, 0.8); solid('barrel_small_stack', STABLE_POS.x - 3.2, STABLE_POS.z + 1, 0.9);
  solid('barrel_large', WAY_POS.x + 6.6, WAY_POS.z + 3.2, 0.9, 0, 0.8); solid('box_stacked', WAY_POS.x + 4.2, WAY_POS.z - 4.4, 1);

  // the river, and the one bridge over it
  const rz = BRIDGE_Z;
  flat(124, 6, 0, rz, waterMat(0.05, 0.16, 0.2), 0.07); rects.push([-70, 70, rz - 5, rz + 5]);
  const bx = cx(rz); // the bridge stands where this chapter's road meets the river
  box(9, 0.5, 8.6, bx, 0.2, rz, woodM, 0, false);
  for (const sx of [-1, 1]) { box(0.3, 1, 8.6, bx + sx * 4.4, 0.95, rz, woodM); for (let dz = -3.6; dz <= 3.6; dz += 1.2) colliders.push({ x: bx + sx * 4.7, z: rz + dz, r: 0.45 }); }
  for (let x = 8.2; x <= 76; x += 3.4) colliders.push({ x: bx + x, z: rz, r: 2.9 }, { x: bx - x, z: rz, r: 2.9 });
  shapes.push({ k: 'rect', x: 0, z: rz, w: 124, h: 6, c: 'rgba(40,110,140,0.8)' }, { k: 'rect', x: bx, z: rz, w: 9, h: 8, c: 'rgba(120,90,60,0.9)' });

  // the marsh: black pools and dead trees (the west of this stretch is desert)
  ([[-24, -146, 5], [20, -126, 6], [-36, -104, 4.5], [32, -96, 5], [-12, -110, 3.5], [15, -152, 3.5], [44, -140, 5], [-46, -134, 4]] as number[][]).forEach(([x, z, r]) => {
    if (x > east - r || inZone(DESERT, x, z, r + 2) || Math.abs(x - cx(z)) < r + 5.5) return; // no pool where this chapter's road runs
    disc(r, x, z, waterMat(0.07, 0.13, 0.1), 0.06); colliders.push({ x, z, r: r * 0.82 }); zones.push({ x, z, r: r + 1.5 }); shapes.push({ k: 'circle', x, z, w: r, h: 0, c: 'rgba(40,90,90,0.8)' });
  });
  const dead = proto(MeshBuilder.CreateCylinder('dead', { height: 1, diameterTop: 0.12, diameterBottom: 0.6, tessellation: 6 }, scene), cm(0.16, 0.14, 0.13));
  for (let i = 0; i < 70; i++) {
    const x = rand(-BOUND + 3, east), z = rand(-160, -62); if (!free(x, z, 2)) continue;
    const h = rand(3, 6.5); const t = inst(dead, true); t.position.set(x, h / 2, z); t.scaling.set(1, h, 1); t.rotation.z = rand(-0.2, 0.2); t.rotation.x = rand(-0.15, 0.15); t.freezeWorldMatrix(); colliders.push({ x, z, r: 0.45 });
    for (let k = 0; k < 2; k++) { const b = inst(dead, false); b.position.set(x + rand(-0.5, 0.5), h * rand(0.55, 0.8), z + rand(-0.5, 0.5)); b.scaling.set(0.5, h * 0.35, 0.5); b.rotation.z = rand(0.7, 1.2) * (k ? 1 : -1); b.rotation.y = rand(0, 6); b.freezeWorldMatrix(); }
  }

  // the waystation under the city wall
  zones.push({ x: WAY_POS.x, z: WAY_POS.z, r: 9 });
  cyl(2.8, 0, 4.6, WAY_POS.x + 7, 1.4, WAY_POS.z - 2, cm(0.62, 0.52, 0.36), 6); colliders.push({ x: WAY_POS.x + 7, z: WAY_POS.z - 2, r: 2.1 });
  brazier(-5.4, WAY_POS.z, false); box(1.3, 1.3, 1.3, WAY_POS.x + 5, 0.65, WAY_POS.z + 3.5, woodM, 0.4); colliders.push({ x: WAY_POS.x + 5, z: WAY_POS.z + 3.5, r: 1 });

  /* ---- the wild lands west of the road ---- */
  // the Dry Sands: open dunes, thorn scrub and half-buried ruins
  const sandTex = canvasTex(512, (g, s) => {
    g.fillStyle = '#b79a62'; g.fillRect(0, 0, s, s); speckle(g, s, 900, ['#c9ad74', '#a3854f', '#d6bd86', '#94784a'], 2, 9);
    g.strokeStyle = 'rgba(120,96,56,0.35)'; g.lineWidth = 2;
    for (let y = 8; y < s; y += 22) { g.beginPath(); for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 5); g.stroke(); }
  }, 14, 14);
  const sandM = texMat(sandTex, new Color3(1.15, 1.1, 1), 0.02);
  const dz0 = DESERT.from, dz1 = DESERT.to, dx1 = DESERT.x1!;
  flat(dx1 + 135, dz1 - dz0, (dx1 - 135) / 2, (dz0 + dz1) / 2, sandM, 0.045);
  for (let i = 0; i < 26; i++) { // sand spilling over the edges, so the border is not a ruled line
    const t = i / 26, r = rand(3, 6.5);
    if (i % 2) disc(r, dx1 + rand(-1, 2.5), dz0 + t * (dz1 - dz0), sandM, 0.075); else disc(r, rand(-BOUND - 10, dx1 - 3), (i % 4 ? dz0 : dz1) + rand(-1.5, 1.5), sandM, 0.075);
  }
  const duneBase = proto(MeshBuilder.CreateSphere('dune', { diameter: 2, segments: 10 }, scene), sandM);
  duneBase.scaling.y = 0.1; duneBase.bakeCurrentTransformIntoVertices(); duneBase.createNormals(true); // a low mound with true normals, so it is lit like the sand around it
  /** A dune is the cap of a sunken ball, so it meets the sand at a soft angle (a steep edge draws a dark crease). */
  const dune = (x: number, z: number, r: number, h: number) => { const d = inst(duneBase, false); d.position.set(x, -h * 12, z); d.scaling.set(r * 1.25, h * 20, r * 1.25 * rand(0.5, 0.8)); d.rotation.y = rand(-0.5, 0.5); d.freezeWorldMatrix(); };
  for (let i = 0; i < 40; i++) dune(rand(-BOUND + 4, dx1 - 4), rand(dz0 + 4, dz1 - 4), rand(2, 4.5), rand(0.16, 0.3)); // ripples underfoot
  for (let i = 0; i < 22; i++) dune(-BOUND - rand(8, 60), rand(dz0 - 4, dz1 + 4), rand(9, 20), rand(2.5, 6)); // the great dunes beyond the edge of the map
  const scrubBase = proto(MeshBuilder.CreateIcoSphere('scrub', { radius: 1, subdivisions: 1, flat: true }, scene), cm(0.3, 0.3, 0.14));
  for (let i = 0; i < 46; i++) {
    const x = rand(-BOUND + 3, dx1 - 2), z = rand(dz0 + 3, dz1 - 3); if (!free(x, z, 1.2)) continue;
    const s = rand(0.5, 1.1), b = inst(scrubBase, true); b.position.set(x, s * 0.35, z); b.scaling.set(s, s * 0.6, s); b.rotation.y = rand(0, 6); b.freezeWorldMatrix(); colliders.push({ x, z, r: s * 0.6 });
  }
  for (let i = 0; i < 9; i++) { const x = rand(-BOUND + 6, dx1 - 6), z = rand(dz0 + 8, dz1 - 8); if (free(x, z, 2.5)) pillar(x, z, rand(1.6, 4.4)); }
  for (let i = 0; i < 16; i++) { const x = rand(-BOUND + 3, dx1 - 3), z = rand(dz0 + 3, dz1 - 3), r = rand(0.6, 1.8); if (free(x, z, r + 1)) rock(x, z, r, 0.55); }
  shapes.unshift({ k: 'rect', x: (dx1 - BOUND) / 2, z: (dz0 + dz1) / 2, w: dx1 + BOUND, h: dz1 - dz0, c: 'rgba(176,148,92,0.55)' });

  // the Whispering Jungle: trees shoulder to shoulder, ferns between them, and rain that never stops
  const jz0 = JUNGLE.from, jz1 = JUNGLE.to, jx1 = JUNGLE.x1!;
  for (let i = 0; i < (lowSpec ? 130 : 300); i++) { const x = rand(-BOUND + 3, jx1 - 1), z = rand(jz0 + 2, jz1 - 2); if (free(x, z, 2.1)) tree(x, z, rand(0.9, 1.45), true); }
  const fernBase = proto(MeshBuilder.CreateIcoSphere('fern', { radius: 1, subdivisions: 1, flat: true }, scene), cm(0.1, 0.3, 0.12));
  for (let i = 0; i < (lowSpec ? 50 : 110); i++) {
    const x = rand(-BOUND + 2, jx1), z = rand(jz0 + 1, jz1 - 1); if (!free(x, z, 0.8)) continue;
    const bush = pick(NATURE.bushes);
    if (bush) { const b = inst(bush, false), k = rand(0.9, 1.7); b.position.set(x, 0, z); b.scaling.setAll(k); b.rotation.y = rand(0, 6); b.freezeWorldMatrix(); continue; }
    const s = rand(0.5, 1.2), f = inst(fernBase, false); f.position.set(x, s * 0.25, z); f.scaling.set(s, s * 0.5, s); f.rotation.y = rand(0, 6); f.freezeWorldMatrix();
  }
  shapes.unshift({ k: 'rect', x: (jx1 - BOUND) / 2, z: (jz0 + jz1) / 2, w: jx1 + BOUND, h: jz1 - jz0, c: 'rgba(28,84,44,0.6)' });

  /* ---- vegetation ---- */
  for (let i = 0; i < region.trees * 3; i++) { // thick woods along the King's Road, thinning into the marsh
    const x = rand(-BOUND + 3, east), z = rand(ZMIN + 3, -58); if ((z > -160 && Math.random() < 0.75) || inZone(DESERT, x, z, 3)) continue;
    if (free(x, z, 3)) tree(x, z, rand(0.8, 1.3), true);
  }
  for (let i = 0; i < 300; i++) { // the forest that walls the road in on both sides and closes it off in the south
    const side = i < 250; const x = side ? (i % 2 ? 1 : -1) * (BOUND + rand(3, 28)) : rand(-80, 80), z = side ? rand(ZMIN - 20, -BOUND - 2) : ZMIN - rand(3, 26);
    if (rects.every((r) => x < r[0] || x > r[1] || z < r[2] || z > r[3]) && !inZone(DESERT, x, z, 2)) tree(x, z, rand(1.1, 2), false);
  }
  for (let i = 0; i < 70; i++) { const x = rand(-BOUND + 2, east), z = rand(ZMIN + 2, -58), r = rand(0.5, 1.6); if (free(x, z, r + 1)) rock(x, z, r); }
  for (let i = 0; i < region.trees; i++) { const x = rand(-BOUND + 3, BOUND - 3), z = rand(-BOUND + 3, BOUND - 3); if (free(x, z, 3)) tree(x, z, rand(0.8, 1.25), true); }
  for (let i = 0; i < 170; i++) {
    const a = rand(0, Math.PI * 2), d = BOUND + rand(3, 26); const x = Math.cos(a) * d * 1.25, z = Math.sin(a) * d * 1.25;
    if ((Math.abs(x) > BOUND + 2 || z > BOUND + 2) && z > -BOUND - 2 && rects.every((r) => x < r[0] || x > r[1] || z < r[2] || z > r[3]) && zones.every((c) => Math.hypot(c.x - x, c.z - z) > c.r - 4)) tree(x, z, rand(1.1, 2), false);
  }
  for (let i = 0; i < 34; i++) { const x = rand(-BOUND + 2, BOUND - 2), z = rand(-BOUND + 2, BOUND - 2), r = rand(0.5, 1.5); if (free(x, z, r + 1)) rock(x, z, r); }

  // grass tufts: thousands of crossed quads drawn as one mesh
  const tuftTex = canvasTex(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      const x = rand(10, s - 10), w = rand(3, 7), h = rand(s * 0.35, s * 0.95), lean = rand(-18, 18);
      g.fillStyle = [G[1], G[5], G[3], G[2]][i % 4]; g.beginPath(); g.moveTo(x - w, s); g.lineTo(x + w, s); g.lineTo(x + lean, s - h); g.fill();
    }
  });
  tuftTex.hasAlpha = true; tuftTex.wrapU = tuftTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const tm = new StandardMaterial('w_tuft', scene); tm.diffuseTexture = tuftTex; tm.specularColor = Color3.Black(); tm.backFaceCulling = false; tm.alphaCutOff = 0.45;
  tm.diffuseColor = new Color3(1.25, 1.25, 1.25); tm.maxSimultaneousLights = 4; mats.push(tm);
  const q1 = MeshBuilder.CreatePlane('q', { size: 1 }, scene), q2 = MeshBuilder.CreatePlane('q', { size: 1 }, scene); q2.rotation.y = Math.PI / 2;
  const tuft = Mesh.MergeMeshes([q1, q2], true)!; tuft.position.y = 0.5; tuft.bakeCurrentTransformIntoVertices();
  const nv = tuft.getTotalVertices(); const up = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) up[i * 3 + 1] = 1; tuft.setVerticesData(VertexBuffer.NormalKind, up);
  tuft.material = tm; tuft.isPickable = false; tuft.receiveShadows = true; tuft.alwaysSelectAsActiveMesh = true;
  const want = lowSpec ? 2400 : 10500; const buf = new Float32Array(want * 16); let n = 0; const mtx = new Matrix(), sc = new Vector3(), ps = new Vector3();
  for (let i = 0; i < want * 2 && n < want; i++) {
    const x = rand(-BOUND - 6, BOUND + 6), z = rand(ZMIN - 6, BOUND + 6); if (!free(x, z, 0.3) || (inZone(DESERT, x, z, -1) && Math.random() < 0.96)) continue;
    const s = rand(0.7, 1.5); sc.set(s * 1.3, s, s * 1.3); ps.set(x, 0, z);
    Matrix.ComposeToRef(sc, Quaternion.RotationYawPitchRoll(rand(0, 3.14), 0, 0), ps, mtx); mtx.copyToArray(buf, n * 16); n++;
  }
  tuft.thinInstanceSetBuffer('matrix', buf.subarray(0, n * 16), 16, true);

  if (!lowSpec) {
    const ff = new ParticleSystem('fireflies', 600, scene);
    ff.particleTexture = flare; ff.emitter = new Vector3(0, 1.2, 0); ff.minEmitBox = new Vector3(-BOUND, 0, ZMIN); ff.maxEmitBox = new Vector3(BOUND, 3, BOUND);
    ff.color1 = new Color4(0.8, 1, 0.4, 0.9); ff.color2 = new Color4(1, 0.8, 0.3, 0.9); ff.colorDead = new Color4(0.2, 0.3, 0.1, 0);
    ff.minSize = 0.08; ff.maxSize = 0.2; ff.minLifeTime = 3; ff.maxLifeTime = 7; ff.emitRate = 110; ff.blendMode = ParticleSystem.BLENDMODE_ADD; ff.gravity = Vector3.Zero();
    ff.direction1 = new Vector3(-0.4, -0.1, -0.4); ff.direction2 = new Vector3(0.4, 0.3, 0.4); ff.minEmitPower = 0.2; ff.maxEmitPower = 0.6; ff.start();
  }

  if (shadow) for (const c of casters) shadow.addShadowCaster(c, false);
  const meshes = scene.meshes.slice(m0), lts = scene.lights.slice(l0), pss = scene.particleSystems.slice(p0);
  // the map is cut into bands along the road; big things (ground, water, road, hills) are always shown
  const bands = new Map<number, typeof meshes>();
  for (const m of meshes) {
    if (!m.isEnabled() || (m as Mesh).thinInstanceCount || m.metadata?.fly) continue;
    // a frozen mesh does not refresh its own bounds, so they are refreshed here before they are read
    m.computeWorldMatrix(true); m.getBoundingInfo().update(m.getWorldMatrix()); const bb = m.getBoundingInfo().boundingBox;
    if (Math.max(bb.extendSizeWorld.x, bb.extendSizeWorld.z) > 22) continue;
    m.cullingStrategy = 1; // bounding sphere only: these never move, and there are a great many of them
    const k = Math.floor(bb.centerWorld.z / 20); let list = bands.get(k); if (!list) bands.set(k, (list = [])); list.push(m);
  }
  const fires = pss.filter((p) => p.name === 'fire').map((p) => ({ p, z: (p.emitter as Vector3).z, rate: p.emitRate }));
  let lastZ = 1e9; const shown = new Map<number, boolean>();
  return {
    reveal(x: number, z: number) { // the camera looks down from the south, so a crown hides what lies as far north of it as it is high
      for (const c of canopy) { const off = Math.abs(c.x - x) < c.r + 0.9 && Math.abs(c.z + (c.y - 1) - z) < c.r + 1.4; if (off !== c.off) { c.off = off; c.m.isVisible = !off; } }
    },
    calm() { for (const f of fires) { f.rate = 0; f.p.emitRate = 0; } },
    focus(z: number) {
      if (Math.abs(z - lastZ) < 8) return; lastZ = z;
      for (const [k, list] of bands) { const d = k * 20 + 10 - z, on = d > -46 && d < 74; if (shown.get(k) !== on) { shown.set(k, on); for (const m of list) m.setEnabled(on); } }
      for (const f of fires) f.p.emitRate = Math.abs(f.z - z) < 75 ? f.rate : 0;
    },
    colliders, shadow, sun, hemi, lights, shapes,
    dispose() {
      for (const h of hooks) h();
      for (const p of pss) p.dispose(false);
      if (shadow) shadow.dispose();
      for (const m of meshes) if (!m.isDisposed()) m.dispose(false, false);
      for (const l of lts) l.dispose();
      for (const m of mats) m.dispose(false, false);
      for (const t of texs) t.dispose();
    },
  };
}
