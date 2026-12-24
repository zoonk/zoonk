"use client";

import { getGivePath } from "@/lib/school-paths";
import { type TextToRead } from "@zoonk/core/schools/reading/reading-texts";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const STEPS = 5;

/** Where a text sits between the easiest and the hardest of the ones here. */
function toStep({ level, levels }: { level: number; levels: readonly number[] }): number {
  const [least, most] = [Math.min(...levels), Math.max(...levels)];
  return most === least ? 1 : 1 + Math.round(((level - least) / (most - least)) * (STEPS - 1));
}

function Difficulty({ step }: { step: number }) {
  const t = useExtracted();

  return (
    <span className="flex items-center gap-1">
      <span className="sr-only">
        {t({
          description: "How hard a text is to read, 1 the easiest.",
          message: "Difficulty {step, number} of {steps, number}",
          values: { step, steps: STEPS },
        })}
      </span>
      {Array.from({ length: STEPS }, (_, index) => (
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-3 rounded-full forced-color-adjust-none",
            index < step ? "bg-foreground" : "bg-surface-3",
          )}
          key={index}
        />
      ))}
    </span>
  );
}

/** What a class could read aloud, the easiest first. */
export function TextList({
  classId,
  subjectId,
  texts,
}: {
  classId: string;
  subjectId: string;
  texts: readonly TextToRead[];
}) {
  const t = useExtracted();
  const levels = texts.map(({ level }) => level);

  if (texts.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t({
          description: "No text to read aloud exists in the class's language and age.",
          message: "No texts for this class yet",
        })}
      </p>
    );
  }

  return (
    <ListGroup>
      {texts.map(({ author, id, language, level, title, words }) => (
        <ListRowLink href={getGivePath({ classId, subjectId, textId: id })} key={id}>
          <ListRowContent>
            <ListRowTitle lang={language}>{title}</ListRowTitle>
            {author && <ListRowDescription>{author}</ListRowDescription>}
          </ListRowContent>
          <ListRowTrailing className="gap-4">
            <span>{t("{words, number} words", { words })}</span>
            <Difficulty step={toStep({ level, levels })} />
          </ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
