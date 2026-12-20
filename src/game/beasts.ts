import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';

/** Four-legged companions, built from simple blocks to sit beside the low-poly heroes: horses to ride and pets that follow. */
export interface BeastSpec {
  len: number; h: number; w: number; leg: number; neck: number; head: number; tail: number;
  coat: number[]; dark: number[]; ears?: number; mane?: boolean; trunk?: boolean; snout?: number;
}
export interface Beast { root: TransformNode; legs: TransformNode[]; head: TransformNode; tail: TransformNode; meshes: Mesh[]; mats: StandardMaterial[]; back: number }

export interface MountDef { id: string; name: string; icon: string; price: number; speed: number; spec: BeastSpec }
export interface PetDef { id: string; name: string; icon: string; price: number; spec: BeastSpec }

const horse = (coat: number[], dark: number[]): BeastSpec => ({ len: 2.1, h: 0.8, w: 0.72, leg: 1.05, neck: 1.05, head: 0.72, tail: 0.95, coat, dark, ears: 0.2, mane: true, snout: 0.5 });
export const MOUNTS: MountDef[] = [
  { id: 'bay', name: 'Bay Stallion', icon: '🐎', price: 400, speed: 1.7, spec: horse([0.45, 0.25, 0.13], [0.1, 0.07, 0.05]) },
  { id: 'white', name: 'White Mare of the Hills', icon: '🦄', price: 900, speed: 1.9, spec: horse([0.92, 0.9, 0.86], [0.75, 0.72, 0.68]) },
  { id: 'black', name: 'Black Charger', icon: '🏇', price: 2000, speed: 2.15, spec: { ...horse([0.1, 0.1, 0.12], [0.5, 0.08, 0.06]), len: 2.3, leg: 1.15 } },
];
export const PETS: PetDef[] = [
  { id: 'dog', name: 'Village Dog', icon: '🐕', price: 250, spec: { len: 0.95, h: 0.38, w: 0.36, leg: 0.42, neck: 0.3, head: 0.36, tail: 0.5, coat: [0.72, 0.55, 0.32], dark: [0.3, 0.2, 0.12], ears: 0.16, snout: 0.22 } },
  { id: 'mongoose', name: 'Mongoose', icon: '🦦', price: 300, spec: { len: 0.85, h: 0.22, w: 0.22, leg: 0.16, neck: 0.16, head: 0.22, tail: 0.75, coat: [0.5, 0.42, 0.3], dark: [0.25, 0.2, 0.14], ears: 0.07, snout: 0.16 } },
  { id: 'leopard', name: 'Leopard Cub', icon: '🐆', price: 700, spec: { len: 1.05, h: 0.36, w: 0.36, leg: 0.36, neck: 0.22, head: 0.38, tail: 0.85, coat: [0.85, 0.62, 0.22], dark: [0.12, 0.08, 0.04], ears: 0.12, snout: 0.14 } },
  { id: 'elephant', name: 'Elephant Calf', icon: '🐘', price: 1200, spec: { len: 1.25, h: 0.8, w: 0.8, leg: 0.5, neck: 0.12, head: 0.7, tail: 0.5, coat: [0.5, 0.5, 0.53], dark: [0.34, 0.34, 0.37], ears: 0.5, trunk: true } },
];

