import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { getLessonScreenSkillId } from "../../../library/lessons/_utils/lesson-screen-skill";
import { findQuestionMatch } from "../../../library/lessons/_utils/screen-question-item";
import { toCheckQuestion } from "../../../library/steps/_utils/check-question";
import { STEP_CONTRACT_VERSION } from "../../../library/steps/contract/step-contract";
import { type ContentFixEffect } from "../../contract";
import { redrawTableReads } from "../screen-content";
import { fillAddedContent, prepareAdded } from "./added";
import { checkBasis, remapBasis } from "./basis";
import { setContent } from "./content";
import { mapIdeas, remapMarks } from "./ideas";
import { setPictureRequest } from "./pictures";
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
  entry,
  id,
  position,
}: {
  base: Screen;
  entry: Entry;
  id: string;
  position: number;
}): Screen {
  return {
    ...base,
    content:
      "kind" in entry
        ? fillAddedContent({ content: entry.content ?? {}, kind: entry.kind })
        : (entry.content ?? base.content),
    id,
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
    screen.sourceId !== base.sourceId ||
    screen.sourcePage !== base.sourcePage
  );
}

function updateCheckLink({
  allocatedItemId,
  item,
  newItems,
  screen,
}: {
  allocatedItemId?: string | null;
  item: ReturnType<ScreenLesson["items"]["get"]>;
  newItems: StoredScreens["newItems"];
  screen: Screen;
}) {
  if (screen.kind !== "check" || item?.format !== "multipleChoice") {
    return;
  }

  const question =
    !screen.mediaAssetId && screen.optionPictures.length === 0
      ? toCheckQuestion(screen.content)
      : null;

  if (!question || !screen.skillId) {
    screen.itemId = null;
    return;
  }

  if (findQuestionMatch({ items: [item], question, skillId: screen.skillId })) {
    return;
  }

  if (item.retiredAt) {
    screen.itemId = null;
    return;
  }

  const id = allocatedItemId ?? randomUUID();
  screen.itemId = id;
  newItems.push({ id, question, skillId: screen.skillId });
}

/** A check that can be asked on its own joins the questions practice and review pick from. */
function askInPractice({
  allocatedItemId,
  newItems,
  screen,
}: {
  allocatedItemId?: string | null;
  newItems: StoredScreens["newItems"];
  screen: Screen;
}) {
  const question =
    screen.kind === "check" && !screen.itemId ? toCheckQuestion(screen.content) : null;

  if (question && screen.skillId) {
    screen.itemId = allocatedItemId ?? randomUUID();
    newItems.push({ id: screen.itemId, question, skillId: screen.skillId });
  }
}

export function buildScreens({
  asksInPractice,
  lesson,
  list,
  vocabulary,
  allocated,
  problems,
}: {
  /** Whether a new check that doesn't say `standsAlone` is one practice may ask. */
  asksInPractice: boolean;
  lesson: ScreenLesson;
  list: ScreenList;
  vocabulary: Vocabulary;
  allocated?: StoredScreens;
  problems: string[];
}) {
  const map = mapIdeas({ lesson, list, problems });
  const effects: ContentFixEffect[] = [];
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

    const screen = draftScreen({ base, entry, id: allocatedScreen?.id ?? randomUUID(), position });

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

    setPictureRequest({ entry, path, problems, screen });
    const item = base.itemId ? lesson.items.get(base.itemId) : undefined;

    setContent({
      entry,
      language: lesson.targetLanguage,
      list,
      map,
      numeric: item?.format === "numeric",
      original,
      path,
      problems,
      screen,
      tables: lesson.tables,
      vocabulary,
    });

    updateCheckLink({ allocatedItemId: allocatedScreen?.itemId, item, newItems, screen });

    if ("kind" in entry && (entry.standsAlone ?? asksInPractice)) {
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

  return { effects, newItems, screens, summary: map.summary };
}
