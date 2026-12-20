/**
 * Language support: English (the source) and Sinhala.
 * Every piece of text is looked up by its English wording, so untranslated text simply stays English.
 * The long story text is separate, in story.si.ts.
 */
export type Lang = 'en' | 'si';
const KEY = 'the-last-kingdom-lang';
let stored: string | null = null;
try { stored = localStorage.getItem(KEY); } catch { /* storage unavailable */ }
export const lang: Lang = stored === 'si' ? 'si' : 'en';

/** Switching language reloads the page so every screen is rebuilt in it. */
export function setLang(l: Lang) {
  if (l === lang) return;
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  location.reload();
}

/** Translate; {0}, {1}… are filled from args. */
export function tr(s: string, ...args: (string | number)[]): string {
  let o = lang === 'si' ? SI[s] ?? s : s;
  args.forEach((a, i) => { o = o.split(`{${i}}`).join(String(a)); });
  return o;
}

/** Item names are built from a base and a rarity prefix or suffix. */
export function itemName(name: string): string {
  if (lang === 'en') return name;
  if (name.endsWith(' of the First Kings')) return tr('{0} of the First Kings', tr(name.slice(0, -19)));
  if (name.startsWith('Royal ')) return tr('Royal {0}', tr(name.slice(6)));
  if (name.startsWith('Blessed ')) return tr('Blessed {0}', tr(name.slice(8)));
  return tr(name);
}

/** Translates the text that is written straight into index.html. */
export function translatePage() {
  document.documentElement.lang = lang;
  if (lang === 'en') return;
  document.body.classList.add('si');
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const k = (n.nodeValue ?? '').replace(/\s+/g, ' ').trim();
    if (k && SI[k]) n.nodeValue = ` ${SI[k]} `;
  }
  for (const el of document.querySelectorAll<HTMLElement>('[title]')) el.title = tr(el.title);
  for (const el of document.querySelectorAll<HTMLInputElement>('[placeholder]')) el.placeholder = tr(el.placeholder);
  document.title = tr('The Last Kingdom');
}

