"use client";

import { type GoalNumber } from "@zoonk/core/plans/goal-number-contract";
import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { ListGroup } from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { useFormatProgressShare } from "../_utils/percent";
import { SpeakingPracticeRow } from "../language/exam-speaking/speaking-practice-row";
import { CanDoList } from "../language/progress/can-do-list";
import { SkillLevelsCard } from "../language/progress/skill-levels-card";
import { SpeakingMockCard } from "../language/progress/speaking-mock-card";
import { PreparationDetails } from "../preparation/preparation-details";

/** What the goal's number is made of. */
export type GoalStanding =
  | {
      kind: "lessons";
      lessons: SyllabusView["lessons"] | null;
      preparation: NonNullable<PathProgressView["preparation"]>;
      stillNeeded: PathProgressView["stillNeeded"];
    }
  | {
      kind: "language";
      language: LanguageProgressView;
      speakingHref: string;
      speakingMockHref: string;
    };

function LessonsStanding({
  progress,
  standing,
}: {
  progress: GoalNumber;
  standing: Extract<GoalStanding, { kind: "lessons" }>;
}) {
  const formatShare = useFormatProgressShare();

  return (
    <PreparationDetails
      examHref={null}
      forExam={false}
      lessons={standing.lessons}
      preparation={standing.preparation}
      share={progress.value}
      stillNeeded={standing.stillNeeded}
      topics={null}
      value={formatShare(progress.value)}
    />
  );
}

function LanguageStanding({
  levelTest,
  standing: { language, speakingHref, speakingMockHref },
}: {
  levelTest: React.ReactNode;
  standing: Extract<GoalStanding, { kind: "language" }>;
}) {
  return (
    <div className="flex flex-col gap-7">
      {!language.level && levelTest && <ListGroup>{levelTest}</ListGroup>}
      <SkillLevelsCard progress={language} />
      <CanDoList canDo={language.canDo} />
      {language.speaking && (
        <ListGroup>
          <SpeakingPracticeRow href={speakingHref} />
        </ListGroup>
      )}
      {language.speakingMock && (
        <SpeakingMockCard
          exam={language.speakingMock}
          href={speakingMockHref}
          paused={language.speakingMockPaused}
        />
      )}
    </div>
  );
}

export function StandingSheet({
  levelTest,
  onOpenChange,
  open,
  progress,
  standing,
}: {
  /** The way to a level nobody measured yet. */
  levelTest: React.ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  progress: GoalNumber;
  standing: GoalStanding;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Your progress")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          {standing.kind === "lessons" ? (
            <LessonsStanding progress={progress} standing={standing} />
          ) : (
            <LanguageStanding levelTest={levelTest} standing={standing} />
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