export function buildBeast(scene: Scene, s: BeastSpec): Beast {
  const root = new TransformNode('beast', scene); const meshes: Mesh[] = [];
  const mk = (c: number[]) => { const m = new StandardMaterial('beast', scene); m.diffuseColor = Color3.FromArray(c); m.specularColor = new Color3(0.05, 0.05, 0.05); m.emissiveColor = m.diffuseColor.scale(0.2); return m; };
  const coat = mk(s.coat), dark = mk(s.dark);
  const box = (w: number, h: number, d: number, parent: TransformNode, x: number, y: number, z: number, m = coat) => {
    const b = MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene); b.parent = parent; b.position.set(x, y, z); b.material = m; b.isPickable = false; b.metadata = { dull: true }; meshes.push(b); return b;
  };
  const pivot = (parent: TransformNode, x: number, y: number, z: number) => { const t = new TransformNode('p', scene); t.parent = parent; t.position.set(x, y, z); return t; };
  const top = s.leg + s.h;
  box(s.w, s.h, s.len, root, 0, s.leg + s.h / 2, 0);
  box(s.w * 1.06, s.h * 0.7, s.len * 0.34, root, 0, s.leg + s.h * 0.55, s.len * 0.3); // chest
  const lw = Math.max(0.07, s.w * 0.26); const legs: TransformNode[] = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const p = pivot(root, sx * (s.w / 2 - lw / 2), s.leg, sz * (s.len / 2 - lw * 0.8));
    box(lw, s.leg, lw, p, 0, -s.leg / 2, 0); box(lw * 1.15, Math.min(0.14, s.leg * 0.2), lw * 1.2, p, 0, -s.leg + 0.05, 0.02, dark);
    legs.push(p);
  }
  const neck = pivot(root, 0, top - s.h * 0.2, s.len / 2 - 0.05); neck.rotation.x = s.trunk ? 0.2 : -0.75; // leaning forward and up
  box(s.w * 0.5, s.neck, s.w * 0.55, neck, 0, s.neck / 2, 0);
  if (s.mane) box(0.08, s.neck * 1.05, 0.16, neck, 0, s.neck / 2, -s.w * 0.3, dark);
  const head = pivot(neck, 0, s.neck, 0); head.rotation.x = s.trunk ? -0.2 : 1.05;
  box(s.w * (s.trunk ? 0.85 : 0.52), s.head * (s.trunk ? 0.9 : 0.5), s.head, head, 0, 0, s.head * 0.3);
  if (s.snout) box(s.w * 0.36, s.head * 0.32, s.snout, head, 0, -s.head * 0.06, s.head * 0.8 + s.snout / 2 - 0.02, s.mane ? coat : dark);
  if (s.ears) for (const sx of [-1, 1]) {
    if (s.trunk) box(0.06, s.ears * 1.2, s.ears, head, sx * s.w * 0.48, 0, 0.05, dark);
    else box(s.ears * 0.5, s.ears, 0.05, head, sx * s.w * 0.17, s.head * 0.25 + s.ears / 2, 0.02, dark);
  }
  if (s.trunk) { const t = box(0.16, 0.7, 0.16, head, 0, -0.5, s.head * 0.82, dark); t.rotation.x = -0.15; }
  for (const sx of [-1, 1]) box(0.05, 0.06, 0.06, head, sx * s.w * (s.trunk ? 0.43 : 0.27), s.head * 0.08, s.head * 0.55, mk([0.02, 0.02, 0.02]));
  const tail = pivot(root, 0, top - 0.06, -s.len / 2); tail.rotation.x = s.mane ? 0.5 : -0.9;
  box(s.mane ? 0.16 : 0.07, s.tail, s.mane ? 0.16 : 0.07, tail, 0, -s.tail / 2, 0, s.mane || s.trunk ? dark : coat);
  return { root, legs, head, tail, meshes, mats: [coat, dark], back: top };
}

/** Walk cycle: diagonal pairs of legs swing together; standing still, only the tail and head move. */
export function animateBeast(b: Beast, t: number, moving: number) {
  const ph = t * 9;
  b.legs.forEach((l, i) => { l.rotation.x = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 * Math.min(1, moving); });
  b.tail.rotation.z = Math.sin(t * 5) * (0.2 + 0.25 * Math.min(1, moving));
  b.head.rotation.z = Math.sin(t * 1.7) * 0.06; b.root.position.y = Math.abs(Math.sin(ph)) * 0.07 * Math.min(1, moving);
}

