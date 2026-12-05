"use client";

import { type BottomBarTone } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, MinusIcon, NotebookPenIcon, XIcon, ZapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useRef } from "react";
import { findNextBarControl, useFocusOnRemovedControl } from "./suggestion-focus";

export type VerdictTone = BottomBarTone;

export type Verdict =
  | "almost"
  | "blank"
  | "correct"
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
      description: "Verdict on an answer that is almost right.",
      message: "Almost there",
    }),
    blank: t("Left blank"),
    correct: t("Correct!"),
    guess: t("Here's the answer"),
    guessRight: t("Good guess!"),
    incorrect: t({
      description:
        "Verdict on a wrong answer, said gently: not “almost right”, which is a separate verdict, and not “not this time”.",
      message: "Not quite",
    }),
    notCounted: t({
      description:
        "Verdict once the learner said their spoken answer was right: that recording counts neither as right nor as wrong.",
      message: "Not counted",
    }),
    notSure: t("I don't know yet"),
    sampleAnswer: t("Here's a good answer"),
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
        "text-background flex size-5 shrink-0 items-center justify-center rounded-full",
        MARK_CLASS[tone],
      )}
      data-slot="verdict-mark"
    >
      <ToneGlyph tone={tone} />
    </span>
  );
}

/**
 * The verdict's line: its mark, the word, and what ends it (a count, a streak, the notebook's
 * mark). Beside an action, the word keeps its line, and an action too wide for what's left takes
 * the next one, at its end.
 */
export function VerdictBarHeader({ children, className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-5 min-w-0 items-center gap-2 has-data-[slot=verdict-action]:flex-wrap has-data-[slot=verdict-action]:*:data-[slot=verdict-word]:shrink-0",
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

/** What ends the verdict's line. A second one (a count, then the notebook's mark) follows the first. */
export const VERDICT_END_CLASS =
  "text-muted-foreground ms-auto text-xs font-medium [[data-verdict-end]~&]:ms-1";

/** A count at the row's end ("2 of 3"), in the data face. */
export function VerdictBarCount({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(VERDICT_END_CLASS, "shrink-0 font-mono tabular-nums", className)}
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

export type VerdictSave = "fixed" | "pending" | "saved";

function useSaveWords(save: VerdictSave): { name: string; word: string } {
  const t = useExtracted();

  if (save === "fixed") {
    return {
      name: t("Mistake fixed. It leaves your notebook."),
      word: t({
        description: "One word at a verdict's end: this mistake is fixed and leaves the notebook.",
        message: "Fixed",
      }),
    };
  }

  return {
    name: t({
      description:
        "“your mistakes” is the learner's Mistakes notebook, in lowercase as in the English.",
      message: "Saved to your mistakes",
    }),
    word: t({
      description: "One word at a verdict's end: this miss was saved to the Mistakes notebook.",
      message: "Saved",
    }),
  };
}

/**
 * What the miss did to the notebook, as its mark and one word. `pending` keeps the mark's room
 * empty until the save is known, so its arrival moves nothing and is never read out on its own.
 * Beside a long verdict the word gives way and the glyph stays.
 */
export function VerdictBarSave({ save }: { save: VerdictSave }) {
  const { name, word } = useSaveWords(save);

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
      {save === "fixed" ? (
        <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <NotebookPenIcon aria-hidden="true" className="size-4 shrink-0" />
      )}
      <span aria-hidden="true">{word}</span>
      {save !== "pending" && <span className="sr-only">{name}</span>}
    </p>
  );
}

/**
 * The bar's heaviest line, three lines at most, in plain text on the reason's edge: the right
 * answer, or with `missing` the point a part-right answer left out. A line that shows a fix is
 * never cut, since the fix is the one thing the learner came for. It takes no mark of its own: a
 * check under "Not quite" would read as "you were right", so the verdict's mark is the bar's only
 * one. A sentence the learner wrote, built or said shows where it went wrong (`VerdictBarStruck`,
 * `VerdictBarFix`).
 */
export function VerdictBarAnswer({
  children,
  className,
  missing = false,
  ...props
}: React.ComponentProps<"p"> & { missing?: boolean }) {
  const t = useExtracted();

  return (
    <p
      className={cn(
        "mt-3 line-clamp-3 min-w-0 text-xl leading-7 font-semibold tracking-[-0.02em] wrap-break-word has-[del]:line-clamp-none has-[ins]:line-clamp-none",
        className,
      )}
      data-slot="verdict-answer"
      {...props}
    >
      <span className="sr-only">{missing ? t("Missing:") : t("Right answer:")} </span>
      {children}
    </p>
  );
}

/** Inside the answer: the word the learner got wrong, struck. */
export function VerdictBarStruck({ className, ...props }: React.ComponentProps<"del">) {
  return (
    <del className={cn("text-destructive-text font-medium line-through", className)} {...props} />
  );
}

/** Inside the answer: the word that replaces it. */
export function VerdictBarFix({ className, ...props }: React.ComponentProps<"ins">) {
  return (
    <ins
      className={cn(
        "bg-success/15 text-success-text rounded-sm box-decoration-clone px-1 no-underline",
        className,
      )}
      {...props}
    />
  );
}

/**
 * One short reason in ink at reading size: a whole sentence, never a cut one. With Explain under
 * it, everything past four lines is Explain's; without it the reason is whole and the band scrolls.
 */
export function VerdictBarReason({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-foreground mt-2 text-base leading-6 wrap-break-word group-has-data-[slot=verdict-door]/verdict:line-clamp-4 [@media(height<36em)]:group-has-data-[slot=verdict-door]/verdict:hidden",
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
