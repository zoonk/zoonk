import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  type LanguageLessonPlace,
  readStageRules,
} from "@zoonk/ai/tasks/language/language-lesson-stage";
import { isSameLanguage } from "@zoonk/utils/languages";
import { segmentLearnerWords } from "@zoonk/utils/string";
import { isSameText } from "./grammar-tip";
import { type ChatName } from "./lesson-chats";
import { listEnding } from "./lesson-ending";
import { withRepeats } from "./lesson-repeats";
import { listNames } from "./shown-forms";
import { countBeginnerTiles, countTiles } from "./tile-romanizations";
import { usesWord } from "./word-uses";

type Sentence = LanguageLessonContent["sentences"][number];

export type LessonScreen =
  | { kind: "blank" | "moment" | "rewrite"; index: number }
  | { kind: "build" | "hear"; line: Sentence }
  | { kind: "card"; index: number }
  | { chat: ChatName; kind: "reply"; line: Sentence; turn: number }
  | { inView: boolean; kind: "say"; line: Sentence }
  | { kind: "text" | "tip" | "write" };

type LessonChats = Partial<Record<ChatName, readonly Sentence[]>>;

type OrderInput = {
  chats: LessonChats;
  content: LanguageLessonContent;
  place: LanguageLessonPlace;
};

/** What a learner does first with each word they meet, taking turns. */
const FIRST_USES = ["build", "hear", "answer"] as const;

type FirstUse = (typeof FIRST_USES)[number];

class LessonOrder {
  readonly screens: LessonScreen[] = [];
  private readonly input: OrderInput;
  private readonly rules: ReturnType<typeof readStageRules>;
  private readonly unused: Sentence[];
  private readonly met = new Set<number>();
  private answered = false;
  private tipAt = 0;
  private lastUse: "build" | "hear" | null = null;

  constructor(input: OrderInput) {
    this.input = input;
    this.rules = readStageRules(input.place);
    this.unused = [...input.content.sentences];
  }

  private get saysInView(): boolean {
    return this.input.place.firstLesson === 1;
  }

  private get last(): LessonScreen["kind"] | undefined {
    return this.screens.at(-1)?.kind;
  }

  private needs(line: string): number[] {
    const names = listNames(this.input.content);
    const { words } = this.input.content;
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

  /** A scene's lines to hear are the other person's, so only a lesson hears a shorter one instead. */
  private canHear(line: Sentence): boolean {
    const { maxMeaningTiles, scene } = this.rules;
    const tiles = segmentLearnerWords(line.translation).length;
    return tiles > 1 && (scene || maxMeaningTiles === null || tiles <= maxMeaningTiles);
  }

  /** Builds or hears a line, never what the screen before did when the other way works. */
  private use(line: Sentence, wanted: "build" | "hear"): void {
    const other = wanted === "build" ? "hear" : "build";
    const works = { build: this.canBuild(line), hear: this.canHear(line) };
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
      return;
    }

    this.tryChatLine(index);
  }

  /** A word only the chat uses is still used right after its card: the chat's own line, built. */
  private tryChatLine(index: number): void {
    const line = this.input.chats.conversation?.find(({ sentence }) => {
      const needs = this.needs(sentence);
      return needs.includes(index) && needs.every((word) => this.met.has(word));
    });

    if (line && this.canBuild(line)) {
      this.lastUse = "build";
      this.screens.push({ kind: "build", line });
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
    const [line = ""] = this.input.content.rewrites?.[0]?.answers ?? [];
    const words = this.needs(line);
    const reworded = this.screens.some(({ kind }) => kind === "rewrite");
    const canReword = words.includes(index) && words.every((word) => this.met.has(word));

    if (index > 0 && canReword && !reworded) {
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

  private canSay(line: Sentence): boolean {
    const words = countTiles(line.sentence);
    return words > 1 && words <= this.rules.maxSaidWords;
  }

  private endFromMemory(): LessonScreen[] {
    return listEnding({
      canSay: (line) => this.canSay(line),
      content: this.input.content,
      inView: this.saysInView,
      needs: (line) => this.needs(line),
      rules: this.rules,
      screens: this.screens,
    });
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
    this.tipAt = this.screens.length;
    this.practiceTip();
    this.useTheRest();
  }

  build(): LessonScreen[] {
    if (this.rules.scene) {
      this.play();
      return [...this.screens, ...this.endFromMemory()];
    }

    this.teach();
    const chatAt = this.screens.length;
    this.chat("conversation");

    return withRepeats({
      content: this.input.content,
      parts: {
        beforeTip: this.screens.slice(0, this.tipAt),
        chat: this.screens.slice(chatAt),
        ending: this.endFromMemory(),
        fromTip: this.screens.slice(this.tipAt, chatAt),
      },
      rules: {
        canBuild: (line) => this.rules.usesTiles && this.canBuild(line),
        canSay: (line) => this.canSay(line),
        inView: this.saysInView,
        maxScreens: this.rules.maxScreens,
        needs: (line) => this.needs(line),
      },
    });
  }
}

/**
 * The lesson's screens in order. A word is met just before the first line that needs it and used on
 * the very next screen, and what the learner saw at the start they say without seeing at the end.
 */
export function orderLessonScreens(input: OrderInput): LessonScreen[] {
  return new LessonOrder(input).build();
}
