import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  type LanguageLessonPlace,
  readStageRules,
} from "@zoonk/ai/tasks/language/language-lesson-stage";
import { isSameLanguage } from "@zoonk/utils/languages";
import { segmentLearnerWords, segmentWords } from "@zoonk/utils/string";
import { isSameText } from "./grammar-tip";
import { countBeginnerTiles } from "./tile-romanizations";
import { usesWord } from "./word-uses";

type Sentence = LanguageLessonContent["sentences"][number];

export type ChatName = "answer" | "conversation" | "secondConversation";

/** One screen of a lesson, by what the learner does on it. */
export type LessonScreen =
  | { kind: "blank" | "moment" | "rewrite"; index: number }
  | { kind: "build" | "hear"; line: Sentence }
  | { kind: "card"; index: number }
  | { chat: ChatName; kind: "reply"; line: Sentence; turn: number }
  | { inView: boolean; kind: "say"; line: Sentence }
  | { kind: "text" | "tip" | "write" };

/** The chats a lesson can show, each reply with the line it sends. */
type LessonChats = Partial<Record<ChatName, readonly Sentence[]>>;

type OrderInput = {
  chats: LessonChats;
  content: LanguageLessonContent;
  place: LanguageLessonPlace;
};

/** A line only comes back once the learner has had time to lose sight of it. */
const SCREENS_BETWEEN = 3;

/** What a learner does first with each word they meet, taking turns. */
const FIRST_USES = ["build", "hear", "answer"] as const;

type FirstUse = (typeof FIRST_USES)[number];

function countTiles(line: string): number {
  return segmentWords(line).length;
}

function canHear(line: Sentence): boolean {
  return segmentLearnerWords(line.translation).length > 1;
}

class LessonOrder {
  readonly screens: LessonScreen[] = [];
  private readonly input: OrderInput;
  private readonly rules: ReturnType<typeof readStageRules>;
  private readonly unused: Sentence[];
  private readonly met = new Set<number>();
  private answered = false;
  private lastUse: "build" | "hear" | null = null;

  constructor(input: OrderInput) {
    this.input = input;
    this.rules = readStageRules(input.place);
    this.unused = [...input.content.sentences];
  }

  private get last(): LessonScreen["kind"] | undefined {
    return this.screens.at(-1)?.kind;
  }

  private needs(line: string): number[] {
    const { names, words } = this.input.content;
    return words.flatMap(({ word }, index) => (usesWord({ line, names, word }) ? [index] : []));
  }

  private meet(index: number): void {
    if (!this.met.has(index)) {
      this.met.add(index);
      this.screens.push({ index, kind: "card" });
    }
  }

  private chat(chat: ChatName): void {
    this.input.chats[chat]?.forEach((line, turn) => {
      this.screens.push({ chat, kind: "reply", line, turn });
    });
  }

  private canBuild(line: Sentence): boolean {
    const count = this.rules.picksWrongOptions ? countBeginnerTiles : countTiles;
    const tiles = count(line.sentence);
    return !isSameLanguage(this.input.place) && tiles > 1 && tiles <= this.rules.maxTiles;
  }

  /** Builds or hears a line, never what the screen before did when the other way works. */
  private use(line: Sentence, wanted: "build" | "hear"): void {
    const other = wanted === "build" ? "hear" : "build";
    const works = { build: this.canBuild(line), hear: canHear(line) };
    const kind = works[wanted] || !works[other] ? wanted : other;

    this.unused.splice(this.unused.indexOf(line), 1);
    this.lastUse = kind;
    this.screens.push({ kind, line });
  }

  /** The line that needs the fewest words the learner hasn't met, `index` among them. */
  private findLine(index: number): Sentence | undefined {
    const unmet = (line: Sentence) =>
      this.needs(line.sentence).filter((word) => word !== index && !this.met.has(word)).length;

    return this.unused
      .filter((line) => this.needs(line.sentence).includes(index))
      .toSorted((one, other) => unmet(one) - unmet(other))[0];
  }

  private canAnswer(index: number): boolean {
    const [reply] = this.input.chats.answer ?? [];
    const needs = reply ? this.needs(reply.sentence) : [];

    return !this.answered && needs.includes(index) && needs.every((word) => this.met.has(word));
  }

  private drop(lines: readonly Sentence[] = []): void {
    for (const { sentence } of lines) {
      const index = this.unused.findIndex((line) => isSameText(line.sentence, sentence));

      if (index !== -1) {
        this.unused.splice(index, 1);
      }
    }
  }

  private answer(): void {
    this.answered = true;
    this.chat("answer");
    this.drop(this.input.chats.answer);
  }

  private firstUse({ index, wanted }: { index: number; wanted: FirstUse }): void {
    const line = this.findLine(index);

    if (this.canAnswer(index) && (wanted === "answer" || !line)) {
      this.answer();
      return;
    }

    if (line) {
      // Two cards come together only when one alone can't make a line.
      for (const word of this.needs(line.sentence)) {
        this.meet(word);
      }

      this.use(line, wanted === "build" || this.lastUse === "hear" ? "build" : "hear");
    }
  }

  private blank(index: number): void {
    if (this.input.content.practice[index]) {
      this.screens.push({ index, kind: "blank" });
    }
  }

  private rewrite(index: number): void {
    if (this.input.content.rewrites?.[index]) {
      this.screens.push({ index, kind: "rewrite" });
    }
  }

  /** From C1 up nothing is built from tiles: a line reworded, or a fresh sentence with a blank. */
  private advancedFirstUse(index: number): void {
    const word = this.input.content.words[index]?.word ?? "";
    const [rewrite] = this.input.content.rewrites ?? [];
    const rewords = index === 1 && rewrite?.answers.some((line) => usesWord({ line, word }));

    if (rewords) {
      this.rewrite(0);
    } else {
      this.blank(index);
    }
  }

