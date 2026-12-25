import path from "node:path";

export const REAL_VOICE_DIR = path.join(process.cwd(), "data", "real-voice");

type RealVoiceRecording = {
  /** Words a listener wouldn't understand as written. */
  flaggedWords: string[];
  id: string;
  language: string;
  learnerLanguage: string;
  mediaType: string;
  /** What the speaker read, when the case asks for another sentence to plant a mistake. */
  spokenText?: string;
  targetText: string;
  /** Small words an expert heard slip that a listener still follows in context: left out of the score. */
  unscoredWords: string[];
};

/**
 * A public recording is a file in `REAL_VOICE_DIR`; a learner's disputed one is loaded from the staff
 * API into memory and never written to disk.
 */
export type RealVoiceCase = RealVoiceRecording &
  (
    | { file: string; source: "fleurs" | "speechocean762"; sourceFile: string }
    | { bytes: Uint8Array; source: "disputed" }
  );

type PublicRecording = Pick<RealVoiceRecording, "spokenText" | "targetText"> &
  Partial<Pick<RealVoiceRecording, "flaggedWords" | "unscoredWords">> & {
    file: `${string}-${"fleurs" | "so762"}-${string}.${"m4a" | "webm"}`;
    sourceFile: string;
  };

function toRealVoiceCase(recording: PublicRecording): Extract<RealVoiceCase, { file: string }> {
  const { file } = recording;
  const isFleurs = file.includes("-fleurs-");

  return {
    flaggedWords: [],
    unscoredWords: [],
    ...recording,
    id: path.parse(file).name,
    language: file.slice(0, 2),
    learnerLanguage: isFleurs ? "en" : "zh",
    mediaType: file.endsWith(".webm") ? "audio/webm" : "audio/mp4",
    source: isFleurs ? "fleurs" : "speechocean762",
  };
}

