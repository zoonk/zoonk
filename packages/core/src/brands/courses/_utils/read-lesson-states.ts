import "server-only";
import { type GenerationStatus, type TransactionClient, db } from "@zoonk/db";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { type LessonAsk, readLessonAsks } from "../../draft-asks/_utils/lesson-asks";
import { findQuoted } from "../../draft-asks/note-gone-lines";
import { lessonDraftSchema } from "../../lesson-drafts/draft-contract";
import { findDraftProblems } from "../../lesson-drafts/draft-problems";
import { isSameDraft } from "../../lesson-drafts/merge-draft";
import { type LessonState } from "../lesson-state";

export const UNWRITTEN: LessonState = {
  gone: [],
  isEdited: false,
  missing: [],
  problem: null,
  savedAt: null,
  status: "unwritten",
  title: null,
};

function toWritten(status: GenerationStatus, isOpen: boolean): LessonState {
  if (status === "completed") {
    return { ...UNWRITTEN, status: isOpen ? "live" : "draft" };
  }

  return status === "running" ? { ...UNWRITTEN, status: "writing" } : UNWRITTEN;
}

/** One nobody wrote, with where our AI is on it. */
function toWaiting(ask: LessonAsk | undefined): LessonState {
  if (ask?.state === "reading") {
    return { ...UNWRITTEN, status: "writing" };
  }

  return {
    ...UNWRITTEN,
    problem:
      ask?.state === "failed"
        ? { code: ask.problem ?? "broke", said: ask.report?.said ?? "", screenId: null }
        : null,
  };
}

/** What our AI couldn't say why it left out. Whoever changed the draft since has seen it. */
function listUnsaid(ask: LessonAsk | undefined, savedAt: Date): string[] {
  return ask && savedAt <= ask.updatedAt
    ? (ask.report?.leftOut ?? [])
        .filter(({ reason }) => reason === "unsaid")
        .map(({ name, text }) => name || text)
    : [];
}

/** What each lesson still quotes of the lines its page lost. Someone may have changed it since. */
async function readGone(
  client: TransactionClient,
  asks: ReadonlyMap<string, LessonAsk>,
): Promise<ReadonlyMap<string, string[]>> {
  const lost = new Map(
    [...asks].flatMap(([id, { report }]): [string, string[]][] =>
      report && report.gone.length > 0 ? [[id, report.gone]] : [],
    ),
  );

  if (lost.size === 0) {
    return new Map();
  }

  const lessons = await client.query.lessons.findMany({
    columns: { id: true },
    where: { id: { in: [...lost.keys()] } },
    with: { steps: { columns: { content: true }, where: CURRENT_STEPS } },
  });

  return new Map(
    lessons.map(({ id, steps }) => [
      id,
      findQuoted(
        steps.map(({ content }) => content),
        lost.get(id) ?? [],
      ),
    ]),
  );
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

  const [lessons, open, drafts, asks] = await Promise.all([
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

  const gone = await readGone(client, asks);
  const opened = new Set(open.map(({ id }) => id));
  const saved = new Map(drafts.map((row) => [row.lessonId, row]));

  return new Map(
    lessons.map(({ contentStatus, id }) => {
      const written = { ...toWritten(contentStatus, opened.has(id)), gone: gone.get(id) ?? [] };
      const row = saved.get(id);
      const draft = row && lessonDraftSchema.parse(row.draft);

      const isSaid = draft && !(row.live && isSameDraft(draft, lessonDraftSchema.parse(row.live)));

      if (!isSaid) {
        return [id, written.status === "unwritten" ? toWaiting(asks.get(id)) : written];
      }

      const [problem] = findDraftProblems(draft, { hasCover: false });

      return [
        id,
        {
          gone: written.gone,
          isEdited: written.status === "live",
          missing: listUnsaid(asks.get(id), row.updatedAt),
          problem: problem ? { code: problem.code, screenId: problem.screenId } : null,
          savedAt: row.updatedAt.toISOString(),
          status: written.status === "live" ? "live" : "draft",
          title: draft.title.trim() || null,
        },
      ];
    }),
  );
}
