import "server-only";
import { db, tables } from "@zoonk/db";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type PrivateUpload, createPrivateUpload } from "../_utils/private-upload";
import { claimAttachmentFile } from "../attachments/_utils/claim-attachment";
import { isSentFile } from "../attachments/_utils/sent-file";
import { isDraftIdTaken } from "../lesson-drafts/_utils/draft-id";
import { withTeamLocked } from "../team/lock-team";
import { type Admission, admitAsk } from "./_utils/admit-ask";
import { findAsk, listDraftedLanguages } from "./_utils/draft-ask-row";
import { findOpenLanguages } from "./_utils/open-languages";
import { type DraftAskInput, RECORDING_LIMITS, draftAskSchema } from "./contract";
import { toHelpPageUrl } from "./read-help-page";
import { FRAMES_CONTENT_TYPE } from "./recording-frames";

type Request = { input: unknown; organizationId?: string };

export async function createFramesUpload(
  asked?: string,
): Promise<BrandRefusal | { status: "limited" } | { status: "ready"; upload: PrivateUpload }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!(await claimAttachmentFile(actor.organizationId))) {
    return { status: "limited" };
  }

  const upload = await createPrivateUpload({
    contentTypes: [FRAMES_CONTENT_TYPE],
    maxBytes: RECORDING_LIMITS.bytes,
    pathname: getSourceUploadPathname({ fileName: "frames.json", userId: actor.organizationId }),
  });

  return { status: "ready", upload };
}

async function isOwnProduct({
  organizationId,
  productId,
}: {
  organizationId: string;
  productId: string | null;
}): Promise<boolean> {
  return (
    productId === null ||
    (await db.query.products.findFirst({
      columns: { id: true },
      where: { archivedAt: { isNull: true }, id: productId, organizationId },
    })) !== undefined
  );
}

/** What can be read as it was sent, or null. Everything in it is checked against what's the company's. */
async function readInput(
  input: DraftAskInput,
  organizationId: string,
): Promise<DraftAskInput | null> {
  if (input.kind === "language") {
    const { language, lessonId } = input;
    const open = await findOpenLanguages({ lessonId, organizationId });
    return open.includes(language) ? input : null;
  }

  const site = await db.query.brandSites.findFirst({
    columns: { languages: true },
    where: { organizationId },
  });

  if (!site?.languages.includes(input.language)) {
    return null;
  }

  if (!(await isOwnProduct({ organizationId, productId: input.productId }))) {
    return null;
  }

  if (input.kind === "recording") {
    const isSent = await isSentFile({ organizationId, pathname: input.frames });
    return isSent ? input : null;
  }

  const url = toHelpPageUrl(input.url);
  return url ? { ...input, url } : null;
}

export type AskForDraftAnswer =
  | BrandRefusal
  | { status: "asked" | "invalid" }
  | Exclude<Admission, { status: "admitted" }>;

/**
 * Has our AI draft a lesson for the page, from a recording, a help page or the same lesson in another
 * language. Only a person's press starts it, with its price beside it, and all it makes is a draft.
 */
export async function askForDraft({
  input: sent,
  organizationId: asked,
}: Request): Promise<AskForDraftAnswer> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;
  const parsed = draftAskSchema.safeParse(sent);
  const input = parsed.success ? await readInput(parsed.data.input, organizationId) : null;

  if (!parsed.success || !input) {
    return { status: "invalid" };
  }

  const { id } = parsed.data;

  const answer = await withTeamLocked(organizationId, async (tx) => {
    const earlier = await findAsk({ id }, tx);

    if (earlier) {
      return { status: earlier.organizationId === organizationId ? "asked" : "invalid" } as const;
    }

    if (await isDraftIdTaken(tx, id)) {
      return { status: "invalid" } as const;
    }

    // Two people can press the same language at once, and only one of its drafts could go live.
    if (
      input.kind === "language" &&
      (await listDraftedLanguages({ ...input, organizationId }, tx)).includes(input.language)
    ) {
      return { status: "invalid" } as const;
    }

    const admission = await admitAsk(tx, { askId: id, kind: input.kind, organizationId });

    if (admission.status !== "admitted") {
      return admission;
    }

    await tx
      .insert(tables.brandDraftAsks)
      .values({
        askedById: userId,
        framesUrl: input.kind === "recording" ? input.frames : null,
        id,
        input,
        isFree: admission.isFree,
        kind: input.kind,
        organizationId,
      });

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { askId: id }, kind: "draftCompanyLesson" }],
      userId,
    });

    return { status: "asked" } as const;
  });

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return answer;
}
