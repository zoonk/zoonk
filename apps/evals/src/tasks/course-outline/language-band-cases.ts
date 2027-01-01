import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type CourseOutlineParams } from "@zoonk/ai/tasks/curriculum/course-outline";
import { type CourseLevel } from "@zoonk/db";
import { hasNewScript } from "@zoonk/utils/reading-lessons";
import { type CourseOutlineExpected } from "./scorer";

type LanguageCase = TestCase<CourseOutlineExpected, OptionalCountry<CourseOutlineParams>>;

const LEVELS = ["beginner", "intermediate", "advanced"] as const satisfies CourseLevel[];

const BAND_EXPECTATIONS: Record<(typeof LEVELS)[number], string> = {
  advanced: `
      - C1 and C2: every chapter is a moment a fluent speaker still finds hard, such as reading between the lines, disagreeing tactfully, weighing accounts that don't match or changing register for who's listening. Never everyday errands, a topic to discuss, a kind of text or a point of grammar
  `,
  beginner: `
      - A1 and A2, from zero: the first chapter is a first meeting in exactly 5 lessons (hello, your name and goodbye; what's your name and how are you; please, thanks and sorry; when you didn't understand; the whole meeting)
      - After it, what a newcomer needs soonest and can do with least. Street names, addresses, spelling out, forms and numbers past ten wait for the fourth chapter or later, and the past and plans come after dealing with today
  `,
  intermediate: `
      - B1 and B2: every chapter is something to tell, solve, compare or defend, with something that makes it harder than an everyday errand. Never greetings, simple orders or a point of grammar
  `,
};

const SHARED = `
      - Every chapter is one situation named by what people do in it, and every lesson one part of it named by what they say or do. No chapter or lesson is about letters, sounds, spelling, a tense, a case or a list of words
      - A title reads as somebody there would say it, whole and natural (“Ask someone's name”, never “Ask a name”)
      - Every chapter ends with one lesson marked \`scene\`: its whole situation from start to finish, with nothing new. It's the only lesson that repeats the others
      - No lesson is about a set of words alike (four greetings, left and right, all the colors): its new words come from one small exchange
      - Each lesson can be learned with 2 or 3 new words or phrases (3 or 4 from B1). A part that needs more is split into two lessons
      - No two chapters are the same situation, and no two lessons besides the scene would teach mostly the same phrases
      - Situations happen where the language is spoken, never in a country the learners might come from
      - Shared by every learner of this course level, so it isn't tailored to one person
      - Don't evaluate JSON formatting
`;

const READING = `
      - The language is written in signs these learners don't read. They speak from the first lesson, and the first chapters each have one lesson marked \`reading\` just before the last, where they read a few signs in words the chapter taught, never a chapter or a first lesson about letters
`;

function bandCases({
  course,
  id,
  language,
  levels = LEVELS,
  readerStage,
  targetLanguage,
  written,
}: {
  course: string;
  id: string;
  language: string;
  readerStage?: "youngTeens";
  levels?: readonly (typeof LEVELS)[number][];
  targetLanguage: string;
  written: string;
}): LanguageCase[] {
  const reads = hasNewScript({ readerLanguage: language, targetLanguage });

  return levels.map((level) => ({
    expectations: `
      - MUST be in ${written}
      ${BAND_EXPECTATIONS[level]}
      ${level === "beginner" && reads ? READING : ""}
      ${readerStage ? "Every situation is one an eleven-year-old could really be in, with invented details. Nobody is named in the outline or changes roles. Beginners meet a new classmate and ask a different one their name in the second lesson. Keep plans and stories after the first everyday exchanges. No adult jobs or requests for personal information." : ""}
      ${SHARED}
    `,
    id: `${id}-${level}-band`,
    userInput: { courseTitle: course, language, level, readerStage, targetLanguage },
  }));
}

export const LANGUAGE_BAND_CASES: LanguageCase[] = [
  ...bandCases({
    course: "Spanish",
    id: "school-en-es",
    language: "en",
    readerStage: "youngTeens",
    targetLanguage: "es",
    written: "English",
  }),
  ...bandCases({
    course: "Inglês",
    id: "school-pt-en",
    language: "pt",
    levels: ["beginner"],
    readerStage: "youngTeens",
    targetLanguage: "en",
    written: "Brazilian Portuguese",
  }),
  ...bandCases({
    course: "Alemão",
    id: "pt-german",
    language: "pt",
    targetLanguage: "de",
    written: "Brazilian Portuguese",
  }),
  ...bandCases({
    course: "Italiano",
    id: "pt-italian",
    language: "pt",
    levels: ["beginner"],
    targetLanguage: "it",
    written: "Brazilian Portuguese",
  }),
  ...bandCases({
    course: "Serbian",
    id: "en-serbian",
    language: "en",
    targetLanguage: "sr",
    written: "US English",
  }),
  ...bandCases({
    course: "Japanese",
    id: "en-japanese",
    language: "en",
    targetLanguage: "ja",
    written: "US English",
  }),
  ...(
    [
      ["Mandarin Chinese", "en-mandarin", "zh"],
      ["Arabic", "en-arabic", "ar"],
      ["Hindi", "en-hindi", "hi"],
      ["Korean", "en-korean", "ko"],
      ["Russian", "en-russian", "ru"],
      ["Thai", "en-thai", "th"],
      ["Vietnamese", "en-vietnamese", "vi"],
    ] as const
  ).flatMap(([course, id, targetLanguage]) =>
    bandCases({
      course,
      id,
      language: "en",
      levels: ["beginner"],
      targetLanguage,
      written: "US English",
    }),
  ),
  ...bandCases({
    course: "中国語",
    id: "ja-mandarin",
    language: "ja",
    levels: ["beginner"],
    targetLanguage: "zh",
    written: "Japanese",
  }),
];
