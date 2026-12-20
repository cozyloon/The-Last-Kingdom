/**
 * Comic panels that open each objective, so one scene leads into the next.
 *
 * One entry per story step, chapter by chapter (see story.ts). The first step of a chapter follows its prologue and the
 * two scenes that are themselves told as comics need no second one, so those entries are empty.
 */
import { lang } from './i18n';

const EN: string[][][] = [
  /* I · Anuradhapura */
  [
    [],
    ['Up the road the kilns have gone cold. Sumana the brickmaker stands by his unfinished wall and watches the dusk come on.'],
    ['Dusk. Out of the old battle lines they come, as they have for three nights, and go straight to the stupa works.', 'Tonight someone is standing in their way.'],
    ['The works fall quiet. Where the dead were cut down a second time they left their arms in a heap, west of the road.'],
    ['Two banners in one heap. There is an old soldier on the road north who held a ladder at Vijithapura. He will know what it means.'],
    ['West of the road stands the hall of pillars. A captain who died on the wall at Vijithapura has made his camp there, and he is still giving orders.'],
    ['The Captain is down. But his dead were digging for something under the relic chamber, and the pit at the foot of the Great Stupa is still open.'],
    ['The cracked stone answers. The ground shakes, and the guardian carved to watch over the stupa steps down to defend what is broken.'],
    ['The guardian lies still. What you saw beneath the stupa must go into the chronicle before the night is over.'],
  ],
  /* II · Sigiriya */
  [
    [],
    ['Below the rock lie the water gardens Kashyapa laid out. His palace guard still walks them, though not one of them draws breath.'],
    ['The gardens are quiet. By the ponds sits a woman with pigment still under her nails: Chitra, who painted the women in the clouds.'],
    ['An altar no servant may go near. West of the road, a king kept something from every eye but his own.'],
    ['In the boulder garden one of the old guard still keeps the Mirror Wall. He did not stop when he died, and he will not step aside.'],
    ['The Keeper falls. Behind him stands the vault where Kashyapa hid what he took from Anuradhapura.'],
    ['Hooves on the road. A rider comes up from the plain on a lathered horse, with news that cannot wait.'],
    ['The palace is empty; its king has gone down to his last battle.', 'Between the great paws of the lion, eighteen years of fear take shape and bar the stair.'],
    ['The lion is rubble. The fragment of the Seal is in your hands, and Venerable Dhammika waits at the foot of the rock.'],
  ],
  /* III · Polonnaruwa */
  [
    [],
    ['The great tank lies beside the city like a sea. At the sluices Devaka, who built the bund, no longer sleeps.'],
    ['Night on the bund. They walk up out of the shallows in the gear of soldiers, and they make for the sluice gates.'],
    ['The bund holds. Down by the road the falling water has given back a stone, cut with line after line of names.'],
    ['Village after village, name after name. Sumedha the council scribe, on the road north, has copied orders like these.'],
    ['The Warden of the Great Tank died at his desk in the council chamber. He is still at it, and the proof of what he did is in that room with him.'],
    ['The Warden\'s seat is empty at last. His papers lie where he left them.'],
    ['War drums roll from the royal palace. While the city looked to its water, the Exiled General came for the Seal.'],
    ['The drums are silent. Venerable Ananda waits at the city gate with a blank leaf.'],
  ],
  /* IV · Kandy */
  [
    [],
    ['The passes above the city were the kingdom\'s wall. Kiri Banda, who scouts them, has found that wall opened from the inside.'],
    ['On the upper paths the dead guards walk. They are not hunting the foreigners. They are hunting their own.'],
    ['The path is clear. A guide who is paid in a hurry is careless, and something lies dropped west of the road.'],
    ['What the guide dropped points west, to a stockade, and to the man who swore to hold the passes and sold them: the Oath-Breaker.'],
    ['The Oath-Breaker has answered for the passes. His stockade still keeps what he hid in it.'],
    ['A man in a foreign coat comes up the road with empty hands. A deserter from the Portuguese column, and he wants to talk.'],
    ['The king is on the road to Danture. In the audience hall the Commander of his own guard waits for word that he is dead.', 'The hall drums have begun to beat on their own.'],
    ['The hall is quiet and the treason is ended. Venerable Ratanapala must hear how deep it ran.'],
  ],
  /* V · Galle */
  [
    [],
    ['Under the walls of Galle the king\'s soldiers camp beside the allies who have just taken the fort. Ekanayake, their officer, knows what was promised and what was done.'],
    ['On the fort road the Company\'s clerks pick through a dead envoy\'s baggage, and the black tide brings drowned men up to join them.'],
    ['The road is open. The envoy\'s baggage lies torn apart west of the road, and not everything in it was worth stealing.'],
    ['What the looters left behind points to the warehouses. Podi Nona, who works them, knows the Black Bastion and the man who keeps it.'],
    ['The warehouse yard, west of the road. The Captain of the Black Bastion changed his coat the night the wall fell, and he has never given anything up.'],
    ['The Captain will weigh no more cinnamon. Somewhere among his crates is the one he packed the fragment in.'],
    ['The tide turns black and climbs the rocks beneath the beacon. The Admiral of every crew this harbour drowned has come ashore for the Seal.'],
    ['The sea runs clear again. The fragment is yours to carry back to Venerable Sobhita.'],
  ],
  /* VI · Lankapura */
  [
    [],
    ['Shurpanakha\'s wound is an insult to the whole house of Lanka. Before the king flies, Queen Mandodari asks to be heard.'],
    ['On the landing ground the Dandu Monara spreads its wooden wings.', 'Ravana rises over the walls of Lankapura and turns toward the forest of Panchavati, where the princes keep their stronghold.'],
    ['The guard is broken. The princes are away in the forest, drawn off after a golden deer, and Sita stands alone at the hermitage door.'],
    [],
    [],
    ['Weeks pass. Then one of Rama\'s host crosses the sea in a single leap, finds Sita in the grove, and sets Lankapura alight as he goes.', 'His name is Hanuman, son of the wind.'],
    ['Half the city smoulders. In open court the king\'s brother Vibhishana rises to speak, when no one else dares.'],
    ['Vibhishana has gone over to Rama. And across the strait the Vanara have laid a bridge of stones, rock upon rock, to the southern shore.'],
    ['The first wave is thrown back, but the bridge still stands. In the hall of pillars sleeps the giant Kumbhakarna, the king\'s brother, who wakes only for war.'],
    ['Kumbhakarna went out and did not return. Indrajit, the king\'s son, fell to Lakshmana\'s arrows.', 'Now Lakshmana himself is inside the walls.'],
    ['Brothers, son and army are gone. Before the golden palace stands the prince whose wife was taken, bow in hand. Ravana goes out to meet him.'],
    ['Every tale has two sides. See the last day of the war through the eyes of Rama, who crossed a sea for Sita, with Hanuman at his side.'],
    ['The ten-crowned king has fallen, and Lanka mourns him. In the Ashoka grove, Sita is waiting.'],
  ],
];

