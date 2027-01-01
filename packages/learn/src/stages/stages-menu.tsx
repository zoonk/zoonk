"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import {
  AwardIcon,
  BookOpenIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  CrosshairIcon,
  EllipsisIcon,
  FastForwardIcon,
  GraduationCapIcon,
  LibraryIcon,
  ListRestartIcon,
  MessageCircleQuestionIcon,
  ShareIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useBuddyName } from "../buddies/use-buddy-name";
import { ReportProblemItem } from "../feedback/report-problem-item";
import { useLevelTestName } from "../language/level-test/use-level-test-name";
import { LearnLink } from "../learn-link";
import { type PlanTutor, usePlanScreen } from "../plan/plan-context";
import { usePlacementTestEnd, usePlacementTestRow } from "../plan/plan-placement-test";
import { useFocusTestEnd } from "../plan/use-focus-test-end";
import { useSharePlan } from "../plan/use-share-plan";
import { useChaptersTitle } from "./chapters-sheet";
import { type GoalMenu, GoalMenuItems } from "./goal-actions";
import { useSkippedTitle } from "./skipped-sheet";
import { type StagesLinks } from "./stages-links";

function TalkToBuddy({ buddy }: { buddy: PlanTutor["buddy"] }) {
  const t = useExtracted();
  const name = useBuddyName(buddy);

  return t({
    description: "[buddy] Opens the chat with the learner's buddy, {name}.",
    message: "Ask {name}",
    values: { name },
  });
}

function AskTutorItem({ tutor }: { tutor: PlanTutor }) {
  return (
    <DropdownMenuItem render={<LearnLink href={tutor.href} />}>
      <MessageCircleQuestionIcon aria-hidden="true" />
      <TalkToBuddy buddy={tutor.buddy} />
    </DropdownMenuItem>
  );
}

/** On a phone the bar has room for the goal's name or for this, so there it's the menu's first item. */
export function AdjustPlanButton({ onAdjust }: { onAdjust: () => void }) {
  const t = useExtracted();

  return (
    <Button
      aria-haspopup="dialog"
      className="max-md:hidden"
      onClick={onAdjust}
      size="bar"
      variant="outline"
    >
      {t("Adjust plan")}
    </Button>
  );
}

function PlanMenuTrigger({ busy }: { busy: boolean }) {
  const t = useExtracted();

  return (
    <DropdownMenuTrigger render={<Button busy={busy} edge="end" size="icon-bar" variant="ghost" />}>
      <EllipsisIcon aria-hidden="true" />
      <span className="sr-only">{t("Plan options")}</span>
    </DropdownMenuTrigger>
  );
}

const MENU_CLASS = "w-64";

