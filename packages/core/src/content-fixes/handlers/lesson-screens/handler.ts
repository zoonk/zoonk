import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, max, tables } from "@zoonk/db";
import { z } from "zod";
import { type FixScope } from "../../_utils/fix-scope";
import { lessonProblem } from "../../_utils/lesson-problem";
import { toOriginId } from "../../_utils/origin-id";
import { type Resolution, refuse } from "../../_utils/resolved-change";
import { defineFixHandler, idSchema } from "../fix-handler";
import { applyLessonScreens } from "./apply";
import { listPlaces, readLaterAnswers } from "./later-answers";
import { resolvePublishedScreens } from "./link-media";
import { sharedRowsLinkedSince } from "./linked-since";
import { checkScreenReferences, screenItemIds } from "./references";
import { type Written, resolveScreenList, toStoredScreens } from "./resolve-screens";
import {
  type ScreenList,
  type ScreenSnapshot,
  type StoredScreens,
  rowsNamedIn,
  setScreensSchema,
  storedScreensSchema,
} from "./schema";
import { type ScreenLesson, readLessonScreens } from "./snapshot";

type Proposal =
  | { id: string; setScreens: ScreenList }
  | { id: string; restore: StoredScreens; allocated?: StoredScreens };

/**
 * What a lesson says, whichever version says it: undoing a later change puts the same screens back
 * as new rows, and the change before it can still be undone.
 */
function whatItSays({ version: _version, screens, ...lesson }: ScreenSnapshot) {
  return {
    ...lesson,
    screens: screens.map(
      ({ id: _id, originId: _originId, provenance: _provenance, ...screen }) => screen,
    ),
  };
}

/** Puts back the screens a change replaced; none, when it wrote a lesson nobody had written. */
async function resolveRestore(
  db: TransactionClient,
  {
    allocated,
    lesson,
    proposed: { id, restore },
    scope,
    version,
  }: {
    allocated?: StoredScreens;
    lesson: ScreenLesson & { teamOnly: boolean };
    proposed: Extract<Proposal, { restore: StoredScreens }>;
    scope: FixScope;
    version: number;
  },
): Promise<{ problems: string[]; written: Written }> {
  const { before } = lesson;

  const isSame = isDeepStrictEqual(whatItSays(before), whatItSays(restore.after));

  const restores = allocated?.restores ?? {
    dropped: restore.droppedDrawings ?? [],
    ids: restore.before.screens.map((screen) => screen.id),
    places: listPlaces(restore),
    said: (restore.said ?? []).map(({ after, asked, screenId }) => ({
      after,
      asked,
      place: restore.after.screens.findIndex((screen) => screen.id === screenId),
    })),
  };

  const screens = restore.before.screens.map((row, index) => ({
    ...row,
    id: allocated?.after.screens[index]?.id ?? randomUUID(),
    originId: toOriginId(row),
  }));

  const later = isSame
    ? await readLaterAnswers(db, { before, restores, screens })
    : { dropped: [], isLost: false, said: [] };

  const problems = [
    !isSame &&
      "version: the lesson changed after approval. Review its current screens before reverting.",
    later.isLost && "screens: someone wrote what people get back on a screen this takes away.",
  ].filter((problem) => problem !== false);

  const written: Written = {
    after: {
      ...restore.before,
      screens,
      // Without screens it's a lesson nobody wrote, as it's read back.
      version: restore.before.screens.length > 0 ? version : 0,
    },
    effects: [],
    id,
    media: [],
    model: "Lesson",
    newItems: [],
    op: "setScreens",
    proposal: null,
    restores,
    ...(later.dropped.length > 0 && { droppedDrawings: later.dropped }),
    ...(later.said.length > 0 && { said: later.said }),
  };

  await checkScreenReferences(db, {
    ...written,
    before,
    problems,
    scope,
    teamOnly: lesson.teamOnly,
  });

  return { problems, written };
}

