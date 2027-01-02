import "server-only";
import { db, desc, eq, foundRow, tables } from "@zoonk/db";
import { applyApprovedBatch } from "../../../content-fixes/_utils/apply-approved-batch";
import {
  type ProposedFix,
  prepareBatch,
  storeBatch,
} from "../../../content-fixes/_utils/fix-batch";
import { STAFF_SCOPE } from "../../../content-fixes/_utils/fix-scope";
import { proposedChange } from "../../../content-fixes/_utils/prepare-content-fix";
import { makeDrawingChange } from "../../../content-fixes/handlers/lesson-screens/make-drawing-change";
import { requirements } from "../../../requirements/requirements";
import { ZOONK_TEAMS_SLUG } from "../../zoonk-company";
import { keepOurTrainings } from "../keep-our-trainings";
import { type FileLesson, type toScreenList } from "./lesson-file";

type PackedCourse = {
  card: string;
  language: string;
  lessons: readonly ({ identityKey: string } & (
    | Pick<FileLesson, "drawn">
    | ReturnType<typeof toScreenList>
  ))[];
};

async function writeCourse({ card, language, lessons }: PackedCourse, deciderId: string) {
  const rows = await db.query.lessons.findMany({
    where: {
      identityKey: { in: lessons.map(({ identityKey }) => identityKey) },
      language,
      organization: { slug: ZOONK_TEAMS_SLUG },
    },
    with: {
      steps: {
        limit: 1,
        orderBy: (row) => [desc(row.version), desc(row.id)],
        // A lesson whose screens were all taken out is at 0 again.
        where: { retiredAt: { isNull: true } },
      },
    },
  });

  const proposals: ProposedFix[] = [];

  for (const { identityKey, ...content } of lessons) {
    const row = rows.find((one) => one.identityKey === identityKey);

    if (!row) {
      throw new Error(`Nothing is called ${identityKey} in ${language}.`);
    }

    const version = row.steps[0]?.version ?? 0;
    const of = { id: row.id, model: "Lesson" };

    const change =
      "drawn" in content
        ? // oxlint-disable-next-line no-await-in-loop -- Each opens a browser.
          await makeDrawingChange({ ...of, setDrawing: { ...content.drawn, version } })
        : proposedChange({ ...of, setScreens: { ...content, version } }, STAFF_SCOPE);

    proposals.push({ changes: [change], reason: `${card}, ${language}` });
  }

  const batch = await prepareBatch(proposals, STAFF_SCOPE);

  if ("problems" in batch) {
    throw new Error(batch.problems.join("\n"));
  }

  const { batchId } = await storeBatch({
    batch: batch.prepared,
    proposer: { clientId: "law-lessons", userId: null },
    scope: STAFF_SCOPE,
  });

  await db
    .update(tables.contentFixes)
    .set({ deciderId, status: "approved" })
    .where(eq(tables.contentFixes.batchId, batchId));

  const decided = await applyApprovedBatch({ batchId, deciderId, scope: STAFF_SCOPE });
  const stale = decided.fixes.filter(({ status }) => status !== "applied");

  if (stale.length > 0) {
    throw new Error(`${card}, ${language}: ${JSON.stringify(stale)}`);
  }
}

/**
 * Writes as an approved fix would, without the passkey. It's for a development database only, which its one
 * caller makes sure of. Returns how many it wrote.
 */
export async function tryLessons(courses: readonly PackedCourse[]): Promise<number> {
  const cards = requirements.filter(({ id }) => courses.some(({ card }) => card === id));
  await keepOurTrainings({ cards });
  const decider = foundRow(await db.query.users.findFirst({ where: { role: "admin" } }));

  for (const course of courses) {
    // oxlint-disable-next-line no-await-in-loop -- One course at a time says which one stopped it.
    await writeCourse(course, decider.id);
  }

  return courses.reduce((total, { lessons }) => total + lessons.length, 0);
}
