import {
  FRAME_COLUMN_CLASS,
  LearnShell,
  LearnShellAround,
  LearnShellContent,
  LearnSkipLink,
} from "@zoonk/learn/shell/learn-shell";
import { LearnTabRootBar } from "@zoonk/learn/shell/tab-root-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { LearnerMissionDone } from "../components/learn/learner-mission-done";
import { LearnerProvider } from "../components/learn/learner-provider";
import { LearnerSeedChannel } from "../components/learner/learner-seed-provider";
import { UsageDataNotice } from "../components/usage-data/usage-data-notice";
import { TabMissionsProvider } from "../lib/learn/tab-missions-provider";
import { AppPageHistory } from "./app-page-history";
import { LearnBarEnd } from "./learn-bar-end";
import { LearnGoalMenu } from "./learn-goal-menu";
import { LearnAppSidebar } from "./learn-sidebar";
import { LearnBarSearch } from "./learn-sidebar-links";
import {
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
  "[--frame-bar:0px] [&:has(>*>[data-slot=learn-frame-bar])]:[--frame-bar:calc(0.75rem+1px)]",
  "[&:has(>*>div>[data-slot=learn-frame-bar]):not(:has([data-slot=learn-shell-main]_[data-slot=page-top-bar]))]:[--frame-bar:calc(0.75rem+1px)]",
);

function LearnFrameProviders({ children }: { children: React.ReactNode }) {
  return (
    <LearnerSeedChannel>
      <LearnerProvider>
        <LearnerMissionDone>
          <TabMissionsProvider>{children}</TabMissionsProvider>
        </LearnerMissionDone>
      </LearnerProvider>
    </LearnerSeedChannel>
  );
}

/**
 * The learner comes from the learner summary: a private section reads it with the page, so a hard
 * load paints it with the page. The static shell and every prefetch draw the neutral look until then.
 */
export function LearnFrame({
  bar,
  children,
  visitor,
}: {
  /** Over every page, such as while a company's academy isn't live yet. */
  bar?: React.ReactNode;
  children: React.ReactNode;
  visitor: FrameVisitor;
}) {
  return (
    <LearnFrameProviders>
      <LearnShell className="overflow-x-clip">
        <LearnShellAround>
          <SkipToContent />
          <LearnAppSidebar tabs={<LearnSideTabs />} visitorStart={visitor.start} />
        </LearnShellAround>

        <LearnShellContent className={FRAME_BAR_VAR_CLASS}>
          <LearnShellAround>
            {bar}
            <UsageDataNotice className={FRAME_COLUMN_CLASS} />
            <LearnTopBar visitor={visitor.bar} />
          </LearnShellAround>
          <LearnFrameMain>{children}</LearnFrameMain>
          <LearnShellAround>
            <LearnBottomTabs />
          </LearnShellAround>
        </LearnShellContent>

        <AppPageHistory />
      </LearnShell>
    </LearnFrameProviders>
  );
}
