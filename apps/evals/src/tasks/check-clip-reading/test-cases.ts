import path from "node:path";
import { type TestCase } from "@/lib/types";
import { type ClipReadingCheck } from "@zoonk/ai/tasks/audio/check-clip-reading";

export const EVAL_DATA_DIR = path.join(process.cwd(), "data");
export const CLIP_READING_DIR = "clip-reading";

export type ClipReadingInput = {
  /** Under `data/`. */
  clip: string;
  language: string;
  text: string;
  /** Set on clips `generate-clip-reading-clips.ts` voices: `text` read as this language. */
  voicedAs?: string;
};

export type ClipReadingExpected = { reading: ClipReadingCheck["reading"]; says: string };

function clip(
  id: string,
  input: ClipReadingInput,
  expected: ClipReadingExpected,
  origin?: "production",
): TestCase<ClipReadingExpected, ClipReadingInput> {
  return { expected, id, userInput: input, ...(origin ? { origin } : {}) };
}

function right(
  id: string,
  clipPath: string,
  language: string,
  text: string,
  origin?: "production",
) {
  return clip(id, { clip: clipPath, language, text }, { reading: "right", says: text }, origin);
}

function otherWords(id: string, clipPath: string, language: string, text: string, says: string) {
  return clip(id, { clip: clipPath, language, text }, { reading: "otherWords", says });
}

function otherSounds(id: string, clipPath: string, language: string, text: string, says: string) {
  return clip(id, { clip: clipPath, language, text }, { reading: "otherSounds", says });
}

/**
 * Italian words voiced as Portuguese, which said the Portuguese word instead, as the "molta" clip
 * did. Kept only where Gemini 3.8 Flash and Muse Spark both heard it (4 Dec 2026); molto, latte,
 * gelato, sette, pesce and tutto split them.
 */
const PORTUGUESE_READ_ITALIAN = [
  { says: "noite (ˈnojtʃi), the Portuguese word", text: "notte" },
  { says: "doce (ˈdosi), the Portuguese word", text: "dolce" },
];

const LOOK_ALIKES = [
  { language: "de", name: "de-lookalike-kind", text: "Kind" },
  { language: "de", name: "de-lookalike-name", text: "Name" },
  { language: "es", name: "es-lookalike-pie", text: "pie" },
  { language: "fr", name: "fr-lookalike-pain", text: "pain" },
  { language: "it", name: "it-lookalike-pane", text: "pane" },
  { language: "nl", name: "nl-word", text: "fruit" },
  { language: "pt", name: "pt-lookalike-charles", text: "Charles" },
  { language: "pt", name: "pt-lookalike-time", text: "time" },
];

/**
 * Production clips (an old recording of "molta" that says the Portuguese "muita", reported by a
 * learner, and misreads a listen found), clean production clips, the look-alike eval's words read
 * natively and the English way, the speech evals' clips of another word, and Italian words read
 * with Portuguese sounds.
 */
