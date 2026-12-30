import {
  type DraftScreen,
  type LessonKind,
  type ScreenOf,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";

const newId = () => crypto.randomUUID();

const newRowId = newId;

export function newPicture(pictureId: string | null = null): ScreenOf<"picture"> {
  return { alt: "", frame: null, id: newId(), pictureId, ring: null, text: "", type: "picture" };
}

const newWay = () => ({ goodFor: "", name: "", stopsAt: "" });

export const newOtherWay = () => ({ ...newWay(), id: newRowId() });
export const newBar = () => ({ id: newRowId(), name: "", value: "" });
export const newGuess = (isCorrect = false) => ({ id: newRowId(), isCorrect, text: "" });

const newPictureGuess = (isCorrect = false) => ({
  ...newGuess(isCorrect),
  alt: "",
  pictureId: null,
});

export type AddedKind = Exclude<DraftScreen["type"], "picture">;

export function newScreen(type: AddedKind): DraftScreen {
  const id = newId();
  const guess = { id, question: "", reveal: "" };

  switch (type) {
    case "bars":
      return { bars: [newBar(), newBar()], id, source: "", text: "", type };
    case "compare":
      return { id, others: [newOtherWay()], ours: newWay(), text: "", type };
    case "try":
      return { ...guess, options: [newGuess(true), newGuess(), newGuess()], type };
    case "which":
      return { ...guess, options: [newPictureGuess(true), newPictureGuess()], type };
    default:
      return type satisfies never;
  }
}

/** What a lesson of this kind can have besides pictures, as things stand. */
export function listAddable({
  kind,
  screens,
}: {
  kind: LessonKind;
  screens: readonly DraftScreen[];
}): AddedKind[] {
  if (kind === "howTo") {
    return ["which"];
  }

  const hasTry = screens.some(({ type }) => type === "try");
  return hasTry ? ["bars", "compare"] : ["try", "bars", "compare"];
}

/** Puts new screens after the one on show. An opening question is always first. */
export function placeScreens({
  added,
  after,
  screens,
}: {
  added: readonly DraftScreen[];
  /** Null puts them last. */
  after: string | null;
  screens: readonly DraftScreen[];
}): DraftScreen[] {
  if (added.some(({ type }) => type === "try")) {
    return [...added, ...screens];
  }

  const index = after === null ? -1 : screens.findIndex(({ id }) => id === after);
  return screens.toSpliced(index === -1 ? screens.length : index + 1, 0, ...added);
}
