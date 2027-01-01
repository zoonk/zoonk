import "server-only";
import { type Filter, db, foundRow, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { addReadySituation } from "../../practice/situations";
import { findLawCard } from "../../requirements/requirements";
import { findCompanyId } from "../access/find-company";
import { matching } from "../access/matching";
import { changeTeams, readTeams } from "../access/run-teams-capability";
import { getTeamsActor } from "../access/teams-actor";
import { seeLibraryCourse } from "../library/see-library-course";
import { type WayHere } from "../required/_utils/way-taught";
import { addLaw } from "../required/add-law";
import { seeLaw } from "../required/see-law";
import { seeWritingCost } from "../trainings/see-writing-cost";
import { takeLibraryCourse } from "../trainings/take-library-course";
import { type Tried, type Visit } from "./tried";
import { readVisitor } from "./visitor";

export type Brought =
  | { kind: "course"; trainingId: string }
  | { cardId: string; kind: "lawPage" }
  | { isReady: boolean; kind: "law"; trainingId: string }
  | { kind: "language"; language: SupportedLocale }
  /** Some of it isn't written, so nothing is taken: whoever presses there sees about how much first. */
  | { chapterId: string; kind: "library" }
  | { kind: "need"; need: string }
  | { kind: "practice"; situationId: string };

/** To the account they made. Nobody at the company sees them. */
async function bringChats({
  organizationId,
  situationId,
  userId,
}: {
  organizationId: string;
  situationId: string;
  userId: string;
}): Promise<void> {
  const visitor = await readVisitor();

  if (!visitor) {
    return;
  }

  const theirs = {
    organizationId: visitor.organizationId,
    userId: visitor.userId,
  } satisfies Filter<"practiceRuns">;

  await db.transaction(async (tx) => {
    const { page } = foundRow(
      await tx.query.teamsSituations.findFirst({
        columns: { page: true },
        where: { id: situationId, organizationId },
      }),
    );

    const runs = await tx.query.practiceRuns.findMany({
      columns: { id: true, page: true },
      where: theirs,
    });

    const ids = runs.flatMap(({ id, page: ran }) => (isSameScene(ran, page) ? [id] : []));
    const now = { organizationId, userId };

    await tx
      .update(tables.practiceRuns)
      .set({ ...now, situationId })
      .where(matching.practiceRuns({ ...theirs, id: { in: [...ids] } }));

    await tx
      .update(tables.practiceLines)
      .set(now)
      .where(matching.practiceLines({ ...theirs, runId: { in: [...ids] } }));
  });
}

function readTitle(page: unknown): unknown {
  return typeof page === "object" && page !== null && "title" in page ? page.title : null;
}

function isSameScene(ran: unknown, page: unknown): boolean {
  const scene = typeof ran === "object" && ran !== null && "scene" in ran ? ran.scene : null;
  const title = readTitle(scene);
  return title !== null && title === readTitle(page);
}

/** With no course to give, the law's own page says so before anything goes on the company's list. */
const NOT_OURS_YET: ReadonlySet<WayHere> = new Set(["noCourse", "soon"]);

/**
 * What a visitor picked was for a place we guessed, so it's picked again for the company's own. The law's page
 * asks for its state while that could change it, asks which schedule is theirs, and says so while we're still writing
 * the right one. Null:
 * its place has a law of its own that we have no course for, or none we know of.
 */
async function bringLaw({
  cardId,
  company,
}: {
  cardId: string;
  company: string;
}): Promise<Brought | null> {
  const seen = await readTeams(seeLaw, { company, input: { cardId } });

  if (seen.status !== "ready") {
    return null;
  }

  const { asksRegionOf, notForHere, taught } = seen.data;
  const asksSchedule = findLawCard(cardId)?.schedules !== undefined;

  if (notForHere) {
    return notForHere.right && bringLaw({ cardId: notForHere.right.cardId, company });
  }

  if (asksRegionOf !== null || asksSchedule || NOT_OURS_YET.has(taught)) {
    return { cardId, kind: "lawPage" };
  }

  const added = await changeTeams(addLaw, { company, input: { cardId } });

  return added.status === "ready"
    ? {
        isReady: added.data.isReady && added.data.isTaughtHere,
        kind: "law",
        trainingId: added.data.id,
      }
    : { cardId, kind: "lawPage" };
}

/** Written whole it costs nothing, so the company has it at once. Null for one it can't have. */
async function bringLibrary({
  company,
  tried: { chapterIds, courseId, title },
}: {
  company: string;
  tried: Extract<Tried, { kind: "library" }>;
}): Promise<Brought | null> {
  const [chapterId = ""] = chapterIds;

  const [seen, cost] = await Promise.all([
    readTeams(seeLibraryCourse, { company, input: { chapterId } }),
    readTeams(seeWritingCost, { company, input: {} }),
  ]);

  if (seen.status !== "ready" || cost.status !== "ready") {
    return null;
  }

  const picked = seen.data.chapters.filter(({ id }) => chapterIds.includes(id));
  const isWritten = picked.every(({ lessons }) => lessons.every((lesson) => lesson.isWritten));

  if (!isWritten) {
    return cost.data.kind === "company" ? { chapterId, kind: "library" } : null;
  }

  const input = { chapterIds, courseId, title };
  const taken = await changeTeams(takeLibraryCourse, { company, input });
  return taken.status === "ready" ? { kind: "course", trainingId: taken.data.trainingId } : null;
}

/**
 * Each is the company's own change, so whoever may not make it there gets the box with their sentence.
 * Brought twice, it's there once. Nobody else gets anything by it.
 */
export async function bringVisit({
  company,
  visit: { need, tried },
}: {
  company: string;
  visit: Visit;
}): Promise<Brought> {
  const box: Brought = { kind: "need", need };

  if (tried.kind === "practice") {
    const { readyId } = tried;
    const added = await changeTeams(addReadySituation, { company, input: { readyId } });
    const organizationId = await findCompanyId(db, company);

    if (added.status !== "ready" || !organizationId) {
      return box;
    }

    const { situationId } = added.data;
    const actor = await getTeamsActor({ organizationId });

    if (actor.status === "ready") {
      await bringChats({ organizationId, situationId, userId: actor.userId });
    }

    return { kind: "practice", situationId };
  }

  if (tried.kind === "law") {
    return (await bringLaw({ cardId: tried.cardId, company })) ?? box;
  }

  if (tried.kind === "library") {
    return (await bringLibrary({ company, tried })) ?? box;
  }

  return tried.kind === "language" ? tried : box;
}
