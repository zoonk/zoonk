import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { type PictureArea } from "../../library/steps/contract/product-screen-schemas";
import { isSameContent, mergeContent } from "../courses/merge-content";
import { mergeOrder } from "../courses/merge-order";
import { type DraftScreen, type LessonDraft, lessonDraftSchema } from "./draft-contract";

/** Words someone else wrote where this person wrote too. */
export type TheirWords = {
  /** Starts with the screen's id, or with the name of what the lesson itself has. */
  path: string[];
  words: string;
};

type Sides<Value> = { mine: Value; theirs: Value; was: Value };

const screenSchema = lessonDraftSchema.shape.screens.element;
const aboutSchema = lessonDraftSchema.omit({ screens: true });

const toMap = (screens: readonly DraftScreen[]) =>
  new Map(screens.map((screen) => [screen.id, screen]));

const pack = (area: PictureArea | null) => area && JSON.stringify(area);
const unpack = (area: unknown): unknown => (typeof area === "string" ? JSON.parse(area) : area);

/** An area is one thing: a corner of mine and a corner of theirs would frame what neither did. */
function toJoined(screen: DraftScreen): JsonObject {
  return screen.type === "picture"
    ? { ...screen, frame: pack(screen.frame), ring: pack(screen.ring) }
    : screen;
}

function fromJoined(content: JsonObject): DraftScreen {
  return screenSchema.parse(
    content.type === "picture"
      ? { ...content, frame: unpack(content.frame), ring: unpack(content.ring) }
      : content,
  );
}

function readWords(value: unknown, path: readonly string[]): string {
  const found = path.reduce<unknown>((part, key) => {
    if (Array.isArray(part)) {
      return part[Number(key)];
    }

    return isJsonObject(part) ? part[key] : undefined;
  }, value);

  return typeof found === "string" ? found : "";
}

function mergeScreen({ mine, theirs, was }: Sides<DraftScreen | undefined>): {
  screens: DraftScreen[];
  theirs: TheirWords[];
} {
  if (!mine || !theirs || !was) {
    return { screens: [mine ?? theirs ?? []].flat(), theirs: [] };
  }

  const { conflicts, content } = mergeContent({
    mine: toJoined(mine),
    theirs: toJoined(theirs),
    was: toJoined(was),
  });

  return {
    screens: [fromJoined(content)],
    theirs: conflicts.map((path) => ({ path: [mine.id, ...path], words: readWords(theirs, path) })),
  };
}

/** The screens the lesson has now, in order. One someone deleted stays if the other wrote in it since. */
function mergePlaces({ mine, theirs, was }: Sides<LessonDraft>): string[] {
  const [my, their, before] = [toMap(mine.screens), toMap(theirs.screens), toMap(was.screens)];

  const { order } = mergeOrder({
    base: [...before.keys()],
    keeps: "mine",
    mine: [...my.keys()],
    theirs: [...their.keys()],
  });

  const written = [...before].flatMap(([id, screen]) => {
    const left = my.get(id) ?? their.get(id);
    return left && !order.includes(id) && !isSameContent(left, screen) ? [id] : [];
  });

  return [...order, ...written];
}

const toAbout = ({ screens: _screens, ...about }: LessonDraft) => about;

/**
 * One draft of what two people wrote over `was`. Where both wrote it says `mine`, the later, and
 * `theirs` has what the other one said there.
 */
export function mergeDraft(sides: Sides<LessonDraft>): {
  draft: LessonDraft;
  theirs: TheirWords[];
} {
  const { mine, theirs, was } = sides;
  const [my, their, before] = [toMap(mine.screens), toMap(theirs.screens), toMap(was.screens)];

  const merged = mergePlaces(sides).map((id) =>
    mergeScreen({ mine: my.get(id), theirs: their.get(id), was: before.get(id) }),
  );

  const about = mergeContent({ mine: toAbout(mine), theirs: toAbout(theirs), was: toAbout(was) });

  return {
    draft: {
      ...aboutSchema.parse(about.content),
      screens: merged.flatMap(({ screens }) => screens),
    },
    theirs: [
      ...about.conflicts.map((path) => ({ path, words: readWords(theirs, path) })),
      ...merged.flatMap((row) => row.theirs),
    ].filter(({ words }) => words !== ""),
  };
}

export function isSameDraft(one: LessonDraft, other: LessonDraft): boolean {
  return isSameContent(one, other);
}
