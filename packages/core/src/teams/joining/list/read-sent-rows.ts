import "server-only";
import { prisma } from "@zoonk/db";
import { findCompanyId } from "../../access/find-company";
import { getTeamsActor, holdsNeed } from "../../access/teams-actor";
import { type TeamsAnswer } from "../../access/teams-answer";
import { readFileRows, readPastedRows } from "./read-rows";

/** Bigger than a list of 6,000 people with a photo of the company on top. */
export const MAX_LIST_BYTES = 5_000_000;

export type SentList =
  | { bytes: Uint8Array; contentType: string; fileName: string }
  | { fileName: null; text: string };

/** The rows of a list somebody dropped or pasted, for whoever runs the company. The file itself isn't kept. */
export async function readSentRows({
  company,
  list,
}: {
  company: string;
  list: SentList;
}): Promise<TeamsAnswer<string[][]>> {
  const organizationId = await findCompanyId(prisma, company);
  const actor = organizationId ? await getTeamsActor({ organizationId }) : null;

  // Asked before the file is opened: reading one is work nobody else gets to ask us for.
  if (!actor || actor.status !== "ready" || !holdsNeed(actor, "runs")) {
    return { status: "notFound" };
  }

  if ("bytes" in list && list.bytes.byteLength > MAX_LIST_BYTES) {
    return { reason: "tooBig", status: "refused" };
  }

  const rows = await ("bytes" in list ? readFileRows(list) : readPastedRows(list.text));
  return { data: rows.map((row) => row.map((cell) => cell)), status: "ready" };
}
