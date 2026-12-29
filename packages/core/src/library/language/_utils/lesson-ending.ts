import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type LanguageLessonStageRules } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { isSameText } from "./grammar-tip";
import { type LessonScreen } from "./lesson-order";

type Sentence = LanguageLessonContent["sentences"][number];

type EndingInput = {
  canSay: (line: Sentence) => boolean;
  content: LanguageLessonContent;
  inView: boolean;
  /** The lesson's new words a line uses, by index. */
  needs: (line: string) => number[];
  rules: Pick<LanguageLessonStageRules, "scene" | "stage" | "usesTiles" | "writes">;
  screens: readonly LessonScreen[];
};

/** What the lesson ends on, the learner hasn't seen for this many screens. */
const SCREENS_BETWEEN = 3;

/** The lines short enough to say, by where the learner last saw each one whole. */
function listSayable({ canSay, screens }: Pick<EndingInput, "canSay" | "screens">) {
  const lines = screens.flatMap((screen, at) =>
    "line" in screen ? [{ at, line: screen.line, said: screen.kind === "say" }] : [],
  );

  return [...lines.filter(({ said }) => !said), ...lines.filter(({ said }) => said)]
    .toReversed()
    .filter(
      ({ line }, index, all) =>
        all.findIndex((other) => isSameText(other.line.sentence, line.sentence)) === index,
    )
    .filter(({ line }) => canSay(line));
}

/** A line said from memory: the one that has the most of `words`, or the one the writer chose. */
function pickToSay({
  at,
  closes = false,
  input,
  leaveOut,
  wanted,
  words,
}: {
  at: number;
  /** Kept however recently the learner saw it: `withRepeats` gives the last line its rest. */
  closes?: boolean;
  input: EndingInput;
  leaveOut: readonly string[];
  wanted?: string;
  words: readonly number[];
}): Sentence | undefined {
  const pool = listSayable(input).filter(
    ({ line }) => !leaveOut.some((text) => isSameText(text, line.sentence)),
  );

  const rested = pool.filter((entry) => at - entry.at > SCREENS_BETWEEN);

  const kept = (closes ? pool : rested).find(
    ({ line }) => wanted && isSameText(line.sentence, wanted),
  );

  const has = ({ line }: { line: Sentence }) =>
    input.needs(line.sentence).filter((word) => words.includes(word)).length;

  return (
    kept ??
    rested.toSorted((one, other) => has(other) - has(one))[0] ??
    pool.toSorted((one, other) => one.at - other.at)[0]
  )?.line;
}

/** A line with the words the lesson's last two screens leave out. */
function pickWhatsLeft({ ends, input }: { ends: string[]; input: EndingInput }) {
  const { content, needs, screens } = input;
  const covered = new Set(ends.flatMap((line) => needs(line)));

  return pickToSay({
    at: screens.length,
    input,
    leaveOut: ends,
    wanted: content.keyLines?.[0]?.line,
    words: content.words.flatMap((_, index) => (covered.has(index) ? [] : [index])),
  });
}

/** The lesson ends without help: a line said, one written, and the most useful one said. */
export function listEnding(input: EndingInput): LessonScreen[] {
  const { content, inView, rules, screens } = input;
  const { scene, stage, usesTiles, writes } = rules;
  const written = writes ? content.writing?.answers[0] : undefined;
  const saysTwice = written !== undefined && usesTiles && (scene || stage !== "first");

  const last = pickToSay({
    at: screens.length + (written ? 1 : 0) + (saysTwice ? 1 : 0),
    closes: true,
    input,
    leaveOut: written ? [written] : [],
    wanted: content.keyLine ?? content.keyLines?.at(-1)?.line,
    words: content.words.map((_, index) => index),
  });

  const first = saysTwice
    ? pickWhatsLeft({ ends: [last?.sentence ?? "", written], input })
    : undefined;

  return [
    ...(first ? [{ inView: false, kind: "say" as const, line: first }] : []),
    ...(written ? [{ kind: "write" as const }] : []),
    ...(last ? [{ inView, kind: "say" as const, line: last }] : []),
  ];
}
