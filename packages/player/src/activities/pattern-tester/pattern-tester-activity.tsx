"use client";
import {
  isSpreadsheetFormula,
  readFormula,
} from "@zoonk/core/library/activities/templates/_utils/pattern-checks";
import { CODE_EDITOR_TEXT } from "@zoonk/learn/code/code-listing";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { z } from "zod";
import {
  ACTIVITY_FIELD_CLASS,
  ActivityCanvas,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { CODE_INPUT_TEXT } from "../_components/activity-code";
import { ActivitySnippetBar, useInsertSnippet } from "../_components/activity-snippet-bar";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { type CodeSnippet } from "../_utils/insert-at-cursor";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { FormulaExamples } from "./formula-examples";
import { formulaPlaceholder } from "./formula-notation";
import { PatternHints } from "./pattern-hints";
import { type RegexResults, testRegex } from "./pattern-results";
import { formulaResults, inputNames, passingSummary, patternState } from "./pattern-state";
import { PatternStatus } from "./pattern-status";
import { PatternTask } from "./pattern-task";
import { type RegexProblem, RegexSampleList } from "./regex-samples";

const patternSchema = z.string();

type PatternTesterProps = ActivityRendererProps<"patternTester">;
type Fields = PatternTesterProps["content"]["fields"];
type NamedSnippet = CodeSnippet & { label: string; name: string };

const REGEX_DELIMITER = "/";

function useRegexSnippets(): NamedSnippet[] {
  const t = useExtracted();

  return [
    { before: "^", label: "^", name: t("Start of the text") },
    { before: "$", label: "$", name: t("End of the text") },
    { before: String.raw`\d`, label: String.raw`\d`, name: t("Any digit") },
    { before: String.raw`\w`, label: String.raw`\w`, name: t("Any letter, digit or underscore") },
    { before: String.raw`\s`, label: String.raw`\s`, name: t("Any space") },
    { before: ".", label: ".", name: t("Any character") },
    { after: "]", before: "[", label: "[ ]", name: t("One of these characters") },
    { after: "}", before: "{", label: "{ }", name: t("Repeat a number of times") },
    {
      after: ")",
      before: "(",
      label: "( )",
      name: t({
        description: "[noun] A noun on a palette of pattern parts: a group of characters.",
        message: "Group",
      }),
    },
    {
      before: "?",
      label: "?",
      name: t({
        description:
          "[regex-quantifier] Labels the regex quantifier ? for a preceding element that can occur zero or one time.",
        id: "optionalRegexQuantifier",
        message: "Optional",
      }),
    },
    { before: "+", label: "+", name: t("One or more") },
    { before: "*", label: "*", name: t("Zero or more") },
    { before: "|", label: "|", name: t("Or") },
  ];
}

function useFormulaSnippets(fields: Fields): NamedSnippet[] {
  const t = useExtracted();
  const names = inputNames(fields);

  return [
    ...names.map((name) => ({ before: name, label: name, name })),
    // "Plus sign", not "Plus": that's the subscription's name, and the same English shares one translation.
    { before: "+", label: "+", name: t("Plus sign") },
    { before: "-", label: "−", name: t("Minus") },
    { before: "*", label: "×", name: t("Times") },
    { before: "/", label: "÷", name: t("Divided by") },
    { before: "^", label: "^", name: t("To the power of") },
    { after: ")", before: "(", label: "( )", name: t("Parentheses") },
  ];
}

function useRegexResults(
  fields: Fields,
  pattern: string,
  onTested: (pattern: string) => void,
): RegexResults | null {
  const testedPattern = useEffectEvent(onTested);
  const [results, setResults] = useState<RegexResults | null>(null);

  useEffect(() => {
    if (fields.mode !== "regex") {
      return;
    }

    const subscription = { isActive: true };

    void testRegex(pattern, fields).then((tested) => {
      if (subscription.isActive) {
        setResults(tested);

        if (tested.status === "tested" || tested.status === "unavailable") {
          testedPattern(pattern);
        }
      }
    });

    return () => {
      subscription.isActive = false;
    };
  }, [fields, pattern]);

  return results;
}

export function PatternTesterActivity(props: PatternTesterProps) {
  if (props.preview) {
    return (
      <ActivityCanvas labelId={props.labelId}>
        <PatternExamples fields={props.content.fields} pattern="" regexResults={null} />
      </ActivityCanvas>
    );
  }

  return <PatternExercise {...props} />;
}

function PatternExercise({ answer, content, labelId, onAnswerChange, phase }: PatternTesterProps) {
  const t = useExtracted();
  const inputId = useId();
  const { fields } = content;
  const isChecked = phase === "checked";
  const isRegex = fields.mode === "regex";
  const isExploring = phase === "explore";

  const [pattern, setPattern] = usePracticeState("pattern", patternSchema, () => {
    if (isExploring) {
      return fields.solution;
    }

    return answer?.kind === "pattern" ? answer.pattern : "";
  });

  const regexSnippets = useRegexSnippets();
  const formulaSnippets = useFormulaSnippets(fields);

  const regexResults = useRegexResults(fields, pattern, (tested) => {
    if (!isChecked && !isExploring && tested === pattern && tested.trim()) {
      onAnswerChange({ kind: "pattern", pattern: tested });
    }
  });

  const summary = passingSummary(fields, pattern, regexResults);

  usePracticeProgress(
    summary?.passing ?? 0,
    Boolean(pattern.trim() && summary && summary.passing < summary.total),
  );

  const status = patternState({ fields, pattern, summary });
  const names = inputNames(fields);

  const formulaAlternative = isSpreadsheetFormula(names)
    ? t("A text box for a spreadsheet formula, tested live against example cells.")
    : t("A text box for a formula, tested live against examples.");

  function change(next: string) {
    setPattern(next);
    const readable = !isRegex && next.trim() && readFormula(next, names).kind === "readable";
    onAnswerChange(readable ? { kind: "pattern", pattern: next } : null);
  }

  const { fieldRef, insert } = useInsertSnippet({ onChange: change, value: pattern });
  const kept = useKeptTyping({ value: pattern });

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      {!isExploring && (
        <p className="text-base leading-snug font-medium">
          <PatternTask literalNumbers={isRegex} text={fields.task} />
        </p>
      )}

      <div className="flex flex-col gap-2">
        <label className="sr-only" htmlFor={inputId}>
          {isRegex ? t("Your pattern") : t("Your formula")}
        </label>

        <div
          className={cn(
            ACTIVITY_FIELD_CLASS,
            CODE_EDITOR_TEXT,
            "flex h-11 items-center gap-0.5 px-3",
          )}
        >
          {isRegex && (
            <span aria-hidden="true" className="text-muted-foreground">
              {REGEX_DELIMITER}
            </span>
          )}

          <span className="relative h-11 min-w-0 flex-1">
            <input
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              className={cn(
                CODE_INPUT_TEXT,
                "placeholder:text-muted-foreground min-w-0 bg-transparent outline-none",
              )}
              id={inputId}
              onChange={(event) => change(event.target.value)}
              placeholder={isRegex ? undefined : formulaPlaceholder(names)}
              readOnly={isChecked}
              ref={fieldRef}
              spellCheck={false}
              value={pattern}
              {...kept}
            />
          </span>

          {isRegex && (
            <span aria-hidden="true" className="text-muted-foreground">
              {REGEX_DELIMITER}
            </span>
          )}
        </div>

        <ActivitySnippetBar
          disabled={isChecked}
          label={t("Symbols")}
          onInsert={insert}
          snippets={isRegex ? regexSnippets : formulaSnippets}
        />
      </div>

      <div className="flex flex-col gap-2">
        {fields.mode === "formula" && (
          <PatternStatus names={names} state={status} total={fields.examples.length} />
        )}
        <PatternExamples fields={fields} pattern={pattern} regexResults={regexResults} />
      </div>

      {isRegex && (
        <p aria-live="polite" className="sr-only">
          {summary &&
            t(
              "{passing, plural, =0 {# of {total} examples pass.} one {# of {total} examples pass.} other {# of {total} examples pass.}}",
              { passing: summary.passing, total: String(summary.total) },
            )}
        </p>
      )}

      {!isExploring && !content.practice && (
        <PatternHints hints={fields.hints} isChecked={isChecked} literalNumbers={isRegex} />
      )}

      <ActivityTextAlternative>
        {isRegex
          ? t(
              "A text box for a regular expression, tested live against examples that should and shouldn’t match.",
            )
          : formulaAlternative}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}

function regexProblem(results: RegexResults | null): RegexProblem | undefined {
  return results?.status === "unfinished" || results?.status === "unsafe"
    ? results.status
    : undefined;
}

function PatternExamples({
  fields,
  pattern,
  regexResults,
}: {
  fields: Fields;
  pattern: string;
  regexResults: RegexResults | null;
}) {
  const t = useExtracted();

  if (fields.mode === "formula") {
    return <FormulaExamples examples={fields.examples} results={formulaResults(fields, pattern)} />;
  }

  const tested = regexResults?.status === "tested" ? regexResults : null;

  return (
    <div className="flex flex-col gap-5">
      <RegexSampleList
        label={t("Should match")}
        problem={regexProblem(regexResults)}
        results={tested?.shouldMatch ?? null}
        samples={fields.shouldMatch}
        shouldMatch
      />

      <RegexSampleList
        label={t("Should not match")}
        results={tested?.shouldNotMatch ?? null}
        samples={fields.shouldNotMatch}
        shouldMatch={false}
      />
    </div>
  );
}
