import "server-only";
import { z } from "zod";
import { readLearnerExamContent } from "../../../library/exams/words/learner-exam";
import { loadPracticeEntries } from "../../../mistakes/_utils/practice-entries";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { NOTHING_REACHED } from "../../../sessions/reached";
import { reachedSchema } from "../../../sessions/reached-schema";
import { getExamAreaColor } from "../../exam-area-colors";
import { type MockConditions, readStoredMockResult } from "../mock-contract";
import { withMockWrittenPoints } from "../mock-written-points";
import { loadMockPlanOffers } from "./mock-adapt";
import { loadExamPlanAreas } from "./mock-candidates";
import { loadMockEssayViews } from "./mock-essays";
import { type MockItem } from "./mock-items";
import { loadMockReview } from "./mock-review";
import { type MockSitting, type OwnedMock } from "./owned-mock";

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
export type KnownMockReads = { items: ReadonlyMap<string, MockItem>; planAreas: PlanAreas };

export async function loadMockAreas(owned: OwnedMock, known?: PlanAreas) {
  const { areas, graph } =
    known ??
    (owned.goal
      ? await loadExamPlanAreas(owned.goal.id)
      : { areas: new Map<string, string>(), graph: parsePlanGraph(null) });

  const exam = owned.blueprint && readLearnerExamContent(owned.blueprint);
  const colorFor = getExamAreaColor({ graph, structure: exam?.structure ?? null });

  return { areas, colorFor, year: exam?.edition.year ?? null };
}

export function isClosed(mock: MockSitting | null): mock is MockSitting {
  return mock?.status === "handedIn" || mock?.status === "finished";
}

export async function loadFinished({
  areas,
  conditions,
  items,
  owned,
}: {
  areas: Map<string, string>;
  conditions: MockConditions;
  items?: ReadonlyMap<string, MockItem>;
  owned: OwnedMock;
}) {
  if (!isClosed(owned.mock)) {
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
      loadMockReview({ areas, items, mock: owned.mock, userId: owned.userId }),
      loadMockPlanOffers({
        blueprint: owned.blueprint,
        goal: owned.goal,
        purpose: conditions.purpose,
        result,
      }),
      loadMockEssayViews({ areas, mock: owned.mock }),
      settled
        ? loadPracticeEntries({ mockId: owned.mock.id, skillIds: null, userId: owned.userId })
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
