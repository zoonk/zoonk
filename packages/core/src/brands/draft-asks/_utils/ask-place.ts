import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { db, foundRow } from "@zoonk/db";
import { type DraftAskProblem } from "@zoonk/db/enums";
import { type DraftAskInput } from "../contract";
import { type AskRow, findAsk } from "./draft-ask-row";

/** `said` is what's wrong in the material's own words. */
export type Failure = { problem: DraftAskProblem; said?: string; status: "failed" };

export const fail = (problem: DraftAskProblem, said?: string): Failure => ({
  problem,
  ...(said && { said }),
  status: "failed",
});

type InputOf<Kind extends DraftAskInput["kind"]> = Extract<DraftAskInput, { kind: Kind }>;

function isFor<Kind extends DraftAskInput["kind"]>(
  input: DraftAskInput,
  kind: Kind,
): input is InputOf<Kind> {
  return input.kind === kind;
}

export async function getAsk<Kind extends DraftAskInput["kind"]>(askId: string, kind: Kind) {
  const ask = foundRow(await findAsk({ id: askId }));
  const { input } = ask;

  if (!isFor(input, kind)) {
    throw new Error(`Ask ${askId} isn't for a ${kind}`);
  }

  return { ask, input };
}

/** A company's material and its unpublished words stay with providers that never train on them. */
export function toAnalytics(
  { askedById }: Pick<AskRow, "askedById">,
  holdId: string | null,
): AiGenerationContext {
  return {
    contentScope: "personal",
    ...(askedById && { distinctId: askedById }),
    ...(holdId && { holdId }),
  };
}

export async function readNames({
  organizationId,
  productId,
}: {
  organizationId: string;
  productId: string | null;
}) {
  const [organization, product] = await Promise.all([
    db.query.organizations.findFirst({ columns: { name: true }, where: { id: organizationId } }),
    productId
      ? db.query.products.findFirst({
          columns: { name: true, website: true },
          where: { id: productId, organizationId },
        })
      : undefined,
  ]);

  const company = foundRow(organization).name;
  return { company, product: product?.name ?? company, website: product?.website ?? null };
}
