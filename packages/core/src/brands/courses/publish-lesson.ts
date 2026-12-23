import "server-only";
import { prisma } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { toJson } from "../../content-fixes/_utils/resolved-change";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { checkItemContent } from "../../content-fixes/handlers/item-content-rules";
import { checkScreenContentChange } from "../../content-fixes/screen-content-rules";
import { readLessonMap } from "../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { getBrandEditor } from "../_utils/brand-actor";
import { type SeenField } from "../changes/_utils/submit-changes";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges, publishPreparedChanges } from "../changes/publish-brand-changes";
import {
  type CurrentScreen,
  type NextScreen,
  mergeScreens,
  withoutLostQuotes,
} from "./_utils/merge-screens";
import { practicedWith } from "./_utils/practice-questions";
import { readEarlierIds } from "./_utils/screen-lineage";
import { type SentDraft, lessonDraftSchema } from "./lesson-draft-contract";
import { isSameContent, mergeContent } from "./merge-content";

type Change = { model: string } & Record<string, unknown>;

/** What goes live, and what the person saw in it, which is checked again as it's written. */
type Part = { fixes: { changes: Change[] }[]; kept: string[]; seen: SeenField[] };

const NOTHING: Part = { fixes: [], kept: [], seen: [] };

const VERSIONS_READ = 40;

async function readLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}) {
  const lesson = await prisma.lesson.findFirst({
    include: {
      skills: { select: { skillId: true } },
      steps: {
        include: { item: { select: { format: true } } },
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
      },
    },
    where: { id: lessonId, organizationId, ownerId: null },
  });

  if (!lesson) {
    return null;
  }

  const applied = await prisma.contentFix.findMany({
    orderBy: { id: "desc" },
    take: VERSIONS_READ,
    where: { organizationId, status: "applied", unit: "lesson", unitId: lessonId },
  });

  const earlier = readEarlierIds({
    changes: applied.map((fix) => ({
      ...fix,
      changes: contentFixChangesSchema.parse(fix.changes),
    })),
    ids: lesson.steps.map((step) => step.id),
  });

  const names = new Map(
    [...earlier].flatMap(([id, before]) => [id, ...before].map((name) => [name, id] as const)),
  );

  return {
    findId: (id: string) => names.get(id) ?? null,
    ideas: readLessonMap(lesson.summary)?.ideas ?? [],
    screens: lesson.steps.map((step): CurrentScreen & { version: number } => ({
      ...step,
      content: isJsonObject(step.content) ? step.content : {},
    })),
    skillIds: lesson.skills.map((link) => link.skillId),
  };
}

type Lesson = NonNullable<Awaited<ReturnType<typeof readLesson>>>;

function isUntouched({ content, current, draw, pictureId }: NextScreen): boolean {
  return (
    current !== null &&
    draw === undefined &&
    pictureId === current.mediaAssetId &&
    isSameContent(content, current.content)
  );
}

/** Only its words change, so the screen stays the one people are on. */
function isReworded({ content, current, draw, kind, pictureId }: NextScreen): boolean {
  return (
    current !== null &&
    draw === undefined &&
    pictureId === current.mediaAssetId &&
    current.item?.format !== "numeric" &&
    checkScreenContentChange({ after: content, before: current.content, kind }).ok
  );
}

function toEntry(screen: NextScreen) {
  const { content, current, draw, kind, pictureId } = screen;

  if (current && isUntouched(screen)) {
    return { id: current.id };
  }

  return {
    ...(current ? { id: current.id } : { kind }),
    content,
    ...(draw
      ? { picture: draw }
      : pictureId !== (current?.mediaAssetId ?? null) && { mediaAssetId: pictureId }),
  };
}

type Ideas = NonNullable<SentDraft["ideas"]>;

function toIdeas({ list, was }: Ideas) {
  return list.map(({ from, label, text }) => {
    const old = from === undefined ? undefined : was[from];
    return old?.label === label && old.text === text ? { from } : { from, label, text };
  });
}

/** Someone else changed the lesson's ideas since, so theirs stay. */
function areIdeasNew(lesson: Lesson, { was }: Ideas): boolean {
  return (
    JSON.stringify(was) !==
    JSON.stringify(lesson.ideas.map(({ label = "", text }) => ({ label, text })))
  );
}

function readScreens(lesson: Lesson, draft: SentDraft): Part | "listChanged" {
  const merged = mergeScreens({
    current: lesson.screens,
    findId: lesson.findId,
    sent: draft.screens,
  });

  if (merged.status === "listChanged") {
    return "listChanged";
  }

  const ideas = draft.ideas && !areIdeasNew(lesson, draft.ideas) ? draft.ideas : undefined;
  const kept = [...merged.kept, ...(draft.ideas && !ideas ? ["ideas"] : [])];
  const screens = withoutLostQuotes({ current: lesson.screens, screens: merged.screens });
  const touched = screens.filter((screen) => !isUntouched(screen));

  if (!merged.isNewList && !ideas && touched.length === 0) {
    return { ...NOTHING, kept };
  }

  const gone = merged.isNewList
    ? lesson.screens.filter(({ id }) => !screens.some(({ current }) => current?.id === id))
    : [];

  const seen = [...touched.flatMap(({ current }) => current ?? []), ...gone].map(
    ({ content, id }) => ({ field: "content", id, value: toJson(content) }),
  );

  if (!merged.isNewList && !ideas && touched.every((screen) => isReworded(screen))) {
    const changes = touched.map(({ content, current }) => ({
      id: current?.id,
      model: "Step",
      set: { content },
    }));

    return { fixes: [{ changes }], kept, seen };
  }

  const setScreens = {
    ...(ideas && { ideas: toIdeas(ideas) }),
    screens: screens.map((screen) => toEntry(screen)),
    version: lesson.screens[0]?.version ?? 0,
  };

  return {
    fixes: [{ changes: [{ id: draft.lessonId, model: "Lesson", setScreens }] }],
    kept,
    seen,
  };
}

