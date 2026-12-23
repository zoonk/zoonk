"use client";

import { type BottomBarTone } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { CalendarIcon, CheckIcon, MinusIcon, NotebookPenIcon, XIcon, ZapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useRef } from "react";
import { FeedbackLine } from "./feedback-line";
import { findNextBarControl, useFocusOnRemovedControl } from "./suggestion-focus";
import { VERDICT_END_CLASS } from "./verdict-bar-end";

export type VerdictTone = BottomBarTone;

export type Verdict =
  | "almost"
  | "blank"
  | "correct"
  | "forTeacher"
  | "guess"
  | "guessRight"
  | "incorrect"
  | "notCounted"
  | "notSure"
  | "sampleAnswer"
  | "typo"
  | "unchecked";

export const VERDICT_TONE: Readonly<Record<Verdict, VerdictTone>> = {
  almost: "almost",
  blank: "neutral",
  correct: "right",
  forTeacher: "neutral",
  guess: "neutral",
  guessRight: "right",
  incorrect: "wrong",
  notCounted: "neutral",
  notSure: "neutral",
  sampleAnswer: "neutral",
  typo: "right",
  unchecked: "neutral",
};

function useVerdictWord(verdict: Verdict): string {
  const t = useExtracted();

  const words: Record<Verdict, string> = {
    almost: t({
      description: "[answer-verdict] Verdict on an answer that is almost right.",
      id: "answerAlmostThere",
      message: "Almost there",
    }),
    blank: t("Left blank"),
    correct: t("Correct!"),
    forTeacher: t({
      description:
        "Verdict in a school, on an answer in the student's own words: their teacher reads it next. Said as good news, to a child.",
      message: "Your teacher will read this",
    }),
    guess: t("Here’s the answer"),
    guessRight: t("Good guess!"),
    incorrect: t({
      description:
        "Verdict on a wrong answer, said gently: not “almost right”, which is a separate verdict, and not “not this time”.",
      message: "Not quite",
    }),
    notCounted: t({
      description:
        "Verdict word on a spoken answer the learner said was right: this answer doesn't count toward their score.",
      message: "Not counted",
    }),
    notSure: t("I don’t know yet"),
    sampleAnswer: t("Here’s a good answer"),
    typo: t("Right, watch the spelling"),
    unchecked: t({
      description: "Verdict when the learner's answer wasn't checked this time.",
      message: "Not checked this time",
    }),
  };

  return words[verdict];
}

const ToneContext = createContext<VerdictTone>("neutral");

const MARK_CLASS: Readonly<Record<VerdictTone, string>> = {
  almost: "bg-warning",
  neutral: "bg-muted-foreground",
  right: "bg-success",
  wrong: "bg-destructive",
};

const WORD_CLASS: Readonly<Record<VerdictTone, string>> = {
  almost: "text-warning-text",
  neutral: "text-muted-foreground",
  right: "text-success-text",
  wrong: "text-destructive-text",
};

/**
 * A check's verdict, for `BottomBar`'s `band` with the same `tone` on the bar. What the learner
 * reads to learn is its strongest line: the right answer on a miss, then the reason. The verdict's
 * word is a small label over them: the bar's tint and rise already say the check is done.
 *
 * Where the screen is short for its text (a phone on its side, the largest text size) the reason
 * leaves the bar only when Explain is there to hold it: `height < 36em`, since `em` in a media query
 * is the reader's own text size, so one rule holds both. The answer is never shortened there, and
 * the band scrolls once it would pass half the screen (`BottomBarBand`).
 */
export function VerdictBar({
  className,
  tone,
  ...props
}: Omit<React.ComponentProps<"section">, "ref"> & { tone: VerdictTone }) {
  const bar = useRef<HTMLElement>(null);
  useFocusOnRemovedControl(bar, (removed) => findNextBarControl(bar.current, removed));

  return (
    <ToneContext value={tone}>
      <section
        className={cn("group/verdict flex flex-col", className)}
        data-slot="verdict-bar"
        data-tone={tone}
        ref={bar}
        {...props}
      />
    </ToneContext>
  );
}

function ToneGlyph({ tone }: { tone: VerdictTone }) {
  if (tone === "right") {
    return <CheckIcon aria-hidden="true" className="size-3 stroke-3" />;
  }

  if (tone === "wrong") {
    return <XIcon aria-hidden="true" className="size-3 stroke-3" />;
  }

  if (tone === "almost") {
    return <MinusIcon aria-hidden="true" className="size-3 stroke-3" />;
  }

  return <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />;
}

function VerdictMark() {
  const tone = use(ToneContext);

  return (
    <span
      className={cn(
        "text-background flex size-5 shrink-0 items-center justify-center rounded-full forced-color-adjust-none",
        MARK_CLASS[tone],
      )}
      data-slot="verdict-mark"
    >
      <ToneGlyph tone={tone} />
    </span>
  );
}

/**
 * The verdict's line: its mark, the word, and what ends it (`VerdictBarEnd`). Beside an action the
 * word keeps its line, and an end too wide for what's left takes the next one, at its end.
 */
export function VerdictBarHeader({ children, className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-5 min-w-0 items-center gap-2 has-data-[slot=verdict-action]:flex-wrap has-data-[slot=verdict-count]:flex-wrap has-data-[slot=verdict-count]:gap-x-[8px] has-data-[slot=verdict-action]:*:data-[slot=verdict-word]:shrink-0",
        className,
      )}
      data-slot="verdict-header"
      {...props}
    >
      <VerdictMark />
      {children}
    </div>
  );
}

