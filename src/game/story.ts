/**
 * The story of the five chapters.
 *
 * The kings, wars, dates and deeds named here follow the island's chronicles (the Mahavamsa and Culavamsa) and the
 * colonial record. The Watch, the Seal, the Keepers and every character you can speak to are invented, and so is
 * everything the dead do. One thread ties the ages together: the Seal weakens whenever the island wounds itself,
 * and the Keeper of each age hands the Watch's chronicle on to the next.
 */
export interface Line { who?: string; text: string }
export interface NpcDef {
  id: string; name: string; role: string; model: string; show: string[]; tint: [number, number, number];
  x: number; z: number; idle: string;
  /** The scenes (first, last) during which this person is present; absent means always. */
  when?: [number, number];
}
export interface ClueDef { id: string; name: string; x: number; z: number; text: string[] }
/** A figure of legend the player becomes for a scene. */
export type Role = 'ravana' | 'rama';
export type Step = (
  | { kind: 'talk'; npc: string; goal: string; lines: Line[] }
  | { kind: 'examine'; clue: string; goal: string; cine?: boolean }
  | { kind: 'kill'; count: number; goal: string }
  | { kind: 'elite' | 'boss'; goal: string; toast: string; enemy?: string; at?: { x: number; z: number } }
) & { as?: Role };
export interface Story { prologue: string[]; npcs: NpcDef[]; clues: ClueDef[]; steps: Step[]; epilogue: string[] }

import { lang } from './i18n';
import { roadX } from './road';
import { STORY_SI } from './story.si';

export const NARRATOR = 'The Chronicle';
const SAFFRON: [number, number, number] = [1, 0.62, 0.22];
const keeper = (id: string, name: string, idle: string): NpcDef => ({ id, name, role: 'Keeper of the Chronicle', model: 'Mage', show: [], tint: SAFFRON, x: -2.8, z: -279, idle });
const you = (text: string): Line => ({ who: 'You', text });

