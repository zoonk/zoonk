import "server-only";
import { db } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type z } from "zod";
import { findCompanyId } from "../access/find-company";
import { askTeams, changeTeams, readTeams } from "../access/run-teams-capability";
import { type TeamsAnswer } from "../access/teams-answer";
import { applyPeopleList } from "./apply-people-list";
import { type SentList, readSentRows } from "./list/read-sent-rows";
import { movePeople } from "./move-people";
import { listPeopleLists, readListed, readPeopleList, startPeopleList } from "./people-list";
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

  const { added: coming, namesakes } = list.data;

  if (coming.length !== people.length || namesakes.length > 0) {
    return { data: { asks: true, id: listId }, status: "ready" };
  }

  const added = await addPeopleFromList({ answers: {}, company, left: [], listId });
  return added.status === "ready" ? { data: { asks: false, id: listId }, status: "ready" } : added;
}

type PeopleList = z.output<typeof readPeopleList.output>;

/** Who was brought in, or the list when it asks who somebody is and nobody is in yet. */
type Brought = { list: PeopleList } | { personIds: string[] };

/** Adds a list and says who its people are, for whoever gives them something next. */
export async function addAndNamePeople({
  company,
  ...input
}: Parameters<typeof addPeopleFromList>[0]): Promise<TeamsAnswer<{ personIds: string[] }>> {
  const added = await addPeopleFromList({ company, ...input });

  return added.status === "ready"
    ? readTeams(readListed, { company, input: { listId: input.listId } })
    : added;
}

/** `bringPeople`, for somebody who gives them something in the same press. */
export async function bringAndNamePeople(
  asked: Parameters<typeof bringPeople>[0],
): Promise<TeamsAnswer<Brought>> {
  const { company } = asked;
  const brought = await bringPeople(asked);

  if (brought.status !== "ready") {
    return brought;
  }

  const { asks, id: listId } = brought.data;

  if (!asks) {
    return readTeams(readListed, { company, input: { listId } });
  }

  const list = await readTeams(readPeopleList, { company, input: { listId } });

  if (list.status === "ready" && list.data.needEmail.length + list.data.namesakes.length > 0) {
    return { data: { list: list.data }, status: "ready" };
  }

  return list.status === "ready"
    ? addAndNamePeople({ answers: {}, company, left: [], listId })
    : list;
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
