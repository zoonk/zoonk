import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { getLessonScreenSkillId } from "../../../library/lessons/_utils/lesson-screen-skill";
import { getOptionPictureRequests } from "../../../library/media/_utils/step-image-request";
import { STEP_CONTRACT_VERSION } from "../../../library/steps/contract/step-contract";
import { toOriginId } from "../../_utils/origin-id";
import { redrawTableReads } from "../screen-content";
import { fillAddedContent, prepareAdded } from "./added";
import { setAttachments } from "./attachments";
import { checkBasis, remapBasis } from "./basis";
import { setContent } from "./content";
import { mapIdeas, remapMarks } from "./ideas";
import { nameOwnIds } from "./own-ids";
import { setPictureRequest } from "./pictures";
import { askInPractice, joinsPractice, letGoOfNumeric, updateCheckLink } from "./practice-link";
import { changedRows } from "./references";
import { type Screen, type ScreenList, type StoredScreens } from "./schema";
import { type ScreenLesson } from "./snapshot";
import { type resolveVocabulary } from "./vocabulary";

type Entry = ScreenList["screens"][number];
type AddedEntry = Extract<Entry, { kind: string }>;
type Vocabulary = Awaited<ReturnType<typeof resolveVocabulary>>;

function blankScreen({ entry, lesson }: { entry: AddedEntry; lesson: ScreenLesson }): Screen {
  return {
    content: {},
    contractVersion: STEP_CONTRACT_VERSION,
    id: "",
    itemId: null,
    kind: entry.kind,
    marks: null,
    mediaAssetId: null,
    optionPictures: [],
    originId: entry.key ?? null,
    pictureAvailableAt: null,
    pictureRedraws: 0,
    pictureRemovedAt: null,
    position: 0,
    provenance: null,
    sentenceId: null,
    skillId: getLessonScreenSkillId({
      lessonSkillIds: lesson.skillIds,
      skillId: entry.skillId ?? null,
    }),
    sourceId: null,
    sourcePage: null,
    sources: [],
    wordId: null,
  };
}

function draftScreen({
  base,
  byCompany,
  entry,
  id,
  position,
}: {
  base: Screen;
  byCompany: boolean;
  entry: Entry;
  id: string;
  position: number;
}): Screen {
  const content = byCompany
    ? nameOwnIds({ content: entry.content, original: base.content })
    : entry.content;

  return {
    ...base,
    content:
      "kind" in entry
        ? fillAddedContent({ content: content ?? {}, kind: entry.kind })
        : (content ?? base.content),
    id,
    originId: "kind" in entry ? base.originId : toOriginId(base),
    position,
    ...(entry.citation !== undefined && {
      sourceId: entry.citation?.sourceId ?? null,
      sourcePage: entry.citation?.page ?? null,
    }),
    ...(entry.mediaAssetId !== undefined &&
      entry.mediaAssetId !== base.mediaAssetId && {
        mediaAssetId: entry.mediaAssetId,
        pictureAvailableAt: null,
        pictureRedraws: 0,
        pictureRemovedAt: null,
      }),
  };
}

function screenWasEdited({
  base,
  changedSentenceIds,
  changedWordIds,
  contentChanged,
  entry,
  screen,
}: {
  base: Screen;
  changedSentenceIds: string[];
  changedWordIds: string[];
  contentChanged: boolean;
  entry: Entry;
  screen: Screen;
}) {
  return (
    contentChanged ||
    Boolean(entry.picture) ||
    (screen.wordId !== null && changedWordIds.includes(screen.wordId)) ||
    (screen.sentenceId !== null && changedSentenceIds.includes(screen.sentenceId)) ||
    screen.mediaAssetId !== base.mediaAssetId ||
    !isDeepStrictEqual(screen.optionPictures, base.optionPictures) ||
    screen.sourceId !== base.sourceId ||
    screen.sourcePage !== base.sourcePage
  );
}

/** An answer that's gone, or no longer shown as a picture, takes its picture along. */
function shownOptionPictures(screen: Screen): Screen["optionPictures"] {
  if (screen.optionPictures.length === 0) {
    return [];
  }

  const shown = new Set(getOptionPictureRequests(screen).map(({ optionId }) => optionId));
  return screen.optionPictures.filter(({ optionId }) => shown.has(optionId));
}

