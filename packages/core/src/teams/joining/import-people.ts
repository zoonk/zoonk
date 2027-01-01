import "server-only";
import { db } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { findCompanyId } from "../access/find-company";
import { askTeams, changeTeams, readTeams } from "../access/run-teams-capability";
import { type TeamsAnswer } from "../access/teams-answer";
import { applyPeopleList } from "./apply-people-list";
import { type SentList, readSentRows } from "./list/read-sent-rows";
import { movePeople } from "./move-people";
import { listPeopleLists, readPeopleList, startPeopleList } from "./people-list";
import { undoPeopleList } from "./undo-people-list";

/** The file itself isn't kept. */
export async function readPeopleFrom({
  company,
  list,
}: {
  company: string;
  list: SentList;
}): Promise<TeamsAnswer<{ id: string }>> {
  const rows = await readSentRows({ company, list });

  return rows.status === "ready"
    ? changeTeams(startPeopleList, { company, input: { fileName: list.fileName, ...rows.data } })
    : rows;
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
  const organizationId = await findCompanyId(db, company);

  const { error } = await safeAsync(async () => {
    if (organizationId) {
      await moveNow({ listId, organizationId });
    }
  });

  if (error) {
    logWarning("A list's first people wait for its job", withoutPayload(error));
  }
}

export async function addPeopleFromList({
  answers,
  company,
  left,
  listId,
  out = [],
}: {
  answers: Record<string, boolean>;
  company: string;
  left: string[];
  listId: string;
  out?: string[];
}) {
  const agreed = await changeTeams(applyPeopleList, {
    company,
    input: { answers, left, listId, out },
  });

  if (agreed.status === "ready") {
    await startMoving({ company, listId });
  }

  return agreed;
}

/**
 * People somebody typed one by one. With nothing to ask about them they're in at once, and otherwise nobody is until
 * somebody looks at the list.
 */
export async function bringPeople({
  company,
  people,
}: {
  company: string;
  people: readonly { email: string; name: string }[];
}): Promise<TeamsAnswer<{ asks: boolean; id: string }>> {
  const rows = people.map(({ email, name }) => [name, email]);

  const started = await changeTeams(startPeopleList, {
    company,
    input: { fileName: null, isWhole: false, sheets: [{ name: null, rows }] },
  });

  if (started.status !== "ready") {
    return started;
  }

  const { id: listId } = started.data;
  const list = await readTeams(readPeopleList, { company, input: { listId } });

  if (list.status !== "ready") {
    return list;
  }

  if (list.data.added.length !== people.length) {
    return { data: { asks: true, id: listId }, status: "ready" };
  }

  const added = await addPeopleFromList({ answers: {}, company, left: [], listId });
  return added.status === "ready" ? { data: { asks: false, id: listId }, status: "ready" } : added;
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
