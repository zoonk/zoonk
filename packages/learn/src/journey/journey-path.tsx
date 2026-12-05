"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { Drawer, DrawerPopup, DrawerTrigger } from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon, TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { ListRowChevronSpace } from "../_components/list-group";
import { StatusMark } from "../_components/status-mark";
import { useFormatProgressShare } from "../_utils/percent";
import { LearnLink } from "../learn-link";
import { usePlanScreen } from "../plan/plan-context";
import { PlanDateText } from "../plan/plan-date-text";
import { type JourneyPathLinks } from "./journey-links";
import {
  CheckpointRow,
  MockRow,
  PATH_ROW_CLASS,
  PATH_ROW_LEADING_CLASS,
  PathRowBody,
} from "./journey-phase-events";
import { PHASE_END_CLASS, PhaseName } from "./path-phase-row";
import { PhaseDetails } from "./phase-details";
import { PhaseWhen } from "./phase-when";
import {
  PhaseNode,
  RailProvider,
  type RailState,
  findPhaseEventPlace,
  findPlacePhase,
  orderPhaseEvents,
  railProps,
  usePhaseRail,
} from "./rail";
import { getLessonShare, useRoadmapFinish, useRoadmapFinishLater } from "./use-roadmap";

type Edge = "end" | "start" | undefined;

/** How many mocks a phase ahead holds, as the mock's mark and a number. */
function MockCount({ count }: { count: number }) {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground flex items-center gap-1 font-mono text-xs tabular-nums">
      <TimerIcon aria-hidden="true" className="text-kind-mock size-3.5" />
      {count}
      <span className="sr-only">
        {t("{count, plural, one {# mock exam} other {# mock exams}}", { count })}
      </span>
    </span>
  );
}

function PhaseValue({ phase }: { phase: PlanPhaseView }) {
  const { paused } = usePlanScreen();
  const mocks = !paused && phase.state === "upcoming" ? phase.mocks.count : 0;

  return (
    <span className="flex items-center gap-3">
      {mocks > 0 && <MockCount count={mocks} />}
      <PhaseWhen className={PHASE_END_CLASS} phase={phase} />
    </span>
  );
}

function PhaseColumns({ phase }: { phase: PlanPhaseView }) {
  return (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <PhaseNode state={phase.state} />
      </span>
      <PathRowBody value={<PhaseValue phase={phase} />}>
        <PhaseName phase={phase} />
      </PathRowBody>
    </>
  );
}

/** A phase's row that opens what it holds: its lessons, mocks and Trickster. */
function PhaseSheetRow({
  edge,
  links,
  phase,
  rail,
}: {
  edge: Edge;
  links: JourneyPathLinks;
  phase: PlanPhaseView;
  rail: RailState | null;
}) {
  return (
    <Drawer>
      <DrawerTrigger
        className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
        data-slot="path-row"
        {...railProps(rail, edge)}
      >
        <PhaseColumns phase={phase} />
        <RowChevron />
      </DrawerTrigger>
      <DrawerPopup>
        <PhaseDetails links={links} phase={phase} />
      </DrawerPopup>
    </Drawer>
  );
}

/** How far into the phase's lessons, opening them; the place until they're done. */
function LessonsRow({
  isPlace,
  links,
  phase,
}: {
  isPlace: boolean;
  links: JourneyPathLinks;
  phase: PlanPhaseView;
}) {
  const t = useExtracted();
  const formatProgressShare = useFormatProgressShare();

  return (
    <Drawer>
      <DrawerTrigger
        className={cn(PATH_ROW_CLASS, !isPlace && "hover:bg-muted/70")}
        data-highlighted={isPlace ? "" : undefined}
        data-slot="path-row"
        {...railProps(isPlace ? "place" : "walked")}
      >
        <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
          {isPlace ? (
            <StatusMark label={t("Up next")} status="next" />
          ) : (
            <StatusMark label={t("Done")} status="done" />
          )}
        </span>
        <PathRowBody
          value={
            <span className="text-muted-foreground font-mono text-xs tabular-nums">
              {formatProgressShare(getLessonShare(phase))}
            </span>
          }
        >
          <span className="font-medium">{t("Lessons")}</span>
        </PathRowBody>
        <RowChevron />
      </DrawerTrigger>
      <DrawerPopup>
        <PhaseDetails links={links} phase={phase} />
      </DrawerPopup>
    </Drawer>
  );
}

