import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, and, found, or, queryRows, sql } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { toKey } from "../../../view-models/syllabus/_utils/syllabus-subjects";
import { renameNamedValues } from "./rename-named-values";

type Names = ReadonlyMap<string, string>;
type Input = { examBlueprintId: string; language: string; names: Names };

const storedJson = z.record(z.string(), z.json());

/** Subjects the learner said they know, the focus test's areas and its suggested focus. */
const GOAL_DETAIL_KEYS = new Set(["areas", "focus", "knownSubjects", "name", "shortName"]);
const OFFER_KEYS = new Set(["subject", "subjects"]);

/** A requested paper is keyed by its kind, day and subject, as `mockPaperKey` writes it. */
function renamePaperKey(key: unknown, names: Names): unknown {
  if (typeof key !== "string" || !key.startsWith("[")) {
    return key;
  }

  const parsed: unknown = JSON.parse(key);

  if (!Array.isArray(parsed) || typeof parsed[2] !== "string") {
    return key;
  }

  return JSON.stringify([parsed[0], parsed[1], names.get(parsed[2]) ?? parsed[2]]);
}

function renameRequestedMock(request: unknown, names: Names): unknown {
  if (!isJsonObject(request)) {
    return request;
  }

  const papers = Array.isArray(request.papers)
    ? request.papers.map((key: unknown) => renamePaperKey(key, names))
    : request.papers;

  const shape = renameNamedValues(request.shape, names, new Set(["area"]));
  return { ...request, papers, shape };
}

async function renameGoals(tx: TransactionClient, input: Input) {
  const { examBlueprintId, language } = input;

  const goals = await queryRows(
    sql`
    SELECT id, details, requested_mock AS "requestedMock" FROM goals
    WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language}
    ORDER BY id FOR UPDATE`,
    {
      details: "pg/jsonb@1",
      id: "pg/text@1",
      requestedMock: { codecId: "pg/jsonb@1", nullable: true },
    },
    tx,
  );

  for (const goal of goals) {
    const details = renameNamedValues(goal.details, input.names, GOAL_DETAIL_KEYS);
    const requestedMock = renameRequestedMock(goal.requestedMock, input.names);
    const detailsChanged = !isDeepStrictEqual(details, goal.details);
    const requestChanged = !isDeepStrictEqual(requestedMock, goal.requestedMock);

    if (detailsChanged || requestChanged) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await found(
        tx.orm.public.Goal.where({ id: goal.id }).updateAll({
          ...(detailsChanged && { details: storedJson.parse(details) }),
          ...(requestChanged && { requestedMock: storedJson.parse(requestedMock) }),
        }),
      );
    }
  }

  return goals.map((goal) => goal.id);
}

/** A subject's question thread and the offers in its answers point at the subject's page by key. */
async function renameSubjectQuestions(tx: TransactionClient, goalIds: string[], names: Names) {
  const keys = new Map([...names].map(([before, after]) => [toKey(before), toKey(after)] as const));

  const threads = await tx.orm.public.LessonQuestionThread.where((row) =>
    and(
      row.subjectGoalId.in(goalIds),
      row.subjectKey.in([...new Set([...keys.keys(), ...keys.values()])]),
    ),
  )
    .select("id", "subjectGoalId", "subjectKey", "userId")
    .all();

  const threadKey = (thread: (typeof threads)[number], subjectKey: string | null) =>
    JSON.stringify([thread.subjectGoalId, thread.userId, subjectKey]);

  const taken = new Set(threads.map((thread) => threadKey(thread, thread.subjectKey)));

  for (const thread of threads) {
    const subjectKey = thread.subjectKey ? keys.get(thread.subjectKey) : undefined;

    // A thread already under the new key keeps it; the old one stays reachable by its own key.
    if (
      subjectKey &&
      subjectKey !== thread.subjectKey &&
      !taken.has(threadKey(thread, subjectKey))
    ) {
      // oxlint-disable-next-line no-await-in-loop -- Each thread gets its own key, in turn on the transaction's one connection.
      await found(
        tx.orm.public.LessonQuestionThread.where({ id: thread.id }).updateAll({ subjectKey }),
      );

      taken.delete(threadKey(thread, thread.subjectKey));
      taken.add(threadKey(thread, subjectKey));
    }
  }

  const questions = await tx.orm.public.LessonQuestion.where((row) =>
    row.thread.some((threadRow) =>
      or(threadRow.goalId.in(goalIds), threadRow.subjectGoalId.in(goalIds)),
    ),
  )
    .select("id", "toolOffer")
    .all();

  for (const question of questions.filter((row) => isJsonObject(row.toolOffer))) {
    const named = renameNamedValues(question.toolOffer, names, OFFER_KEYS);

    const toolOffer =
      isJsonObject(named) && typeof named.subjectKey === "string"
        ? { ...named, subjectKey: keys.get(named.subjectKey) ?? named.subjectKey }
        : named;

    if (!isDeepStrictEqual(toolOffer, question.toolOffer)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await found(
        tx.orm.public.LessonQuestion.where({ id: question.id }).updateAll({
          toolOffer: storedJson.parse(toolOffer),
        }),
      );
    }
  }
}

/** The exam's shared course in this language keeps each chapter's area, which a new plan copies. */
async function renameCourseAreas(
  tx: TransactionClient,
  { examBlueprintId, language, names }: Input,
) {
  const courses = await queryRows(
    sql`
    SELECT DISTINCT primary_course_id AS id FROM localized_exam_skill_graphs
    WHERE exam_blueprint_id=${examBlueprintId}::uuid AND language=${language} AND primary_course_id IS NOT NULL`,
    { id: "pg/text@1" },
    tx,
  );

  const courseIds = courses.map((course) => course.id);

  await Promise.all(
    [...names].map(([before, after]) =>
      tx.orm.public.CourseChapter.where({ area: before })
        .where((placement) => placement.courseId.in(courseIds))
        .updateAndCount({ area: after }),
    ),
  );
}

/**
 * What a learner's goal, questions, course and day stored under the exam's names, renamed with
 * them so a lookup by name still finds it and no old wording stays on screen.
 */
export async function renameLearnerRecords(tx: TransactionClient, input: Input): Promise<void> {
  const goalIds = await renameGoals(tx, input);

  await renameSubjectQuestions(tx, goalIds, input.names);
  await renameCourseAreas(tx, input);
}
