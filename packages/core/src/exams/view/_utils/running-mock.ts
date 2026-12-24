import "server-only";
import { prisma } from "@zoonk/db";
import { readMockAnswer } from "../../mocks/_utils/mock-answers";
import { countFinishedMocksBefore } from "../../mocks/_utils/mock-number";
import { getSectionDeadline, hasStoredTimeRunOutAway } from "../../mocks/_utils/owned-mock";
import { isMockAnswerPresent } from "../../mocks/mock-answer-presence";
import { mockConditionsSchema } from "../../mocks/mock-contract";
import { type ExamRunningMock } from "../exam-view-contract";

function findActiveMocks({ goalId, userId }: { goalId: string; userId: string }) {
  return prisma.orm.public.MockExam.where({ goalId, status: "active", userId })
    .orderBy((row) => row.startedAt.desc())
    .include("answers", (answers) => answers.select("answer"))
    .all();
}

type ActiveMock = Awaited<ReturnType<typeof findActiveMocks>>[number];

async function toRunningMock({
  goalId,
  row,
}: {
  goalId: string;
  row: ActiveMock;
}): Promise<ExamRunningMock | null> {
  const conditions = mockConditionsSchema.safeParse(row.conditions).data;

  if (!conditions) {
    return null;
  }

  const earlier = await countFinishedMocksBefore({ createdAt: row.createdAt, goalId });
  const { sections } = conditions;

  return {
    answered: row.answers.filter((draft) => isMockAnswerPresent(readMockAnswer(draft.answer)))
      .length,
    deadline:
      row.sectionIndex < sections.length
        ? getSectionDeadline({ ...row, conditions }).toISOString()
        : null,
    id: row.blockId ?? row.id,
    number: earlier + 1,
    purpose: conditions.purpose,
    questions: sections.reduce(
      (sum, section) => sum + section.questions + section.essays.length,
      0,
    ),
    shape: conditions.shape,
  };
}

export async function loadRunningMocks({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<ExamRunningMock[]> {
  const active = await findActiveMocks({ goalId, userId });

  const now = Date.now();
  const running = active.filter((mock) => !hasStoredTimeRunOutAway({ mock, now }));

  const ordered = [
    ...running.filter((mock) => mock.blockId === null),
    ...running.filter((mock) => mock.blockId !== null),
  ];

  const mocks = await Promise.all(ordered.map((row) => toRunningMock({ goalId, row })));
  return mocks.filter((mock) => mock !== null);
}
