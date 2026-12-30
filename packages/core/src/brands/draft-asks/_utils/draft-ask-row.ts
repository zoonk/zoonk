import "server-only";
import { type BrandDraftAsk, type TransactionClient, asc, db, desc } from "@zoonk/db";
import { type DraftAsk, type DraftAskInput, draftAskInputSchema } from "../contract";
import { type RecordedSteps, recordedStepsSchema } from "./recorded-steps";

export type AskRow = Omit<BrandDraftAsk, "input" | "steps"> & {
  input: DraftAskInput;
  steps: RecordedSteps | null;
};

function toAskRow(row: BrandDraftAsk): AskRow {
  return {
    ...row,
    input: draftAskInputSchema.parse(row.input),
    steps: row.steps === null ? null : recordedStepsSchema.parse(row.steps),
  };
}

export async function findAsk(
  where: { id: string; organizationId?: string },
  client: TransactionClient = db,
): Promise<AskRow | null> {
  const row = await client.query.brandDraftAsks.findFirst({ where });
  return row ? toAskRow(row) : null;
}

export async function listOpenAsks(organizationId: string): Promise<AskRow[]> {
  const rows = await db.query.brandDraftAsks.findMany({
    orderBy: (row) => [desc(row.createdAt), asc(row.id)],
    where: { organizationId, state: { in: ["reading", "cutting"] } },
  });

  return rows.map((row) => toAskRow(row));
}

export function toDraftAsk({
  createdAt,
  draftId,
  id,
  input,
  kind,
  problem,
  state,
  steps,
}: AskRow): DraftAsk {
  return {
    createdAt,
    cuts:
      state === "cutting" && steps
        ? steps.screens.map(({ clip, still }) => ({ clip, still }))
        : null,
    draftId,
    id,
    kind,
    problem,
    seconds: steps?.seconds ?? null,
    state,
    title: (input.kind === "language" ? "" : input.title.trim()) || (steps?.title ?? ""),
  };
}
