import "server-only";
import { asc } from "@zoonk/db";
import { type LessonIcon } from "../../../library/icons/lesson-icon-contract";
import { isBack, listComingBack } from "../../../practice/coming-back";
import { type OwnDb } from "../../access/own-db";
import { readPictures } from "../../pictures/read-pictures";

/** Something they still have open is already on the page, so it doesn't come twice. */
export async function readComingBack(
  database: OwnDb,
  {
    open,
    timeZone,
    today,
  }: { open: readonly { situationId: string | null }[]; timeZone: string; today: Date },
): Promise<{ picture: LessonIcon | null; situationId: string; title: string }[]> {
  const [company, runs] = await Promise.all([
    database.query.teamsCompanies.findFirst(),
    database.query.practiceRuns.findMany({ where: { situationId: { isNotNull: true } } }),
  ]);

  const isOpen = new Set(open.map(({ situationId }) => situationId));

  // Nobody new writes where a practice can't start: the company closed, or turned chats off.
  const back =
    company?.chatsOn && !company.closedAt
      ? listComingBack(runs, timeZone).filter((one) => isBack(one, today))
      : [];

  const ids = back.map(({ situationId }) => situationId).filter((id) => !isOpen.has(id));

  const situations = await database.query.teamsSituations.findMany({
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: { id: { in: [...ids] }, state: "ready" },
  });

  const pictureOf = await readPictures(situations);

  return situations.map((situation) => ({
    picture: pictureOf(situation),
    situationId: situation.id,
    title: situation.title,
  }));
}
