"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { WritingCriteria } from "@zoonk/learn/writing/writing-criteria";
import { NextStepCard } from "@zoonk/learn/writing/writing-next-step";
import { WritingResultView } from "@zoonk/learn/writing/writing-result";
import { type DemoCriterionCard, type DemoWritingStory } from "./demo-writing-story";

/** A graded essay as its result opens: what changed since the last version, the next step, each criterion. */
export function DemoWritingResult({ writing }: { writing: DemoWritingStory }) {
  return (
    <div className="pt-2 pb-8">
      <WritingResultView
        eyebrow={writing.prompt.title}
        grade={writing.grade}
        prompt={writing.prompt}
        text={writing.text}
      />
    </div>
  );
}

/** A comment as the next step: the passage it's about and what would make it better. */
export function DemoCriterion({ card }: { card: DemoCriterionCard }) {
  return (
    <div className="pt-2 pb-8">
      <NextStepCard example={card.example} quote={card.quote} text={card.text} title={card.title} />
    </div>
  );
}

/** Criteria as the result lists them: each level, what the grader said, the passage and an example. */
export function DemoWritingCriterion({ grade }: { grade: WritingResult }) {
  return (
    <div className="pt-2 pb-8">
      <WritingCriteria grade={grade} step={{ kind: "done" }} />
    </div>
  );
}
