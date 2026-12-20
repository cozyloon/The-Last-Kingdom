import type { Item } from '../game/data';

/**
 * A drawn picture for every kind of item, so no two kinds look alike in the bag.
 * The shape comes from the item's base name; the metal, gem and glow come from its rarity.
 */
const METAL = ['#c9ced6', '#9cc8ff', '#d2a4ff', '#ffc76e'];
const SHADE = ['#7f8794', '#4a7fd0', '#8748c9', '#d07a1c'];
const GEM = ['#6fb7a0', '#4f9dff', '#c56bff', '#ff5a2a'];
const GOLD = '#d9b45a', WOOD = '#8a5a2c', DARK = '#1b1612', CLOTH = '#a03a2a', HIDE = '#7b6a55';

type Draw = (m: string, s: string, g: string) => string;
const o = `stroke="${DARK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"`;
const torso = 'M14 11 L20 7 Q24 12 28 7 L34 11 L39 19 L33 22 L33 41 L15 41 L15 22 L9 19 Z';
const cord = `<path d="M10 6 Q24 30 38 6" fill="none" stroke="${WOOD}" stroke-width="1.6"/>`;
// weapons are drawn upright and then tilted
const tilt = (body: string) => `<g transform="rotate(40 24 24)">${body}</g>`;

