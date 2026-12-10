import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { toKey } from "../../../view-models/syllabus/_utils/syllabus-subjects";
import { renameNamedValues } from "./rename-named-values";
import { renameJoined } from "./rename-stored-names";

type Names = ReadonlyMap<string, string>;
type Input = { examBlueprintId: string; language: string; names: Names };

const storedJson = z.record(z.string(), z.json());

/** Subjects the learner said they know, the focus test's areas and its suggested focus. */
const GOAL_DETAIL_KEYS = new Set(["areas", "focus", "knownSubjects", "name", "shortName"]);
const OFFER_KEYS = new Set(["subject", "subjects"]);
const BLOCK_KEYS = new Set(["areas"]);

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

  const goals = await tx.$queryRaw<{ id: string; details: unknown; requestedMock: unknown }[]>`
    SELECT id, details, requested_mock AS "requestedMock" FROM goals
    WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language}
    ORDER BY id FOR UPDATE`;

  for (const goal of goals) {
    const details = renameNamedValues(goal.details, input.names, GOAL_DETAIL_KEYS);
    const requestedMock = renameRequestedMock(goal.requestedMock, input.names);
    const detailsChanged = !isDeepStrictEqual(details, goal.details);
    const requestChanged = !isDeepStrictEqual(requestedMock, goal.requestedMock);

    if (detailsChanged || requestChanged) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.goal.update({
        data: {
          ...(detailsChanged && { details: storedJson.parse(details) }),
          ...(requestChanged && { requestedMock: storedJson.parse(requestedMock) }),
        },
        where: { id: goal.id },
      });
    }
  }

  return goals.map((goal) => goal.id);
}

/** A subject's question thread and the offers in its answers point at the subject's page by key. */
async function renameSubjectQuestions(tx: TransactionClient, goalIds: string[], names: Names) {
  const keys = new Map([...names].map(([before, after]) => [toKey(before), toKey(after)] as const));

  const threads = await tx.lessonQuestionThread.findMany({
    select: { id: true, subjectGoalId: true, subjectKey: true, userId: true },
    where: {
      subjectGoalId: { in: goalIds },
      subjectKey: { in: [...new Set([...keys.keys(), ...keys.values()])] },
    },
  });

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
      await tx.lessonQuestionThread.update({ data: { subjectKey }, where: { id: thread.id } });
      taken.delete(threadKey(thread, thread.subjectKey));
      taken.add(threadKey(thread, subjectKey));
    }
  }

  const questions = await tx.lessonQuestion.findMany({
    select: { id: true, toolOffer: true },
    where: { thread: { OR: [{ goalId: { in: goalIds } }, { subjectGoalId: { in: goalIds } }] } },
  });

  for (const question of questions.filter((row) => isJsonObject(row.toolOffer))) {
    const named = renameNamedValues(question.toolOffer, names, OFFER_KEYS);

    const toolOffer =
      isJsonObject(named) && typeof named.subjectKey === "string"
        ? { ...named, subjectKey: keys.get(named.subjectKey) ?? named.subjectKey }
        : named;

    if (!isDeepStrictEqual(toolOffer, question.toolOffer)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.lessonQuestion.update({
        data: { toolOffer: storedJson.parse(toolOffer) },
        where: { id: question.id },
      });
    }
  }
}

/** The exam's shared course in this language keeps each chapter's area, which a new plan copies. */
async function renameCourseAreas(
  tx: TransactionClient,
  { examBlueprintId, language, names }: Input,
) {
  const courses = await tx.$queryRaw<{ id: string }[]>`
    SELECT DISTINCT primary_course_id AS id FROM localized_exam_skill_graphs
    WHERE exam_blueprint_id=${examBlueprintId}::uuid AND language=${language} AND primary_course_id IS NOT NULL`;

  const courseIds = courses.map((course) => course.id);

  await Promise.all(
    [...names].map(([before, after]) =>
      tx.courseChapter.updateMany({
        data: { area: after },
        where: { area: before, courseId: { in: courseIds } },
      }),
    ),
  );
}

/** Today's blocks not yet done keep the areas and titles they were built with. */
async function renamePendingBlocks(tx: TransactionClient, goalIds: string[], names: Names) {
  const blocks = await tx.studySessionBlock.findMany({
    select: { id: true, payload: true },
    where: { session: { goalId: { in: goalIds } }, status: "pending" },
  });

  for (const block of blocks) {
    const named = renameNamedValues(block.payload, names, BLOCK_KEYS);

    const payload =
      isJsonObject(named) && "title" in named
        ? { ...named, title: renameJoined(named.title, names) }
        : named;

    if (!isDeepStrictEqual(payload, block.payload)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.studySessionBlock.update({
        data: { payload: storedJson.parse(payload) },
        where: { id: block.id },
      });
    }
  }
}

/**
 * What a learner's goal, questions, course and day stored under the exam's names, renamed with
 * them so a lookup by name still finds it and no old wording stays on screen.
 */
export async function renameLearnerRecords(tx: TransactionClient, input: Input): Promise<void> {
  const goalIds = await renameGoals(tx, input);

  await renameSubjectQuestions(tx, goalIds, input.names);
  await renameCourseAreas(tx, input);
  await renamePendingBlocks(tx, goalIds, input.names);
}
