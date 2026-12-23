import { isDeepStrictEqual } from "node:util";
import { type Step } from "@zoonk/db";
import { readSavedStepMarks } from "../../../library/marks/step-marks";
import { type SentDraft } from "../lesson-draft-contract";
import { fitHighlight, readHighlightedText } from "../screen-highlight";
import { type NextScreen } from "./merge-screens";

type Sent = SentDraft["screens"]["list"][number];
export type ScreenBeside = Extract<Sent, { kind: string }>["beside"];

/** What a screen shows beside its words: a frame, an underline, an icon and where it comes from. */
export function readBeside({
  marks,
  sourceId,
  sourcePage,
}: Pick<Step, "marks" | "sourceId" | "sourcePage">): ScreenBeside {
  const saved = readSavedStepMarks(marks);

  return {
    example: saved?.example ?? null,
    hasIcon: Boolean(saved?.iconId),
    source: sourceId === null ? null : { id: sourceId, page: sourcePage },
    underline: saved?.underline ?? null,
  };
}

const NOTHING_BESIDE: ScreenBeside = {
  example: null,
  hasIcon: false,
  source: null,
  underline: null,
};

type Side<Field extends keyof ScreenBeside> = Record<
  "next" | "theirs" | "was",
  ScreenBeside[Field]
>;

export function isBesideSame(left: ScreenBeside, right: ScreenBeside): boolean {
  return isDeepStrictEqual(left, right);
}

/** Whose it is, or null when both people changed it. */
function mergeOne<Field extends keyof ScreenBeside>({ next, theirs, was }: Side<Field>) {
  if (isDeepStrictEqual(next, was) || isDeepStrictEqual(next, theirs)) {
    return { value: theirs };
  }

  return isDeepStrictEqual(theirs, was) ? { value: next } : null;
}

/** Null when someone else changed the same thing since. */
export function mergeBeside({
  next,
  theirs,
  was,
}: Record<"next" | "theirs" | "was", ScreenBeside>): ScreenBeside | null {
  const sideOf = <Field extends keyof ScreenBeside>(field: Field) =>
    mergeOne<Field>({ next: next[field], theirs: theirs[field], was: was[field] });

  const example = sideOf("example");
  const hasIcon = sideOf("hasIcon");
  const source = sideOf("source");
  const underline = sideOf("underline");

  return (
    example &&
    hasIcon &&
    source &&
    underline && {
      example: example.value,
      hasIcon: hasIcon.value,
      source: source.value,
      underline: underline.value,
    }
  );
}

/** A frame or an underline is on words the screen says, whatever was sent. */
export function fitBeside({
  beside,
  content,
  kind,
}: Pick<NextScreen, "beside" | "content" | "kind">): ScreenBeside {
  const { example, underline } = fitHighlight({
    ...beside,
    text: readHighlightedText(kind, content),
  });

  return { ...beside, example, underline };
}

/** The part of a screen's change that says what it now shows beside its words. */
export function toBesideEntry({ beside, content, current, kind }: NextScreen) {
  const was = current?.beside ?? NOTHING_BESIDE;
  const { example, source, underline } = fitBeside({ beside, content, kind });

  return {
    ...((example !== was.example || underline !== was.underline) && {
      highlight: { example, underline },
    }),
    ...(was.hasIcon && !beside.hasIcon && { icon: null }),
    ...(!isDeepStrictEqual(source, was.source) && {
      citation: source && { page: source.page, sourceId: source.id },
    }),
  };
}