async function resolve(
  db: TransactionClient,
  {
    allocated,
    proposed,
    scope,
  }: { allocated?: StoredScreens; proposed: Proposal; scope: FixScope },
): Promise<Resolution<StoredScreens>> {
  const { id } = proposed;

  const unavailable = await lessonProblem(db, { lessonId: id, scope, whole: true });

  if (unavailable) {
    return refuse(unavailable);
  }

  const [lesson, [latest]] = await Promise.all([
    readLessonScreens(db, id),
    db
      .select({ version: max(tables.steps.version) })
      .from(tables.steps)
      .where(eq(tables.steps.lessonId, id)),
  ]);

  if (!lesson) {
    return refuse("id: this lesson is missing. Choose a published lesson.");
  }

  const version = (latest?.version ?? 0) + 1;

  const { problems, written } =
    "restore" in proposed
      ? await resolveRestore(db, { allocated, lesson, proposed, scope, version })
      : await resolveScreenList(db, {
          allocated,
          id,
          lesson,
          list: proposed.setScreens,
          scope,
          teamOnly: lesson.teamOnly,
          version,
        });

  if (problems.length > 0) {
    return refuse(problems.map((problem) => `setScreens.${problem}`).join("\n"));
  }

  return {
    effects: written.effects,
    media: written.media,
    ok: true,
    stored: toStoredScreens(written, lesson.before),
    unit: { id, kind: "lesson" },
  };
}

