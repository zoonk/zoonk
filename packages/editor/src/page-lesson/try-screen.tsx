"use client";

import { MAX_GUESSES, type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { Button } from "@zoonk/ui/components/button";
import { FieldError } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { RadioGroup, RadioGroupItem } from "@zoonk/ui/components/radio-group";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Reveal, pickRight, rightOf } from "./guess-parts";
import { newGuess } from "./new-screen";
import { type Tell } from "./use-problems";

const MIN_GUESSES = 2;

export function TryScreen({
  language,
  onChange,
  screen,
  tell,
}: {
  language: string;
  onChange: (change: Partial<Pick<ScreenOf<"try">, "options" | "reveal">>) => void;
  screen: ScreenOf<"try">;
  tell: Tell;
}) {
  const t = useExtracted();
  const { options, reveal } = screen;

  const examples = [
    t({
      description: "Example of a right answer to “How many invoices get paid late?”.",
      message: "About half",
    }),
    t({
      description: "Example of a wrong answer to “How many invoices get paid late?”.",
      message: "1 in 10",
    }),
    t({
      description: "Example of another wrong answer to “How many invoices get paid late?”.",
      message: "Almost none",
    }),
  ];

  return (
    <div className="flex flex-col gap-5">
      <RadioGroup
        aria-label={t("The right answer")}
        className="gap-2"
        onValueChange={(id: string) => onChange({ options: pickRight(options, id) })}
        value={rightOf(screen)}
      >
        {options.map(({ id, isCorrect, text }, index) => {
          const place = String(index + 1);
          const wrong = tell(`options.${id}.text`);

          return (
            <div className="flex flex-col gap-1.5" key={id}>
              <div
                className={cn(
                  "flex items-center gap-3 rounded-xl border ps-4 pe-1.5",
                  isCorrect && "bg-selected-tint",
                )}
              >
                <RadioGroupItem aria-label={t("Answer {place} is right", { place })} value={id} />
                <Input
                  aria-invalid={wrong ? true : undefined}
                  aria-label={t({
                    description: "[answer-number] One of the answers to a question, by its number.",
                    message: "Answer {place}",
                    values: { place },
                  })}
                  autoComplete="off"
                  className="border-0 bg-transparent px-0"
                  lang={language}
                  maxLength={PAGE_LESSON_LIMITS.optionWords}
                  onChange={(event) =>
                    onChange({
                      options: options.map((option) =>
                        option.id === id ? { ...option, text: event.target.value } : option,
                      ),
                    })
                  }
                  placeholder={examples[index]}
                  value={text}
                />
                {options.length > MIN_GUESSES && (
                  <Button
                    aria-label={t("Take out answer {place}", { place })}
                    onClick={() => onChange({ options: options.filter((row) => row.id !== id) })}
                    size="icon"
                    variant="ghost"
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                )}
              </div>
              {wrong && <FieldError>{wrong}</FieldError>}
            </div>
          );
        })}
      </RadioGroup>
      {tell("options") && <FieldError>{tell("options")}</FieldError>}
      {options.length < MAX_GUESSES && (
        <Button
          className="self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onChange({ options: [...options, newGuess()] })}
          variant="ghost"
        >
          {t("Add an answer")}
        </Button>
      )}
      <Reveal
        example={t({
          description:
            "Example of what people read once they guessed how many invoices get paid late.",
          message: "About half. Most of them only needed a nudge.",
        })}
        onChange={(value) => onChange({ reveal: value })}
        tell={tell}
        value={reveal}
      />
    </div>
  );
}
