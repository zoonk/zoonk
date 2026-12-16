import "server-only";
import { toPlanEditOperation } from "@zoonk/ai/tasks/plans/normalize-plan-edit";
import { keepReducedOutOfFocus } from "@zoonk/ai/tasks/plans/reduced-focus";
import {
  type PlanChangeEntryResult,
  type PlanChangeReason,
  type PlanChangeRequest,
} from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { checkMockTurns } from "../../sets/_utils/dated-mocks";
import { loadPaperDays } from "../../sets/_utils/long-task-size";
import { isPathOperation } from "../path/path-operations";
import { addDays, fromIsoDate, toIsoDate } from "../path/plan-date";
import { readPracticeAmount, isReviewOff } from "../path/study-choices";
import { type PlanOperation } from "../plan-contract";
import { type OpenDeepening, type PlanEditLesson, type PlannedTopic } from "./deepen-request";
import { withTopicPart } from "./focus-topic-part";
import { type PlanContext } from "./plan-context";
import { toPlanEditInput } from "./plan-edit-input";
import { interpretPlanWords } from "./plan-words";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAYS_PER_WEEK = 7;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

/**
 * The learner's own date for a day the buddy passed on: `today`, `tomorrow`, the next weekday of
 * that name (today included) or a date. Null for anything else.
 */
export function resolveRequestDay({ day, today }: { day: string; today: Date }): string | null {
  const word = day.trim().toLowerCase();

  if (word === "today") {
    return toIsoDate(today);
  }

  if (word === "tomorrow") {
    return toIsoDate(addDays(today, 1));
  }

  const weekday = WEEKDAYS.indexOf(word);

  if (weekday !== -1) {
    return toIsoDate(addDays(today, (weekday - today.getUTCDay() + DAYS_PER_WEEK) % DAYS_PER_WEEK));
  }

  return ISO_DATE.test(word) && toIsoDate(fromIsoDate(word)) === word ? word : null;
}

type Resolved =
  | { dates?: string[]; datesLeftOut?: string[]; operation: PlanOperation }
  | { reason: PlanChangeReason };

type Facts = {
  context: PlanContext;
  /** The exam's paper days in order, read once for the dated mocks. */
  paperDays: () => Promise<(number | null)[]>;
};

/** A day that has passed, or one no date can be made of, holds nothing: it's not a later day. */
function resolveUntil({ day, today }: { day: string | null; today: Date }) {
  if (day === null) {
    return { until: null };
  }

  const until = resolveRequestDay({ day, today });
  return until && until >= toIsoDate(today) ? { until } : null;
}

function resolvePractice({ context }: Facts, request: PlanChangeRequest): Resolved {
  const { settings } = context.state;
  const held = resolveUntil({ day: request.until, today: context.today });

  if (!request.amount || !held) {
    return { reason: "invalid" };
  }

  const current = readPracticeAmount({ settings, today: context.today });

  if (current === request.amount && settings.practice.until === held.until) {
    return { reason: "alreadySet" };
  }

  return { operation: { amount: request.amount, kind: "setPractice", until: held.until } };
}

function resolveReview({ context }: Facts, request: PlanChangeRequest): Resolved {
  const { settings } = context.state;
  const held = resolveUntil({ day: request.until, today: context.today });

  if (request.off === null || !held) {
    return { reason: "invalid" };
  }

  const off = isReviewOff({ settings, today: context.today });

  if (off === request.off && (!off || settings.review.until === held.until)) {
    return { reason: "alreadySet" };
  }

  return { operation: { kind: "setReview", off: request.off, until: request.off ? held.until : null } };
}

function resolveMockCadence({ context }: Facts, request: PlanChangeRequest): Resolved {
  if (context.goal.kind !== "exam") {
    return { reason: "notExam" };
  }

  if (!request.mockCadence) {
    return { reason: "invalid" };
  }

  return context.state.settings.mocks.cadence === request.mockCadence
    ? { reason: "alreadySet" }
    : { operation: { cadence: request.mockCadence, kind: "setMockCadence" } };
}

/**
 * Each day the learner named gets the exam's whole paper: a multi-day exam's days in order, the
 * first named day on its first day; a one-day exam's paper on every day. A day in the exam's last
 * days gets none, since a full paper there would take the place of rest.
 */
