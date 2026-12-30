"use client";

import {
  MAX_NAME,
  MAX_SOURCE,
  type ScreenOf,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { readBarValue } from "@zoonk/core/brands/lesson-drafts/draft-problems";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { Button } from "@zoonk/ui/components/button";
import { FieldError } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Textarea } from "@zoonk/ui/components/textarea";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { TextField } from "../changes/text-field";
import { newBar } from "./new-screen";
import { type Tell } from "./use-problems";

const MAX_VALUE = 20;

/** The bars as they're drawn, each with its own name and number to type. */
export function BarsScreen({
  language,
  onChange,
  screen: { bars, source },
  tell,
}: {
  language: string;
  onChange: (change: Partial<Pick<ScreenOf<"bars">, "bars" | "source">>) => void;
  screen: ScreenOf<"bars">;
  tell: Tell;
}) {
  const t = useExtracted();
  const numbers = bars.map(({ value }) => readBarValue({ language, value })?.number ?? 0);
  const most = Math.max(...numbers.map((number) => Math.abs(number)), 0);

  const edit = (id: string, change: Partial<(typeof bars)[number]>) =>
    onChange({ bars: bars.map((bar) => (bar.id === id ? { ...bar, ...change } : bar)) });

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {bars.map(({ id, name, value }, index) => {
          const wrong = tell(`bars.${id}.name`) ?? tell(`bars.${id}.value`);
          const place = String(index + 1);

          return (
            <li className="flex flex-col gap-2" key={id}>
              <div className="flex items-start gap-2">
                <Textarea
                  aria-invalid={tell(`bars.${id}.name`) ? true : undefined}
                  aria-label={t("Name of bar {place}", { place })}
                  autoComplete="off"
                  className="min-h-control min-w-0 flex-1"
                  lang={language}
                  maxLength={MAX_NAME}
                  onChange={(event) => edit(id, { name: event.target.value })}
                  placeholder={
                    index === 0
                      ? t({
                          description: "Example of a bar's name in a chart, before a number.",
                          message: "With reminders",
                        })
                      : t({
                          description: "Example of another bar's name in a chart, before a number.",
                          message: "Without",
                        })
                  }
                  value={name}
                />
                <Input
                  aria-invalid={tell(`bars.${id}.value`) ? true : undefined}
                  aria-label={t("Number of bar {place}", { place })}
                  autoComplete="off"
                  className="w-24 text-end tabular-nums"
                  maxLength={MAX_VALUE}
                  onChange={(event) => edit(id, { value: event.target.value })}
                  placeholder={index === 0 ? "80%" : "35%"}
                  value={value}
                />
                {bars.length > PAGE_LESSON_LIMITS.minBars && (
                  <Button
                    aria-label={t("Take out bar {place}", { place })}
                    edge="end"
                    onClick={() => onChange({ bars: bars.filter((bar) => bar.id !== id) })}
                    size="icon"
                    variant="ghost"
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                )}
              </div>
              <Meter className="h-2">
                <MeterFill
                  className="bg-success"
                  share={most > 0 ? Math.abs(numbers[index] ?? 0) / most : 0}
                />
              </Meter>
              {wrong && <FieldError>{wrong}</FieldError>}
            </li>
          );
        })}
      </ul>
      {tell("bars") && <FieldError>{tell("bars")}</FieldError>}
      {bars.length < PAGE_LESSON_LIMITS.bars && (
        <Button
          className="self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onChange({ bars: [...bars, newBar()] })}
          variant="ghost"
        >
          {t("Add a bar")}
        </Button>
      )}
      <TextField
        label={t({
          description: "Asks where the numbers in a small bar chart come from.",
          message: "Who counted, and when?",
        })}
        maxLength={MAX_SOURCE}
        onChange={(next) => onChange({ source: next })}
        placeholder={t({
          description: "Example of where a company's numbers in a chart come from.",
          message: "Our customers, 2026",
        })}
        problem={tell("source")}
        value={source}
      />
    </div>
  );
}
