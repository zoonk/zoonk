import "server-only";
import { randomUUID } from "node:crypto";
import { type PlanChangeRequest } from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { type GoalKind, db } from "@zoonk/db";
import { buildEasyRound, isEasyRoundOver } from "../../stops/_utils/easy-round";
import { readPathItem } from "../path/build-path";
import { type PlanOperation } from "../plan-contract";
import {
  type PlanChapter,
  findPlanChapter,
  listPassedBeforeStart,
  listPlanChapters,
} from "./plan-chapters";
import { type Facts, type Resolved } from "./plan-request-settings";

type Move = Extract<PlanOperation, { kind: "moveChapters" }>["moves"][number];

function toMove(chapter: PlanChapter, to: Move["to"]): Move {
  return { skillIds: chapter.skillIds, title: chapter.title, to };
}

/** A chapter already where the learner wants it, which a move would leave as it is. */
function isThere({
  chapter,
  chapters,
  to,
}: {
  chapter: PlanChapter;
  chapters: readonly PlanChapter[];
  to: Move["to"];
}): boolean {
  if (to === "out") {
    return chapter.place !== "ahead";
  }

  return to === "next" && chapters.find(({ place }) => place === "ahead") === chapter;
}

async function resolveMoves(
  { context }: Facts,
  { chapters: asked }: PlanChangeRequest,
): Promise<Resolved> {
  const chapters = await listPlanChapters(context);

  const found = (asked ?? []).map(({ title, to }) => ({
    chapter: findPlanChapter({ chapters, title }),
    title,
    to,
  }));

  const known = found.flatMap(({ chapter, to }) => (chapter ? [{ chapter, to }] : []));
  const leftOut = found.flatMap(({ chapter, title }) => (chapter ? [] : [title]));

  // One of several asked for next can be the chapter already there, and still belongs in the order.
  const alone = known.filter(({ to }) => to === "next").length === 1;

  const moves = known
    .filter(({ chapter, to }) => !isThere({ chapter, chapters, to }) || (to === "next" && !alone))
    .map(({ chapter, to }) => toMove(chapter, to));

  if (moves.length === 0) {
    return { reason: known.length > 0 ? "alreadySet" : "unresolved" };
  }

  return { ...(leftOut.length > 0 && { leftOut }), operation: { kind: "moveChapters", moves } };
}

/**
 * What's right before the learner's start comes back whole and first, keeping its own order. Basics
 * the learner chose to start past come back by taking that choice back.
 */
async function resolveEasierLevel({ context }: Facts): Promise<Resolved> {
  const { pastBasicsAreas } = context.state.settings;

  if (pastBasicsAreas.length > 0) {
    return { operation: { areas: pastBasicsAreas, kind: "setAreaStart", start: "basics" } };
  }

  const passed = await listPassedBeforeStart(context.state.graph);

  return passed.length > 0
    ? {
        operation: {
          kind: "moveChapters",
          moves: passed.map(({ name, skillId }) => ({
            skillIds: [skillId],
            title: name,
            to: "next" as const,
          })),
        },
      }
    : { reason: "alreadySet" };
}

async function resolveEasyRound({ context }: Facts): Promise<Resolved> {
  const { easyRound: asked } = context.state.settings;

  // The one they asked for before still comes first.
  if (asked && !(await isEasyRoundOver({ client: db, goalId: context.goal.id, round: asked }))) {
    return { reason: "alreadySet" };
  }

  const chapters = await listPlanChapters(context);
  const current = chapters.find((chapter) => chapter.place === "ahead" && chapter.chapterId);

  if (!current?.chapterId) {
    return { reason: "unresolved" };
  }

  const { chapterId, title } = current;

  const content = await buildEasyRound({
    goal: context.goal,
    items: context.items.flatMap((item) => readPathItem(item) ?? []),
    now: new Date(),
    round: { chapterId },
    settings: context.state.settings,
  });

  return content
    ? { operation: { chapterId, id: randomUUID(), kind: "addEasyRound", title } }
    : { reason: "unresolved" };
}

const LANGUAGE_RESOLVERS: Partial<
  Record<PlanChangeRequest["kind"], (facts: Facts, request: PlanChangeRequest) => Promise<Resolved>>
> = {
  addEasyRound: resolveEasyRound,
  moveChapters: resolveMoves,
  // It only reorders practice, which never made a language lesson easier.
  setDifficultyBias: () => Promise.resolve({ reason: "invalid" }),
  startLevelBelow: resolveEasierLevel,
};

/** How a language plan takes a change, when it's its own way; undefined for any other. */
export function findLanguageResolver({
  goalKind,
  kind,
}: {
  goalKind: GoalKind;
  kind: PlanChangeRequest["kind"];
}) {
  const resolve =
    goalKind !== "language" && kind === "setDifficultyBias" ? undefined : LANGUAGE_RESOLVERS[kind];

  return (
    resolve &&
    ((facts: Facts, request: PlanChangeRequest): Promise<Resolved> =>
      facts.context.goal.kind === "language"
        ? resolve(facts, request)
        : Promise.resolve({ reason: "notLanguage" }))
  );
}