const SI: Record<string, string> = {
  /* ---- title and menus ---- */
  'The Last Kingdom': 'අවසන් රාජධානිය',
  'A Sri Lankan dark fantasy action RPG': 'ශ්‍රී ලාංකේය අඳුරු මනඃකල්පිත ක්‍රියාදාම ක්‍රීඩාවක්',
  'Play': 'ක්‍රීඩා කරන්න', 'Continue': 'දිගටම යන්න', 'Choose your hero': 'ඔබේ වීරයා තෝරන්න', 'Co-op': 'සාමූහික ක්‍රීඩාව',
  'Start over (erase progress)': 'මුල සිට අරඹන්න (ප්‍රගතිය මැකේ)',
  'Language': 'භාෂාව',
  'Chapter {0} · {1}, {2} · {3}': '{0} වන පරිච්ඡේදය · {1}, {2} · {3}',
  'An ancient seal beneath the island is breaking.': 'දිවයින යට ඇති පැරණි මුද්‍රාවක් බිඳෙමින් පවතී.',
  'Loading heroes {0}/{1}…': 'වීරයන් පූරණය වෙමින් {0}/{1}…',
  'Move': 'ගමන', 'Attack': 'පහර', 'Talk / examine': 'කතා කිරීම / පරීක්ෂාව', 'Skills': 'කුසලතා', 'Dodge': 'මඟහැරීම', 'Potion': 'ඖෂධය',
  'Bag': 'මල්ල', 'Map': 'සිතියම', 'Zoom': 'විශාලනය', 'Attack and skills': 'පහර සහ කුසලතා',
  'hold left mouse': 'වම් මූසික බොත්තම ඔබාගෙන', 'wheel': 'රෝදය', 'left stick': 'වම් පාලකය', 'right buttons (auto-aim)': 'දකුණු බොත්තම් (ස්වයංක්‍රීය ඉලක්කය)',
  'Name': 'නම', 'Skin': 'සම', 'Cloth': 'ඇඳුම', 'Colour': 'වර්ණය', 'Metal': 'ලෝහ', 'Helm': 'හිස්වැසුම', 'Cape': 'සළුව', 'Shield': 'පලිහ', 'Done': 'හරි',
  'Skills: {0}': 'කුසලතා: {0}',
  'Co-op party': 'සාමූහික කණ්ඩායම',
  "Up to four heroes share one world. The host's chapter and quests lead the party; everyone keeps their own loot.":
    'වීරයන් හතර දෙනෙකු දක්වා එකම ලෝකයක ක්‍රීඩා කළ හැකිය. සත්කාරකයාගේ පරිච්ඡේදය සහ මෙහෙයුම් කණ්ඩායම මෙහෙයවයි; සෑම කෙනෙකුටම තමන්ගේම කොල්ලය හිමිවේ.',
  'Server': 'සේවාදායකය', 'Host a party': 'කණ්ඩායමක් අරඹන්න', 'Join': 'එක්වන්න', 'Back': 'ආපසු', 'CODE': 'කේතය',
  'Start the server first with: npm run server': 'පළමුව සේවාදායකය අරඹන්න: npm run server',
  'Connecting…': 'සම්බන්ධ වෙමින්…',
  'point to spend': 'වැය කිරීමට ලකුණක්', 'points to spend': 'වැය කිරීමට ලකුණු', 'per rank': '(මට්ටමකට)', 'Now': 'දැන්', 'At rank 1': 'පළමු මට්ටමේදී',
  'Click a slot to place {0} there.': '{0} තැබීමට තැනක් ඔබන්න.', 'Learn a skill, then click a slot to place it on your bar.': 'කුසලතාවක් ඉගෙන, එය තීරුවට දැමීමට තැනක් ඔබන්න.',
  'Spend {0} more points to open': 'විවෘත කිරීමට තව ලකුණු {0}ක් වැය කරන්න', 'Tier open · {0} points spent': 'ස්ථරය විවෘතයි · ලකුණු {0}',
  'Passives are always active.': 'නිත්‍ය බල සැමවිටම ක්‍රියාත්මකයි.', 'Your basic attack is always on the left mouse button.': 'මූලික පහර සැමවිටම වම් මවුස් බොත්තමේ ඇත.',
  'Once learned it goes on your skill bar.': 'ඉගෙන ගත් පසු එය කුසලතා තීරුවට එක් වේ.', 'On your skill bar: {0}': 'කුසලතා තීරුවේ: {0}', 'Not on your skill bar. Click a slot above to place it.': 'කුසලතා තීරුවේ නැත. තැබීමට ඉහළ තැනක් ඔබන්න.',
  'Click a skill to select it · right-click to spend a point quickly': 'තේරීමට කුසලතාවක් ඔබන්න · ඉක්මනින් ලකුණක් වැය කිරීමට දකුණු ක්ලික් කරන්න',
  'A melee strike that hits every foe in front of you.': 'ඔබ ඉදිරියේ සිටින සෑම සතුරෙකුටම වදින සමීප පහරකි.',
  'Fires a bolt at the point you aim at.': 'ඔබ ඉලක්ක කරන තැනට හීයක් විදියි.',
  'Spin for a moment, striking everything around you again and again.': 'මොහොතක් කැරකෙමින් අවට සියල්ලට නැවත නැවත පහර දෙයි.',
  'Leap to the point you aim at and slam the ground, hitting all foes there.': 'ඉලක්ක කළ තැනට පැන බිමට පහර දී එහි සිටින සියලු සතුරන්ට හානි කරයි.',
  'Stuns nearby foes and raises your damage by 35% for 6 seconds.': 'අවට සතුරන් මුර්ඡා කර තත්පර 6ක් ඔබේ හානිය 35%කින් වැඩි කරයි.',
  'A piercing missile that passes through every foe in its path.': 'මඟ සිටින සෑම සතුරෙකු හරහාම යන විනිවිද යන ප්‍රහාරයකි.',
  'Looses seven missiles in a wide fan.': 'පුළුල් අවානක් ලෙස හී හතක් විදියි.',
  'A shockwave around you that damages and briefly stuns.': 'ඔබ වටා හානි කර මොහොතකට මුර්ඡා කරන කම්පන තරංගයකි.',
  'Calls down a strike on the area you aim at after a short delay.': 'කෙටි ප්‍රමාදයකින් පසු ඉලක්ක කළ ප්‍රදේශයට පහරක් කැඳවයි.',
  'Heals 35% of your life, makes you untouchable for a moment and stuns foes close by.': 'ජීවයෙන් 35%ක් සුව කර, මොහොතකට ඔබව අනාරක්ෂිත නොවන ලෙස තබා, ළඟ සතුරන් මුර්ඡා කරයි.',
  'Mount': 'අශ්වයා', 'The stable': 'අශ්ව ගාල', 'Mounts': 'වාහන සතුන්', 'Pets': 'සුරතල් සතුන්', '(Z to mount and dismount)': '(නැඟීමට සහ බැසීමට Z)',
  'You fight from the saddle: attacks and skills do not dismount you. Your pet fetches the gold and potions you leave behind.': 'ඔබට අසු පිට සිටම සටන් කළ හැක: පහර දීම හෝ කුසලතා භාවිතය ඔබව බිමට බස්සවන්නේ නැත. ඔබේ සුරතලා ඔබ අතහැර යන රන් සහ ඖෂධ රැගෙන එයි.', 'old-mount-hint': 'පහරක් දීම හෝ පහරක් කෑම ඔබව බිමට බස්සවයි. ඔබ අතහැර යන රන් සහ ඖෂධ ඔබේ සුරතලා රැගෙන එයි.',
  'With you': 'ඔබ සමඟ', 'Take along': 'රැගෙන යන්න', 'Buy · {0} gold': 'මිලදී ගන්න · රන් {0}', 'Riding speed +{0}%': 'ගමන් වේගය +{0}%', 'Follows you and fetches gold and potions': 'ඔබ පසුපස එමින් රන් සහ ඖෂධ රැගෙන එයි',
  'Bay Stallion': 'දුඹුරු අශ්වයා', 'White Mare of the Hills': 'කඳුකරයේ සුදු වෙළඹ', 'Black Charger': 'කළු යුද අශ්වයා',
  'Village Dog': 'ගමේ බල්ලා', 'Mongoose': 'මුගටියා', 'Leopard Cub': 'දිවි පැටියා', 'Elephant Calf': 'ඇත් පැටියා',
  'the Stable Master': 'අශ්ව ගාල් පාලකයා', 'Keeper of horses and hounds': 'අශ්වයන්ගේ සහ සුනඛයන්ගේ භාරකරු', 'The runaway horse': 'පැන ගිය අශ්වයා', 'Calm the horse': 'අශ්වයා සන්සුන් කරන්න',
  'You have no mount yet': 'ඔබට තවම අශ්වයෙක් නැත', 'Your mount is not ready yet': 'ඔබේ අශ්වයා තවම සූදානම් නැත',
  'Side quest: speak with the stable master in the haven': 'අතුරු මෙහෙයුම: නවාතැනේ අශ්ව ගාල් පාලකයා සමඟ කතා කරන්න',
  "Side quest: find the runaway horse at the standing stones, east of the King's Road": 'අතුරු මෙහෙයුම: රජ මාවතට නැගෙනහිරින් ඇති සිටුවන ලද ගල් අසල පැන ගිය අශ්වයා සොයන්න',
  'Side quest: return to the stable master': 'අතුරු මෙහෙයුම: අශ්ව ගාල් පාලකයා වෙත ආපසු යන්න',
  "You there, traveller! The dead came over the palisade last night. My best horse bolted up the King's Road with the dog at his heels.": 'ඒයි, මගියා! ඊයේ රෑ මළවුන් වැට පැන ආවා. මගේ හොඳම අශ්වයා බල්ලාත් පසුපස දුවද්දී රජ මාවත දිගේ පැන ගියා.',
  'Which way did they run?': 'ඔවුන් දිව්වේ කොයි පැත්තටද?',
  'North, to the standing stones east of the road, before the river. The cursed prowl there now. Bring him back and he is yours to ride. I am too old to break him again.': 'උතුරට, ගඟට පෙර මාවතට නැගෙනහිරින් ඇති සිටුවන ලද ගල් වෙත. දැන් එහි ශාපලත්තු සැරිසරති. ඔහුව ආපසු ගෙනාවොත් ඔහු ඔබේ. යළි ඔහුව හීලෑ කරන්න මම මහලු වැඩියි.',
  "The standing stones, east of the King's Road, before the river. Mind the dead.": 'සිටුවන ලද ගල්, රජ මාවතට නැගෙනහිරින්, ගඟට පෙර. මළවුන්ගෙන් පරිස්සම් වන්න.',
  'By the Triple Gem, you found him! And that mutt too. Keep them both. They have chosen you.': 'තුනුරුවන්ගේ පිහිටයි, ඔබ ඔහුව සොයාගත්තා! ඒ බල්ලාත්. දෙන්නාම තියාගන්න. ඔවුන් ඔබව තෝරාගෙන.',
  'Remember: strike a blow from the saddle and you are on your feet again. And the dog will fetch the gold you miss.': 'මතක තියාගන්න: අසුපිටින් පහරක් දුන්නොත් ඔබ නැවත බිම. ඔබට මඟ හැරෙන රන් බල්ලා ගෙනත් දෙයි.',
  'If you ever want a faster horse or another companion, my stable is open to you. Here, for your trouble.': 'කවදා හෝ වේගවත් අශ්වයෙක් හෝ වෙනත් සහකරුවෙක් ඕනෑ නම්, මගේ ගාල ඔබට විවෘතයි. මෙන්න, ඔබේ වෙහෙසට.',
  'The bay stallion stamps and shivers among the stones. A village dog stands guard beneath him, hackles up.': 'දුඹුරු අශ්වයා ගල් අතර පා ගසමින් වෙව්ලයි. ගමේ බල්ලෙක් ලොම් කෙළින් කරගෙන ඔහු යට මුර කරයි.',
  'You hold out a hand. The dog sniffs it, then wags. The horse lowers his head and lets you take the rope.': 'ඔබ අත දිගු කරයි. බල්ලා එය ඉව කර වලිගය වනයි. අශ්වයා හිස නමා ඔබට කඹය ගන්නට ඉඩ දෙයි.',
  'You now have a mount and a companion. Press Z to mount or dismount.': 'දැන් ඔබට අශ්වයෙක් සහ සහකරුවෙක් සිටී. නැඟීමට හෝ බැසීමට Z ඔබන්න.',
  'The Haven': 'නවාතැන', "The King's Road": 'රජ මාවත', 'The Drowned Marsh': 'ගිලුණු වගුර', 'The Old City': 'පැරණි නගරය', 'The Sunken Vault': 'ගිලුණු ගුහාව',
  'The Whispering Jungle': 'මුමුණන වනය', 'The Dry Sands': 'වියළි වැලි තලාව', 'Jungle Hunter': 'වන දුනුවායා', 'Sand Raider': 'වැලි කොල්ලකරුවා', 'Dune Archer': 'වැලි කඳු දුනුවායා',
  'Log in': 'ඇතුල් වන්න', 'Register': 'ලියාපදිංචි වන්න', 'Log out': 'ඉවත් වන්න', 'Username': 'පරිශීලක නාමය', 'Password': 'මුරපදය',
  'Signed in as {0} · progress is saved to your account': '{0} ලෙස ඇතුල් වී ඇත · ප්‍රගතිය ඔබේ ගිණුමට සුරැකේ', 'Enter a username and a password': 'පරිශීලක නාමයක් සහ මුරපදයක් ඇතුළත් කරන්න',
  'Account created. Your progress is now saved to it.': 'ගිණුම සාදන ලදී. ඔබේ ප්‍රගතිය දැන් එහි සුරැකේ.', 'Could not save your progress, so you are still signed in. Try again.': 'ප්‍රගතිය සුරැකීමට නොහැකි විය, එබැවින් ඔබ තවමත් ඇතුල් වී සිටී. නැවත උත්සාහ කරන්න.',
  'The save server is not reachable': 'සුරැකුම් සේවාදායකයට සම්බන්ධ විය නොහැක', 'The save server had a problem. Try again': 'සුරැකුම් සේවාදායකයේ ගැටලුවක්. නැවත උත්සාහ කරන්න', 'Wrong username or password': 'පරිශීලක නාමය හෝ මුරපදය වැරදියි',
  'That username is taken': 'එම පරිශීලක නාමය දැනටමත් භාවිතයේ ඇත', 'Usernames are 3 to 20 letters, digits or _': 'පරිශීලක නාමය අකුරු, ඉලක්කම් හෝ _ 3–20 ක් විය යුතුය', 'Passwords are 8 to 100 characters': 'මුරපදය අක්ෂර 8–100 ක් විය යුතුය',
  'Too many attempts. Wait a few minutes': 'උත්සාහයන් වැඩියි. මිනිත්තු කිහිපයක් රැඳෙන්න', 'Accounts are not set up on this server': 'මෙම සේවාදායකයේ ගිණුම් සකසා නැත', 'Please log in again': 'කරුණාකර නැවත ඇතුල් වන්න',
  'Jungle Stalker': 'වන දඩයක්කාරයා', 'Grave Brute': 'සොහොන් යෝධයා', 'Bone Shaman': 'ඇට කට්ටඩියා', 'The Vault Warden': 'ගුහා ආරක්ෂකයා',
  'Weapons': 'ආයුධ', 'Amulets': 'සුර', 'Requires level {0}': 'මට්ටම {0} අවශ්‍යයි',
  'Rare': 'දුර්ලභ', 'Epic': 'වීර', 'Trader': 'වෙළෙන්දා', 'Trade with {0}': '{0} සමඟ ගනුදෙනු කරන්න',
  'Tilaka the Trader': 'තිලක වෙළෙන්දා', 'Kitti the Trader': 'කිත්ති වෙළෙන්දා', 'Vijaya the Trader': 'විජය වෙළෙන්දා', 'Banda the Trader': 'බණ්ඩා වෙළෙන්දා', 'Hendrik the Trader': 'හෙන්ඩ්‍රික් වෙළෙන්දා',
  'Wares': 'භාණ්ඩ', '(right-click or drag to your bag to buy)': '(මිලදී ගැනීමට දකුණු ක්ලික් කරන්න හෝ මල්ලට අදින්න)', 'Drag an item here to sell it': 'විකිණීමට භාණ්ඩයක් මෙතැනට අදින්න',
  'Right-click an item in your bag to sell it. What you sell stays on the stall, so you can buy it back.': 'මල්ලේ භාණ්ඩයක් විකිණීමට දකුණු ක්ලික් කරන්න. ඔබ විකුණන දේ කඩයේ රැඳෙන බැවින් නැවත මිලදී ගත හැක.',
  'Potions drop from enemies. Traders in every town buy your spare items and sell potions and gear.': 'ඖෂධ සතුරන්ගෙන් වැටේ. සෑම නගරයකම වෙළෙන්දෝ ඔබේ අමතර භාණ්ඩ මිලදී ගෙන ඖෂධ සහ ආයුධ විකුණති.',
  '{0} gold': 'රන් {0}', 'Costs {0} gold': 'මිල රන් {0}', 'right-click to buy': 'මිලදී ගැනීමට දකුණු ක්ලික්', 'right-click to sell': 'විකිණීමට දකුණු ක්ලික්',
  'not on the skill bar': 'කුසලතා තීරුවේ නැත', 'Skill bar': 'කුසලතා තීරුව', 'Take off the skill bar': 'කුසලතා තීරුවෙන් ඉවත් කරන්න', 'Put on {0}': '{0} මත තබන්න',
  'The skill bar is full · pick a slot for it in the skill tree': 'කුසලතා තීරුව පිරී ඇත · කුසලතා ගසෙන් ඊට තැනක් තෝරන්න',
  'Empty slot · put a skill here from the skill tree (K)': 'හිස් තැනකි · කුසලතා ගසෙන් (K) කුසලතාවක් මෙහි තබන්න',
  'Fully ranked': 'උපරිම මට්ටම', 'Rank up · 1 point': 'මට්ටම ඉහළ නංවන්න · ලකුණු 1', 'Learn · 1 point': 'ඉගෙන ගන්න · ලකුණු 1', 'Spend {0} points first': 'පළමුව ලකුණු {0}ක් වැය කරන්න', 'No skill points': 'කුසලතා ලකුණු නැත',
  'Each level gives one skill point. Pick a skill to learn it, rank it up, or put it on your skill bar.': 'සෑම මට්ටමකින්ම එක් කුසලතා ලකුණක් ලැබේ. කුසලතාවක් තෝරා එය ඉගෙන ගන්න, වැඩි දියුණු කරන්න, නැතහොත් කුසලතා තීරුවට දමන්න.',
  'Shield Slam': 'පලිහ පහර', 'Iron Guard': 'යකඩ රැකවරණය', 'Sky Hammer': 'අහස් මිටිය', 'Rain of Arrows': 'ඊතල වැස්ස', 'Forest Veil': 'වන සළුව', 'Caltrop Burst': 'කටු පිපිරුම',
  'Spirit Fan': 'ආත්ම අවාන', 'Mantra of Fury': 'කෝප මන්ත්‍රය', 'Serpent Coil': 'සර්ප දඟරය', 'Club Storm': 'මුගුරු කුණාටුව', 'Stone Hide': 'ගල් සම', 'Mountain Fall': 'කඳු කඩාවැටීම',
  'Skill tree': 'කුසලතා ගස', 'Skill tree (K)': 'කුසලතා ගස (K)', 'Skill points': 'කුසලතා ලකුණු', 'Reset skills': 'කුසලතා යළි සකසන්න', 'Skill': 'කුසලතාව',
  'Basic skill': 'මූලික කුසලතාව', 'Passive': 'නිත්‍ය බලය', 'Not learned': 'ඉගෙන නැත', 'Rank {0}/{1}': 'මට්ටම {0}/{1}', 'Next rank': 'ඊළඟ මට්ටම',
  'Click to spend a point': 'ලකුණක් වැය කිරීමට ඔබන්න', '{0} points spent': 'ලකුණු {0}ක් වැය කළ පසු', 'Start': 'ආරම්භය',
  '{0}% damage': 'හානිය {0}%', 'Cooldown {0}s': 'යළි භාවිතයට තත්පර {0}',
  'Each level gives one skill point. Spend points to learn skills, rank them up, and open deeper tiers.': 'සෑම මට්ටමකින්ම එක් කුසලතා ලකුණක් ලැබේ. කුසලතා ඉගෙනීමට, ඒවා වැඩි දියුණු කිරීමට සහ ගැඹුරු ස්ථර විවෘත කිරීමට ලකුණු වැය කරන්න.',
  'Level {0} · skill point gained (K)': 'මට්ටම {0} · කුසලතා ලකුණක් ලැබුණි (K)', 'You have {0} unspent skill points (K)': 'ඔබ සතුව වැය නොකළ කුසලතා ලකුණු {0}ක් ඇත (K)',
  'That skill is not learned yet (K)': 'ඒ කුසලතාව තවම ඉගෙන නැත (K)',
  "Lion's Heart": 'සිංහ හදවත', 'Sword Arm': 'කඩු අත', 'Battle Eye': 'සටන් ඇස', 'Steady Breath': 'ස්ථාවර හුස්ම', 'Shield Wall': 'පලිහ පවුර', 'March Drill': 'ගමන් පුහුණුව',
  'Forest Hardiness': 'වන දැඩි බව', 'Keen Arrows': 'තියුණු ඊතල', 'Hawk Eye': 'උකුසු ඇස', "Hunter's Calm": 'දඩයක්කරුගේ සන්සුන් බව', 'Light Step': 'සැහැල්ලු පියවර', "Deer's Pace": 'මුව ගමන',
  'Inner Light': 'අභ්‍යන්තර ආලෝකය', 'Burning Mantra': 'දැවෙන මන්ත්‍රය', 'Third Eye': 'තෙවන ඇස', 'Deep Meditation': 'ගැඹුරු භාවනාව', 'Spirit Shell': 'ආත්ම කවචය', 'Wind Walk': 'සුළං ගමන',
  'Mountain Blood': 'කඳු ලේ', 'Crushing Blows': 'පොඩි කරන පහර', "Giant's Bane": 'යෝධ නාශකයා', 'Slow Breath': 'මන්ද හුස්ම', 'Stone Skin': 'ගල් සම', 'Long Stride': 'දිගු පියවර',
  'Vigor': 'ජීව ශක්තිය', 'Ferocity': 'රෞද්‍රත්වය', 'Precision': 'නිරවද්‍යතාව', 'Flow of Prana': 'ප්‍රාණ ධාරාව', 'Iron Skin': 'යකඩ සම', 'Swiftness': 'ජවය',
  '+{0}% life': 'ජීවය +{0}%', '+{0}% damage': 'හානිය +{0}%', '+{0}% critical chance': 'තීරණාත්මක පහර අවස්ථාව +{0}%', '+{0}% prana regeneration': 'ප්‍රාණ ප්‍රතිජනනය +{0}%',
  '-{0}% damage taken': 'ලැබෙන හානිය -{0}%', '+{0}% movement speed': 'ගමන් වේගය +{0}%',
  'Game menu': 'ක්‍රීඩා මෙනුව', 'Resume': 'ක්‍රීඩාවට ආපසු', 'Settings': 'සැකසුම්', 'Controls': 'පාලන', 'Exit to main menu': 'ප්‍රධාන මෙනුවට පිටවන්න',
  'Leave party and exit': 'කණ්ඩායම හැර පිටවන්න', 'Master volume': 'ප්‍රධාන ශබ්දය', 'Music': 'සංගීතය', 'Sound effects': 'ශබ්ද ප්‍රයෝග', 'Menu (Esc)': 'මෙනුව (Esc)',
  'The game is paused.': 'ක්‍රීඩාව නවතා ඇත.', 'The party plays on while this menu is open.': 'මේ මෙනුව විවෘතව තිබියදීත් කණ්ඩායම ක්‍රීඩා කරයි.',
  'Create a party': 'කණ්ඩායමක් සාදන්න', 'Party name': 'කණ්ඩායමේ නම', 'Create party': 'කණ්ඩායම සාදන්න', 'Join a party': 'කණ්ඩායමකට එක්වන්න',
  'Show it in the list for anyone to join': 'ඕනෑම කෙනෙකුට එක්විය හැකි ලෙස ලැයිස්තුවේ පෙන්වන්න', 'Server address': 'සේවාදායක ලිපිනය',
  "{0}'s party": '{0}ගේ කණ්ඩායම',
  'No open parties right now. Create one and others will see it here.': 'දැනට විවෘත කණ්ඩායම් නැත. එකක් සාදන්න; අන් අයට එය මෙහි පෙනේ.',
  'Party server not reachable.': 'කණ්ඩායම් සේවාදායකයට සම්බන්ධ විය නොහැක.',
  'Could not reach the co-op server': 'සාමූහික ක්‍රීඩා සේවාදායකයට සම්බන්ධ විය නොහැක', 'That server address is not valid': 'ඒ සේවාදායක ලිපිනය වලංගු නැත',
  'Open the chest': 'පෙට්ටිය විවෘත කරන්න', 'You open the chest': 'ඔබ පෙට්ටිය විවෘත කළා', 'A royal chest! Treasure spills out': 'රාජකීය පෙට්ටියක්! නිධානය ගලා එයි',
  'Blocked': 'වැළැක්වීය', 'Miss': 'වැරදුණා',
  'No party with that code': 'ඒ කේතයෙන් කණ්ඩායමක් නැත', 'That party is full': 'ඒ කණ්ඩායම පිරී ඇත', 'The server is full. Try again shortly': 'සේවාදායකය පිරී ඇත. මඳ වේලාවකින් යළි උත්සාහ කරන්න',
  '{0}. Is the server running (npm run server)?': '{0}. සේවාදායකය ක්‍රියාත්මකද (npm run server)?',
  'Enter the four-letter party code from the host': 'සත්කාරකයා දුන් අකුරු හතරේ කණ්ඩායම් කේතය ඇතුළත් කරන්න',
  'You have fallen': 'ඔබ ඇද වැටුණා',
  'The ruins claim another hero. A tenth of your gold is lost.': 'නටබුන් තවත් වීරයෙකු ගිලගනී. ඔබේ රන්වලින් දහයෙන් එකක් අහිමි විය.',
  'Rise again at the gate': 'දොරටුව ළඟ යළි නැඟිටින්න',
  'The last chapter is written': 'අවසන් පරිච්ඡේදය ලියැවී ඇත',
  'The seal holds': 'මුද්‍රාව රැඳී සිටී',
  "From the first stupa to the last bastion, you have walked seventeen centuries of the island's wars and sent its dead back to rest. Beneath it all, something older still waits.":
    'පළමු ථූපයේ සිට අවසන් කොත්තලය දක්වා, ඔබ දිවයිනේ යුද්ධවල සියවස් දාහතක් හරහා ගමන් කර එහි මළවුන් යළි සැතපීමට යැවීය. ඒ සියල්ලට යටින්, ඊටත් පැරණි යමක් තවමත් බලා සිටී.',
  'Keep hunting': 'දඩයම දිගටම',
  'Inventory (I)': 'මල්ල (I)', 'Mute (M)': 'නිහඬ කරන්න (M)', 'Map (Tab)': 'සිතියම (Tab)', 'Healing potion': 'සුව කිරීමේ ඖෂධය',

  /* ---- HUD, inventory, map ---- */
  'Hero': 'වීරයා', 'Prana {0} · Level {1}': 'ප්‍රාණ {0} · මට්ටම {1}', '{0} prana': 'ප්‍රාණ {0}',
  'Equipment': 'ආයුධ සන්නාහ', 'Weapon': 'ආයුධය', 'Armor': 'සන්නාහය', 'Amulet': 'සුරය',
  'weapon': 'ආයුධය', 'armor': 'සන්නාහය', 'amulet': 'සුරය',
  'Drag an item to a slot to equip it, or onto another to swap. Right-click or double-tap equips.': 'භාණ්ඩයක් පැළඳීමට එය කොටුවකට අදින්න; මාරු කිරීමට වෙනත් භාණ්ඩයක් මතට අදින්න. දකුණු ක්ලික් හෝ දෙවරක් තට්ටු කිරීමෙන්ද පැළඳිය හැක.',
  'Drop here to sell': 'විකිණීමට මෙතැනට දමන්න', 'Sells for {0} gold': 'රන් {0}කට විකිණේ',
  'Buy healing potion · 25 gold': 'සුව කිරීමේ ඖෂධයක් මිලදී ගන්න · රන් 25',
  'Chapters': 'පරිච්ඡේද', "(travel through the island's history)": '(දිවයිනේ ඉතිහාසය හරහා ගමන් කරන්න)',
  'Chronicle': 'වංශකතාව', '(the story so far)': '(මෙතෙක් කතාව)',
  'Level': 'මට්ටම', 'Life': 'ජීවය', 'Damage': 'හානිය', 'Crit': 'තීරණාත්මක පහර', 'Gold': 'රන්', 'Potions': 'ඖෂධ',
  'you are here': 'ඔබ මෙහිය', 'locked': 'අගුළු දමා ඇත',
  'In a party, the host chooses the chapter.': 'කණ්ඩායමකදී පරිච්ඡේදය තෝරන්නේ සත්කාරකයාය.',
  'Nothing is written yet.': 'තවම කිසිවක් ලියැවී නැත.',
  'Now: {0}': 'දැන්: {0}', 'Equipped': 'පැළඳ සිටින', 'Empty': 'හිස්',
  '+{0} damage': 'හානිය +{0}', '+{0} armor': 'සන්නාහය +{0}', '+{0} life': 'ජීවය +{0}', '+{0}% crit': 'තීරණාත්මක පහර +{0}%',
  'Common': 'සාමාන්‍ය', 'Blessed': 'ආශීර්වාදිත', 'Royal': 'රාජකීය', 'Legendary': 'පුරාවෘත්තීය',
  'Blessed {0}': 'ආශීර්වාදිත {0}', 'Royal {0}': 'රාජකීය {0}', '{0} of the First Kings': 'පළමු රජුන්ගේ {0}',
  'continue': 'ඉදිරියට', 'close': 'වසන්න', 'Skip': 'මඟහරින්න',
  'Talk to {0}': '{0} සමඟ කතා කරන්න', 'Examine {0}': '{0} පරීක්ෂා කරන්න', 'You examine {0}': 'ඔබ {0} පරීක්ෂා කරයි',
  'The Chronicle': 'වංශකතාව',
  'Chapter complete': 'පරිච්ඡේදය අවසන්',
  'The Seal holds. Hunt on for relics, or revisit any age from your bag.': 'මුද්‍රාව රැඳී සිටී. ස්මාරක සොයා දඩයම දිගටම කරන්න; නැතහොත් ඔබේ මල්ලෙන් ඕනෑම යුගයකට යළි යන්න.',
  'The chronicle has turned its leaf. Step through the gate on the road to {0}.': 'වංශකතාව පත්‍රය පෙරළා ඇත. මාර්ගයේ ඇති දොරටුව හරහා {0} වෙත යන්න.',
  'Chapter complete. A gate opens to {0}': 'පරිච්ඡේදය අවසන්. {0} වෙත දොරටුවක් විවෘත වේ',
  'Chapter {0}': '{0} වන පරිච්ඡේදය',
  'Party code {0} · share it with your allies': 'කණ්ඩායම් කේතය {0} · එය ඔබේ මිතුරන්ට දෙන්න',
  'Not enough gold': 'රන් මදි', 'Not enough prana': 'ප්‍රාණ මදි', 'Level {0}': 'මට්ටම {0}',
  'Only the party host can lead the way through the gate': 'දොරටුව හරහා මඟ පෙන්විය හැක්කේ කණ්ඩායමේ සත්කාරකයාට පමණි',
  '{0} calls for aid': '{0} උදව් ඉල්ලා හඬගායි',
  '+{0} gold': 'රන් +{0}', '+1 potion': 'ඖෂධ +1', '+{0} xp': 'අත්දැකීම් +{0}',
  'Your bag is full': 'ඔබේ මල්ල පිරී ඇත', 'Equipped {0}': '{0} පැළඳුවා', 'Found {0}': '{0} හමු විය',
  'A hero has joined the party': 'වීරයෙක් කණ්ඩායමට එක් විය', '{0} has left the party': '{0} කණ්ඩායම හැර ගියේය',
  'The road is clear. Return when the story calls for steel.': 'මාර්ගය නිදහස්ය.',
  'Ambush!': 'සැඟවී පහර!',

  /* ---- chapters ---- */
  'Anuradhapura': 'අනුරාධපුරය', 'Sigiriya': 'සීගිරිය', 'Polonnaruwa': 'පොළොන්නරුව', 'Kandy': 'මහනුවර', 'Galle': 'ගාල්ල',
  'The Fallen Kingdom': 'බිඳ වැටුණු රාජධානිය', 'The Fortress of Blood': 'ලේ බලකොටුව', 'The Empire of Kings': 'රජුන්ගේ අධිරාජ්‍යය', 'The Colonial Coast': 'යටත්විජිත වෙරළ',
  'c. 140 BCE · Reign of Dutugamunu': 'ක්‍රි.පූ. 140 පමණ · දුටුගැමුණු රාජ්‍ය සමය',
  '477–495 CE · Reign of Kashyapa I': 'ක්‍රි.ව. 477–495 · පළමුවන කාශ්‍යප රාජ්‍ය සමය',
  '1153–1186 CE · Reign of Parakramabahu I': 'ක්‍රි.ව. 1153–1186 · මහා පරාක්‍රමබාහු රාජ්‍ය සමය',
  '1594 CE · The hill kingdom defies Portugal at Danture': 'ක්‍රි.ව. 1594 · දන්තුරේදී කඳුකර රාජ්‍යය පෘතුගීසීන්ට අභියෝග කරයි',
  '1640 CE · The Dutch take the fort from Portugal': 'ක්‍රි.ව. 1640 · ලන්දේසීන් පෘතුගීසීන්ගෙන් බලකොටුව අල්ලාගනී',
  'The dead walk the sacred city, and the stone guardian of the great stupa has turned on the living.': 'මළවුන් පූජනීය නගරයේ ඇවිදිති; මහා ථූපයේ ගල් මුරකරු ජීවතුන්ට එරෙහිව හැරී ඇත.',
  'A king who feared his own brother built a palace in the sky. His fear never left the rock.': 'තම සොහොයුරාට බිය වූ රජෙක් අහසේ මාලිගයක් තැනීය. ඔහුගේ බිය කිසිදා ඒ පර්වතය හැර ගියේ නැත.',
  'Not one drop of rain was to reach the sea unused. Now the great tank gives back its drowned.': 'එක වැහි බිඳක්වත් ප්‍රයෝජනයට නොගෙන මුහුදට නොයා යුතු විය. දැන් මහා වැව එහි ගිලුණවුන් ආපසු දෙයි.',
  'Mist hides the passes. The kingdom in the hills has never fallen, and something wants it to.': 'මීදුම දුර්ග සඟවයි. කඳුකරයේ රාජ්‍යය කිසිදා බිඳ වැටී නැත; එය බිඳ වැටෙනු දැකීමට යමක් කැමතිය.',
  'Cannon smoke over the ramparts, and a black tide that brings back every sailor the sea has taken.': 'පවුරු මත කාලතුවක්කු දුම; මුහුද ගත් සෑම නාවිකයෙකුම ආපසු ගෙනෙන කළු වඩදියක්.',

  /* ---- classes and skills ---- */
  'Warrior': 'රණශූරයා', 'Ranger': 'දුනුවායා', 'Mystic': 'ඍෂිවරයා', 'Giant Slayer': 'යෝධ ඝාතකයා',
  'Sword and shield. Tough, direct, and hard to kill.': 'කඩුව සහ පලිහ. ශක්තිමත්, සෘජු, මැරීමට අපහසු.',
  'Bow and speed. Fragile, fast, and deadly from range.': 'දුන්න සහ වේගය. දුර්වල, වේගවත්, දුර සිට මාරාන්තික.',
  'Spirit fire and old rites. Weak in body, ruinous in power.': 'ආත්ම ගින්න සහ පැරණි යාග. සිරුරෙන් දුර්වල, බලයෙන් විනාශකාරී.',
  'A great club and greater strength. Slow, crushing blows.': 'මහා මුගුරක් සහ ඊටත් මහා ශක්තියක්. සෙමින් වදින, පොඩිකර දමන පහර.',
  'Slash': 'කැපුම', 'Angam Whirl': 'අංගම් සුළිය', "Lion's Leap": 'සිංහ පිම්ම', "King's Roar": 'රාජ ගර්ජනාව', 'Guardian Flame': 'ආරක්ෂක ගින්න',
  'Arrow': 'ඊතලය', 'Fan of Arrows': 'ඊතල විහිදුම', 'Leopard Pounce': 'දිවි පිම්ම', "Hunter's Cry": 'දඩයක්කාර හඬ', 'Piercing Shot': 'විනිවිද යන ඊතලය', 'Roll': 'පෙරළීම',
  'Spirit Bolt': 'ආත්ම සරය', 'Naga Nova': 'නාග පිපිරුම', 'Falling Star': 'වැටෙන තරුව', 'Spirit Ward': 'ආත්ම ආරක්ෂාව', 'Cobra Fire': 'නයි ගින්න', 'Blink': 'අතුරුදන් පිම්ම',
  'Cleave': 'පැලුම', 'Earthshaker': 'පොළෝ කම්පනය', "Giant's Leap": 'යෝධ පිම්ම', 'War Cry': 'රණ හඬ', 'Boulder Throw': 'ගල් පහර',

  /* ---- enemies ---- */
  'Cursed Warrior': 'ශාපලත් රණශූරයා', 'Preta': 'ප්‍රේතයා', 'Yaksha Archer': 'යක්ෂ දුනුවායා', 'The Cursed Captain': 'ශාපලත් කපිතාන්',
  'Guardian of the Sacred Stupa': 'පූජනීය ථූපයේ මුරකරු',
  'Rock Sentinel': 'පර්වත මුරකරු', 'Fresco Wraith': 'සිතුවම් අවතාරය', 'Cursed Slinger': 'ශාපලත් කැටපෙල්කරු', 'Keeper of the Mirror Wall': 'කැටපත් පවුරේ මුරකරු',
  'The Lion of Kashyapa': 'කාශ්‍යපගේ සිංහයා',
  'Royal Revenant': 'රාජකීය මළ සෙබළා', 'Marsh Preta': 'වගුරු ප්‍රේතයා', 'Naga Cultist': 'නාග පූජකයා', 'Warden of the Great Tank': 'මහා වැවේ ආරක්ෂකයා',
  'The Exiled General': 'පිටුවහල් කළ සෙන්පති',
  'Fallen Kandyan Guard': 'වැටුණු උඩරට මුරකරු', 'Hill Spirit': 'කඳු අවතාරය', 'Rebel Marksman': 'කැරලිකාර වෙඩික්කරු', 'The Oath-Breaker': 'දිවුරුම් කඩකළා',
  'The Cursed Royal Commander': 'ශාපලත් රාජකීය සෙන්පති',
  'Black Tide Smuggler': 'කළු වඩදියේ ජාවාරම්කරු', 'Drowned Sailor': 'දියේ ගිලුණු නාවිකයා', 'Company Musketeer': 'සමාගමේ තුවක්කුකරු',
  'Captain of the Black Bastion': 'කළු කොත්තලයේ කපිතාන්', 'The Admiral of the Black Tide': 'කළු වඩදියේ අද්මිරාල්',

  /* ---- items ---- */
  'Kastane': 'කස්තානය', 'Kandyan Sword': 'උඩරට කඩුව', 'Keteriya Axe': 'කෙටේරිය', 'Ilukkola Spear': 'ඉලුක්කෝල හෙල්ලය', 'Ancient Kaduwa': 'පැරණි කඩුව',
  'Patisthana Lance': 'පටිස්ථාන හෙල්ලය', 'Urumi Blade': 'උරුමි කඩුව', 'Lion-Hilt Sabre': 'සිංහ මිට කඩුව',
  "Warrior's Sash": 'රණශූර පටිය', 'Bronze Scale Coat': 'ලෝකඩ කොරපොතු සන්නාහය', 'Royal Guard Plate': 'රාජකීය මුර සන්නාහය', 'Temple Guardian Mail': 'දේවාල මුර සන්නාහය',
  'Elephant-Hide Vest': 'ඇත් සම් කබාය', 'Lacquered Cuirass': 'ලාක්ෂා සන්නාහය', 'Kingsguard Harness': 'රජ මුර සන්නාහය',
  'Naga Stone Amulet': 'නාග මැණික් සුරය', 'Moonstone Charm': 'සඳකැන් සුරය', 'Yaksha Tooth Talisman': 'යක්ෂ දත් සුරය', 'Lotus Seal': 'නෙළුම් මුද්‍රාව',
  'Relic of the Old Kings': 'පැරණි රජුන්ගේ ස්මාරකය',
  'Open parties': 'විවෘත කණ්ඩායම්', 'Full': 'පිරී ඇත', 'Players in this party': 'මෙම කණ්ඩායමේ ක්‍රීඩකයින්', '{0} parties · {1} players online': 'කණ්ඩායම් {0} · ක්‍රීඩකයින් {1} දෙනෙක් සබැඳිව',
  'Playing as': 'ඔබගේ වීරයා', 'Change hero': 'වීරයා වෙනස් කරන්න', 'Search by party or host': 'කණ්ඩායම හෝ සත්කාරක නමින් සොයන්න', 'Quick join': 'ඉක්මනින් එක්වන්න', 'Join with a code': 'කේතයකින් එක්වන්න',
  'Private parties are not listed. Ask the host for the four-letter code.': 'පෞද්ගලික කණ්ඩායම් ලැයිස්තුවේ නොපෙන්වයි. අකුරු හතරේ කේතය සත්කාරකගෙන් ඉල්ලන්න.',
  'Online': 'සබැඳි', 'Offline': 'නොබැඳි', 'No party matches your search.': 'ඔබගේ සෙවුමට ගැලපෙන කණ්ඩායමක් නැත.', 'No open party to join right now. Create one!': 'දැන් එක්විය හැකි කණ්ඩායමක් නැත. එකක් සාදන්න!', 'Host: {0}': 'සත්කාරක: {0}', 'Refresh': 'නැවුම් කරන්න',
  'Lankapura': 'ලංකාපුරය', 'The Tale of Ravana': 'රාවණ කතාව', 'Before the chronicles · The legend of the Ramayana': 'වංශකතාවලට පෙර · රාමායණ ජනප්‍රවාදය',
  'You are Ravana, ten-crowned king of Lanka, master of the flying Dandu Monara. An army of the forest is coming for your island.': 'ඔබ ඔටුනු දහයක් පැළඳි ලංකාධිපති රාවණය, පියාසර කරන දඬු මොණරයේ අධිපතියාය. වනයේ සේනාවක් ඔබගේ දිවයින සොයා එයි.',
  'Vanara Warrior': 'වානර සෙබළා', 'Vanara Leaper': 'වානර පිම්මා', 'Vanara Rock-Thrower': 'ගල් විදින වානරයා', 'Guardian of Panchavati': 'පංචවටී මුරකරු', 'Hanuman, Son of the Wind': 'සුළඟේ පුත් හනුමාන්',
  'Lakshmana, the Unsleeping': 'නොනිදන ලක්ෂ්මණ', 'Rama, Prince of Ayodhya': 'අයෝධ්‍යාවේ රාම කුමරු', 'Rakshasa Guard': 'රාක්ෂ මුරකරු', 'Ravana, Ten-Crowned King of Lanka': 'ඔටුනු දහයක් පැළඳි ලංකාධිපති රාවණ',
  'Ravana': 'රාවණ', 'King of Lanka': 'ලංකාධිපති', 'Rama': 'රාම', 'Prince of Ayodhya': 'අයෝධ්‍යාවේ කුමරු',
  'You are Ravana, King of Lanka. Press Z to board the Dandu Monara and fly.': 'ඔබ ලංකාධිපති රාවණය. දඬු මොණරයට නැගී පියාසර කිරීමට Z ඔබන්න.',
  'The tale turns. You are Rama, and Hanuman fights at your side.': 'කතාව හැරෙයි. ඔබ රාමය; හනුමාන් ඔබ පසෙක සටන් කරයි.',
  'Rotate your phone': 'ඔබගේ දුරකථනය හරවන්න',
  'The Last Kingdom is played in landscape. Turn your phone sideways to continue.': 'මෙම ක්‍රීඩාව තිරස් තිරයෙන් ක්‍රීඩා කළ යුතුය. ඉදිරියට යාමට දුරකථනය හරස් අතට හරවන්න.',
};
