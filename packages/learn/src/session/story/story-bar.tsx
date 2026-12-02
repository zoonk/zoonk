"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
  QuestionSecondAction,
} from "../../_components/question-actions";
import { TaskActionBar } from "../../_components/task-layout";
import { toBuddyGlasses } from "../../ceremonies/use-ceremony-copy";
import { LearnLink } from "../../learn-link";
import { NextStepFailed } from "../action-failed";
import { type StoryBeat } from "./story-beats";
import { type StoryLink } from "./story-frame";
import { useStoryHost } from "./story-host";

const SECOND_LINK_CLASS = cn(
  buttonVariants({ size: "xl", variant: "outline" }),
  "max-w-full shrink-0 max-lg:px-4",
);

function useGlassesChoice({ beat, onNext }: { beat: StoryBeat | undefined; onNext: () => void }) {
  const host = useStoryHost();
  const [pending, setPending] = useState(false);

  const glasses =
    beat?.kind === "milestone" && beat.milestoneKind === "glasses"
      ? toBuddyGlasses(beat.key)
      : null;

  const wear = glasses && host?.wearGlasses ? host.wearGlasses : null;

  if (!glasses || !wear) {
    return null;
  }

  return {
    pending,
    wear: async () => {
      setPending(true);
      await wear(glasses).catch(() => false);
      setPending(false);
      onNext();
    },
  };
}

/** An earned screen's bar: Back, the screen's own second action, then Continue or the story's last links. */
export function BeatBar({
  beat,
  busy,
  canGoBack,
  failed,
  lastActions,
  lastNote,
  link: Link = LearnLink,
  onBack,
  onNext,
  secondAction,
}: {
  beat: StoryBeat;
  busy: boolean;
  canGoBack: boolean;
  failed: boolean;
  lastActions: React.ReactNode;
  lastNote: React.ReactNode;
  link?: StoryLink;
  onBack: () => void;
  onNext: () => void;
  secondAction: React.ReactNode;
}) {
  const t = useExtracted();
  const host = useStoryHost();
  const [chosen, setChosen] = useState(false);
  // A story that ends on links has no Continue to run after the choice: the links take its place.
  const leave = lastActions ? () => setChosen(true) : onNext;
  const choice = useGlassesChoice({ beat, onNext: leave });
  const glasses = chosen ? null : choice;

  return (
    <TaskActionBar note={failed ? <NextStepFailed /> : lastNote}>
      <QuestionActions>
        <QuestionBack disabled={!canGoBack} onClick={onBack} />

        {glasses && <QuestionSecondAction onClick={leave}>{t("Not now")}</QuestionSecondAction>}

        {secondAction}

        {beat.kind === "certificate" && host && (
          <Link className={SECOND_LINK_CLASS} href={host.certificatePath(beat.code)}>
            {t({ description: "Opens the certificate the learner just earned.", message: "View" })}
          </Link>
        )}

        {lastActions && !glasses ? (
          lastActions
        ) : (
          <QuestionMainAction
            action="continue"
            busy={busy || Boolean(glasses?.pending)}
            onPress={glasses ? () => void glasses.wear() : onNext}
          >
            {glasses
              ? t({
                  description:
                    "Puts the new glasses on the learner's buddy. The buddy wears them, not the learner.",
                  message: "Wear them",
                })
              : null}
          </QuestionMainAction>
        )}
      </QuestionActions>
    </TaskActionBar>
  );
}
