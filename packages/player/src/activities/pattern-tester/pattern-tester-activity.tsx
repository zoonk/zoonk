"use client";
import { isSpreadsheetFormula } from "@zoonk/core/library/activities/templates/_utils/pattern-checks";
import { CODE_EDITOR_TEXT } from "@zoonk/learn/code/code-listing";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { playSound } from "@zoonk/ui/lib/sounds";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { z } from "zod";
import { TryResult } from "../../lesson/feedback/try-result";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { ActivityBarAction } from "../_components/activity-bar-action";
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
import { type RegexResults, testRegex } from "./pattern-results";
import {
  type PatternMiss,
  formulaMiss,
  formulaResults,
  inputNames,
  regexMiss,
} from "./pattern-state";
import { RegexSampleList } from "./regex-samples";
import { useMissText } from "./use-miss-text";

const patternSchema = z.string();

type PatternTesterProps = ActivityRendererProps<"patternTester">;
type Fields = PatternTesterProps["content"]["fields"];
type NamedSnippet = CodeSnippet & { label: string; name: string };

/** The symbols this pattern takes: the rest of a palette would only be more to read. */
function inSolution(snippets: NamedSnippet[], solution: string): NamedSnippet[] {
  return snippets.filter(({ before }) => solution.includes(before));
}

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

type Tested = { miss: PatternMiss | null; pattern: string; regex: RegexResults | null };

async function testPattern(fields: Fields, pattern: string): Promise<Tested> {
  if (fields.mode === "formula") {
    return { miss: formulaMiss(fields, pattern), pattern, regex: null };
  }

  const regex = await testRegex(pattern, fields);
  return { miss: regexMiss(regex), pattern, regex };
}

/** The device couldn't try it, which says nothing about the pattern. */
function didNotRun({ regex }: Tested): boolean {
  return regex?.status === "unavailable";
}

/**
 * A pattern or a formula to write, tested when the learner asks: each example then shows what it
 * did with it. In an explanation it's already written, and what they change is tested as they go.
 */
export function PatternTesterActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: PatternTesterProps) {
  const t = useExtracted();
  const { soundsEnabled } = useLessonPlayerConfig();
  const inputId = useId();
  const { fields } = content;
  const isChecked = phase === "checked";
  const isExploring = phase === "explore";
  const isRegex = fields.mode === "regex";
  const names = inputNames(fields);
  const textFor = useMissText(names);
  const check = useCheckWhenAnswered(answer);

  const [pattern, setPattern] = usePracticeState("pattern", patternSchema, () => {
    if (isExploring) {
      return fields.solution;
    }

    return answer?.kind === "pattern" ? answer.pattern : "";
  });

  const [tested, setTested] = useState<Tested | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const shown = tested?.pattern === pattern ? tested : null;
  const miss = phase === "answering" ? (shown?.miss ?? null) : null;
  const isUntested = phase === "answering" && shown !== null && didNotRun(shown);
  usePracticeProgress(0, miss !== null);

  // What's already written shows what it does: an explanation's pattern, or a checked one.
  const showsAtOnce = phase !== "answering";
  const show = useEffectEvent((next: Tested) => setTested(next));

  useEffect(() => {
    if (!showsAtOnce || !pattern) {
      return;
    }

    const subscription = { isActive: true };

    void testPattern(fields, pattern).then((next) => {
      if (subscription.isActive) {
        show(next);
      }
    });

    return () => {
      subscription.isActive = false;
    };
  }, [fields, pattern, showsAtOnce]);

  const { fieldRef, insert } = useInsertSnippet({ onChange: setPattern, value: pattern });

  async function test() {
    if (!pattern.trim() || isTesting) {
      return;
    }

    setIsTesting(true);
    const next = await testPattern(fields, pattern);
    setIsTesting(false);

    // What they've written since is another pattern, which nobody tested.
    if (fieldRef.current?.value !== pattern) {
      return;
    }

    setTested(next);

    if (didNotRun(next)) {
      return;
    }

    if (next.miss) {
      playSound("miss", { silent: !soundsEnabled });
    } else {
      onAnswerChange({ kind: "pattern", pattern });
      check();
    }
  }

  const regexSnippets = useRegexSnippets();
  const formulaSnippets = useFormulaSnippets(fields);
  const kept = useKeptTyping({ value: pattern });

  const formulaAlternative = isSpreadsheetFormula(names)
    ? t("A text box for a spreadsheet formula, tested against example cells.")
    : t("A text box for a formula, tested against examples.");

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      <div className="flex flex-col gap-2">
        <label className="sr-only" htmlFor={inputId}>
          {isRegex ? t("Your pattern") : t("Your formula")}
        </label>

        <div className={cn(ACTIVITY_FIELD_CLASS, CODE_EDITOR_TEXT, "relative h-12 px-3")}>
          <span className="relative block h-12">
            <input
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              className={cn(
                CODE_INPUT_TEXT,
                "placeholder:text-muted-foreground min-w-0 bg-transparent outline-none",
              )}
              enterKeyHint="go"
              id={inputId}
              onChange={(event) => setPattern(event.target.value)}
              placeholder={isRegex ? undefined : formulaPlaceholder(names)}
              readOnly={isChecked}
              ref={fieldRef}
              spellCheck={false}
              value={pattern}
              {...kept}
            />
          </span>
        </div>

        <ActivitySnippetBar
          isDone={isChecked}
          label={t("Symbols")}
          onInsert={insert}
          snippets={inSolution(isRegex ? regexSnippets : formulaSnippets, fields.solution)}
        />
      </div>

      {fields.mode === "formula" ? (
        <FormulaExamples
          examples={fields.examples}
          results={shown ? formulaResults(fields, pattern) : null}
        />
      ) : (
        <RegexExamples fields={fields} results={shown?.regex ?? null} />
      )}

      {miss && <TryResult line={textFor(miss)} />}
      {isUntested && (
        <TryResult tone="neutral" word={t("Something went wrong. Please try again.")} />
      )}

      {phase === "answering" && (
        <ActivityBarAction
          busy={isTesting}
          disabled={!pattern.trim()}
          onPress={() => void test()}
          plays
        >
          {t({
            description: "Tries the pattern or formula the learner wrote on the examples.",
            message: "Test it",
          })}
        </ActivityBarAction>
      )}

      <ActivityTextAlternative>
        {isRegex
          ? t(
              "A text box for a regular expression, tested against examples that should and shouldn’t match.",
            )
          : formulaAlternative}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}

function RegexExamples({
  fields,
  results,
}: {
  fields: Extract<Fields, { mode: "regex" }>;
  results: RegexResults | null;
}) {
  const t = useExtracted();
  const tested = results?.status === "tested" ? results : null;

  return (
    <div className="grid grid-cols-2 gap-3">
      <RegexSampleList
        label={t({
          description: "Over the texts a pattern has to let through.",
          message: "These get in",
        })}
        results={tested?.shouldMatch ?? null}
        samples={fields.shouldMatch}
        shouldMatch
      />

      <RegexSampleList
        label={t({
          description: "Over the texts a pattern has to keep out.",
          message: "These stay out",
        })}
        results={tested?.shouldNotMatch ?? null}
        samples={fields.shouldNotMatch}
        shouldMatch={false}
      />
    </div>
  );
}
