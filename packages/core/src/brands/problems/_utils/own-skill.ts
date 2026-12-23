import "server-only";
import { type QuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { type LibraryProvenance } from "../../../library/_utils/library-rows";
import { createSkill } from "../../../library/skills/create-skill";

/** What a lesson written for one person teaches is theirs, so nobody else's plan ever finds it. */
export async function createOwnSkill({
  explanation,
  key,
  language,
  ownerId,
  provenance,
}: {
  explanation: Pick<QuickExplanation, "description" | "title">;
  key: string;
  language: string;
  ownerId: string;
  provenance: LibraryProvenance;
}): Promise<string> {
  const { skill } = await createSkill({
    description: explanation.description,
    example: null,
    identityKey: scopeIdentityKey({ key, ownerId }),
    language,
    level: "overview",
    name: explanation.title,
    ownerId,
    provenance,
    targetLanguage: null,
    teamId: null,
  });

  return skill.id;
}