const SI: string[][][] = [
  [
    [],
    ['පාර දිගේ ඉහළට යන විට ගඩොල් පෝරණු නිවී ගොස් ඇත. ගඩොල් කරුවා වන සුමන තම නිම නොවූ බිත්තිය අසල සිට සවස් යාමය එනතුරු බලා සිටී.'],
    ['සවස් යාමය. පැරණි යුද පෙළවලින් ඔවුන් තුන් රැයක් තිස්සේ ආ ලෙසම පැමිණ කෙළින්ම ස්තූප වැඩබිමට යති.', 'අද රෑ ඔවුන්ගේ මග හරස් කර කෙනෙක් සිටී.'],
    ['වැඩබිම නිහඬ වෙයි. දෙවන වරටත් කපා දැමුණු මළවුන් තම ආයුධ පාරට බටහිරින් ගොඩ ගසා ගොස් ඇත.'],
    ['එකම ගොඩක ධජ දෙකක්. උතුරු පාරේ සිටින, විජිතපුරයේදී ඉණිමඟක් අල්ලා සිටි මහලු සෙබළා එහි තේරුම දනී.'],
    ['පාරට බටහිරින් කුලුනු ශාලාව පිහිටා ඇත. විජිතපුර පවුර මත මියගිය කපිතාන්වරයෙක් එහි කඳවුරු බැඳ තවමත් අණ දෙයි.'],
    ['කපිතාන් බිම වැටුණි. එහෙත් ඔහුගේ මළවුන් ධාතු ගර්භය යට යමක් හාරමින් සිටියහ. මහා ස්තූපය පාමුල වළ තවමත් විවෘතය.'],
    ['පැලුණු ගල පිළිතුරු දෙයි. පොළොව සෙලවෙයි. ස්තූපය රැකීමට නෙළූ මුරකරු බිඳුණු දෙය ආරක්ෂා කිරීමට බිමට බසී.'],
    ['මුරකරු නිසලව වැතිර සිටී. ස්තූපය යට ඔබ දුටු දෙය රැය ගෙවීමට පෙර වංශකතාවට ඇතුළත් විය යුතුය.'],
  ],
  [
    [],
    ['පර්වතයට පහළින් කාශ්‍යප තැනූ ජල උද්‍යාන පිහිටා ඇත. ඔහුගේ මාලිගා මුරකරුවන් තවමත් එහි ඇවිදිති. එහෙත් ඔවුන්ගෙන් එකෙකුවත් හුස්ම ගන්නේ නැත.'],
    ['උද්‍යාන නිහඬය. පොකුණු අසල නියපොතු යට තවමත් සායම් රැඳි කතක් හිඳී. ඇය වලාකුළු අතර කාන්තාවන් ඇඳි චිත්‍රා ය.'],
    ['කිසිදු සේවකයෙකුට ළං විය නොහැකි පූජාසනයක්. පාරට බටහිරින් රජෙක් තමාගේ ඇස හැර අන් සියලු ඇස්වලින් යමක් සඟවා තැබීය.'],
    ['ගල් උද්‍යානයේ පැරණි මුරකරුවෙක් තවමත් කැටපත් පවුර රකී. මිය ගිය පසුවත් ඔහු නතර නොවීය. ඔහු පසෙකට නොයනු ඇත.'],
    ['කැටපත් පවුරේ පාලකයා බිම වැටෙයි. ඔහුට පිටුපසින් කාශ්‍යප අනුරාධපුරයෙන් ගත් දේ සැඟවූ නිධන් ගබඩාව ඇත.'],
    ['පාරේ අශ්ව කුර හඬ. දහඩියෙන් තෙත් වූ අශ්වයෙකු පිට තැනිතලාවේ සිට අසරුවෙක් ප්‍රමාද කළ නොහැකි පුවතක් රැගෙන එයි.'],
    ['මාලිගාව හිස්ය. එහි රජු තම අවසන් සටනට බැස ගොස් ඇත.', 'සිංහයාගේ මහා පාද අතර, දහඅට වසරක බිය හැඩයක් ගෙන පියගැටපෙළ අවුරයි.'],
    ['සිංහයා සුන්බුන් වී ඇත. මුද්‍රාවේ කැබැල්ල ඔබ අතේය. පූජ්‍ය ධම්මික හිමියෝ පර්වතය පාමුල බලා සිටිති.'],
  ],
  [
    [],
    ['මහා වැව නගරය අසල මුහුදක් මෙන් පැතිර ඇත. වැව් බැම්ම තැනූ දේවක සොරොව්ව අසල තවදුරටත් නිදන්නේ නැත.'],
    ['වැව් බැම්ම මත රාත්‍රිය. ඔවුන් සෙබළ ඇඳුමින් නොගැඹුරු දියෙන් ගොඩ වී සොරොව් දොරටු වෙත යති.'],
    ['බැම්ම රැකුණි. පාර අසල බැස යන ජලය නම් පේළි පිට පේළි කෙටූ ගලක් ආපසු දී ඇත.'],
    ['ගමින් ගම, නමින් නම. උතුරු පාරේ සිටින සභා ලේකම් සුමේධ මෙවැනි නියෝග පිටපත් කර ඇත.'],
    ['මහා වැවේ භාරකරු මන්ත්‍රණ ශාලාවේ තම මේසය ළඟම මිය ගියේය. ඔහු තවමත් එහිය. ඔහු කළ දේට සාක්ෂි ඒ කාමරයේම ඇත.'],
    ['භාරකරුගේ අසුන අවසානයේ හිස් විය. ඔහුගේ ලියවිලි ඔහු තැබූ තැනම ඇත.'],
    ['රජ මාලිගාවෙන් යුද බෙර හඬ නැගෙයි. නගරය තම ජලය දෙස බලා සිටියදී පිටුවහල් කළ සෙන්පතියා මුද්‍රාව සොයා ආවේය.'],
    ['බෙර නිහඬය. පූජ්‍ය ආනන්ද හිමියෝ හිස් පුස්කොළයක් ඇතිව නගර දොරටුව අසල බලා සිටිති.'],
  ],
  [
    [],
    ['නගරයට ඉහළින් ඇති කඳු මං රාජධානියේ පවුර විය. ඒවා සෝදිසි කරන කිරි බණ්ඩා ඒ පවුර ඇතුළතින්ම විවෘත කර ඇති බව සොයාගෙන ඇත.'],
    ['ඉහළ මාවත්වල මළ මුරකරුවෝ ඇවිදිති. ඔවුන් දඩයම් කරන්නේ විදේශිකයන් නොවේ. තමන්ගේම මිනිසුන්ය.'],
    ['මාවත නිදහස්ය. හදිසියේ ගෙවීම් ලැබූ මඟ පෙන්වන්නා නොසැලකිලිමත්ය. පාරට බටහිරින් යමක් වැටී ඇත.'],
    ['මඟ පෙන්වන්නා අතහැර ගිය දෙය බටහිර කොටුවක් දෙසට යොමු වෙයි. කඳු මං රකින බවට දිවුරා ඒවා විකුණූ මිනිසා එහි සිටී. ඔහු දිවුරුම් කඩ කළා ය.'],
    ['දිවුරුම් කඩ කළා කඳු මං ගැන වගකීම ගෙවා ඇත. ඔහු සැඟවූ දෙය තවමත් ඔහුගේ කොටුවේ ඇත.'],
    ['විදේශීය කබායක් ඇඳි මිනිසෙක් හිස් අතින් පාර දිගේ එයි. ඔහු පෘතුගීසි සේනාවෙන් පැන ආවෙකි. ඔහුට කතා කිරීමට අවශ්‍යය.'],
    ['රජු දන්තුරේ මාවතේ සිටී. රාජ සභා ශාලාවේ ඔහුගේම මුර හමුදාවේ සෙන්පති රජු මළ බවට පුවත එනතුරු බලා සිටී.', 'ශාලාවේ බෙර තනිවම හඬන්නට පටන් ගෙන ඇත.'],
    ['ශාලාව නිහඬය. ද්‍රෝහිකම අවසන්ය. එය කෙතරම් ගැඹුරට ගියේදැයි පූජ්‍ය රතනපාල හිමියන්ට දැනගත යුතුය.'],
  ],
  [
    [],
    ['ගාලු පවුර යට රජුගේ සෙබළු, කොටුව දැන් අල්ලාගත් මිතුරු හමුදාව අසල කඳවුරු බැඳ සිටිති. ඔවුන්ගේ නිලධාරී ඒකනායක පොරොන්දු වූ දේත් සිදු වූ දේත් දනී.'],
    ['කොටු පාරේ සමාගමේ ලිපිකරුවෝ මළ දූතයෙකුගේ බඩු පීරති. කළු උදම් රළ ගිලුණු මිනිසුන්ද ඔවුන් වෙත ගෙන එයි.'],
    ['පාර විවෘතය. දූතයාගේ බඩු පාරට බටහිරින් ඉරා විසිරී ඇත. එහි තිබූ සියල්ල සොරකම් කිරීමට තරම් වටිනා නොවීය.'],
    ['කොල්ලකරුවන් අතහැර ගිය දෙය ගබඩා දෙසට යොමු වෙයි. එහි වැඩ කරන පොඩි නෝනා කළු බැස්ටියමත් එය පාලනය කරන මිනිසාත් දනී.'],
    ['පාරට බටහිරින් ගබඩා මිදුල. කළු බැස්ටියමේ කපිතාන් පවුර වැටුණු රැයේම පැත්ත මාරු කළේය. ඔහු කිසි දිනෙක කිසිවක් අත් හැර නැත.'],
    ['කපිතාන් තවත් කුරුඳු කිරන්නේ නැත. ඔහුගේ පෙට්ටි අතර කොතැනක හෝ ඔහු කැබැල්ල ඇසුරූ පෙට්ටිය ඇත.'],
    ['උදම් රළ කළු වී ප්‍රදීපාගාරය යට ගල් මතට නගියි. මේ වරාය ගිල්වූ සෑම නැවියෙකුගේම අද්මිරාල් මුද්‍රාව සොයා ගොඩ බැස ඇත.'],
    ['මුහුද යළි පිරිසිදුව ගලයි. කැබැල්ල පූජ්‍ය සෝභිත හිමියන් වෙත රැගෙන යාම ඔබ සතුය.'],
  ],
  [
    [],
    ['ශූර්පණඛාගේ තුවාලය මුළු ලංකා රජ පෙළපතටම කළ අවමානයකි. රජු පියාසර කිරීමට පෙර මන්දෝදරී බිසව තමාට සවන් දෙන ලෙස ඉල්ලයි.'],
    ['ගොඩබෑමේ පිටියේ දඬු මොණරය තම දැව පියාපත් විහිදුවයි.', 'රාවණ ලංකාපුර පවුරට ඉහළින් නැගී, කුමාරවරුන්ගේ බලකොටුව ඇති පංචවටී වනය දෙසට හැරෙයි.'],
    ['මුරය බිඳී ඇත. කුමාරවරු රන් මුවෙකු පසුපස වනයට ගොස් සිටිති. සීතා අසපුවේ දොර ළඟ තනිවම සිටී.'],
    [],
    [],
    ['සති ගණනක් ගෙවී යයි. ඉන්පසු රාමගේ සේනාවේ එකෙක් එක පිම්මකින් මුහුද තරණය කර, උයනේදී සීතා සොයාගෙන, යන අතරතුර ලංකාපුරයට ගිනි තබයි.', 'ඔහුගේ නම හනුමාන්. සුළඟේ පුත්‍රයා ය.'],
    ['නගරයෙන් අඩක් දුම් දමයි. කිසිවෙකු කතා කිරීමට නොහැකි මොහොතේ රජුගේ සොහොයුරු විභීෂණ රාජ සභාව මැද නැගී සිටියි.'],
    ['විභීෂණ රාමගේ පැත්තට ගොස් ඇත. සමුද්‍ර සන්ධිය හරහා වානරයෝ ගලින් ගල තබා දකුණු වෙරළ දක්වා පාලමක් බැඳ ඇත.'],
    ['පළමු රැල්ල පලවා හැරිණි. එහෙත් පාලම තවමත් පවතී. යුද්ධයට පමණක් අවදි වන, රජුගේ සොහොයුරු යෝධ කුම්භකර්ණ කුලුනු ශාලාවේ නිදයි.'],
    ['කුම්භකර්ණ පිටත්ව ගියේය, ආපසු ආවේ නැත. රජුගේ පුත් ඉන්ද්‍රජිත් ලක්ෂ්මණගේ ඊතලවලට ගොදුරු විය.', 'දැන් ලක්ෂ්මණම පවුර ඇතුළත සිටී.'],
    ['සොහොයුරෝද පුත්‍රයාද සේනාවද නැත. රන් මාලිගාව ඉදිරියේ, බිරිඳ පැහැරගනු ලැබූ කුමාරයා දුන්න අතැතිව සිටී. රාවණ ඔහු හමුවීමට පිටතට යයි.'],
    ['සෑම කතාවකටම පැති දෙකක් ඇත. සීතා වෙනුවෙන් මුහුදක් තරණය කළ රාමගේ ඇසින්, හනුමාන් පසෙකින් සිටියදී, යුද්ධයේ අවසන් දිනය බලන්න.'],
    ['දස හිස් රජු ඇද වැටී ඇත. ලංකාව ඔහු වෙනුවෙන් ශෝක වෙයි. අශෝක උයනේ සීතා බලා සිටී.'],
  ],
];

