import { eq, foundRow, tables } from "@zoonk/db";
import "server-only";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { getStudyTimeZone } from "../../learner/_utils/goal-time-zone";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { isStillAsked } from "../../library/items/item-image";
import { withOnboardingMissions } from "../../onboarding-missions/with-onboarding-missions";
import { routeNextModule } from "../scoring/adaptive-routing";
import { handInMock, wakeSettlement } from "./_utils/hand-in-mock";
import { readHandInView } from "./_utils/hand-in-view";
import { readMockAnswer } from "./_utils/mock-answers";
import { gradeMockItem } from "./_utils/mock-item-grading";
import { spendSection } from "./_utils/mock-item-uses";
import { type MockItem, loadMockItems } from "./_utils/mock-items";
import { type MockSitting, findMockSitting, findOwnedMock } from "./_utils/owned-mock";
import { withSectionTimeout } from "./_utils/score-mock";
import { isMockAnswerPresent } from "./mock-answer-presence";
import { type MockConditions, type MockTimeZoneInput, type MockView } from "./mock-contract";

/** `mock` is the sitting as the hand-in left it, ready to show; null when there's none to show. */
export type SubmitMockSectionResult =
  | { mock: MockView | null; status: "expired" | "finished" | "next" | "notRunning" }
  | { status: "notFound" | "unauthorized" };

function scoreModule({
  itemIds,
  items,
  mock,
}: {
  itemIds: readonly string[];
  items: Map<string, MockItem>;
  mock: MockSitting;
}) {
  const verdicts = itemIds.flatMap((itemId) => {
    const item = items.get(itemId);
    const answer = readMockAnswer(mock.answers.find((draft) => draft.itemId === itemId)?.answer);

    if (!item) {
      return [false];
    }

    if (!isStillAsked({ answered: isMockAnswerPresent(answer), item })) {
      return [];
    }

    return [gradeMockItem({ answer, item, mock }).isCorrect];
  });

  return { correct: verdicts.filter(Boolean).length, total: verdicts.length };
}

function findRoutedModule({ conditions, sectionIndex }: MockSitting) {
  const current = conditions.sections[sectionIndex];
  const next = conditions.sections[sectionIndex + 1];

  return current && next?.routing && next.itemIds.length === 0
    ? { itemIds: current.itemIds, questions: next.questions, routing: next.routing }
    : null;
}

function advanceConditions({
  items,
  mock,
  now,
}: {
  items: Map<string, MockItem>;
  mock: MockSitting;
  now: Date;
}): MockConditions {
  const conditions = withSectionTimeout({ mock, now });
  const routed = findRoutedModule(mock);

  if (!routed) {
    return conditions;
  }

  const itemIds = routeNextModule({
    ...scoreModule({ itemIds: routed.itemIds, items, mock }),
    questions: routed.questions,
    routing: routed.routing,
  });

  return {
    ...conditions,
    sections: conditions.sections.map((item, index) =>
      index === mock.sectionIndex + 1 ? { ...item, itemIds } : item,
    ),
  };
}

/** A typed answer in the section just closed, which a model may need to grade. */
function hasTypedAnswer({ mock, section }: { mock: MockSitting; section: number }): boolean {
  const asked = new Set(mock.conditions.sections[section]?.itemIds);

  return mock.answers.some((draft) => {
    const answer = readMockAnswer(draft.answer);
    return asked.has(draft.itemId) && answer !== null && "text" in answer;
  });
}

function refuseHandIn({
  mock,
  now,
  section,
}: {
  mock: MockSitting | null;
  now: Date;
  section: number;
}): "expired" | "finished" | "notRunning" | null {
  if (mock?.status === "expired") {
    return "expired";
  }

  if (mock?.status === "handedIn" || mock?.status === "finished") {
    return "finished";
  }

  const running = mock?.status === "active" && mock.sectionIndex === section;

  return running && mock.sectionStartedAt <= now ? null : "notRunning";
}

/** Scores and moves the section from the sitting read under the learner's lock, which saves take too. */
type SectionSubmit = { blockId: string; input: MockTimeZoneInput; section: number };

export function submitMockSection(request: SectionSubmit) {
  return withOnboardingMissions({
    done: ["expired", "finished", "next", "notRunning"],
    write: () => submitOwnSection(request),
  });
}

async function submitOwnSection({
  blockId,
  input,
  section,
}: SectionSubmit): Promise<SubmitMockSectionResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { owned } = found;
  const { mock } = owned;
  const refused = refuseHandIn({ mock, now: new Date(), section });

  if (refused || !mock) {
    wakeSettlement(mock);
    return { mock: await readHandInView({ blockId }), status: refused ?? "notRunning" };
  }

  if (section >= mock.conditions.sections.length - 1) {
    const timeZone = await getStudyTimeZone({ goal: owned.goal, timeZone: input.timeZone });
    const { closed, known, status } = await handInMock({ mock, owned, timeZone });
    return { mock: await readHandInView({ blockId, closed, known, owned }), status };
  }

  const routed = findRoutedModule(mock);
  const items = routed ? await loadMockItems(routed.itemIds) : new Map<string, MockItem>();

  const status = await writeLearnerChange({ userId: owned.userId }, async (tx) => {
    const now = new Date();
    const current = await findMockSitting(tx, mock.id);
    const refusedNow = refuseHandIn({ mock: current, now, section });

    if (refusedNow || !current) {
      return unchanged(refusedNow ?? "notRunning");
    }

    const breakMs = (current.conditions.sections[section]?.breakAfterMinutes ?? 0) * MS_PER_MINUTE;
    const nextStart = new Date(now.getTime() + breakMs);
    const conditions = advanceConditions({ items, mock: current, now });

    foundRow(
      await tx
        .update(tables.mockExams)
        .set({ conditions, sectionIndex: section + 1, sectionStartedAt: nextStart })
        .where(eq(tables.mockExams.id, mock.id))
        .returning({ id: tables.mockExams.id }),
    );

    await spendSection({
      conditions,
      mockExamId: mock.id,
      now: nextStart,
      section: section + 1,
      tx,
      userId: owned.userId,
    });

    // Its typed answers are final now: grading them while the learner sits the next section
    // leaves the hand-in nothing to wait for.
    if (hasTypedAnswer({ mock: current, section })) {
      await oweFollowUps({
        db: tx,
        followUps: [
          {
            input: {
              mockId: mock.id,
              timeZone: getAnswerTimeZone({ goal: owned.goal, timeZone: input.timeZone }),
            },
            kind: "settleMock",
          },
        ],
        userId: owned.userId,
      });
    }

    return "next" as const;
  });

  return { mock: await readHandInView({ blockId }), status };
}
