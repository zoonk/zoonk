"use client";

import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { type Draft, type Thing } from "./giving";

const YEAR = 12;
const EVERY_MONTHS: readonly number[] = [3, 6, YEAR, 24, 36];

function GiveAgain({
  everyMonths,
  onChange,
}: {
  everyMonths: number | null;
  onChange: (everyMonths: number | null) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col">
      <SwitchSettingRow
        checked={everyMonths !== null}
        label={t({
          description: "A switch: people take a course again every so many months.",
          message: "Do it again",
        })}
        onCheckedChange={(checked) => onChange(checked ? YEAR : null)}
      />
      {everyMonths !== null && (
        <NativeSelect
          aria-label={t({
            description: "How often people take a course again.",
            message: "How often",
          })}
          onChange={(event) => onChange(Number(event.target.value))}
          value={String(everyMonths)}
        >
          {[...new Set([...EVERY_MONTHS, everyMonths])]
            .toSorted((a, b) => a - b)
            .map((months) => (
              <NativeSelectOption key={months} value={String(months)}>
                {months % YEAR === 0
                  ? t("{count, plural, one {Every year} other {Every # years}}", {
                      count: months / YEAR,
                    })
                  : t("{count, plural, one {Every month} other {Every # months}}", {
                      count: months,
                    })}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      )}
    </div>
  );
}

/** What few need when they give something, behind one quiet word. */
export function GiveMore({
  draft,
  isUndecided,
  linkButton,
  onChange,
  thing,
  withPractice,
}: {
  draft: Draft;
  /** Gives it with a link for a group chat, while it's for people a link can bring. */
  linkButton: React.ReactNode;
  /** Its law has more than one schedule, and nobody said which is the company's. */
  isUndecided: boolean;
  onChange: (change: Partial<Draft>) => void;
  thing: Thing;
  withPractice: boolean;
}) {
  const t = useExtracted();
  // A course or a practice can come back every so many months.
  const withAgain = thing.kind === "training" || thing.kind === "situation";

  if (!withAgain && !withPractice && !linkButton) {
    return null;
  }

  return (
    <QuietDisclosure
      label={t({
        description:
          "[other-options] A menu or section of other options and links, like an app’s “More” menu.",
        message: "More",
      })}
    >
      {withAgain && (
        <GiveAgain
          everyMonths={draft.everyMonths}
          onChange={(everyMonths) => onChange({ everyMonths })}
        />
      )}
      {isUndecided && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under a switch that repeats a course, for a law with different dates by a company's size. The question “Which is yours?” is on the course's page.",
            message: "The law’s own dates come once you say which is yours, on its page.",
          })}
        </p>
      )}
      {withPractice && (
        <SwitchSettingRow
          checked={draft.showOne}
          label={t({
            description:
              "A switch: each person is asked to show whoever leads them one practice, which they pick.",
            message: "Ask each one to show me a practice they pick",
          })}
          onCheckedChange={(showOne) => onChange({ showOne })}
        />
      )}
      {linkButton}
    </QuietDisclosure>
  );
}
