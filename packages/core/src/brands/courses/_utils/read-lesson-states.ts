import "server-only";
import { type GenerationStatus, type TransactionClient, db } from "@zoonk/db";
import { type LessonAsk, readLessonAsks } from "../../draft-asks/_utils/lesson-asks";
import { countShots } from "../../lesson-drafts/count-shots";
import { lessonDraftSchema } from "../../lesson-drafts/draft-contract";
import { findDraftProblems } from "../../lesson-drafts/draft-problems";
import { isSameDraft } from "../../lesson-drafts/merge-draft";
import { type LessonState } from "../lesson-state";

export const UNWRITTEN: LessonState = {
  isEdited: false,
  problem: null,
  savedAt: null,
  shots: 0,
  status: "unwritten",
  title: null,
};

function toWritten(status: GenerationStatus, isOpen: boolean): LessonState {
  if (status === "completed") {
    return { ...UNWRITTEN, status: isOpen ? "live" : "draft" };
  }

  return status === "running" ? { ...UNWRITTEN, status: "writing" } : UNWRITTEN;
}

/** One nobody wrote, with where our AI is on it and how many pictures it will wait for. */
function toWaiting(ask: LessonAsk | undefined, shots: number): LessonState {
  if (ask?.state === "reading") {
    return { ...UNWRITTEN, shots, status: "writing" };
  }

  return {
    ...UNWRITTEN,
    problem:
      ask?.state === "failed"
        ? { code: ask.problem ?? "broke", said: ask.report?.said ?? "", screenId: null }
        : null,
    shots,
  };
}

/** Each lesson's state, by its id. `lessonIds` are the company's own. */
export async function readLessonStates(
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
  client: TransactionClient = db,
): Promise<ReadonlyMap<string, LessonState>> {
  if (lessonIds.length === 0) {
    return new Map();
  }

  const ids = { in: [...lessonIds] };

  const [lessons, open, drafts, { asks, shots }] = await Promise.all([
    client.query.lessons.findMany({
      columns: { contentStatus: true, id: true },
      where: { id: ids },
    }),
    client.query.lessons.findMany({
      columns: { id: true },
      where: {
        chapters: {
          chapter: {
            courses: {
              course: {
                // A course waiting to be published opens none of its lessons.
                OR: [
                  { academyCourse: false },
                  { academyCourse: { position: { isNotNull: true } } },
                ],
                archivedAt: { isNull: true },
              },
            },
          },
        },
        id: ids,
      },
    }),
    client.query.brandLessonDrafts.findMany({ where: { lessonId: ids, organizationId } }),
    readLessonAsks(client, { lessonIds, organizationId }),
  ]);

  const opened = new Set(open.map(({ id }) => id));
  const saved = new Map(drafts.map((row) => [row.lessonId, row]));

  return new Map(
    lessons.map(({ contentStatus, id }) => {
      const written = toWritten(contentStatus, opened.has(id));
      const row = saved.get(id);
      const draft = row && lessonDraftSchema.parse(row.draft);

      const isSaid = draft && !(row.live && isSameDraft(draft, lessonDraftSchema.parse(row.live)));

      if (!isSaid) {
        return [
          id,
          written.status === "unwritten" ? toWaiting(asks.get(id), shots.get(id) ?? 0) : written,
        ];
      }

      const [problem] = findDraftProblems(draft);

      return [
        id,
        {
          isEdited: written.status === "live",
          problem: problem ? { code: problem.code, screenId: problem.screenId } : null,
          savedAt: row.updatedAt.toISOString(),
          shots: countShots(draft),
          status: written.status === "live" ? "live" : "draft",
          title: draft.title.trim() || null,
        },
      ];
    }),
  );
}
