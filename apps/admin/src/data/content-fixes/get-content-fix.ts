import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { toWords } from "@/lib/format";
import {
  type StoredChange,
  contentFixChangesSchema,
  readContentFixEffects,
} from "@zoonk/core/content-fixes/contract";
import { readContentFixMedia } from "@zoonk/core/content-fixes/media-schema";
import { type Filter, countRows, prisma, related } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { loadContentFixLocations } from "./_utils/content-fix-locations";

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
    prisma.orm.public.Word.where((word) =>
      word.id.in([...idsOf(changes, "Word"), ...lessonWords.map((row) => row.id)]),
    )
      .select("id", "word")
      .all(),
    prisma.orm.public.Sentence.where((sentence) =>
      sentence.id.in([...idsOf(changes, "Sentence"), ...lessonSentences.map((row) => row.id)]),
    )
      .select("id", "sentence")
      .all(),
    prisma.orm.public.WordPronunciation.where((row) =>
      row.id.in(idsOf(changes, "WordPronunciation")),
    )
      .select("id", "userLanguage")
      .include("word", (relation) => relation.select("word"))
      .all(),
    prisma.orm.public.Lesson.where((lesson) =>
      lesson.id.in([...lessonWords, ...lessonSentences].map((row) => row.lessonId)),
    )
      .select("id", "title")
      .all(),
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
      `How to say “${related(guide.word).word}” · for ${guide.userLanguage} speakers`,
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

  const [chapters, lessons, skills, courses] = await Promise.all([
    prisma.orm.public.Chapter.where((chapter) => chapter.id.in(ids))
      .select("id", "title")
      .all(),
    prisma.orm.public.Lesson.where((lesson) => lesson.id.in(ids))
      .select("id", "title")
      .all(),
    prisma.orm.public.Skill.where((skill) => skill.id.in(ids))
      .select("id", "name")
      .all(),
    prisma.orm.public.Course.where((course) => course.id.in(ids))
      .select("id", "title")
      .all(),
  ]);

  return new Map([
    ...[...chapters, ...lessons, ...courses].map((row): [string, string] => [row.id, row.title]),
    ...skills.map((skill): [string, string] => [skill.id, skill.name]),
  ]);
}

/** What each changed row is, in the reviewer's terms. A row deleted since has no label. */
async function loadRowLabels(changes: readonly StoredChange[]): Promise<Map<string, string>> {
  const [steps, explanations, vocabulary] = await Promise.all([
    prisma.orm.public.Step.where((row) => row.id.in(idsOf(changes, "Step")))
      .select("id", "kind", "position")
      .all(),
    prisma.orm.public.AnswerExplanation.where((row) =>
      row.id.in(idsOf(changes, "AnswerExplanation")),
    )
      .select("id")
      .include("step", (relation) => relation.select("kind", "position"))
      .all(),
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

  const assets =
    ids.length > 0
      ? await prisma.orm.public.MediaAsset.where((asset) => asset.id.in(ids))
          .select("alt", "id", "url")
          .all()
      : [];

  return new Map(assets.map((asset) => [asset.id, asset]));
}

async function findFixes(matching: Filter<"ContentFix">) {
  return prisma.orm.public.ContentFix.where(matching)
    .where({ organizationId: null })
    .orderBy((fix) => fix.id.asc())
    .include("decider", (person) => person.select("email", "id", "name"))
    .include("feedback", (feedback) => feedback.select("createdAt", "id", "message"))
    .include("proposer", (person) => person.select("email", "id", "name"))
    .include("revertedBy", (reverts) =>
      reverts.orderBy((fix) => fix.createdAt.desc()).select("id", "status"),
    )
    .include("reverts", (fix) => fix.select("id"))
    .all();
}

type FixRow = Awaited<ReturnType<typeof findFixes>>[number];

async function toDetails(fixes: readonly FixRow[]) {
  const changes = fixes.map((fix) => contentFixChangesSchema.parse(fix.changes));

  const [locate, rowLabels, names, pictures] = await Promise.all([
    loadContentFixLocations(fixes),
    loadRowLabels(changes.flat()),
    loadStructureNames(changes.flat()),
    loadPictures(changes.flat()),
  ]);

  const labels = new Map([...names, ...rowLabels]);

  return fixes.map((fix, index) => ({
    ...fix,
    changes: changes[index] ?? [],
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

  const [fix] = await findFixes((row) => row.id.eq(id));

  if (!fix) {
    return null;
  }

  const [[detail], batchSize] = await Promise.all([
    toDetails([fix]),
    countRows(prisma.orm.public.ContentFix.where({ batchId: fix.batchId })),
  ]);

  return detail ? { ...detail, batchSize } : null;
}

/** Every fix proposed together, in the order the proposal listed them. */
export async function getContentFixBatch(batchId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const fixes = await findFixes((fix) => fix.batchId.eq(batchId));

  return fixes.length > 0 ? toDetails(fixes) : null;
}
