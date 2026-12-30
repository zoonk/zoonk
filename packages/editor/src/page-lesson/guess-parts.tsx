"use client";

import { MAX_LINE, type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { useExtracted } from "next-intl";
import { TextField } from "../changes/text-field";
import { type Tell } from "./use-problems";

type Guess = ScreenOf<"try"> | ScreenOf<"which">;

export function pickRight<Option extends { id: string; isCorrect: boolean }>(
  options: readonly Option[],
  id: string,
): Option[] {
  return options.map((option) => ({ ...option, isCorrect: option.id === id }));
}

export const rightOf = ({ options }: Guess) =>
  options.find(({ isCorrect }) => isCorrect)?.id ?? null;

export function Reveal({
  example,
  onChange,
  tell,
  value,
}: {
  example: string;
  onChange: (reveal: string) => void;
  tell: Tell;
  value: string;
}) {
  const t = useExtracted();

  return (
    <TextField
      isLong
      label={t({
        description: "Over what people read once they answered a question in a lesson.",
        message: "What they read after",
      })}
      maxLength={MAX_LINE}
      onChange={onChange}
      placeholder={example}
      problem={tell("reveal")}
      value={value}
    />
  );
}
