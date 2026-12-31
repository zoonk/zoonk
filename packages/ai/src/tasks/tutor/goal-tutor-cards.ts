import { tool } from "ai";
import { z } from "zod";
import { DRAWN_FORMS, type DrawnForm } from "./figure-forms";
import {
  GOAL_TUTOR_APP_TOOLS,
  GOAL_TUTOR_APP_TOOLS_DESCRIPTION,
  type GoalTutorAppTool,
} from "./goal-tutor-tools";
import {
  type PlanChangeEntryResult,
  type PlanChangeRequest,
  planChangeRequestSchema,
} from "./plan-change-requests";

export type ProposeTeachingChange = (input: {
  form: DrawnForm;
  scope: "standing" | "once";
  sentence: string;
}) => Promise<
  | { status: "proposed"; upcomingOnly: boolean }
  | { status: "applied" | "full" | "limit" | "notPossible" | "notQuoted" }
>;

const MAX_CHANGES = 10;

/** As long as a goal the learner types to start one. */
const MAX_GOAL_LENGTH = 2000;
const MAX_TOPIC_LENGTH = 80;

export type GoalTutorPlanChangeEffect = {
  /** How many more or fewer lessons the plan has with the change; absent when it stays the same. */
  lessonCount?: { count: number; kind: "fewer" | "more" };
  /**
   * For chapters the change moves: what comes next, what comes later than it did and what leaves.
   */
  chapters?: { next: string[]; out: string[]; waiting: string[] };
  /** The topics the change brings in or takes out. */
  topics: string[];
} | null;

/** One answer per change asked, in order: on the card, or why not. */
type Entries = { entries: PlanChangeEntryResult[] };

export type GoalTutorPlanChangeResult =
  | (Entries & {
      effect: GoalTutorPlanChangeEffect;
      /** What the change costs, to say before the learner applies it. */
      cautions: { area: string; kind: "leavesOutExamSubject"; questions: number }[];
      /** Set when the change moves the exam off the notice's day. */
      officialExamDate: { date: string; source: string | null } | null;
      /** As the card says it: the plan changes only this way. */
      changes: string;
      status: "proposed";
    })
  | (Entries & { keptArea: string | null; status: "deepening"; topic: string })
  | (Partial<Entries> & { reason: string; status: "notPossible" })
  /** The plan already works that way, or the change wouldn't move anything in it. */
  | (Entries & { plannedTopic?: { title: string }; reason?: string; status: "unchanged" })
  | (Partial<Entries> & { status: "notReady" | "notUnderstood" });

export type ProposeGoalPlanChange = (
  changes: PlanChangeRequest[],
) => Promise<GoalTutorPlanChangeResult>;

export type GoalTutorAppToolResult =
  | {
      offered: {
        cadence?: "biweekly" | "finalWeeks" | "weekly";
        callAvailableAt?: string | null;
        callTimeUsed?: "day" | "rolling30Days" | "total";
        chapter?: string;
        /** For a variety, a content country or a home country: the country, a two-letter code. */
        country?: string;
        course?: string;
        /** For an essay: about how many lessons apart the plan practices it; null when only close to the exam. */
        lessonsBetween?: number | null;
        lessonsLeft?: number;
        minutes?: number[];
        subject?: string;
        /** Besides the full exam; empty when none can be on its own. */
        subjects?: string[];
        /** For Plus: the learner already has it, so its page manages it. */
        subscribed?: boolean;
        unit?: string;
        words?: string[];
      };
      /** The card shows it locked, with what Plus unlocks. */
      plusRequired?: true;
      status: "offered";
      tool: GoalTutorAppTool;
    }
  | {
      reason:
        | "alreadySet"
        | "changeFirst"
        | "countryNotOffered"
        | "noMistakes"
        | "notCountryGoal"
        | "noMock"
        | "notExam"
        | "notLanguage"
        | "notWritten"
        | "nothingDue"
        | "nothingToSkip"
        | "oneSubject"
        | "onePerMessage"
        | "testFailedToday"
        | "unavailable";
      status: "unavailable";
      tool: GoalTutorAppTool;
    };

