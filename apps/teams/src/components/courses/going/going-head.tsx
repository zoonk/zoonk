"use client";

import { useDayWords } from "@/components/given/day";
import { HeadCount, HeadLine, ThingHead } from "@/components/look/thing-head";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { EverybodySheet } from "./everybody-sheet";
import { MOST_SEEN, type SeenProgress } from "./seen-progress";

/** How many have done it. More of them than the page shows are a press away, all by name. */
export function GoingHead({
  color,
  company,
  seen: { done, dueOn, isGoing, people, picture, title, today, trainingId },
}: {
  color: string | null;
  company: string;
  seen: SeenProgress;
}) {
  const t = useExtracted();
  const toDay = useDayWords(today);
  const [isOpen, setIsOpen] = useState(false);
  const isAhead = dueOn !== null && dueOn >= today;

  return (
    <ThingHead ground={{ company: color }} picture={picture} title={title}>
      {people > 0 ? (
        <HeadCount
          by={isAhead ? toDay(dueOn, "sentence") : undefined}
          done={done}
          open={people > MOST_SEEN ? { onClick: () => setIsOpen(true) } : undefined}
          total={people}
        />
      ) : (
        <HeadLine>
          {isGoing
            ? t({
                description:
                  "A course was just given to a very large group. It takes a few minutes.",
                message: "On its way",
              })
            : t({ description: "A course nobody was given.", message: "Nobody has it yet" })}
        </HeadLine>
      )}
      {people > 0 && isGoing && (
        <HeadLine>
          {t({
            description:
              "A course was just given to a very large group, and only some have it so far.",
            message: "Still reaching the others. It takes a few minutes.",
          })}
        </HeadLine>
      )}
      {isOpen && (
        <EverybodySheet
          company={company}
          onClose={() => setIsOpen(false)}
          title={title}
          today={today}
          trainingId={trainingId}
        />
      )}
    </ThingHead>
  );
}
