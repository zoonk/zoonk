"use client";

import { MAX_BARS, MAX_NAME, type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { readBarValue } from "@zoonk/core/brands/lesson-drafts/draft-problems";
import { Button } from "@zoonk/ui/components/button";
import { FieldError } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { newBar } from "./new-screen";
import { type Tell } from "./use-problems";

const MAX_VALUE = 20;
const MIN_BARS = 2;

/** The bars as they're drawn, each with its own name and number to type. */
export function BarsScreen({
  language,
  onChange,
  screen: { bars },
  tell,
}: {
  language: string;
  onChange: (bars: ScreenOf<"bars">["bars"]) => void;
  screen: ScreenOf<"bars">;
  tell: Tell;
}) {
  const t = useExtracted();
  const numbers = bars.map(({ value }) => readBarValue({ language, value })?.number ?? 0);
  const most = Math.max(...numbers.map((number) => Math.abs(number)), 0);

  const edit = (id: string, change: Partial<(typeof bars)[number]>) =>
    onChange(bars.map((bar) => (bar.id === id ? { ...bar, ...change } : bar)));

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {bars.map(({ id, name, value }, index) => {
          const wrong = tell(`bars.${id}.name`) ?? tell(`bars.${id}.value`);
          const place = String(index + 1);

          return (
            <li className="flex flex-col gap-2" key={id}>
              <div className="flex items-center gap-2">
                <Input
                  aria-invalid={tell(`bars.${id}.name`) ? true : undefined}
                  aria-label={t("Name of bar {place}", { place })}
                  autoComplete="off"
                  className="min-w-0 flex-1"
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
                {bars.length > MIN_BARS && (
                  <Button
                    aria-label={t("Take out bar {place}", { place })}
                    edge="end"
                    onClick={() => onChange(bars.filter((bar) => bar.id !== id))}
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
      {bars.length < MAX_BARS && (
        <Button
          className="self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onChange([...bars, newBar()])}
          variant="ghost"
        >
          {t("Add a bar")}
        </Button>
      )}
    </div>
  );
}
