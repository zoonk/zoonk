import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { fetchDocument } from "../../library/sources/fetch-document";
import { type BrandActor } from "../_utils/brand-actor";
import { claimAttachmentFile } from "./_utils/claim-attachment";
import { storeAttachment } from "./_utils/store-attachment";
import { ATTACHMENT_LIMITS, type Attachment, type AttachmentProblem } from "./contract";

/** Someone's AI waits for the answer. */
const DEADLINE_MS = 20_000;

function isSecure({ protocol }: URL): boolean {
  return protocol === "https:";
}

/**
 * Keeps a copy of a picture at a public address, read once and never again. The address can hold a
 * key to it, so it's never logged, and why it couldn't be read isn't told.
 */
export async function attachFromAddress(
  actor: BrandActor,
  url: string,
): Promise<Attachment | { status: AttachmentProblem | "limited" | "unreachable" }> {
  if (!URL.canParse(url) || !isSecure(new URL(url))) {
    return { status: "unreachable" };
  }

  if (!(await claimAttachmentFile(actor.organizationId))) {
    return { status: "limited" };
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- Whoever sent the address hears it.
  const { data: file } = await safeAsync(() =>
    fetchDocument(url, {
      allowRedirect: isSecure,
      deadlineMs: DEADLINE_MS,
      maxBytes: ATTACHMENT_LIMITS.pictureBytes,
    }),
  );

  if (!file) {
    return { status: "unreachable" };
  }

  return (await storeAttachment({ actor, picture: file.bytes })) ?? { status: "unreadable" };
}