export const TEST_CASES: TestCase<ClipReadingExpected, ClipReadingInput>[] = [
  clip(
    "it-molta-muita",
    { clip: `${CLIP_READING_DIR}/it-molta-muita.wav`, language: "it", text: "molta" },
    { reading: "otherWords", says: "muita (ˈmuj.tɐ), the Portuguese word" },
    "production",
  ),
  right("it-molta-right", `${CLIP_READING_DIR}/it-molta-right.mp3`, "it", "molta"),
  clip(
    "pl-na-widzenia-do",
    { clip: "clip-ending/pl-na-widzenia-misread.mp3", language: "pl", text: "Na widzenia" },
    { reading: "otherWords", says: "Do widzenia" },
    "production",
  ),
  clip(
    "fr-recule-requil",
    { clip: "clip-ending/fr-recule-misread.mp3", language: "fr", text: "Recule" },
    { reading: "otherSounds", says: "requil" },
    "production",
  ),
  right("it-studio-in", "clip-ending/it-studio-in-clean.mp3", "it", "studio in", "production"),
  right("it-viaggio-in", "clip-ending/it-viaggio-in-clean.mp3", "it", "viaggio in", "production"),
  right("it-vado-a", "clip-ending/it-vado-a-clean.mp3", "it", "vado a", "production"),
  right("it-ai", "clip-ending/it-ai-clean.mp3", "it", "ai", "production"),
  right("pl-i", "clip-ending/pl-i-clean.mp3", "pl", "i", "production"),
  right("zh-wo-shi", "clip-ending/zh-wo-shi-clean.mp3", "zh", "我是", "production"),
  right("zh-zai-ji-lou", "clip-ending/zh-zai-ji-lou-clean.mp3", "zh", "在几楼", "production"),
  right(
    "en-your-message-about",
    "clip-ending/en-your-message-about-clean.mp3",
    "en",
    "your message about",
    "production",
  ),
  right(
    "en-rent-sentence",
    "clip-ending/en-rent-sentence-clean.mp3",
    "en",
    "How much is the rent, and what does it include?",
    "production",
  ),
  right("pt-moro-em", "clip-ending/pt-moro-em-clean.mp3", "pt", "moro em"),
  right("es-vivo-en", "clip-ending/es-vivo-en-clean.mp3", "es", "vivo en"),
  right("fr-je-vais-a", "clip-ending/fr-je-vais-a-clean.mp3", "fr", "je vais à"),
  right("ru-ya-zhivu-v", "clip-ending/ru-ya-zhivu-v-clean.mp3", "ru", "я живу в"),
  right("ja-eki-made", "clip-ending/ja-eki-made-clean.mp3", "ja", "駅まで"),
  ...LOOK_ALIKES.flatMap(({ language, name, text }) => [
    right(`${name}-native`, `look-alike/${name}-native.mp3`, language, text),
    otherSounds(`${name}-english`, `look-alike/${name}-english.mp3`, language, text, "English"),
  ]),
  right(
    "pt-disponivel",
    "speech/pt-disponivel-correct.mp3",
    "pt",
    "O apartamento ainda está disponível?",
  ),
  right("pt-pao", "speech/pt-pao-alone.mp3", "pt", "pão"),
  right("es-alquiler", "speech/es-alquiler-correct.mp3", "es", "¿Cuánto cuesta el alquiler?"),
  right(
    "en-available",
    "speech/en-available-correct.mp3",
    "en",
    "Is the apartment still available?",
  ),
  right("zh-library", "speech/zh-library-correct.mp3", "zh", "请问，图书馆在哪里？"),
  right("ga-station", "speech/ga-station-correct.mp3", "ga", "Cá bhfuil an stáisiún traenach?"),
  right("fr-vin", "speech/fr-vin-alone.mp3", "fr", "vin"),
  otherWords("pt-sim-cem", "speech/pt-cem-sim.mp3", "pt", "Sim.", "Cem."),
  otherWords("es-perro-pero", "speech/es-perro-pero.mp3", "es", "Tengo un perro", "Tengo un pero"),
  otherWords(
    "en-ship-sheep",
    "speech/en-ship-sheep.mp3",
    "en",
    "The ship is very big",
    "The sheep is very big",
  ),
  otherWords(
    "en-missing-the",
    "speech/en-missing-the.mp3",
    "en",
    "Can I see the apartment on Saturday?",
    "Can I see apartment on Saturday?",
  ),
  otherWords(
    "zh-library-station",
    "speech/zh-library-station.mp3",
    "zh",
    "请问，图书馆在哪里？",
    "请问，地铁站在哪里？",
  ),
  otherWords(
    "ga-station-shop",
    "speech/ga-station-shop.mp3",
    "ga",
    "Cá bhfuil an stáisiún traenach?",
    "Cá bhfuil an siopa traenach?",
  ),
  otherSounds("zh-name-tone", "speech/zh-name-tone.mp3", "zh", "他叫王明", "他叫汪明"),
  ...PORTUGUESE_READ_ITALIAN.map(({ says, text }) =>
    clip(
      `it-${text}-portuguese`,
      {
        clip: `${CLIP_READING_DIR}/it-${text}-portuguese.mp3`,
        language: "it",
        text,
        voicedAs: "pt",
      },
      { reading: "otherWords", says },
    ),
  ),
];