  private meetWords(): void {
    this.input.content.words.forEach((_, index) => {
      if (this.met.has(index)) {
        return;
      }

      this.meet(index);

      if (this.rules.usesTiles) {
        this.firstUse({ index, wanted: FIRST_USES[index % FIRST_USES.length] ?? "build" });
      } else {
        this.advancedFirstUse(index);
      }
    });
  }

  private practiceTip(): void {
    const { content } = this.input;

    if (content.tip) {
      this.screens.push({ kind: "tip" });
    }

    if (content.moments?.length) {
      this.screens.push({ index: 0, kind: "moment" });
    } else {
      this.blank(content.practice.length - 1);
    }
  }

  private say(line: Sentence, inView: boolean): void {
    this.screens.push({ inView, kind: "say", line });
  }

  private useTheRest(): void {
    if (!this.rules.usesTiles) {
      const rest = [...this.unused];
      const rewritten = this.screens.some(({ kind }) => kind === "rewrite");

      rest.forEach((line, index) => {
        this.say(line, true);

        if (index === 0) {
          this.rewrite(rewritten ? 1 : 0);
        }
      });

      return;
    }

    if (!this.answered && this.input.chats.answer) {
      this.answer();
    }

    // The chat comes next, so a line it asks for isn't built just before.
    this.drop(this.input.chats.conversation);

    const rest = [...this.unused];
    rest.forEach((line) => this.use(line, this.last === "build" ? "hear" : "build"));
  }

  /** The lines short enough to say, by where the learner last saw each one whole. */
  private listSayable(): { at: number; line: Sentence }[] {
    const seen = this.screens.flatMap((screen, at) =>
      "line" in screen && screen.kind !== "say" ? [{ at, line: screen.line }] : [],
    );

    const said = this.screens.flatMap((screen, at) =>
      screen.kind === "say" ? [{ at, line: screen.line }] : [],
    );

    return [...seen, ...said]
      .toReversed()
      .filter(
        ({ line }, index, all) =>
          all.findIndex((other) => isSameText(other.line.sentence, line.sentence)) === index,
      )
      .filter(({ line }) => {
        const words = segmentWords(line.sentence).length;
        return words > 1 && words <= this.rules.maxSaidWords;
      });
  }

  /** A line said from memory: the one asked for, else the one that has the most of `words`. */
  private pickToSay({
    at,
    leaveOut = [],
    wanted,
    words,
  }: {
    at: number;
    leaveOut?: readonly string[];
    wanted?: string;
    words: readonly number[];
  }): Sentence | undefined {
    const pool = this.listSayable().filter(
      ({ line }) => !leaveOut.some((text) => isSameText(text, line.sentence)),
    );

    const rested = pool.filter((entry) => at - entry.at > SCREENS_BETWEEN);
    const kept = rested.find(({ line }) => wanted && isSameText(line.sentence, wanted));

    const has = ({ line }: { line: Sentence }) =>
      this.needs(line.sentence).filter((word) => words.includes(word)).length;

    return (
      kept ??
      rested.toSorted((one, other) => has(other) - has(one))[0] ??
      pool.toSorted((one, other) => one.at - other.at)[0]
    )?.line;
  }

  /** The lesson ends without help: a line said, one written, and the most useful one said. */
  private endFromMemory(): void {
    const { content, place } = this.input;
    const { scene, stage, usesTiles, writes } = this.rules;
    const written = writes ? content.writing?.answers[0] : undefined;
    const saysTwice = written !== undefined && usesTiles && (scene || stage !== "first");
    const all = content.words.map((_, index) => index);

    const last = this.pickToSay({
      at: this.screens.length + (written ? 1 : 0) + (saysTwice ? 1 : 0),
      leaveOut: written ? [written] : [],
      wanted: content.keyLine ?? content.keyLines?.at(-1)?.line,
      words: all,
    });

    if (saysTwice) {
      this.sayWhatsLeft({ all, ends: [last?.sentence ?? "", written] });
    }

    if (written) {
      this.screens.push({ kind: "write" });
    }

    if (last) {
      this.say(last, place.firstLesson === 1);
    }
  }

  /** A line with the words the lesson's last two screens leave out. */
  private sayWhatsLeft({ all, ends }: { all: number[]; ends: string[] }): void {
    const covered = new Set(ends.flatMap((line) => this.needs(line)));

    const line = this.pickToSay({
      at: this.screens.length,
      leaveOut: ends,
      wanted: this.input.content.keyLines?.[0]?.line,
      words: all.filter((word) => !covered.has(word)),
    });

    if (line) {
      this.say(line, false);
    }
  }

  private play(): void {
    const [starts, builds, breaks, ...more] = [...this.unused];

    if (starts) {
      this.use(starts, "hear");
    }

    this.chat("conversation");

    if (builds) {
      this.use(builds, "build");
    }

    [breaks, ...more].forEach((line) => line && this.use(line, "hear"));
    this.chat("secondConversation");
  }

  private teach(): void {
    if (this.input.content.passage) {
      this.screens.push({ kind: "text" });
    }

    this.meetWords();
    this.practiceTip();
    this.useTheRest();
    this.chat("conversation");
  }

  build(): LessonScreen[] {
    if (this.rules.scene) {
      this.play();
    } else {
      this.teach();
    }

    this.endFromMemory();
    return this.screens;
  }
}

/**
 * The lesson's screens in order. A word is met just before the first line that needs it and used on
 * the very next screen, and what the learner saw at the start they say without seeing at the end.
 */
export function orderLessonScreens(input: OrderInput): LessonScreen[] {
  return new LessonOrder(input).build();
}
