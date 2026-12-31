import { type CourseCategory } from "@zoonk/utils/categories";
import { type CefrLevel } from "@zoonk/utils/cefr";
import {
  type ContentStage,
  type CourseFormat,
  type CourseLevel,
  type GoalKind,
  type ItemFormat,
  type StepKind,
} from "../../index";
import { type Localized, type LocalizedObject, type SeedLanguage } from "../_utils/localize";

export type SeedSkill = {
  key: string;
  name: Localized;
  description: Localized;
  example?: Localized;
  useCase?: Localized;
  hard?: boolean;
  level: CourseLevel | null;
  prerequisites?: readonly string[];
};

export type SeedItem = {
  key: string;
  skill: string;
  format: ItemFormat;
  /** Starting difficulty on the IRT-style scale: -1 easy, 0 medium, 1 hard. */
  difficulty: number;
  exam?: string;
  content: LocalizedObject;
};

export type SeedStep = {
  kind: StepKind;
  content: LocalizedObject;
  /** Stable identity for a screen whose position can move. */
  seedKey?: string;
  /** The lesson's first skill when absent. */
  skill?: string;
  word?: string;
  sentence?: string;
  screen?: "application";
};

type SeedLessonWord = {
  word: string;
  translation: Localized;
  distractors: string[];
  note?: Localized;
};

type SeedLessonSentence = {
  sentence: string;
  translation: Localized;
  explanation: Localized;
  distractors: string[];
  translationDistractors: Localized[];
};

export type SeedLesson = {
  key: string;
  title: Localized;
  description: Localized;
  canDo?: Localized;
  minutes: number;
  skills: readonly string[];
  steps?: readonly SeedStep[];
  words?: readonly SeedLessonWord[];
  sentences?: readonly SeedLessonSentence[];
};

/** What a lesson shows before it's opened. A real one is written by a model, a seeded one by hand. */
export type SeedCover = {
  /** One line, up to two on a phone. */
  line: Localized;
  /** A library picture's name, with its files in Main's `public/lesson-icons`. */
  picture: string;
  /** Names a stage that starts with this lesson, in a chapter that takes more than one. */
  setTitle: Localized;
};

/** By lesson key. */
export type SeedCovers = Readonly<Record<string, SeedCover>>;

export type SeedChapter = {
  key: string;
  title: Localized;
  description: Localized;
  objectives: readonly Localized[];
  level: CourseLevel;
  area?: Localized;
  /** 1 to 5, from how often the exam asks the chapter's topics. */
  weight?: number;
  writtenTest?: boolean;
  tools?: readonly { essential: boolean; name: Localized }[];
  lessons: readonly SeedLesson[];
};

type SeedVocabulary = {
  text: string;
  pronunciation?: Localized;
  /** How a word in another script reads in Latin letters, shown under it. */
  romanization?: string;
  tip?: Localized;
};

type SeedLevelTestPassage = {
  id: string;
  level: CefrLevel;
  skill: "listening" | "reading";
  passage: string;
  question: string;
  options: string[];
};

/** The language pair's level test bank, shaped as core's `levelTestBankSchema` reads it. */
export type SeedLevelTest = {
  questions: (SeedLevelTestPassage & { answerIndex: number })[];
  confirmations: (SeedLevelTestPassage & { answerIndices: number[] })[];
};

export type SeedCourse = {
  key: string;
  /** Course slugs are unique per organization, so each language has its own. */
  slug: Localized;
  title: Localized;
  description: Localized;
  format: CourseFormat;
  /** The goals that follow it, when its format doesn't say: an exam is taught in subject courses. */
  goalKind?: GoalKind;
  category: CourseCategory;
  languages: readonly SeedLanguage[];
  /** Whose age it's written for. Null is anyone's, from 15 on. */
  stage?: ContentStage;
  targetLanguage?: string;
  chapters: readonly SeedChapter[];
  covers: SeedCovers;
  explanations?: readonly SeedLesson[];
  skills: readonly SeedSkill[];
  items: readonly SeedItem[];
  words?: readonly SeedVocabulary[];
  sentences?: readonly SeedVocabulary[];
  /** A language course's level test, so its learners' level check opens without writing one. */
  levelTest?: SeedLevelTest;
};
