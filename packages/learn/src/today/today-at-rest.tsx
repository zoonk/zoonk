import { Page, PageHeader, PageHeaderContent, PageTitle } from "../_components/page";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { TodayStatusClause, TodayStatusLine, TodayStatusSentence } from "./today-status-line";

export { TodayPractice } from "./today-practice";

/**
 * The learner's buddy over a title: asleep on a day off and while a goal is paused, awake on a
 * return with no goal, cheering over a plan that's ready.
 */
export function TitleBuddy({
  buddy,
  expression,
  sleeping = false,
}: {
  buddy: LearnBuddy | null;
  expression?: React.ComponentProps<typeof BuddyArt>["expression"];
  sleeping?: boolean;
}) {
  return (
    <BuddyArt
      buddy={buddy}
      className="mb-1 [--buddy-height:7.5rem]"
      expression={sleeping ? "sleepy" : expression}
      fit="ink"
    />
  );
}

export function TodayPageHeader({ art, title }: { art?: React.ReactNode; title: string }) {
  return (
    <PageHeader>
      <PageHeaderContent className="w-full">
        {art}
        <PageTitle>{title}</PageTitle>
      </PageHeaderContent>
    </PageHeader>
  );
}

/** Pausing a goal never swaps the page for another. */
/** `bottomBar` is the state's `BottomBar`, with its one way on. */
export function TodayAtRest({
  banner = null,
  bottomBar,
  clause,
  detail,
  icon,
  sentence,
  title,
}: {
  banner?: React.ReactNode;
  bottomBar: React.ReactNode;
  clause?: string;
  detail?: React.ReactNode;
  icon: React.ReactNode;
  sentence: string;
  title: string;
}) {
  return (
    <Page className="gap-5" data-slot="today-goal-at-rest">
      {banner}
      <TodayPageHeader title={title} />

      <div className="flex flex-col gap-4">
        <TodayStatusLine icon={icon}>
          <TodayStatusSentence>{sentence}</TodayStatusSentence>
          {clause && <TodayStatusClause>{clause}</TodayStatusClause>}
        </TodayStatusLine>

        {detail}
      </div>

      {bottomBar}
    </Page>
  );
}
