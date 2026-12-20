/**
 * The line each chapter's road takes between the Haven's gate and the waystation.
 *
 * Every chapter shares the Haven in the south and the waystation and old city in the north, so the road is straight there
 * (x = 0). Between them it winds through its own set of waypoints: the x of the road at five places along the way, the
 * third being where it crosses the river. It runs straight through each waypoint, so the bridge always sits square on it.
 */
const WAY_Z = [-252, -230, -200, -166, -135, -105, -74];
const BENDS: number[][] = [
  [4, -5, 0, 6, -4],     // I    Anuradhapura: a gentle processional sweep
  [-7, 6, 9, -3, 7],     // II   Sigiriya: swings east to the river, then back
  [8, 8, -4, -8, 4],     // III  Polonnaruwa: hugs the east, then cuts west through the marsh
  [-8, -3, 8, 10, -5],   // IV   Kandy: a long climb eastward
  [6, -8, -7, 5, 9],     // V    Galle: west along the forest, east to the coast
  [-5, 8, 5, -9, -6],    // VI   Lankapura: a serpent's road
];
/** Where the river crossing is. */
export const BRIDGE_Z = WAY_Z[3];

/** The x of the middle of chapter `ch`'s road at `z`. */
export function roadX(ch: number, z: number): number {
  if (z <= WAY_Z[0] || z >= WAY_Z[6]) return 0;
  const b = BENDS[ch] ?? BENDS[0], xs = [0, ...b, 0];
  let i = 0; while (z > WAY_Z[i + 1]) i++;
  const t = (z - WAY_Z[i]) / (WAY_Z[i + 1] - WAY_Z[i]), s = t * t * (3 - 2 * t);
  return xs[i] + (xs[i + 1] - xs[i]) * s;
}
