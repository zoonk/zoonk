import {
  type Goal,
  type MockExam,
  type MockExamAnswer,
  type StudySessionBlock,
  type TransactionClient,
  and,
  prisma,
  related,
} from "@zoonk/db";
import "server-only";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { getAnswerTimeZone } from "../../../learner/_utils/owned-goal";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import {
  type LearnerExamBlueprint,
  toLearnerBlueprint,
} from "../../../library/exams/words/learner-exam";
import {
  type BlockPayload,
  readBlockPayload,
  toBlockPayload,
} from "../../../sessions/block-payload";
import { getLearnerSession } from "../../../users/get-session";
import { type ExamPicks, readExamPicks } from "../../choices/exam-choices";
import { isMockAnswerPresent } from "../mock-answer-presence";
import { type MockConditions, mockConditionsSchema } from "../mock-contract";
import { MOCK_ABANDONMENT_DELAY_MS } from "../mock-limits";
import { type UnpickedChoice } from "../mock-unpicked";
import { readMockAnswer } from "./mock-answers";
import { getAskedItemIds } from "./mock-sections";
import { readMockStructure, readUnpickedChoices } from "./read-mock-structure";

type MockSittingStatus = MockExam["status"] | "expired";

export type MockSitting = Omit<MockExam, "conditions" | "status"> & {
  answers: MockExamAnswer[];
  conditions: MockConditions;
  status: MockSittingStatus;
};

export type OwnedMock = {
  blueprint: LearnerExamBlueprint | null;
  block: StudySessionBlock | null;
  goal: Goal | null;
  mock: MockSitting | null;
  payload: BlockPayload;
  picks: ExamPicks;
  sessionDate: Date;
  structure: ExamStructure | null;
  unpicked: UnpickedChoice[];
  userId: string;
};

