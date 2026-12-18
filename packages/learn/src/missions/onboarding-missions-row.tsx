"use client";

import {
  type OnboardingMissionKey,
  type OnboardingSkipKey,
} from "@zoonk/core/onboarding-missions/catalog";
import {
  type OnboardingMissionsView,
  type StepOpens,
} from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BanIcon,
  CalendarCheckIcon,
  CheckIcon,
  ChevronDownIcon,
  EllipsisIcon,
  LockIcon,
  SkipForwardIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import {
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useCountOf } from "../_utils/count-of";
import { BuddyArt } from "../buddies/buddy-art";
import { MissionsRing } from "../buddies/missions-ring";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { LearnLink } from "../learn-link";
import {
  STEP_ICON,
  useBlockedWords,
  useMissionName,
  useStepName,
} from "./onboarding-mission-words";

type Mission = OnboardingMissionsView["missions"][number];
type Step = Mission["steps"][number];

/** Where an onboarding mission's step opens, and its skips. */
export type OnboardingMissionLinks = {
  hrefOf: (opens: StepOpens) => string;
  openStop: (stop: { goalId: string; stopKey: string }) => Promise<boolean>;
  /** Brings a skipped mission or step back; false when it wasn't saved. */
  restore: (key: OnboardingSkipKey) => Promise<boolean>;
  /** False when it wasn't saved. */
  skip: (keys: OnboardingSkipKey[]) => Promise<boolean>;
};

const MISSION_KEYS: readonly OnboardingMissionKey[] = [
  "firstSteps",
  "studyTools",
  "practice",
  "courses",
  "languages",
  "exams",
];

/** The mission the learner is on: the one the next step belongs to, else the first still open. */
export function getCurrentMission(missions: OnboardingMissionsView): Mission | null {
  const next = missions.next?.mission;

  return (
    missions.missions.find((mission) => mission.key === next) ??
    missions.missions.find((mission) => mission.state === "open") ??
    null
  );
}

function StepMark({ step }: { step: Step }) {
  const Icon = STEP_ICON[step.key];

  if (step.state === "done") {
    return (
      <span className="bg-brain text-background flex size-6 items-center justify-center rounded-full">
        <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
      </span>
    );
  }

  return <Icon aria-hidden="true" className={cn("size-5", step.blockedBy && "opacity-60")} />;
}

