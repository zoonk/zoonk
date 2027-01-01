import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { isSameContent, mergeContent } from "../courses/merge-content";
import { mergeOrder } from "../courses/merge-order";
import { type DraftScreen, type LessonDraft, lessonDraftSchema } from "./draft-contract";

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

type PictureScreen = Extract<DraftScreen, { type: "picture" }>;
type Area = "frame" | "ring";

const isPicture = (screen: DraftScreen): screen is PictureScreen => screen.type === "picture";

const packArea = (screen: PictureScreen, area: Area) =>
  JSON.stringify([screen.pictureId, screen[area]]);

/**
 * An area is one thing: a corner of mine and a corner of theirs would frame what neither did. It's
 * also of one picture, so the same corners on another one are another area.
 */
function toJoined(screen: DraftScreen): JsonObject {
  return isPicture(screen)
    ? { ...screen, frame: packArea(screen, "frame"), ring: packArea(screen, "ring") }
    : screen;
}

/** The picture that stays keeps its own areas, never one drawn on the picture that's gone. */
function fromJoined(content: JsonObject, sides: readonly DraftScreen[]): DraftScreen {
  const shown = sides
    .filter((side) => isPicture(side))
    .filter(({ pictureId }) => pictureId === content.pictureId);

  const readArea = (area: Area) =>
    (shown.find((side) => packArea(side, area) === content[area]) ?? shown[0])?.[area] ?? null;

  return screenSchema.parse(
    shown.length > 0 ? { ...content, frame: readArea("frame"), ring: readArea("ring") } : content,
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
    screens: [fromJoined(content, [mine, theirs])],
    theirs: conflicts.map((path) => ({ path: [mine.id, ...path], words: readWords(theirs, path) })),
  };
}

/** The screens the lesson has now, in order. One someone deleted stays if the other wrote in it since. */
function mergePlaces({ mine, theirs, was }: Sides<LessonDraft>) {
  const [my, their, before] = [toMap(mine.screens), toMap(theirs.screens), toMap(was.screens)];

  const { isConflict, order } = mergeOrder({
    base: [...before.keys()],
    keeps: "mine",
    mine: [...my.keys()],
    theirs: [...their.keys()],
  });

  const written = [...before].flatMap(([id, screen]) => {
    const left = my.get(id) ?? their.get(id);
    return left && !order.includes(id) && !isSameContent(left, screen) ? [id] : [];
  });

  return { ids: [...order, ...written], isConflict };
}

const toAbout = ({ screens: _screens, ...about }: LessonDraft) => about;

/**
 * One draft of what two people wrote over `was`. Where both wrote it says `mine`, the later, and
 * `theirs` has what the other one said there. `isContested` also counts what has no words to show,
 * such as a crop.
 */
export function mergeDraft(sides: Sides<LessonDraft>): {
  draft: LessonDraft;
  isContested: boolean;
  theirs: TheirWords[];
} {
  const { mine, theirs, was } = sides;
  const [my, their, before] = [toMap(mine.screens), toMap(theirs.screens), toMap(was.screens)];
  const { ids, isConflict } = mergePlaces(sides);

  const merged = ids.map((id) =>
    mergeScreen({ mine: my.get(id), theirs: their.get(id), was: before.get(id) }),
  );

  const about = mergeContent({ mine: toAbout(mine), theirs: toAbout(theirs), was: toAbout(was) });

  const said = [
    ...about.conflicts.map((path) => ({ path, words: readWords(theirs, path) })),
    ...merged.flatMap((row) => row.theirs),
  ];

  return {
    draft: {
      ...aboutSchema.parse(about.content),
      screens: merged.flatMap(({ screens }) => screens),
    },
    isContested: isConflict || said.length > 0,
    theirs: said.filter(({ words }) => words !== ""),
  };
}

export function isSameDraft(one: LessonDraft, other: LessonDraft): boolean {
  return isSameContent(one, other);
}
