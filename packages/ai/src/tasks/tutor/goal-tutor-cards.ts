import { tool } from "ai";
import { z } from "zod";
import { LENS_FORMS, type LensForm } from "../profile/lens-catalog";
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

const MAX_CHANGES = 10;

/** As long as a goal the learner types to start one. */
const MAX_GOAL_LENGTH = 2000;
const MAX_TOPIC_LENGTH = 80;

export type GoalTutorPlanChangeEffect = {
  /** How many more or fewer lessons the plan has with the change; absent when it stays the same. */
  lessonCount?: { count: number; kind: "fewer" | "more" };
  /** The topics the change brings in or takes out. */
  topics: string[];
} | null;

/** The change itself only happens once the learner confirms it on the card. */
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

/** A sentence of the learner's to keep, so the goal's lessons lead with the forms it asks for. */
export type GoalTutorTeachingRequest = { forms: LensForm[]; sentence: string };

export type GoalTutorTeachingResult =
  | {
      /** A figure of the screen in the new form is on its way to the card, or already on it. */
      drawing: boolean;
      /** What the card says the change reaches: this screen and the next lessons. */
      reach: ("lessons" | "screen")[];
      status: "proposed";
    }
  /** The learner already keeps this sentence for this goal. */
  | { status: "alreadySaid" }
  /** The sentence isn't in the learner's message word for word. */
  | { status: "notQuoted" }
  | { status: "notPossible" };

export type GoalTutorChangeResult = {
  plan: GoalTutorPlanChangeResult | null;
  teaching: GoalTutorTeachingResult | null;
};

export type GoalTutorChangeRequest = {
  changes: PlanChangeRequest[];
  teaching: GoalTutorTeachingRequest | null;
};

export type ProposeGoalChange = (request: GoalTutorChangeRequest) => Promise<GoalTutorChangeResult>;

/** The forms the app can draw with the lessons' own components. */
export const DRAWN_FORMS = [
  "diagram",
  "explorable",
  "chart",
  "timeline",
  "code",
] as const satisfies readonly LensForm[];

export type DrawnForm = (typeof DRAWN_FORMS)[number];

export type GoalTutorDrawRequest = { form: DrawnForm; what: string };

export type GoalTutorDrawResult =
  | { status: "drawing" }
  | { reason: "error" | "onePerMessage"; status: "unavailable" };

export type DrawGoalFigure = (request: GoalTutorDrawRequest) => Promise<GoalTutorDrawResult>;

/** What a request nothing in the app can make true asked for, counted for staff without its words. */
export const UNMET_REQUEST_KINDS = [
  "media",
  "deviceSetting",
  "lessonFormat",
  "feature",
  "other",
] as const;

export type UnmetRequestKind = (typeof UNMET_REQUEST_KINDS)[number];

export type CountUnmetRequest = (kind: UnmetRequestKind) => Promise<void>;

const MAX_SENTENCE_LENGTH = 300;
const MAX_WHAT_LENGTH = 400;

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
        /** For an essay: about how many lessons apart the plan practices it; null for `finalWeeks`. */
        lessonsBetween?: number | null;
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
 * A message shows at most one change card, holding every plan and teaching change it asked for,
 * at most one figure (the card's or one of its own) and at most one feature's card beside them.
 * Calls run in order and never reject, so the queue never breaks.
 */
export function createCardTools({
  countUnmetRequest,
  draw,
  offerAppTool,
  proposeChange,
}: {
  countUnmetRequest: CountUnmetRequest;
  draw: DrawGoalFigure;
  offerAppTool: OfferGoalAppTool;
  proposeChange: ProposeGoalChange;
}) {
  const shown = { feature: false, figure: false, plan: false, teaching: false, unmet: false };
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

  const propose = async ({
    changes,
    teaching,
  }: GoalTutorChangeRequest): Promise<GoalTutorChangeResult> => {
    const planShown = shown.plan && changes.length > 0;
    const teachingShown = shown.teaching && teaching !== null;

    const asked = { changes: planShown ? [] : changes, teaching: teachingShown ? null : teaching };

    const result =
      asked.changes.length > 0 || asked.teaching
        ? await proposeChange(asked)
        : { plan: null, teaching: null };

    const { plan } = result;
    const taught = result.teaching;

    shown.plan ||= plan?.status === "proposed" || plan?.status === "deepening";
    shown.teaching ||= taught?.status === "proposed";
    shown.figure ||= taught?.status === "proposed" && taught.drawing;

    return {
      plan: planShown ? { reason: "onePerMessage", status: "notPossible" } : plan,
      teaching: teachingShown ? { status: "notPossible" } : taught,
    };
  };

  const drawFigure = async (request: GoalTutorDrawRequest): Promise<GoalTutorDrawResult> => {
    if (shown.figure) {
      return { reason: "onePerMessage", status: "unavailable" };
    }

    const result = await draw(request);
    shown.figure = result.status === "drawing";
    return result;
  };

  const countUnmet = async (kind: UnmetRequestKind): Promise<{ status: "counted" }> => {
    if (!shown.unmet) {
      shown.unmet = true;
      await countUnmetRequest(kind);
    }

    return { status: "counted" };
  };

  return {
    cantDo: tool({
      description:
        "Counts, for the app's team, a request that nothing in the app can make true, by what it asked for. It saves none of the learner's words.",
      execute: ({ kind }) => inTurn(() => countUnmet(kind)),
      inputSchema: z.object({
        kind: z
          .enum(UNMET_REQUEST_KINDS)
          .describe(
            "media: videos, audio or music in lessons; deviceSetting: what the phone or browser already sets, such as text size, dark mode or reading aloud; lessonFormat: a way of teaching lessons can't take; feature: an app feature that doesn't exist; other",
          ),
      }),
    }),
    draw: tool({
      description:
        "Draws a figure under your answer with the lessons' own interactive components: an exact diagram, a model the learner moves, a chart, a timeline or a program. The app draws and checks it after your words, so say in a sentence what it will show, never that it's done.",
      execute: (request) => inTurn(() => drawFigure(request)),
      inputSchema: z.object({
        form: z.enum(DRAWN_FORMS),
        what: z
          .string()
          .max(MAX_WHAT_LENGTH)
          .describe(
            "What to draw, self-contained, with every name, number and unit it shows, in the learner's language",
          ),
      }),
    }),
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
    proposeChange: tool({
      description:
        "Proposes a change the learner asked for, as one card under your answer: changes to their study plan, one entry per thing they asked, in their order, and a sentence of theirs about how they learn, which the app keeps so their next lessons lead with what it asks for. Nothing changes until the learner taps Apply on the card. The result answers each part.",
      execute: (request) => inTurn(() => propose(request)),
      inputSchema: z.object({
        changes: z.array(planChangeRequestSchema).max(MAX_CHANGES),
        teaching: z
          .object({
            forms: z
              .array(z.enum(LENS_FORMS))
              .describe(
                "What the sentence asks lessons to lead with: diagram (exact drawings to scale), explorable (a drawing or model they change), table, chart, timeline, workedSteps, code or scene (an everyday picture); empty when it asks for none of them",
              ),
            sentence: z
              .string()
              .max(MAX_SENTENCE_LENGTH)
              .describe(
                "The learner's own sentence about how they learn, copied from their message word for word",
              ),
          })
          .nullable()
          .describe(
            "Null unless they asked to change how their lessons teach (what leads a screen, where examples come from, or trying before reading)",
          ),
      }),
    }),
  };
}
