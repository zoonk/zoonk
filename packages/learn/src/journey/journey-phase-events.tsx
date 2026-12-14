"use client";

import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Trickster } from "@zoonk/ui/components/trickster";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindIcon } from "../_components/kind-tile";
import { ListRowChevronSpace } from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { useChallengeCallGateTitle } from "../language/conversation/challenge-call-gate";
import { LearnLink } from "../learn-link";
import { usePlanScreen } from "../plan/plan-context";
import { type JourneyPathLinks } from "./journey-links";
import { type PathPhaseView } from "./path-phases";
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

function PhaseCheckpointMark() {
  const { goal } = usePlanScreen();

  return goal.kind === "language" ? (
    <KindIcon kind="conversation" />
  ) : (
    <Trickster className="size-4" view="face" />
  );
}

/** The challenge that ends a phase: the learner's place once the phase's lessons are done. */
export function CheckpointRow({
  checkpoint,
  links,
  phaseRail,
}: {
  checkpoint: NonNullable<PathPhaseView["checkpoint"]>;
  links: JourneyPathLinks;
  phaseRail: RailState | null;
}) {
  const t = useExtracted();
  const { goal } = usePlanScreen();
  const isDone = checkpoint.state === "done";
  const gateTitle = useChallengeCallGateTitle();
  const locked = checkpoint.locked && !isDone;
  const isPlace = phaseRail === "place" && checkpoint.startable && !locked;
  const rail = railProps(phaseRail === "place" && !isPlace ? "ahead" : phaseRail);

  const content = (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <PhaseCheckpointMark />
      </span>
      <PathRowBody
        value={
          (isDone || goal.kind !== "language") && (
            <span className="text-muted-foreground text-xs">
              {isDone
                ? t({ description: "The learner won this phase challenge.", message: "Won" })
                : t({
                    description:
                      "[question-label] Label for the questions in a section or answer sheet.",
                    message: "Questions",
                  })}
            </span>
          )
        }
      >
        <span className={cn("font-medium", isDone && "text-muted-foreground")}>
          {goal.kind === "language" ? t("Call") : t("The Trickster")}
          {isPlace && <span className="sr-only">{t(", up next")}</span>}
        </span>
      </PathRowBody>
    </>
  );

  if (!checkpoint.planItemId) {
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
      href={links.challenge(checkpoint.planItemId)}
      {...rail}
    >
      {content}
      {locked ? (
        <LockIcon
          aria-label={gateTitle}
          className="text-muted-foreground size-4 shrink-0"
          role="img"
        />
      ) : (
        <RowChevron />
      )}
    </LearnLink>
  );
}
