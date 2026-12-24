"use client";

import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type LevelScale } from "./grading-view";

type Level = { id: string; label: string; saved: Record<string, string> | null };
export type LevelDraft = { levels: Level[]; pass: string };
const MAX_LABEL = 40;
const FEWEST_LEVELS = 2;

/** Three words to start from, for a school that marks with none yet. */
export function useStartingLevels(): LevelDraft {
  const t = useExtracted();

  return {
    levels: [
      t({
        description: "The lowest of three words a teacher marks with.",
        message: "Not there yet",
      }),
      t({
        description: "The middle of three words a teacher marks with.",
        message: "Nearly there",
      }),
      t({ description: "The highest of three words a teacher marks with.", message: "Can do it" }),
    ].map((label, index) => ({ id: `level-${index + 1}`, label, saved: null })),
    pass: "level-2",
  };
}

export function toLevelDraft({
  scale,
  locale,
}: {
  locale: string;
  scale: Pick<LevelScale, "levels" | "pass">;
}): LevelDraft {
  return {
    levels: scale.levels.map(({ key, label }) => ({
      id: key,
      label: label[locale] ?? Object.values(label)[0] ?? "",
      saved: label,
    })),
    pass: scale.pass ?? "",
  };
}

export function toLevelScale({
  draft: { levels, pass },
  locale,
}: {
  draft: LevelDraft;
  locale: string;
}) {
  const named = levels.filter(({ label }) => label.trim());

  return {
    kind: "levels" as const,
    levels: named.map(({ id, label, saved }, index) => ({
      key: id,
      // Words nobody touched keep every language they were in.
      label:
        saved && (saved[locale] ?? Object.values(saved)[0]) === label
          ? saved
          : { [locale]: label.trim() },
      value: index + 1,
    })),
    pass: named.some(({ id }) => id === pass) ? pass : undefined,
  };
}

export const hasEnoughLevels = ({ levels }: LevelDraft): boolean =>
  levels.filter(({ label }) => label.trim()).length >= FEWEST_LEVELS;

export function LevelFields({
  decides = true,
  draft,
  onChange,
}: {
  /** Off for levels nobody passes by, such as a habit of work's. */
  decides?: boolean;
  draft: LevelDraft;
  onChange: (draft: LevelDraft) => void;
}) {
  const t = useExtracted();
  const passId = useId();

  return (
    <>
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("From the lowest to the highest")}</legend>
        {draft.levels.map(({ id, label }, index) => (
          <div className="flex items-center gap-2" key={id}>
            <Input
              aria-label={t("Level {number}", { number: String(index + 1) })}
              maxLength={MAX_LABEL}
              onChange={(event) =>
                onChange({
                  ...draft,
                  levels: draft.levels.map((level) =>
                    level.id === id ? { ...level, label: event.target.value } : level,
                  ),
                })
              }
              value={label}
            />
            <Button
              aria-label={t("Remove {name}", { name: label })}
              disabled={draft.levels.length <= FEWEST_LEVELS}
              edge="end"
              onClick={() =>
                onChange({ ...draft, levels: draft.levels.filter((level) => level.id !== id) })
              }
              size="icon-sm"
              variant="ghost"
            >
              <XIcon aria-hidden="true" />
            </Button>
          </div>
        ))}
        <Button
          className="self-start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() =>
            onChange({
              ...draft,
              levels: [...draft.levels, { id: `level-${Date.now()}`, label: "", saved: null }],
            })
          }
          size="sm"
          variant="outline"
        >
          {t({
            description: "Adds one more word to a scale, such as “Excellent”.",
            message: "Add one",
          })}
        </Button>
      </fieldset>
      {decides && (
        <Field>
          <FieldLabel htmlFor={passId}>
            {t({ description: "The mark from which a student passes.", message: "To pass" })}
          </FieldLabel>
          <NativeSelect
            className="w-full"
            id={passId}
            onChange={(event) => onChange({ ...draft, pass: event.target.value })}
            value={draft.pass}
          >
            <NativeSelectOption value="">{t("Doesn’t decide who passes")}</NativeSelectOption>
            {draft.levels
              .filter(({ label }) => label.trim())
              .map(({ id, label }) => (
                <NativeSelectOption key={id} value={id}>
                  {label}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        </Field>
      )}
    </>
  );
}
