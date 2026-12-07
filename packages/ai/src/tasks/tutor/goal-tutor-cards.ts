import { tool } from "ai";
import { z } from "zod";
import {
  GOAL_TUTOR_APP_TOOLS,
  GOAL_TUTOR_APP_TOOLS_DESCRIPTION,
  type GoalTutorAppTool,
} from "./goal-tutor-tools";

const MAX_REQUEST_LENGTH = 500;

/** As long as a goal the learner types to start one. */
const MAX_GOAL_LENGTH = 2000;
const MAX_TOPIC_LENGTH = 80;

export type GoalTutorPlanChangeEffect = {
  /** For topics the learner adds: they come before lessons of the plan's first phase. */
  addedTopicsBeforeBasics?: true;
  /** For added topics: when their first lesson is due with the change. */
  addedTopicsStart?: string;
  /** For more or less time on some areas; lessons gained are negative when it loses some. */
  areaEnds?: {
    area: string;
    lastLessonNow: string;
    lastLessonWithChange: string;
    lessonsGained?: number;
  }[];
  /**
   * For a focus: when each focused area's first lesson is due with the change, and now.
   * `notInPlanByDate` when it still has no lesson because its lessons don't fit by the date, with
   * the daily time (`fitsAtDailyMinutes`) or else the end date (`fitsByEndDate`) that brings it in.
   */
  areaStarts?: {
    area: string;
    firstLessonNow: string | null;
    firstLessonWithChange: string | null;
    fitsAtDailyMinutes?: number;
    fitsByEndDate?: string;
    notInPlanByDate?: true;
  }[];
  endDateAfter: string | null;
  endDateBefore: string | null;
  /**
   * How many more or fewer lessons the plan has with the change; absent when it stays the same or
   * when `topicsLeftOut` lists topics. `estimated` when some aren't written yet.
   */
  lessonCount?: { count: number; estimated?: true; kind: "fewer" | "more" };
  lessonsLeftOut?: string[];
  topicsAdded?: { area: string; topics: string[] }[];
  topicsLeftOut?: { area: string; topics: string[] }[];
} | null;

/** The change itself only happens once the learner confirms it on the card. */
export type GoalTutorPlanChangeResult =
  | {
      effect: GoalTutorPlanChangeEffect;
      /** What the change costs, to say before the learner applies it. */
      cautions: (
        | { area: string; kind: "leavesOutExamSubject"; questions: number }
        | { endDate: string; kind: "endsBeforeDate"; targetDate: string }
      )[];
      /** To answer in words. */
      leftOut: string[];
      /** Set when the change moves the exam off the notice's day. */
      officialExamDate: { date: string; source: string | null } | null;
      /** As the card says it: the plan changes only this way. */
      changes: string;
      status: "proposed";
    }
  | { keptArea: string | null; leftOut: string[]; status: "deepening"; topic: string }
  | { leftOut?: string[]; reason: string; status: "notPossible" }
  /** The plan already works that way, or the change wouldn't move anything in it. */
  | {
      date?: string;
      leftOut: string[];
      minutes?: number;
      plannedTopic?: { date: string | null; title: string };
      reason?: string;
      status: "unchanged";
    }
  | { status: "notReady" | "notUnderstood" };

export type ProposeGoalPlanChange = (request: string) => Promise<GoalTutorPlanChangeResult>;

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
        lessonsLeft?: number;
        minutes?: number[];
        mistakes?: number;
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
        | "everythingFits"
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
 * Every call of one step shares the conversation it answered, and the next step's is longer by
 * that step's own calls and results.
 */
function getStep(messages: readonly unknown[]): number {
  return messages.length;
}

/**
 * A message shows one card, the first a call shows, except that a plan change asked for in the
 * same step wins over a feature whatever order the model calls them in (`changeFirst`). Calls run
 * in order and never reject, so the queue never breaks; a step's calls are all known before any
 * runs (`onInputAvailable`).
 */
export function createCardTools({
  offerAppTool,
  proposePlanChange,
}: {
  offerAppTool: OfferGoalAppTool;
  proposePlanChange: ProposeGoalPlanChange;
}) {
  const card = { shown: false };
  const queue: { last: Promise<unknown> } = { last: Promise.resolve() };

  // The plan changes a step asked for that haven't run yet: their call ids, with the step.
  const changesAhead = new Map<string, number>();

  const inTurn = <T>(call: () => Promise<T>): Promise<T> => {
    const result = queue.last.then(call);
    queue.last = result;
    return result;
  };

  const offer = async ({
    request,
    step,
  }: {
    request: GoalTutorAppToolRequest;
    step: number;
  }): Promise<GoalTutorAppToolResult> => {
    if (card.shown) {
      return { reason: "onePerMessage", status: "unavailable", tool: request.tool };
    }

    if ([...changesAhead.values()].includes(step)) {
      return { reason: "changeFirst", status: "unavailable", tool: request.tool };
    }

    const result = await offerAppTool(request);
    card.shown = result.status === "offered";
    return result;
  };

  const propose = async ({
    request,
    toolCallId,
  }: {
    request: string;
    toolCallId: string;
  }): Promise<GoalTutorPlanChangeResult> => {
    changesAhead.delete(toolCallId);

    if (card.shown) {
      return { reason: "onePerMessage", status: "notPossible" };
    }

    const result = await proposePlanChange(request);
    card.shown = result.status === "proposed" || result.status === "deepening";
    return result;
  };

  return {
    offerAppTool: tool({
      description: GOAL_TUTOR_APP_TOOLS_DESCRIPTION,
      execute: (request, { messages }) => inTurn(() => offer({ request, step: getStep(messages) })),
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
    proposePlanChange: tool({
      description:
        "Proposes a change to the learner's study plan. The app shows it as a card under your answer, and nothing changes until the learner confirms it there.",
      execute: ({ request }, { toolCallId }) => inTurn(() => propose({ request, toolCallId })),
      inputSchema: z.object({
        request: z
          .string()
          .max(MAX_REQUEST_LENGTH)
          .describe(
            "The change the learner asked for, as one self-contained sentence in their language, with every detail the conversation gave",
          ),
      }),
      onInputAvailable: ({ messages, toolCallId }) => {
        changesAhead.set(toolCallId, getStep(messages));
      },
    }),
  };
}
