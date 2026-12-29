"use client";

import { type PageMission, type PageMissionStepKey } from "@zoonk/core/people/mission/contract";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { cn } from "@zoonk/ui/lib/utils";
import { BriefcaseIcon, CameraIcon, type LucideProps, PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRow, ListRowContent, ListRowLeading, ListRowTitle } from "../_components/list-group";
import { useChangeSaveFailed } from "../_components/save-error";
import { SheetHeader } from "../_components/sheet-header";
import { type MissionSheetProps } from "./mission-sheet-row";
import { MissionBar, StepDoneMark, StepLink } from "./mission-step-parts";
import { type PageMissionLinks } from "./page-mission-links";
import { usePageStepNames } from "./page-mission-words";
import { useSkipSaver } from "./use-skip-saver";

const STEP_ICON: Readonly<Record<PageMissionStepKey, React.ComponentType<LucideProps>>> = {
  line: PenLineIcon,
  photo: CameraIcon,
  publish: SendIcon,
  work: BriefcaseIcon,
};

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
  const names = usePageStepNames();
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

/** The steps of filling one's own page, the next one marked, and the way to stop being offered them. */
export function PageMissionSheet({
  links,
  mission: { steps },
  ...sheet
}: MissionSheetProps & { links: PageMissionLinks; mission: PageMission }) {
  const t = useExtracted();
  const { pending, run } = useSkipSaver(useChangeSaveFailed());
  const next = steps.find(({ isDone }) => !isDone)?.key;

  return (
    <Drawer {...sheet}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Your page")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-3 pt-4">
          <MissionBar done={steps.filter(({ isDone }) => isDone).length} total={steps.length} />
          <ul className="flex flex-col">
            {steps.map(({ isDone, key }) => (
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
      </DrawerPopup>
    </Drawer>
  );
}