const STORY_EN: Story[] = [
  /* ------------------------------------------------------------------ I · Anuradhapura */
  {
    prologue: [
      'Anuradhapura, in the reign of Dutugamunu. A generation ago the king marched north from Ruhuna, took the fortress of Vijithapura, and met the old king Elara in single combat at the gates of this city.',
      'Elara fell, and the island was one kingdom. Now Dutugamunu is old, and he is raising the Great Stupa so that the war may be remembered for something other than its dead.',
      'But the dead have not agreed to be forgotten.',
    ],
    npcs: [
      keeper('keeper', 'Venerable Tissa', 'The chronicle is a promise to the dead that someone was watching.'),
      { id: 'mason', name: 'Sumana', role: 'Master brickmaker of the Great Stupa', model: 'Barbarian', show: [], tint: [0.95, 0.8, 0.6], x: 2.8, z: -272, idle: 'A stupa is only bricks until the relics go in. Then it is a mountain.' },
      { id: 'veteran', name: 'Abhaya', role: 'Veteran of Vijithapura', model: 'Knight', show: ['Knight_Cape'], tint: [0.8, 0.75, 0.7], x: 2.8, z: -64, idle: 'I held a ladder at Vijithapura. I still dream of the ditch.' },
    ],
    clues: [
      { id: 'arms', name: 'a heap of rusted arms', x: -9, z: -120, text: [
        'Spearheads and broken shields, dropped where the dead were cut down a second time.',
        'Half bear the lion of the king. Half bear the marks of Elara\'s host. These are not one army risen against another. They marched here together.',
      ] },
      { id: 'seal', name: 'a cracked stone beneath the stupa floor', x: 0, z: 17, text: [
        'Under the first course of bricks lies a slab far older than the city. No king\'s name is on it, only a ring of script worn almost smooth.',
        'A crack runs through the ring, fresh and still warm. Something below is pushing.',
      ] },
    ],
    steps: [
      { kind: 'talk', npc: 'keeper', goal: 'Speak with Venerable Tissa at the southern gate.', lines: [
        { text: 'You came. Good. I keep the chronicle of this city, and for three nights I have had nothing to write but the same line: the dead are walking.' },
        { text: 'They come at dusk, out of the old battle lines. They do not touch the monasteries. They go to the stupa works and they tear at the bricks.' },
        you('What do they want with an unfinished stupa?'),
        { text: 'That is what I need you to find out. Sumana the brickmaker has seen them closest. He is up the road, and he is frightened enough to be honest.' },
      ] },
      { kind: 'talk', npc: 'mason', goal: 'Ask Sumana the brickmaker what he has seen.', lines: [
        { text: 'The king wants the dome closed before he dies. Every man here knows it. We worked by torchlight, until they came.' },
        { text: 'They do not want the bricks. They throw them aside. They are digging. Down, under the relic chamber, as if something of theirs were buried there.' },
        { text: 'Clear them off my works and I will show you where. I am not going back up that road alone.' },
      ] },
      { kind: 'kill', count: 8, goal: 'Drive the dead from the stupa works' },
      { kind: 'examine', clue: 'arms', goal: 'Examine the arms the dead left behind, west of the road.' },
      { kind: 'talk', npc: 'veteran', goal: 'Take what you found to Abhaya, the old soldier on the road north.', lines: [
        { text: 'Both banners. Yes. I thought so.' },
        { text: 'When Elara fell, our king did a thing no one expected. He burned his enemy with honour, raised a tomb, and ordered that every procession pass it in silence. Kings were mourned.' },
        { text: 'The men were not. Ours and theirs, thousands, tipped into the ditches. The king himself could not sleep for it. The monks told him the weight was small. The dead, it seems, disagree.' },
        you('Who leads them?'),
        { text: 'A captain of ours who died on the wall at Vijithapura. He has made his camp in the hall of pillars, west of here. He was a hard man alive. Be careful.' },
      ] },
      { kind: 'elite', goal: 'Confront the Cursed Captain in the hall of pillars, west of the road.', toast: 'The Cursed Captain rises in the hall of pillars' },
      { kind: 'examine', clue: 'seal', goal: 'Find what the dead were digging for, at the foot of the Great Stupa.' },
      { kind: 'boss', goal: 'The stone guardian of the stupa has woken to defend the broken seal. Lay it to rest.', toast: 'The ground shakes. The Guardian has awoken' },
      { kind: 'talk', npc: 'keeper', goal: 'Return to Venerable Tissa with what lies beneath the stupa.', lines: [
        { text: 'A seal. Older than the city, older than the Teaching on this island. And the dead were not breaking it. They were drawn to the crack, like water to low ground.' },
        { text: 'I understand it now. It weakens when the island wounds itself. The war was a wound. The unmourned are how it bleeds.' },
        { text: 'We will chant for both armies, by name where we have names. And I will found a Watch, and write its first rule in the chronicle: when the crown is taken in blood, look to the Seal.' },
        { text: 'The king will not see his dome finished. His brother Saddhatissa will close it for him. You and I will not see what comes after either. But the Watch will, and it will know your face.' },
      ] },
    ],
    epilogue: [
      'Dutugamunu died with the Great Stupa in sight. Saddhatissa finished it, and for six hundred years Anuradhapura grew around it.',
      'The Watch kept its chronicle. In the fifth century it recorded a good king: Dhatusena, who drove out the invaders and built the great tank of Kala Wewa.',
      'Then it recorded his son Kashyapa, born of a lesser queen, who seized the throne, had his father walled up alive, and fled the holy city for a rock in the forest.',
      'The crown had been taken in blood. The Watch looked to the Seal, and went to Sigiriya.',
    ],
  },

  /* ------------------------------------------------------------------ II · Sigiriya */
  {
    prologue: [
      'Sigiriya, eighteen years after the death of Dhatusena. Kashyapa rules from a palace on top of the rock, reached through the jaws of a lion built of brick.',
      'His brother Moggallana, the rightful heir, fled to India as a boy. He has come back with an army.',
      'The Watch\'s chronicle says the Seal\'s oldest fragment was kept in the royal treasury at Anuradhapura. Kashyapa emptied that treasury when he left.',
    ],
    npcs: [
      keeper('keeper', 'Venerable Dhammika', 'Tissa\'s hand is on the first leaf. Mine is on the four hundredth. The rule has not changed.'),
      { id: 'painter', name: 'Chitra', role: 'Painter of the rock', model: 'Rogue', show: [], tint: [1, 0.85, 0.7], x: 2.8, z: -272, idle: 'I painted five hundred women on that rock. He never once looked at them.' },
      { id: 'scout', name: 'Senaka', role: 'Scout of Prince Moggallana', model: 'Knight', show: ['Knight_Helmet'], tint: [0.75, 0.85, 1], x: 2.8, z: -64, idle: 'The prince wants his father\'s city back, not this rock. Remember that when it is over.' },
    ],
    clues: [
      { id: 'jar', name: 'a sealed jar on a small altar', x: -9, z: -120, text: [
        'A plain clay jar of water, with fresh flowers laid before it. The seal on its stopper is Dhatusena\'s.',
        'When Kashyapa demanded his father\'s hidden treasure, the old king led him to Kala Wewa, cupped the water in his hands and said: this is all the wealth I have.',
        'The son who killed him for that answer has kept the water for eighteen years.',
      ] },
      { id: 'vault', name: 'an empty treasury vault', x: -21, z: -12, text: [
        'Chests from Anuradhapura, every one of them open. Gold and gems are scattered on the floor as though they were in the way.',
        'One niche is empty, its dust disturbed. The carved ring around it matches the script on the Seal. Someone carried the fragment up toward the lion stair.',
      ] },
    ],
    steps: [
      { kind: 'talk', npc: 'keeper', goal: 'Speak with Venerable Dhammika at the foot of the rock.', lines: [
        { text: 'So the chronicle was right about you. The first Keeper wrote that the Watch would know your face.' },
        { text: 'Kashyapa offered this rock\'s monks a monastery. They refused it: the gift of a man who killed his father. I am here because of what he stole, not what he offers.' },
        { text: 'The fragment of the Seal lay in the treasury at Anuradhapura. It is on this rock now, and the dead of the palace guard have begun to walk the gardens.' },
        { text: 'Chitra the painter worked inside for years. Clear the lower gardens and she may talk to you. She will not talk to me.' },
      ] },
      { kind: 'kill', count: 8, goal: 'Clear the dead sentinels from the water gardens' },
      { kind: 'talk', npc: 'painter', goal: 'Speak with Chitra, who painted the rock.', lines: [
        { text: 'He had me paint women among clouds, the whole western face. And he had the wall below polished until it shone like still water.' },
        { text: 'People say it was vanity. It was not. I saw him at night, alone at that wall, speaking to his own reflection. Asking it something. It never answered the way he wanted.' },
        { text: 'There is an altar off the road to the west that no servant is allowed near. And his treasure went to a vault in the boulder garden. One of the old guard still keeps the wall. He did not stop when he died.' },
      ] },
      { kind: 'examine', clue: 'jar', goal: 'Find the altar no servant may approach, west of the road.' },
      { kind: 'elite', goal: 'Break the Keeper of the Mirror Wall in the boulder garden to the west.', toast: 'The Keeper of the Mirror Wall stirs in the boulder garden' },
      { kind: 'examine', clue: 'vault', goal: 'Search the treasury vault the Keeper was guarding.' },
      { kind: 'talk', npc: 'scout', goal: 'A rider has come up the road. Hear his news.', lines: [
        { text: 'You are the Watch\'s blade? Then listen quickly. The armies meet on the plain today. Kashyapa has come down off his rock to fight on his elephant.' },
        { text: 'The palace is all but empty. Whatever you came for, it is behind the lion, and nothing living guards it now.' },
        you('And what guards it that is not living?'),
        { text: 'His fear. Eighteen years of it. It has the shape of the thing he built to keep his brother out.' },
      ] },
      { kind: 'boss', goal: 'Between the great paws, the Lion of Kashyapa bars the stair. Bring it down.', toast: 'A roar rolls down from the rock' },
      { kind: 'talk', npc: 'keeper', goal: 'Carry the fragment of the Seal back to Venerable Dhammika.', lines: [
        { text: 'You have it. And I have news from the plain, and I do not know whether to call it justice.' },
        { text: 'Kashyapa\'s elephant came to a marsh and turned aside to find firmer ground. His army saw their king turn and believed he was fleeing. They broke.' },
        { text: 'Left alone on the field, he drew his dagger and cut his own throat. Moggallana is king. He is taking the court home to Anuradhapura, and giving this rock to the monks.' },
        { text: 'So the fragment goes home as well. I will write it down: the wound was a father\'s murder, and it closed with a son\'s death. Tissa would have recognised it.' },
      ] },
    ],
    epilogue: [
      'Sigiriya became a monastery, and then a ruin with paintings on it. Anuradhapura was the capital again for five hundred years.',
      'It did not fall to its own kings. In 993 the Chola emperor\'s armies crossed from the mainland and sacked it; by 1017 the last king of the old city was a prisoner in India.',
      'The Watch carried its chronicle and the Seal\'s fragment south-east, to the garrison town the Cholas had made their seat: Polonnaruwa.',
      'In 1070 Vijayabahu drove the Cholas into the sea and kept Polonnaruwa as his capital. Then his heirs divided the island among themselves, and cousin made war on cousin for forty years.',
    ],
  },

  /* ------------------------------------------------------------------ III · Polonnaruwa */
  {
    prologue: [
      'Polonnaruwa, in the reign of Parakramabahu. He fought his cousins Gajabahu and Manabharana for the three kingdoms of the island, and he won all three.',
      'Now he is damming the rivers. The tanks of the old kings are being joined into one inland sea that will bear his name.',
      'The Watch has kept the Seal here since Anuradhapura burned. This year, for the first time in six centuries, the Keeper has written the old line: the dead are walking.',
    ],
    npcs: [
      keeper('keeper', 'Venerable Ananda', 'Three orders of monks in this city and they agree on nothing. The king means to make them one. I wish him patience.'),
      { id: 'engineer', name: 'Devaka', role: 'Master of the sluices', model: 'Barbarian', show: [], tint: [0.85, 0.9, 0.8], x: 2.8, z: -272, idle: 'A tank is a promise to people who are not born yet. I try to remember that when I am tired.' },
      { id: 'scribe', name: 'Sumedha', role: 'Scribe of the council chamber', model: 'Rogue', show: ['Rogue_Cape'], tint: [0.9, 0.85, 1], x: 2.8, z: -64, idle: 'I write what the council decides. I do not write what it costs. Nobody asks for that.' },
    ],
    clues: [
      { id: 'pillar', name: 'a boundary pillar pulled from the water', x: -9, z: -120, text: [
        'A village boundary stone, green with weed. The water rose over this village when the bund was closed.',
        'Scratched below the royal grant, in a rough hand, is a list of names. Men levied for the wars against Gajabahu and against Manabharana. None is marked as having come home.',
        'The drowned are not strangers. They are the levies of the unification, and their own fields are under the tank.',
      ] },
      { id: 'orders', name: 'a bundle of palm-leaf orders', x: -21, z: -12, text: [
        'The Warden\'s private letters. He sold exemptions from the levy to those who could pay and filled the ranks with those who could not.',
        'The last leaf is not his. It is from a general exiled after the rising in Ruhuna: "The king keeps an old stone under his palace that the dead answer to. Hold the tank. I will take the stone."',
      ] },
    ],
    steps: [
      { kind: 'talk', npc: 'keeper', goal: 'Speak with Venerable Ananda at the city gate.', lines: [
        { text: 'The chronicle said you would come when the line was written again. It has been a long time. Dhammika\'s leaf about Sigiriya has gone brown.' },
        { text: 'This is a great reign. I say so honestly. The king told his engineers that not one drop of rain should reach the sea without first serving man, and they are making it true.' },
        { text: 'But the island was sewn back together with a sword, and the Seal feels the stitches. Go to Devaka at the sluices. The dead are coming out of his water.' },
      ] },
      { kind: 'talk', npc: 'engineer', goal: 'Ask Devaka, master of the sluices, about the tank.', lines: [
        { text: 'We joined the tanks of the old kings into one. The bund is longer than a man can walk in a morning. I was proud of it until last month.' },
        { text: 'They walk up out of the shallows at night. Soldiers, by their gear. They go for the sluice gates, and if the gates jam in the rains the bund will go and half the city with it.' },
        { text: 'Get them off my bund. And look at what the water gave back, down by the road. I cannot read, but I know a grave marker when I see one.' },
      ] },
      { kind: 'kill', count: 10, goal: 'Clear the drowned from the bund' },
      { kind: 'examine', clue: 'pillar', goal: 'Examine the stone the water gave back, west of the road.' },
      { kind: 'talk', npc: 'scribe', goal: 'Take the names to Sumedha, the council scribe on the road north.', lines: [
        { text: 'Levy rolls. Yes, I know these villages. I copied the orders.' },
        { text: 'The king\'s wars needed men, and the Warden of the Great Tank was charged with finding them. He found them where it was cheapest. Then he was put in charge of the water that covered their homes.' },
        { text: 'He died at his desk in the council chamber, west of here. He is still at it. If there is proof of what he did, it is in that room with him.' },
      ] },
      { kind: 'elite', goal: 'Face the Warden of the Great Tank in the council chamber to the west.', toast: 'The Warden of the Great Tank takes his seat' },
      { kind: 'examine', clue: 'orders', goal: 'Search the Warden\'s papers in the council chamber.' },
      { kind: 'boss', goal: 'The Exiled General has come to the royal palace for the Seal. Stop him.', toast: 'War drums sound from the royal palace' },
      { kind: 'talk', npc: 'keeper', goal: 'Return to Venerable Ananda.', lines: [
        { text: 'The Seal is whole, and the names from that pillar are being read aloud at the Gal Vihara this evening. All of them.' },
        { text: 'The king has heard. He will not undo the tank, and he should not. But the levies\' families are to have land below the bund, watered first.' },
        { text: 'I will tell you what troubles me. All of this, the tanks, the peace, one order of monks, rests on one man. I have read the whole chronicle. I know what happens when such a man dies.' },
      ] },
    ],
    epilogue: [
      'Parakramabahu died in 1186. Within a generation the throne changed hands a dozen times.',
      'In 1215 Magha of Kalinga landed with an army, sacked Polonnaruwa, and burned its libraries. The people left the dry plains. The great tanks silted and the forest took the cities.',
      'The capital moved south and west, never staying long: Dambadeniya, Yapahuwa, Kurunegala, Gampola, Kotte. The Watch moved with it, carrying the chronicle and the Seal.',
      'In 1505 Portuguese ships put in at Colombo. Within ninety years they held the coast and the lowland kings were their clients. One kingdom was left, in the hills.',
    ],
  },

  /* ------------------------------------------------------------------ IV · Kandy */
  {
    prologue: [
      'Kandy, 1594. A Portuguese army under Pedro Lopes de Sousa has climbed the Balana pass and entered the hill capital.',
      'They have brought a girl with them: Kusumasana Devi, heir to the Kandyan throne, raised by the Portuguese and baptised Dona Catarina. They mean to crown her and rule through her.',
      'The king, Vimaladharmasuriya, has not given battle. He has gone into the forest with his men, and he is waiting.',
    ],
    npcs: [
      keeper('keeper', 'Venerable Ratanapala', 'From Anuradhapura to here, the chronicle has been carried on someone\'s back. It is heavier than it looks.'),
      { id: 'tracker', name: 'Kiri Banda', role: 'Scout of the hill passes', model: 'Rogue', show: ['Rogue_Cape'], tint: [0.8, 0.95, 0.8], x: 2.8, z: -272, idle: 'An army on a hill road is a snake in a pipe. You only have to wait at the end.' },
      { id: 'lascarin', name: 'Sampath', role: 'Lascarin who left the Portuguese ranks', model: 'Knight', show: [], tint: [1, 0.85, 0.75], x: 2.8, z: -64, idle: 'I carried their muskets for six years. I am done carrying.' },
    ],
    clues: [
      { id: 'purse', name: 'a purse dropped on the path', x: -9, z: -120, text: [
        'A leather purse of Portuguese silver, and with it a strip of cloth knotted in the pattern the hill scouts use to mark a safe path.',
        'Someone has been selling the passes. The knots are a chieftain\'s household pattern. His stockade is to the west.',
      ] },
      { id: 'shrine', name: 'a hidden shrine in the stockade', x: -21, z: -12, text: [
        'Behind the chieftain\'s rice store is a shrine to nothing in any temple. On it lies a rubbing, in charcoal, of a ring of script you have seen before.',
        'A note in the hand of the Commander of the palace guard: "The foreigners can have the girl and the crown. The old stone is in the audience hall. When the king is dead it answers to whoever holds it."',
      ] },
    ],
    steps: [
      { kind: 'talk', npc: 'keeper', goal: 'Speak with Venerable Ratanapala at the edge of the city.', lines: [
        { text: 'You find us in the last kingdom. Ananda feared what would follow his king, and he was right about all of it. I have the leaves.' },
        { text: 'The Portuguese hold the palace and a frightened girl. The king holds the forest. That is the better half of the bargain, in these hills.' },
        { text: 'But the Seal is stirring, and I cannot see the wound. An invader is not a wound. The island has had invaders. Look for what we are doing to ourselves. Start with Kiri Banda.' },
      ] },
      { kind: 'talk', npc: 'tracker', goal: 'Speak with Kiri Banda, scout of the passes.', lines: [
        { text: 'The foreigners came up Balana too easily. Our stakes were pulled, our rock-falls triggered early. Someone showed them where.' },
        { text: 'And the dead guards walk the upper paths. They are not hunting the Portuguese. They are hunting us.' },
        { text: 'Clear the path and look for anything dropped. A guide who is paid in a hurry is careless.' },
      ] },
      { kind: 'kill', count: 8, goal: 'Clear the dead guards from the upper paths' },
      { kind: 'examine', clue: 'purse', goal: 'Search the path west of the road for what the guide dropped.' },
      { kind: 'elite', goal: 'Make the Oath-Breaker answer for the passes, in the stockade to the west.', toast: 'The Oath-Breaker bars the stockade gate' },
      { kind: 'examine', clue: 'shrine', goal: 'Search the Oath-Breaker\'s stockade.' },
      { kind: 'talk', npc: 'lascarin', goal: 'A deserter from the Portuguese column is on the road. Hear him.', lines: [
        { text: 'Do not draw. I am finished with them. We all are.' },
        { text: 'Our commander was Jayavira, a lowlander, the best soldier they had. The Portuguese were shown a letter that made him a traitor, and they killed him in his tent. No trial.' },
        { text: 'By morning every lascarin in the column had gone over the hill. De Sousa has a few hundred Europeans left and he is retreating toward Danture. Your king is already on the road ahead of him.' },
        you('Then the kingdom is saved.'),
        { text: 'From them. I passed the audience hall. The palace guard has not marched to Danture. Their Commander is waiting for word that the king is dead.' },
      ] },
      { kind: 'boss', goal: 'The Commander of the guard holds the audience hall and the Seal. End his treason.', toast: 'The hall drums beat on their own' },
      { kind: 'talk', npc: 'keeper', goal: 'Return to Venerable Ratanapala.', lines: [
        { text: 'It is done at Danture. The column is destroyed and de Sousa is dying of his wounds. The girl they brought to be their queen was found on the field, unharmed.' },
        { text: 'The king will marry her. She will be queen of Kandy after all, as Kusumasana Devi, and nobody\'s puppet. He means to build a house for the Tooth Relic here, beside the hall.' },
        { text: 'So that was the wound. Not the Portuguese. A chieftain who sold a pass, a commander who wanted a throne, a letter forged against a loyal man. We will chant for Jayavira too.' },
        { text: 'The foreigners still hold every harbour. A king up here will want ships of his own to drive them out, and will have to borrow them. Write that down, I tell my novice. That is where the next leaf begins.' },
      ] },
    ],
    epilogue: [
      'The hill kingdom held. In 1638 King Rajasinha the Second destroyed another Portuguese army at Gannoruwa, and that same year signed a treaty with the Dutch East India Company.',
      'The Dutch would bring ships and guns and drive the Portuguese from the coast. The king would pay their costs in cinnamon, and the captured forts would be his.',
      'Batticaloa fell, then Trincomalee, then Negombo. In March 1640 a Dutch fleet under Willem Coster anchored off the strongest Portuguese fort in the south.',
      'The Watch sent the Seal\'s fragment down from the hills with the king\'s envoys, to be kept safe behind those walls once they were won. It reached Galle a day before the assault.',
    ],
  },

  /* ------------------------------------------------------------------ V · Galle */
  {
    prologue: [
      'Galle, March 1640. The Dutch have stormed the fort and the Portuguese garrison is dead or in chains. Kandyan soldiers fought beside the Company\'s men on the walls.',
      'By the treaty, the fort is now the king\'s. The Company\'s flag is the one flying over it.',
      'Smoke hangs over the ramparts. In the confusion the Watch\'s envoy was killed, and the Seal\'s fragment has gone missing in a town full of looters.',
    ],
    npcs: [
      keeper('keeper', 'Venerable Sobhita', 'Eighteen centuries of leaves. I have read them all twice. They are one story told five times.'),
      { id: 'envoy', name: 'Ekanayake', role: 'Officer of the Kandyan envoy', model: 'Knight', show: ['Knight_Cape'], tint: [1, 0.9, 0.7], x: 2.8, z: -272, idle: 'We bled on that wall beside them. I counted our dead myself.' },
      { id: 'peeler', name: 'Podi Nona', role: 'Cinnamon peeler of the fort', model: 'Rogue', show: [], tint: [1, 0.8, 0.65], x: 2.8, z: -64, idle: 'Portuguese, Dutch. The bark weighs the same on my back.' },
    ],
    clues: [
      { id: 'ledger', name: 'a Company cargo ledger', x: -9, z: -120, text: [
        'A clerk\'s ledger, dropped in the fighting. Bale after bale of cinnamon, entered against "expenses of the siege, owed by the King of Kandy".',
        'One line is in a different ink: "1 stone, carved, heathen, taken from a dead priest. Curiosity. To the Captain at the Black Bastion for valuation."',
      ] },
      { id: 'crate', name: 'a broken crate in the warehouse yard', x: -21, z: -12, text: [
        'Straw, splintered boards, and a hollow the shape of the fragment. The Captain had it crated for shipping.',
        'Wet footprints lead from the crate toward the sea wall and the beacon. Whoever took it came out of the water, and went back that way.',
      ] },
    ],
    steps: [
      { kind: 'talk', npc: 'keeper', goal: 'Speak with Venerable Sobhita outside the fort.', lines: [
        { text: 'You are late, and it is my fault. I sent the fragment down here to keep it from one war and delivered it into another.' },
        { text: 'My envoy is dead. The fragment is somewhere inside. And since last night the tide has been coming in black, and bringing sailors with it. Portuguese, Dutch, older ones. Every man this harbour ever drowned.' },
        { text: 'Ekanayake came down with the king\'s soldiers. He knows what was promised and what was done. Ask him.' },
      ] },
      { kind: 'talk', npc: 'envoy', goal: 'Speak with Ekanayake, the king\'s officer.', lines: [
        { text: 'The treaty is plain. We read it together, their admiral and our court. The forts they take are to be handed to the king.' },
        { text: 'This morning their commander told me the Company will garrison Galle "until the king has paid the costs of the war". He had the bill ready. It is more cinnamon than the island grows.' },
        { text: 'There is a saying going round the camp already. We gave away ginger and got pepper in exchange.' },
        { text: 'I cannot fight them. I have two hundred men and they have the guns. But I can tell you their clerks were looting the envoy\'s baggage by the west road. Start there.' },
      ] },
      { kind: 'kill', count: 10, goal: 'Cut through the looters and the drowned on the fort road' },
      { kind: 'examine', clue: 'ledger', goal: 'Search the looted baggage west of the road.' },
      { kind: 'talk', npc: 'peeler', goal: 'Ask Podi Nona, who works the warehouses, about the Black Bastion.', lines: [
        { text: 'The Captain at the Black Bastion? He was here under the Portuguese too. He changed his coat the night the wall fell. Men like that always know which door to stand by.' },
        { text: 'He weighs our cinnamon and writes down half. He has a yard full of crates to the west that go on no ship\'s list.' },
        { text: 'If he has your stone, it is in that yard. He will not give it up. He has never given anything up.' },
      ] },
      { kind: 'elite', goal: 'Take the Black Bastion\'s Captain in the warehouse yard to the west.', toast: 'The Captain of the Black Bastion draws steel' },
      { kind: 'examine', clue: 'crate', goal: 'Find the crate the Captain packed the fragment in.' },
      { kind: 'boss', goal: 'Beneath the beacon, the Admiral of the Black Tide has the Seal\'s fragment. Take it back.', toast: 'The tide turns black. The Admiral has come ashore' },
      { kind: 'talk', npc: 'keeper', goal: 'Bring the fragment to Venerable Sobhita.', lines: [
        { text: 'Whole. After all that, whole.' },
        { text: 'I have been reading while you fought. A war\'s dead left in a ditch. A father walled up by his son. Villages drowned by the men sent to protect them. A pass sold, a loyal man murdered on a forged letter. And now a fort won together and kept by one.' },
        { text: 'Tissa wrote that it weakens when the island wounds itself. In eighteen hundred years no Keeper has found a second cause.' },
        { text: 'The Company will not leave. I think others will come after it. The Watch will go on carrying the leaves, and when the line is written again, it will know your face.' },
      ] },
    ],
    epilogue: [
      'The Dutch kept Galle, and the cinnamon coast, for a hundred and fifty years. The British took the coast from them in 1796, and in 1815 the last kingdom in the hills.',
      'The island did not belong to itself again until 1948.',
      'The chronicle of the Watch has no last leaf. The Seal holds. For now, the dead are quiet.',
    ],
  },
  /* ------------------------------------------------------------------ VI · Lankapura (the legend of the Ramayana, told from Lanka) */
  {
    prologue: [
      'The oldest leaf of the chronicle is not history. It is the tale the island was telling long before anyone wrote it down, and the island tells it from its own side.',
      'Ravana, ten-crowned king of Lanka, ruled from a city of gold. He was a scholar, a healer, a player of the veena, and the master of the Dandu Monara: a great wooden peacock that flew.',
      'Across the sea, in the forest of Panchavati, the exiled prince Rama kept a stronghold with his wife Sita and his brother Lakshmana. There Lakshmana drew his blade on Ravana\'s sister and sent her home maimed.',
      'In this leaf you are Ravana. What you do next will be sung for three thousand years, and not kindly.',
    ],
    npcs: [
      { id: 'shurpanakha', name: 'Shurpanakha', role: "Ravana's sister", model: 'Mage', show: ['Mage_Cape'], tint: [0.75, 0.45, 0.9], x: -2.8, z: -279, idle: 'I went to them with open hands. Look what they sent back.' },
      { id: 'mandodari', name: 'Mandodari', role: 'Queen of Lanka', model: 'Mage', show: [], tint: [1, 0.75, 0.8], x: 2.8, z: -272, idle: 'A king can win every battle and still lose his house.' },
      { id: 'vibhishana', name: 'Vibhishana', role: "Ravana's youngest brother", model: 'Mage', show: ['Mage_Cape', 'Mage_Hat'], tint: [0.75, 0.7, 1], x: -2.8, z: -64, idle: 'I love my brother. That is why I must tell him when he is wrong.', when: [0, 7] },
      { id: 'indrajit', name: 'Indrajit', role: "Ravana's son, conqueror of Indra", model: 'Mage', show: ['2H_Staff', 'Mage_Cape'], tint: [0.5, 0.5, 1], x: 2.8, z: -64, idle: 'Father, give the word and I will bind their princes as I bound the king of the gods.', when: [0, 9] },
      { id: 'kumbhakarna', name: 'Kumbhakarna', role: "Ravana's brother, the sleeping giant", model: 'Barbarian', show: ['2H_Axe', 'Barbarian_Hat'], tint: [0.85, 0.6, 0.5], x: -24, z: -13, idle: '...', when: [0, 9] },
      { id: 'sita', name: 'Sita', role: 'Princess of Mithila', model: 'Mage', show: [], tint: [1, 0.85, 0.9], x: 30, z: -14, idle: 'This grove is beautiful. I have hated every leaf of it.', when: [5, 99] },
    ],
    clues: [
      { id: 'hermitage', name: 'the hermitage of Panchavati', x: -36, z: -205, text: [
        'The guard is broken. A golden deer, sent ahead, has drawn Rama and Lakshmana deep into the trees. Sita stands alone inside the line Lakshmana drew around the door.',
        'You come to her as a beggar asking alms. She steps across the line to give them. You take her by the arm, and the Dandu Monara lifts over the forest.',
        'The old vulture-king Jatayu rises to stop you and fights you in the open sky. He falls with his wings cut away. Below, Sita drops her jewels one by one, so that someone may follow.',
      ] },
      { id: 'grove', name: 'the Ashoka grove', x: 26, z: -14, text: [
        'You bring the Dandu Monara down on the island and carry her to the Ashoka grove, the fairest garden in Lanka, and set a guard of women about her.',
        'You could have put her in a cell. You did not. The island remembers that too.',
      ] },
    ],
    steps: [
      { kind: 'talk', as: 'ravana', npc: 'shurpanakha', goal: 'Hear your sister Shurpanakha, by the harbour.', lines: [
        { text: 'Brother. Look at my face. I crossed the sea to the princes in the forest of Panchavati, and the younger one drew his blade and did this, and the elder watched and smiled.' },
        { text: 'They have a stronghold there, and a princess, Sita, whom they prize above everything they own.' },
        you('They will answer for it.'),
        { text: 'Then do not send a soldier. Go yourself. Take from them what they prize, and let them learn what it is to be made less.' },
      ] },
      { kind: 'talk', as: 'ravana', npc: 'mandodari', goal: 'Speak with Queen Mandodari before you fly.', lines: [
        { text: 'I know that look. You have already decided, and you have come to be told you are right.' },
        { text: 'Avenge your sister if you must. Fight the princes openly, and I will arm you myself. But do not carry off another man\'s wife. No kingdom was ever made safer by that.' },
        you('The Dandu Monara is ready. I will be back before the lamps are lit.'),
        { text: 'Then fly, my king. The landing ground is yours. Their stronghold lies west of the road, deep in the forest. And remember that I asked you not to.' },
      ] },
      { kind: 'elite', as: 'ravana', enemy: 'ramaguard', at: { x: -30, z: -198 }, goal: 'Board the Dandu Monara (Z) and fly to Rama\'s stronghold in the western forest. Break its guard.', toast: 'The Guardian of Panchavati bars the way' },
      { kind: 'examine', as: 'ravana', cine: true, clue: 'hermitage', goal: 'Seize Sita at the hermitage of Panchavati.' },
      { kind: 'examine', as: 'ravana', cine: true, clue: 'grove', goal: 'Fly Sita north to your city and set her down in the Ashoka grove, east inside the walls.' },
      { kind: 'talk', as: 'ravana', npc: 'sita', goal: 'Speak with Sita in the Ashoka grove.', lines: [
        { text: 'You came as a beggar because you did not dare to come as a king. Remember that when they sing of you.' },
        you('Everything in Lanka is yours. Ask, and it is given.'),
        { text: 'I ask for nothing of yours. Look: I put this blade of grass between us. Cross it, and you are no king at all.' },
        you('I will not cross it. No hand in Lanka will touch you against your will. You have my word.'),
        { text: 'Then keep your word and count your days. He is coming. You have never met anyone like him.' },
      ] },
      { kind: 'elite', as: 'ravana', at: { x: 0, z: -18 }, goal: 'Hanuman has leapt the sea and set the city alight. Drive him out.', toast: 'Hanuman, Son of the Wind, is burning Lankapura' },
      { kind: 'talk', as: 'ravana', npc: 'vibhishana', goal: 'Hear your brother Vibhishana at the waystation.', lines: [
        { text: 'One of them crossed the sea in a leap and burned half the city. That was a messenger, brother. Think what the army is.' },
        { text: 'Give her back. Give her back today, with honour, and no one dies. I say it in open court because I love you.' },
        you('You speak for my enemy in my own hall. Go to him, then. You are no brother of mine.'),
        { text: 'I will go. And when the tale is told they will call me a traitor here and a saint there, and both will be half right. Farewell, Ravana.' },
      ] },
      { kind: 'kill', as: 'ravana', count: 12, goal: 'A bridge of stones has reached the southern shore. Throw back the first of Rama\'s host on the road by the harbour' },
      { kind: 'talk', as: 'ravana', npc: 'kumbhakarna', goal: 'Wake your brother Kumbhakarna in the hall of pillars, west of the road.', lines: [
        { text: '...Brother. You woke me. It is not my season. So it is war.' },
        { text: 'Vibhishana was right, and you know it. You should have sent her home.' },
        you('Will you fight?'),
        { text: 'I will tell you that you are wrong, and then I will go out and die for you. That is what a brother is. Do not grieve long. Finish it.' },
      ] },
      { kind: 'elite', as: 'ravana', enemy: 'lakshmana', at: { x: 0, z: -34 }, goal: 'Kumbhakarna has fallen, and Lakshmana has slain your son Indrajit. Face Lakshmana inside the walls.', toast: 'Lakshmana, the Unsleeping, enters the city' },
      { kind: 'boss', as: 'ravana', goal: 'Rama stands before the golden palace. Meet him.', toast: 'Rama, Prince of Ayodhya, stands before your palace' },
      { kind: 'boss', as: 'rama', enemy: 'ravana', goal: 'The tale turns. You are Rama now: with Hanuman at your side, end the war before the golden palace.', toast: 'Ravana, Ten-Crowned King of Lanka, will not yield' },
      { kind: 'talk', as: 'rama', npc: 'sita', goal: 'As Rama, go to Sita in the Ashoka grove.', lines: [
        { text: 'You came by the door you opened yourself. I said I would leave by no other.' },
        you('He is dead. I had thought I would feel more than this.'),
        { text: 'He kept one promise to the end: he never crossed the blade of grass. Say that of him when you tell it, whatever else you say.' },
        you('Lakshmana is with him now, asking what he knew. A wise enemy is still a teacher.'),
      ] },
    ],
    epilogue: [
      'For days Ravana held the field. On the last day Rama loosed the arrow of Brahma, and the ten-crowned king fell before his own palace. Rama crowned Vibhishana king of Lanka and sailed north with Sita.',
      'On the island the tale stayed in the land itself: the grove at Seetha Eliya, the falls and the cave at Ella that carry Ravana\'s name, the hill of Rumassala that fell from Hanuman\'s hand.',
      'Across the sea they call him a demon. Here many still call him a great king who did one unforgivable thing. The chronicle keeps both. That is what a chronicle is for.',
    ],
  },
];