export function disposeBeast(b: Beast) { for (const m of b.meshes) m.dispose(); for (const m of b.mats) m.dispose(); b.root.dispose(); }

/** The Dandu Monara: Ravana's flying wooden peacock. It is ridden like a mount, but it flies. */
export interface Flyer extends Beast { wings: Mesh[] }
export const DANDU = { id: 'dandu', speed: 2.7, height: 5.5 };
export function buildDandu(scene: Scene): Flyer {
  const root = new TransformNode('dandu', scene); const meshes: Mesh[] = [];
  const cm = (r: number, g: number, b: number, e = 0) => { const m = new StandardMaterial('dandu', scene); m.diffuseColor = new Color3(r, g, b); m.emissiveColor = new Color3(r, g, b).scale(e); m.specularColor = new Color3(0.3, 0.3, 0.2); return m; };
  const gold = cm(0.8, 0.58, 0.16, 0.02), wood = cm(0.5, 0.33, 0.12, 0.02), red = cm(0.6, 0.1, 0.08, 0.02), teal = cm(0.08, 0.6, 0.56, 0.12);
  // the body is built facing +x, inside a turned holder, so that the mount's own forward (+z) is the beak
  const body = new TransformNode('danduBody', scene); body.parent = root; body.rotation.y = -Math.PI / 2; body.scaling.setAll(0.8);
  const part = (m: Mesh, mat: StandardMaterial, x: number, y: number, z: number, parent: TransformNode = body) => { m.material = mat; m.position.set(x, y, z); m.parent = parent; m.isPickable = false; meshes.push(m); return m; };
  const hull = part(MeshBuilder.CreateSphere('d', { diameter: 2, segments: 10 }, scene), wood, 0, 0, 0); hull.scaling.set(3, 1.1, 1.5);
  const neck = part(MeshBuilder.CreateCylinder('d', { height: 3.2, diameterTop: 0.55, diameterBottom: 1.1, tessellation: 8 }, scene), teal, 2.9, 1.5, 0); neck.rotation.z = -0.6;
  part(MeshBuilder.CreateSphere('d', { diameter: 1.3, segments: 8 }, scene), teal, 3.9, 3, 0);
  const beak = part(MeshBuilder.CreateCylinder('d', { height: 1.1, diameterTop: 0, diameterBottom: 0.45, tessellation: 6 }, scene), gold, 4.8, 2.9, 0); beak.rotation.z = -Math.PI / 2;
  for (const dz of [-0.3, 0, 0.3]) part(MeshBuilder.CreateBox('d', { width: 0.12, height: 0.9, depth: 0.12 }, scene), gold, 3.8, 4, dz);
  const wings = [-1, 1].map((sd) => { const w = MeshBuilder.CreateBox('d', { width: 2.6, height: 0.14, depth: 5.4 }, scene); w.position.z = 2.7; w.bakeCurrentTransformIntoVertices(); part(w, gold, 0.3, 0.5, sd * 1.2); w.scaling.z = sd; return w; });
  for (let i = 0; i < 9; i++) {
    const f = MeshBuilder.CreateBox('d', { width: 4.6, height: 0.1, depth: 0.5 }, scene); f.position.x = -2.3; f.bakeCurrentTransformIntoVertices(); part(f, i % 2 ? teal : gold, -2.6, 0.5, 0);
    const t = (i - 4) / 4; f.rotation.y = t * 0.75; f.rotation.z = -0.25 - (1 - Math.abs(t)) * 0.55;
    const eye = part(MeshBuilder.CreateSphere('d', { diameter: 0.8, segments: 6 }, scene), i % 2 ? gold : teal, -4.5, 0, 0, f); eye.scaling.y = 0.3;
  }
  const none = new TransformNode('danduNone', scene); none.parent = root;
  return { root, legs: [], head: none, tail: none, meshes, mats: [gold, wood, red, teal], back: 1.35, wings };
}
