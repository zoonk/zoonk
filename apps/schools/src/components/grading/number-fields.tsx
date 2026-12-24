"use client";

import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type NumberScale } from "./grading-view";

type Band = { from: string; id: string; label: string };

export type NumberDraft = {
  bands: Band[];
  better: NumberScale["better"];
  max: string;
  min: string;
  pass: string;
  step: string;
  /** The top the letters and the pass mark were said for. */
  top: string;
};

const STEPS = ["1", "0.5", "0.25", "0.1", "0.01"];
const MAX_LABEL = 40;

export const STARTING_NUMBERS: NumberDraft = {
  bands: [],
  better: "higher",
  max: "100",
  min: "0",
  pass: "50",
  step: "1",
  top: "100",
};

const toText = (value: number | undefined) => (value === undefined ? "" : String(value));
/** A typed "7,5" is the same mark. */
const toNumber = (text: string) => Number(text.replace(",", "."));
export const isNumber = (text: string) => text.trim() !== "" && Number.isFinite(toNumber(text));

export function toNumberDraft(scale: NumberScale): NumberDraft {
  return {
    bands: (scale.bands ?? []).map(({ from, label }) => ({ from: String(from), id: label, label })),
    better: scale.better,
    max: String(scale.max),
    min: String(scale.min),
    pass: toText(scale.pass),
    step: String(scale.step),
    top: String(scale.max),
  };
}

export function toNumberScale({ bands, better, max, min, pass, step }: NumberDraft) {
  const named = bands
    .filter(({ from, label }) => label.trim() && isNumber(from))
    .map(({ from, label }) => ({ from: toNumber(from), label: label.trim() }));

  return {
    // The best first, which on a scale turned upside down is the lowest number.
    bands:
      named.length > 0
        ? named.toSorted((a, b) => (better === "higher" ? b.from - a.from : a.from - b.from))
        : undefined,
    better,
    kind: "number" as const,
    max: toNumber(max),
    min: toNumber(min),
    pass: isNumber(pass) ? toNumber(pass) : undefined,
    step: toNumber(step),
  };
}

const TENTHS = 10;

/** Marks up to 100 that now go up to 10 keep their meaning: A from 90 is A from 9. */
function followTop(draft: NumberDraft): NumberDraft {
  const [before, after] = [toNumber(draft.top), toNumber(draft.max)];

  if (!isNumber(draft.max) || before <= 0 || after <= 0) {
    return draft;
  }

  const move = (text: string) =>
    isNumber(text)
      ? String(Math.round(((toNumber(text) * after) / before) * TENTHS) / TENTHS)
      : text;

  return {
    ...draft,
    bands: draft.bands.map((band) => ({ ...band, from: move(band.from) })),
    pass: move(draft.pass),
    top: draft.max,
  };
}

export function NumberFields({
  draft,
  onChange,
}: {
  draft: NumberDraft;
  onChange: (draft: NumberDraft) => void;
}) {
  const t = useExtracted();
  const ids = { better: useId(), max: useId(), min: useId(), pass: useId(), step: useId() };
  const set = (next: Partial<NumberDraft>) => onChange({ ...draft, ...next });

  const setBand = (id: string, next: Partial<Band>) =>
    set({ bands: draft.bands.map((band) => (band.id === id ? { ...band, ...next } : band)) });

  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <Field>
          <FieldLabel htmlFor={ids.min}>
            {t({ description: "The smallest number a mark can be.", message: "Lowest" })}
          </FieldLabel>
          <Input
            id={ids.min}
            inputMode="decimal"
            onChange={(event) => set({ min: event.target.value })}
            required
            value={draft.min}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={ids.max}>
            {t({ description: "The largest number a mark can be.", message: "Highest" })}
          </FieldLabel>
          <Input
            id={ids.max}
            inputMode="decimal"
            onBlur={() => draft.max !== draft.top && onChange(followTop(draft))}
            onChange={(event) => set({ max: event.target.value })}
            required
            value={draft.max}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={ids.step}>
            {t({
              description: "The smallest difference between two marks, such as 0.5.",
              message: "In steps of",
            })}
          </FieldLabel>
          <NativeSelect
            className="w-full"
            id={ids.step}
            onChange={(event) => set({ step: event.target.value })}
            value={draft.step}
          >
            {[...new Set([draft.step, ...STEPS])].map((step) => (
              <NativeSelectOption key={step} value={step}>
                {step}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field className="col-span-2">
          <FieldLabel htmlFor={ids.better}>{t("The best grade is")}</FieldLabel>
          <NativeSelect
            className="w-full"
            id={ids.better}
            onChange={(event) =>
              set({ better: event.target.value === "lower" ? "lower" : "higher" })
            }
            value={draft.better}
          >
            <NativeSelectOption value="higher">{t("The highest number")}</NativeSelectOption>
            <NativeSelectOption value="lower">{t("The lowest number")}</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor={ids.pass}>
            {t({ description: "The mark from which a student passes.", message: "To pass" })}
          </FieldLabel>
          <Input
            id={ids.pass}
            inputMode="decimal"
            onChange={(event) => set({ pass: event.target.value })}
            value={draft.pass}
          />
        </Field>
      </div>
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">
          {t({ description: "Letters shown for a number, such as A from 90.", message: "Letters" })}
        </legend>
        {draft.bands.map(({ from, id, label }, index) => (
          <div className="flex items-center gap-2" key={id}>
            <Input
              aria-label={t("Letter {number}", { number: String(index + 1) })}
              className="w-24"
              maxLength={MAX_LABEL}
              onChange={(event) => setBand(id, { label: event.target.value })}
              value={label}
            />
            <span className="text-muted-foreground text-sm">
              {draft.better === "higher"
                ? t({
                    description: "Between a letter and the lowest mark that earns it: “A from 90”.",
                    message: "from",
                  })
                : t({
                    description:
                      "Between a letter and the highest mark that earns it: “A up to 1.5”.",
                    message: "up to",
                  })}
            </span>
            <Input
              aria-label={t("The number for {letter}", { letter: label })}
              inputMode="decimal"
              onChange={(event) => setBand(id, { from: event.target.value })}
              value={from}
            />
            <Button
              aria-label={t("Remove {name}", { name: label })}
              edge="end"
              onClick={() => set({ bands: draft.bands.filter((band) => band.id !== id) })}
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
            set({
              bands: [
                ...draft.bands,
                { from: "", id: `new-${draft.bands.length}-${Date.now()}`, label: "" },
              ],
            })
          }
          size="sm"
          variant="outline"
        >
          {t("Add a letter")}
        </Button>
      </fieldset>
    </>
  );
}