function StepOpen({
  children,
  links,
  opens,
  tinted,
}: {
  children: React.ReactNode;
  links: OnboardingMissionLinks;
  opens: StepOpens;
  tinted: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const className = cn(tinted && "bg-brain/10 hover:bg-brain/15 font-semibold");

  if (opens.kind === "stop") {
    return (
      <ListRowButton
        aria-busy={pending || undefined}
        className={className}
        onClick={() =>
          startTransition(async () => {
            await links.openStop({ goalId: opens.goalId, stopKey: opens.stopKey });
          })
        }
      >
        {children}
      </ListRowButton>
    );
  }

  return (
    <LearnLink
      className={cn(
        "hover:bg-muted/60 focus-visible:ring-ring/50 -mx-3 flex min-h-12 items-center gap-3 rounded-xl px-3 outline-none focus-visible:ring-[3px]",
        className,
      )}
      href={links.hrefOf(opens)}
    >
      {children}
      <RowChevron />
    </LearnLink>
  );
}

function StepRow({
  buddy,
  isNext,
  links,
  onSkip,
  step,
}: {
  buddy: LearnBuddy | null;
  isNext: boolean;
  links: OnboardingMissionLinks;
  /** Set while the learner is choosing a step to skip. */
  onSkip: ((step: Step) => void) | null;
  step: Step;
}) {
  const t = useExtracted();
  const stepName = useStepName(buddy);
  const blocked = useBlockedWords();
  const name = stepName(step.key);

  const face = (
    <>
      <ListRowLeading className={cn("w-6", isNext && "text-brain")}>
        <StepMark step={step} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle
          className={cn(
            "text-base",
            step.state !== "open" && "text-muted-foreground font-normal",
            step.blockedBy && "text-muted-foreground",
          )}
        >
          {name}
        </ListRowTitle>
      </ListRowContent>
    </>
  );

  if (step.state === "open" && onSkip) {
    return (
      <ListRow className="gap-3">
        {face}
        <Button onClick={() => onSkip(step)} size="sm" variant="outline">
          {t("Skip")}
        </Button>
      </ListRow>
    );
  }

  if (step.state === "open" && step.opens) {
    return (
      <StepOpen links={links} opens={step.opens} tinted={isNext}>
        {face}
      </StepOpen>
    );
  }

  return (
    <ListRow className="gap-3" data-state={step.state}>
      {face}
      {step.state === "skipped" && (
        <ListRowTrailing className="text-muted-foreground font-sans text-sm">
          {t("Skipped")}
        </ListRowTrailing>
      )}
      {step.state === "open" && step.blockedBy && (
        <ListRowTrailing className="text-muted-foreground flex items-center gap-2 font-sans text-sm">
          {blocked(step.blockedBy)}
          <LockIcon aria-hidden="true" className="size-4" />
        </ListRowTrailing>
      )}
    </ListRow>
  );
}

function MissionBar({ mission }: { mission: Mission }) {
  return (
    <span aria-hidden="true" className="flex gap-1.5">
      {mission.steps.map((step, index) => (
        <span
          className={cn("h-2 flex-1 rounded-full", index < mission.done ? "bg-brain" : "bg-muted")}
          key={step.key}
        />
      ))}
    </span>
  );
}

function useSkipSaver(save: () => Promise<boolean>) {
  const [pending, startTransition] = useTransition();
  return { pending, run: () => startTransition(async () => void (await save())) };
}

function OpenMission({
  buddy,
  links,
  mission,
  missions,
  skipping,
  stopSkipping,
}: {
  buddy: LearnBuddy | null;
  links: OnboardingMissionLinks;
  mission: Mission;
  missions: OnboardingMissionsView;
  skipping: boolean;
  stopSkipping: () => void;
}) {
  const t = useExtracted();
  const countOf = useCountOf();
  const missionName = useMissionName();
  const skipped = mission.state === "skipped";
  const skipMission = useSkipSaver(() => links.skip([mission.key]));
  const restoreMission = useSkipSaver(() => links.restore(mission.key));

  const skipStep = (step: Step) => {
    stopSkipping();
    void links.skip([step.key]);
  };

  return (
    <section className="flex flex-col gap-3 pt-2" data-slot="open-mission">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold">{missionName(mission.key)}</h3>
        <span className="text-muted-foreground font-mono text-sm tabular-nums">
          {countOf(mission.done, mission.total)}
        </span>
      </div>
      <MissionBar mission={mission} />

      <ul className="flex flex-col">
        {mission.steps.map((step) => (
          <li key={step.key}>
            <StepRow
              buddy={buddy}
              isNext={missions.next?.step === step.key && missions.next.mission === mission.key}
              links={links}
              onSkip={skipping ? skipStep : null}
              step={step}
            />
            {step.state === "skipped" && !skipped && (
              <Button
                className="ms-9 -mt-1 mb-1"
                onClick={() => void links.restore(step.key)}
                size="sm"
                variant="ghost"
              >
                {t("Bring back")}
              </Button>
            )}
          </li>
        ))}
      </ul>

      {mission.state !== "done" && (
        <Button
          busy={skipped ? restoreMission.pending : skipMission.pending}
          className="text-muted-foreground self-start px-0"
          onClick={skipped ? restoreMission.run : skipMission.run}
          variant="ghost"
        >
          {skipped ? t("Bring this mission back") : t("Skip this mission")}
        </Button>
      )}
    </section>
  );
}

function MissionRow({ mission, onOpen }: { mission: Mission; onOpen: () => void }) {
  const t = useExtracted();
  const countOf = useCountOf();
  const missionName = useMissionName();

  return (
    <ListRowButton chevron={false} onClick={onOpen}>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="text-base">{missionName(mission.key)}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing className="text-muted-foreground font-mono text-sm tabular-nums">
          {mission.state === "done" && (
            <span className="bg-brain text-background flex size-6 items-center justify-center rounded-full">
              <CheckIcon aria-label={t("Done")} className="size-3.5" strokeWidth={2.5} />
            </span>
          )}
          {mission.state === "skipped" && <span className="font-sans">{t("Skipped")}</span>}
          {mission.state === "open" && countOf(mission.done, mission.total)}
        </ListRowTrailing>
      </ListRowBody>
      <ChevronDownIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
    </ListRowButton>
  );
}

function MissionsMenu({
  disabled,
  onSkipAll,
  onSkipStep,
}: {
  disabled: boolean;
  onSkipAll: () => void;
  onSkipStep: () => void;
}) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button aria-label={t("More")} className="-my-2 shrink-0" size="icon" variant="ghost">
            <EllipsisIcon aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem disabled={disabled} onClick={onSkipStep}>
          <SkipForwardIcon aria-hidden="true" />
          {t("Skip a step")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onSkipAll}>
          <BanIcon aria-hidden="true" />
          {t("Skip all")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SkipAllDialog({
  links,
  onOpenChange,
  open,
}: {
  links: OnboardingMissionLinks;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Skip every mission?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("Daily missions start tomorrow instead.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            busy={pending}
            onClick={() =>
              startTransition(async () => {
                await links.skip([...MISSION_KEYS]);
                onOpenChange(false);
              })
            }
          >
            {t("Skip all")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * The missions sheet, open on the current mission: its steps, the next one tinted, then the other
 * missions one row each. Skipping a mission sits at its foot; a step and all of them in ⋯.
 */
function OnboardingMissionsSheet({
  buddy,
  links,
  missions,
}: {
  buddy: LearnBuddy | null;
  links: OnboardingMissionLinks;
  missions: OnboardingMissionsView;
}) {
  const t = useExtracted();
  const current = getCurrentMission(missions);
  const [openKey, setOpenKey] = useState(current?.key ?? missions.missions[0]?.key);
  const [skipping, setSkipping] = useState(false);
  const [confirmingAll, setConfirmingAll] = useState(false);
  const open = missions.missions.find((mission) => mission.key === openKey);

  return (
    <>
      <DrawerHeader closeLabel={t("Close")}>
        <div className="flex items-center justify-between gap-2">
          <DrawerTitle>{t("Missions")}</DrawerTitle>
          <MissionsMenu
            disabled={open?.state !== "open"}
            onSkipAll={() => setConfirmingAll(true)}
            onSkipStep={() => setSkipping(true)}
          />
        </div>
      </DrawerHeader>

      <DrawerContent className="divide-border flex flex-col divide-y pt-2 [&>[data-slot=open-mission]]:pb-4">
        {missions.missions.map((mission) =>
          mission.key === openKey ? (
            <OpenMission
              buddy={buddy}
              key={mission.key}
              links={links}
              mission={mission}
              missions={missions}
              skipping={skipping}
              stopSkipping={() => setSkipping(false)}
            />
          ) : (
            <MissionRow
              key={mission.key}
              mission={mission}
              onOpen={() => {
                setSkipping(false);
                setOpenKey(mission.key);
              }}
            />
          ),
        )}
      </DrawerContent>

      <SkipAllDialog links={links} onOpenChange={setConfirmingAll} open={confirmingAll} />
    </>
  );
}

/**
 * Today's Missions row while the onboarding missions last: the buddy in the current mission's ring,
 * the next step, and how much of the mission is done. It opens the sheet.
 */
export function OnboardingMissionsRow({
  buddy,
  links,
  missions,
}: {
  buddy: LearnBuddy | null;
  links: OnboardingMissionLinks;
  missions: OnboardingMissionsView;
}) {
  const t = useExtracted();
  const countOf = useCountOf();
  const stepName = useStepName(buddy);
  const current = getCurrentMission(missions);

  if (!current) {
    return null;
  }

  return (
    <Drawer>
      <DrawerTrigger render={<ListRowButton />}>
        <ListRowLeading>
          <MissionsRing
            className="size-9 shrink-0"
            missions={{ done: current.done, total: current.total }}
            moment={false}
          >
            <BuddyArt buddy={buddy} className="size-6" view="face" />
          </MissionsRing>
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="text-base">{t("Missions")}</ListRowTitle>
            {missions.next && (
              <ListRowDescription className="text-sm">
                {t("Next: {step}", { step: stepName(missions.next.step) })}
              </ListRowDescription>
            )}
          </ListRowContent>
          <ListRowTrailing className="font-mono tabular-nums">
            {countOf(current.done, current.total)}
          </ListRowTrailing>
        </ListRowBody>
      </DrawerTrigger>

      <DrawerPopup>
        <OnboardingMissionsSheet buddy={buddy} links={links} missions={missions} />
      </DrawerPopup>
    </Drawer>
  );
}

/** The day the onboarding missions end: the row says when the daily ones begin. */
export function DailyMissionsTomorrow() {
  const t = useExtracted();

  return (
    <ListRow className="gap-3" data-slot="daily-missions-tomorrow">
      <ListRowIcon>
        <CalendarCheckIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="text-muted-foreground font-normal">
          {t("Daily missions start tomorrow.")}
        </ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}
