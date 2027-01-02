"use client";

import { ONBOARDING_MISSION_KEYS } from "@zoonk/core/onboarding-missions/catalog";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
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
import { DrawerContent, DrawerHeader, DrawerTitle } from "@zoonk/ui/components/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { BanIcon, CheckIcon, ChevronDownIcon, EllipsisIcon, SkipForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { ChangeSaveError, useChangeSaveFailed } from "../_components/save-error";
import { useCountOf } from "../_utils/count-of";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { MissionBar } from "./mission-step-parts";
import {
  type OnboardingMission as Mission,
  type OnboardingMissionLinks,
  type OnboardingMissionStep as Step,
  getCurrentMission,
} from "./onboarding-mission-links";
import { useMissionName } from "./onboarding-mission-name";
import { StepRow } from "./onboarding-mission-steps";
import { useSkipSaver } from "./use-skip-saver";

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
  const saveFailed = useChangeSaveFailed();
  const missionSkip = useSkipSaver(saveFailed);
  const stepSkip = useSkipSaver(saveFailed);

  const skipStep = (step: Step) => {
    stopSkipping();
    stepSkip.run(() => links.skip([step.key]));
  };

  return (
    <section className="flex flex-col gap-3 pt-2" data-slot="open-mission">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold">{missionName(mission.key)}</h3>
        <span className="text-muted-foreground font-mono text-sm tabular-nums">
          {countOf(mission.done, mission.total)}
        </span>
      </div>
      <MissionBar done={mission.done} total={mission.steps.length} />

      <ul className="flex flex-col">
        {mission.steps.map((step) => (
          <li key={step.key}>
            <StepRow
              buddy={buddy}
              isNext={missions.next?.step === step.key && missions.next.mission === mission.key}
              links={links}
              mission={mission.key}
              onRestore={
                step.state === "skipped" && !skipped
                  ? () => stepSkip.run(() => links.restore(step.key))
                  : null
              }
              onSkip={skipping ? skipStep : null}
              step={step}
            />
          </li>
        ))}
      </ul>

      {mission.state !== "done" && (
        <Button
          busy={missionSkip.pending}
          className="text-muted-foreground self-start px-0"
          onClick={() =>
            missionSkip.run(() =>
              skipped ? links.restore(mission.key) : links.skip([mission.key]),
            )
          }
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
              <CheckIcon
                aria-label={t({
                  description:
                    "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
                  id: "studyItemDone",
                  message: "Done",
                })}
                className="size-3.5"
                strokeWidth={2.5}
              />
            </span>
          )}
          {mission.state === "skipped" && (
            <span className="font-sans">
              {t({
                description: "[mission-status] An onboarding mission the learner skipped.",
                id: "missionSkipped",
                message: "Skipped",
              })}
            </span>
          )}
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
  const [failed, setFailed] = useState(false);
  const { pending, run } = useSkipSaver(() => setFailed(true));

  const change = (next: boolean) => {
    setFailed(false);
    onOpenChange(next);
  };

  return (
    <AlertDialog onOpenChange={change} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Skip every mission?")}</AlertDialogTitle>
          {failed ? (
            <ChangeSaveError />
          ) : (
            <AlertDialogDescription>
              {t("Daily missions start tomorrow instead.")}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            busy={pending}
            onClick={() =>
              run(
                () => links.skip([...ONBOARDING_MISSION_KEYS]),
                () => change(false),
              )
            }
          >
            {t("Skip all")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** What the sheet holds, which starts from the mission under way each time it opens. */
export function OnboardingMissionsList({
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

      <DrawerContent className="divide-border flex flex-col divide-y pt-2 *:data-[slot=open-mission]:pb-4">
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
