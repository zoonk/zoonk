import "server-only";
import { db } from "@zoonk/db";
import { findCompanyId } from "../../access/find-company";
import { getTeamsActor, holdsNeed } from "../../access/teams-actor";
import { type TeamsAnswer } from "../../access/teams-answer";
import { readFileRows, readPastedRows } from "./read-rows";

/** Bigger than a list of 6,000 people with a photo of the company on top. */
const MAX_LIST_BYTES = 5_000_000;

export type SentList =
  | { bytes: Uint8Array; contentType: string; fileName: string }
  | { fileName: null; text: string };

type SentSheet = { name: string | null; rows: string[][] };

export async function readSentRows({
  company,
  list,
}: {
  company: string;
  list: SentList;
}): Promise<TeamsAnswer<SentSheet[]>> {
  const organizationId = await findCompanyId(db, company);
  const actor = organizationId ? await getTeamsActor({ organizationId }) : null;

  // Asked before the file is opened: reading one is work nobody else gets to ask us for.
  if (!actor || actor.status !== "ready" || !holdsNeed(actor, "runs")) {
    return { status: "notFound" };
  }

  if ("bytes" in list && list.bytes.byteLength > MAX_LIST_BYTES) {
    return { reason: "tooBig", status: "refused" };
  }

  const sheets =
    "bytes" in list
      ? await readFileRows(list)
      : [{ name: null, rows: await readPastedRows(list.text) }];

  if (!sheets) {
    return { reason: "notOpened", status: "refused" };
  }

  return {
    data: sheets.map(({ name, rows }) => ({ name, rows: rows.map((row) => [...row]) })),
    status: "ready",
  };
}
