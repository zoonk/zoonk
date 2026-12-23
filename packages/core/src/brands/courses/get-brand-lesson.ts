import "server-only";
import { type LessonVisual, lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { type GenerationStatus, type ItemFormat, type StepKind, prisma } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { isUuid } from "@zoonk/utils/uuid";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { getScreenPicture } from "../../lesson-player/picture-policy";
import { type LessonScreenSuggestion } from "../../lesson-questions/contract";
import { readLessonMap } from "../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type BrandRefusal, DASHBOARD_CLIENT } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { toNamedPerson } from "../_utils/person-name";
import {
  type ChangeKind,
  type ChangedWords,
  readChangeKind,
  readChangedWords,
} from "../changes/_utils/changed-words";
import { loadReviewNames } from "../changes/_utils/review-names";
import { practicedWith } from "./_utils/practice-questions";
import { readEarlierIds } from "./_utils/screen-lineage";

const HISTORY_READ = 40;
const HISTORY_SHOWN = 20;

type LessonPicture = { alt: string; id: string; url: string };

/** What someone gets back on a screen, written once and then reused for everyone. */
export type SavedAnswer = {
  /** What they typed, or which of the buddy's suggestions they tapped. */
  asked: { kind: "answer"; words: string } | { kind: "buddy"; suggestion: LessonScreenSuggestion };
  id: string;
  text: string;
};

export type LessonScreen = {
  content: JsonObject;
  /** What this screen's id was in earlier versions of the lesson. */
  earlierIds: string[];
  id: string;
  kind: StepKind;
  /** What each answer shows, by its id, in a question whose answers are pictures. */
  optionPictures: Record<string, string>;
  picture: LessonPicture | null;
  savedAnswers: SavedAnswer[];
  source: string | null;
  /** The chart, map or timeline it draws, which only our AI makes. */
  visual: LessonVisual | null;
};

export type LessonIdea = { label: string; text: string };

export type PracticeQuestion = {
  content: JsonObject;
  format: ItemFormat;
  id: string;
  picture: string | null;
};

export type LessonChange = {
  at: string;
  /** What undoes it: all of it when it was published here, where one press changes only this lesson. */
  id: { batchId: string } | { fixId: string };
  /** What happened to the lesson, for a change that says nothing in words. */
  kind: ChangeKind | null;
  lines: ChangedWords[];
  proposer: { image: string | null; name: string } | null;
  undone: boolean;
  /** A tool proposed it for them, such as Claude. */
  viaTool: boolean;
};

export type BrandLessonDetail = {
  course: { id: string; title: string } | null;
  description: string;
  history: LessonChange[];
  id: string;
  /** Its chapter has no other lesson, so one goes with the other. */
  isOnlyOne: boolean;
  /** What the lesson teaches, in the order its map shows them. */
  ideas: LessonIdea[];
  /** What it's written in, which isn't always what its team reads the dashboard in. */
  language: string;
  /** What practice and review ask about it, besides its own screens' questions. */
  questions: PracticeQuestion[];
  screens: LessonScreen[];
  title: string;
  /** `running` while our AI writes it, when nobody else may. */
  writing: GenerationStatus;
};

function findApplied({
  itemIds,
  lessonId,
  organizationId,
}: {
  itemIds: string[];
  lessonId: string;
  organizationId: string;
}) {
  return prisma.contentFix.findMany({
    include: {
      proposer: { select: { email: true, image: true, name: true } },
      revertedBy: { select: { id: true }, where: { status: "applied" } },
    },
    orderBy: { id: "desc" },
    take: HISTORY_READ,
    where: {
      OR: [
        { unit: "lesson", unitId: lessonId },
        { unit: "item", unitId: { in: itemIds } },
      ],
      organizationId,
      status: "applied",
    },
  });
}

type Applied = Awaited<ReturnType<typeof readApplied>>[number];

async function readApplied(lesson: Parameters<typeof findApplied>[0]) {
  const fixes = await findApplied(lesson);
  return fixes.map((fix) => ({ ...fix, changes: contentFixChangesSchema.parse(fix.changes) }));
}

async function readHistory({
  applied,
  organizationId,
}: {
  applied: readonly Applied[];
  organizationId: string;
}): Promise<LessonChange[]> {
  const names = await loadReviewNames({
    changes: applied.flatMap(({ changes }) => changes),
    organizationId,
    units: applied,
    viewer: { seesTeam: true },
  });

  // One press publishes several changes at once, and one undo takes them all back.
  const groups = Map.groupBy(applied, ({ batchId, id, proposerClientId }) =>
    proposerClientId === DASHBOARD_CLIENT ? batchId : id,
  );

  return [...groups.values()].slice(0, HISTORY_SHOWN).flatMap((fixes): LessonChange[] => {
    const [last] = fixes;
    const changes = fixes.toReversed().flatMap((fix) => fix.changes);
    const byHand = last?.proposerClientId === DASHBOARD_CLIENT;

    return last
      ? [
          {
            at: (last.decidedAt ?? last.createdAt).toISOString(),
            id: byHand ? { batchId: last.batchId } : { fixId: last.id },
            kind: readChangeKind(changes, names),
            lines: readChangedWords(changes, names),
            proposer: last.proposer && toNamedPerson(last.proposer),
            undone: fixes.every((fix) => fix.revertedBy.length > 0),
            viaTool: !byHand,
          },
        ]
      : [];
  });
}

/** A team's own pictures open only through our server, which checks who asks. */
function toWebFile(url: string): string {
  return toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url });
}

