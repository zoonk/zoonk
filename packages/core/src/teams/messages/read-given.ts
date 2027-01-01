import "server-only";
import { asc } from "@zoonk/db";
import { type SystemDb } from "../access/system-db";
import { IN_A_MONTH, isInAMonth } from "../path/_utils/in-a-month";
import { type FirstMonthFacts, readFirstMonth } from "../path/month-messages";
import { readToday } from "../people/_utils/read-today";
import { isTheirTurn } from "../work/_utils/list-needs";
import { listWorkNeeds, readOpenWorks } from "../work/_utils/open-works";
import { type MessageGiven } from "./message-facts";
import { type Read, getCoursePath } from "./read-work-messages";

type GivenThing = {
  by: string | null;
  dueOn: Date | null;
  kind: "language" | "meeting" | "news" | "situation" | "task" | "training";
  language: string | null;
  path: string;
  title: string | null;
};

/** Soonest first. A month that begins is said as one, since each of its days shows what's for that day. */
export type GivenFacts =
  | { kind: "month"; month: FirstMonthFacts }
  | { kind: "things"; things: GivenThing[] };

function listUntold({ db, person }: Pick<MessageGiven<SystemDb>, "db" | "person">) {
  return db.query.teamsWorks.findMany({
    orderBy: (row) => [asc(row.dueOn), asc(row.createdAt), asc(row.id)],
    where: { doneOn: { isNull: true }, personId: person.id, toldAt: { isNull: true } },
    with: { assignment: { with: { givenBy: true } }, situation: true, training: true },
  });
}

type Untold = Awaited<ReturnType<typeof listUntold>>[number];

/** A month they have none of yet and that isn't on already. One more thing in theirs is a thing like any other. */
async function readNewMonth(
  given: MessageGiven<SystemDb>,
  works: readonly Untold[],
): Promise<FirstMonthFacts | null> {
  const pathIds = [
    ...new Set(works.flatMap((work) => (isInAMonth(work) ? (work.assignment.pathId ?? []) : []))),
  ];

  const { db, now, person } = given;

  if (pathIds.length === 0) {
    return null;
  }

  const [known, month, { today }] = await Promise.all([
    db.query.teamsWorks.findFirst({
      columns: { id: true },
      where: {
        ...IN_A_MONTH,
        assignment: { pathId: { in: pathIds } },
        personId: person.id,
        toldAt: { isNotNull: true },
      },
    }),
    readFirstMonth(given),
    readToday(db, now),
  ]);

  return !known && month && month.startsOn >= today ? month : null;
}

/** What they gave themselves is no news, and of what only a person can teach whoever teaches it hears (`readToTeach`). */
async function readThings({ db, now, tx }: Read, works: readonly Untold[]): Promise<GivenThing[]> {
  const open = await readOpenWorks(db, {
    now,
    tx,
    workIds: works.flatMap(({ id, kind }) => (kind === "training" ? [id] : [])),
  });

  const openOf = new Map(
    open.map((one) => [one.work.id, { needs: listWorkNeeds(one), open: one }]),
  );

  return works.flatMap(({ assignment, dueOn, id, kind, situation, situationId, training }) => {
    const course = openOf.get(id);

    if (course && !isTheirTurn(course.needs)) {
      return [];
    }

    const practice =
      kind === "situation" && situationId ? `/practice/${situationId}?work=${id}` : "";

    return [
      {
        by: assignment.givenBy?.name ?? null,
        dueOn,
        kind,
        language: assignment.language,
        path: course ? getCoursePath(course) : practice,
        title: training?.title ?? situation?.title ?? assignment.words,
      },
    ];
  });
}

/** Everything of theirs nobody told them, as it is when this leaves. `takeMessage` then says they know. */
export async function readGiven(given: MessageGiven<SystemDb>): Promise<GivenFacts | null> {
  const { person } = given;

  const works = (await listUntold(given)).filter(
    ({ assignment }) => assignment.givenById !== person.id,
  );

  const month = await readNewMonth(given, works);

  if (month) {
    return { kind: "month", month };
  }

  const things = await readThings(given, works);
  return things.length > 0 ? { kind: "things", things } : null;
}
