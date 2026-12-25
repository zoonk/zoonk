import { type OnboardingDraft, type TransactionClient, sameAs } from "@zoonk/db";
import { type GoalClarification } from "../../../goals/goal-clarifications";
import { type GoalUnderstandingInput } from "../onboarding-contract";
import { readingKey } from "./understanding-cache";

export type ReadingInput = GoalUnderstandingInput & {
  clarifications: GoalClarification[];
  answeredAt?: Date;
};

export type SentMaterial = Pick<OnboardingDraft, "materialIntent" | "sourceIds">;

export function toDraftData({
  input,
  material,
  organizationId,
  userId,
}: {
  input: ReadingInput;
  material: SentMaterial;
  userId: string;
  organizationId?: string;
}) {
  return {
    ...material,
    clarifications: input.clarifications,
    language: input.language,
    organizationId,
    prompt: input.goal,
    timeZone: input.timeZone ?? "UTC",
    userId,
  };
}

function isSameMaterial(draft: SentMaterial, material: SentMaterial): boolean {
  return (
    draft.materialIntent === material.materialIntent &&
    draft.sourceIds.join(",") === material.sourceIds.join(",")
  );
}

export async function findDraftBeingRead({
  input,
  material,
  tx,
  organizationId,
  userId,
}: {
  input: ReadingInput;
  material: SentMaterial;
  tx: TransactionClient;
  userId: string;
  organizationId?: string;
}): Promise<OnboardingDraft | null> {
  const drafts = await tx.query.onboardingDrafts.findMany({
    where: {
      language: input.language,
      organizationId: sameAs(organizationId ?? null),
      status: "understanding",
      userId,
    },
  });

  const words = readingKey({ clarifications: input.clarifications, prompt: input.goal });

  return (
    drafts.find((draft) => readingKey(draft) === words && isSameMaterial(draft, material)) ?? null
  );
}
