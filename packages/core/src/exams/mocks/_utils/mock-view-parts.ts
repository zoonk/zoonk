import "server-only";
import { type SafeReturn } from "@zoonk/utils/error";
import { z } from "zod";
import { readLearnerExamContent } from "../../../library/exams/words/learner-exam";
import { loadPracticeEntries } from "../../../mistakes/_utils/practice-entries";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { NOTHING_REACHED } from "../../../sessions/reached";
import { reachedSchema } from "../../../sessions/reached-schema";
import { subjectLabels } from "../../_utils/subject-labels";
import { getExamAreaColor } from "../../exam-area-colors";
import { type MockConditions, type MockResult, readStoredMockResult } from "../mock-contract";
import { withMockWrittenPoints } from "../mock-written-points";
import { isHandedIn } from "./handed-in-mock";
import { type MockPlanOffers, loadMockPlanOffers } from "./mock-adapt";
import { loadExamPlanAreas } from "./mock-candidates";
import { loadMockEssayViews } from "./mock-essays";
import { type MockItem } from "./mock-items";
import { loadMockReview } from "./mock-review";
import { type OwnedMock } from "./owned-mock";

const keptReachedSchema = z.object({
  reached: reachedSchema.extend({
    level: z.union([
      reachedSchema.shape.level,
      reachedSchema.shape.level
        .unwrap()
        .omit({ brainPower: true })
        .strict()
        .transform(() => null),
    ]),
  }),
});

type PlanAreas = Awaited<ReturnType<typeof loadExamPlanAreas>>;

/** What a hand-in already read for its grade, so its view doesn't read it again. */
export type KnownMockReads = {
  items: ReadonlyMap<string, MockItem>;
  /** Read while the paper closed; the view reads it itself when that failed. */
  offers?: Promise<SafeReturn<MockPlanOffers | null>>;
  planAreas: PlanAreas;
};

export async function loadMockAreas(owned: OwnedMock, known?: PlanAreas) {
  const { areas, graph } =
    known ??
    (owned.goal
      ? await loadExamPlanAreas(owned.goal.id)
      : { areas: new Map<string, string>(), graph: parsePlanGraph(null) });

  const exam = owned.blueprint && readLearnerExamContent(owned.blueprint);
  const colorFor = getExamAreaColor({ graph, structure: exam?.structure ?? null });

  const nameOf = subjectLabels({
    areas: [...areas.values()],
    subjects: owned.structure?.subjects ?? [],
  });

  return {
    areas: new Map([...areas].map(([id, area]) => [id, nameOf(area)])),
    colorFor,
    nameOf,
    year: exam?.edition.year ?? null,
  };
}

async function loadOffers({
  conditions,
  known,
  owned,
  result,
}: {
  conditions: MockConditions;
  known?: KnownMockReads;
  owned: OwnedMock;
  result: MockResult | null;
}): Promise<MockPlanOffers | null> {
  const ahead = await known?.offers;

  return ahead && !ahead.error
    ? ahead.data
    : loadMockPlanOffers({
        blueprint: owned.blueprint,
        conditions,
        finishedAt: owned.mock?.finishedAt ?? null,
        goal: owned.goal,
        result,
      });
}

export async function loadFinished({
  areas,
  conditions,
  known,
  owned,
}: {
  areas: Map<string, string>;
  conditions: MockConditions;
  known?: KnownMockReads;
  owned: OwnedMock;
}) {
  if (!isHandedIn(owned.mock)) {
    return {
      adapt: null,
      essays: [],
      mistakes: [],
      practiceAvailable: false,
      reached: NOTHING_REACHED,
      result: null,
      review: [],
    };
  }

  const settled = owned.mock.status === "finished";
  const stored = readStoredMockResult(owned.mock.result);
  // What the settlement measures shows only once all of it is saved.
  const result = stored && !settled ? { ...stored, preparation: null } : stored;

  const reached = settled
    ? (keptReachedSchema.safeParse(owned.mock.result).data?.reached ?? NOTHING_REACHED)
    : NOTHING_REACHED;

  // The plan's offer reads only the score, so it shows from the hand-in; accepting it waits for the
  // settlement, as the notebook's mistakes do.
  const [review, offers, { grades, numericBlankItems, views: essays }, practice] =
    await Promise.all([
      loadMockReview({ areas, items: known?.items, mock: owned.mock, userId: owned.userId }),
      loadOffers({ conditions, known, owned, result }),
      loadMockEssayViews({ areas, mock: owned.mock }),
      settled
        ? loadPracticeEntries({
            goal: null,
            mockId: owned.mock.id,
            skillIds: null,
            userId: owned.userId,
          })
        : [],
    ]);

  return {
    ...review,
    adapt: offers?.view ?? null,
    essays,
    practiceAvailable: practice.length > 0,
    reached,
    result: withMockWrittenPoints({ conditions, essays, grades, numericBlankItems, result }),
  };
}
