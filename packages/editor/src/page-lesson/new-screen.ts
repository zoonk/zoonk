import {
  type CodeBlock,
  type DraftScreen,
  type ScreenOf,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";

const newId = () => crypto.randomUUID();

const newRowId = newId;

export function newPicture(pictureId: string | null = null): ScreenOf<"picture"> {
  return {
    alt: "",
    frame: null,
    id: newId(),
    link: null,
    pictureId,
    place: null,
    ring: null,
    text: "",
    type: "picture",
  };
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

export const newFile = (): CodeBlock => ({
  code: "",
  id: newRowId(),
  language: "",
  marked: [],
  name: "",
  type: "file",
});

export const newTerminal = (): CodeBlock => ({
  commands: "",
  id: newRowId(),
  output: "",
  type: "terminal",
});

export const newRow = (cells: string[]) => ({ cells, id: newRowId() });

export const newTable = (): CodeBlock => ({
  header: ["", ""],
  id: newRowId(),
  rows: [newRow(["", ""])],
  type: "table",
});

export const newFix = () => ({ fix: "", id: newRowId(), says: "" });

export const newGroup = () => ({ id: newRowId(), name: "" });
export const newCase = (groupId: string) => ({ groupId, id: newRowId(), text: "", why: "" });

function newSort(): Pick<ScreenOf<"sort">, "cases" | "groups"> {
  const groups = [newGroup(), newGroup()];
  return { cases: groups.flatMap(({ id }) => [newCase(id), newCase(id)]), groups };
}

const newCode = (block: CodeBlock): ScreenOf<"code"> => ({
  blocks: [block],
  fixes: [],
  id: newId(),
  link: null,
  text: "",
  type: "code",
  why: "",
});

/**
 * A screen of code starts with a file, a terminal or a table, and can hold more of each. One of words
 * alone comes only from a draft: a person shows something.
 */
export type AddedKind = Exclude<DraftScreen["type"], "picture" | "words"> | "table" | "terminal";

export function newScreen(type: AddedKind): DraftScreen {
  const id = newId();
  const guess = { id, question: "", reveal: "" };

  switch (type) {
    case "bars":
      return { bars: [newBar(), newBar()], id, source: "", text: "", type };
    case "code":
      return newCode(newFile());
    case "table":
      return newCode(newTable());
    case "terminal":
      return newCode(newTerminal());
    case "compare":
      return { id, others: [newOtherWay()], ours: newWay(), text: "", type };
    case "sort":
      return { ...guess, ...newSort(), type };
    case "try":
      return { ...guess, options: [newGuess(true), newGuess(), newGuess()], type };
    case "which":
      return { ...guess, options: [newPictureGuess(true), newPictureGuess()], type };
    default:
      return type satisfies never;
  }
}

const GUESSES: ReadonlySet<string> = new Set(["try", "which"]);
const ASKS: ReadonlySet<string> = new Set([...GUESSES, "sort"]);

const ADDABLE: readonly AddedKind[] = [
  "code",
  "terminal",
  "table",
  "try",
  "which",
  "sort",
  "compare",
  "bars",
];

/** A lesson asks two guesses at most, or sorts once. */
export function listAddable(screens: readonly DraftScreen[]): readonly AddedKind[] {
  const guesses = screens.filter(({ type }) => GUESSES.has(type)).length;
  const asks = screens.filter(({ type }) => ASKS.has(type)).length;
  const isFull = asks > guesses || guesses >= PAGE_LESSON_LIMITS.guesses;

  return ADDABLE.filter((kind) => {
    if (kind === "sort") {
      return asks === 0;
    }

    return !isFull || !GUESSES.has(kind);
  });
}

/** Puts new screens after the one on show. */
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
  const index = after === null ? -1 : screens.findIndex(({ id }) => id === after);
  return screens.toSpliced(index === -1 ? screens.length : index + 1, 0, ...added);
}
