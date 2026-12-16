"use client";

import { type MistakeAvailability } from "@zoonk/core/mistakes/contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ListGroup } from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { LessonsRow } from "../lessons/lessons-row";
import { MistakesRow } from "../mistakes/mistakes-row";

const PRACTICE_TITLE_ID = "today-practice-title";

/**
 * Under 72rem only: from there the sidebar's study links and the command palette hold the same ways
 * in.
 */
export function TodayPractice({
  className,
  lessons,
  lessonsHref,
  mistakes,
  mistakesHref,
  mockEntry,
  speakingEntry,
}: {
  className?: string;
  lessons: boolean;
  lessonsHref: string;
  /** Null leaves the notebook out: without a goal it has nothing to show until a mistake is in it. */
  mistakes: Pick<MistakeAvailability, "ready"> | null;
  mistakesHref: string;
  mockEntry?: React.ReactNode;
  speakingEntry?: React.ReactNode;
}) {
  const t = useExtracted();

  return (
    <PageSection
      aria-labelledby={PRACTICE_TITLE_ID}
      className={cn("has-[[data-list]:empty]:hidden min-[72rem]:hidden", className)}
      data-slot="today-practice"
    >
      <PageSectionHeader>
        <PageSectionTitle id={PRACTICE_TITLE_ID}>{t("Practice anytime")}</PageSectionTitle>
      </PageSectionHeader>

      <ListGroup>
        {mockEntry}
        {speakingEntry}
        {mistakes && <MistakesRow availability={mistakes} href={mistakesHref} />}
        {lessons && <LessonsRow href={lessonsHref} />}
      </ListGroup>
    </PageSection>
  );
}
