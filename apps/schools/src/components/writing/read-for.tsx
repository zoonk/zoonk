"use client";

import { type HandIn } from "@zoonk/core/schools/work/see-hand-in";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted } from "next-intl";

/** What the teacher reads a text for, one press away while they write. */
export function ReadFor({ points }: { points: NonNullable<HandIn["readFor"]> }) {
  const t = useExtracted();

  if (points.length === 0) {
    return null;
  }

  return (
    <QuietDisclosure
      label={t({
        description: "Opens, for a student writing a text, what their teacher will look at in it.",
        message: "What your teacher looks for",
      })}
    >
      <dl className="max-w-column flex flex-col gap-3 pt-3">
        {points.map(({ criterion, description, id }) => (
          <div className="flex flex-col gap-0.5" key={id}>
            <dt className="text-sm font-medium">{criterion}</dt>
            <dd className="text-muted-foreground text-sm leading-5">{description}</dd>
          </div>
        ))}
      </dl>
    </QuietDisclosure>
  );
}