export type GoalTutorAppToolRequest = {
  /** For a chapter's test: the plan area whose next chapter to test. */
  area: string | null;
  /** For a variety, a content country or a home country: the country, a two-letter code. */
  country: string | null;
  /** For a new goal: what the learner wants, in their words; null to take their whole message. */
  goal: string | null;
  tool: GoalTutorAppTool;
  /** For a new goal: its subject in a few words, to look for a course in the catalog. */
  topic: string | null;
};

export type OfferGoalAppTool = (input: GoalTutorAppToolRequest) => Promise<GoalTutorAppToolResult>;

/**
 * A message shows at most one plan-change card, holding every plan change it asked for, and at
 * most one feature's card beside it. Calls run in order and never reject, so the queue never
 * breaks.
 */
export function createCardTools({
  offerAppTool,
  proposePlanChange,
  proposeTeachingChange,
}: {
  offerAppTool: OfferGoalAppTool;
  proposePlanChange: ProposeGoalPlanChange;
  proposeTeachingChange?: ProposeTeachingChange;
}) {
  const shown = { feature: false, plan: false };
  const queue: { last: Promise<unknown> } = { last: Promise.resolve() };

  const inTurn = <T>(call: () => Promise<T>): Promise<T> => {
    const result = queue.last.then(call);
    queue.last = result;
    return result;
  };

  const offer = async (request: GoalTutorAppToolRequest): Promise<GoalTutorAppToolResult> => {
    if (shown.feature) {
      return { reason: "onePerMessage", status: "unavailable", tool: request.tool };
    }

    const result = await offerAppTool(request);
    shown.feature = result.status === "offered";
    return result;
  };

  const propose = async (changes: PlanChangeRequest[]): Promise<GoalTutorPlanChangeResult> => {
    if (shown.plan) {
      return { reason: "onePerMessage", status: "notPossible" };
    }

    const result = await proposePlanChange(changes);
    shown.plan = result.status === "proposed" || result.status === "deepening";
    return result;
  };

  return {
    offerAppTool: tool({
      description: GOAL_TUTOR_APP_TOOLS_DESCRIPTION,
      execute: (request) => inTurn(() => offer(request)),
      inputSchema: z.object({
        area: z
          .string()
          .nullable()
          .describe(
            "For chapterTest: the plan area whose next chapter to test, exactly as setup.areas names it; null for the plan's next chapter or another tool",
          ),
        country: z
          .string()
          .nullable()
          .describe(
            'For variety, contentCountry and homeCountry: the country, as its ISO 3166-1 alpha-2 code ("AR", "GB"); null for another tool',
          ),
        goal: z
          .string()
          .max(MAX_GOAL_LENGTH)
          .nullable()
          .describe(
            "For startGoal: null when the learner's message only asks to start it, so the app keeps their own words; when it also asks something else, the new goal alone, in their words and language, as they'd type it to start it (without their current goal's name); null for another tool",
          ),
        tool: z.enum(GOAL_TUTOR_APP_TOOLS),
        topic: z
          .string()
          .max(MAX_TOPIC_LENGTH)
          .nullable()
          .describe(
            'For startGoal: the subject in one to three words of their language, as a course would be titled ("Violão", "Inglês", "Python"); null for another tool',
          ),
      }),
    }),
    ...(proposeTeachingChange && {
      proposeTeachingChange: tool({
        description:
          "Draw a requested view of a lesson. Save a standing preference immediately. Never save a one-off request unless the learner later chooses to keep it.",
        execute: (input) => inTurn(() => proposeTeachingChange(input)),
        inputSchema: z.object({
          form: z.enum(DRAWN_FORMS),
          scope: z
            .enum(["standing", "once"])
            .describe(
              "standing only for an ongoing preference stated in this message. once for this example, a bare request or uncertain scope.",
            ),
          sentence: z
            .string()
            .describe(
              "Quote the exact request from the learner’s latest message, unchanged and in their language.",
            ),
        }),
      }),
    }),
    proposePlanChange: tool({
      description:
        "Proposes changes to the learner's study plan, one entry per thing they asked, in their order. The app shows them together as one card under your answer, and nothing changes until the learner confirms it there. The result answers each entry.",
      execute: ({ changes }) => inTurn(() => propose(changes)),
      inputSchema: z.object({ changes: z.array(planChangeRequestSchema).min(1).max(MAX_CHANGES) }),
    }),
  };
}
