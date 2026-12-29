"use client";

import { type ExamMomentView } from "@zoonk/core/exams/view/exam-view-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { ChangeSaveError } from "../_components/save-error";
import { SheetHeader } from "../_components/sheet-header";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { ExamChecklist } from "../exam/exam-checklist";
import { useExamDayText } from "../exam/exam-labels";
import { useExamMomentCopy } from "../exam/exam-moment";
import { RelatedCourses } from "../journey/related-courses";
import { LearnLink } from "../learn-link";
import { StoppedRebuildAction, useRebuildWords } from "../plan/plan-rebuild-notice";
import { type NextLevel, useNextLevelTitle } from "../session/story/story-next-level";
import { useSessionAction } from "../session/use-session-action";
import { useHome } from "./home-context";
import { CoverFrame } from "./home-cover";

function ExamLink({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <EnterLink href={href} size="lg">
      {t("See your exam")}
    </EnterLink>
  );
}

/** The exam's eve and its day: what to take, from the cover. */
export function ExamDayCover({ exam }: { exam: ExamMomentView }) {
  const t = useExtracted();
  const dayText = useExamDayText();
  const { title } = useExamMomentCopy(exam);
  const { examHref } = useHome().actions;

  return (
    <CoverFrame line={exam.day && dayText(exam.day)} subject={{ kind: "goalEnd" }} title={title}>
      {exam.checklist.length > 0 ? (
        <Drawer>
          <DrawerTrigger render={<EnterButton size="lg" />}>{t("See the checklist")}</DrawerTrigger>
          <DrawerPopup>
            <SheetHeader>
              <DrawerTitle>{title}</DrawerTitle>
            </SheetHeader>
            <DrawerContent className="flex flex-col gap-4 pt-4">
              <ExamChecklist items={exam.checklist} tools={exam.tools} />
            </DrawerContent>
            <DrawerFooter>
              <ExamLink href={examHref} />
            </DrawerFooter>
          </DrawerPopup>
        </Drawer>
      ) : (
        <ExamLink href={examHref} />
      )}
    </CoverFrame>
  );
}

/** After the exam: go on from here. What to do with the goal itself waits in All stages. */
export function ExamOverCover({ resultReported }: { resultReported: boolean }) {
  const t = useExtracted();
  const { actions } = useHome();
  const { isPending, run } = useOptimisticSave();

  return (
    <CoverFrame
      line={
        resultReported
          ? t("Keep going from where you are.")
          : t("Add your result, or keep going from where you are.")
      }
      subject={{ kind: "goalEnd" }}
      title={t("Your exam is over")}
    >
      {!resultReported && (
        <LearnLink
          className={buttonVariants({ size: "lg", variant: "outline" })}
          href={actions.examHref}
        >
          {t("Add result")}
        </LearnLink>
      )}
      <EnterButton busy={isPending} onClick={() => run(null, actions.keepStudying)} size="lg">
        {t("Keep studying")}
      </EnterButton>
    </CoverFrame>
  );
}

/** Nothing can be studied until the goal's new lessons are written, or their stop is answered. */
export function RebuildCover() {
  const { actions, learn } = useHome();
  const words = useRebuildWords();
  const { isPending, run } = useOptimisticSave();
  const { rebuild } = learn;

  if (!rebuild) {
    return null;
  }

  const { body, title } = words[rebuild];
  const isPreparing = rebuild === "preparing";

  return (
    <CoverFrame
      // The old plan has nothing left to keep studying, so only a stop has a line.
      line={isPreparing ? null : body}
      subject={{ held: isPreparing, kind: "lesson", picture: null }}
      title={title}
    >
      {!isPreparing && (
        <StoppedRebuildAction
          onRetry={() => run(null, actions.retryRebuild, () => actions.reread())}
          rebuild={rebuild}
          retrying={isPending}
          size="lg"
        />
      )}
    </CoverFrame>
  );
}

function NextLevelCover({ offer }: { offer: NextLevel }) {
  const t = useExtracted();
  const { actions } = useHome();
  const title = useNextLevelTitle();

  const { failed, isPending, run } = useSessionAction({
    action: () => actions.acceptNextLevel(offer),
  });

  return (
    <CoverFrame
      line={t({
        description:
          "Under the name of a plan's next level, which a learner who just finished the plan can go on to.",
        message: "The next level starts where you finished.",
      })}
      note={failed && <ChangeSaveError />}
      subject={{ kind: "goalEnd" }}
      title={title(offer)}
    >
      <EnterButton busy={isPending} onClick={run} size="lg">
        {t({
          description: "Button that starts the next level of a plan the learner just finished.",
          message: "Keep going",
        })}
      </EnterButton>
    </CoverFrame>
  );
}

/** A finished goal: its next level, or where to go from it. */
export function FinishedCover() {
  const t = useExtracted();
  const { actions, learn } = useHome();
  const offer = learn.finished?.offer ?? null;

  return (
    <>
      {offer && offer.kind !== "related" ? (
        <NextLevelCover offer={offer} />
      ) : (
        <CoverFrame subject={{ kind: "goalEnd" }} title={t("You finished your plan.")}>
          <EnterLink href={actions.newGoalHref} size="lg">
            {t("New goal")}
          </EnterLink>
        </CoverFrame>
      )}
      <RelatedCourses courseHref={actions.courseHref} offer={offer} />
    </>
  );
}