const proposal = z.strictObject({
  id: idSchema,
  model: z.literal("Lesson"),
  setScreens: setScreensSchema,
});
export const lessonSetScreens = defineFixHandler({
  apply: applyLessonScreens,
  audience: "everyone",
  linkedSince: sharedRowsLinkedSince,
  model: "Lesson",
  named: (proposed: Proposal) => [
    proposed.id,
    "setScreens" in proposed && rowsNamedIn(proposed.setScreens),
  ],
  op: "setScreens",
  planRoots: ({ id, before, after, newItems }) => {
    const previous = screenItemIds(before);
    const next = screenItemIds(after);

    const itemIds = [
      ...previous.filter((item) => !next.includes(item)),
      ...next.filter((item) => !previous.includes(item)),
    ];

    return {
      itemIds,
      lessonIds: itemIds.length > 0 ? [id] : [],
      skillIds: newItems.map(({ skillId }) => skillId),
    };
  },
  proposal: {
    company: {
      example: {
        id: "0193cfe6-604d-7fb2-ad00-f968c7542841",
        model: "Lesson",
        setScreens: {
          screens: [
            { id: "0193cfe6-604d-7fb2-ad00-f968c7542842" },
            {
              content: { text: "Your leg should be straight now.", title: "Check the height" },
              kind: "explanation",
            },
          ],
          version: 1,
        },
      },
      rules:
        "All of a lesson's screens, in order. version is the lesson's from get_lesson, and 0 writes a lesson nobody wrote yet, whole. {id} keeps a screen, an id with content, picture or idea edits it, {kind, content} adds one, and a screen left out is removed. ideas, when sent, is the final list of what the lesson teaches: {from} keeps one by its place, {from, label, text} rewords it, {label, text} adds one; screens name an idea by its place in it. describe_changes with guide: lesson says how to write a screen. Edits of one screen's words go in Step.set instead.",
    },
    example: {
      id: "0193cfe6-604d-7fb2-ad00-f968c7542841",
      model: "Lesson",
      setScreens: {
        screens: [
          { id: "0193cfe6-604d-7fb2-ad00-f968c7542842" },
          {
            content: { text: "Two halves make one whole.", title: "Putting halves together" },
            kind: "explanation",
            picture: {
              alt: "Two halves of an orange",
              prompt: "Two equal orange halves side by side",
            },
          },
        ],
        version: 1,
      },
    },
    rules:
      "version is the lesson's current version from pnpm zoonk staff lesson. screens is the final ordered list: {id} keeps a screen, an id with content, citation, mediaAssetId or idea edits it, {kind, …} adds one, and a screen left out is removed. vocabulary and translation screens take word; reading, listening, reply and a linked spokenAnswer take sentence: a lesson word or sentence id, or a declared key. words, sentences and ideas, when sent, are the final lists. A word or sentence entry is {id} to keep, {id, …fields} to edit, or {key, word or sentence, …all fields} to declare; a new shared word or sentence may declare romanization, and a sentence declares its reviewed otherSentenceOrders and otherTranslationOrders ([] when none). A word's distractors are the wrong options on its translation screen: words in the word's own language that a learner could confuse with it, never a translation. Every row needs a screen. An idea is {from} to keep, {from, text, label} to reword, or {text, label} to add; a screen's idea is an index in the final list. An added screen trains the skillId it names, a skill linked to the lesson, or else the lesson's first skill; a question needs one. A numeric check is {kind: check, numeric: {context, question, math, correctReason}}, its question showing each math variable as {name}. picture: {prompt, alt} draws a new screen picture, once for every screen given the same picture, and a redraw goes on every screen that shows it; a labeled diagram's picture is the one its fields ask for, numbered by its parts. New ideas' icons, new pictures and declared words or sentences without audio are produced at proposal; an alphabet card with audioUrl null gets a clip. An explanation or worked example whose text changes gets the example box and underline it lacks marked at proposal; {id, remark: true} marks a kept explanation's example box anew, replacing the one it has (one that frames the wrong part, or none), keeping it when the new marking frames nothing, and fills an underline it lacks. A kept question's basis.position follows its quoted screen; a new one counts in the final list.",
    schema: proposal,
  },
  resolve: (db, input: Proposal & { allocated?: StoredScreens }, scope) =>
    resolve(db, { allocated: input.allocated, proposed: input, scope }),
  revert: (db, stored, context, scope) => {
    const after = resolvePublishedScreens(stored, context);

    const before = {
      ...stored.before,
      sentences: stored.before.sentences.map((row) => ({
        ...row,
        audioUrl: after.sentences.find(({ id }) => id === row.id)?.audioUrl ?? row.audioUrl,
      })),
      words: stored.before.words.map((row) => ({
        ...row,
        audioUrl: after.words.find(({ id }) => id === row.id)?.audioUrl ?? row.audioUrl,
      })),
    };

    return resolve(db, {
      proposed: { id: stored.id, restore: { ...stored, after, before } },
      scope,
    });
  },
  stored: storedScreensSchema,
  table: "library_lessons",
  targets: ({ id, before, after }) => [
    { id, model: "Lesson", part: "screens" },
    { id, model: "Lesson", part: "summary" },
    { id, model: "Lesson", part: "setSkills" },
    ...before.words.flatMap((word) =>
      ["translation", "note", "distractors"].map((field) => ({
        id: word.id,
        model: "LessonWord",
        part: `${id}.${field}`,
      })),
    ),
    ...before.sentences.flatMap((sentence) =>
      ["translation", "explanation", "distractors", "translationDistractors"].map((field) => ({
        id: sentence.id,
        model: "LessonSentence",
        part: `${id}.${field}`,
      })),
    ),
    ...[...before.screens, ...after.screens].flatMap((row) =>
      row.itemId ? [{ id: row.itemId, model: "Item", part: "content" }] : [],
    ),
    ...before.screens.flatMap((screen) =>
      ["content", "picture", "sourcePage", "citations"].map((part) => ({
        id: screen.id,
        model: "Step",
        part,
      })),
    ),
  ],
  toProposed: (stored): Proposal & { allocated?: StoredScreens } =>
    stored.proposal
      ? { allocated: stored, id: stored.id, setScreens: stored.proposal }
      : {
          allocated: stored,
          id: stored.id,
          restore: { ...stored, after: stored.before, before: stored.after },
        },
});