function readVisual(content: unknown): LessonVisual | null {
  const visual = lessonVisualSchema.safeParse(toContent(content).visual);
  return visual.success ? visual.data : null;
}

function toContent(content: unknown): JsonObject {
  return isJsonObject(content) ? content : {};
}

/** One of the company's lessons as its team edits it: all it says, and what changed before. */
export async function getBrandLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { lesson: BrandLessonDetail; status: "ready"; subscribed: boolean }> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const lesson = isUuid(lessonId)
    ? await prisma.lesson.findFirst({
        include: {
          chapters: { select: { chapter: { select: { _count: { select: { lessons: true } } } } } },
          homeChapter: {
            select: { homeCourse: { select: { archivedAt: true, id: true, title: true } } },
          },
          skills: { select: { skillId: true } },
          steps: {
            include: {
              answerExplanations: { orderBy: { id: "asc" } },
              mediaAsset: { select: { id: true, url: true } },
              optionPictures: { include: { mediaAsset: { select: { url: true } } } },
              sharedTutorAnswers: { orderBy: { id: "asc" } },
              source: { select: { title: true } },
            },
            orderBy: { position: "asc" },
            where: CURRENT_STEPS,
          },
        },
        where: { id: lessonId, organizationId: reader.organizationId, ownerId: null },
      })
    : null;

  if (!lesson) {
    return { status: "notFound" };
  }

  const items = await prisma.item.findMany({
    include: { mediaAsset: { select: { url: true } } },
    orderBy: { id: "asc" },
    where: practicedWith({
      organizationId: reader.organizationId,
      skillIds: lesson.skills.map((link) => link.skillId),
    }),
  });

  const questions = items.filter((item) => item.retiredAt === null);

  const applied = await readApplied({
    itemIds: items.map((item) => item.id),
    lessonId,
    organizationId: reader.organizationId,
  });

  const earlier = readEarlierIds({ changes: applied, ids: lesson.steps.map((step) => step.id) });
  const course = lesson.homeChapter?.homeCourse;

  return {
    lesson: {
      course: course && !course.archivedAt ? { id: course.id, title: course.title } : null,
      description: lesson.description,
      history: await readHistory({ applied, organizationId: reader.organizationId }),
      id: lesson.id,
      ideas: (readLessonMap(lesson.summary)?.ideas ?? []).map(({ label = "", text }) => ({
        label,
        text,
      })),
      isOnlyOne: lesson.chapters.some(({ chapter }) => chapter._count.lessons === 1),
      language: lesson.language,
      questions: questions.map(({ content, format, id, mediaAsset }) => ({
        content: toContent(content),
        format,
        id,
        picture: mediaAsset && toWebFile(mediaAsset.url),
      })),
      screens: lesson.steps.map((step) => ({
        content: toContent(step.content),
        earlierIds: earlier.get(step.id) ?? [],
        id: step.id,
        kind: step.kind,
        optionPictures: Object.fromEntries(
          step.optionPictures.map(({ mediaAsset, optionId }) => [
            optionId,
            toWebFile(mediaAsset.url),
          ]),
        ),
        picture: step.mediaAsset && {
          alt: getScreenPicture(step)?.alt ?? "",
          id: step.mediaAsset.id,
          url: toWebFile(step.mediaAsset.url),
        },
        savedAnswers: [
          ...step.answerExplanations.map(({ explanation, id, normalizedAnswer }) => ({
            asked: { kind: "answer" as const, words: normalizedAnswer },
            id,
            text: explanation,
          })),
          ...step.sharedTutorAnswers.map(({ answer, id, suggestion }) => ({
            asked: { kind: "buddy" as const, suggestion },
            id,
            text: answer,
          })),
        ],
        source: step.source?.title ?? null,
        visual: readVisual(step.content),
      })),
      title: lesson.title,
      writing: lesson.contentStatus,
    },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
