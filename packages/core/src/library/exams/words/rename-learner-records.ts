import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { followUpSchema } from "../../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { toKey } from "../../../view-models/syllabus/_utils/syllabus-subjects";
import { renameNamedValues } from "./rename-named-values";

type Names = ReadonlyMap<string, string>;
type Input = { examBlueprintId: string; language: string; names: Names };

const storedJson = z.record(z.string(), z.json());

/** Subjects the learner said they know, the focus test's areas and its suggested focus. */
const GOAL_DETAIL_KEYS = new Set(["areas", "focus", "knownSubjects", "name", "shortName"]);
const OFFER_KEYS = new Set(["subject", "subjects"]);

/** A requested paper is keyed by its kind, day and subject, as `mockPaperKey` writes it. */
function renamePaperKey(key: string, names: Names): string {
  if (!key.startsWith("[")) {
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
    ? request.papers.map((key: unknown) =>
        typeof key === "string" ? renamePaperKey(key, names) : key,
      )
    : request.papers;

  const shape = renameNamedValues(request.shape, names, new Set(["area"]));
  return { ...request, papers, shape };
}

async function renameGoals(tx: TransactionClient, input: Input) {
  const { examBlueprintId, language } = input;

  const { rows: goals } = await tx.execute<{
    id: string;
    details: unknown;
    requestedMock: unknown;
  }>(sql`
    SELECT id, details, requested_mock AS "requestedMock" FROM goals
    WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language}
    ORDER BY id FOR UPDATE`);

  for (const goal of goals) {
    const details = renameNamedValues(goal.details, input.names, GOAL_DETAIL_KEYS);
    const requestedMock = renameRequestedMock(goal.requestedMock, input.names);
    const detailsChanged = !isDeepStrictEqual(details, goal.details);
    const requestChanged = !isDeepStrictEqual(requestedMock, goal.requestedMock);

    if (detailsChanged || requestChanged) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx
        .update(tables.goals)
        .set({
          ...(detailsChanged && { details: storedJson.parse(details) }),
          ...(requestChanged && { requestedMock: storedJson.parse(requestedMock) }),
        })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id })
        .then(foundRow);
    }
  }

  return goals.map((goal) => goal.id);
}

/** The jobs that wait to write these goals' mocks ask for a paper by the same key. */
async function renameWaitingMocks(tx: TransactionClient, goalIds: string[], names: Names) {
  const waiting = await tx.query.followUps.findMany({
    columns: { input: true, kind: true, userId: true },
    where: { failedAt: { isNull: true }, key: { in: [...goalIds] }, kind: "prepareMockSupply" },
  });

  for (const { userId, ...row } of waiting) {
    const followUp = followUpSchema.parse(row);

    if (followUp.kind === "prepareMockSupply" && followUp.input.paper) {
      const { paper } = followUp.input;
      const renamed = renamePaperKey(paper, names);

      if (renamed !== paper) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
        await oweFollowUps({
          db: tx,
          followUps: [{ ...followUp, input: { ...followUp.input, paper: renamed } }],
          userId,
        });
      }
    }
  }
}

/** A subject's question thread and the offers in its answers point at the subject's page by key. */
async function renameSubjectQuestions(tx: TransactionClient, goalIds: string[], names: Names) {
  const keys = new Map([...names].map(([before, after]) => [toKey(before), toKey(after)] as const));

  const threads = await tx.query.lessonQuestionThreads.findMany({
    columns: { id: true, subjectGoalId: true, subjectKey: true, userId: true },
    where: {
      subjectGoalId: { in: [...goalIds] },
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
      await tx
        .update(tables.lessonQuestionThreads)
        .set({ subjectKey })
        .where(eq(tables.lessonQuestionThreads.id, thread.id))
        .returning({ id: tables.lessonQuestionThreads.id })
        .then(foundRow);

      taken.delete(threadKey(thread, thread.subjectKey));
      taken.add(threadKey(thread, subjectKey));
    }
  }

  const questions = await tx.query.lessonQuestions.findMany({
    columns: { id: true, toolOffer: true },
    where: {
      thread: { OR: [{ goalId: { in: [...goalIds] } }, { subjectGoalId: { in: [...goalIds] } }] },
    },
  });

  for (const question of questions.filter((row) => isJsonObject(row.toolOffer))) {
    const named = renameNamedValues(question.toolOffer, names, OFFER_KEYS);

    const toolOffer =
      isJsonObject(named) && typeof named.subjectKey === "string"
        ? { ...named, subjectKey: keys.get(named.subjectKey) ?? named.subjectKey }
        : named;

    if (!isDeepStrictEqual(toolOffer, question.toolOffer)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx
        .update(tables.lessonQuestions)
        .set({ toolOffer: storedJson.parse(toolOffer) })
        .where(eq(tables.lessonQuestions.id, question.id))
        .returning({ id: tables.lessonQuestions.id })
        .then(foundRow);
    }
  }
}

/** The exam's shared course in this language keeps each chapter's area, which a new plan copies. */
async function renameCourseAreas(
  tx: TransactionClient,
  { examBlueprintId, language, names }: Input,
) {
  const { rows: courses } = await tx.execute<{ id: string }>(sql`
    SELECT DISTINCT primary_course_id AS id FROM localized_exam_skill_graphs
    WHERE exam_blueprint_id=${examBlueprintId}::uuid AND language=${language} AND primary_course_id IS NOT NULL`);

  const courseIds = courses.map((course) => course.id);

  await Promise.all(
    [...names].map(([before, after]) =>
      tx
        .update(tables.courseChapters)
        .set({ area: after })
        .where(matching.courseChapters({ area: before, courseId: { in: [...courseIds] } })),
    ),
  );
}

/**
 * What a learner's goal, questions, course and day stored under the exam's names, renamed with
 * them so a lookup by name still finds it and no old wording stays on screen.
 */
export async function renameLearnerRecords(tx: TransactionClient, input: Input): Promise<void> {
  const goalIds = await renameGoals(tx, input);

  await renameWaitingMocks(tx, goalIds, input.names);
  await renameSubjectQuestions(tx, goalIds, input.names);
  await renameCourseAreas(tx, input);
}
