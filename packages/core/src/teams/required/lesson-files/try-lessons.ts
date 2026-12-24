import "server-only";
import { prisma } from "@zoonk/db";
import { applyApprovedBatch } from "../../../content-fixes/_utils/apply-approved-batch";
import { prepareBatch, storeBatch } from "../../../content-fixes/_utils/fix-batch";
import { STAFF_SCOPE } from "../../../content-fixes/_utils/fix-scope";
import { proposedChange } from "../../../content-fixes/_utils/prepare-content-fix";
import { requirements } from "../../../requirements/requirements";
import { ZOONK_TEAMS_SLUG } from "../../zoonk-company";
import { keepOurTrainings } from "../keep-our-trainings";
import { type toScreenList } from "./lesson-file";

type PackedCourse = {
  card: string;
  language: string;
  lessons: readonly ({ identityKey: string } & ReturnType<typeof toScreenList>)[];
};

async function writeCourse({ card, language, lessons }: PackedCourse, deciderId: string) {
  const rows = await prisma.lesson.findMany({
    include: { steps: { orderBy: { version: "desc" }, take: 1 } },
    where: {
      identityKey: { in: lessons.map(({ identityKey }) => identityKey) },
      language,
      organization: { slug: ZOONK_TEAMS_SLUG },
    },
  });

  const proposals = lessons.map(({ identityKey, ...screens }) => {
    const row = rows.find((one) => one.identityKey === identityKey);

    if (!row) {
      throw new Error(`Nothing is called ${identityKey} in ${language}.`);
    }

    const version = row.steps[0]?.version ?? 0;
    const change = { id: row.id, model: "Lesson", setScreens: { ...screens, version } };
    return { changes: [proposedChange(change, STAFF_SCOPE)], reason: `${card}, ${language}` };
  });

  const batch = await prepareBatch(proposals, STAFF_SCOPE);

  if ("problems" in batch) {
    throw new Error(batch.problems.join("\n"));
  }

  const { batchId } = await storeBatch({
    batch: batch.prepared,
    proposer: { clientId: "law-lessons", userId: null },
    scope: STAFF_SCOPE,
  });

  await prisma.contentFix.updateMany({
    data: { deciderId, status: "approved" },
    where: { batchId },
  });

  const decided = await applyApprovedBatch({ batchId, deciderId, scope: STAFF_SCOPE });
  const stale = decided.fixes.filter(({ status }) => status !== "applied");

  if (stale.length > 0) {
    throw new Error(`${card}, ${language}: ${JSON.stringify(stale)}`);
  }
}

/**
 * Writes lessons as an approved fix would, without the passkey, so whoever wrote them opens them in Teams. It's
 * for a development database only, which its one caller makes sure of. Returns how many it wrote.
 */
export async function tryLessons(courses: readonly PackedCourse[]): Promise<number> {
  const cards = requirements.filter(({ id }) => courses.some(({ card }) => card === id));
  await keepOurTrainings({ cards });
  const decider = await prisma.user.findFirstOrThrow({ where: { role: "admin" } });

  for (const course of courses) {
    // oxlint-disable-next-line no-await-in-loop -- One course at a time says which one stopped it.
    await writeCourse(course, decider.id);
  }

  return courses.reduce((total, { lessons }) => total + lessons.length, 0);
}