const DRAW: Record<string, Draw> = {
  /* ---------- weapons ---------- */
  'Kastane': (m, s, g) => tilt(`<path d="M22 34 Q20 18 27 5 Q30 18 27 34 Z" fill="${m}" ${o}/><path d="M24.5 32 Q24 18 26.5 9" fill="none" stroke="${s}" stroke-width="1"/>
    <path d="M18 34 H31 Q33 37 30 37 H19 Q16 37 18 34Z" fill="${GOLD}" ${o}/><rect x="22.5" y="37" width="4" height="6" fill="${WOOD}" ${o}/>
    <path d="M19 37 Q14 42 22 45" fill="none" stroke="${GOLD}" stroke-width="1.8"/><circle cx="24.5" cy="45" r="2.6" fill="${GOLD}" ${o}/><circle cx="24.5" cy="45" r="1" fill="${g}"/>`),
  'Kandyan Sword': (m, s, g) => tilt(`<path d="M21.5 34 V9 L24 3 L26.5 9 V34 Z" fill="${m}" ${o}/><path d="M24 6 V33" stroke="${s}" stroke-width="1.2"/>
    <rect x="14" y="33.5" width="20" height="3.2" rx="1.4" fill="${GOLD}" ${o}/><rect x="22.3" y="36.7" width="3.4" height="7" fill="${WOOD}" ${o}/><circle cx="24" cy="45" r="2.2" fill="${g}" ${o}/>`),
  'Keteriya Axe': (m, s) => tilt(`<rect x="22.6" y="6" width="3" height="39" rx="1.3" fill="${WOOD}" ${o}/>
    <path d="M25.6 9 Q39 8 38 20 Q37 27 25.6 24 Z" fill="${m}" ${o}/><path d="M36 12 Q38 18 35 23" fill="none" stroke="${s}" stroke-width="1.3"/>
    <path d="M22.6 12 L17 15.5 L22.6 19 Z" fill="${s}" ${o}/><rect x="21.8" y="38" width="4.6" height="2.4" fill="${GOLD}" ${o}/>`),
  'Ilukkola Spear': (m, s) => tilt(`<rect x="22.9" y="15" width="2.2" height="31" rx="1" fill="${WOOD}" ${o}/>
    <path d="M24 1 Q30 9 24 18 Q18 9 24 1 Z" fill="${m}" ${o}/><path d="M24 3 V17" stroke="${s}" stroke-width="1.1"/><rect x="21.8" y="17" width="4.4" height="3" fill="${GOLD}" ${o}/>`),
  'Ancient Kaduwa': (m, s) => tilt(`<path d="M20 34 V12 Q20 4 28 3 V34 Z" fill="${m}" ${o}/><path d="M22.4 31 V12 Q22.6 8 25 6.5" fill="none" stroke="${s}" stroke-width="1.2"/>
    <path d="M17 34 H31 V37 H17 Z" fill="${SHADE[0]}" ${o}/><rect x="22" y="37" width="4" height="8" fill="${WOOD}" ${o}/><path d="M22 39.5 H26 M22 42 H26" stroke="${DARK}" stroke-width="0.9"/>`),
  'Patisthana Lance': (m, s, g) => tilt(`<rect x="23" y="13" width="2" height="33" rx="1" fill="${WOOD}" ${o}/>
    <path d="M24 0.5 L27.2 10 L24 14 L20.8 10 Z" fill="${m}" ${o}/><path d="M23 14 Q14 14 15 20 Q18 17 23 17.5 Z M25 14 Q34 14 33 20 Q30 17 25 17.5 Z" fill="${s}" ${o}/>
    <path d="M25 20 Q31 23 28 30 Q27 25 25 24 Z" fill="${g}" ${o}/>`),
  'Urumi Blade': (m, s) => tilt(`<path d="M24 36 Q24 28 30 26 Q38 23 36 15 Q34 8 26 9 Q19 10 19 16 Q19 21 24 21 Q28 21 28 17" fill="none" stroke="${DARK}" stroke-width="5" stroke-linecap="round"/>
    <path d="M24 36 Q24 28 30 26 Q38 23 36 15 Q34 8 26 9 Q19 10 19 16 Q19 21 24 21 Q28 21 28 17" fill="none" stroke="${m}" stroke-width="3" stroke-linecap="round"/>
    <path d="M24 34 Q24.5 28 30.5 25.5" fill="none" stroke="${s}" stroke-width="0.9"/><rect x="20.5" y="35.5" width="7" height="2.6" rx="1" fill="${GOLD}" ${o}/><rect x="22.3" y="38" width="3.4" height="7" fill="${WOOD}" ${o}/>`),
  'Lion-Hilt Sabre': (m, s, g) => tilt(`<path d="M22 35 Q21 20 33 5 Q36 22 27 35 Z" fill="${m}" ${o}/><path d="M24.5 33 Q25 21 32 10" fill="none" stroke="${s}" stroke-width="1.1"/>
    <path d="M18 35 H31 L29.5 38 H19.5 Z" fill="${GOLD}" ${o}/><rect x="22.5" y="38" width="4" height="4" fill="${WOOD}" ${o}/>
    <path d="M20 42 H29 L30 46 Q24.5 49 19 46 Z" fill="${GOLD}" ${o}/><circle cx="22.4" cy="44.6" r="0.9" fill="${g}"/><circle cx="26.6" cy="44.6" r="0.9" fill="${g}"/>`),

  /* ---------- armour ---------- */
  "Warrior's Sash": (m, s, g) => `<path d="M9 9 L17 6 L41 36 L33 41 Z" fill="${CLOTH}" ${o}/><path d="M12 10 L36 39 M15 8 L39 37" stroke="${m}" stroke-width="1.3"/>
    <path d="M33 34 L42 44 L36 44 L34 40 L31 45 L27 42 Z" fill="${CLOTH}" ${o}/><circle cx="33.5" cy="35.5" r="3.4" fill="${GOLD}" ${o}/><circle cx="33.5" cy="35.5" r="1.3" fill="${g}"/>`,
  'Bronze Scale Coat': (m, s) => `<path d="${torso}" fill="#a8763a" ${o}/>${[16, 22, 28, 34].map((y, r) => [17, 22, 27, 32].map((x) => `<path d="M${x - 2.5 + (r % 2) * 2.5 - 1.2} ${y} q2.5 4.4 5 0" fill="${m}" stroke="${DARK}" stroke-width="0.8"/>`).join('')).join('')}
    <path d="M20 7 Q24 12 28 7" fill="none" stroke="${s}" stroke-width="1.6"/>`,
  'Royal Guard Plate': (m, s, g) => `<path d="${torso}" fill="${m}" ${o}/><path d="M24 12 V40 M16 24 Q24 30 32 24" fill="none" stroke="${s}" stroke-width="1.4"/>
    <path d="M24 15 L29 20 L24 27 L19 20 Z" fill="${GOLD}" ${o}/><circle cx="24" cy="20.5" r="1.8" fill="${g}"/><path d="M9 19 L14 11 L16.5 21 Z M39 19 L34 11 L31.5 21 Z" fill="${GOLD}" ${o}/>`,
  'Temple Guardian Mail': (m, s) => `<path d="${torso}" fill="${s}" ${o}/>${[17, 22, 27, 32, 37].map((y, r) => [18, 22, 26, 30].map((x) => `<circle cx="${x + (r % 2) * 2}" cy="${y}" r="1.9" fill="none" stroke="${m}" stroke-width="1"/>`).join('')).join('')}
    <path d="M18 8.5 Q24 15 30 8.5 L32 12 Q24 20 16 12 Z" fill="${GOLD}" ${o}/>`,
  'Elephant-Hide Vest': (m, s, g) => `<path d="M14 9 L20 7 L23 22 L23 41 L14 41 L13 22 L10 18 Z M34 9 L28 7 L25 22 L25 41 L34 41 L35 22 L38 18 Z" fill="${HIDE}" ${o}/>
    <path d="M16 13 V38 M32 13 V38" stroke="${m}" stroke-width="1" stroke-dasharray="2 2"/><path d="M23 26 H25 M23 31 H25 M23 36 H25" stroke="${GOLD}" stroke-width="2"/>
    <circle cx="18.5" cy="30" r="1.6" fill="${g}" ${o}/><circle cx="29.5" cy="30" r="1.6" fill="${g}" ${o}/>`,
  'Lacquered Cuirass': (m, s) => `<path d="${torso}" fill="#7a1f1a" ${o}/><path d="M15 22 H33 M15 27 H33 M15 32 H33 M15 37 H33" stroke="${DARK}" stroke-width="1.3"/>
    <path d="M15.6 24.5 H32.4 M15.6 29.5 H32.4 M15.6 34.5 H32.4" stroke="${m}" stroke-width="1.4"/><path d="M10 18.6 L14.6 11.6 M38 18.6 L33.4 11.6" stroke="${GOLD}" stroke-width="2"/>
    <path d="M20 7.4 Q24 12 28 7.4" fill="none" stroke="${GOLD}" stroke-width="1.6"/>`,
  'Kingsguard Harness': (m, s, g) => `<path d="${torso}" fill="#3a3530" ${o}/><path d="M15 12 L33 40 M33 12 L15 40" stroke="${WOOD}" stroke-width="4.2"/><path d="M15 12 L33 40 M33 12 L15 40" stroke="${m}" stroke-width="1" stroke-dasharray="1.5 2.5"/>
    <circle cx="24" cy="26" r="5.4" fill="${GOLD}" ${o}/><circle cx="24" cy="26" r="2.6" fill="${g}" ${o}/><rect x="14" y="36.5" width="20" height="3.4" fill="${WOOD}" ${o}/><rect x="22" y="36" width="4" height="4.4" fill="${GOLD}" ${o}/>`,

  /* ---------- amulets ---------- */
  'Naga Stone Amulet': (m, s, g) => `${cord}<path d="M24 22 Q33 22 33 31 Q33 40 24 40 Q16 40 16 33 Q16 27 22 27 Q27 27 27 32 Q27 35 24 35" fill="none" stroke="${DARK}" stroke-width="5.4" stroke-linecap="round"/>
    <path d="M24 22 Q33 22 33 31 Q33 40 24 40 Q16 40 16 33 Q16 27 22 27 Q27 27 27 32 Q27 35 24 35" fill="none" stroke="#3f8f4f" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="24" cy="22" r="3" fill="${m}" ${o}/><circle cx="24" cy="34.6" r="2" fill="${g}" ${o}/>`,
  'Moonstone Charm': (m, s, g) => `${cord}<path d="M30 20 A11 11 0 1 0 30 40 A8.5 8.5 0 1 1 30 20 Z" fill="${m}" ${o}/><circle cx="30" cy="30" r="4.6" fill="#e9f1ff" ${o}/><circle cx="28.6" cy="28.6" r="1.4" fill="${g}"/>`,
  'Yaksha Tooth Talisman': (m, s, g) => `${cord}<rect x="19" y="19" width="10" height="4.4" rx="1.4" fill="${GOLD}" ${o}/><path d="M20 23.4 H28 Q29 33 24 44 Q21 35 20 23.4 Z" fill="#efe6cf" ${o}/>
    <path d="M22.4 26 Q22.6 33 24 38" fill="none" stroke="${s}" stroke-width="1"/><circle cx="24" cy="21.2" r="1.3" fill="${g}"/>`,
  'Lotus Seal': (m, s, g) => `${cord}<circle cx="24" cy="30" r="12" fill="${s}" ${o}/><circle cx="24" cy="30" r="9.6" fill="none" stroke="${GOLD}" stroke-width="1.2"/>
    ${[-56, -28, 0, 28, 56].map((a) => `<path d="M24 37 Q19.5 30 24 22 Q28.5 30 24 37 Z" fill="${a === 0 ? '#ffd0e0' : '#f39ab8'}" stroke="${DARK}" stroke-width="0.9" transform="rotate(${a} 24 37)"/>`).join('')}
    <circle cx="24" cy="36" r="1.6" fill="${g}"/>`,
  'Relic of the Old Kings': (m, s, g) => `${cord}<path d="M14 40 H34 V36 H14 Z" fill="${GOLD}" ${o}/><path d="M16 36 Q16 24 24 24 Q32 24 32 36 Z" fill="${m}" ${o}/>
    <rect x="21.4" y="19.4" width="5.2" height="4.6" fill="${GOLD}" ${o}/><path d="M24 12 L26 19.4 H22 Z" fill="${GOLD}" ${o}/><circle cx="24" cy="31" r="2.4" fill="${g}" ${o}/>`,
};
const BASE_NAMES = Object.keys(DRAW);
const FALLBACK: Record<string, string> = { weapon: 'Kandyan Sword', armor: 'Royal Guard Plate', amulet: 'Moonstone Charm' };

export function itemIcon(it: Item): string {
  const base = BASE_NAMES.find((b) => it.name.includes(b)) ?? FALLBACK[it.slot];
  const r = Math.min(3, Math.max(0, it.rarity));
  const glow = r >= 2 ? `<circle cx="24" cy="24" r="21" fill="${GEM[r]}" opacity="${r === 3 ? 0.22 : 0.14}"/>` : '';
  return `<svg class="ii" viewBox="0 0 48 48" aria-hidden="true">${glow}${DRAW[base](METAL[r], SHADE[r], GEM[r])}</svg>`;
}
