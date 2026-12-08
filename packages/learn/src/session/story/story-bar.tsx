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
import { ChangeSaveError } from "../../_components/save-error";
import { TaskActionBar } from "../../_components/task-layout";
import { useStillMounted } from "../../_utils/use-still-mounted";
import { toBuddyGlasses } from "../../ceremonies/use-ceremony-copy";
import { LearnLink } from "../../learn-link";
import { NextStepFailed } from "../action-failed";
import { useSessionAction } from "../use-session-action";
import { type StoryBeat } from "./story-beats";
import { type StoryLink } from "./story-frame";
import { useStoryHost } from "./story-host";

const SECOND_LINK_CLASS = cn(
  buttonVariants({ size: "xl", variant: "outline" }),
  "max-w-full shrink-0 max-lg:px-4",
);

function useGlassesChoice({
  beat,
  onChoose,
  onNext,
}: {
  beat: StoryBeat | undefined;
  onChoose?: (worn: boolean) => void;
  onNext: () => void;
}) {
  const host = useStoryHost();
  const stillMounted = useStillMounted();

  const glasses =
    beat?.kind === "milestone" && beat.milestoneKind === "glasses"
      ? toBuddyGlasses(beat.key)
      : null;

  const wear = glasses && host?.wearGlasses ? host.wearGlasses : null;

  const save = useSessionAction({
    action: async () => {
      const saved = Boolean(wear && glasses && (await wear(glasses).catch(() => false)));

      if (saved && stillMounted()) {
        onChoose?.(true);
        onNext();
      }

      return saved;
    },
  });

  return wear ? save : null;
}

function barNote({
  glassesFailed,
  failed,
  lastNote,
}: {
  glassesFailed: boolean | undefined;
  failed: boolean;
  lastNote: React.ReactNode;
}) {
  if (glassesFailed) {
    return <ChangeSaveError />;
  }

  return failed ? <NextStepFailed /> : lastNote;
}

/** An earned screen's bar: Back, the screen's own second action, then Continue or the story's last links. */
export function BeatBar({
  beat,
  busy,
  canGoBack,
  failed,
  lastActions,
  lastNote,
  lastSecondAction,
  link: Link = LearnLink,
  onBack,
  onChoose,
  onNext,
  secondAction,
  worn,
}: {
  beat: StoryBeat;
  busy: boolean;
  canGoBack: boolean;
  failed: boolean;
  lastActions: React.ReactNode;
  lastNote: React.ReactNode;
  lastSecondAction: React.ReactNode;
  link?: StoryLink;
  onBack: () => void;
  /** A glasses screen's choice: worn, or left for now. */
  onChoose?: (worn: boolean) => void;
  onNext: () => void;
  secondAction: React.ReactNode;
  /** Glasses the learner already put on here: going back shows Continue, not the choice again. */
  worn?: boolean;
}) {
  const t = useExtracted();
  const host = useStoryHost();
  const [chosen, setChosen] = useState(false);
  // A story that ends on links has no Continue to run after the choice: the links take its place.
  const leave = lastActions ? () => setChosen(true) : onNext;
  const choice = useGlassesChoice({ beat, onChoose, onNext: leave });
  const glasses = chosen || worn ? null : choice;

  return (
    <TaskActionBar note={barNote({ failed, glassesFailed: glasses?.failed, lastNote })}>
      <QuestionActions
        back={<QuestionBack disabled={!canGoBack || glasses?.isPending} onClick={onBack} />}
        secondary={
          <>
            {glasses && (
              <QuestionSecondAction
                disabled={glasses.isPending}
                onClick={() => {
                  onChoose?.(false);
                  leave();
                }}
              >
                {t("Not now")}
              </QuestionSecondAction>
            )}

            {secondAction}

            {beat.kind === "certificate" && host && (
              <Link className={SECOND_LINK_CLASS} href={host.certificatePath(beat.code)}>
                {t({
                  description: "Opens the certificate the learner just earned.",
                  message: "View",
                })}
              </Link>
            )}

            {!glasses && lastSecondAction}
          </>
        }
      >
        {lastActions && !glasses ? (
          lastActions
        ) : (
          <QuestionMainAction
            action="continue"
            busy={busy || Boolean(glasses?.isPending)}
            onPress={glasses ? glasses.run : onNext}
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