/** The phase under way, open: its lessons as the place, then its next mock and its Trickster. */
function CurrentPhase({
  edge,
  links,
  phase,
}: {
  edge: Edge;
  links: JourneyPathLinks;
  phase: PlanPhaseView;
}) {
  const { mocks, checkpoint } = phase;
  const place = findPhaseEventPlace(phase);

  const events = {
    checkpoint: checkpoint && (
      <CheckpointRow
        checkpoint={checkpoint}
        links={links}
        phase={phase}
        rail={place === "checkpoint" ? "place" : "ahead"}
      />
    ),
    mock: mocks.nextDate && (
      <MockRow
        challengeHref={links.challenge}
        date={mocks.nextDate}
        examHref={links.exam}
        planItemId={mocks.nextPlanItemId ?? null}
        rail={place === "mock" ? "place" : "ahead"}
      />
    ),
  };

  return (
    <Collapsible defaultOpen>
      <CollapsibleTrigger
        className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
        data-slot="path-row"
        {...railProps("walked", edge)}
      >
        <PhaseColumns phase={phase} />
        <FoldChevron />
      </CollapsibleTrigger>

      <CollapsibleContent>
        <div className="flex flex-col" data-slot="path-nested">
          {phase.lessonsTotal > 0 && (
            <LessonsRow isPlace={place === "lessons"} links={links} phase={phase} />
          )}
          {orderPhaseEvents(phase).map((event) => (
            <Fragment key={event}>{events[event]}</Fragment>
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function PathPhase({
  edge,
  links,
  phase,
}: {
  edge: Edge;
  links: JourneyPathLinks;
  phase: PlanPhaseView;
}) {
  const { paused } = usePlanScreen();
  const rail = usePhaseRail(phase);
  const isCurrent = phase.state === "current";

  return (
    <li aria-current={isCurrent ? "step" : undefined} data-state={phase.state}>
      {isCurrent && !paused ? (
        <CurrentPhase edge={edge} links={links} phase={phase} />
      ) : (
        <PhaseSheetRow edge={edge} links={links} phase={phase} rail={rail} />
      )}
    </li>
  );
}

/** The exam as the flag at the rail's end, opening the exam's page. */
function FinishRow({ continues, examHref }: { continues: boolean; examHref: string | null }) {
  const t = useExtracted();
  const { goal } = usePlanScreen();
  const finish = useRoadmapFinish();
  const later = useRoadmapFinishLater();
  const rail = railProps("ahead", continues ? undefined : "end");

  const content = (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <FlagIcon aria-hidden="true" className="bg-background size-4" />
      </span>
      <PathRowBody
        value={
          finish ? (
            <PlanDateText className={PHASE_END_CLASS} {...finish} />
          ) : (
            (goal.kind === "exam" || later) && (
              <span className={PHASE_END_CLASS}>
                {goal.kind === "exam" ? t("Date to be confirmed") : t("Later")}
              </span>
            )
          )
        }
      >
        <span className="font-semibold tracking-[-0.01em]">{goal.displayName}</span>
      </PathRowBody>
    </>
  );

  return (
    <li data-state="finish">
      {examHref ? (
        <LearnLink
          className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
          data-slot="path-row"
          href={examHref}
          {...rail}
        >
          {content}
          <RowChevron />
        </LearnLink>
      ) : (
        <div className={PATH_ROW_CLASS} data-slot="path-row" {...rail}>
          {content}
          <ListRowChevronSpace />
        </div>
      )}
    </li>
  );
}

/**
 * The whole path as one rail: each phase with when it ends and how many mocks it holds, the phase
 * under way open on its lessons, its next mock and its Trickster, and the exam as the flag.
 */
export function JourneyPath({ links }: { links: JourneyPathLinks }) {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const before = plan.phases.filter((phase) => phase.kind !== "afterExam");
  const afterExam = plan.phases.filter((phase) => phase.kind === "afterExam");

  return (
    <RailProvider value={{ place: findPlacePhase(plan.phases) }}>
      <ol aria-label={t("Your path")} className="flex flex-col" data-slot="journey-path-list">
        {before.map((phase, position) => (
          <PathPhase
            edge={position === 0 ? "start" : undefined}
            key={phase.index}
            links={links}
            phase={phase}
          />
        ))}
        <FinishRow continues={afterExam.length > 0} examHref={links.exam} />
        {afterExam.map((phase, position) => (
          <PathPhase
            edge={position === afterExam.length - 1 ? "end" : undefined}
            key={phase.index}
            links={links}
            phase={phase}
          />
        ))}
      </ol>
    </RailProvider>
  );
}
