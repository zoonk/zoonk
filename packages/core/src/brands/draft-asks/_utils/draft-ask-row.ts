import "server-only";
import { type BrandDraftAsk, type TransactionClient, asc, db, desc } from "@zoonk/db";
import { findPageLesson } from "../../lesson-drafts/_utils/find-page-lesson";
import {
  type DraftAsk,
  type DraftAskInput,
  type DraftReport,
  draftAskInputSchema,
  draftReportSchema,
} from "../contract";
import { type RecordedSteps, recordedStepsSchema } from "./recorded-steps";
import { placeScreen } from "./to-draft";

export type AskRow = Omit<BrandDraftAsk, "input" | "report" | "steps"> & {
  input: DraftAskInput;
  report: DraftReport | null;
  steps: RecordedSteps | null;
};

function toAskRow(row: BrandDraftAsk): AskRow {
  return {
    ...row,
    input: draftAskInputSchema.parse(row.input),
    report: row.report === null ? null : draftReportSchema.parse(row.report),
    steps: row.steps === null ? null : recordedStepsSchema.parse(row.steps),
  };
}

export async function findAsk(
  where: { id: string; organizationId?: string },
  client: TransactionClient = db,
): Promise<AskRow | null> {
  const row = await client.query.brandDraftAsks.findFirst({ where });
  return row ? toAskRow(row) : null;
}

export async function listOpenAsks(organizationId: string): Promise<AskRow[]> {
  const rows = await db.query.brandDraftAsks.findMany({
    orderBy: (row) => [desc(row.createdAt), asc(row.id)],
    // A lesson of a course says so where the course is.
    where: { lessonId: { isNull: true }, organizationId, state: { in: ["reading", "cutting"] } },
  });

  return rows.map((row) => toAskRow(row));
}

/** The languages a lesson has a draft in, or soon will, whichever of its languages it was asked from. */
export async function listDraftedLanguages(
  place: { lessonId: string; organizationId: string },
  client: TransactionClient = db,
): Promise<string[]> {
  const lesson = await findPageLesson(place, client);

  if (!lesson) {
    return [];
  }

  const { organizationId } = place;
  const { placeId } = lesson.course;

  const [rows, versions] = await Promise.all([
    client.query.brandDraftAsks.findMany({
      where: {
        OR: [{ state: { in: ["reading", "cutting"] } }, { draft: true }],
        kind: "language",
        organizationId,
      },
    }),
    client.query.lessons.findMany({
      columns: { id: true },
      where: {
        chapters: {
          chapter: {
            courses: {
              course: { academyCourse: { OR: [{ courseId: placeId }, { originalId: placeId }] } },
            },
          },
        },
      },
    }),
  ]);

  const ids = new Set(versions.map(({ id }) => id));

  return rows
    .map((row) => toAskRow(row).input)
    .flatMap((input) =>
      input.kind === "language" && ids.has(input.lessonId) ? [input.language] : [],
    );
}

export function toDraftAsk({
  createdAt,
  id,
  input,
  kind,
  problem,
  report,
  state,
  steps,
}: AskRow): DraftAsk {
  return {
    createdAt,
    cuts:
      state === "cutting" && steps
        ? steps.screens.map((screen, index) => ({
            clip: screen.clip,
            part: placeScreen(screen, { area: steps.area, index }).part,
            still: screen.still,
          }))
        : null,
    id,
    kind,
    problem,
    report,
    seconds: steps?.seconds ?? null,
    state,
    title: ("title" in input ? input.title.trim() : "") || (steps?.title ?? ""),
  };
}
