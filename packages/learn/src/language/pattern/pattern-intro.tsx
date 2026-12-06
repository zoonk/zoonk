"use client";

import { type MistakePatternView } from "@zoonk/core/language/patterns/pattern-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListGroup } from "../../_components/list-group";
import { PageTitle } from "../../_components/page";
import { type ChangedWords, getChangedWords } from "../../_utils/changed-words";

type PatternExample = MistakePatternView["examples"][number];

function ContrastLabel({ label }: { label: string }) {
  const [head, ...rest] = label.split(" + ");

  return (
    <span className="min-w-0 flex-1" data-slot="list-row-title">
      <span className="font-semibold">{head}</span>
      {rest.length > 0 && <span className="text-muted-foreground">{` + ${rest.join(" + ")}`}</span>}
    </span>
  );
}

/** A changed run of words keeps its spacing outside the mark, so the mark hugs the words. */
function ChangedRun({ changed, result }: { changed: string; result: "right" | "wrong" }) {
  const words = changed.trimEnd();

  if (!words) {
    return changed;
  }

  return (
    <>
      <span
        className={cn(
          "rounded-sm px-0.5",
          result === "wrong"
            ? "bg-destructive/12 text-destructive-text decoration-destructive/70 line-through"
            : "bg-success/12 text-success-text",
        )}
      >
        {words}
      </span>
      {changed.slice(words.length)}
    </>
  );
}

function CaseLine({ parts, result }: { parts: ChangedWords; result: "right" | "wrong" }) {
  const t = useExtracted();
  const Mark = result === "wrong" ? XIcon : CheckIcon;

  return (
    <li className="flex items-baseline gap-3">
      <Mark
        aria-hidden="true"
        className={cn(
          "size-4 shrink-0 translate-y-0.5",
          result === "wrong" ? "text-destructive" : "text-success",
        )}
      />
      <span className="sr-only">
        {result === "wrong"
          ? t({
              description:
                "[spoken-lead-in] A screen reader introduction to the learner’s original sentence.",
              id: "patternYouSaid",
              message: "You said",
            })
          : t("Correct version")}
      </span>
      <span>
        {parts.before}
        <ChangedRun changed={parts.changed} result={result} />
        {parts.after}
      </span>
    </li>
  );
}

/** Where the learner slipped, with the changed words marked: the first case with its fix, the others as said. */
function PatternCases({ examples }: { examples: readonly PatternExample[] }) {
  const t = useExtracted();
  const [first, ...others] = examples;

  if (!first) {
    return null;
  }

  const firstParts = getChangedWords({ answer: first.answer, correct: first.correctAnswer });

  return (
    <section aria-label={t("Where you slipped")} className="flex flex-col text-lg">
      <ul className="flex flex-col gap-2 pb-4">
        <CaseLine parts={firstParts.answer} result="wrong" />
        <CaseLine parts={firstParts.correct} result="right" />
      </ul>
      {others.map((example) => (
        <ul className="border-t py-4 last:pb-0" key={example.answer}>
          <CaseLine
            parts={
              getChangedWords({ answer: example.answer, correct: example.correctAnswer }).answer
            }
            result="wrong"
          />
        </ul>
      ))}
    </section>
  );
}

function ContrastRows({ contrast }: { contrast: MistakePatternView["contrast"] }) {
  if (contrast.length === 0) {
    return null;
  }

  return (
    <ListGroup as="ul">
      {contrast.map((row) => (
        <li className="flex items-baseline gap-3 py-2.5 text-sm" key={row.label}>
          <ContrastLabel label={row.label} />
          <span className="text-muted-foreground shrink-0 text-end" data-slot="list-row-trailing">
            {row.example}
          </span>
        </li>
      ))}
    </ListGroup>
  );
}

export function PatternRule({ pattern }: { pattern: MistakePatternView }) {
  return (
    <div className="flex flex-col gap-3">
      <ContrastRows contrast={pattern.contrast} />
      <p className="text-compact leading-relaxed">{pattern.rule}</p>
    </div>
  );
}

export function PatternSlip({ pattern }: { pattern: MistakePatternView }) {
  return <PatternCases examples={pattern.examples} />;
}

export function PatternIntro({ pattern }: { pattern: MistakePatternView }) {
  const t = useExtracted();

  return (
    <>
      <header className="flex items-start justify-between gap-4">
        <PageTitle className="text-balance">{pattern.title}</PageTitle>
        {pattern.occurrences > 1 && (
          <span className="bg-destructive/12 text-destructive-text mt-2 shrink-0 rounded-md px-2 py-1 font-mono text-sm font-medium tabular-nums">
            <span aria-hidden="true">
              {t({
                description:
                  "A small badge beside a mistake pattern's title: how many times it came up, such as “2×”.",
                message: "{count, number}×",
                values: { count: pattern.occurrences },
              })}
            </span>
            <span className="sr-only">
              {t(
                "{count, plural, one {It came up once in your recent answers.} other {It came up # times in your recent answers.}}",
                { count: pattern.occurrences },
              )}
            </span>
          </span>
        )}
      </header>

      <PatternCases examples={pattern.examples} />
      <p className="text-reading leading-relaxed">{pattern.rule}</p>
      <ContrastRows contrast={pattern.contrast} />
    </>
  );
}

export function TyposNote({ pattern }: { pattern: MistakePatternView }) {
  const t = useExtracted();

  return (
    <header className="flex flex-col gap-2">
      <PageTitle>{t("Just typos")}</PageTitle>
      <p className="text-muted-foreground">
        {t(
          "Your recent mistakes were typos, not a rule you're missing. There's nothing to practice.",
        )}
      </p>
      {pattern.rule && <p className="mt-2">{pattern.rule}</p>}
    </header>
  );
}
