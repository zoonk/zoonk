import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Goal, and, prisma, queryRows, sql } from "@zoonk/db";
import { readStringArray } from "@zoonk/utils/json";
import { type FollowUp } from "../../follow-ups/follow-up-contract";
import { readSkillMistakeSignals } from "../../learner/read-skill-mistake-signals";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { getContentOwner } from "../../library/_utils/content-organization";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { type QuestionBank, getQuestionOwner } from "../../library/items/question-bank";
import { leaveOutCompanyWritten } from "../../library/lessons/company-written";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import {
  SECOND_TAKE_KEY_WHERE,
  getSecondTakeSkillId,
} from "../../library/second-takes/second-take-identity";
import { readLessonRedos } from "../../plans/_utils/lesson-redos";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { type ActiveBlock, type PathFacts, type StopClient } from "./path-facts";

const REDO_KEY = "redo:";
const ANOTHER_WAY_KEY = "anotherWay:";

export type ReturningLesson =
  | { kind: "anotherWay"; skillId: string }
  | { kind: "redo"; redoId: string };

export function readReturningKey(key: string): ReturningLesson | null {
  if (key.startsWith(REDO_KEY)) {
    return { kind: "redo", redoId: key.slice(REDO_KEY.length) };
  }

  return key.startsWith(ANOTHER_WAY_KEY)
    ? { kind: "anotherWay", skillId: key.slice(ANOTHER_WAY_KEY.length) }
    : null;
}

type ReturnedBlock = {
  lessonRedoId?: string | null;
  returning?: string | null;
  skillIds: readonly string[];
};

function isReturningBlock({
  payload,
  returning,
}: {
  payload: ReturnedBlock;
  returning: ReturningLesson;
}): boolean {
  return returning.kind === "redo"
    ? payload.lessonRedoId === returning.redoId
    : payload.returning === "anotherWay" && payload.skillIds.includes(returning.skillId);
}

export function findReturningBlock({
  facts,
  returning,
}: {
  facts: Pick<PathFacts, "active">;
  returning: ReturningLesson;
}): ActiveBlock | null {
  return facts.active.find(({ payload }) => isReturningBlock({ payload, returning })) ?? null;
}

/** The lesson a stop brings back, while the learner's ask or its teaching is still there. */
export async function findReturningLessonId({
  facts,
  goal,
  returning,
}: {
  facts: Pick<PathFacts, "graph" | "settings">;
  goal: Goal;
  returning: ReturningLesson;
}): Promise<string | null> {
  if (returning.kind === "redo") {
    const redo = readLessonRedos(facts.settings).find(({ id }) => id === returning.redoId);
    return redo?.status === "pending" ? redo.lessonId : null;
  }

  const bank = await loadQuestionBank({ goal, graph: facts.graph });
  const lessons = await loadSecondTakes({ bank, client: prisma, skillIds: [returning.skillId] });
  return lessons.get(returning.skillId)?.id ?? null;
}

export function toReturningPayload({
  lesson,
  returning,
}: {
  lesson: { skills: readonly { skillId: string }[]; title: string };
  returning: ReturningLesson;
}): BlockPayload {
  return returning.kind === "redo"
    ? toBlockPayload({
        lessonRedoId: returning.redoId,
        returning: "asked",
        skillIds: lesson.skills.map((skill) => skill.skillId),
        title: lesson.title,
      })
    : toBlockPayload({
        returning: "anotherWay",
        skillIds: [returning.skillId],
        title: lesson.title,
      });
}

type Input = { client: StopClient; facts: PathFacts; goal: Goal; now: Date; userId: string };

function loadBank({ client, facts, goal }: Pick<Input, "client" | "facts" | "goal">) {
  return loadQuestionBank({ goal, graph: facts.graph, tx: client });
}

export type ReturningStop = {
  active: ActiveBlock | null;
  key: string;
  lessonId: string;
  returning: ReturningLesson;
  title: string;
};

function toStop({
  facts,
  lesson,
  returning,
}: {
  facts: PathFacts;
  lesson: { id: string; title: string };
  returning: ReturningLesson;
}): ReturningStop {
  return {
    active: findReturningBlock({ facts, returning }),
    key:
      returning.kind === "redo"
        ? `${REDO_KEY}${returning.redoId}`
        : `${ANOTHER_WAY_KEY}${returning.skillId}`,
    lessonId: lesson.id,
    returning,
    title: lesson.title,
  };
}

/** What already came back in the goal's finished and skipped blocks, so nothing is offered twice. */
async function loadReturned({
  client,
  userId,
}: Pick<Input, "client" | "userId">): Promise<ReturnedBlock[]> {
  const rows = await queryRows(
    sql`
    SELECT b.payload ->> 'lessonRedoId' AS "lessonRedoId", b.payload ->> 'returning' AS returning,
      b.payload -> 'skillIds' AS "skillIds"
    FROM study_session_blocks b JOIN study_sessions s ON s.id = b.session_id
    WHERE s.user_id = ${userId}::uuid AND b.kind = 'learn' AND b.status <> 'active'
      AND (b.payload ->> 'returning' = 'anotherWay' OR b.payload ->> 'lessonRedoId' IS NOT NULL)
  `,
    {
      lessonRedoId: { codecId: "pg/text@1", nullable: true },
      returning: { codecId: "pg/text@1", nullable: true },
      skillIds: { codecId: "pg/jsonb@1", nullable: true },
    },
    client,
  );

  return rows.map((row) => ({ ...row, skillIds: readStringArray(row.skillIds) }));
}

