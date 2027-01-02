"use client";

import { type LessonMap } from "@zoonk/core/library/lessons/lesson-map";
import { LessonIconImage } from "@zoonk/learn/_components/lesson-icon";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { useEscapeCancel } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { isolateRightToLeft } from "@zoonk/utils/right-to-left";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { useState } from "react";

type MapIdea = LessonMap["ideas"][number];

function OpeningMapIdea({
  idea,
  number,
  onOpenChange,
  open,
  total,
}: {
  idea: MapIdea;
  number: number;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  total: number;
}) {
  const t = useExtracted();

  const position = t({
    description:
      "Above a lesson screen: which of the lesson map's ideas the screen teaches, such as 'Idea 2 of 4'.",
    message: "Idea {current} of {total}",
    values: { current: String(number), total: String(total) },
  });

  return (
    <Collapsible onOpenChange={onOpenChange} open={open}>
      <CollapsibleTrigger
        className={cn(LIST_ROW_INTERACTIVE_CLASS, "min-h-12 @max-[16rem]/ideas:gap-2")}
      >
        <ListRowLeading
          aria-hidden="true"
          className="bg-muted size-8 rounded-full font-mono text-sm tabular-nums @max-[16rem]/ideas:size-5"
        >
          {number}
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>
            {idea.label ? isolateRightToLeft(keepSpacedMarks(idea.label)) : position}
          </ListRowTitle>
          {idea.label && <span className="sr-only">{position}</span>}
        </ListRowContent>
        {idea.icon && (
          <LessonIconImage
            className="hidden size-8 self-center @[16rem]/ideas:block"
            icon={idea.icon}
            size={32}
          />
        )}
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <p className="text-muted-foreground pb-4 text-sm wrap-anywhere @[16rem]/ideas:ps-11">
          {idea.about && isolateRightToLeft(keepSpacedMarks(idea.about))}
        </p>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function OpeningMap({ ideas }: { ideas: readonly MapIdea[] }) {
  const t = useExtracted();
  const [expanded, setExpanded] = useState<number | null>(null);
  useEscapeCancel(() => setExpanded(null), { enabled: expanded !== null });

  if (ideas.some((idea) => !idea.about?.trim())) {
    return null;
  }

  return (
    <section className="@container/ideas flex w-full flex-col gap-2" data-slot="opening-map">
      <h2 className="text-base font-semibold">
        {t({
          description: "Heading above the ideas on a lesson's opening screen.",
          message: "What you’ll learn in this lesson",
        })}
      </h2>
      <ListGroup>
        {ideas.map((idea, index) => (
          <OpeningMapIdea
            idea={idea}
            key={idea.text}
            number={index + 1}
            onOpenChange={(open) => setExpanded(open ? index : null)}
            open={expanded === index}
            total={ideas.length}
          />
        ))}
      </ListGroup>
    </section>
  );
}
