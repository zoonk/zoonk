import { type DrawnDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { listBookWords } from "@zoonk/core/library/drawings/drawing-words";
import { canGoWithout } from "@zoonk/core/library/drawings/what-can-go";
import { type DraftLesson, type DrawnDraft } from "./drawn-draft";

type Screen = DraftLesson["screens"][number];
type Line = Screen[number];

/** A lesson has as many of these as somebody left in it, so another takes the place of one that goes. */
const IN_ORDER = /^(?:cases|first|practice|questions|written)\.\d+/u;

/** As much of a screen as has to be there still for it to be the same one. */
const SAME_PART = 0.5;

/** What a lesson says as somebody changes it, its map last. */
export function toDraftLesson({ map, screens, version }: DrawnDetail): DraftLesson {
  return {
    screens: [...screens.map(({ lines }) => lines), map].map((lines) =>
      lines.map(({ at, text }) => ({ at, text })),
    ),
    version,
  };
}

/** Where one of several is, such as `practice.1`. Empty for what a lesson has one of. */
function toPlace([line]: Screen): string {
  return (line && IN_ORDER.exec(line.at)?.[0]) ?? "";
}

function toKind([line]: Screen): string {
  return line?.at.split(".")[0] ?? "";
}

function countShared(one: Screen, other: Screen): number {
  return one.filter(({ text }) => other.some((line) => line.text === text)).length;
}

function findClosest(screen: Screen, screens: readonly Screen[]): Screen | null {
  const counts = screens.map((other) => countShared(screen, other));
  const most = Math.max(0, ...counts);
  const closest = screens.filter((_, index) => counts[index] === most);
  return most > 0 && closest.length === 1 ? (closest[0] ?? null) : null;
}

/** By what it says. Each has to be the closest to the other, or a screen that's gone would be taken for its neighbor. */
function findSameScreen(screen: Screen, from: DraftLesson, to: DraftLesson): Screen | null {
  const isOfKind = (other: Screen) => toKind(other) === toKind(screen);
  const there = to.screens.filter((other) => isOfKind(other));

  if (toPlace(screen) === "") {
    return there[0] ?? null;
  }

  const found = findClosest(screen, there);

  return found &&
    countShared(screen, found) >= screen.length * SAME_PART &&
    findClosest(
      found,
      from.screens.filter((other) => isOfKind(other)),
    ) === screen
    ? found
    : null;
}

/** By what it says, or where it was when somebody only worded it otherwise. */
function findSameLine(line: Line, screen: Screen, now: Screen): Line | null {
  const before = screen.filter(({ text }) => text === line.text);
  const after = now.filter(({ text }) => text === line.text);

  if (after.length > 0) {
    return (after.length === before.length && after[before.indexOf(line)]) || null;
  }

  const at = `${toPlace(now)}${line.at.slice(toPlace(screen).length)}`;
  const there = now.find((one) => one.at === at);
  return there && !screen.some(({ text }) => text === there.text) ? there : null;
}

/**
 * What somebody changed, on the lesson as it is now. Where a screen is says nothing once the lesson changed, so each
 * change goes to the screen and the line that say what they said then. `lost` is how many have none anymore.
 */
export function moveDraft(
  draft: DrawnDraft,
  detail: DrawnDetail,
): { draft: DrawnDraft; lost: number } {
  const { from } = draft;

  if (!from || from.version === detail.version) {
    return { draft, lost: 0 };
  }

  const to = toDraftLesson(detail);
  const words = new Set(listBookWords(detail.drawing));

  const found = draft.dropped.flatMap((drop) => {
    const screen = from.screens.find((one) => toPlace(one) === drop);
    const now = screen && findSameScreen(screen, from, to);
    return now ? [toPlace(now)] : [];
  });

  // Somebody else took some out too, and a few have to stay.
  const dropped = found.filter((_, index) => canGoWithout(detail.needs, found.slice(0, index + 1)));

  const said = Object.entries(draft.said).flatMap(([at, edit]) => {
    const screen = from.screens.find((one) => one.some((line) => line.at === at));
    const line = screen?.find((one) => one.at === at);
    const now = screen && findSameScreen(screen, from, to);
    const there = line && now && findSameLine(line, screen, now);
    return there ? [{ edit, line: there }] : [];
  });

  const onPicture = Object.entries(draft.onPicture).filter(([now]) => words.has(now));

  const lost =
    draft.dropped.length -
    dropped.length +
    (Object.keys(draft.said).length - said.length) +
    (Object.keys(draft.onPicture).length - onPicture.length);

  return {
    draft: {
      dropped,
      from: to,
      onPicture: Object.fromEntries(onPicture),
      // Somebody else wrote the same, so there's nothing left to change.
      said: Object.fromEntries(
        said.flatMap(({ edit, line }) => (edit.text === line.text ? [] : [[line.at, edit]])),
      ),
    },
    lost,
  };
}
