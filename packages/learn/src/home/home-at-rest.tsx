import { Page, PageHeader, PageHeaderContent, PageTitle } from "../_components/page";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { AllStagesLink } from "./all-stages-link";

/**
 * The learner's buddy over a title: asleep while a goal is paused, awake on a return with no goal,
 * cheering over a plan that's ready.
 */
export function TitleBuddy({
  buddy,
  sleeping = false,
}: {
  buddy: LearnBuddy | null;
  sleeping?: boolean;
}) {
  return (
    <BuddyArt
      buddy={buddy}
      className="mb-1 [--buddy-height:7.5rem]"
      expression={sleeping ? "sleepy" : undefined}
      fit="ink"
    />
  );
}

export function HomePageHeader({ art, title }: { art?: React.ReactNode; title: string }) {
  return (
    <PageHeader>
      <PageHeaderContent className="w-full">
        {art}
        <PageTitle>{title}</PageTitle>
      </PageHeaderContent>
    </PageHeader>
  );
}

/** Learn with nothing to study now, such as a paused goal: the buddy, what's so and one way on. */
export function HomeAtRest({
  banner = null,
  bottomBar,
  buddy,
  hasStages = false,
  sleeping,
  title,
}: {
  banner?: React.ReactNode;
  bottomBar: React.ReactNode;
  buddy: LearnBuddy | null;
  /** Leads to the goal's stages, where it can be renamed or archived without resuming it. */
  hasStages?: boolean;
  sleeping?: boolean;
  title: string;
}) {
  return (
    <Page className="gap-5" data-slot="home-at-rest">
      {banner}
      <HomePageHeader art={<TitleBuddy buddy={buddy} sleeping={sleeping} />} title={title} />
      {hasStages && <AllStagesLink className="self-start" />}
      {bottomBar}
    </Page>
  );
}
