import { type Goal, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { type MockShape, mockShapeSchema } from "../mock-contract";

// A paper stays covered from its first Start through a short recount. The daily run can try it again.
const requestSchema = z.object({
  papers: z.array(z.string()),
  planned: z.string().optional(),
  shape: mockShapeSchema.nullable(),
});

export function readMockSupplyRequest(value: Goal["requestedMock"]) {
  return requestSchema.safeParse(value).data ?? { papers: [], planned: undefined, shape: null };
}

export function mockPaperKey(paper: MockShape) {
  return JSON.stringify([paper.kind, paper.day, paper.area]);
}

export function storedMockRequest({ shape, papers, planned }: z.infer<typeof requestSchema>) {
  return shape || papers.length > 0 ? { papers, shape, ...(planned && { planned }) } : null;
}

export async function clearStartedPaperRequest({
  tx,
  goal,
  paper,
}: {
  tx: TransactionClient;
  goal: Pick<Goal, "id" | "requestedMock">;
  paper: MockShape;
}) {
  const saved = readMockSupplyRequest(goal.requestedMock);
  const key = mockPaperKey(paper);
  const shape = saved.shape && mockPaperKey(saved.shape) === key ? null : saved.shape;
  const papers = saved.papers.filter((asked) => asked !== key);

  if (saved.planned === key || saved.shape !== shape || saved.papers.length !== papers.length) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({
          requestedMock: storedMockRequest({
            papers,
            planned: saved.planned === key ? undefined : saved.planned,
            shape,
          }),
        })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id }),
    );
  }

  return shape;
}

export async function oweMockPaper({
  goal,
  paper,
  planned = false,
  tx,
}: {
  goal: Pick<Goal, "examBlueprintId" | "id" | "userId">;
  paper: MockShape;
  planned?: boolean;
  tx: TransactionClient;
}): Promise<void> {
  const shape = { area: paper.area, day: paper.day, kind: paper.kind };

  const current = foundRow(
    await tx.query.goals.findFirst({
      columns: { id: true, requestedMock: true },
      where: { id: goal.id },
    }),
  );

  const saved = readMockSupplyRequest(current.requestedMock);
  const key = mockPaperKey(shape);
  const covered = saved.papers.includes(key);
  const same = saved.shape && mockPaperKey(saved.shape) === key;
  const plannedKey = planned ? key : saved.planned;

  if (!covered || !same || plannedKey !== saved.planned) {
    const papers = covered ? saved.papers : [...saved.papers, key];

    foundRow(
      await tx
        .update(tables.goals)
        .set({ requestedMock: storedMockRequest({ papers, planned: plannedKey, shape }) })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id }),
    );
  }

  if (!covered) {
    await oweFollowUps({
      db: tx,
      followUps: [
        {
          input: {
            examBlueprintId: goal.examBlueprintId,
            goalId: goal.id,
            later: false,
            paper: key,
          },
          kind: "prepareMockSupply",
        },
      ],
      userId: goal.userId,
    });
  }
}
