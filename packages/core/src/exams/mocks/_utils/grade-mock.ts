import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { z } from "zod";
import { type LearnerAnswer } from "../../../learner/record-learner-answer";
import { isStillAsked } from "../../../library/items/item-image";
import { getItemMarking } from "../../scoring/mock-points";
import { getPickOutcome } from "../../scoring/partial-credit";
import { type GradedMockAnswer } from "../mock-analysis";
import { type MockAnswer } from "../mock-answer-contract";
import { isMockAnswerPresent } from "../mock-answer-presence";
import { readMockAnswer } from "./mock-answers";
import { type MockItemGrade, gradeMockItem } from "./mock-item-grading";
import { type MockItem, loadMockItems } from "./mock-items";
import { getAskedItemIds } from "./mock-sections";
import { type MockSitting } from "./owned-mock";

const questionVerdictSchema = z.object({ credit: z.number(), isCorrect: z.boolean() });

export type QuestionVerdict = z.infer<typeof questionVerdictSchema>;

/** Each sat question's grade, keyed by item id, as the hand-in decided it. */
export type MockVerdicts = Record<string, QuestionVerdict>;

export function readMockVerdicts(value: unknown): MockVerdicts {
  return z.record(z.string(), questionVerdictSchema).safeParse(value).data ?? {};
}

type AskedQuestion = {
  answer: MockAnswer | null;
  durationMs: number;
  flagged: boolean;
  item: MockItem;
  section: number;
};

export type GradedQuestion = AskedQuestion & { grade: MockItemGrade };

type GradedSitting = Pick<MockSitting, "answers" | "conditions" | "id">;

function getPaceMs({ mock, section }: { mock: GradedSitting; section: number }): number | null {
  const conditions = mock.conditions.sections[section];

  return conditions && conditions.questions > 0
    ? (conditions.minutes * MS_PER_MINUTE) / conditions.questions
    : null;
}

function isDiagnostic({ grade, mock }: { grade: MockItemGrade; mock: GradedSitting }) {
  return !grade.answered || mock.conditions.purpose === "placement";
}

/** What grading reads: the asked items with their keys, and their skills' names. */
export async function loadMockGrading(mock: Pick<MockSitting, "conditions">) {
  const itemIds = getAskedItemIds(mock.conditions).map((entry) => entry.itemId);

  const [items, skills] = await Promise.all([
    loadMockItems(itemIds, { reveal: true }),
    prisma.skill.findMany({
      select: { id: true, name: true },
      where: { items: { some: { id: { in: itemIds } } } },
    }),
  ]);

  return { items, skillNames: new Map(skills.map((skill) => [skill.id, skill.name])) };
}

export type MockGrading = Awaited<ReturnType<typeof loadMockGrading>>;

function listAsked({ grading, mock }: { grading: MockGrading; mock: GradedSitting }) {
  const drafts = new Map(mock.answers.map((draft) => [draft.itemId, draft]));

  const asked = getAskedItemIds(mock.conditions).flatMap((entry): AskedQuestion[] => {
    const item = grading.items.get(entry.itemId);
    const draft = drafts.get(entry.itemId);
    const answer = readMockAnswer(draft?.answer);

    return item && isStillAsked({ answered: isMockAnswerPresent(answer), item })
      ? [
          {
            answer,
            durationMs: draft?.durationMs ?? 0,
            flagged: draft?.flagged ?? false,
            item,
            section: entry.section,
          },
        ]
      : [];
  });

  // Placement grades only what the learner answered; a blank there says nothing about a skill.
  return mock.conditions.purpose === "placement"
    ? asked.filter((question) => question.answer !== null)
    : asked;
}

/**
 * Grades every sat question from its draft, in paper order, without calling a model. A typed answer
 * outside the accepted ones keeps its saved verdict, or waits for one in `unresolved`.
 */
export function gradeMockPaper({
  grading,
  mock,
  verdicts,
}: {
  grading: MockGrading;
  mock: GradedSitting;
  verdicts: MockVerdicts;
}): { questions: GradedQuestion[]; unresolved: string[] } {
  const unresolved: string[] = [];

  const questions = listAsked({ grading, mock }).map((asked): GradedQuestion => {
    const grade = gradeMockItem({ answer: asked.answer, item: asked.item, mock });
    const verdict = verdicts[asked.item.id];

    if (verdict) {
      return { ...asked, grade: { ...grade, ...verdict } };
    }

    if (asked.item.format === "typed" && grade.answered && !grade.isCorrect) {
      unresolved.push(asked.item.id);
    }

    return { ...asked, grade };
  });

  return { questions, unresolved };
}

/** The decided grades; an unresolved typed answer gets none until its verdict comes. */
export function getMockVerdicts({
  questions,
  unresolved,
}: {
  questions: readonly GradedQuestion[];
  unresolved: readonly string[];
}): MockVerdicts {
  return Object.fromEntries(
    questions.flatMap(({ grade, item }) =>
      unresolved.includes(item.id)
        ? []
        : [[item.id, { credit: grade.credit, isCorrect: grade.isCorrect }] as const],
    ),
  );
}

export function toGradedAnswers({
  areas,
  grading,
  mock,
  questions,
}: {
  areas: ReadonlyMap<string, string>;
  grading: MockGrading;
  mock: Pick<MockSitting, "conditions">;
  questions: readonly GradedQuestion[];
}): GradedMockAnswer[] {
  return questions.map(({ durationMs, flagged, grade, item, section }) => {
    const outcome = getPickOutcome({ answered: grade.answered, credit: grade.credit });

    return {
      area: areas.get(item.skillId) ?? null,
      credit: grade.credit,
      durationMs,
      flagged,
      irtItem: item.irt,
      marking: getItemMarking({ conditions: mock.conditions, itemId: item.id }),
      outcome,
      section,
      skill: { id: item.skillId, name: grading.skillNames.get(item.skillId) ?? "" },
      timedOut: outcome === "blank" && mock.conditions.timedOutSections.includes(section),
    };
  });
}

/** The sat questions as the learner's answers, each answered at the hand-in. */
export function toLearnerAnswers({
  answeredAt,
  mock,
  questions,
  sessionId,
  timeZone,
  userId,
}: {
  answeredAt: Date;
  mock: GradedSitting;
  questions: readonly GradedQuestion[];
  sessionId: string | null;
  timeZone: string;
  userId: string;
}): LearnerAnswer[] {
  return questions.map((question): LearnerAnswer => {
    const { durationMs, grade, item } = question;
    const paceMs = getPaceMs({ mock, section: question.section });
    const diagnostic = isDiagnostic({ grade, mock });

    return {
      answer: grade.recorded,
      answeredAt,
      graded: { durationMs, expectedDurationMs: paceMs ?? undefined, isCorrect: grade.isCorrect },
      itemId: item.id,
      language: item.language,
      mistake:
        grade.answered && !diagnostic
          ? { questionText: grade.snapshot.question, snapshot: grade.snapshot, timeLimitMs: paceMs }
          : null,
      mockExamId: mock.id,
      purpose: diagnostic ? "diagnostic" : "learning",
      skillId: item.skillId,
      studySessionId: sessionId,
      timeZone,
      userId,
    };
  });
}