const PUBLIC_RECORDINGS: PublicRecording[] = [
  {
    file: "en-so762-clear-01.webm",
    sourceFile: "000240099.wav",
    targetText: "What he was talking about was sports in general",
  },
  {
    file: "en-so762-clear-02.m4a",
    sourceFile: "001200168.wav",
    targetText: "Easily one of the best in the world",
  },
  {
    file: "en-so762-clear-03.webm",
    sourceFile: "001570034.wav",
    targetText: "He was more than due to break out",
  },
  {
    file: "en-so762-clear-04.m4a",
    sourceFile: "020160128.wav",
    targetText: "Be with someone who takes care of you",
  },
  {
    file: "en-so762-clear-05.webm",
    sourceFile: "004570106.wav",
    targetText: "He will wear an electronic monitor",
  },
  {
    file: "en-so762-clear-06.m4a",
    sourceFile: "004610151.wav",
    targetText: "Time for a bit of honor",
  },
  {
    file: "en-so762-clear-07.webm",
    sourceFile: "005630284.wav",
    targetText: "Looking forward to getting back to work",
  },
  {
    file: "en-so762-clear-08.m4a",
    sourceFile: "005670113.wav",
    targetText: "Some wonder if they ever will",
  },
  {
    file: "en-so762-clear-09.webm",
    sourceFile: "007360233.wav",
    targetText: "What's a couple of years",
  },
  {
    file: "en-so762-clear-10.m4a",
    sourceFile: "007650078.wav",
    targetText: "A year later the plant was closed",
  },
  {
    file: "en-so762-clear-11.webm",
    sourceFile: "008110049.wav",
    targetText: "We feel the public is being used",
  },
  {
    file: "en-so762-clear-12.m4a",
    sourceFile: "009810153.wav",
    targetText: "Now it feels like home",
  },
  {
    file: "en-so762-clear-13.webm",
    sourceFile: "010300003.wav",
    targetText: "The result was an upset",
  },
  {
    file: "en-so762-clear-14.m4a",
    sourceFile: "011860285.wav",
    targetText: "You have to work for them",
  },
  {
    file: "en-so762-clear-15.webm",
    sourceFile: "021160089.wav",
    targetText: "How do you get a reporter in to cover that",
  },
  {
    file: "en-so762-clear-16.m4a",
    sourceFile: "010990020.wav",
    targetText: "Well I can assure you it is not",
  },
  {
    file: "en-so762-clear-17.webm",
    sourceFile: "011090333.wav",
    targetText: "Before all else you will answer me a question",
  },
  {
    file: "en-so762-clear-18.m4a",
    sourceFile: "011350001.wav",
    targetText: "And that was the key to his success",
  },
  {
    file: "en-so762-clear-19.webm",
    sourceFile: "007650131.wav",
    targetText: "I learned a lot during the last few hours",
  },
  {
    file: "en-so762-clear-20.m4a",
    sourceFile: "011810247.wav",
    targetText: "I can tell you the reason why",
  },
  {
    file: "en-so762-clear-21.webm",
    sourceFile: "011860361.wav",
    targetText: "I was never sick in my life",
  },
  {
    file: "en-so762-clear-22.m4a",
    sourceFile: "012280033.wav",
    targetText: "It was a nice way to end our home season",
  },
  {
    file: "en-so762-clear-23.webm",
    sourceFile: "012920368.wav",
    targetText: "Do we want the competition",
  },
  {
    file: "en-so762-clear-24.m4a",
    sourceFile: "012930240.wav",
    targetText: "I must say it was a great weekend",
  },
  {
    file: "en-so762-clear-25.webm",
    sourceFile: "013340375.wav",
    targetText: "He talked more than anyone in the room",
  },
  { file: "en-so762-clear-26.m4a", sourceFile: "014080134.wav", targetText: "In the name of what" },
  {
    file: "en-so762-clear-27.webm",
    sourceFile: "014200087.wav",
    targetText: "The defendants also would have to sign the statement",
  },
  {
    file: "en-so762-clear-28.m4a",
    sourceFile: "020020348.wav",
    targetText: "Bill hunt put down his book",
  },
  {
    file: "en-so762-clear-29.webm",
    sourceFile: "020160371.wav",
    targetText: "Now that I saw it all at once myself",
  },
  {
    file: "en-so762-clear-30.m4a",
    sourceFile: "020310154.wav",
    targetText: "I know how many I have",
  },
  {
    file: "en-so762-clear-31.webm",
    sourceFile: "021120171.wav",
    targetText: "Threw a party of course",
  },
  {
    file: "en-so762-clear-32.m4a",
    sourceFile: "021160027.wav",
    targetText: "That's what we think they were looking for",
  },
  {
    file: "en-so762-clear-33.webm",
    sourceFile: "022520345.wav",
    targetText: "Remember the time you were hungry",
  },
  {
    file: "en-so762-clear-34.m4a",
    sourceFile: "028970198.wav",
    targetText: "Be sure to check this out tonight",
  },
  {
    file: "en-so762-clear-35.webm",
    sourceFile: "023550008.wav",
    targetText: "I get all my money from abroad",
  },
  {
    file: "en-so762-clear-36.m4a",
    sourceFile: "024480127.wav",
    targetText: "Would it be possible for us to do an interview",
  },
  {
    file: "en-so762-clear-37.webm",
    sourceFile: "024410149.wav",
    targetText: "What do you think of my statue",
  },
  {
    file: "en-so762-clear-38.m4a",
    sourceFile: "024480244.wav",
    targetText: "Learn the why not just the what",
  },
  {
    file: "en-so762-clear-39.webm",
    sourceFile: "024510323.wav",
    targetText: "No angel would do such a thing",
  },
  {
    file: "en-so762-clear-40.m4a",
    sourceFile: "024880041.wav",
    targetText: "They talk about the mountains",
  },
  {
    file: "en-so762-clear-41.webm",
    sourceFile: "096100002.wav",
    targetText: "But how could she have not known that?",
  },
  {
    file: "en-so762-clear-42.m4a",
    sourceFile: "027400286.wav",
    targetText: "Love makes me feel alive",
  },
  {
    file: "en-so762-clear-43.webm",
    sourceFile: "028920214.wav",
    targetText: "I am ready to move up and on",
  },
  {
    file: "en-so762-clear-44.m4a",
    sourceFile: "028970221.wav",
    targetText: "Perhaps you can help me",
  },
  {
    file: "en-so762-clear-45.webm",
    sourceFile: "029170252.wav",
    targetText: "New one for the girls",
  },
  {
    file: "en-so762-clear-46.m4a",
    sourceFile: "029370106.wav",
    targetText: "This is not an argument for business as usual",
  },
  {
    file: "en-so762-clear-47.webm",
    sourceFile: "010300328.wav",
    targetText: "Let's get them into that field",
  },
  {
    file: "en-so762-clear-48.m4a",
    sourceFile: "010370265.wav",
    targetText: "I might be away for a week or more",
  },
  {
    file: "en-so762-clear-49.webm",
    sourceFile: "096230002.wav",
    targetText: "She wanted to get out.",
  },
  {
    file: "en-so762-clear-50.m4a",
    sourceFile: "096290017.wav",
    targetText: "I was still for a moment.",
  },
  {
    file: "en-so762-clear-51.webm",
    sourceFile: "096310006.wav",
    targetText: "This is all I can say.",
  },
  {
    file: "en-so762-clear-52.m4a",
    sourceFile: "096350018.wav",
    targetText: "I am sure you can do it.",
  },
  {
    file: "en-so762-clear-53.webm",
    sourceFile: "000240115.wav",
    targetText: "Way to help us all out",
  },
  {
    file: "en-so762-clear-54.m4a",
    sourceFile: "001200145.wav",
    targetText: "Saturday is going to be a lot of fun",
  },
  {
    file: "en-so762-clear-55.webm",
    sourceFile: "001570072.wav",
    targetText: "There are good ones in the first round",
  },
  {
    file: "en-so762-clear-56.m4a",
    sourceFile: "003060319.wav",
    targetText: "I say into the phone",
  },
  {
    file: "en-so762-clear-57.webm",
    sourceFile: "004570289.wav",
    targetText: "It's so good to be home for an entire week",
  },
  { file: "en-so762-clear-58.m4a", sourceFile: "004610148.wav", targetText: "No need for a dock" },
  {
    file: "en-so762-clear-59.webm",
    sourceFile: "005630267.wav",
    targetText: "Coffee is for the weak",
  },
  {
    file: "en-so762-clear-60.m4a",
    sourceFile: "005670147.wav",
    targetText: "Belief is the death of reason",
  },
  {
    file: "en-so762-slip-01.webm",
    flaggedWords: ["proof"],
    sourceFile: "000240350.wav",
    targetText: "It was a proof of his friendship",
  },
  {
    file: "en-so762-slip-02.m4a",
    sourceFile: "001200098.wav",
    targetText: "This was one of our better games",
    unscoredWords: ["was"],
  },
  {
    file: "en-so762-slip-03.webm",
    flaggedWords: ["heart"],
    sourceFile: "003060306.wav",
    targetText: "It was not my heart that he was after",
    unscoredWords: ["my"],
  },
  {
    file: "en-so762-slip-04.m4a",
    flaggedWords: ["mind", "started", "forgetting"],
    sourceFile: "096470022.wav",
    targetText: "Her mind started forgetting everything.",
    unscoredWords: ["Her"],
  },
  {
    file: "en-so762-slip-05.webm",
    flaggedWords: ["Worry"],
    sourceFile: "004610129.wav",
    targetText: "Worry is part of life",
  },
  {
    file: "en-so762-slip-06.m4a",
    flaggedWords: ["good"],
    sourceFile: "005630160.wav",
    targetText: "But for a good cause",
  },
  {
    file: "en-so762-slip-07.webm",
    flaggedWords: ["train"],
    sourceFile: "005670122.wav",
    targetText: "What do you like to train",
  },
  {
    file: "en-so762-slip-08.m4a",
    flaggedWords: ["turned"],
    sourceFile: "096170015.wav",
    targetText: "He turned and asked them.",
    unscoredWords: ["He"],
  },
  {
    file: "en-so762-slip-09.webm",
    flaggedWords: ["same", "look", "confusion", "face."],
    sourceFile: "096080007.wav",
    targetText: "The same look of confusion is on his face.",
    unscoredWords: ["of", "is"],
  },
  {
    file: "en-so762-slip-10.m4a",
    flaggedWords: ["want"],
    sourceFile: "096120002.wav",
    targetText: "I want to see him myself.",
  },
  {
    file: "en-so762-slip-11.webm",
    flaggedWords: ["put", "patted", "head."],
    sourceFile: "096220015.wav",
    targetText: "He put her down and patted her on the head.",
    unscoredWords: ["down"],
  },
  {
    file: "en-so762-slip-12.m4a",
    flaggedWords: ["course"],
    sourceFile: "011860335.wav",
    targetText: "What do you say to a middle course",
  },
  {
    file: "en-so762-slip-13.webm",
    flaggedWords: ["tell"],
    sourceFile: "012280345.wav",
    targetText: "You may tell her that",
  },
  {
    file: "en-so762-slip-14.m4a",
    flaggedWords: ["course"],
    sourceFile: "013340297.wav",
    targetText: "Because of course this is a thing",
  },
  {
    file: "en-so762-slip-15.webm",
    flaggedWords: ["brother"],
    sourceFile: "096010023.wav",
    targetText: "You feel like a little brother to me!",
    unscoredWords: ["like"],
  },
  {
    file: "en-so762-slip-16.m4a",
    sourceFile: "020310297.wav",
    targetText: "Life's a beach as it were",
    unscoredWords: ["were"],
  },
  {
    file: "en-so762-slip-17.webm",
    sourceFile: "021120250.wav",
    targetText: "Less government not more is the solution",
    unscoredWords: ["the"],
  },
  {
    file: "en-so762-slip-18.m4a",
    sourceFile: "024410368.wav",
    targetText: "The motive for the crime is not far to seek",
    unscoredWords: ["not"],
  },
  {
    file: "en-so762-slip-19.webm",
    flaggedWords: ["safe"],
    sourceFile: "024480241.wav",
    targetText: "He was trying to keep you safe",
  },
  {
    file: "en-so762-slip-20.m4a",
    sourceFile: "024510247.wav",
    targetText: "Be the miracle you want to see in the world",
    unscoredWords: ["Be"],
  },
  {
    file: "en-so762-slip-21.webm",
    flaggedWords: ["war"],
    sourceFile: "025380158.wav",
    targetText: "Putting all of us at risk of a nuclear war",
  },
  {
    file: "en-so762-slip-22.m4a",
    flaggedWords: ["never", "thought", "thing."],
    sourceFile: "096230010.wav",
    targetText: "And I never thought a thing.",
    unscoredWords: ["And"],
  },
  {
    file: "en-so762-slip-23.webm",
    flaggedWords: ["rid"],
    sourceFile: "028920242.wav",
    targetText: "Want to get rid of those dark spots",
  },
  {
    file: "en-so762-slip-24.m4a",
    sourceFile: "029170359.wav",
    targetText: "I was transferred from one master to another",
    unscoredWords: ["one"],
  },
  {
    file: "en-so762-slip-25.webm",
    flaggedWords: ["silence"],
    sourceFile: "096010009.wav",
    targetText: "And then there was silence for a moment or two.",
    unscoredWords: ["or"],
  },
  {
    file: "en-so762-slip-26.m4a",
    flaggedWords: ["wished", "never", "come"],
    sourceFile: "096080005.wav",
    targetText: "She wished that she had never come here.",
  },
  {
    file: "en-so762-slip-27.webm",
    flaggedWords: ["head"],
    sourceFile: "096100015.wav",
    targetText: "He turned his head away from her.",
    unscoredWords: ["her."],
  },
  {
    file: "en-so762-slip-28.m4a",
    flaggedWords: ["go."],
    sourceFile: "096120010.wav",
    targetText: "They had to let go.",
    unscoredWords: ["had"],
  },
  {
    file: "en-so762-slip-29.webm",
    flaggedWords: ["own."],
    sourceFile: "096170007.wav",
    targetText: "And once more she was all his own.",
  },
  {
    file: "en-so762-slip-30.m4a",
    sourceFile: "096180009.wav",
    targetText: "There was a man behind me.",
    unscoredWords: ["me."],
  },
  {
    file: "en-so762-slip-31.webm",
    flaggedWords: ["way", "hiding"],
    sourceFile: "096220016.wav",
    targetText: "We would have to find some way of hiding it.",
    unscoredWords: ["some"],
  },
  {
    file: "en-so762-slip-32.m4a",
    flaggedWords: ["idea"],
    sourceFile: "096230021.wav",
    targetText: "I still had no idea who he was.",
  },
  {
    file: "en-so762-slip-33.webm",
    flaggedWords: ["going", "come"],
    sourceFile: "096260007.wav",
    targetText: "You are going to have to come with us now.",
    unscoredWords: ["have"],
  },
  {
    file: "en-so762-slip-34.m4a",
    flaggedWords: ["made"],
    sourceFile: "096290016.wav",
    targetText: "I made it to her house!",
  },
  {
    file: "en-so762-slip-35.webm",
    flaggedWords: ["something", "front"],
    sourceFile: "096310003.wav",
    targetText: "There was something in front of her.",
  },
  {
    file: "en-so762-slip-36.m4a",
    sourceFile: "096330016.wav",
    targetText: "He was always up to no good.",
    unscoredWords: ["He", "was"],
  },
  {
    file: "en-so762-slip-37.webm",
    flaggedWords: ["really"],
    sourceFile: "096350023.wav",
    targetText: "But now I see who you really are!",
    unscoredWords: ["now", "who"],
  },
  {
    file: "en-so762-slip-38.m4a",
    flaggedWords: ["boring?"],
    sourceFile: "096400012.wav",
    targetText: "Too long, too short, too boring?",
  },
  {
    file: "en-so762-slip-39.webm",
    flaggedWords: ["father's", "voice", "sounded", "tense."],
    sourceFile: "096470019.wav",
    targetText: "My father's voice sounded tense.",
  },
  {
    file: "en-so762-slip-40.m4a",
    flaggedWords: ["end"],
    sourceFile: "096350006.wav",
    targetText: "There is no end to this, is there?",
    unscoredWords: ["there?"],
  },
  {
    file: "it-fleurs-01.webm",
    sourceFile: "1642760343500381894.wav",
    targetText:
      "Questo rappresenta un importante meccanismo per distinguere determinati verbi e complementi.",
  },
  {
    file: "it-fleurs-02.m4a",
    sourceFile: "2746727566123879908.wav",
    targetText: "Pensa alla pista da sci come a un percorso simile a quello escursionistico.",
  },
  {
    file: "it-fleurs-03.webm",
    sourceFile: "13936690389957450225.wav",
    targetText: "Evitate di deturpare questi luoghi imbrattando le strutture con segni o graffiti.",
  },
  {
    file: "it-fleurs-04.m4a",
    sourceFile: "2711502171680213799.wav",
    targetText: "Non serve per forza uno yacht per gli arcipelaghi e i laghi.",
  },
  {
    file: "it-fleurs-05.webm",
    sourceFile: "10421376619578532077.wav",
    targetText: "I parigini hanno fama di essere egocentrici, scortesi e presuntuosi.",
  },
  {
    file: "it-fleurs-06.m4a",
    sourceFile: "4292177765992315830.wav",
    targetText: "Anche i suoi compagni di wrestling hanno voluto rendere omaggio a Luna.",
  },
  {
    file: "it-fleurs-07.webm",
    sourceFile: "2628791901005927857.wav",
    targetText:
      "Erano accettate le opinioni di Aristotele sulle varie materie della conoscenza, inclusa la psicologia.",
  },
  {
    file: "it-fleurs-08.m4a",
    sourceFile: "2867809210339769221.wav",
    targetText: "I leoni sono i felini più sociali e vivono in gruppi numerosi chiamati branchi.",
  },
  {
    file: "it-fleurs-09.webm",
    sourceFile: "3983531924940910725.wav",
    targetText: "Gibson, dopo l’incidente, è stato portato in ospedale, ma è morto poco dopo.",
  },
  {
    file: "it-fleurs-10.m4a",
    sourceFile: "13226678743825537591.wav",
    targetText: "È più sottile sotto i mari e più spessa sotto le aree montuose.",
  },
  {
    file: "it-fleurs-swap-11.webm",
    flaggedWords: ["modo"],
    sourceFile: "14644753402005836636.wav",
    spokenText:
      "In tutto il Marocco, Casablanca è una delle città meno interessanti per lo shopping.",
    targetText:
      "In tutto il Marocco, Casablanca è una delle città modo interessanti per lo shopping.",
  },
  {
    file: "it-fleurs-swap-12.m4a",
    flaggedWords: ["declino"],
    sourceFile: "17628386499410960757.wav",
    spokenText:
      "Possiamo solo chiederci che destino avrà la tastiera quando arriverà qualcosa di più nuovo.",
    targetText:
      "Possiamo solo chiederci che declino avrà la tastiera quando arriverà qualcosa di più nuovo.",
  },
  {
    file: "it-fleurs-swap-13.webm",
    flaggedWords: ["fiume"],
    sourceFile: "17524717606615045390.wav",
    spokenText: "I reportage televisivi mostrano il fumo bianco che fuoriesce dall'impianto.",
    targetText: "I reportage televisivi mostrano il fiume bianco che fuoriesce dall'impianto.",
  },
  {
    file: "it-fleurs-swap-14.m4a",
    flaggedWords: ["ospiti"],
    sourceFile: "17040315030544971372.wav",
    spokenText:
      "Ricercando su Internet 'Corso sugli ambienti ostili' è probabile trovare l'indirizzo di un'azienda locale.",
    targetText:
      "Ricercando su Internet 'Corso sugli ambienti ospiti' è probabile trovare l'indirizzo di un'azienda locale.",
  },
  {
    file: "fr-fleurs-01.webm",
    sourceFile: "882897483766712466.wav",
    targetText:
      "Les scènes sont affichées sur les pyramides et les différentes pyramides sont éclairées.",
  },
  {
    file: "fr-fleurs-02.m4a",
    sourceFile: "5655563442639696119.wav",
    targetText:
      "Cette découverte permet également de mieux comprendre l'évolution des plumes chez les oiseaux.",
  },
  {
    file: "fr-fleurs-03.webm",
    sourceFile: "944915897089170234.wav",
    targetText: "Elle est plus fine au niveau des mers et plus épaisse sous les continents.",
  },
  {
    file: "fr-fleurs-04.m4a",
    sourceFile: "9254871272781214222.wav",
    targetText: "Une bombe a explosé devant le bureau du gouverneur général.",
  },
  {
    file: "fr-fleurs-05.webm",
    sourceFile: "900422693219452087.wav",
    targetText: "Les Parisiens ont la réputation d'être égocentriques, grossiers et arrogants.",
  },
  {
    file: "fr-fleurs-06.m4a",
    sourceFile: "14695303530827374599.wav",
    targetText: "Ces couples peuvent choisir de faire un projet d’adoption pour leur bébé.",
  },
  {
    file: "fr-fleurs-07.webm",
    sourceFile: "12075385725888039173.wav",
    targetText: "Vous n'avez pas forcément besoin d'un yacht dans les archipels et sur les lacs.",
  },
  {
    file: "fr-fleurs-08.m4a",
    sourceFile: "14206493875283087347.wav",
    targetText: "Dans le climat chaud du Moyen-Orient, la maison n'était pas si importante.",
  },
  {
    file: "fr-fleurs-09.webm",
    sourceFile: "17485305272918540300.wav",
    targetText:
      "Il s'agit d'un excellent moyen de faire la distinction entre certains verbes et objets.",
  },
  {
    file: "fr-fleurs-10.m4a",
    sourceFile: "8048456904739408213.wav",
    targetText:
      "Internet allie des éléments de communication de masse et de communication interpersonnelle.",
  },
  {
    file: "fr-fleurs-swap-11.webm",
    flaggedWords: ["peur"],
    sourceFile: "5583809432188860335.wav",
    spokenText: "Ainsi, le crayon était un bon ami pour beaucoup de gens lorsqu’il est sorti.",
    targetText: "Ainsi, le crayon était un bon ami peur beaucoup de gens lorsqu’il est sorti.",
  },
  {
    file: "fr-fleurs-swap-12.m4a",
    flaggedWords: ["fusée"],
    sourceFile: "7742854377338440865.wav",
    spokenText: "Les reportages télévisés montrent de la fumée blanche provenant de l'usine.",
    targetText: "Les reportages télévisés montrent de la fusée blanche provenant de l'usine.",
  },
  {
    file: "fr-fleurs-swap-13.webm",
    flaggedWords: ["auteurs"],
    sourceFile: "15860444280774944541.wav",
    spokenText: "Les autres lutteurs ont également rendu hommage à Luna.",
    targetText: "Les autres auteurs ont également rendu hommage à Luna.",
  },
  {
    file: "fr-fleurs-swap-14.m4a",
    flaggedWords: ["militaire"],
    sourceFile: "594122609229313318.wav",
    spokenText: "Pensez à l'itinéraire de ski comme à un itinéraire de randonnée similaire.",
    targetText: "Pensez à l'itinéraire de ski comme à un itinéraire de randonnée militaire.",
  },
  {
    file: "es-fleurs-01.webm",
    sourceFile: "5539777671848636280.wav",
    targetText: "Las escenas se proyectan en las pirámides y todas ellas son iluminadas.",
  },
  {
    file: "es-fleurs-02.m4a",
    sourceFile: "10728631300256730906.wav",
    targetText: "Imagínese la pista de esquí como una ruta de senderismo.",
  },
  {
    file: "es-fleurs-03.webm",
    sourceFile: "12071480564303619372.wav",
    targetText:
      "Todo en el Universo está hecho de materia, compuesta por partículas pequeñas denominadas átomos.",
  },
  {
    file: "es-fleurs-04.m4a",
    sourceFile: "14270137861388940483.wav",
    targetText:
      "Después del accidente, trasladaron a Gibson a un hospital, pero falleció al poco tiempo.",
  },
  {
    file: "es-fleurs-05.webm",
    sourceFile: "10501369679438238184.wav",
    targetText: "Los luchadores compañeros de Luna también le rindieron homenaje.",
  },
  {
    file: "es-fleurs-06.m4a",
    sourceFile: "10915476477971016386.wav",
    targetText: "Los parisinos tienen reputación de egocéntricos, descorteses y engreídos.",
  },
  {
    file: "es-fleurs-07.webm",
    sourceFile: "12847692949840104931.wav",
    targetText: "Una bomba fue detonada en la puerta de la oficina del gobernador general.",
  },
  {
    file: "es-fleurs-08.m4a",
    sourceFile: "15384068962557205999.wav",
    targetText: "Por ello, cuando se inventó, el lápiz ganó muchos amigos.",
  },
  {
    file: "es-fleurs-09.webm",
    sourceFile: "16388069031423373053.wav",
    targetText:
      "Internet une y mezcla componentes propios de la comunicación masiva y entre personas.",
  },
  {
    file: "es-fleurs-10.m4a",
    sourceFile: "2666364845934632775.wav",
    targetText: "Solo queda preguntarse qué será del teclado cuando surja algo más nuevo.",
  },
  {
    file: "es-fleurs-swap-11.webm",
    flaggedWords: ["playas"],
    sourceFile: "9605132924122402459.wav",
    spokenText:
      "Asimismo, el hallazgo permite comprender mejor la evolución de las plumas de las aves.",
    targetText:
      "Asimismo, el hallazgo permite comprender mejor la evolución de las playas de las aves.",
  },
  {
    file: "es-fleurs-swap-12.m4a",
    flaggedWords: ["largos"],
    sourceFile: "6263626760446996949.wav",
    spokenText: "No siempre se precisa un yate en los archipiélagos y lagos.",
    targetText: "No siempre se precisa un yate en los archipiélagos y largos.",
  },
  {
    file: "es-fleurs-swap-13.webm",
    flaggedWords: ["mangas"],
    sourceFile: "9234284651653732027.wav",
    spokenText: "No arruine el lugar haciendo marcas ni haga grafitis en las estructuras.",
    targetText: "No arruine el lugar haciendo mangas ni haga grafitis en las estructuras.",
  },
  {
    file: "es-fleurs-swap-14.m4a",
    flaggedWords: ["clase"],
    sourceFile: "14779805969184664342.wav",
    spokenText: "Es un método clave para diferenciar entre ciertos verbos y objetos.",
    targetText: "Es un método clase para diferenciar entre ciertos verbos y objetos.",
  },
  {
    file: "de-fleurs-01.webm",
    sourceFile: "7287665820187472639.wav",
    targetText:
      "Bald nach dem Ausbruch von Kampfhandlungen initiierte Großbritannien eine Seeblockade gegen Deutschland.",
  },
  {
    file: "de-fleurs-02.m4a",
    sourceFile: "13371352638528919032.wav",
    targetText: "Doch viele Dinge an Vögeln sehen immer noch wie bei einem Dinosaurier aus.",
  },
  {
    file: "de-fleurs-03.webm",
    sourceFile: "2376259951054200408.wav",
    targetText:
      "Die Korrelation zwischen Gehirnpathologie und Verhalten stützt Wissenschaftler in ihrer Forschung.",
  },
  {
    file: "de-fleurs-04.m4a",
    sourceFile: "980502554629108510.wav",
    targetText: "Verschandeln Sie die Stätte nicht durch Anbringen oder Einkratzen von Graffiti.",
  },
  {
    file: "de-fleurs-05.webm",
    sourceFile: "12192829698375546862.wav",
    targetText:
      "Es ist also möglich, dass der Vermerk einfach als Kennzeichnung hinzugefügt wurde.",
  },
  {
    file: "de-fleurs-06.m4a",
    sourceFile: "18438521521521973105.wav",
    targetText:
      "Löwen sind die sozialsten Katzen. Sie leben in großen Gruppen, die Rudel genannt werden.",
  },
  {
    file: "de-fleurs-07.webm",
    sourceFile: "4817240756500815815.wav",
    targetText:
      "Das Internet verbindet sowohl Elemente der Massenkommunikation, als auch der zwischenmenschlichen Kommunikation.",
  },
  {
    file: "de-fleurs-08.m4a",
    sourceFile: "7750368031118920128.wav",
    targetText: "Es ist dünner unter den Mare und dicker unter dem Hochland.",
  },
  {
    file: "de-fleurs-09.webm",
    sourceFile: "7832628725591684586.wav",
    targetText:
      "Heute sind Libellen und Eintagsfliegen die einzigen Insekten, die ihre Flügel nicht zurückklappen können.",
  },
  {
    file: "de-fleurs-10.m4a",
    sourceFile: "18159029692349071985.wav",
    targetText: "Für die Archipele und Seen brauchen Sie nicht unbedingt eine Yacht.",
  },
  {
    file: "de-fleurs-swap-11.webm",
    flaggedWords: ["Raum"],
    sourceFile: "1723516658369460617.wav",
    spokenText: "Fernsehberichte zeigen, dass weißer Rauch aus der Anlage entweicht.",
    targetText: "Fernsehberichte zeigen, dass weißer Raum aus der Anlage entweicht.",
  },
  {
    file: "de-fleurs-swap-12.m4a",
    flaggedWords: ["richtige"],
    sourceFile: "3029726758763058964.wav",
    spokenText:
      "Das ist eine wichtige Art um zwischen einigen Verben und Objekten zu unterscheiden.",
    targetText:
      "Das ist eine richtige Art um zwischen einigen Verben und Objekten zu unterscheiden.",
  },
  {
    file: "de-fleurs-swap-13.webm",
    flaggedWords: ["neuer"],
    sourceFile: "13421564449731385833.wav",
    spokenText:
      "Die heiße Schokolade entspricht belgischen Standards. Fruchtsäfte sind zwar teuer, aber hervorragend.",
    targetText:
      "Die heiße Schokolade entspricht belgischen Standards. Fruchtsäfte sind zwar neuer, aber hervorragend.",
  },
  {
    file: "de-fleurs-swap-14.m4a",
    flaggedWords: ["hergestellt"],
    sourceFile: "8799923487800525238.wav",
    spokenText:
      "Die Szenen werden auf den Pyramiden dargestellt, wobei die verschiedenen Pyramiden beleuchtet werden.",
    targetText:
      "Die Szenen werden auf den Pyramiden hergestellt, wobei die verschiedenen Pyramiden beleuchtet werden.",
  },
  {
    file: "pt-fleurs-01.webm",
    sourceFile: "14108995449155939468.wav",
    targetText:
      "Após o acidente, Gibson foi movido para um hospital, mas morreu pouco tempo depois.",
  },
  {
    file: "pt-fleurs-02.m4a",
    sourceFile: "6637203223114806813.wav",
    targetText: "A camada é mais fina debaixo dos mares e mais espessa abaixo das montanhas.",
  },
  {
    file: "pt-fleurs-03.webm",
    sourceFile: "4576494479385541342.wav",
    targetText: "As cenas são exibidas nas pirâmides e diferentes pirâmides ficam iluminadas.",
  },
  {
    file: "pt-fleurs-04.m4a",
    sourceFile: "14704191176589546215.wav",
    targetText: "No clima quente do Oriente Médio, a casa não era tão importante.",
  },
  {
    file: "pt-fleurs-05.webm",
    sourceFile: "12607836848782454698.wav",
    targetText: "Não danificar o lugar manchando ou rachando as construções com pichações.",
  },
  {
    file: "pt-fleurs-06.m4a",
    sourceFile: "3394035870161154936.wav",
    targetText:
      "A correlação entre patologia cerebral e comportamental embasa os cientistas em suas pesquisas.",
  },
  {
    file: "pt-fleurs-07.webm",
    sourceFile: "5356400644163453666.wav",
    targetText: "Mas ainda há muitas semelhanças entre os pássaros e os dinossauros.",
  },
  {
    file: "pt-fleurs-08.m4a",
    sourceFile: "9879928031549014185.wav",
    targetText:
      "Leões são os felinos mais sociais, vivendo em grandes grupos chamados de alcateias.",
  },
  {
    file: "pt-fleurs-09.webm",
    sourceFile: "12747390286688067576.wav",
    targetText: "Muitas pessoas não pensam neles como dinossauros porque têm penas e podem voar.",
  },
  {
    file: "pt-fleurs-10.m4a",
    sourceFile: "1821544804134950261.wav",
    targetText: "Esta é uma maneira importante de distinguir entre alguns verbos e objetos.",
  },
  {
    file: "pt-fleurs-swap-11.webm",
    flaggedWords: ["natal"],
    sourceFile: "16465353713071621886.wav",
    spokenText:
      "Logo após o início das hostilidades, a Grã-Bretanha começou um bloqueio naval à Alemanha.",
    targetText:
      "Logo após o início das hostilidades, a Grã-Bretanha começou um bloqueio natal à Alemanha.",
  },
  {
    file: "pt-fleurs-swap-12.m4a",
    flaggedWords: ["sentado"],
    sourceFile: "10574848004314450267.wav",
    spokenText: "Isso soa sensato, porque o planeta Terra não parece que está se mexendo, parece?",
    targetText: "Isso soa sentado, porque o planeta Terra não parece que está se mexendo, parece?",
  },
  {
    file: "pt-fleurs-swap-13.webm",
    flaggedWords: ["barco"],
    sourceFile: "13009426109299278463.wav",
    spokenText: "Nos deu o trem, o carro e diversas outras formas de transporte.",
    targetText: "Nos deu o trem, o barco e diversas outras formas de transporte.",
  },
  {
    file: "pt-fleurs-swap-14.m4a",
    flaggedWords: ["praia"],
    sourceFile: "16056184139323325137.wav",
    spokenText: "Reportagens televisivas divulgam a fumaça esbranquiçada saindo da planta.",
    targetText: "Reportagens televisivas divulgam a fumaça esbranquiçada saindo da praia.",
  },
];

export const REAL_VOICE_CASES = PUBLIC_RECORDINGS.map((recording) => toRealVoiceCase(recording));
