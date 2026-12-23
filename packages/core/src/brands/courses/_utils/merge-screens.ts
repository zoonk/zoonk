import { isDeepStrictEqual } from "node:util";
import { type Item, type Step } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { getScreenReadingTexts, holdsQuote } from "../../../library/steps/question-bases";
import { type SentDraft } from "../lesson-draft-contract";
import { mergeContent } from "../merge-content";
import { mergeOrder } from "../merge-order";
import { type SeenAnswer, isAsSeen } from "../seen-screen";
import { type ScreenBeside, fitBeside, isBesideSame, mergeBeside } from "./screen-beside";

export type CurrentScreen = Pick<Step, "id" | "kind" | "mediaAssetId" | "position"> & {
  /** What the company wrote for people to get back on it. */
  answers: SeenAnswer[];
  beside: ScreenBeside;
  content: JsonObject;
  item: Pick<Item, "format"> | null;
};

type Sent = SentDraft["screens"]["list"][number];
type Edit = NonNullable<Extract<Sent, { id: string }>["edit"]>;

/** A screen as it goes live. `current` is null for one they added. */
export type NextScreen = {
  /** What people get back on one they added. */
  answers?: Extract<Sent, { kind: string }>["answers"];
  beside: ScreenBeside;
  content: JsonObject;
  current: CurrentScreen | null;
  draw?: { alt: string; prompt: string };
  /** The id an added one gets, as the person's device named it. */
  key?: string;
  kind: CurrentScreen["kind"];
  pictureId: string | null;
};

type MergedScreens = {
  /** Whether screens come, go or move. */
  isNewList: boolean;
  /**
   * What someone else changed too, left as they have it: the screens this person edited or deleted,
   * by the ids they sent, and `order`.
   */
  kept: string[];
  screens: NextScreen[];
};

function toNext(current: CurrentScreen): NextScreen {
  const { beside, content, kind, mediaAssetId } = current;
  return { beside, content, current, kind, pictureId: mediaAssetId };
}

/** Null when someone else changed the same line, picture or mark since they saw it. */
function applyEdit(current: CurrentScreen, edit: Edit): NextScreen | null {
  const { conflicts, content } = mergeContent({
    mine: edit.content,
    theirs: current.content,
    was: edit.was.content,
  });

  const beside = mergeBeside({
    next: isBesideSame(edit.beside, edit.was.beside)
      ? edit.beside
      : fitBeside({ beside: edit.beside, content, kind: current.kind }),
    theirs: current.beside,
    was: edit.was.beside,
  });

  const changesPicture = edit.draw !== undefined || edit.pictureId !== edit.was.pictureId;
  const isPictureNew = current.mediaAssetId !== edit.was.pictureId;

  if (!beside || conflicts.length > 0 || (changesPicture && isPictureNew)) {
    return null;
  }

  return {
    beside,
    content,
    current,
    draw: edit.draw,
    kind: current.kind,
    pictureId: changesPicture ? edit.pictureId : current.mediaAssetId,
  };
}

/**
 * Puts what someone wrote over a lesson on what it says now. `findId` answers what a screen they saw
 * is called now, or null once it's gone.
 */
export function mergeScreens({
  current,
  findId,
  sent: { deleted, list, seen },
}: {
  current: readonly CurrentScreen[];
  findId: (id: string) => string | null;
  sent: SentDraft["screens"];
}): MergedScreens {
  const byId = new Map(current.map((screen) => [screen.id, screen]));
  const toName = (id: string) => findId(id) ?? id;

  // One they deleted that someone else changed since stays, as if it had come meanwhile.
  const changed = deleted.flatMap(({ id, was }) => {
    const screen = byId.get(toName(id));
    return screen && !isAsSeen({ ...screen, pictureId: screen.mediaAssetId }, was) ? [id] : [];
  });

  const stays = new Set(changed.map((id) => toName(id)));

  const sent = new Map(
    list.map((entry) => ["kind" in entry ? entry.key : toName(entry.id), entry] as const),
  );

  const { isConflict, order } = mergeOrder({
    base: seen.map((id) => toName(id)).filter((id) => !stays.has(id)),
    keeps: "theirs",
    mine: [...sent.keys()],
    theirs: current.map(({ id }) => id),
  });

  const kept = [...changed, ...(isConflict ? ["order"] : [])];

  const screens = order.flatMap((name): NextScreen[] => {
    const entry = sent.get(name);
    const screen = byId.get(name);

    if (entry && "kind" in entry) {
      return [{ ...entry, current: null }];
    }

    const edited = screen && entry?.edit ? applyEdit(screen, entry.edit) : null;
    return screen ? [edited ?? toNext(screen)] : [];
  });

  const refused = list.filter((entry) => {
    const screen = "id" in entry && entry.edit ? byId.get(toName(entry.id)) : null;
    return "id" in entry && entry.edit && !(screen && applyEdit(screen, entry.edit));
  });

  return {
    isNewList: !isDeepStrictEqual(
      screens.map((next) => next.current?.id ?? null),
      current.map(({ id }) => id),
    ),
    kept: [...kept, ...refused.flatMap((entry) => ("id" in entry ? [entry.id] : []))],
    screens,
  };
}

/**
 * A question brings back the sentence of an earlier screen after a wrong answer. Once no earlier
 * screen says that sentence, the question goes on without it.
 */
export function withoutLostQuotes({
  current,
  screens,
}: {
  current: readonly CurrentScreen[];
  screens: readonly NextScreen[];
}): NextScreen[] {
  return screens.map((screen, index) => {
    const { basis } = screen.content;

    if (!isJsonObject(basis) || typeof basis.quote !== "string") {
      return screen;
    }

    const { quote } = basis;
    const quoted = current.find(({ position }) => position === basis.position);

    const says = screens
      .slice(0, index)
      .some(
        (earlier) =>
          earlier.current !== null &&
          earlier.current.id === quoted?.id &&
          holdsQuote({ quote, texts: getScreenReadingTexts(earlier) ?? [] }),
      );

    return screen.current && says
      ? screen
      : { ...screen, content: { ...screen.content, basis: null } };
  });
}
