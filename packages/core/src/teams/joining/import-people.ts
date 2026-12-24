import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { findCompanyId } from "../access/find-company";
import { askTeams, changeTeams } from "../access/run-teams-capability";
import { getTeamsActor, holdsNeed } from "../access/teams-actor";
import { type TeamsAnswer } from "../access/teams-answer";
import { applyPeopleList } from "./apply-people-list";
import { readFileRows, readPastedRows } from "./list/read-rows";
import { movePeople } from "./move-people";
import { listPeopleLists, readPeopleList, startPeopleList } from "./people-list";
import { undoPeopleList } from "./undo-people-list";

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

/** A list this long is all in before the press answers. The job goes on with a longer one. */
const LOTS_AT_ONCE = 4;

async function moveNow(list: { listId: string; organizationId: string }, lots = LOTS_AT_ONCE) {
  const { isDone } = await movePeople(list);

  if (!isDone && lots > 1) {
    await moveNow(list, lots - 1);
  }
}

/** The job is owed already, so a lot that fails here is only left for it. */
async function startMoving({ company, listId }: { company: string; listId: string }) {
  const organizationId = await findCompanyId(prisma, company);

  const { error } = await safeAsync(async () => {
    if (organizationId) {
      await moveNow({ listId, organizationId });
    }
  });

  if (error) {
    logWarning("A list's first people wait for its job", error);
  }
}

/** Agrees to a list, and has its first people in before it answers. */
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
  const agreed = await changeTeams(applyPeopleList, { company, input: { answers, left, listId } });

  if (agreed.status === "ready") {
    await startMoving({ company, listId });
  }

  return agreed;
}

export async function undoPeopleFromList({ company, listId }: { company: string; listId: string }) {
  const undone = await changeTeams(undoPeopleList, { company, input: { listId } });

  if (undone.status === "ready") {
    await startMoving({ company, listId });
  }

  return undone;
}

export async function getPeopleList({ company, listId }: { company: string; listId: string }) {
  "use cache: private";
  return askTeams(readPeopleList, { company, input: { listId } });
}

export async function getPeopleLists({ company }: { company: string }) {
  "use cache: private";
  return askTeams(listPeopleLists, { company, input: {} });
}