/** What someone gets back on a screen that stays as it is; one that changes loses its answers. */
function readAnswers({ answers }: SentDraft): Part {
  return {
    fixes: answers.map(({ id, kind, text }) => ({
      changes: [
        kind === "buddy"
          ? { id, model: "TutorSharedAnswer", set: { answer: text } }
          : { id, model: "AnswerExplanation", set: { explanation: text } },
      ],
    })),
    kept: [],
    seen: answers.map(({ id, kind, was }) => ({
      field: kind === "buddy" ? "answer" : "explanation",
      id,
      value: was,
    })),
  };
}

type SentQuestion = SentDraft["questions"][number];

function toNewQuestion({ content, lessonId }: { content: JsonObject; lessonId: string }): Part {
  return {
    ...NOTHING,
    fixes: [{ changes: [{ create: { ...content, lessonId }, model: "Item" }] }],
  };
}

async function readQuestions({
  draft: { lessonId, questions },
  organizationId,
  skillIds,
}: {
  draft: SentDraft;
  organizationId: string;
  skillIds: string[];
}): Promise<Part[]> {
  const ids = questions.flatMap((question) => ("id" in question ? [question.id] : []));

  const items = await prisma.item.findMany({
    where: { ...practicedWith({ organizationId, skillIds }), id: { in: ids }, retiredAt: null },
  });

  return questions.map((question: SentQuestion): Part => {
    if (!("id" in question)) {
      return toNewQuestion({ content: question.content, lessonId });
    }

    const { id, was } = question;
    const item = items.find((row) => row.id === id);
    const theirs = isJsonObject(item?.content) ? item.content : null;

    if (!item || !theirs) {
      return { ...NOTHING, kept: [id] };
    }

    if ("isDeleted" in question) {
      return isSameContent(theirs, was)
        ? { ...NOTHING, fixes: [{ changes: [{ id, model: "Item", retire: true }] }] }
        : { ...NOTHING, kept: [id] };
    }

    const { conflicts, content } = mergeContent({ mine: question.content, theirs, was });

    if (conflicts.length > 0) {
      return { ...NOTHING, kept: [id] };
    }

    // New words keep the question and what people answered to it; a new answer key is a new question.
    const reworded = checkItemContent({
      byCompany: true,
      inPlace: true,
      item,
      sent: toJson(content),
    });

    return {
      fixes: [
        {
          changes: [
            "after" in reworded
              ? { id, model: "Item", set: { content } }
              : { id, model: "Item", replace: { content } },
          ],
        },
      ],
      kept: [],
      seen: [{ field: "content", id, value: toJson(theirs) }],
    };
  });
}

/** The batch this very press made, when its answer got lost and it's sent again. */
async function findSamePress({
  organizationId,
  requestKey,
}: {
  organizationId: string;
  requestKey: string;
}) {
  return prisma.contentFix.findUnique({
    select: { batchId: true },
    where: { organizationRequest: { organizationId, requestKey } },
  });
}

/**
 * Publishes everything someone wrote over a lesson in one press: its screens, what it teaches, what
 * practice asks and the answers people get. It's one change, which anyone on the team can undo.
 * What someone else changed first stays as it is and is named in `kept`, while the rest goes live;
 * `changed` when nothing did.
 */
export async function publishLesson({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<PublishAnswer> {
  const editor = await getBrandEditor({ organizationId: asked, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = lessonDraftSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const draft = parsed.data;
  const { organizationId } = editor;
  const earlier = await findSamePress({ organizationId, requestKey: draft.requestKey });

  if (earlier) {
    return toPublishAnswer(
      await publishPreparedChanges({ batchId: earlier.batchId, organizationId: asked }),
    );
  }

  const lesson = await readLesson({ lessonId: draft.lessonId, organizationId });

  if (!lesson) {
    return { status: "notFound" };
  }

  const screens = readScreens(lesson, draft);

  if (screens === "listChanged") {
    return { status: "changed" };
  }

  const questions = await readQuestions({ draft, organizationId, skillIds: lesson.skillIds });

  // Answers go first: a new version of the lesson takes along the ones its kept screens have.
  const parts = [readAnswers(draft), screens, ...questions];
  const fixes = parts.flatMap((part) => part.fixes);
  const kept = parts.flatMap((part) => part.kept);

  if (fixes.length === 0) {
    return { status: "changed" };
  }

  const answer = toPublishAnswer(
    await publishBrandChanges({
      input: { fixes, requestKey: draft.requestKey },
      organizationId: asked,
      seen: parts.flatMap((part) => part.seen),
    }),
  );

  return "batchId" in answer && kept.length > 0 ? { ...answer, kept } : answer;
}
