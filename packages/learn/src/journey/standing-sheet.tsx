"use client";

import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { type ProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { getLessonShare } from "@zoonk/core/view-models/syllabus/lesson-share";
import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { ListGroup } from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { useFormatProgressShare, useFormatShare } from "../_utils/percent";
import { useLanguageNameInSentence } from "../_utils/use-language-name";
import { type CallStartOutcome } from "../language/conversation/use-call-start";
import { SpeakingPracticeRow } from "../language/exam-speaking/speaking-practice-screen";
import { CanDoList } from "../language/progress/can-do-list";
import { SkillLevelsCard } from "../language/progress/skill-levels-card";
import { SpeakingMockCard } from "../language/progress/speaking-mock-card";
import { PreparationDetails } from "./preparation/preparation-details";
import { type PlanTopics } from "./preparation/use-preparation-parts";

export type JourneyStanding =
  | {
      forExam: boolean;
      kind: "preparation";
      lessons: SyllabusView["lessons"] | null;
      preparation: NonNullable<ProgressView["preparation"]>;
      stillNeeded: ProgressView["stillNeeded"];
      topics: PlanTopics | null;
    }
  | {
      kind: "language";
      language: LanguageProgressView;
      speakingHref: string;
      startSpeakingMock: () => Promise<CallStartOutcome>;
    };

export function useStandingTitle(standing: JourneyStanding | null): string | null {
  const t = useExtracted();
  const languageName = useLanguageNameInSentence();

  if (!standing) {
    return null;
  }

  if (standing.kind === "language") {
    return t("Your {language} level", {
      language: languageName(standing.language.goal.targetLanguage),
    });
  }

  return standing.forExam ? t("Your preparation") : t("Your progress");
}

/** The share the standing's number counts, and how it's written. */
function useStandingShare() {
  const formatShare = useFormatShare();
  const formatProgressShare = useFormatProgressShare();

  return (standing: Extract<JourneyStanding, { kind: "preparation" }>) => {
    if (standing.forExam) {
      return { share: standing.preparation.value, value: formatShare(standing.preparation.value) };
    }

    const share = getLessonShare(standing.lessons ?? { done: 0, known: 0, total: 0 });
    return { share, value: formatProgressShare(share) };
  };
}

/** What the standing's number is made of, in its sheet. */
export function StandingBody({
  examHref,
  standing,
}: {
  examHref: string | null;
  standing: JourneyStanding;
}) {
  const standingShare = useStandingShare();

  if (standing.kind === "preparation") {
    const { share, value } = standingShare(standing);

    return (
      <PreparationDetails
        examHref={examHref}
        forExam={standing.forExam}
        lessons={standing.lessons}
        preparation={standing.preparation}
        share={share}
        stillNeeded={standing.stillNeeded}
        topics={standing.topics}
        value={value}
      />
    );
  }

  const { language, speakingHref, startSpeakingMock } = standing;

  return (
    <div className="flex flex-col gap-7">
      <SkillLevelsCard progress={language} />
      <CanDoList canDo={language.canDo} />
      {language.speaking && (
        <ListGroup>
          <SpeakingPracticeRow entry={language.speaking} href={speakingHref} />
        </ListGroup>
      )}
      {language.speakingMock && (
        <SpeakingMockCard
          exam={language.speakingMock}
          onStart={startSpeakingMock}
          paused={language.speakingMockPaused}
        />
      )}
    </div>
  );
}

export function NumberSheet({
  children,
  onOpenChange,
  open,
  title,
}: {
  children: React.ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title: string;
}) {
  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">{children}</DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
