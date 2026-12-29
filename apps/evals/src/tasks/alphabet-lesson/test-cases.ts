import { type TestCase } from "@/lib/types";
import {
  type GenerateAlphabetLessonParams,
  type ReadingWord,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { pickReadingSigns } from "@zoonk/utils/script-signs";

type AlphabetLessonInput = Omit<
  GenerateAlphabetLessonParams,
  "analytics" | "model" | "reasoning" | "useFallback"
>;

/** What production gives the writer: the signs code picks from the chapter's words. */
function toInput({
  learnerLanguage,
  lesson = 1,
  targetLanguage,
  taught = [],
  words,
}: {
  learnerLanguage: string;
  lesson?: number;
  targetLanguage: string;
  taught?: string[];
  words: [word: string, romanization: string, translation: string][];
}): AlphabetLessonInput {
  const chapterWords = words.map(([word, romanization, translation]): ReadingWord => ({
    romanization,
    translation,
    word,
  }));

  const picked = pickReadingSigns({
    learnerLanguage,
    lesson,
    picks: new Map(Array.from({ length: lesson - 1 }, (_, index) => [index + 1, taught])),
    targetLanguage,
    words: chapterWords.map(({ word }) => word),
  });

  return {
    completes: picked.completes,
    learnerLanguage,
    lesson,
    reads: picked.words,
    signs: picked.signs.map(({ symbol }) => symbol),
    targetLanguage,
    words: chapterWords,
  };
}

export const TEST_CASES: TestCase<unknown, AlphabetLessonInput>[] = [
  {
    expectations: `The first reading lesson for a US English speaker of Japanese: one card for each hiragana in \`signs\`, standard Hepburn romanization, cues that lean on the greetings they already say, vowels described as short and pure, no forms. The intro says each hiragana is one beat of sound, shown in one of those greetings, and never that this is the first Japanese they meet. In US English.`,
    id: "en-ja-hiragana",
    userInput: toInput({
      learnerLanguage: "en",
      targetLanguage: "ja",
      words: [
        ["こんにちは", "konnichiwa", "hello"],
        ["さようなら", "sayōnara", "goodbye"],
        ["ありがとう", "arigatō", "thank you"],
      ],
    }),
  },
  {
    expectations: `The first Cyrillic for a Brazilian Portuguese speaker learning Russian: one card for each letter in \`signs\`, sound cues tied to privet, poka and spasibo or compared to Portuguese sounds, letters that look Latin but sound different (В, Р, С among them) named as such. Stressed О is compared with the closed ô of "avô", never an open ó like "pó", and unstressed О is said to sound closer to a. No forms. In Brazilian Portuguese.`,
    id: "pt-ru-cyrillic",
    userInput: toInput({
      learnerLanguage: "pt",
      targetLanguage: "ru",
      words: [
        ["привет", "privet", "oi"],
        ["пока", "poka", "tchau"],
        ["спасибо", "spasibo", "obrigado"],
      ],
    }),
  },
  {
    expectations: `The first Arabic letters for a Brazilian Portuguese speaker: one card for each letter in \`signs\` with its real joining forms labeled in Portuguese, the intro explaining right-to-left reading and joining in a word they already say, the sound separate from the letter's name, and ا without invented medial forms. It says which vowels of a word they know aren't written. In Brazilian Portuguese.`,
    id: "pt-ar-letters",
    userInput: toInput({
      learnerLanguage: "pt",
      targetLanguage: "ar",
      words: [
        ["مرحبا", "marḥaban", "olá"],
        ["شكرا", "shukran", "obrigado"],
      ],
    }),
  },
  {
    expectations: `The first Hangul for a US English speaker: one card for each letter in \`signs\`, the intro explaining syllable blocks in annyeonghaseyo, plain stops described as unaspirated rather than as English b or d, ㅇ silent at the start of a block, Revised Romanization, no forms. In US English.`,
    id: "en-ko-hangul",
    userInput: toInput({
      learnerLanguage: "en",
      targetLanguage: "ko",
      words: [
        ["안녕하세요", "annyeonghaseyo", "hello"],
        ["감사합니다", "gamsahamnida", "thank you"],
      ],
    }),
  },
  {
    expectations: `Whole Chinese words for a US English speaker, one card each, with pinyin and tone marks. Each cue gives the meaning and one true thing to know the word by; no invented picture story, no stroke or radical theory, nothing about writing by hand. In US English.`,
    id: "en-zh-words",
    userInput: toInput({
      learnerLanguage: "en",
      targetLanguage: "zh",
      words: [
        ["你好", "nǐhǎo", "hello"],
        ["谢谢", "xièxie", "thank you"],
        ["再见", "zàijiàn", "goodbye"],
        ["不客气", "búkèqi", "you're welcome"],
      ],
    }),
  },
  {
    expectations: `Whole Chinese words for a Japanese reader, who knows characters: each cue says how the word differs from Japanese in form, sound or meaning (谢 against 謝, 再见 against 再見), never what the characters are as if they were new. In Japanese.`,
    id: "ja-zh-words",
    userInput: toInput({
      learnerLanguage: "ja",
      targetLanguage: "zh",
      words: [
        ["你好", "nǐhǎo", "こんにちは"],
        ["谢谢", "xièxie", "ありがとう"],
        ["再见", "zàijiàn", "さようなら"],
      ],
    }),
  },
  {
    expectations: `The course's last Hindi reading lesson for a US English speaker: one card for each sign in \`signs\`, marks shown on a syllable with what the mark does to it, and one sentence saying they can now sound out any word. No intro on what Devanagari is, since they've read it for seven lessons. In US English.`,
    id: "en-hi-last-signs",
    userInput: toInput({
      learnerLanguage: "en",
      lesson: 8,
      targetLanguage: "hi",
      taught: [
        "नमस्ते मेरा नाम क ख ग घ ङ च नि छ ज झ नी ञ ट ठ नु ड ढ ण नू थ द ध प ने नै फ ब भ नो नौ ल श ष व य ह नं ऩ",
      ],
      words: [
        ["आज", "āj", "today"],
        ["एक", "ek", "one"],
      ],
    }),
  },
];
