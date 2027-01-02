import { type TransactionClient } from "@zoonk/db";
import { readSavedLessonMap } from "../../../library/lessons/lesson-map";
import { type FixScope } from "../../_utils/fix-scope";
import { type ContentFixEffect } from "../../contract";
import { type ContentFixMediaNeed } from "../../media-schema";
import { resolveAttached } from "./attachments";
import { buildScreens } from "./build";
import { companyScreenProblems } from "./company-rules";
import { checkProposedMedia } from "./media";
import { pageLessonProblems } from "./page-rules";
import { changedRows, checkScreenReferences } from "./references";
import { readTakenAnswers, resolveSaidAnswers } from "./said-answers";
import { type ScreenList, type StoredScreens } from "./schema";
import { type ScreenLesson } from "./snapshot";
import { distractorEffects, resolveVocabulary } from "./vocabulary";

export type Written = Omit<StoredScreens, "before" | "changedSentenceIds" | "changedWordIds"> & {
  effects: ContentFixEffect[];
  media: ContentFixMediaNeed[];
};

type LessonPlace = {
  id: string;
  lesson: ScreenLesson;
  /** Only the company's own members open the lesson, so it may show the company's private material. */
  teamOnly: boolean;
};

export function toStoredScreens(
  { effects: _effects, media: _media, mediaLinks = [], ...written }: Written,
  before: ScreenLesson["before"],
): StoredScreens {
  const { after } = written;

  return {
    ...written,
    before,
    changedSentenceIds: changedRows(before.sentences, after.sentences),
    changedWordIds: changedRows(before.words, after.words),
    ...(mediaLinks.length > 0 && { mediaLinks }),
  };
}

/**
 * What a list of screens makes of a lesson, whether it changes the ones there or writes all of them,
 * with every problem it has. `allocated` is what it made before, so it names the same rows again.
 */
export async function resolveScreenList(
  db: TransactionClient,
  {
    allocated,
    id,
    lesson,
    list,
    scope,
    teamOnly,
    version,
  }: LessonPlace & {
    allocated?: StoredScreens;
    list: ScreenList;
    scope: FixScope;
    version: number;
  },
): Promise<{ problems: string[]; written: Written }> {
  const { before } = lesson;

  /** Ours goes to companies too, so it's held to what theirs are and nobody pays for an answer to it. */
  const byCompany = scope.kind === "company" || lesson.goesToCompanies;

  const problems =
    list.version === before.version
      ? []
      : [
          `version: expected ${String(before.version)}. Reload the lesson and review the current screens.`,
        ];

  const vocabulary = await resolveVocabulary(db, { allocated, lesson, list, problems });

  const { newItems, screens, summary } = buildScreens({
    allocated,
    byCompany,
    lesson,
    list,
    problems,
    vocabulary,
  });

  if (byCompany) {
    problems.push(
      ...companyScreenProblems({ lesson, list, screens }),
      ...(lesson.page
        ? pageLessonProblems({ language: lesson.language, list, steps: screens })
        : []),
    );
  }

  const said = await resolveSaidAnswers(db, { list, problems, scope, screens });
  const kept = new Set(list.screens.flatMap((entry) => ("id" in entry ? [entry.id] : [])));
  const taken = await readTakenAnswers(db, { before, kept });
  const ideas = readSavedLessonMap(summary)?.ideas ?? [];
  const pending = await checkProposedMedia(db, { ideas, lesson, list, problems, scope, screens });

  const attached = await resolveAttached(db, {
    allocated: allocated?.attached,
    before: before.screens,
    problems,
    scope,
    screens,
    teamOnly,
  });

  const written: Written = {
    after: { screens, sentences: vocabulary.sentences, summary, version, words: vocabulary.words },
    effects: distractorEffects({ list, ...vocabulary }),
    id,
    media: [...vocabulary.media, ...pending.media],
    mediaLinks: [...vocabulary.mediaLinks, ...pending.links],
    model: "Lesson",
    newItems,
    op: "setScreens",
    proposal: list,
    ...(attached.length > 0 && { attached }),
    ...said,
    ...taken,
  };

  await checkScreenReferences(db, {
    ...written,
    before,
    list,
    page: lesson.page,
    problems,
    scope,
    teamOnly,
  });

  return { problems, written };
}
