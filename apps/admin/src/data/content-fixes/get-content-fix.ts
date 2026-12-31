import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { toWords } from "@/lib/format";
import {
  type StoredChange,
  contentFixChangesSchema,
  readContentFixEffects,
} from "@zoonk/core/content-fixes/contract";
import { readContentFixMedia } from "@zoonk/core/content-fixes/media-schema";
import { drawingOfScreens } from "@zoonk/core/library/drawings/drawing-of-screens";
import { loadDrawing } from "@zoonk/core/library/drawings/load-lesson-drawing";
import { toLessonIcon } from "@zoonk/core/library/icons/to-lesson-icon";
import { type Filter, db, eq, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { loadContentFixLocations } from "./_utils/content-fix-locations";

const person = { columns: { email: true, id: true, name: true } } as const;

function idsOf(changes: readonly StoredChange[], model: StoredChange["model"]): string[] {
  return changes.filter((change) => change.model === model).map((change) => change.id);
}

/** A lesson row is keyed by its lesson and its word or sentence, which other rows share. */
export function rowKeyOf(change: StoredChange): string {
  return "lessonId" in change ? `${change.lessonId}:${change.id}` : change.id;
}

function lessonRowIds(changes: readonly StoredChange[], model: "LessonSentence" | "LessonWord") {
  return changes.flatMap((change) =>
    change.model === model ? [{ id: change.id, lessonId: change.lessonId }] : [],
  );
}

async function loadVocabularyLabels(changes: readonly StoredChange[]) {
  const lessonWords = lessonRowIds(changes, "LessonWord");
  const lessonSentences = lessonRowIds(changes, "LessonSentence");

  const [words, sentences, guides, lessons] = await Promise.all([
    db.query.words.findMany({
      columns: { id: true, word: true },
      where: { id: { in: [...idsOf(changes, "Word"), ...lessonWords.map((row) => row.id)] } },
    }),
    db.query.sentences.findMany({
      columns: { id: true, sentence: true },
      where: {
        id: { in: [...idsOf(changes, "Sentence"), ...lessonSentences.map((row) => row.id)] },
      },
    }),
    db.query.wordPronunciations.findMany({
      columns: { id: true, userLanguage: true },
      where: { id: { in: idsOf(changes, "WordPronunciation") } },
      with: { word: { columns: { word: true } } },
    }),
    db.query.lessons.findMany({
      columns: { id: true, title: true },
      where: { id: { in: [...lessonWords, ...lessonSentences].map((row) => row.lessonId) } },
    }),
  ]);

  const texts = new Map([
    ...words.map((row): [string, string] => [row.id, row.word]),
    ...sentences.map((row): [string, string] => [row.id, row.sentence]),
  ]);

  const titles = new Map(lessons.map((lesson) => [lesson.id, lesson.title]));

  return [
    ...words.map((row): [string, string] => [row.id, `Word “${row.word}”`]),
    ...sentences.map((row): [string, string] => [row.id, `Sentence “${row.sentence}”`]),
    ...guides.map((guide): [string, string] => [
      guide.id,
      `How to say “${guide.word.word}” · for ${guide.userLanguage} speakers`,
    ]),
    ...[...lessonWords, ...lessonSentences].map(({ id, lessonId }): [string, string] => [
      `${lessonId}:${id}`,
      `“${texts.get(id) ?? ""}” in ${titles.get(lessonId) ?? "a deleted lesson"}`,
    ]),
  ];
}

function screenLabel(step: { kind: string; position: number }): string {
  return `Screen ${String(step.position + 1)} · ${toWords(step.kind)}`;
}

const STRUCTURE_OPS = new Set<StoredChange["op"]>([
  "linkEdition",
  "unlinkEdition",
  "setChapters",
  "setGraph",
  "setLessons",
  "setPrerequisites",
  "setSkills",
]);

function idsIn(value: unknown): string[] {
  if (typeof value === "string") {
    return isUuid(value) ? [value] : [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => idsIn(entry));
  }

  return isJsonObject(value) ? Object.values(value).flatMap((entry) => idsIn(entry)) : [];
}

/** The icons a lesson's cover changes from and to, by id. */
function coverIconIds(changes: readonly StoredChange[]): string[] {
  return changes.flatMap((change) =>
    change.model === "Lesson" && change.op === "set"
      ? change.fields.flatMap(({ after, before, field }) =>
          field === "iconId" ? idsIn([before, after]) : [],
        )
      : [],
  );
}

/** The title of each chapter, lesson, skill and course a structure fix lists by id. */
async function loadStructureNames(changes: readonly StoredChange[]): Promise<Map<string, string>> {
  const ids = [
    ...new Set(
      changes.flatMap((change) =>
        STRUCTURE_OPS.has(change.op) && "fields" in change
          ? idsIn(
              change.op === "linkEdition" || change.op === "unlinkEdition"
                ? [change.id, change.fields]
                : change.fields,
            )
          : [],
      ),
    ),
  ];

  if (ids.length === 0) {
    return new Map();
  }

  const where = { id: { in: [...ids] } } satisfies Filter<"chapters">;

  const [chapters, lessons, skills, courses] = await Promise.all([
    db.query.chapters.findMany({ columns: { id: true, title: true }, where }),
    db.query.lessons.findMany({ columns: { id: true, title: true }, where }),
    db.query.skills.findMany({ columns: { id: true, name: true }, where }),
    db.query.courses.findMany({ columns: { id: true, title: true }, where }),
  ]);

  return new Map([
    ...[...chapters, ...lessons, ...courses].map((row): [string, string] => [row.id, row.title]),
    ...skills.map((skill): [string, string] => [skill.id, skill.name]),
  ]);
}

/** What each changed row is, in the reviewer's terms. A row deleted since has no label. */
async function loadRowLabels(changes: readonly StoredChange[]): Promise<Map<string, string>> {
  const [steps, explanations, icons, vocabulary] = await Promise.all([
    db.query.steps.findMany({
      columns: { id: true, kind: true, position: true },
      where: { id: { in: idsOf(changes, "Step") } },
    }),
    db.query.answerExplanations.findMany({
      columns: { id: true },
      where: { id: { in: idsOf(changes, "AnswerExplanation") } },
      with: { step: { columns: { kind: true, position: true } } },
    }),
    db.query.lessonIcons.findMany({
      columns: { id: true, name: true },
      where: { id: { in: idsOf(changes, "LessonIcon") } },
    }),
    loadVocabularyLabels(changes),
  ]);

  const versionedScreens = changes.flatMap((change) =>
    change.op === "setScreens" ? change.before.screens : [],
  );

  return new Map([
    ...[...steps, ...versionedScreens].map((step): [string, string] => [
      step.id,
      screenLabel(step),
    ]),
    ...explanations.map((explanation): [string, string] => [
      explanation.id,
      explanation.step
        ? `Answer explanation · ${screenLabel(explanation.step)}`
        : "Answer explanation · practice question",
    ]),
    ...icons.map((icon): [string, string] => [icon.id, `Icon “${icon.name}”`]),
    ...vocabulary,
  ]);
}

async function loadPictures(changes: readonly StoredChange[]) {
  const ids = [
    ...new Set(
      changes.flatMap((change) => {
        if (change.op === "setScreens") {
          return [...change.before.screens, ...change.after.screens].flatMap((screen) =>
            screen.mediaAssetId ? [screen.mediaAssetId] : [],
          );
        }

        return change.op === "attachPicture" || change.op === "detachPicture"
          ? [change.mediaAssetId]
          : [];
      }),
    ),
  ];

  const shownIcons = [
    ...coverIconIds(changes),
    ...changes.flatMap((change) =>
      change.model === "LessonIcon" && change.op === "set" ? [change.id] : [],
    ),
  ];

  const [assets, icons] = await Promise.all([
    ids.length > 0
      ? db.query.mediaAssets.findMany({
          columns: { alt: true, id: true, url: true },
          where: { id: { in: [...ids] } },
        })
      : [],
    shownIcons.length > 0
      ? db.query.lessonIcons.findMany({
          columns: { id: true, smallUrl: true, url: true },
          where: { id: { in: shownIcons } },
        })
      : [],
  ]);

  return new Map([
    ...assets.map((asset) => [asset.id, asset] as const),
    ...icons.flatMap(({ id, ...urls }) => {
      const url = toLessonIcon(urls)?.url;
      return url ? [[id, { alt: null, id, url }] as const] : [];
    }),
  ]);
}

/** The drawings a lesson's screens are taught on, before a fix and after it. */
async function loadDrawings(changes: readonly StoredChange[]) {
  const ids = new Set(
    changes.flatMap((change) =>
      change.op === "setScreens"
        ? [change.before.screens, change.after.screens].flatMap(
            (screens) => drawingOfScreens(screens) ?? [],
          )
        : [],
    ),
  );

  const drawings = await Promise.all([...ids].map((id) => loadDrawing(id)));
  return new Map(drawings.flatMap((drawing) => (drawing ? [[drawing.id, drawing] as const] : [])));
}

const fixInclude = {
  with: {
    decider: person,
    feedback: { columns: { createdAt: true, id: true, message: true } },
    proposer: person,
    revertedBy: { columns: { id: true, status: true }, orderBy: { createdAt: "desc" } },
    reverts: { columns: { id: true } },
  },
} as const;

function findFixes(where: { batchId: string } | { id: string }) {
  return db.query.contentFixes.findMany({
    ...fixInclude,
    orderBy: { id: "asc" },
    where: { ...where, organizationId: { isNull: true } },
  });
}

type FixRow = Awaited<ReturnType<typeof findFixes>>[number];

async function toDetails(fixes: readonly FixRow[]) {
  const changes = fixes.map((fix) => contentFixChangesSchema.parse(fix.changes));

  const [locate, rowLabels, names, pictures, drawings] = await Promise.all([
    loadContentFixLocations(fixes),
    loadRowLabels(changes.flat()),
    loadStructureNames(changes.flat()),
    loadPictures(changes.flat()),
    loadDrawings(changes.flat()),
  ]);

  const labels = new Map([...names, ...rowLabels]);

  return fixes.map((fix, index) => ({
    ...fix,
    changes: changes[index] ?? [],
    drawings,
    effects: readContentFixEffects(fix),
    location: locate(fix),
    media: readContentFixMedia(fix.media),
    names,
    pictures,
    rowLabels: labels,
  }));
}

export type ContentFixDetail = Awaited<ReturnType<typeof toDetails>>[number];

export async function getContentFix(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [fix] = await findFixes({ id });

  if (!fix) {
    return null;
  }

  const [[detail], batchSize] = await Promise.all([
    toDetails([fix]),
    db.$count(tables.contentFixes, eq(tables.contentFixes.batchId, fix.batchId)),
  ]);

  return detail ? { ...detail, batchSize } : null;
}

/** Every fix proposed together, in the order the proposal listed them. */
export async function getContentFixBatch(batchId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const fixes = await findFixes({ batchId });

  return fixes.length > 0 ? toDetails(fixes) : null;
}