/** Lays a translation (a flat list of strings, see story.si.ts) over a chapter. A list of the wrong length is refused. */
function localize(s: Story, t: string[] | undefined, i: number): Story {
  let k = 0; const next = () => t![k++];
  const count = s.prologue.length + s.npcs.length * 3 + s.clues.reduce((a, c) => a + 1 + c.text.length, 0)
    + s.steps.reduce((a, st) => a + 1 + (st.kind === 'talk' ? st.lines.length : st.kind === 'elite' || st.kind === 'boss' ? 1 : 0), 0) + s.epilogue.length;
  if (!t || t.length !== count) { console.warn(`Chapter ${i + 1}: translation has ${t?.length} lines, expected ${count}; showing English`); return s; }
  return {
    prologue: s.prologue.map(next),
    npcs: s.npcs.map((n) => ({ ...n, name: next(), role: next(), idle: next() })),
    clues: s.clues.map((c) => ({ ...c, name: next(), text: c.text.map(next) })),
    steps: s.steps.map((st): Step => {
      const goal = next();
      if (st.kind === 'talk') return { ...st, goal, lines: st.lines.map((l) => ({ ...l, text: next() })) };
      if (st.kind === 'elite' || st.kind === 'boss') return { ...st, goal, toast: next() };
      return { ...st, goal };
    }),
    epilogue: s.epilogue.map(next),
  };
}
/**
 * The chapters share one map, so each one moves its people and its first clue: the second person stands somewhere else in
 * the Haven, the third somewhere else at the waystation, and the first clue lies at a different spot west of the road.
 */
const SPOTS: { haven: [number, number]; way: [number, number]; clue: [number, number] }[] = [
  { haven: [2.8, -272], way: [2.8, -64], clue: [-9, -120] },
  { haven: [-3.2, -270], way: [-2.8, -62], clue: [-12, -134] },
  { haven: [3.4, -266], way: [4.5, -67], clue: [-10, -106] },
  { haven: [-3, -275], way: [-3.5, -66], clue: [-8, -166] },
  { haven: [3, -277], way: [2.5, -60], clue: [-12, -76] },
];
SPOTS.forEach((sp, i) => {
  const s = STORY_EN[i]; if (!s) return;
  [s.npcs[1].x, s.npcs[1].z] = sp.haven; [s.npcs[2].x, s.npcs[2].z] = sp.way; [s.clues[0].x, s.clues[0].z] = [sp.clue[0] + roadX(i, sp.clue[1]), sp.clue[1]]; // still west of the road, wherever this chapter's road runs
});
export const STORY: Story[] = lang === 'si' ? STORY_EN.map((s, i) => localize(s, STORY_SI[i], i)) : STORY_EN;
