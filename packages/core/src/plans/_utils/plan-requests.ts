import "server-only";
import { toPlanEditOperation } from "@zoonk/ai/tasks/plans/normalize-plan-edit";
import { matchAreas } from "@zoonk/ai/tasks/plans/plan-edit-areas";
import { keepReducedOutOfFocus } from "@zoonk/ai/tasks/plans/reduced-focus";
import {
  CADENCE_OF_PACE,
  type PlanChangeEntryResult,
  type PlanChangeReason,
  type PlanChangeRequest,
} from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { loadPaperDays } from "../../stops/_utils/long-task-size";
import { isPathOperation } from "../path/path-operations";
import { listWrittenOnlyAreas } from "../path/written-practice";
import { type PlanOperation, anyPlanOperationSchema } from "../plan-contract";
import { type OpenDeepening, type PlanEditLesson, type PlannedTopic } from "./deepen-request";
import { findLanguageResolver } from "./language-requests";
import { type PlanContext } from "./plan-context";
import { toPlanEditInput } from "./plan-edit-input";
import {
  type Facts,
  type Resolved,
  findMovedPapers,
  findSettingResolver,
  resolveRequestDay,
} from "./plan-request-settings";
import { interpretPlanWords } from "./plan-words";

function resolveTyped({ context }: Facts, request: PlanChangeRequest): Resolved {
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
      cadence: request.writtenCadence && CADENCE_OF_PACE[request.writtenCadence],
      date,
      focus: request.focus,
      kind: request.kind,
      start: request.start,
    },
    input,
  });

  const parsed = anyPlanOperationSchema.safeParse(operation);

  if (!parsed.success || !isPathOperation(parsed.data, goal.kind)) {
    return { reason: describeMismatch({ goalKind: goal.kind, kind: request.kind }) };
  }

  return { operation: parsed.data };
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

type WordsKind = "addTopics" | "deepenTopic" | "focusAreas" | "reviseDeepening";

/** The kind of a change whose words must find its skills or lessons in the plan; null otherwise. */
function toWordsKind(request: PlanChangeRequest): WordsKind | null {
  const { kind } = request;

  if (kind === "addTopics" || kind === "deepenTopic" || kind === "reviseDeepening") {
    return kind;
  }

  return kind === "focusAreas" && request.words ? kind : null;
}

function needsWords(request: PlanChangeRequest): boolean {
  return toWordsKind(request) !== null;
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
  request: PlanChangeRequest & { kind: WordsKind };
}): Promise<ResolvedWords> {
  const text = [request.words, request.areas?.length ? `(${request.areas.join(", ")})` : ""]
    .filter(Boolean)
    .join(" ");

  const { data, provenance } = await interpretPlanWords({
    context,
    kind: request.kind,
    lesson,
    lessons: request.lessons,
    open,
    text,
  });

  return {
    leftOut: data.leftOut,
    operations: data.operations,
    plannedTopic: data.plannedTopic,
    provenance,
    revises: data.revises,
  };
}

function resolveSetting(facts: Facts, request: PlanChangeRequest): Promise<Resolved> | Resolved {
  const resolve =
    findSettingResolver(request.kind) ??
    findLanguageResolver({ goalKind: facts.context.goal.kind, kind: request.kind }) ??
    resolveTyped;

  return resolve(facts, request);
}

const MAX_WORDS_CHANGES = 3;

function once<T>(load: () => Promise<T>): () => Promise<T> {
  const memo: { value?: Promise<T> } = {};
  return () => (memo.value ??= load());
}

/** A card for more lessons stands alone, so the other words wait unread until it's answered. */
function deepens(request: PlanChangeRequest): boolean {
  return request.kind === "deepenTopic" || request.kind === "reviseDeepening";
}

function findRequestedTargetDate({
  context,
  requests,
}: {
  context: PlanContext;
  requests: readonly PlanChangeRequest[];
}): string | null {
  const date = requests.find((request) => request.kind === "setTargetDate")?.date;
  return date ? resolveRequestDay({ day: date, today: context.today }) : null;
}

/** The written tests named beside other areas in a change of lessons, which has none of theirs. */
function listWrittenLeftOut({
  operations,
  request,
  written,
}: {
  operations: readonly PlanOperation[];
  request: PlanChangeRequest;
  written: readonly string[];
}): string[] {
  const changed = operations.flatMap((operation) => ("areas" in operation ? operation.areas : []));
  const left = written.filter((area) => !changed.includes(area));

  return changed.length > 0 ? matchAreas({ areas: left, values: request.areas }) : [];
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
  // Words cost a model call each, so one answer reads only the first few.
  const wordy = new Set(
    requests
      .filter((request) => needsWords(request) && (open || request.kind !== "reviseDeepening"))
      .slice(0, MAX_WORDS_CHANGES),
  );

  const facts: Facts = {
    context,
    movedPapers: findMovedPapers({ context, requests }),
    paperDays: once(() => loadPaperDays(context.goal)),
    targetDate: findRequestedTargetDate({ context, requests }),
  };

  type Answer = { request: PlanChangeRequest; resolved: Resolved; words?: ResolvedWords };

  const resolveOne = async (request: PlanChangeRequest): Promise<Answer> => {
    const kind = toWordsKind(request);

    if (!kind) {
      return { request, resolved: await resolveSetting(facts, request) };
    }

    if (kind === "reviseDeepening" && !open) {
      return { request, resolved: { reason: "noOpenCard" } };
    }

    if (!wordy.has(request)) {
      return { request, resolved: { reason: "unresolved" } };
    }

    // Outside a lesson there's no lesson to deepen: the words name a topic, and a topic the plan
    // already teaches comes back as more lessons on it.
    const readAs = kind === "deepenTopic" && !lesson ? "addTopics" : kind;

    const words = await resolveWords({
      context,
      lesson,
      open,
      request: { ...request, kind: readAs },
    });

    const [operation] = words.operations;
    return { request, resolved: operation ? { operation } : { reason: "unresolved" }, words };
  };

  const isDeepening = (answer: Answer) =>
    "operation" in answer.resolved && answer.resolved.operation.kind === "deepenTopic";

  const first = await Promise.all(
    requests.map((request) => (deepens(request) ? resolveOne(request) : Promise.resolve(null))),
  );

  const early = first.find((answer) => answer && isDeepening(answer)) ?? undefined;

  const answers = await Promise.all(
    requests.map((request, index): Promise<Answer> => {
      const known = first[index];

      if (known) {
        return Promise.resolve(known);
      }

      return early && needsWords(request)
        ? Promise.resolve({ request, resolved: { reason: "afterDeepening" } })
        : resolveOne(request);
    }),
  );

  const deepening = answers.find((answer) => isDeepening(answer));
  const written = listWrittenOnlyAreas({ ...context.state, goal: context.goal });

  const entries = answers.map(({ request, resolved, words }, index): PlanChangeEntryResult => {
    if (deepening && answers[index] !== deepening && "operation" in resolved) {
      return { kind: request.kind, result: "afterDeepening" };
    }

    if (!("operation" in resolved)) {
      return { kind: request.kind, result: resolved.reason };
    }

    const leftOut = [
      ...(words?.leftOut ?? resolved.leftOut ?? []),
      ...listWrittenLeftOut({
        operations: words?.operations ?? [resolved.operation],
        request,
        written,
      }),
    ];

    return {
      ...(resolved.dates && { dates: resolved.dates }),
      ...(resolved.datesLeftOut && { datesLeftOut: resolved.datesLeftOut }),
      kind: request.kind,
      ...(leftOut.length > 0 && { leftOut }),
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
