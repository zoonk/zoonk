"use client";

import { type PathStageEnd } from "@zoonk/core/plans/path-stage-contract";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Trickster } from "@zoonk/ui/components/trickster";
import { cn } from "@zoonk/ui/lib/utils";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindIcon } from "../_components/kind-tile";
import { ListRowChevronSpace } from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { DoneMark } from "../_components/status-mark";
import { useStopTitle } from "../_components/stop-copy";
import { LearnLink } from "../learn-link";
import { usePlanScreen } from "../plan/plan-context";
import { type JourneyPathLinks } from "./journey-links";
import { type PathStageView } from "./path-stages";
import { RAIL_ROW_CLASS, type RailState, railProps } from "./rail";

export const PATH_ROW_CLASS = cn(
  "row-bleed data-highlighted:bg-muted data-highlighted:hover:bg-muted held-pressed:bg-muted focus-visible:ring-ring/50 flex min-h-11 items-center gap-3 rounded-lg py-1.5 text-left text-sm transition-colors outline-none not-data-bleed:[--spacing-bleed:0px] focus-visible:ring-[3px] data-bleed:rounded-xl",
  RAIL_ROW_CLASS,
);

export const PATH_ROW_LEADING_CLASS =
  "relative z-10 flex size-4 shrink-0 items-center justify-center";

export function PathRowBody({
  children,
  value,
}: {
  children: React.ReactNode;
  value?: React.ReactNode;
}) {
  return (
    <span
      className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5"
      data-slot="path-row-body"
    >
      <span
        className="@container/path-words flex min-w-0 flex-[1_1_9rem] flex-col wrap-break-word *:first:text-balance"
        data-slot="path-row-words"
      >
        {children}
      </span>
      {value && (
        <span className="grid max-w-full shrink-0 text-xs" data-slot="path-row-value">
          {value}
        </span>
      )}
    </span>
  );
}

const PENDING_REDOS_TITLE_ID = "plan-redos-title";

export function PendingRedoSection() {
  const t = useExtracted();
  const { plan } = usePlanScreen();

  if (plan.pendingRedos.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby={PENDING_REDOS_TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={PENDING_REDOS_TITLE_ID}>{t("Lessons to redo")}</PageSectionTitle>
      </PageSectionHeader>

      <div className="flex flex-col divide-y">
        {plan.pendingRedos.map((redo) => (
          <div className={PATH_ROW_CLASS} data-slot="path-row" key={redo.id}>
            <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
              <RotateCcwIcon aria-label={t("Redo")} className="size-4" role="img" />
            </span>
            <PathRowBody>
              <span className="font-medium">{redo.lessonTitle}</span>
            </PathRowBody>
          </div>
        ))}
      </div>
    </PageSection>
  );
}

function StageEndMark({ end }: { end: PathStageEnd }) {
  if (end.state === "done") {
    return <DoneMark />;
  }

  return end.kind === "trickster" ? (
    <Trickster className="size-4" view="face" />
  ) : (
    <KindIcon kind={end.kind === "call" ? "conversation" : "practice"} />
  );
}

function useStageEndName() {
  const t = useExtracted();
  const stopTitle = useStopTitle();

  return (end: PathStageEnd): string =>
    end.kind === "trickster"
      ? t("The Trickster")
      : stopTitle({ kind: end.kind, number: null, title: null });
}

/** What ends a stage: the learner's place once none of its chapters is. */
export function StageEndRow({
  end,
  links,
  stage,
  stageRail,
}: {
  end: PathStageEnd;
  links: JourneyPathLinks;
  stage: Pick<PathStageView, "chapters">;
  stageRail: RailState | null;
}) {
  const t = useExtracted();
  const name = useStageEndName()(end);

  const isPlace =
    stageRail === "place" &&
    end.state === "todo" &&
    stage.chapters.every((chapter) => chapter.state !== "current");

  const rail = railProps(stageRail === "place" && !isPlace ? "ahead" : stageRail);

  const content = (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <StageEndMark end={end} />
      </span>
      <PathRowBody>
        <span className={cn("font-medium", end.state === "done" && "text-muted-foreground")}>
          {name}
          {end.state === "done" && <span className="sr-only">{t(", done")}</span>}
          {isPlace && <span className="sr-only">{t(", up next")}</span>}
        </span>
      </PathRowBody>
    </>
  );

  if (!end.planItemId || end.kind !== "trickster") {
    return (
      <div className={PATH_ROW_CLASS} data-slot="path-row" {...rail}>
        {content}
        <ListRowChevronSpace />
      </div>
    );
  }

  return (
    <LearnLink
      className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
      data-bleed={isPlace || undefined}
      data-highlighted={isPlace || undefined}
      data-slot="path-row"
      href={links.challenge(end.planItemId)}
      {...rail}
    >
      {content}
      <RowChevron />
    </LearnLink>
  );
}