/** For a goal without a plan yet: only what acts on the goal itself. */
export function GoalOnlyMenu({ goal }: { goal: GoalMenu }) {
  return (
    <DropdownMenu>
      <PlanMenuTrigger busy={goal.isPending} />

      <DropdownMenuContent align="end" className={MENU_CLASS}>
        <GoalMenuItems menu={goal} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** How far into a test, or that its result waits. */
function ItemEnd({ children }: { children: React.ReactNode }) {
  return children ? (
    <span className="text-muted-foreground ms-auto ps-3 text-xs tabular-nums">{children}</span>
  ) : null;
}

/** The tests that take out of the plan what the learner already knows. */
function TestItems({ links }: { links: StagesLinks }) {
  const t = useExtracted();
  const levelTestName = useLevelTestName();
  const focusTestEnd = useFocusTestEnd();
  const placementTestEnd = usePlacementTestEnd();
  const test = usePlacementTestRow();
  const { focusTest, languageAim } = usePlanScreen().plan;

  return (
    <>
      {test && (
        <DropdownMenuItem
          render={
            <LearnLink href={test.kind === "language" ? links.levelTest : links.placementTest} />
          }
        >
          <FastForwardIcon aria-hidden="true" />
          {test.kind === "language"
            ? levelTestName(languageAim?.targetLanguage ?? null)
            : t("Test what you know")}
          <ItemEnd>{placementTestEnd(test)}</ItemEnd>
        </DropdownMenuItem>
      )}

      {focusTest && (
        <DropdownMenuItem render={<LearnLink href={links.focusTest} />}>
          <CrosshairIcon aria-hidden="true" />
          {t("Focus test")}
          <ItemEnd>{focusTestEnd(focusTest)}</ItemEnd>
        </DropdownMenuItem>
      )}
    </>
  );
}

/** What the page can open over its stages. */
export type StagesSheet = "chapters" | "examDate" | "skipped" | "week";

function SheetItems({
  hasChapters,
  onOpen,
}: {
  hasChapters: boolean;
  onOpen: (sheet: StagesSheet) => void;
}) {
  const t = useExtracted();
  const chaptersTitle = useChaptersTitle();
  const skippedTitle = useSkippedTitle();
  const { examDate, skipped } = usePlanScreen().plan;

  return (
    <>
      {hasChapters && (
        <DropdownMenuItem aria-haspopup="dialog" onClick={() => onOpen("chapters")}>
          <BookOpenIcon aria-hidden="true" />
          {chaptersTitle}
        </DropdownMenuItem>
      )}

      {examDate && (
        <DropdownMenuItem aria-haspopup="dialog" onClick={() => onOpen("examDate")}>
          <CalendarDaysIcon aria-hidden="true" />
          {t("Exam date")}
        </DropdownMenuItem>
      )}

      {skipped.rows.length > 0 && (
        <DropdownMenuItem aria-haspopup="dialog" onClick={() => onOpen("skipped")}>
          <ListRestartIcon aria-hidden="true" />
          {skippedTitle}
        </DropdownMenuItem>
      )}
    </>
  );
}

/** Everything about a plan that isn't its stages: what else it holds, its tests, then the goal itself. */
export function StagesMenu({
  certificates,
  courseHref,
  goal,
  hasChapters,
  links,
  onAdjust,
  onOpen,
}: {
  certificates: { href: string; several: boolean } | null;
  courseHref: string | null;
  goal: GoalMenu;
  hasChapters: boolean;
  links: StagesLinks;
  /** Null for a plan with nothing to choose. */
  onAdjust: (() => void) | null;
  onOpen: (sheet: StagesSheet) => void;
}) {
  const t = useExtracted();
  const share = useSharePlan();
  const { plan, tutor } = usePlanScreen();
  const isActive = (goal.control?.status ?? "active") === "active";

  return (
    <DropdownMenu>
      <PlanMenuTrigger busy={goal.isPending} />

      <DropdownMenuContent align="end" className={MENU_CLASS}>
        {onAdjust && (
          <DropdownMenuItem aria-haspopup="dialog" className="md:hidden" onClick={onAdjust}>
            <SlidersHorizontalIcon aria-hidden="true" />
            {t("Adjust plan")}
          </DropdownMenuItem>
        )}

        {isActive && (
          <DropdownMenuItem aria-haspopup="dialog" onClick={() => onOpen("week")}>
            <CalendarCheckIcon aria-hidden="true" />
            {t("This week")}
          </DropdownMenuItem>
        )}

        {links.exam && (
          <DropdownMenuItem render={<LearnLink href={links.exam} />}>
            <GraduationCapIcon aria-hidden="true" />
            {t("Your exam")}
          </DropdownMenuItem>
        )}

        {courseHref && (
          <DropdownMenuItem render={<LearnLink href={courseHref} />}>
            <LibraryIcon aria-hidden="true" />
            {t("See the full course")}
          </DropdownMenuItem>
        )}

        <SheetItems hasChapters={hasChapters} onOpen={onOpen} />
        <TestItems links={links} />

        {certificates && (
          <DropdownMenuItem render={<LearnLink href={certificates.href} />}>
            <AwardIcon aria-hidden="true" />
            {certificates.several ? t("View certificates") : t("View certificate")}
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator className="first:hidden" />

        {plan.shareable !== false && (
          <DropdownMenuItem onClick={() => void share()}>
            <ShareIcon aria-hidden="true" />
            {t("Share the plan")}
          </DropdownMenuItem>
        )}

        {tutor && <AskTutorItem tutor={tutor} />}

        <ReportProblemItem screen="plan" target={{ contentId: plan.planId, contentKind: "plan" }} />

        {goal.control && (
          <>
            <DropdownMenuSeparator />
            <GoalMenuItems menu={goal} />
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
