import { type TransactionClient, jsonAt } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { type SavedLessonMapIdea, readSavedLessonMap } from "../../../library/lessons/lesson-map";
import { type FixScope } from "../../_utils/fix-scope";
import { isTaggedLesson, toMarksNeedScreen, toMarksTarget } from "../../_utils/screen-marks";
import { type ContentFixMediaNeed, clipMediaKey } from "../../media-schema";
import { type PendingMedia, preparePictures, validatePicture } from "./pictures";
import { type Screen, type ScreenList, type ScreenMediaLink } from "./schema";
import { type ScreenLesson } from "./snapshot";

type PendingLink = { need: ContentFixMediaNeed; link: ScreenMediaLink };

async function prepareAlphabetClip(
  db: TransactionClient,
  {
    screen,
    original,
    path,
    lesson,
    problems,
  }: { screen: Screen; original?: Screen; path: string; lesson: ScreenLesson; problems: string[] },
): Promise<PendingLink | null> {
  if (screen.kind !== "alphabet") {
    return null;
  }

  const { audioText, audioUrl } = screen.content;

  if (
    original &&
    audioUrl === original.content.audioUrl &&
    audioText === original.content.audioText
  ) {
    return null;
  }

  if (!lesson.targetLanguage) {
    problems.push(`${path}.kind: alphabet cards need a lesson with a target language.`);
    return null;
  }

  if (!audioUrl && !isTTSSupportedLanguage(lesson.targetLanguage)) {
    return null;
  }

  if (!audioUrl && typeof audioText === "string" && audioText.trim()) {
    const identity = {
      language: lesson.targetLanguage,
      model: "AlphabetCard" as const,
      text: audioText,
    };

    const key = clipMediaKey(identity);

    return {
      link: { key, position: screen.position, target: "alphabet" },
      need: { ...identity, key, kind: "clip" },
    };
  }

  const existing =
    typeof audioUrl === "string" &&
    typeof audioText === "string" &&
    (await db.query.steps.findFirst({
      columns: { id: true },
      where: {
        AND: [
          { RAW: (row) => jsonAt(row.content, ["audioUrl"]).eq(audioUrl) },
          { RAW: (row) => jsonAt(row.content, ["audioText"]).eq(audioText) },
        ],
        kind: "alphabet",
        lesson: {
          ownerId: { isNull: true },
          targetLanguage: lesson.targetLanguage,
          visibility: "public",
        },
      },
    }));

  if (!existing) {
    problems.push(
      `${path}.content.audioUrl: this alphabet card needs audioText and either a null audioUrl to generate a clip or an existing recording of "${typeof audioText === "string" ? audioText : "the letter"}" in ${lesson.targetLanguage}.`,
    );
  }

  return null;
}

/**
 * A company's idea gets an icon only beside ideas that have theirs, so a map looks like one, and
 * never for an edit by hand, which nobody was told would cost. The lessons we write for companies get none.
 */
function drawsIdeaIcons({ lesson, scope }: { lesson: ScreenLesson; scope: FixScope }): boolean {
  if (scope.kind === "staff") {
    return !lesson.goesToCompanies;
  }

  return (
    !scope.byHand &&
    (readSavedLessonMap(lesson.before.summary)?.ideas ?? []).some((idea) => idea.iconId)
  );
}

function prepareIdeaIcons({
  ideas,
  lesson,
  list,
}: {
  ideas: readonly SavedLessonMapIdea[];
  lesson: ScreenLesson;
  list: ScreenList;
}): PendingLink[] {
  const map = ideas.map(({ iconId, label, text }) => ({
    iconId: iconId ?? null,
    label: label ?? null,
    text,
  }));

  return (list.ideas ?? []).flatMap((idea, position) => {
    if (idea.from !== undefined || !("text" in idea)) {
      return [];
    }

    const key = `idea:${String(position)}`;

    return [
      {
        link: { key, position, target: "idea" },
        need: {
          ideas: map,
          index: position,
          key,
          kind: "ideaIcon",
          language: lesson.language,
          lessonTitle: lesson.title,
        },
      },
    ];
  });
}

/**
 * A screen's example and underline quote its text, so a screen whose text the fix rewrites, or
 * that the proposer asks to mark again, gets the quotes it lacks marked before review.
 */
function prepareScreenMarks({
  lesson,
  list,
  problems,
  screens,
}: {
  lesson: ScreenLesson;
  list: ScreenList;
  problems: string[];
  screens: Screen[];
}): PendingLink[] {
  const marked =
    !lesson.targetLanguage && !lesson.goesToCompanies && isTaggedLesson(lesson.before.screens);

  const targets = screens.flatMap((screen) => {
    const entry = list.screens[screen.position];
    const asked = entry !== undefined && "id" in entry && entry.remark === true;
    const target = toMarksNeedScreen(screen);

    if (asked && (!marked || !target)) {
      problems.push(
        `screens[${String(screen.position)}].remark: only an explanation or worked example in a lesson with marks has an example and underline to mark.`,
      );
    }

    const original =
      entry && "id" in entry ? lesson.before.screens.find(({ id }) => id === entry.id) : undefined;

    const rewritten = !original || toMarksNeedScreen(original)?.text !== target?.text;

    return marked && target && (asked || rewritten)
      ? toMarksTarget({ asked, marks: screen.marks, position: screen.position, target })
      : [];
  });

  if (targets.length === 0) {
    return [];
  }

  const key = "marks";
  const remarked = targets.flatMap(({ position, remarked: asked }) => (asked ? [position] : []));

  return [
    {
      link: {
        key,
        positions: targets.map(({ position }) => position),
        ...(remarked.length > 0 && { remarked }),
        target: "marks",
      },
      need: {
        kept: targets.map(({ kept }) => kept),
        key,
        kind: "marks",
        language: lesson.language,
        lessonTitle: lesson.title,
        screens: targets.map(({ screen }) => screen),
      },
    },
  ];
}

export async function checkProposedMedia(
  db: TransactionClient,
  {
    ideas,
    screens,
    lesson,
    list,
    problems,
    scope,
  }: {
    /** The map's ideas once the fix applies. */
    ideas: readonly SavedLessonMapIdea[];
    screens: Screen[];
    lesson: ScreenLesson;
    list: ScreenList;
    problems: string[];
    scope: FixScope;
  },
): Promise<PendingMedia> {
  const checked = await Promise.all(
    screens.map(async (screen) => {
      const entry = list.screens[screen.position];

      const original =
        entry && "id" in entry
          ? lesson.before.screens.find(({ id }) => id === entry.id)
          : undefined;

      const path = `screens[${String(screen.position)}]`;
      const issues: string[] = [];

      validatePicture({
        original,
        path,
        picture: Boolean(entry?.picture),
        problems: issues,
        screen,
      });

      const clip = await prepareAlphabetClip(db, {
        lesson,
        original,
        path,
        problems: issues,
        screen,
      });

      return { clip, issues };
    }),
  );

  const pictures = preparePictures({ lesson, list, problems, screens });
  problems.push(...checked.flatMap(({ issues }) => issues));

  const pending = [
    ...checked.flatMap(({ clip }) => (clip ? [clip] : [])),
    ...(drawsIdeaIcons({ lesson, scope }) ? prepareIdeaIcons({ ideas, lesson, list }) : []),
    ...prepareScreenMarks({ lesson, list, problems, screens }),
  ];

  return {
    links: [...pictures.links, ...pending.map(({ link }) => link)],
    media: [...pictures.media, ...pending.map(({ need }) => need)],
  };
}