export function buildScreens({
  byCompany,
  lesson,
  list,
  vocabulary,
  allocated,
  problems,
}: {
  byCompany: boolean;
  lesson: ScreenLesson;
  list: ScreenList;
  vocabulary: Vocabulary;
  allocated?: StoredScreens;
  problems: string[];
}) {
  const map = mapIdeas({ byCompany, lesson, list, problems });
  const newItems: StoredScreens["newItems"] = [];
  const used = new Set<string>();

  const changedWordIds = changedRows(lesson.before.words, vocabulary.words);
  const changedSentenceIds = changedRows(lesson.before.sentences, vocabulary.sentences);

  const screens = list.screens.flatMap((entry, position): Screen[] => {
    const path = `screens[${String(position)}]`;

    const original =
      "id" in entry ? lesson.before.screens.find(({ id }) => id === entry.id) : undefined;

    const base = "kind" in entry ? blankScreen({ entry, lesson }) : original;

    if (!base) {
      problems.push(`${path}.id: use an ID from the current lesson version.`);
      return [];
    }

    if ("id" in entry && used.has(entry.id)) {
      problems.push(`${path}.id: keep a screen only once.`);
    }

    used.add(base.id);
    const allocatedScreen = allocated?.after.screens[position];

    const screen = draftScreen({
      base,
      byCompany,
      entry,
      id: allocatedScreen?.id ?? randomUUID(),
      position,
    });

    if ("kind" in entry) {
      prepareAdded({
        allocatedScreen,
        entry,
        lesson,
        newItems,
        path,
        problems,
        screen,
        vocabulary,
      });
    }

    setAttachments({ entry, screen });
    setPictureRequest({ entry, path, problems, screen });
    const item = base.itemId ? lesson.items.get(base.itemId) : undefined;
    const rewritesNumeric = byCompany && letGoOfNumeric({ entry, item, original, screen });

    setContent({
      byCompany,
      entry,
      language: lesson.targetLanguage,
      list,
      map,
      namesSources: byCompany && lesson.page !== null,
      numeric: item?.format === "numeric" && !rewritesNumeric,
      original,
      path,
      problems,
      screen,
      tables: lesson.tables,
      vocabulary,
    });

    updateCheckLink({ allocatedItemId: allocatedScreen?.itemId, item, newItems, screen });

    if (joinsPractice({ byCompany, entry, original, rewritesNumeric })) {
      askInPractice({ allocatedItemId: allocatedScreen?.itemId, newItems, screen });
    }

    screen.sources = redrawTableReads({
      after: screen.content,
      before: base.content,
      citedSourceId: screen.sourceId,
      reads: base.sources,
      tables: lesson.tables,
    });

    const contentChanged = !isDeepStrictEqual(screen.content, base.content);

    screen.optionPictures = shownOptionPictures(screen);

    screen.provenance = screenWasEdited({
      base,
      changedSentenceIds,
      changedWordIds,
      contentChanged,
      entry,
      screen,
    })
      ? null
      : base.provenance;

    screen.content = remapBasis({
      content: screen.content,
      lesson,
      list,
      original: original?.content,
    });

    screen.marks = remapMarks({ base, contentChanged, entry, list, map, path, problems, screen });
    return [screen];
  });

  for (const [index, screen] of screens.entries()) {
    const path = `screens[${String(index)}]`;
    checkBasis({ content: screen.content, index, path: `${path}.content`, problems, screens });
  }

  for (const [index, word] of vocabulary.words.entries()) {
    if (!screens.some(({ wordId }) => wordId === word.id)) {
      problems.push(
        `words[${String(index)}]: add a screen for "${word.word}" or leave it out of words.`,
      );
    }
  }

  for (const [index, sentence] of vocabulary.sentences.entries()) {
    if (!screens.some(({ sentenceId }) => sentenceId === sentence.id)) {
      problems.push(
        `sentences[${String(index)}]: add a screen for "${sentence.sentence}" or leave it out of sentences.`,
      );
    }
  }

  return { newItems, screens, summary: map.summary };
}
