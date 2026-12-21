"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { WritingCriterionRows } from "@zoonk/learn/writing/writing-criteria";
import { WritingFixCard } from "@zoonk/learn/writing/writing-fix";
import { getWalkScreens } from "@zoonk/learn/writing/writing-walk";
import { WritingWalkScreen } from "@zoonk/learn/writing/writing-walk-screens";
import { type DemoCriterionCard, type DemoWritingStory } from "./demo-writing-story";

/** A graded essay as its result opens: the first screen of its walk. */
export function DemoWritingResult({ writing }: { writing: DemoWritingStory }) {
  const [first = "everything"] = getWalkScreens(writing.grade);

  return (
    <div className="pt-2 pb-8">
      <WritingWalkScreen
        grade={writing.grade}
        prompt={writing.prompt}
        screen={first}
        text={writing.text}
      />
    </div>
  );
}

/** A comment as the next step: the passage it's about and what would make it better. */
export function DemoCriterion({ card }: { card: DemoCriterionCard }) {
  return (
    <div className="pt-2 pb-8">
      <WritingFixCard
        example={card.example}
        quote={card.quote}
        text={card.text}
        title={card.title}
      />
    </div>
  );
}

/** Criteria as the full feedback lists them, opened: each level, the comment, the passage and an example. */
export function DemoWritingCriterion({ grade }: { grade: WritingResult }) {
  return (
    <div className="pt-2 pb-8">
      <ListGroup>
        <WritingCriterionRows grade={grade} open="all" />
      </ListGroup>
    </div>
  );
}
