import "server-only";
import { prisma } from "@zoonk/db";
import { findCompanyId } from "../access/find-company";
import { askTeams, changeTeams } from "../access/run-teams-capability";
import { getTeamsActor, holdsNeed } from "../access/teams-actor";
import { type TeamsAnswer } from "../access/teams-answer";
import { applyPeopleList } from "./apply-people-list";
import { letWaitingIn } from "./let-in";
import { readFileRows, readPastedRows } from "./list/read-rows";
import { listPeopleLists, readPeopleList, startPeopleList } from "./people-list";

/** Bigger than a list of 6,000 people with a photo of the company on top. */
export const MAX_LIST_BYTES = 5_000_000;

type Sent =
  | { bytes: Uint8Array; contentType: string; fileName: string }
  | { fileName: null; text: string };

/** Reads a list somebody dropped or pasted. The file itself isn't kept. */
export async function readPeopleFrom({
  company,
  list,
}: {
  company: string;
  list: Sent;
}): Promise<TeamsAnswer<{ id: string }>> {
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

  return changeTeams(startPeopleList, {
    company,
    input: { fileName: list.fileName, rows: rows.map((row) => row.map((cell) => cell)) },
  });
}

/** Adds a list's people, and lets in whoever can come in today. */
export async function addPeopleFromList({
  answers,
  company,
  left,
  listId,
}: {
  answers: Record<string, boolean>;
  company: string;
  left: string[];
  listId: string;
}) {
  const applied = await changeTeams(applyPeopleList, { company, input: { answers, left, listId } });

  const organizationId = applied.status === "ready" ? await findCompanyId(prisma, company) : null;

  if (organizationId) {
    await letWaitingIn(organizationId);
  }

  return applied;
}

export async function getPeopleList({ company, listId }: { company: string; listId: string }) {
  "use cache: private";
  return askTeams(readPeopleList, { company, input: { listId } });
}

export async function getPeopleLists({ company }: { company: string }) {
  "use cache: private";
  return askTeams(listPeopleLists, { company, input: {} });
}
