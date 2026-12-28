"use client";

import { type PageMission, type PageMissionStepKey } from "@zoonk/core/people/mission/contract";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent, DrawerTitle } from "@zoonk/ui/components/drawer";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { cn } from "@zoonk/ui/lib/utils";
import { BriefcaseIcon, CameraIcon, type LucideProps, PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRow, ListRowContent, ListRowLeading, ListRowTitle } from "../_components/list-group";
import { useChangeSaveFailed } from "../_components/save-error";
import { SheetHeader } from "../_components/sheet-header";
import { MissionSheetRow } from "./mission-sheet-row";
import { MissionBar, StepDoneMark, StepLink } from "./mission-step-parts";
import { useSkipSaver } from "./use-skip-saver";

export type PageMissionLinks = {
  hrefOf: (step: PageMissionStepKey) => string;
  /** False when it wasn't saved. */
  skip: () => Promise<boolean>;
};

const STEP_ICON: Readonly<Record<PageMissionStepKey, React.ComponentType<LucideProps>>> = {
  line: PenLineIcon,
  photo: CameraIcon,
  publish: SendIcon,
  work: BriefcaseIcon,
};

function useStepNames(): Record<PageMissionStepKey, string> {
  const t = useExtracted();

  return {
    line: t("Say what you do"),
    photo: t("Add a photo"),
    publish: t("Publish"),
    work: t("Add your work"),
  };
}

function PageMissionStep({
  href,
  isDone,
  isNext,
  step,
}: {
  href: string;
  isDone: boolean;
  isNext: boolean;
  step: PageMissionStepKey;
}) {
  const names = useStepNames();
  const Icon = STEP_ICON[step];

  const face = (
    <>
      <ListRowLeading className={cn("w-6", isNext && "text-brain")}>
        {isDone ? <StepDoneMark /> : <Icon aria-hidden="true" className="size-5" />}
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className={cn("text-base", isDone && "text-muted-foreground font-normal")}>
          {names[step]}
        </ListRowTitle>
      </ListRowContent>
    </>
  );

  return isDone ? (
    <ListRow data-state="done">{face}</ListRow>
  ) : (
    <StepLink href={href} isNext={isNext}>
      {face}
    </StepLink>
  );
}

/** Filling one's own page, for as long as the read offers it. */
export function PageMissionRow({
  links,
  mission,
  person,
}: {
  links: PageMissionLinks;
  mission: PageMission;
  person: { image: string | null; name: string } | null;
}) {
  const t = useExtracted();
  const names = useStepNames();
  const { pending, run } = useSkipSaver(useChangeSaveFailed());
  const done = mission.steps.filter(({ isDone }) => isDone).length;
  const total = mission.steps.length;
  const next = mission.steps.find(({ isDone }) => !isDone)?.key;
  const title = t("Your page");

  return (
    <MissionSheetRow
      art={<PersonAvatar person={person} />}
      done={done}
      next={next ? names[next] : null}
      title={title}
      total={total}
    >
      <SheetHeader>
        <DrawerTitle>{title}</DrawerTitle>
      </SheetHeader>
      <DrawerContent className="flex flex-col gap-3 pt-4">
        <MissionBar done={done} total={total} />
        <ul className="flex flex-col">
          {mission.steps.map(({ isDone, key }) => (
            <li key={key}>
              <PageMissionStep
                href={links.hrefOf(key)}
                isDone={isDone}
                isNext={key === next}
                step={key}
              />
            </li>
          ))}
        </ul>
        <Button
          busy={pending}
          className="text-muted-foreground self-start px-0"
          onClick={() => run(links.skip)}
          variant="ghost"
        >
          {t("Skip")}
        </Button>
      </DrawerContent>
    </MissionSheetRow>
  );
}
