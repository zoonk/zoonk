import "server-only";
import { isDeepStrictEqual } from "node:util";
import { db } from "@zoonk/db";
import { mapJsonStrings } from "@zoonk/utils/json";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { toJson } from "../../content-fixes/_utils/resolved-change";
import { checkScreenContentChange } from "../../content-fixes/screen-content-rules";
import { repairNullCharacters } from "../../library/steps/contract/normalize-step-content";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges, publishPreparedChanges } from "../changes/publish-brand-changes";
import { type EditedLesson, readEditedLesson } from "./_utils/edited-lesson";
import { type NextScreen, mergeScreens, withoutLostQuotes } from "./_utils/merge-screens";
import { NOTHING, type Part } from "./_utils/publish-part";
import { readPracticed, readQuestions } from "./_utils/publish-questions";
import {
  type AnswerChange,
  readAnswers,
  readDrawings,
  readTopics,
  toAnswerPart,
  toSeenAnswers,
} from "./_utils/publish-saved-answers";
import { fitBeside, isBesideSame, toBesideEntry } from "./_utils/screen-beside";
import { readSentAgain } from "./_utils/sent-again";
import { type SentDraft, lessonDraftSchema } from "./lesson-draft-contract";
import { isSameContent } from "./merge-content";

/** Corrected words on a few screens reach whoever is in the lesson; more of them is a new version. */
const FEW_SCREENS = 3;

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
  const { content, current, draw, key, kind, pictureId } = screen;

  if (current && isUntouched(screen)) {
    return { ...saidOn(screen, said), id: current.id };
  }

  return {
    ...(current ? { id: current.id } : { kind }),
    ...(key && { key }),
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
function areIdeasNew(lesson: EditedLesson, { was }: Ideas): boolean {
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

/** All someone saw of a screen they changed or deleted, which is checked again as it's written. */
function toSeenScreen({
  answers,
  beside,
  content,
  id,
  mediaAssetId,
}: EditedLesson["screens"][number]): Part["seen"] {
  return [
    { field: "answers", id, value: toJson(answers) },
    { field: "beside", id, value: toJson(beside) },
    { field: "content", id, value: toJson(content) },
    { field: "pictureId", id, value: mediaAssetId },
  ];
}

function readScreens(lesson: EditedLesson, draft: SentDraft, said: Said): Part {
  const merged = mergeScreens({
    current: lesson.screens,
    findId: lesson.findId,
    sent: draft.screens,
  });

  const ideas = draft.ideas && !areIdeasNew(lesson, draft.ideas) ? draft.ideas : undefined;
  const kept = [...merged.kept, ...(draft.ideas && !ideas ? ["ideas"] : [])];
  const screens = withoutLostQuotes({ current: lesson.screens, screens: merged.screens });
  const touched = screens.filter((screen) => !isUntouched(screen));

  if (!merged.isNewList && !ideas && touched.length === 0) {
    return toSaidPart(said, kept);
  }

  const gone = lesson.screens.filter(
    ({ id }) => !screens.some(({ current }) => current?.id === id),
  );

  const seen = [...touched.flatMap(({ current }) => current ?? []), ...gone].flatMap((screen) =>
    toSeenScreen(screen),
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
    version: lesson.version,
  };

  return {
    fixes: [{ changes: [{ id: draft.lessonId, model: "Lesson", setScreens }] }],
    kept,
    seen: [
      ...seen,
      ...toSeenAnswers(said.answers),
      { field: "ideas", id: draft.lessonId, value: toJson(lesson.ideas) },
    ],
  };
}

/** Everything of a draft that goes live over a lesson, and what someone else changed first. */
async function readParts({
  lesson,
  organizationId,
  sent,
}: {
  lesson: EditedLesson;
  organizationId: string;
  sent: SentDraft;
}): Promise<Part[]> {
  const { findId, skillIds } = lesson;
  const draft = await readSentAgain(sent, lesson);
  const practice = await readPracticed({ draft, organizationId, skillIds });

  const [{ changes, kept }, drawings, topics] = await Promise.all([
    readAnswers({ draft, findId, findQuestion: practice.findQuestion }),
    readDrawings(draft),
    readTopics({ draft, skillIds }),
  ]);

  const [onScreens = [], onQuestions = []] = ["screen", "question"].map((kind) =>
    changes.filter(({ place }) => place.kind === kind),
  );

  const screens = readScreens(lesson, draft, { answers: onScreens, drawings });
  const questions = await readQuestions({ answers: onQuestions, draft, practice });

  return [screens, topics, ...questions, { ...NOTHING, kept }];
}

/** The batch this very press made, when its answer got lost and it's sent again. */
async function findSamePress({
  organizationId,
  requestKey,
}: {
  organizationId: string;
  requestKey: string;
}) {
  return db.query.contentFixes
    .findFirst({
      columns: { batchId: true, requestKept: true },
      where: { organizationId, requestKey },
    })
    .then((row) => row ?? null);
}

function withKept(answer: PublishAnswer, kept: string[]): PublishAnswer {
  return "batchId" in answer && kept.length > 0 ? { ...answer, kept } : answer;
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
  const editor = await getCompanyEditor({ needsPlan: true, organizationId: asked, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = lessonDraftSchema.safeParse(mapJsonStrings(input, repairNullCharacters));

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const draft = parsed.data;
  const { organizationId } = editor;
  const { lessonId, requestKey } = draft;

  const read = async () => {
    const lesson = await readEditedLesson({ lessonId, organizationId });
    return lesson && readParts({ lesson, organizationId, sent: draft });
  };

  const parts = await read();

  if (!parts) {
    return { status: "notFound" };
  }

  // After the lesson is read, so the same press going live meanwhile is found.
  const earlier = await findSamePress({ organizationId, requestKey });

  // What stayed out is told as it was then: the lesson has moved on, and so has what they compare to.
  if (earlier) {
    const answer = await publishPreparedChanges({
      batchId: earlier.batchId,
      organizationId: asked,
    });

    return withKept(toPublishAnswer(answer), earlier.requestKept);
  }

  const fixes = parts.flatMap((part) => part.fixes);
  const kept = parts.flatMap((part) => part.kept);

  if (fixes.length === 0) {
    return { status: "changed" };
  }

  const answer = await publishBrandChanges({
    input: { fixes, requestKey },
    kept,
    organizationId: asked,
    seen: parts.flatMap((part) => part.seen),
  });

  // What was made of the lesson as it was can't fit once someone else changed it.
  return answer.status === "invalid" && !isDeepStrictEqual(await read(), parts)
    ? { status: "changed" }
    : withKept(toPublishAnswer(answer), kept);
}
