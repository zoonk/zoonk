"use client";

import {
  type PronunciationReviewsView,
  type PronunciationRoundResult,
} from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { useExtracted } from "next-intl";
import { MomentReadouts } from "../../_components/moment-readouts";
import { TaskActions } from "../../_components/task-layout";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { MomentHeader } from "../../session/moment-header";
import { ResultHeaderTitle, ResultStory } from "../../session/story/result-story";
import { getEarnedBeats } from "../../session/story/story-beats";
import { TaskFrame, TaskMainLink } from "../../shell/task-frame";
import { PronunciationReviewEmpty } from "./pronunciation-review-empty";

function RoundResult({ result }: { result: PronunciationRoundResult }) {
  const t = useExtracted();

  return (
    <MomentHeader title={t("Practice done")}>
      <MomentReadouts
        brainPower={result.brainPower}
        score={{ answered: result.total, correct: result.correct, spoken: true }}
      />
    </MomentHeader>
  );
}

/**
 * Where 'Say it again' ends: a round's result and what it earned, or, with no sentence due, when the
 * next ones come. A round with nothing counted has no result and never comes here.
 */
export function PronunciationRoundEnd({
  buddy,
  exitHref,
  nextDay,
  result,
}: {
  buddy?: LearnBuddy | null;
  exitHref: string;
  nextDay: PronunciationReviewsView["nextDay"];
  result: PronunciationRoundResult | null;
}) {
  const t = useExtracted();

  const wayOn = (
    <TaskMainLink href={exitHref} toApp>
      {result
        ? t({ description: "[button] Closes the practice result.", message: "Done" })
        : t("Continue studying")}
    </TaskMainLink>
  );

  const earned = result
    ? getEarnedBeats({
        ceremony: result.ceremony,
        certificates: result.certificates,
        id: "pronunciation",
        missions: result.missionMoment,
        onboardingMissions: result.onboardingMissions,
        reached: result.reached,
      })
    : [];

  return (
    <ResultStory
      buddy={buddy}
      earned={earned}
      exitHref={exitHref}
      openingSound={result !== null}
      wayOn={wayOn}
    >
      {(page) => (
        <TaskFrame
          exitHref={exitHref}
          exitToApp
          footer={<TaskActions>{page.next ?? wayOn}</TaskActions>}
          headerTitle={<ResultHeaderTitle page={page} title={t("Say it again")} />}
        >
          {result ? (
            <RoundResult result={result} />
          ) : (
            <PronunciationReviewEmpty nextDay={nextDay} />
          )}
        </TaskFrame>
      )}
    </ResultStory>
  );
}
