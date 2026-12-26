import "server-only";
import { db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { ListTooLongError } from "../../../library/data-tables/whole-tables";
import { findCompanyId } from "../../access/find-company";
import { getTeamsActor, holdsNeed } from "../../access/teams-actor";
import { type TeamsAnswer } from "../../access/teams-answer";
import { type ReadSheets, readFileRows, readPastedRows } from "./read-rows";

/** Bigger than a list of 6,000 people with a photo of the company on top. */
const MAX_LIST_BYTES = 5_000_000;

export type SentList =
  | { bytes: Uint8Array; contentType: string; fileName: string }
  | { fileName: null; text: string };

type SentRows = {
  isWhole: boolean;
  sheets: { isAside: boolean; name: string | null; rows: string[][] }[];
};

async function readList(list: SentList): Promise<ReadSheets | null> {
  return "bytes" in list
    ? readFileRows(list)
    : { isWhole: true, sheets: [{ name: null, rows: await readPastedRows(list.text) }] };
}

export async function readSentRows({
  company,
  list,
}: {
  company: string;
  list: SentList;
}): Promise<TeamsAnswer<SentRows>> {
  const organizationId = await findCompanyId(db, company);
  const actor = organizationId ? await getTeamsActor({ organizationId }) : null;

  // Asked before the file is opened: reading one is work nobody else gets to ask us for.
  if (!actor || actor.status !== "ready" || !holdsNeed(actor, "runs")) {
    return { status: "notFound" };
  }

  const size = "bytes" in list ? list.bytes.byteLength : list.text.length;

  if (size > MAX_LIST_BYTES) {
    return { reason: "tooBig", status: "refused" };
  }

  const { data, error } = await safeAsync(async () => readList(list));

  if (error instanceof ListTooLongError) {
    return { reason: "tooLong", status: "refused" };
  }

  if (error) {
    throw error;
  }

  return data
    ? {
        data: {
          isWhole: data.isWhole,
          sheets: data.sheets.map(({ isAside = false, name, rows }) => ({
            isAside,
            name,
            rows: rows.map((row) => [...row]),
          })),
        },
        status: "ready",
      }
    : { reason: "notOpened", status: "refused" };
}
