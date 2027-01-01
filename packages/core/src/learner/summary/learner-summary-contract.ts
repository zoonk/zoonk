import {
  type BuddyGlasses,
  type BuddyKind,
  type CourseLevel,
  type GoalKind,
  type GoalStatus,
} from "@zoonk/db/enums";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { type RegionChoice } from "@zoonk/utils/language-regions";
import { type GoalAudience } from "../../goals/audience-contract";
import { type GoalCountryFields, type GoalRebuild } from "../../goals/country-contract";
import { type GoalCreateInput } from "../../goals/goal-contract";
import { type ReaderScriptView } from "../../language/reading-script/reading-script-contract";
import { type GoalNumber } from "../../plans/goal-number-contract";
import { type GoalStop } from "../../stops/goal-next-contract";

/** Timestamps are epoch milliseconds; signedInAt distinguishes separate sessions for the same learner. */
export type LearnerIdentity = {
  expiresAt: number;
  isAnonymous: boolean;
  signedInAt: number;
  userId: string;
};

export type LearnerTier = "free" | "guest" | "plus";

/** The company whose plan a goal is. */
export type LearnerSummaryCompany = {
  /** `#rrggbb`. */
  color: string | null;
  /**
   * When the company pays for this goal's lessons again. Null unless its month's limit is what
   * stopped it, so until then they're on the learner's own plan.
   */
  lessonsBackAt: number | null;
  logo: string | null;
  name: string;
  slug: string;
};

export type LearnerSummaryGoal = GoalCountryFields &
  ReaderScriptView & {
    audience: GoalAudience | null;
    /** Null for a goal of the learner's own, and once the company's page is taken down. */
    company: LearnerSummaryCompany | null;
    displayName: string;
    /** Set only while the goal follows its course, so that course's page offers to continue it. */
    courseId: string | null;
    /** Courses whose start opens the goal. Every goal on an exam has that exam's page here. */
    startCourseIds?: string[];
    /** Which of its exam page's `jobs` the goal is for, by name; null for any other goal. */
    examJob: string | null;
    /** That job's `id`, the same in every language. */
    examJobId: string | null;
    /** The chapter of the goal's next lesson in that course, so its page marks it; null until it's written. */
    courseChapterId: string | null;
    /** The level of the goal's next lesson in that course, so its page opens there; null with no course. */
    courseLevel: CourseLevel | null;
    /** Calendar days until the target date in the goal's time zone. Zero on the date, null once past or without a date. */
    daysLeft: number | null;
    id: string;
    isActive: boolean;
    isSettingUp: boolean;
    kind: GoalKind;
    /** The language the goal is studied in: its country pickers name countries in it. */
    language: string;
    /** A `flag-icons` code: the goal's country's flag, else its language's; null without one. */
    languageFlag: string | null;
    /** The countries a language goal can pick, named in its language; empty for other goals. */
    regionChoices: RegionChoice[];
    status: GoalStatus;
    /** `YYYY-MM-DD`, or null for a goal without a date. */
    targetDate: string | null;
    targetDateEstimated: boolean;
    targetLanguage: string | null;
    /** Set only when the learner asked for a country. */
    targetRegion: string | null;
    rebuild: GoalRebuild;
    title: string;
  };

/** A goal typed with others that the learner's plan didn't start, kept so it starts without typing it again. */
export type LearnerSummaryWaitingGoal = {
  displayName: string;
  id: string;
  /** The POST /goals body that starts it. */
  input: GoalCreateInput;
  /** As a goal's: the flag it will show once started. */
  languageFlag: string | null;
  locked: boolean;
};

type LearnerSummaryBuddy = {
  beltColor: BeltColor;
  /** Null before any learning; the buddy remains awake without a glow. */
  energy: number | null;
  glasses: BuddyGlasses;
  kind: BuddyKind;
  name: string | null;
  studiedToday: boolean;
};

export type LearnerSummaryDay = { goalId: string; localDate: string };

/** Lessons and mistakes follow the current goal, or the whole history without one. */
export type LearnerSummaryPlaces = {
  /** Account-wide, unlike the active goal's places. */
  certificates: boolean;
  exam: boolean;
  /** The learner has a completed lesson or a save in the selected goal. */
  lessons: boolean;
  mindMaps: boolean;
  mistakes: boolean;
  speaking: boolean;
};

/** The active goal's next stop as Learn shows it, with what starting it takes. */
export type LearnerSummaryNext = Pick<
  GoalStop,
  "easier" | "key" | "kind" | "minutes" | "number" | "title"
>;

type LearnerSummaryAnalytics = {
  disabled: boolean;
  goal: { kind: GoalKind; stage: number | null } | null;
  /** The subscription's plan name, or "free". */
  plan: string;
  /** The learner's choice, or null before one. */
  shareUsageData: boolean | null;
  username: string | null;
};

export type LearnerSummary = {
  account: { email: string; image: string | null; name: string };
  activeGoalId: string | null;
  analytics: LearnerSummaryAnalytics;
  buddy: LearnerSummaryBuddy;
  /** The study day `missions` describes; null without an active goal. */
  day: LearnerSummaryDay | null;
  goals: LearnerSummaryGoal[];
  homeCountry: string | null;
  identity: LearnerIdentity;
  /** The belt and level, or null before any learning. */
  level: { color: BeltColor; level: number } | null;
  /** Today's missions done and offered; null on a day without missions or before it's saved. */
  missions: { done: number; total: number } | null;
  /** The active goal's next stop; null without an active goal or while it has none to start. */
  next: LearnerSummaryNext | null;
  /** Epoch milliseconds of the next time-driven change, including local/UTC midnight and session expiry. */
  nextChangeAt: number;
  places: LearnerSummaryPlaces;
  /** How much of the active goal's plan is done; null without one, and for a quick explanation. */
  progress: GoalNumber | null;
  /** Epoch milliseconds; later values identify newer snapshots. */
  readAt: number;
  soundsEnabled: boolean;
  tier: LearnerTier;
  /** The active goal's saved time zone, or null when it has none yet. */
  timeZone: string | null;
  waitingGoals: LearnerSummaryWaitingGoal[];
};
