import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { isSameText } from "./grammar-tip";
import { type LessonScreen } from "./lesson-order";

type Sentence = LanguageLessonContent["sentences"][number];
type Repeat = { inView?: boolean; kind: "build" | "say"; line: Sentence };

type RepeatRules = {
  canBuild: (line: Sentence) => boolean;
  canSay: (line: Sentence) => boolean;
  /** A course's first lesson says a line with the line in view. */
  inView: boolean;
  maxScreens: number;
  /** The lesson's new words a line uses, by index. */
  needs: (line: string) => number[];
};

type LessonParts = {
  /** Each word met and first used. */
  beforeTip: readonly LessonScreen[];
  /** The tip, its practice and the lines left. */
  fromTip: readonly LessonScreen[];
  chat: readonly LessonScreen[];
  ending: readonly LessonScreen[];
};

type RepeatInput = { content: LanguageLessonContent; parts: LessonParts; rules: RepeatRules };

/** A line only comes back once the learner has had time to lose sight of it. */
const SCREENS_AWAY = 3;

const TIMES_MADE = 3;

/** More would only drill, and every order of them is tried. */
const MOST_REPEATS = 4;

function toScreen({ inView = false, kind, line }: Repeat): LessonScreen {
  return kind === "say" ? { inView, kind, line } : { kind, line };
}

function isSameScreen(screen: LessonScreen, repeat: Repeat): boolean {
  return (
    screen.kind === repeat.kind &&
    isSameText(screen.line.sentence, repeat.line.sentence) &&
    (screen.kind !== "say" || screen.inView === repeat.inView)
  );
}

function fillBlank(item?: LanguageLessonContent["practice"][number]): string | null {
  return item ? item.template.replace("[BLANK]", item.answer) : null;
}

/** The line a screen has the learner make: built, answered, completed, reworded, said or written. */
function madeLine(screen: LessonScreen, content: LanguageLessonContent): string | null {
  if ("line" in screen) {
    return screen.kind === "hear" ? null : screen.line.sentence;
  }

  if (screen.kind === "blank") {
    return fillBlank(content.practice[screen.index]);
  }

  if (screen.kind === "rewrite") {
    return content.rewrites?.[screen.index]?.answers[0] ?? null;
  }

  return screen.kind === "write" ? (content.writing?.answers[0] ?? null) : null;
}

function shownLine(screen: LessonScreen, content: LanguageLessonContent): string | null {
  return screen.kind === "hear" ? screen.line.sentence : madeLine(screen, content);
}

/** How many of the times each new word is due the learner makes it. */
function countTimesMade({
  content,
  rules,
  screens,
}: Omit<RepeatInput, "parts"> & { screens: readonly LessonScreen[] }): number {
  const made = screens.flatMap((screen) => {
    const line = madeLine(screen, content);
    return line ? [new Set(rules.needs(line))] : [];
  });

  return content.words
    .map((_, index) => Math.min(TIMES_MADE, made.filter((words) => words.has(index)).length))
    .reduce((sum, times) => sum + times, 0);
}

/** How far each screen is from the last one that showed its line, for the ones that had one. */
function awayFromLast({
  at,
  content,
  screens,
}: {
  at: number;
  content: LanguageLessonContent;
  screens: readonly LessonScreen[];
}): number {
  const screen = screens[at];
  const line = screen ? shownLine(screen, content) : null;

  const last = line
    ? screens.slice(0, at).findLastIndex((earlier) => {
        const shown = shownLine(earlier, content);
        return shown !== null && isSameText(shown, line);
      })
    : -1;

  return last === -1 ? Infinity : at - last;
}