async function resolveMockTurns(facts: Facts, request: PlanChangeRequest): Promise<Resolved> {
  const { context } = facts;

  if (context.goal.kind !== "exam") {
    return { reason: "notExam" };
  }

  const today = toIsoDate(context.today);

  const dates = [
    ...new Set(
      (request.days ?? []).flatMap((day) => resolveRequestDay({ day, today: context.today }) ?? []),
    ),
  ]
    .filter((date) => date >= today)
    .toSorted();

  const checks = await Promise.all(
    dates.map((from) => checkMockTurns({ goal: context.goal, today: context.today, turns: [{ from }] })),
  );

  const allowed = dates.filter((_, index) => checks[index] === null);

  if (allowed.length === 0) {
    return { reason: checks.includes("plusRequired") ? "plusRequired" : dates.length > 0 ? "tooCloseToExam" : "invalid" };
  }

  const paperDays = await facts.paperDays();

  const left = dates.filter((date) => !allowed.includes(date));

  return {
    dates: allowed,
    ...(left.length > 0 && { datesLeftOut: left }),
    operation: {
      kind: "addMockTurns",
      turns: allowed.map((from, index) => ({
        day: paperDays[index % paperDays.length] ?? null,
        from,
      })),
    },
  };
}

function resolveTyped(
  { context }: Facts,
  request: PlanChangeRequest,
): Resolved {
  const input = toPlanEditInput({ context });
  const { goal } = context;

  if (request.kind === "setFullCourse") {
    if (goal.kind !== "exam") {
      return { reason: "notExam" };
    }

    return request.fullCourse === null || request.fullCourse === context.state.settings.fullCourse
      ? { reason: request.fullCourse === null ? "invalid" : "alreadySet" }
      : { operation: { fullCourse: request.fullCourse, kind: "setFullCourse" } };
  }

  if (request.kind === "setAim") {
    return goal.kind === "language" && request.aim
      ? { operation: { aim: request.aim, kind: "setAim" } }
      : { reason: goal.kind === "language" ? "invalid" : "notLanguage" };
  }

  if (request.kind === "addExamStrategy") {
    const skillIds = context.state.graph.extraSkills?.map((skill) => skill.skillId) ?? [];

    return skillIds.length > 0
      ? { operation: { kind: "setExtras", skillIds } }
      : { reason: goal.kind === "exam" ? "invalid" : "notExam" };
  }

  const date =
    request.kind === "setTargetDate" && request.date
      ? resolveRequestDay({ day: request.date, today: context.today })
      : null;

  const operation = toPlanEditOperation({
    change: {
      activities: request.activities,
      areas: request.areas,
      bias: request.bias,
      cadence: request.writtenCadence,
      date,
      focus: request.focus,
      kind: request.kind,
      start: request.start,
    },
    input,
  });

  if (!operation || !isPathOperation(operation as PlanOperation, goal.kind)) {
    return { reason: describeMismatch({ goalKind: goal.kind, kind: request.kind }) };
  }

  return { operation: operation as PlanOperation };
}

function describeMismatch({
  goalKind,
  kind,
}: {
  goalKind: PlanContext["goal"]["kind"];
  kind: PlanChangeRequest["kind"];
}): PlanChangeReason {
  const exam = ["setTargetDate", "setWrittenCadence"];
  const language = ["skipActivities", "restoreActivities", "setLanguageFocus"];

  if (exam.includes(kind) && goalKind !== "exam") {
    return "notExam";
  }

  return language.includes(kind) && goalKind !== "language" ? "notLanguage" : "invalid";
}

/** Words the buddy wrote for a change that has to find its skills or lessons in the plan. */
const RESOLVED_KINDS = new Set<PlanChangeRequest["kind"]>([
  "addTopics",
  "deepenTopic",
  "reviseDeepening",
]);

function needsWords(request: PlanChangeRequest): boolean {
  return RESOLVED_KINDS.has(request.kind) || (request.kind === "focusAreas" && Boolean(request.words));
}

type ResolvedWords = {
  leftOut: string[];
  operations: PlanOperation[];
  plannedTopic?: PlannedTopic;
  provenance?: Awaited<ReturnType<typeof interpretPlanWords>>["provenance"];
  revises?: string;
};

