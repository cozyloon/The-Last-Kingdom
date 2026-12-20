/**
 * The game's own GLSL shaders (beside the ground decals in decal.ts):
 *  - water: moving ripples with a lit, reflective surface, for ponds, the river, the marsh pools and the sea
 *  - mist: drifting ground fog that follows the hero and thickens with the weather and the place
 *  - aura: fire that rises around bosses and champions, and flares when they are enraged
 * All of them work in world space, so no texture or UV layout is needed, and they honour the scene's distance fog.
 */
import { Color3, Constants, Effect, Mesh, MeshBuilder, Scene, ShaderMaterial, Vector3 } from '@babylonjs/core';

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.6 + vnoise(p * 2.03 + 7.1) * 0.28 + vnoise(p * 4.1 + 3.7) * 0.12; }`;

const WORLD_VS = `
precision highp float;
attribute vec3 position; attribute vec2 uv;
uniform mat4 world; uniform mat4 worldViewProjection;
varying vec3 vPos; varying vec2 vUV;
void main() { vPos = (world * vec4(position, 1.0)).xyz; vUV = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }`;

Effect.ShadersStore.tlkWaterVertexShader = WORLD_VS;
Effect.ShadersStore.tlkWaterFragmentShader = `
precision highp float;
varying vec3 vPos;
uniform vec3 color; uniform vec3 eye; uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 fogColor; uniform float fogDensity; uniform float time;
${NOISE}
float height(vec2 p) { return fbm(p * 0.45 + vec2(time * 0.22, time * 0.15)) * 0.6 + fbm(p * 1.1 - vec2(time * 0.3, -time * 0.24)) * 0.4; }
void main() {
  vec2 p = vPos.xz; float e = 0.12;
  float h = height(p), hx = height(p + vec2(e, 0.0)), hz = height(p + vec2(0.0, e));
  vec3 N = normalize(vec3((h - hx) * 7.0, 1.0, (h - hz) * 7.0));
  vec3 toEye = eye - vPos; float dist = length(toEye); vec3 V = toEye / dist;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 deep = color * 0.16, shallow = color * 0.55 + vec3(0.0, 0.008, 0.01);
  vec3 sky = fogColor * 0.9 + vec3(0.005, 0.01, 0.015);
  vec3 col = mix(mix(deep, shallow, smoothstep(0.35, 0.8, h)), sky, fres * 0.6);
  vec3 H = normalize(normalize(sunDir) + V);
  col += sunColor * pow(max(dot(N, H), 0.0), 140.0) * 0.6;                       // the sun's glint
  col += vec3(0.5, 0.6, 0.6) * smoothstep(0.7, 0.78, h) * 0.02;                  // pale crests
  float f = exp(-pow(max(dist - 30.0, 0.0) * fogDensity, 2.0));                 // fog only takes water well beyond the hero's surroundings
  gl_FragColor = vec4(mix(fogColor, col, f), 0.93);
}`;

Effect.ShadersStore.tlkMistVertexShader = WORLD_VS;
Effect.ShadersStore.tlkMistFragmentShader = `
precision highp float;
varying vec3 vPos; varying vec2 vUV;
uniform vec3 color; uniform float density; uniform float time; uniform float layer;
${NOISE}
void main() {
  vec2 p = vPos.xz * 0.075 + layer * 13.7;
  float n = fbm(p + vec2(time * 0.035, time * 0.02) + fbm(p * 1.7 - time * 0.03) * 0.6);
  float wisps = smoothstep(0.34, 0.8, n);
  float edge = 1.0 - smoothstep(0.55, 1.0, length(vUV * 2.0 - 1.0));              // the sheet fades out before its border
  gl_FragColor = vec4(color, wisps * edge * density * 0.085);                     // added as light, so mist can only brighten what is under it
}`;

Effect.ShadersStore.tlkAuraVertexShader = WORLD_VS;
Effect.ShadersStore.tlkAuraFragmentShader = `
precision highp float;
varying vec3 vPos; varying vec2 vUV;
uniform vec3 color; uniform float power; uniform float time;
${NOISE}
void main() {
  float y = vUV.y, a = vUV.x * 6.2832;
  vec2 q = vec2(a * 1.6, y * 2.4 - time * (1.1 + power * 0.5));
  float n = fbm(q + vec2(sin(a) * 0.7, 0.0)) * 0.65 + fbm(q * 2.3 + 5.0) * 0.35;
  float edge = 0.30 + y * (0.75 - power * 0.25);
  float flame = smoothstep(edge, edge + 0.22, n);                                  // tongues thin out as they rise
  float foot = smoothstep(0.0, 0.05, y);
  vec3 col = mix(color * 0.9, color * 1.3 + vec3(0.25, 0.18, 0.05), flame * (1.0 - y));
  gl_FragColor = vec4(col, flame * foot * pow(1.0 - y, 1.4) * (0.5 + power * 0.3));
}`;

const now = () => performance.now() / 1000;
/** Every live material of these shaders gets the clock (and water the camera and the scene's fog) once a frame. */
const live = new Map<ShaderMaterial, boolean>(), hooked = new WeakSet<Scene>();
function animate(scene: Scene, m: ShaderMaterial, water = false) {
  live.set(m, water); m.onDisposeObservable.add(() => live.delete(m));
  if (hooked.has(scene)) return; hooked.add(scene);
  scene.onBeforeRenderObservable.add(() => {
    const t = now();
    for (const [mat, w] of live) {
      if (mat.getScene() !== scene) continue;
      mat.setFloat('time', t);
      if (w) { mat.setFloat('fogDensity', scene.fogDensity); mat.setColor3('fogColor', scene.fogColor); if (scene.activeCamera) mat.setVector3('eye', scene.activeCamera.globalPosition); }
    }
  });
}

/** Water for a flat mesh. The sun's direction and colour are read from the scene when it is drawn. */
export function makeWater(scene: Scene, color: Color3, sunDir: Vector3, sunColor: Color3): ShaderMaterial {
  const m = new ShaderMaterial('water', scene, 'tlkWater', {
    attributes: ['position', 'uv'], uniforms: ['world', 'worldViewProjection', 'color', 'eye', 'sunDir', 'sunColor', 'fogColor', 'fogDensity', 'time'], needAlphaBlending: true,
  });
  m.backFaceCulling = false; m.setColor3('color', color); m.setColor3('sunColor', sunColor); m.setVector3('sunDir', sunDir.scale(-1));
  m.setFloat('time', 0); m.setFloat('fogDensity', scene.fogDensity); m.setColor3('fogColor', scene.fogColor); m.setVector3('eye', Vector3.Zero());
  animate(scene, m, true);
  return m;
}

export interface Mist { sheets: Mesh[]; mats: ShaderMaterial[]; density: number }
/** Two sheets of drifting ground fog. Move them with the hero and set `density` (0 clear .. 1 thick). */
export function makeMist(scene: Scene): Mist {
  const sheets: Mesh[] = [], mats: ShaderMaterial[] = [];
  [0.3, 0.8].forEach((y, k) => {
    const mesh = MeshBuilder.CreateGround('mist', { width: 110, height: 110 }, scene); mesh.position.y = y; mesh.isPickable = false;
    const m = new ShaderMaterial('mist', scene, 'tlkMist', { attributes: ['position', 'uv'], uniforms: ['world', 'worldViewProjection', 'color', 'density', 'time', 'layer'], needAlphaBlending: true });
    m.backFaceCulling = false; m.disableDepthWrite = true; m.alphaMode = Constants.ALPHA_ADD; m.setFloat('layer', k); m.setFloat('density', 0);
    m.setFloat('time', 0); m.setColor3('color', Color3.White()); animate(scene, m);
    mesh.material = m; sheets.push(mesh); mats.push(m);
  });
  return { sheets, mats, density: 0 };
}

/** A sleeve of fire to stand around a great foe (parent it to the foe; one unit tall and wide before scaling). */
export function makeAura(scene: Scene, color: Color3): { mesh: Mesh; mat: ShaderMaterial } {
  const mesh = MeshBuilder.CreateCylinder('aura', { height: 3.4, diameterTop: 2.7, diameterBottom: 2, tessellation: 24, cap: Mesh.NO_CAP }, scene);
  const mat = new ShaderMaterial('aura', scene, 'tlkAura', { attributes: ['position', 'uv'], uniforms: ['world', 'worldViewProjection', 'color', 'power', 'time'], needAlphaBlending: true });
  mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.alphaMode = Constants.ALPHA_ADD; mat.setColor3('color', color); mat.setFloat('power', 0);
  mat.setFloat('time', 0); animate(scene, mat);
  mesh.material = mat; mesh.isPickable = false; mesh.position.y = 1.7;
  mesh.onDisposeObservable.add(() => mat.dispose());
  return { mesh, mat };
}