/** A repeat has to come after its line was lost sight of, and so does the next screen with that line. */
function fits({
  content,
  repeats,
  screens,
}: {
  content: LanguageLessonContent;
  repeats: ReadonlySet<LessonScreen>;
  screens: readonly LessonScreen[];
}): boolean {
  const lines = [...repeats].flatMap((repeat) => shownLine(repeat, content) ?? []);

  return screens.every((screen, at) => {
    const isRepeat = repeats.has(screen);
    const line = shownLine(screen, content);
    const comesBack = lines.some((repeated) => line && isSameText(repeated, line));
    const before = screens[at - 1];
    const afterItsKind = before?.kind === screen.kind && (isRepeat || repeats.has(before));

    // Building a line is easier than having said or written it without help.
    const easier =
      isRepeat &&
      screen.kind === "build" &&
      screens
        .slice(0, at)
        .some(
          (earlier) =>
            earlier.kind === "say" &&
            !earlier.inView &&
            isSameText(earlier.line.sentence, line ?? ""),
        );

    return (
      !afterItsKind &&
      !easier &&
      (!comesBack || awayFromLast({ at, content, screens }) >= SCREENS_AWAY)
    );
  });
}

function listRepeats({ parts, rules }: RepeatInput): Repeat[] {
  const screens = [...parts.beforeTip, ...parts.fromTip, ...parts.chat, ...parts.ending];

  // Only a line with a new word earns the screen it takes.
  const lines = uniqueBy(
    screens.flatMap((screen) => ("line" in screen ? [screen.line] : [])),
    ({ sentence }) => sentence,
  ).filter(({ sentence }) => rules.needs(sentence).length > 0);

  return lines
    .flatMap((line): Repeat[] => [
      ...(rules.canBuild(line) ? [{ kind: "build" as const, line }] : []),
      ...(rules.canSay(line) ? [{ inView: rules.inView, kind: "say" as const, line }] : []),
    ])
    .filter((repeat) => !screens.some((screen) => isSameScreen(screen, repeat)));
}

/** Every run of up to `room` repeats, none twice and no two of a kind in a row. */
function listRuns({ repeats, room }: { repeats: readonly Repeat[]; room: number }): Repeat[][] {
  if (room <= 0) {
    return [[]];
  }

  return [
    [],
    ...repeats.flatMap((first) =>
      listRuns({ repeats: repeats.filter((repeat) => repeat !== first), room: room - 1 })
        .filter(([next]) => next?.kind !== first.kind)
        .map((rest) => [first, ...rest]),
    ),
  ];
}

/** Every way to put a run of repeats before the tip, before the chat and after it, in their order. */
function listPlacings({ parts, repeats }: { parts: LessonParts; repeats: LessonScreen[] }) {
  const { beforeTip, chat, ending, fromTip } = parts;
  const places = Array.from({ length: repeats.length + 1 }, (_, place) => place);

  return places.flatMap((tip) =>
    places
      .filter((beforeChat) => beforeChat >= tip && (chat.length > 0 || beforeChat === tip))
      .map((beforeChat) => ({
        repeats: new Set(repeats),
        screens: [
          ...beforeTip,
          ...repeats.slice(0, tip),
          ...fromTip,
          ...repeats.slice(tip, beforeChat),
          ...chat,
          ...repeats.slice(beforeChat),
          ...ending,
        ],
      })),
  );
}

/**
 * Asks for lines again, in a form they haven't had yet, until the learner has made every new word
 * three times and the line that closes the lesson has been out of sight for a while. They go around
 * the lesson's tip and its chat, where nothing they need is still to be met, and the shortest lesson
 * that does it wins.
 */
export function withRepeats(input: RepeatInput): LessonScreen[] {
  const { content, parts, rules } = input;
  const { beforeTip, chat, ending, fromTip } = parts;
  const asWritten = [...beforeTip, ...fromTip, ...chat, ...ending];
  const room = Math.min(rules.maxScreens - asWritten.length, MOST_REPEATS);

  const scored = listRuns({ repeats: listRepeats(input), room })
    .flatMap((run) =>
      listPlacings({ parts, repeats: run.map((repeat) => toScreen(repeat)) }).filter((placed) =>
        fits({ content, ...placed }),
      ),
    )
    .map(({ screens }) => {
      const rested =
        awayFromLast({ at: screens.length - 1, content, screens }) >= SCREENS_AWAY ? 1 : 0;

      return { screens, value: countTimesMade({ content, rules, screens }) + rested };
    });

  const best = Math.max(...scored.map(({ value }) => value));

  return (
    scored
      .filter(({ value }) => value === best)
      .toSorted((one, other) => one.screens.length - other.screens.length)[0]?.screens ?? asWritten
  );
}
