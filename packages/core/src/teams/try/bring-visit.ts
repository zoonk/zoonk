import "server-only";
import { prisma } from "@zoonk/db";
import { addReadySituation, openSituation } from "../../practice/situations";
import { findCompanyId } from "../access/find-company";
import { changeTeams } from "../access/run-teams-capability";
import { getTeamsActor } from "../access/teams-actor";
import { setUpLaws } from "../required/set-up-laws";
import { takeLibraryCourse } from "../trainings/take-library-course";
import { type Visit } from "./tried";
import { readVisitor } from "./visitor";

/** Where what they tried is now, for the page that opens it. */
export type Brought =
  | { kind: "course"; trainingId: string }
  /** `isReady`: nothing only the company knows is missing. */
  | { isReady: boolean; kind: "law"; trainingId: string }
  /** Nothing is there yet: the box opens with their sentence, and says what writing it costs. */
  | { kind: "need"; need: string }
  | { kind: "practice"; situationId: string };

/** Moves the chats a visitor had to the account they made, at the company they opened. Nobody there sees them. */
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

  const theirs = { organizationId: visitor.organizationId, userId: visitor.userId };

  await prisma.$transaction(async (tx) => {
    const { page } = await tx.teamsSituation.findFirstOrThrow({
      select: { page: true },
      where: { id: situationId, organizationId },
    });

    const runs = await tx.practiceRun.findMany({ select: { id: true, page: true }, where: theirs });

    const ids = runs.flatMap(({ id, page: ran }) => (isSameScene(ran, page) ? [id] : []));
    const now = { organizationId, userId };

    await tx.practiceRun.updateMany({
      data: { ...now, situationId },
      where: { ...theirs, id: { in: ids } },
    });

    await tx.practiceLine.updateMany({ data: now, where: { ...theirs, runId: { in: ids } } });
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

/**
 * Gives a company what somebody tried before it had an account: the conversation with the chats they had in it,
 * the law's course or zoonk.com's chapters. Each is the company's own change, so whoever may not make it there
 * gets the box with their sentence. Brought twice, it's there once.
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
    const organizationId = await findCompanyId(prisma, company);

    if (added.status !== "ready" || !organizationId) {
      return box;
    }

    const { situationId } = added.data;
    // On everybody's own Practice page, whoever brought it included.
    await changeTeams(openSituation, { company, input: { isOpen: true, situationId } });
    const actor = await getTeamsActor({ organizationId });

    if (actor.status === "ready") {
      await bringChats({ organizationId, situationId, userId: actor.userId });
    }

    return { kind: "practice", situationId };
  }

  if (tried.kind === "law") {
    const input = { cardIds: [tried.cardId] };
    const added = await changeTeams(setUpLaws, { company, input });
    const [training] = added.status === "ready" ? added.data.trainings : [];
    return training ? { isReady: training.isReady, kind: "law", trainingId: training.id } : box;
  }

  if (tried.kind === "library") {
    const { chapterIds, courseId, title } = tried;
    const input = { chapterIds, courseId, title };
    const taken = await changeTeams(takeLibraryCourse, { company, input });
    return taken.status === "ready" ? { kind: "course", trainingId: taken.data.trainingId } : box;
  }

  return box;
}
