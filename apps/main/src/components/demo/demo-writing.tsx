"use client";

import { NextStepCard } from "@zoonk/learn/writing/writing-next-step";
import { WritingResultView } from "@zoonk/learn/writing/writing-result";
import { type DemoCriterionCard, type DemoWritingStory } from "./demo-writing-story";

/** A graded essay as its result opens: what changed since the last version, the next step, each criterion. */
export function DemoWritingResult({ writing }: { writing: DemoWritingStory }) {
  return (
    <div className="pt-2 pb-8" data-still-detail="[data-slot=writing-criteria]">
      <WritingResultView
        eyebrow={writing.prompt.title}
        grade={writing.grade}
        prompt={writing.prompt}
        text={writing.text}
      />
    </div>
  );
}

/** One criterion's comment: the passage it's about and what would make it better. */
export function DemoCriterion({ card }: { card: DemoCriterionCard }) {
  return (
    <div className="pt-2 pb-8" data-still-detail>
      <NextStepCard example={card.example} quote={card.quote} text={card.text} title={card.title} />
    </div>
  );
}
