import { type NumericEntry, type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { z } from "zod";
import { type SectionNavigation } from "../../library/exams/blueprint-contract";
import { type ItemImage } from "../../library/items/item-image";
import { type ItemSetView } from "../../library/items/item-set-view";
import { type ItemCitation } from "../../library/sources/source-citation";
import {
  type WritingPrompt,
  type WritingResult,
  writingNeedsChoiceSchema,
  writtenTasksSchema,
} from "../essays/writing-contract";
import { type ExamAreaColorKey } from "../exam-area-colors";
import { type MockAnswer } from "./mock-answer-contract";

type MockQuestionFormat = "multipleChoice" | "numeric" | "trueFalse" | "typed";

export type MockQuestion = {
  wrongPenalty?: number;
  area: string | null;
  context: string | null;
  entry: (NumericEntry & { locale?: string }) | null;
  format: MockQuestionFormat | "essay";
  image: ItemImage | null;
  itemId: string;
  number: number;
  options: string[] | null;
  question: string;
  select: OptionSelect | null;
  set: ItemSetView | null;
  skillId: string;
  unit: { position: "prefix" | "suffix"; symbol: string } | null;
  visual: LessonVisual | null;
  writing?: WritingPrompt;
};

export type MockDraft = {
  answer: MockAnswer | null;
  durationMs: number;
  flagged: boolean;
  itemId: string;
  revision?: string;
};

export type MockSectionPace = { essaySeconds: number; questionSeconds: number; startedAt: string };

export type MockCurrentSection = {
  changedItemIds: string[];
  changesLeft: number | null;
  deadline: string;
  drafts: MockDraft[];
  kind: "listening" | "speaking" | null;
  pace: MockSectionPace | null;
  plays: { played: number; setId: string }[];
  questionTotal: number;
  questions: MockQuestion[];
  resume: number;
  section: number;
};

export type MockSectionView = {
  breakAfterMinutes: number | null;
  colorKey: ExamAreaColorKey | null;
  essays: number;
  index: number;
  minutes: number;
  name: string | null;
  navigation: SectionNavigation | null;
  questions: number;
  status: "current" | "done" | "upcoming";
  tools: string | null;
};

export const MOCK_REVIEW_OUTCOMES = ["blank", "partial", "right", "wrong"] as const;

export type MockReviewEntry = {
  area: string | null;
  citation: ItemCitation | null;
  context: string | null;
  set: ItemSetView | null;
  correctAnswer: string | null;
  explanation: string | null;
  format: MockQuestionFormat;
  image: ItemImage | null;
  itemId: string;
  learnerAnswer: string | null;
  number: number;
  /** A multiple-choice question's options in the order the mock showed them; null for other formats. */
  options: string[] | null;
  outcome: (typeof MOCK_REVIEW_OUTCOMES)[number];
  question: string;
  /** Time spent on the question, in whole seconds. */
  seconds: number;
  section: number;
  /** The topic (skill) the question tests. */
  topic: string | null;
  total: number;
  unsure: boolean;
  visual: LessonVisual | null;
};

export type MockEssayView = {
  writing: WritingPrompt;
  area: string | null;
  context: string | null;
  grade: WritingResult | null;
  grading?: boolean;
  itemId: string;
  question: string;
  status: "blank" | "graded" | "pending";
  text: string | null;
  unsure: boolean;
};

export type MockSizeSource = {
  formats: "even" | "notice" | null;
  material: boolean;
  pastEdition: { edition: string | null; title: string | null; url: string } | null;
  questions: "notice" | "pastEdition" | "unstated";
  subjects: "even" | "notice" | "pastEdition" | null;
  time: "notice" | "unstated";
};

export type MockAdaptView = { skip: { lessons: number; topics: string[] } };

export type MockLeftOut = {
  name: string | null;
  part:
    | "choice"
    | "listening"
    | "numeric"
    | "practical"
    | "shortAnswer"
    | "speaking"
    | "written"
    | "writtenInFull";
};

export type MockTotal = { high: number; low: number; max: number };

export type MockScoreNotes = {
  total?: MockTotal;
  counts: "points" | "rawPoints" | "rightAnswers";
  noticeScoring: string | null;
  relative: boolean;
  scale: {
    max: number;
    min: number;
    name: string | null;
    passScore: number | null;
    range?: { high: number; low: number };
    score: number | null;
  } | null;
};

export const mockOptionSectionsSchema = z.array(
  z.object({
    availability: writingNeedsChoiceSchema.optional(),
    kind: z.enum(["objective", "written", "listening", "speaking", "practical"]),
    minutes: z.int().positive().nullable(),
    name: z.string(),
    questions: z.int().nonnegative().nullable(),
    session: z.string().nullable(),
    tasks: writtenTasksSchema.optional(),
  }),
);
