import "server-only";
import { tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { findAsk } from "../draft-asks/_utils/draft-ask-row";
import { withTeamLocked } from "../team/lock-team";
import { isDraftIdTaken } from "./_utils/draft-id";
import { hasDraftRoom } from "./_utils/draft-room";
import { findDraft } from "./_utils/find-draft";
import { startLessonDraftSchema } from "./draft-contract";

export async function startLessonDraft({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<BrandRefusal | { status: "invalid" | "started" | "subscriptionNeeded" }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const parsed = startLessonDraftSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { draft, id } = parsed.data;

  // `askForDraft` admits our AI's draft under this lock too, so both never take one place.
  const status = await withTeamLocked(organizationId, async (tx) => {
    if (await findDraft({ id, organizationId }, tx)) {
      return "started" as const;
    }

    const ask = await findAsk({ id }, tx);

    // One our AI still works on makes its own draft, and another company's isn't theirs to bring back.
    const isOthers = ask && (ask.organizationId !== organizationId || ask.state !== "ready");

    if (isOthers || (await isDraftIdTaken(tx, id))) {
      return "invalid" as const;
    }

    // Another language of a lesson, brought back, is no lesson more.
    const adds = ask?.kind === "language" ? 0 : 1;

    if (!(await hasDraftRoom({ adds, organizationId }, tx))) {
      return "subscriptionNeeded" as const;
    }

    const added = await tx
      .insert(tables.brandLessonDrafts)
      .values({ draft, id, organizationId })
      .onConflictDoNothing()
      .returning({ id: tables.brandLessonDrafts.id });

    return added.length > 0 ? ("started" as const) : ("invalid" as const);
  });

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { status };
}
