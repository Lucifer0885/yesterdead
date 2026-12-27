/**
 * The story runs backwards: each floor down is the day before.
 *
 * What really happened, in order. Your sister Wren went through the lake ice on
 * the night of a party, after you told her it would hold. You heard that the
 * dead of the garden walk back a day at a time, so you ordered a knife, paid a
 * stranger to use it on you, and were buried. Now you go down to reach the
 * party again. Dying on the way makes you forget why you came, and what is left
 * behind is a ghost that has forgotten for good.
 */
export interface Chapter {
  /** The place this belongs to, see themes.ts. */
  place: string;
  day: string;
  intro: string;
  /** Used on later laps, when the days start over. */
  introAgain: string;
}

export interface Note {
  id: string;
  place: string;
  title: string;
  text: string;
}

export const CHAPTERS: Chapter[] = [
  {
    place: 'crypt', day: 'Today',
    intro: 'They buried you this morning. The stairs go down.',
    introAgain: 'Buried again. You find the stairs faster this time.',
  },
  {
    place: 'chapel', day: 'Yesterday',
    intro: 'Your funeral. The river was in the nave and they held it anyway.',
    introAgain: 'You know the second hymn by now.',
  },
  {
    place: 'garden', day: 'Two days ago',
    intro: 'You died here, on your back, looking up at these leaves.',
    introAgain: 'Same leaves. You have stopped looking up.',
  },
  {
    place: 'foundry', day: 'Three days ago',
    intro: 'Somebody bought a knife here before it had finished cooling.',
    introAgain: 'The smith left his lamp on for you.',
  },
  {
    place: 'winter', day: 'Four days ago',
    intro: 'There is music upstairs and a frozen lake outside. You know this evening.',
    introAgain: 'The same song upstairs, from the start.',
  },
];

/** In the order each place gives them out. */
export const NOTES: Note[] = [
  {
    id: 'crypt-1', place: 'crypt', title: 'Scratched inside the lid',
    text: 'If you are reading this you forgot again. Go down. Every floor is the day before. Some of the dead down here look like you. They forgot too, and nobody left them a note.',
  },
  {
    id: 'crypt-2', place: 'crypt', title: 'A scrap in your own pocket',
    text: 'Crypt, chapel, garden, foundry, hall. You want the hall. She is alive there until about nine.',
  },
  {
    id: 'chapel-1', place: 'chapel', title: 'Order of service',
    text: 'For two, held together at the wish of the family. Wren to be read first, as she was the younger. Please wipe your boots, the water is up to the second pew.',
  },
  {
    id: 'chapel-2', place: 'chapel', title: "The verger's book",
    text: 'Kept the lid shut on the girl, who was a night and a day in the lake. The other had one clean wound, from the front. Robbers, the family says. The purse was still in the coat.',
  },
  {
    id: 'garden-1', place: 'garden', title: "The gardener's almanac",
    text: 'Gran put her dog in this soil and it was back by the fire the morning before. A day back for every night it lay here. She said it would do the same for people. I have told one person that, and they did not laugh.',
  },
  {
    id: 'garden-2', place: 'garden', title: 'Instructions, unsigned',
    text: "Half the money now. The other half is under the flat stone by the gate. Do it from the front and be quick. If I try to talk you out of it, don't listen.",
  },
  {
    id: 'foundry-1', place: 'foundry', title: 'Order slip',
    text: 'One knife, narrow. Wanted the same day and paid double for it. No name given. Red cloak, wet to the knees. Had been crying, so I left it at that.',
  },
  {
    id: 'foundry-2', place: 'foundry', title: "The smith's letter, never sent",
    text: 'To the family at the hall. The knife was one of mine. I took it to be meant for whoever let that girl walk out on the lake. I have thought about it since, and I believe it was.',
  },
  {
    id: 'winter-1', place: 'winter', title: 'Your own handwriting',
    text: 'Wren asked me if the ice would hold and I said yes without looking up. There is a way back to this evening. It takes a knife, a garden and a man who will not ask why. I will forget most of this. All I have to do is get here and give her a different answer.',
  },
];

export const ENDING_PLACE = 'winter';

/** The words around each boss. In Fresh Grave only `shut` and `open` are used. */
export interface BossWords {
  /** Shown as it comes up. The day is the chapter's own if missing. */
  day?: string;
  line: string;
  beaten: string;
  /** What is wrong with the stairs until then, and after. */
  shut: string;
  open: string;
  /** What its keepsake is. */
  keepsake: string;
}

export const BOSS_WORDS: Record<string, BossWords> = {
  crypt: {
    line: 'He has your coffin open and a pencil behind his ear.',
    beaten: 'He writes you down as buried and leaves it at that.',
    shut: 'A gravestone lies over the stairs.', open: 'The gravestone cracks. The stairs are open.',
    keepsake: 'The pencil from behind his ear. The last name he wrote with it is yours.',
  },
  chapel: {
    line: 'It has been playing since the funeral. It has been waiting for you to sit down.',
    beaten: 'The last note goes on for a while, and then it is only water.',
    shut: 'The stairs are under water.', open: 'The water drains away. The stairs are open.',
    keepsake: 'One wet sheet of music. The first hymn was for Wren. This one is yours.',
  },
  garden: {
    line: 'He has come back for the other half of the money.',
    beaten: 'He looks at you the way he did the first time, and says sorry again.',
    shut: 'Roots have grown over the stairs.', open: 'The roots let go. The stairs are open.',
    keepsake: 'The money you paid him in advance, all of it. He never spent any.',
  },
  foundry: {
    line: 'Same day, paid double, no name given. It wants to know if the knife was any good.',
    beaten: 'The fire goes out. In the dark it sounds like somebody hanging up an apron.',
    shut: 'An iron hatch covers the stairs.', open: 'The hatch falls in. The stairs are open.',
    keepsake: 'The coal your knife was made over. It has not gone out.',
  },
  winter: {
    day: "Nearly nine o'clock",
    line: "It is wearing Wren's coat. There is nobody in the hood.",
    beaten: 'The lake goes back outside.',
    shut: 'The stairs are frozen over.', open: 'The ice melts. The stairs are open.',
    keepsake: "Wren's coat, and it is dry. The lake had only borrowed it.",
  },
};

/** After the last boss, depending on whether every note has been found. */
export const WREN_COMES = 'Somebody is coming down to see what the noise was.';
export const NOBODY_COMES = 'You call up to the hall, but you have forgotten who you are calling.';

export const ENDING = {
  question: {
    title: "Nearly nine o'clock",
    lines: ['Wren has one boot on already.', '"Will the ice hold?"'],
    yes: 'Tell her no',
    no: 'Not yet',
  },
  answer: {
    title: 'Wren stays in',
    lines: [
      'You look at the lake this time, and you tell her no.',
      'She says you are no fun and throws the boot at you.',
      'Around midnight the ice cracks from one shore to the other. She is asleep on the good sofa by then, with her mouth open.',
      'Nobody orders a knife in the morning.',
    ],
  },
};

export const chapterFor = (place: string): Chapter => {
  const chapter = CHAPTERS.find((entry) => entry.place === place);
  if (!chapter) throw new Error(`No chapter for ${place}`);
  return chapter;
};

export const bossWordsFor = (place: string): BossWords => {
  const words = BOSS_WORDS[place];
  if (!words) throw new Error(`No boss words for ${place}`);
  return words;
};
