import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { toJson } from "../../content-fixes/_utils/resolved-change";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { checkScreenContentChange } from "../../content-fixes/screen-content-rules";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { getBrandEditor } from "../_utils/brand-actor";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges, publishPreparedChanges } from "../changes/publish-brand-changes";
import { readIdeas } from "./_utils/lesson-ideas";
import {
  type CurrentScreen,
  type NextScreen,
  mergeScreens,
  withoutLostQuotes,
} from "./_utils/merge-screens";
import { type Part } from "./_utils/publish-part";
import { readQuestions } from "./_utils/publish-questions";
import {
  type AnswerChange,
  readAnswers,
  readDrawings,
  readTopics,
  toAnswerPart,
} from "./_utils/publish-saved-answers";
import { fitBeside, isBesideSame, readBeside, toBesideEntry } from "./_utils/screen-beside";
import { readEarlierIds } from "./_utils/screen-lineage";
import { type SentDraft, lessonDraftSchema } from "./lesson-draft-contract";
import { isSameContent } from "./merge-content";

const VERSIONS_READ = 40;

/** Corrected words on a few screens reach whoever is in the lesson; more of them is a new version. */
const FEW_SCREENS = 3;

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
    ideas: readIdeas(lesson.summary),
    screens: lesson.steps.map((step): CurrentScreen & { version: number } => ({
      ...step,
      beside: readBeside(step),
      content: isJsonObject(step.content) ? step.content : {},
    })),
    skillIds: lesson.skills.map((link) => link.skillId),
  };
}

type Lesson = NonNullable<Awaited<ReturnType<typeof readLesson>>>;

function isUntouched({ beside, content, current, draw, pictureId }: NextScreen): boolean {
  return (
    current !== null &&
    draw === undefined &&
    isBesideSame(beside, current.beside) &&
    pictureId === current.mediaAssetId &&
    isSameContent(content, current.content)
  );
}

/**
 * Only its words change, so the screen stays the one people are on. One that loses its frame or its
 * underline with them is a new screen, so an undo brings those back too.
 */
function isReworded(screen: NextScreen): boolean {
  const { beside, content, current, draw, kind, pictureId } = screen;

  return (
    current !== null &&
    draw === undefined &&
    isBesideSame(beside, current.beside) &&
    isBesideSame(beside, fitBeside({ beside, content, kind })) &&
    pictureId === current.mediaAssetId &&
    current.item?.format !== "numeric" &&
    checkScreenContentChange({ after: content, before: current.content, kind }).ok
  );
}

/** What people get back in the lesson, changed with its screens. */
type Said = { answers: AnswerChange[]; drawings: { id: string; screenId: string }[] };

function saidOn({ answers = [], current }: NextScreen, said: Said) {
  const written = current ? said.answers.filter(({ place }) => place.id === current.id) : answers;

  const dropped = said.drawings.filter(({ screenId }) => screenId === current?.id);

  return {
    ...(written.length > 0 && { answers: written.map(({ asked, text }) => ({ asked, text })) }),
    ...(dropped.length > 0 && { droppedDrawings: dropped.map(({ id }) => id) }),
  };
}

function toEntry(screen: NextScreen, said: Said) {
  const { content, current, draw, kind, pictureId } = screen;

  if (current && isUntouched(screen)) {
    return { ...saidOn(screen, said), id: current.id };
  }

  return {
    ...(current ? { id: current.id } : { kind }),
    ...saidOn(screen, said),
    ...toBesideEntry(screen),
    content,
    ...(draw
      ? { picture: draw }
      : pictureId !== (current?.mediaAssetId ?? null) && { mediaAssetId: pictureId }),
  };
}

type Ideas = NonNullable<SentDraft["ideas"]>;

function toIdeas({ list, was }: Ideas) {
  return list.map(({ about, from, label, text }) => {
    const old = from === undefined ? undefined : was[from];
    const isSame = old?.label === label && old.text === text && old.about === about;
    return isSame ? { from } : { about, from, label, text };
  });
}

/** Someone else changed the lesson's ideas since, so theirs stay. */
function areIdeasNew(lesson: Lesson, { was }: Ideas): boolean {
  return (
    JSON.stringify(was.map(({ about, label, text }) => [about, label, text])) !==
    JSON.stringify(lesson.ideas.map(({ about, label, text }) => [about, label, text]))
  );
}

/** On screens that stay as they are, each answer changes alone. */
function toSaidPart({ answers, drawings }: Said, kept: string[]): Part {
  const { fixes, seen } = toAnswerPart(answers);
  const dropped = drawings.map(({ id }) => ({ id, model: "TutorFigure", remove: true }));

  return { fixes: [...fixes, ...(dropped.length > 0 ? [{ changes: dropped }] : [])], kept, seen };
}

function readScreens(lesson: Lesson, draft: SentDraft, said: Said): Part | "listChanged" {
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
    return toSaidPart(said, kept);
  }

  const gone = merged.isNewList
    ? lesson.screens.filter(({ id }) => !screens.some(({ current }) => current?.id === id))
    : [];

  const seen = [...touched.flatMap(({ current }) => current ?? []), ...gone].map(
    ({ content, id }) => ({ field: "content", id, value: toJson(content) }),
  );

  // What people get back is written with a new version, so one undo brings all of it back.
  const isOnlyWords =
    touched.length <= FEW_SCREENS && said.answers.length === 0 && said.drawings.length === 0;

  if (!merged.isNewList && !ideas && isOnlyWords && touched.every((row) => isReworded(row))) {
    const changes = touched.map(({ content, current }) => ({
      id: current?.id,
      model: "Step",
      set: { content },
    }));

    return { fixes: [{ changes }], kept, seen };
  }

  const setScreens = {
    ...(ideas && { ideas: toIdeas(ideas) }),
    screens: screens.map((screen) => toEntry(screen, said)),
    version: lesson.screens[0]?.version ?? 0,
  };

  return {
    fixes: [{ changes: [{ id: draft.lessonId, model: "Lesson", setScreens }] }],
    kept,
    seen,
  };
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

  const { findId, skillIds } = lesson;

  const [{ changes, kept: keptAnswers }, drawings, topics, questions] = await Promise.all([
    readAnswers({ draft, findId, organizationId, skillIds }),
    readDrawings(draft),
    readTopics({ draft, skillIds }),
    readQuestions({ draft, organizationId, skillIds }),
  ]);

  const [onScreens, onQuestions] = ["screen", "question"].map((kind) =>
    changes.filter(({ place }) => place.kind === kind),
  );

  const screens = readScreens(lesson, draft, { answers: onScreens ?? [], drawings });

  if (screens === "listChanged") {
    return { status: "changed" };
  }

  const answers = { ...toAnswerPart(onQuestions ?? []), kept: keptAnswers };
  const parts = [screens, answers, topics, ...questions];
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