export type OwnedMockResult =
  | { owned: OwnedMock; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

function toSitting(mock: (MockExam & { answers: MockExamAnswer[] }) | null): MockSitting | null {
  if (!mock) {
    return null;
  }

  const sitting = { ...mock, conditions: mockConditionsSchema.parse(mock.conditions) };

  return hasTimeRunOutAway({ mock: sitting, now: Date.now() })
    ? { ...sitting, status: "expired" }
    : sitting;
}

export async function findMockSitting(
  client: TransactionClient,
  mockId: string,
): Promise<MockSitting | null> {
  return toSitting(
    await client.orm.public.MockExam.where({ id: mockId }).include("answers").first(),
  );
}

/** Its block, goal and sitting are read side by side: each nested read would be one more round trip. */
export async function findPlanMock({
  id,
  userId,
}: {
  id: string;
  userId: string;
}): Promise<OwnedMock | null> {
  const [block, goal, mock] = await Promise.all([
    prisma.orm.public.StudySessionBlock.where((row) =>
      and(
        row.id.eq(id),
        row.kind.eq("checkpoint"),
        row.session.some((entry) => entry.userId.eq(userId)),
      ),
    )
      .include("session", (rows) => rows.select("localDate"))
      .first(),
    prisma.orm.public.Goal.where({ userId })
      .where((owner) => owner.studySessions.some((day) => day.blocks.some({ id })))
      .include("examBlueprint")
      .include("plan", (plans) => plans.select("settings"))
      .first(),
    prisma.orm.public.MockExam.where({ blockId: id, userId }).include("answers").first(),
  ]);

  const payload = block ? readBlockPayload(block) : null;

  if (!block || !payload?.checkpoint?.mock) {
    return null;
  }

  const { session: studySession, ...row } = block;

  const blueprint = goal?.examBlueprint
    ? await toLearnerBlueprint({ blueprint: goal.examBlueprint, language: goal.language })
    : null;

  const picks = readExamPicks(goal?.plan?.settings);

  return {
    block: row,
    blueprint,
    goal,
    mock: toSitting(mock),
    payload,
    picks,
    sessionDate: related(studySession).localDate,
    structure: blueprint ? readMockStructure({ blueprint, picks }) : null,
    unpicked: readUnpickedChoices({ blueprint, picks }),
    userId,
  };
}

async function findAnytimeMock({
  id,
  userId,
}: {
  id: string;
  userId: string;
}): Promise<OwnedMock | null> {
  const [row, goal] = await Promise.all([
    prisma.orm.public.MockExam.where({ blockId: null, id, userId })
      .include("answers")
      .include("examBlueprint")
      .first(),
    prisma.orm.public.Goal.where({ userId })
      .where((owner) => owner.mockExams.some({ blockId: null, id }))
      .include("plan", (plans) => plans.select("settings"))
      .first(),
  ]);

  if (!row) {
    return null;
  }

  const { examBlueprint, ...rest } = row;
  const mock = toSitting(rest);

  if (!mock) {
    return null;
  }

  const blueprint =
    examBlueprint && goal
      ? await toLearnerBlueprint({ blueprint: examBlueprint, language: goal.language })
      : null;

  const itemIds = getAskedItemIds(mock.conditions).map((entry) => entry.itemId);
  const timeZone = getAnswerTimeZone({ goal });
  const picks = readExamPicks(goal?.plan?.settings);

  return {
    block: null,
    blueprint,
    goal,
    mock,
    payload: toBlockPayload({ itemIds }),
    picks,
    sessionDate: getDateInTimeZone({ date: mock.startedAt, timeZone }),
    structure: blueprint ? readMockStructure({ blueprint, picks }) : null,
    unpicked: readUnpickedChoices({ blueprint, picks }),
    userId,
  };
}

/** Accepts a plan's mock's block id or an anytime mock's own id; another learner's mock is not found. */
export async function findOwnedMock(id: string): Promise<OwnedMockResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (!isUuid(id)) {
    return { status: "notFound" };
  }

  const [plan, anytime] = await Promise.all([
    findPlanMock({ id, userId }),
    findAnytimeMock({ id, userId }),
  ]);

  const owned = plan ?? anytime;

  return owned && (!session.site || owned.goal?.organizationId === session.site.organizationId)
    ? { owned, status: "ready" }
    : { status: "notFound" };
}

type SittingClock = Pick<MockSitting, "conditions" | "sectionIndex" | "sectionStartedAt">;

export function getSectionDeadline(mock: SittingClock): Date {
  const minutes = mock.conditions.sections[mock.sectionIndex]?.minutes ?? 0;
  return new Date(mock.sectionStartedAt.getTime() + minutes * MS_PER_MINUTE);
}

const MIN_ANSWERED_SHARE = 0.5;

type SittingProgress = SittingClock & {
  answers: Pick<MockExamAnswer, "answer">[];
  status: MockSittingStatus;
};

export function hasTimeRunOutAway({ mock, now }: { mock: SittingProgress; now: number }): boolean {
  const { sections } = mock.conditions;
  const questions = sections.reduce((sum, section) => sum + section.questions, 0);
  const essays = sections.reduce((sum, section) => sum + section.essays.length, 0);

  const answered = mock.answers.filter((draft) =>
    isMockAnswerPresent(readMockAnswer(draft.answer)),
  ).length;

  return (
    mock.status === "active" &&
    mock.sectionIndex < sections.length &&
    now >= getSectionDeadline(mock).getTime() + MOCK_ABANDONMENT_DELAY_MS &&
    answered < (questions + essays) * MIN_ANSWERED_SHARE
  );
}

export function hasStoredTimeRunOutAway({
  mock,
  now,
}: {
  mock: Omit<SittingProgress, "conditions"> & Pick<MockExam, "conditions">;
  now: number;
}): boolean {
  const conditions = mockConditionsSchema.safeParse(mock.conditions).data;
  return conditions !== undefined && hasTimeRunOutAway({ mock: { ...mock, conditions }, now });
}
