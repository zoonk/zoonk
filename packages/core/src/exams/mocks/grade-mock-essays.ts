import { prisma } from "@zoonk/db";
import "server-only";
import { getStudyTimeZone } from "../../learner/_utils/goal-time-zone";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import { claimEssayGrades, releaseEssayGradeClaims } from "../essays/_utils/essay-grade-claims";
import {
  gradeWriting,
  loadPromptTask,
  recordEssayGrade,
} from "../essays/_utils/grade-essay-answer";
import { getWritingAttemptId } from "../essays/_utils/writing-attempt-id";
import { readMockEssayText } from "./_utils/mock-answers";
import { loadSkillAreas } from "./_utils/mock-candidates";
import { loadMockEssayItems } from "./_utils/mock-essays";
import { getEssayItemIds } from "./_utils/mock-sections";
import { type MockSitting, findMockSitting, findOwnedMock } from "./_utils/owned-mock";
import { type MockTimeZoneInput } from "./mock-contract";

export type GradeMockEssaysResult = {
  status: "graded" | "notFinished" | "notFound" | "unauthorized";
};

async function listUngradedEssays({
  admissionId,
  itemIds,
  mock,
}: {
  admissionId: string;
  itemIds: string[];
  mock: MockSitting;
}) {
  const asked = itemIds.map((itemId) => ({
    attemptId: getWritingAttemptId({ admissionId, itemId }),
    itemId,
  }));

  const graded = await prisma.attempt.findMany({
    select: { id: true },
    where: { id: { in: asked.map(({ attemptId }) => attemptId) }, mockExamId: mock.id },
  });

  const saved = new Set(graded.map(({ id }) => id));
  const ungraded = asked.filter(({ attemptId }) => !saved.has(attemptId));
  const items = await loadMockEssayItems(ungraded.map(({ itemId }) => itemId));

  return ungraded.flatMap(({ attemptId, itemId }) => {
    const essay = items.get(itemId);
    const draft = mock.answers.find((answer) => answer.itemId === itemId);
    const text = readMockEssayText(draft?.answer);
    return essay && text ? [{ ...essay, attemptId, durationMs: draft?.durationMs ?? 0, text }] : [];
  });
}

async function gradeEssays({
  admissionId,
  essays,
  mock,
  studySessionId,
  timeZone,
}: {
  admissionId: string;
  essays: Awaited<ReturnType<typeof listUngradedEssays>>;
  mock: MockSitting;
  studySessionId: string | null;
  timeZone: string;
}) {
  const areas = mock.goalId && essays.length > 0 ? await loadSkillAreas(mock.goalId) : null;

  // oxlint-disable-next-line zoonk/no-silent-catch -- Every grade that finished is saved first; the first rejection is thrown below.
  const grades = await Promise.allSettled(
    essays.map(async (essay) => {
      const common = {
        durationMs: essay.durationMs,
        item: essay.item,
        mockExamId: mock.id,
        mockPrompt: {
          area: areas?.get(essay.item.skillId) ?? null,
          context: essay.content.context,
          question: essay.content.question,
        },
        studySessionId,
        task: await loadPromptTask(essay.item, essay.content.writing.taskKey),
        text: essay.text,
        timeZone,
        userId: mock.userId,
      };

      const grade = await gradeWriting({
        analytics: {
          contentScope: "personal",
          distinctId: mock.userId,
          goalId: mock.goalId ?? undefined,
        },
        content: essay.content,
        language: essay.item.language,
        previousNextSteps: [],
        text: essay.text,
      });

      return {
        ...common,
        conditions: {
          admissionId,
          origin: "mock" as const,
          timed: true,
          version: "firstDraft" as const,
        },
        grade,
      };
    }),
  );

  await grades.reduce(async (previous, grade) => {
    await previous;

    if (grade.status === "fulfilled") {
      const outcome = await recordEssayGrade(grade.value);

      if (outcome.status === "refused") {
        throw new Error("The finished mock no longer owns this grade admission.");
      }
    }
  }, Promise.resolve());

  const failed = grades.find((graded) => graded.status === "rejected");

  if (failed) {
    throw failed.reason;
  }
}

async function gradeAdmitted({
  admissionId,
  itemIds,
  mock,
  studySessionId,
  timeZone,
}: {
  admissionId: string;
  itemIds: string[];
  mock: MockSitting;
  studySessionId: string | null;
  timeZone: string;
}) {
  const { userId } = mock;
  const ungraded = await listUngradedEssays({ admissionId, itemIds, mock });

  const claims = await claimEssayGrades({
    admissionId,
    attemptIds: ungraded.map((essay) => essay.attemptId),
    userId,
  });

  const claimed = ungraded.filter((essay) =>
    claims.some((claim) => claim.attemptId === essay.attemptId && claim.status === "claimed"),
  );

  if (claims.some((claim) => claim.status === "notAdmitted")) {
    throw new Error("The mock's grade claims do not match its writing admission.");
  }

  try {
    await gradeEssays({ admissionId, essays: claimed, mock, studySessionId, timeZone });
  } finally {
    await releaseEssayGradeClaims(claims);
  }
}

/** An essay is final, and so gradable, once its paper is handed in, before its progress settles. */
function isHandedIn(mock: MockSitting | null): mock is MockSitting {
  return mock?.status === "handedIn" || mock?.status === "finished";
}

export async function gradeOwedMockEssay({
  itemId,
  mockId,
  timeZone,
  userId,
}: {
  itemId: string;
  mockId: string;
  timeZone: string;
  userId: string;
}) {
  const mock = await findMockSitting(prisma, mockId);

  if (!isHandedIn(mock) || mock.userId !== userId) {
    return;
  }

  const { writingAdmissionId } = mock.conditions;

  if (!writingAdmissionId || !getEssayItemIds(mock.conditions).includes(itemId)) {
    return;
  }

  const block = mock.blockId
    ? await prisma.studySessionBlock.findUnique({ where: { id: mock.blockId } })
    : null;

  await gradeAdmitted({
    admissionId: writingAdmissionId,
    itemIds: [itemId],
    mock,
    studySessionId: block?.sessionId ?? null,
    timeZone,
  });
}

export async function gradeMockEssays({
  blockId,
  input,
}: {
  blockId: string;
  input: MockTimeZoneInput;
}): Promise<GradeMockEssaysResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { owned } = found;
  const { mock } = owned;

  if (!isHandedIn(mock)) {
    return { status: "notFinished" };
  }

  const timeZone = await getStudyTimeZone({ goal: owned.goal, timeZone: input.timeZone });
  const { writingAdmissionId: admissionId } = mock.conditions;

  if (!admissionId) {
    return { status: getEssayItemIds(mock.conditions).length === 0 ? "graded" : "notFound" };
  }

  if (owned.goal) {
    await ensureGoalExamWords(owned.goal);
  }

  await gradeAdmitted({
    admissionId,
    itemIds: getEssayItemIds(mock.conditions),
    mock,
    studySessionId: owned.block?.sessionId ?? null,
    timeZone,
  });

  return { status: "graded" };
}