async function resolveWords({
  context,
  lesson,
  open,
  request,
}: {
  context: PlanContext;
  lesson?: PlanEditLesson;
  open?: OpenDeepening;
  request: PlanChangeRequest;
}): Promise<ResolvedWords> {
  const text = [request.words, request.areas?.length ? `(${request.areas.join(", ")})` : ""]
    .filter(Boolean)
    .join(" ");

  const { data, provenance } = await interpretPlanWords({
    context,
    kind: request.kind as "addTopics" | "deepenTopic" | "focusAreas" | "reviseDeepening",
    lesson,
    open,
    text,
  });

  const operations =
    request.kind === "focusAreas"
      ? data.operations.map((operation) =>
          operation.kind === "focusAreas"
            ? withTopicPart({ context, operation, request: text })
            : operation,
        )
      : data.operations;

  return {
    leftOut: data.leftOut,
    operations,
    plannedTopic: data.plannedTopic,
    provenance,
    revises: data.revises,
  };
}

function resolveSetting(facts: Facts, request: PlanChangeRequest): Promise<Resolved> | Resolved {
  switch (request.kind) {
    case "setPractice":
      return resolvePractice(facts, request);
    case "setReview":
      return resolveReview(facts, request);
    case "setMockCadence":
      return resolveMockCadence(facts, request);
    case "addMockTurns":
      return resolveMockTurns(facts, request);
    default:
      return resolveTyped(facts, request);
  }
}

export type ResolvedRequests = {
  entries: PlanChangeEntryResult[];
  operations: PlanOperation[];
  plannedTopic?: PlannedTopic;
  provenance?: ResolvedWords["provenance"];
  revises?: string;
};

/**
 * The buddy's changes as plan operations, each one answered: on the card, or why not. A deepening
 * is a card of its own, so the other changes wait for the learner's next message.
 */
export async function resolvePlanRequests({
  context,
  lesson,
  open,
  requests,
}: {
  context: PlanContext;
  lesson?: PlanEditLesson;
  open?: OpenDeepening;
  requests: readonly PlanChangeRequest[];
}): Promise<ResolvedRequests> {
  const once = <T>(load: () => Promise<T>) => {
    const memo: { value?: Promise<T> } = {};
    return () => (memo.value ??= load());
  };

  const facts: Facts = {
    context,
    paperDays: once(() => loadPaperDays(context.goal)),
  };

  type Answer = { request: PlanChangeRequest; resolved: Resolved; words?: ResolvedWords };

  const resolveOne = async (request: PlanChangeRequest): Promise<Answer> => {
    if (!needsWords(request)) {
      return { request, resolved: await resolveSetting(facts, request) };
    }

    const words = await resolveWords({ context, lesson, open, request });
    const [operation] = words.operations;
    return { request, resolved: operation ? { operation } : { reason: "unresolved" }, words };
  };

  const isDeepening = (answer: Answer) =>
    "operation" in answer.resolved && answer.resolved.operation.kind === "deepenTopic";

  // A card for more lessons stands alone, so the other words wait unread until it's answered.
  const deepens = (request: PlanChangeRequest) =>
    request.kind === "deepenTopic" || request.kind === "reviseDeepening";

  const first = await Promise.all(
    requests.map((request) => (deepens(request) ? resolveOne(request) : null)),
  );

  const early = first.find((answer) => answer && isDeepening(answer)) ?? undefined;

  const answers = await Promise.all(
    requests.map(
      (request, index): Promise<Answer> =>
        first[index]
          ? Promise.resolve(first[index])
          : early && needsWords(request)
            ? Promise.resolve({ request, resolved: { reason: "afterDeepening" } })
            : resolveOne(request),
    ),
  );

  const deepening = answers.find((answer) => isDeepening(answer));

  const entries = answers.map(({ request, resolved, words }, index): PlanChangeEntryResult => {
    if (deepening && answers[index] !== deepening && "operation" in resolved) {
      return { kind: request.kind, result: "afterDeepening" };
    }

    if (!("operation" in resolved)) {
      return { kind: request.kind, result: resolved.reason };
    }

    return {
      ...(resolved.dates && { dates: resolved.dates }),
      ...(resolved.datesLeftOut && { datesLeftOut: resolved.datesLeftOut }),
      kind: request.kind,
      ...(words?.leftOut.length && { leftOut: words.leftOut }),
      result: "included",
    };
  });

  const chosen = deepening ? [deepening] : answers;

  const operations = keepReducedOutOfFocus(
    chosen.flatMap((answer) =>
      "operation" in answer.resolved
        ? (answer.words?.operations ?? [answer.resolved.operation])
        : [],
    ),
  );

  const words = answers.find((answer) => answer.words)?.words;

  return {
    entries,
    operations,
    plannedTopic: words?.plannedTopic,
    provenance: words?.provenance,
    revises: deepening?.words?.revises,
  };
}