/** The panels that open scene `stage` of chapter `ch`, in the player's language; empty when there are none. */
export const cutFor = (ch: number, stage: number): string[] => (lang === 'si' ? SI : EN)[ch]?.[stage] ?? [];

/** The opening of the whole game, shown once before the first chapter's own prologue. */
const INTRO_EN = [
  'Long before its kings, the island of Lanka was not a quiet place. Something older than its mountains slept beneath it, and it did not sleep well.',
  'The first people to reach these shores bound it under a ring of stone and script. They called the binding the Seal, and they swore that someone would always stand watch over it.',
  'The Watch kept no army and no throne. It kept a chronicle: one Keeper in every age, writing down what the island did to itself. For every wound the island gave itself was a crack in the Seal.',
  'Kingdoms rose and burned. The Watch thinned to a handful of monks and a book of palm leaves, and most who heard its name took it for a story.',
  'Now the dead are walking, and the chronicle has named one more blade for the Watch. The name it gives is yours.',
];
const INTRO_SI = [
  'රජවරුන්ට බොහෝ කලකට පෙර ලංකා දිවයින නිසල තැනක් නොවීය. එහි කඳුවලටත් වඩා පැරණි යමක් ඒ යට නිදා සිටියේය. ඒ නින්ද සුවපත් එකක් නොවීය.',
  'මේ වෙරළට පළමුව පැමිණි මිනිසුන් එය ගලින් හා අකුරින් කළ වළල්ලක් යට බැඳ තැබූහ. ඔවුන් ඒ බැඳීමට මුද්‍රාව යැයි නම් තැබූ අතර, කවුරුන් හෝ සැමවිටම එය රැක බලා සිටින බවට දිවුරූහ.',
  'මුරයට සේනාවක් හෝ සිංහාසනයක් නොවීය. එයට තිබුණේ වංශකතාවකි. සෑම යුගයකම එක් භාරකරුවෙක් දිවයින තමාටම කරගත් දේ ලියා තැබීය. දිවයින තමාටම කරගත් සෑම තුවාලයක්ම මුද්‍රාවේ පැල්මක් වූ බැවිනි.',
  'රාජධානි නැගී දැවී ගියේය. මුරය භික්ෂූන් අතළොස්සකට හා පුස්කොළ පොතකට සීමා විය. එහි නම ඇසූ බොහෝ දෙනා එය කතන්දරයක් යැයි සිතූහ.',
  'දැන් මළවුන් ඇවිදිති. වංශකතාව මුරය සඳහා තවත් එක් කඩුවක් නම් කර ඇත. එය දෙන නම ඔබේ නමයි.',
];
export const intro = (): string[] => (lang === 'si' ? INTRO_SI : INTRO_EN);
