import { isDeepStrictEqual } from "node:util";
import { type SentDraft } from "../lesson-draft-contract";
import { type EditedLesson } from "./edited-lesson";

type Sent = SentDraft["screens"]["list"][number];
type SentAnswer = SentDraft["answers"][number];

/**
 * A press whose answer got lost can have added a screen already. Sent again, it's an edit of that
 * one, by what it said when it was added.
 */
function toEditOfAdded(entry: Extract<Sent, { kind: string }>, lesson: EditedLesson) {
  const { answers, beside, content, draw, key, pictureId } = entry;
  const live = lesson.screens.find(({ id }) => id === lesson.findId(key));
  const added = lesson.added.get(key);

  if (!live || !added) {
    return null;
  }

  const { citation, highlight } = added;
  const isDrawnAlready = draw !== undefined && isDeepStrictEqual(draw, added.picture);
  const first = added.picture ? live.mediaAssetId : (added.mediaAssetId ?? null);

  const said = new Map(
    (added.answers ?? []).map(({ asked, text }) => [JSON.stringify(asked), text]),
  );

  return {
    answers: answers.map(({ asked, text }): SentAnswer => ({
      asked,
      placeId: key,
      text,
      was: said.get(JSON.stringify(asked)) ?? null,
    })),
    screen: {
      edit: {
        beside,
        content,
        ...(!isDrawnAlready && { draw }),
        pictureId: isDrawnAlready ? first : pictureId,
        was: {
          beside: {
            example: highlight?.example ?? null,
            hasIcon: false,
            source: citation ? { id: citation.sourceId, page: citation.page } : null,
            underline: highlight?.underline ?? null,
          },
          content: added.content ?? {},
          pictureId: first,
        },
      },
      id: key,
    },
  };
}

/** What someone sent, with each screen an earlier press of theirs added told as the one that's there. */
export function readSentAgain(draft: SentDraft, lesson: EditedLesson): SentDraft {
  const read = draft.screens.list.map((entry) => {
    const edit = "kind" in entry ? toEditOfAdded(entry, lesson) : null;
    return edit ?? { answers: [], screen: entry };
  });

  return {
    ...draft,
    answers: [...draft.answers, ...read.flatMap(({ answers }) => answers)],
    screens: { ...draft.screens, list: read.map(({ screen }) => screen) },
  };
}