/** The oldest lesson the learner asked to redo and hasn't yet, unless the path still holds it ahead. */
async function findAskedRedo({ client, facts, userId }: Input): Promise<ReturningStop | null> {
  const ahead = new Set(
    facts.items.flatMap((item) => (item.status === "todo" && item.lessonId ? [item.lessonId] : [])),
  );

  const pending = readLessonRedos(facts.settings).filter(
    (redo) => redo.status === "pending" && !ahead.has(redo.lessonId),
  );

  if (pending.length === 0) {
    return null;
  }

  const [lessons, returned] = await Promise.all([
    client.orm.public.Lesson.where(startableLessonWhere(userId))
      .where((row) => and(row.id.in(pending.map((redo) => redo.lessonId)), row.setAsideAt.isNull()))
      .select("id", "title")
      .all(),
    loadReturned({ client, userId }),
  ]);

  const passedOver = new Set(returned.flatMap((block) => block.lessonRedoId ?? []));

  return (
    pending.flatMap((redo) => {
      const lesson = passedOver.has(redo.id)
        ? undefined
        : lessons.find((row) => row.id === redo.lessonId);

      return lesson
        ? [toStop({ facts, lesson, returning: { kind: "redo", redoId: redo.id } })]
        : [];
    })[0] ?? null
  );
}

async function listSecondTakesDue({ client, facts, now, userId }: Input): Promise<string[]> {
  const signals = await readSkillMistakeSignals({
    db: client,
    now,
    skillIds: facts.graph.skills.map((skill) => skill.skillId),
    userId,
  });

  return [...signals]
    .filter(([, signal]) => signal.dueSecondTake)
    .toSorted(
      ([, first], [, second]) =>
        (second.latestMiss?.answeredAt.getTime() ?? 0) -
        (first.latestMiss?.answeredAt.getTime() ?? 0),
    )
    .map(([skillId]) => skillId);
}

async function loadSecondTakes({
  bank,
  client,
  skillIds,
}: Pick<Input, "client"> & { bank: QuestionBank; skillIds: readonly string[] }) {
  const lessons = await client.orm.public.Lesson.where(libraryRowsVisibleTo(bank.viewerId))
    .where(SECOND_TAKE_KEY_WHERE)
    .where((lesson) => lesson.skills.some((row) => row.skillId.in([...skillIds])))
    .select(
      "contentStatus",
      "id",
      "identityKey",
      "organizationId",
      "ownerId",
      "setAsideAt",
      "title",
      "visibility",
    )
    .include("steps", (steps) => steps.where(CURRENT_STEPS).count())
    .all();

  return new Map(
    lessons.flatMap((lesson) => {
      const skillId = getSecondTakeSkillId(lesson.identityKey);

      return skillId && isDeepStrictEqual(getContentOwner(lesson), getQuestionOwner(bank, skillId))
        ? [[skillId, lesson] as const]
        : [];
    }),
  );
}

async function findSecondTake(input: Input): Promise<ReturningStop | null> {
  const due = await listSecondTakesDue(input);

  if (due.length === 0) {
    return null;
  }

  const [bySkill, returned] = await Promise.all([
    loadBank(input).then((bank) => loadSecondTakes({ bank, client: input.client, skillIds: due })),
    loadReturned(input),
  ]);

  return (
    due.flatMap((skillId) => {
      const lesson = bySkill.get(skillId);
      const returning = { kind: "anotherWay" as const, skillId };

      return lesson?.contentStatus === "completed" &&
        !lesson.setAsideAt &&
        lesson.steps > 0 &&
        !returned.some((payload) => isReturningBlock({ payload, returning }))
        ? [toStop({ facts: input.facts, lesson, returning })]
        : [];
    })[0] ?? null
  );
}

/**
 * The lesson that came back for the learner: one they asked to redo before one their mistakes call
 * for, and one at a time.
 */
export async function loadReturningLesson(input: Input): Promise<ReturningStop | null> {
  return (await findAskedRedo(input)) ?? findSecondTake(input);
}

/**
 * Asks for one lesson at a time that teaches a missed skill another way: the first with none written
 * or failed. What a company wrote itself is taught only its way.
 */
export async function listSecondTakesOwed(input: Input): Promise<FollowUp[]> {
  const due = await leaveOutCompanyWritten(await listSecondTakesDue(input), input.client);

  if (due.length === 0) {
    return [];
  }

  const bank = await loadBank(input);
  const bySkill = await loadSecondTakes({ bank, client: input.client, skillIds: due });

  const unwritten = due.find((skillId) => {
    const row = bySkill.get(skillId);
    return !row || (row.contentStatus === "pending" && !row.setAsideAt);
  });

  if (!unwritten) {
    return [];
  }

  const { organizationId, teamOnly } = getQuestionOwner(bank, unwritten);

  return [
    {
      input: {
        ...(organizationId && { contentOwner: { organizationId, teamOnly } }),
        skillId: unwritten,
        userId: input.userId,
      },
      kind: "writeSecondTake",
    },
  ];
}
