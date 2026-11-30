"use client";

import { type ActivityFormulaExample } from "@zoonk/core/library/activities/activity-expected-answer";
import {
  type FormulaExampleResult,
  readFormula,
  testFormulaExamples,
} from "@zoonk/core/library/activities/templates/_utils/pattern-checks";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useId, useState } from "react";
import {
  ACTIVITY_CARD_CLASS,
  ACTIVITY_FIELD_CLASS,
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ActivitySnippetBar, useInsertSnippet } from "../_components/activity-snippet-bar";
import { type CodeSnippet } from "../_utils/insert-at-cursor";
import { type ActivityRendererProps } from "../activity-renderer";
import { FormulaExamples } from "./formula-examples";
import { formulaPlaceholder, isSpreadsheetFormula, shownFormula } from "./formula-notation";
import { PatternHints } from "./pattern-hints";
import { type RegexResults, countPassing, testRegex } from "./pattern-results";
import { PatternStatus, type PatternStatusState } from "./pattern-status";
import { PatternTask } from "./pattern-task";
import { RegexSampleList } from "./regex-samples";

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
        description: "A noun on a palette of pattern parts: a group of characters.",
        message: "Group",
      }),
    },
    { before: "?", label: "?", name: t("Optional") },
    { before: "+", label: "+", name: t("One or more") },
    { before: "*", label: "*", name: t("Zero or more") },
    { before: "|", label: "|", name: t("Or") },
  ];
}

function inputNames(fields: Fields): string[] {
  return fields.mode === "formula"
    ? (fields.examples[0]?.inputs.map((input) => input.name) ?? [])
    : [];
}

function formulaExamples(fields: Extract<Fields, { mode: "formula" }>): ActivityFormulaExample[] {
  return fields.examples.map((example) => ({
    inputs: Object.fromEntries(example.inputs.map((input) => [input.name, input.value])),
    output: example.output,
  }));
}

/** The formula's result for each example, once it can be read with the task's inputs. */
function formulaResults(fields: Fields, pattern: string): FormulaExampleResult[] | null {
  if (fields.mode !== "formula" || readFormula(pattern, inputNames(fields)).kind !== "readable") {
    return null;
  }

  return testFormulaExamples(pattern, {
    examples: formulaExamples(fields),
    tolerance: fields.tolerance,
  });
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

function useRegexResults(fields: Fields, pattern: string): RegexResults | null {
  const [results, setResults] = useState<RegexResults | null>(null);

  useEffect(() => {
    if (fields.mode !== "regex") {
      return;
    }

    const subscription = { isActive: true };

    void testRegex(pattern, fields).then((tested) => {
      if (subscription.isActive) {
        setResults(tested);
      }
    });

    return () => {
      subscription.isActive = false;
    };
  }, [fields, pattern]);

  return results;
}

function passingState(results: readonly { passes: boolean }[]): PatternStatusState {
  return { kind: "passing", passing: countPassing(results), total: results.length };
}

function formulaState(fields: Fields, pattern: string): PatternStatusState {
  const reading = readFormula(pattern, inputNames(fields));

  if (reading.kind !== "readable") {
    return reading;
  }

  return passingState(formulaResults(fields, pattern) ?? []);
}

function regexState(results: RegexResults | null): PatternStatusState {
  if (results?.status === "invalid") {
    return { kind: "invalidPattern" };
  }

  if (results?.status === "unavailable") {
    return { kind: "unavailable" };
  }

  return results?.status === "tested"
    ? passingState([...results.shouldMatch, ...results.shouldNotMatch])
    : { kind: "empty" };
}

function patternState({
  fields,
  pattern,
  regexResults,
}: {
  fields: Fields;
  pattern: string;
  regexResults: RegexResults | null;
}): PatternStatusState {
  if (!pattern.trim()) {
    return { kind: "empty" };
  }

  return fields.mode === "formula" ? formulaState(fields, pattern) : regexState(regexResults);
}

export function PatternTesterActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: PatternTesterProps) {
  const t = useExtracted();
  const inputId = useId();
  const { fields } = content;
  const isChecked = phase === "checked";
  const isRegex = fields.mode === "regex";
  const isExploring = phase === "explore";

  const [pattern, setPattern] = useState(() => {
    if (isExploring) {
      return fields.solution;
    }

    return answer?.kind === "pattern" ? answer.pattern : "";
  });

  const regexSnippets = useRegexSnippets();
  const formulaSnippets = useFormulaSnippets(fields);
  const regexResults = useRegexResults(fields, pattern);
  const status = patternState({ fields, pattern, regexResults });
  const passesAll = status.kind === "passing" && status.passing === status.total;
  const names = inputNames(fields);

  const formulaAlternative = isSpreadsheetFormula(names)
    ? t("A text box for a spreadsheet formula, tested live against example cells.")
    : t("A text box for a formula, tested live against examples.");

  function change(next: string) {
    setPattern(next);
    onAnswerChange(next.trim() ? { kind: "pattern", pattern: next } : null);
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
            "flex h-11 items-center gap-0.5 px-3 font-mono text-base",
          )}
        >
          {isRegex && (
            <span aria-hidden="true" className="text-muted-foreground">
              {REGEX_DELIMITER}
            </span>
          )}

          <input
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="placeholder:text-muted-foreground h-11 min-w-0 flex-1 bg-transparent outline-none"
            id={inputId}
            onChange={(event) => change(event.target.value)}
            placeholder={isRegex ? undefined : formulaPlaceholder(names)}
            readOnly={isChecked}
            ref={fieldRef}
            spellCheck={false}
            value={pattern}
            {...kept}
          />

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
        <PatternStatus names={names} state={status} />
        <PatternExamples fields={fields} pattern={pattern} regexResults={regexResults} />
      </div>

      {!isExploring && (
        <PatternHints
          hints={fields.hints}
          isChecked={isChecked}
          literalNumbers={isRegex}
          reveal={isChecked && !passesAll}
        />
      )}

      {isChecked && !passesAll && (
        <div className="flex flex-col gap-1">
          <ActivityCanvasLabel className="font-medium">
            {isRegex ? t("A pattern that works") : t("A formula that works")}
          </ActivityCanvasLabel>
          <code className={cn(ACTIVITY_CARD_CLASS, "w-fit font-mono text-base break-all")}>
            {isRegex ? `/${fields.solution}/` : shownFormula({ names, solution: fields.solution })}
          </code>
        </div>
      )}

      <ActivityTextAlternative>
        {isRegex
          ? t(
              "A text box for a regular expression, tested live against examples that should and shouldn't match.",
            )
          : formulaAlternative}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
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
