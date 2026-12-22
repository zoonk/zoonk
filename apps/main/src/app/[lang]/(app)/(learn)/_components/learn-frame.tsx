import {
  FRAME_COLUMN_CLASS,
  LearnShell,
  LearnShellContent,
  LearnSkipLink,
} from "@zoonk/learn/shell/learn-shell";
import { LearnTabRootBar } from "@zoonk/learn/shell/tab-root-bar";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";
import { MainMissionDone } from "@zoonk/learner-web/components/learn/main-mission-done";
import { LearnerSeedChannel } from "@zoonk/learner-web/components/learner/learner-seed-provider";
import { UsageDataNotice } from "@zoonk/learner-web/components/usage-data/usage-data-notice";
import { TabMissionsProvider } from "@zoonk/learner-web/lib/learn/tab-missions-provider";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { LearnBarEnd } from "./learn-bar-end";
import { LearnGoalMenu } from "./learn-goal-menu";
import { LearnAppSidebar } from "./learn-sidebar";
import { LearnBarSearch } from "./learn-sidebar-links";
import {
  AppPageHistory,
  LearnBottomTabs,
  LearnFrameMain,
  LearnSideTabs,
  TabRootOnly,
} from "./learn-tab-navigation";

async function SkipToContent() {
  const t = await getExtracted();
  return <LearnSkipLink>{t("Skip to content")}</LearnSkipLink>;
}

/** What the app gives someone without a session, who has no goal, tabs or account of their own. */
export type FrameVisitor = {
  /** Ends the bar. */
  bar: React.ReactNode;
  /** Starts the sidebar's footer. */
  start?: React.ReactNode;
};

function LearnTopBar({ visitor }: { visitor: React.ReactNode }) {
  return (
    <TabRootOnly>
      <LearnTabRootBar
        end={<LearnBarEnd visitor={visitor} />}
        start={<LearnGoalMenu visitor={<LearnBarSearch edge="start" />} />}
      />
    </TabRootOnly>
  );
}

/**
 * The frame's bar's height where a page's aside reaches up beside it: on a computer, where the bar
 * holds nothing and keeps only its 12px top room and hairline. The second rule is the first
 * paint's, before the path is known (`TabRootOnly`).
 */
const FRAME_BAR_VAR_CLASS = cn(
  "[--frame-bar:0px] [&:has(>[data-slot=learn-frame-bar])]:[--frame-bar:calc(0.75rem+1px)]",
  "[&:has(>div>[data-slot=learn-frame-bar]):not(:has([data-slot=learn-shell-main]_[data-slot=page-top-bar]))]:[--frame-bar:calc(0.75rem+1px)]",
);

function LearnFrameProviders({ children }: { children: React.ReactNode }) {
  return (
    <LearnerSeedChannel>
      <MainLearnProvider>
        <MainMissionDone>
          <TabMissionsProvider>{children}</TabMissionsProvider>
        </MainMissionDone>
      </MainLearnProvider>
    </LearnerSeedChannel>
  );
}

/**
 * The learner comes from the learner summary: a private section reads it with the page, so a hard
 * load paints it with the page. The static shell and every prefetch draw the neutral look until then.
 */
export function LearnFrame({
  children,
  visitor,
}: {
  children: React.ReactNode;
  visitor: FrameVisitor;
}) {
  return (
    <LearnFrameProviders>
      <LearnShell className="overflow-x-clip">
        <SkipToContent />
        <LearnAppSidebar tabs={<LearnSideTabs />} visitorStart={visitor.start} />

        <LearnShellContent className={FRAME_BAR_VAR_CLASS}>
          <UsageDataNotice className={FRAME_COLUMN_CLASS} />
          <LearnTopBar visitor={visitor.bar} />
          <LearnFrameMain>{children}</LearnFrameMain>
          <LearnBottomTabs />
        </LearnShellContent>

        <AppPageHistory />
      </LearnShell>
    </LearnFrameProviders>
  );
}