/**
 * The line's small label in the bar's tone, for a screen with its own word (a duel's "Hit!"). A
 * check's verdict is `VerdictBarVerdict`. It takes no `className`: the word is one size on every
 * screen, under the answer it labels.
 */
export function VerdictBarWord({
  children,
  ...props
}: Omit<React.ComponentProps<"h2">, "className">) {
  const tone = use(ToneContext);

  return (
    <h2
      className={cn(
        "min-w-0 text-sm leading-5 font-medium wrap-break-word outline-none",
        WORD_CLASS[tone],
      )}
      data-slot="verdict-word"
      {...props}
    >
      {children}
    </h2>
  );
}

/** The word for one of the checks' verdicts, as the line's small label; its tone is `VERDICT_TONE`'s. */
export function VerdictBarVerdict({
  verdict,
  ...props
}: Omit<React.ComponentProps<"h2">, "children" | "className"> & { verdict: Verdict }) {
  return <VerdictBarWord {...props}>{useVerdictWord(verdict)}</VerdictBarWord>;
}

/** A count at the row's end ("2 of 3"), in the data face. */
export function VerdictBarCount({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        VERDICT_END_CLASS,
        "dark:text-foreground shrink-0 font-mono tabular-nums",
        className,
      )}
      data-slot="verdict-count"
      data-verdict-end=""
      {...props}
    />
  );
}

/** Answers right in a row, as a bolt and its number. */
export function VerdictBarStreak({ count }: { count: number }) {
  const t = useExtracted();

  return (
    <p
      className={cn(VERDICT_END_CLASS, "flex shrink-0 items-center gap-1.5 font-mono tabular-nums")}
      data-slot="verdict-streak"
      data-verdict-end=""
    >
      <ZapIcon aria-hidden="true" className="size-4" />
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{t("{count} right in a row", { count: String(count) })}</span>
    </p>
  );
}

export type VerdictSave = "fixed" | "later" | "pending" | "saved";

const SAVE_ICON: Readonly<Record<VerdictSave, typeof CheckIcon>> = {
  fixed: CheckIcon,
  later: CalendarIcon,
  pending: NotebookPenIcon,
  saved: NotebookPenIcon,
};

function useSaveWords(save: VerdictSave): { name: string; word: string } {
  const t = useExtracted();

  if (save === "fixed") {
    return {
      name: t("{count, plural, one {# mistake fixed} other {# mistakes fixed}}", { count: 1 }),
      word: t({
        description: "[mistake-status] One word at a verdict's end: this mistake is fixed.",
        message: "Fixed",
      }),
    };
  }

  if (save === "later") {
    return {
      name: t({
        description:
          "After a right answer to a question the learner missed earlier the same day. A mistake is fixed only by a right answer on a later day.",
        message: "This question comes back another day to make sure.",
      }),
      word: t("Tomorrow"),
    };
  }

  return {
    name: t({
      description:
        "“your mistakes” is the learner's Mistakes notebook, in lowercase as in the English.",
      message: "Saved to your mistakes",
    }),
    word: t({
      description:
        "[item-status] One word at a verdict's end: this miss was saved to the Mistakes notebook.",
      message: "Saved",
    }),
  };
}

/**
 * What the answer did to the notebook, as its mark and one word: a miss is saved, a right answer
 * fixes it, and one on the day of the miss waits for another day. `pending` keeps the mark's room
 * empty until the save is known, so its arrival moves nothing and is never read out on its own.
 * Beside a long verdict the word gives way and the glyph stays.
 */
export function VerdictBarSave({ save }: { save: VerdictSave }) {
  const { name, word } = useSaveWords(save);
  const Icon = SAVE_ICON[save];

  return (
    <p
      aria-live="off"
      className={cn(
        VERDICT_END_CLASS,
        "flex h-4 min-w-4 flex-[0_1000_auto] flex-wrap justify-end gap-x-1.5 gap-y-4 overflow-hidden leading-4",
        save === "pending" && "invisible",
      )}
      data-slot="verdict-save"
      data-verdict-end=""
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span aria-hidden="true">{word}</span>
      {save !== "pending" && <span className="sr-only">{name}</span>}
    </p>
  );
}

/**
 * The bar's heaviest line is the right answer, or with `missing` the point a part-right answer
 * left out. Only Explain can take over after three lines, and a fix always stays whole.
 * A check under "Not quite" would read as "you were right", so only the verdict has a mark.
 * A sentence the learner wrote, built or said shows where it went wrong (`AnswerDiffParts`).
 */
export function VerdictBarAnswer({
  children,
  className,
  missing = false,
  ...props
}: React.ComponentProps<"p"> & { missing?: boolean }) {
  return (
    <p
      className={cn(
        "mt-3 min-w-0 text-xl leading-7 font-semibold tracking-[-0.02em] wrap-break-word group-has-data-[slot=verdict-door]/verdict:not-has-[del]:not-has-[ins]:line-clamp-3",
        className,
      )}
      data-slot="verdict-answer"
      {...props}
    >
      <FeedbackLine kind={missing ? "missing" : "rightAnswer"}>{children}</FeedbackLine>
    </p>
  );
}

/**
 * One short reason in ink at reading size. The band scrolls so a sentence stays whole.
 */
export function VerdictBarReason({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-foreground mt-2 text-base leading-6 wrap-break-word [@media(height<36em)]:group-has-data-[slot=verdict-door]/verdict:hidden",
        className,
      )}
      data-slot="verdict-reason"
      {...props}
    />
  );
}

/** What follows the verdict's lines, under one hairline: the row that opens Explain. */
export function VerdictBarDoor({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("border-foreground/10 mt-3 border-t", className)}
      data-slot="verdict-door"
      {...props}
    />
  );
}
