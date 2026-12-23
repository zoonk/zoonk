import { type Item, type Step } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { getScreenReadingTexts, holdsQuote } from "../../../library/steps/question-bases";
import { type SentDraft } from "../lesson-draft-contract";
import { isSameContent, mergeContent } from "../merge-content";
import { type ScreenBeside, fitBeside, isBesideSame, mergeBeside } from "./screen-beside";

export type CurrentScreen = Pick<Step, "id" | "kind" | "mediaAssetId" | "position"> & {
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
  kind: CurrentScreen["kind"];
  pictureId: string | null;
};

type MergedScreens =
  /** Someone else added, deleted or moved screens, and so did they. */
  | { status: "listChanged" }
  | {
      /** Whether screens come, go or move. */
      isNewList: boolean;
      /** Ids of the screens someone else changed the same thing on, left as they are. */
      kept: string[];
      screens: NextScreen[];
      status: "merged";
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

function isSameList(left: readonly (string | null)[], right: readonly (string | null)[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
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
  const find = (id: string) => byId.get(findId(id) ?? "");

  const isNewList = !isSameList(
    list.map((entry) => ("id" in entry ? entry.id : null)),
    seen,
  );

  const theirsIsNew = !isSameList(
    seen.map((id) => findId(id)),
    current.map((screen) => screen.id),
  );

  const isDeletedNew = deleted.some(({ id, was }) => {
    const screen = find(id);
    return screen && !isSameContent(screen.content, was);
  });

  if (isNewList && (theirsIsNew || isDeletedNew)) {
    return { status: "listChanged" };
  }

  const kept: string[] = [];

  const place = (entry: Sent): NextScreen[] => {
    if ("kind" in entry) {
      const { answers, beside, content, draw, kind, pictureId } = entry;
      return [{ answers, beside, content, current: null, draw, kind, pictureId }];
    }

    const screen = find(entry.id);
    const edited = screen && entry.edit ? applyEdit(screen, entry.edit) : null;

    if (entry.edit && !edited) {
      kept.push(entry.id);
    }

    return screen ? [edited ?? toNext(screen)] : [];
  };

  const placed = list.flatMap((entry) => place(entry));

  if (isNewList) {
    return { isNewList, kept, screens: placed, status: "merged" };
  }

  // Theirs may be another list by now, which this person's edits don't touch.
  const edited = new Map(placed.map((next) => [next.current?.id, next]));

  return {
    isNewList,
    kept,
    screens: current.map((screen) => edited.get(screen.id) ?? toNext(screen)),
    status: "merged",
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
