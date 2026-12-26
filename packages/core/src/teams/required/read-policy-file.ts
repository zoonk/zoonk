import "server-only";
import { db } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { parseDocument } from "../../library/sources/parse-document";
import { PAGE_BREAK } from "../../library/sources/source-contract";
import { findCompanyId } from "../access/find-company";
import { getTeamsActor, holdsNeed } from "../access/teams-actor";
import { type TeamsAnswer } from "../access/teams-answer";
import { MAX_POLICY } from "./save-law-part";

const MAX_FILE_BYTES = 5_000_000;

/** The words of a file, for whoever brings the policy they have to read over before it's saved. Nothing is kept of it. */
export async function readPolicyFile({
  company,
  file: { bytes, contentType },
}: {
  company: string;
  file: { bytes: Uint8Array; contentType: string };
}): Promise<TeamsAnswer<{ words: string }>> {
  const organizationId = await findCompanyId(db, company);
  const actor = organizationId ? await getTeamsActor({ organizationId }) : null;

  // Asked before the file is opened: reading one is work nobody else gets to ask us for.
  if (!actor || actor.status !== "ready" || !holdsNeed(actor, "runs")) {
    return { status: "notFound" };
  }

  if (bytes.byteLength > MAX_FILE_BYTES) {
    return { reason: "tooBig", status: "refused" };
  }

  const { data, error } = await safeAsync(() => parseDocument({ bytes, contentType }));

  if (error) {
    reportFailure("Somebody's policy couldn't be opened", { error: withoutPayload(error) });
  }

  const words = data?.text?.replaceAll(PAGE_BREAK, "\n\n").trim() ?? "";

  // Pages that are pictures have words we don't read, and nobody signs a part of a policy.
  if (words === "" || data?.visualPages?.length) {
    return { reason: "notOpened", status: "refused" };
  }

  return words.length > MAX_POLICY
    ? { reason: "tooLong", status: "refused" }
    : { data: { words }, status: "ready" };
}
