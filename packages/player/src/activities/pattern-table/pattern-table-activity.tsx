"use client";

import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { isolateRightToLeft } from "@zoonk/utils/right-to-left";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivityCheckQuestion } from "../_components/activity-check-question";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { expectedInteraction } from "../_utils/activity-expected";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { blankForms, commonStem, nextOpenBlank } from "./pattern-cells";
import { PatternRow } from "./pattern-row";

const filledSchema = z.record(z.string(), z.string());
const activeSchema = z.int().nonnegative().nullable();

type PatternTableProps = ActivityRendererProps<"patternTable">;

function expectedEndings(props: PatternTableProps): Record<string, string> {
  const { expected } = props;

  return expectedInteraction(expected, "assignment")?.pairs ?? {};
}

function WordHeader({
  forms,
  meaning,
  word,
}: {
  forms?: readonly string[];
  meaning?: string;
  word: string;
}) {
  return (
    <th className="px-2 pb-2 text-left align-bottom font-normal" scope="col">
      <span className="block text-base font-semibold">{word}</span>
      {meaning && <span className="text-muted-foreground block text-xs">{meaning}</span>}

      {/* Sizes the column for every form a blank can show and for its field, so checking moves no column. */}
      {forms && forms.length > 0 && (
        <span
          aria-hidden="true"
          className="invisible block h-0 overflow-hidden text-base font-semibold whitespace-nowrap"
        >
          {forms.map((form) => (
            <span className="block" key={form}>
              {form}
            </span>
          ))}
          <span className="block w-22" />
        </span>
      )}
    </th>
  );
}

function PatternTableHead({ fields }: { fields: PatternTableProps["content"]["fields"] }) {
  return (
    <thead>
      <tr className="border-border border-b">
        <td />
        <WordHeader meaning={fields.modelMeaning} word={fields.modelWord} />
        <WordHeader forms={blankForms(fields)} meaning={fields.newMeaning} word={fields.newWord} />
      </tr>
    </thead>
  );
}

export function PatternTableActivity(props: PatternTableProps) {
  const t = useExtracted();
  const { answer, content, labelId, onAnswerChange, phase } = props;
  const { fields } = content;
  const isChecked = phase === "checked";
  const blanks = fields.rows.flatMap((row, index) => (row.blank ? [index] : []));

  const [filled, setFilled] = usePracticeState<Record<string, string>>("filled", filledSchema, () =>
    answer?.kind === "assignment" ? answer.pairs : {},
  );

  const [active, setActive] = usePracticeState<number | null>("active", activeSchema, () =>
    nextOpenBlank({ blanks, current: null, filled }),
  );

  const activeRow = active === null ? null : fields.rows[active];
  const modelStem = commonStem(fields.rows.map((row) => row.model));
  const newStem = commonStem(fields.rows.map((row) => row.answer));
  const expected = expectedEndings(props);

  function choose(ending: string) {
    if (active === null) {
      return;
    }

    const next = { ...filled, [String(active)]: ending };
    const isComplete = blanks.every((row) => next[String(row)] !== undefined);

    setFilled(next);
    setActive(nextOpenBlank({ blanks, current: active, filled: next }) ?? active);
    onAnswerChange(isComplete ? { kind: "assignment", pairs: next } : null);
  }

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      <div className="bg-background rounded-xl py-3">
        <SidewaysScroll
          label={t("Forms of {model} and {word}", {
            model: fields.modelWord,
            word: fields.newWord,
          })}
        >
          <table className="w-full border-collapse text-base [&_tr>*:first-child]:ps-3 [&_tr>*:last-child]:pe-3">
            <PatternTableHead fields={fields} />

            <tbody className="divide-border divide-y">
              {fields.rows.map((row, index) => (
                <PatternRow
                  choices={fields.choices}
                  chosen={filled[String(index)] ?? null}
                  expected={isChecked ? (expected[String(index)] ?? null) : null}
                  isActive={!isChecked && active === index}
                  isChecked={isChecked}
                  key={`${row.label}-${row.model}`}
                  modelStem={modelStem}
                  newStem={newStem}
                  onSelect={() => setActive(index)}
                  row={row}
                />
              ))}
            </tbody>
          </table>
        </SidewaysScroll>
      </div>

      {/* Checked, the endings stay where they were with nothing to press, so the page holds still. */}
      {activeRow && (
        <div className="flex flex-col gap-2" inert={isChecked}>
          <ActivityCheckQuestion className={cn(isChecked && "invisible")} id={`${labelId}-endings`}>
            {t("Which ending does {person} take?", { person: activeRow.label })}
          </ActivityCheckQuestion>

          <ActivitySelectGrid
            className={cn(
              fields.choices.length > 3 ? "grid-cols-4" : "grid-cols-3",
              isChecked && "opacity-60",
            )}
            label={t("Endings for {person}", { person: activeRow.label })}
          >
            {fields.choices.map((choice) => (
              <ActivitySelectGridItem
                className="text-base"
                isSelected={!isChecked && filled[String(active)] === choice}
                key={choice}
                onToggle={() => choose(choice)}
              >
                {isolateRightToLeft(`-${choice}`)}
              </ActivitySelectGridItem>
            ))}
          </ActivitySelectGrid>
        </div>
      )}

      <ActivityTextAlternative>
        {t(
          "A table of {model} and {word}. {count, plural, one {# cell is} other {# cells are}} left for you to complete.",
          { count: blanks.length, model: fields.modelWord, word: fields.newWord },
        )}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
