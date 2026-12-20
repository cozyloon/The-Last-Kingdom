/**
 * Ground decals drawn by a small GLSL shader of the game's own: the pool that fills where a blow is about to land,
 * and the rune circle that marks an objective. They lie flat on the floor and are pulled toward the camera in depth,
 * so they never cut through it, and they hold a steady glow instead of flashing.
 */
import { Color3, Constants, Effect, Mesh, MeshBuilder, Scene, ShaderMaterial } from '@babylonjs/core';

Effect.ShadersStore.decalVertexShader = `
precision highp float;
attribute vec3 position; attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUV;
void main() { vUV = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }`;

Effect.ShadersStore.decalFragmentShader = `
precision highp float;
varying vec2 vUV;
uniform vec3 color; uniform float fill; uniform float time; uniform float mode; uniform float alpha;
void main() {
  vec2 p = vUV * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
  float a = atan(p.y, p.x);
  float rim = smoothstep(0.90, 0.95, r) * (1.0 - smoothstep(0.97, 1.0, r));
  float v;
  if (mode < 0.5) { // danger: a pool that fills from the centre as the blow comes
    float body = 0.14 + 0.10 * r;
    float grown = (1.0 - smoothstep(fill - 0.03, fill, r)) * 0.34;
    float front = smoothstep(fill - 0.10, fill, r) * (1.0 - smoothstep(fill, fill + 0.02, r)) * 0.55;
    float cracks = pow(abs(sin(a * 5.0 + r * 9.0 - time * 0.6)), 14.0) * 0.2 * r;
    v = body + grown + front + rim * 0.9 + cracks;
  } else if (mode > 1.5) { // shock: a ring of force racing outward from a great blow
    float d = r - fill;
    float ring = smoothstep(-0.24, 0.0, d) * (1.0 - smoothstep(0.0, 0.035, d));
    v = ring * (1.0 + 0.4 * sin(a * 18.0 + time * 9.0)) * 1.3 + (1.0 - smoothstep(0.0, fill, r)) * 0.03;
  } else { // mark: a slowly turning rune circle
    float inner = smoothstep(0.60, 0.63, r) * (1.0 - smoothstep(0.65, 0.68, r));
    float ticks = step(0.70, r) * step(r, 0.88) * pow(abs(sin(a * 12.0 + time * 0.5)), 24.0);
    float star = step(r, 0.6) * smoothstep(0.08, 0.45, r) * pow(abs(sin(a * 4.0 - time * 0.35)), 40.0);
    v = rim + inner * 0.7 + ticks * 0.6 + star * 0.45 + (1.0 - r) * 0.08;
  }
  gl_FragColor = vec4(color * (0.55 + v), clamp(v, 0.0, 1.0) * alpha);
}`;

export interface Decal { mesh: Mesh; mat: ShaderMaterial }

/** A flat circle of radius 1 (scale it to size). mode 0 is the danger pool, 1 the objective's rune circle, 2 a shockwave. */
export function makeDecal(scene: Scene, mode: 0 | 1 | 2, color: Color3): Decal {
  const mesh = MeshBuilder.CreateGround('decal', { width: 2, height: 2 }, scene);
  const mat = new ShaderMaterial('decal', scene, 'decal', { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'color', 'fill', 'time', 'mode', 'alpha'], needAlphaBlending: true });
  mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.zOffset = -4; mat.alphaMode = Constants.ALPHA_ADD;
  mat.setColor3('color', color); mat.setFloat('fill', 0); mat.setFloat('time', 0); mat.setFloat('mode', mode); mat.setFloat('alpha', 1);
  mesh.material = mat; mesh.isPickable = false; mesh.position.y = 0.07;
  return { mesh, mat };
}
