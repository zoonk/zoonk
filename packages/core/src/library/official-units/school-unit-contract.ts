import {
  type CurriculumPart,
  type LessonCurriculum,
  type OfficialItem,
} from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import {
  type AtHome,
  type ClassQuestions,
  type SchoolClass,
} from "@zoonk/ai/tasks/schools/school-class-schema";
import { type SchoolUnit } from "@zoonk/ai/tasks/schools/school-unit-schema";
import { type ContentStage } from "@zoonk/db";
import { type CourseCategory } from "@zoonk/utils/categories";
import { type ContentAnalytics } from "../generation/content-analytics";

/** The official items one unit answers, as the curriculum publishes them. */
export type SchoolUnitInput = {
  analytics?: ContentAnalytics;
  category: CourseCategory;
  /** The country whose curriculum it is, as an ISO code. Null for one that belongs to none. */
  country: string | null;
  /** As the country names it ("6º ano", "Grade 6"). */
  grade: string;
  items: OfficialItem[];
  language: string;
  /** How long one of the school's classes lasts. */
  minutes: number;
  stage: ContentStage | null;
  subject: string;
};

export type PlannedUnit = SchoolUnit & { model: string; promptVersion: string; runId: string };

/** A lesson of the unit, with the pieces of the official text it answers. */
export type UnitLesson = {
  curriculum: LessonCurriculum;
  lessonId: string;
  skillIds: string[];
  title: string;
};

/** Where one piece of an item's text is taught. */
export type TaughtPart = CurriculumPart & {
  /** The lesson that teaches it, by its place in the unit. */
  lesson: number | null;
  inClass: boolean;
};

/** An official item reaches its lessons through the skills it asks for. */
export type ItemSkills = { code: string; skillIds: string[] };

/** The library's own rows for the skills a unit names. */
export type UnitSkills = { itemSkills: ItemSkills[]; skillIds: { id: string; name: string }[] };

/**
 * The proof that a lesson or a plan teaches a piece of an official item: which piece, and the
 * reviewer that said yes or no.
 */
export type TaughtProof = {
  asks: string;
  code: string;
  isTaught: boolean;
  /** Null for the plan's own proof. */
  lessonId: string | null;
  model: string;
};

/** Something wrong with what was written for an item, and whether it keeps it from being given. */
export type Finding<Piece extends string = string> = {
  piece: Piece;
  problem: string;
  reviewer: "code" | "solver" | "student" | "teacher";
  stops: boolean;
  /** The words at fault and the ones to put there, when that's all it takes. */
  swap: { from: string; to: string } | null;
};

export type PlanFinding = Finding<"activity" | "check" | "home" | "plan" | "worksheet">;

/** An official document the plan was written from, as people read its name. */
export type PlanSource = { publisher: string | null; title: string; url: string | null };

/**
 * One version of what a teacher gives for the items it answers: the timed steps with what changes
 * in each kind of room, the activity without screens, the quick check and the worksheet, which keep
 * their own copy of every question.
 */
export type TeachingPlan = {
  /** Null when a reader wouldn't send it to a family. */
  atHome: AtHome | null;
  check: ClassQuestions["check"];
  codes: string[];
  /** What its readers still found; on a stopped plan, why no teacher sees it. */
  findings: PlanFinding[];
  /** Times it was fixed after its readers. */
  fixes: number;
  /** The drawing of each thing its figures show, by its look. */
  icons: { look: string; url: string }[];
  language: string;
  minutes: number;
  models: string[];
  proofs: TaughtProof[];
  parts: TaughtPart[];
  plan: SchoolClass;
  sources: PlanSource[];
  stage: ContentStage | null;
  status: "ready" | "stopped";
  worksheet: ClassQuestions["worksheet"];
};
