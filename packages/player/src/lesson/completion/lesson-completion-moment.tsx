"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { QuestionActions, QuestionBack } from "@zoonk/learn/_components/question-actions";
import {
  TASK_WRAPPING_ACTION_CLASS,
  TaskActionBar,
  TaskActionLabel,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { FailedMoment } from "@zoonk/learn/session/failed-moment";
import { LevelCheckOfferCard } from "@zoonk/learn/session/level-check-offer";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { Story, type StoryEnd } from "@zoonk/learn/session/story/story";
import { getLessonStoryBeats } from "@zoonk/learn/session/story/story-beats";
import { StoryFrame } from "@zoonk/learn/session/story/story-frame";
import { WorldRow } from "@zoonk/learn/worlds/world-row";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type ComponentProps, type ReactNode, useState } from "react";
import {
  type LessonCompletionSlotProps,
  type LessonEndSlotProps,
  useLessonPlayer,
  useLessonPlayerConfig,
} from "../lesson-player-context";
import { useSituationHost } from "../steps/simulation/situation-host";
import { LessonCompletionPlan, SeePlanAction } from "./lesson-completion-plan";

function useNextLessonHref(): string | null {
  const { routes } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();
  const replay = state.run.status === "started" && state.run.replay;

  return replay ? null : routes.nextLesson;
}

function useNextLabel(): string {
  const t = useExtracted();
  return useNextLessonHref() ? t("Next lesson") : t("Continue");
}

function ChapterLink() {
  const t = useExtracted();
  const { linkComponent: LinkComponent, routes } = useLessonPlayerConfig();
  const nextLessonHref = useNextLessonHref();

  return (
    nextLessonHref && (
      <LinkComponent
        className={cn(
          buttonVariants({ size: "xl", variant: "outline" }),
          TASK_WRAPPING_ACTION_CLASS,
        )}
        href={routes.exit}
      >
        <TaskActionLabel>
          {routes.exitTo === "unit" ? t("Back to unit") : t("Back to chapter")}
        </TaskActionLabel>
      </LinkComponent>
    )
  );
}

function NextLessonLink() {
  const { linkComponent, routes } = useLessonPlayerConfig();
  const nextLessonHref = useNextLessonHref();
  const next = useNextLabel();

  return (
    <EnterLink href={nextLessonHref ?? routes.exit} link={linkComponent}>
      <TaskActionLabel>{next}</TaskActionLabel>
    </EnterLink>
  );
}

function KeptWorlds() {
  const { kept } = useSituationHost();

  return (
    <ListGroup>
      {kept.map(({ href, world }) => (
        <WorldRow href={href} key={world.worldId} running={world.pending[0]} title={world.title} />
      ))}
    </ListGroup>
  );
}

/** The last screen's bar: the plan's reveal, a host's own, or the way to the next lesson. */
function EndBar({
  back,
  planReveal,
  ...props
}: LessonCompletionSlotProps & {
  back: StoryEnd["back"];
  planReveal: ComponentProps<typeof SeePlanAction>["reveal"] | null;
}) {
  const { slots } = useLessonPlayerConfig();

  if (planReveal) {
    return <SeePlanAction reveal={planReveal} />;
  }

  if (slots.completionActions) {
    return slots.completionActions({ ...props, back: back && <QuestionBack onClick={back} /> });
  }

  return (
    <TaskActionBar>
      <QuestionActions
        back={<QuestionBack disabled={!back} onClick={back ?? undefined} />}
        secondary={<ChapterLink />}
      >
        <NextLessonLink />
      </QuestionActions>
    </TaskActionBar>
  );
}

/**
 * What a lesson outside the day's session offers once its story is told (the plan it opened, a
 * level check, a host's own), as the story's last screen.
 */
function LessonEnd({
  children,
  planReveal,
  story,
  ...props
}: LessonEndSlotProps & {
  children: ReactNode;
  planReveal: ComponentProps<typeof SeePlanAction>["reveal"] | null;
  story: StoryEnd;
}) {
  const { linkComponent: LinkComponent, routes } = useLessonPlayerConfig();

  return (
    <StoryFrame
      bar={<EndBar {...props} back={story.back} planReveal={planReveal} />}
      dots={story.dots}
      exitHref={routes.exit}
      hosted
      link={LinkComponent}
    >
      <TaskBody data-slot="lesson-completion">{children}</TaskBody>
    </StoryFrame>
  );
}

/** A lesson's end outside the day's session: the wait until it's saved, then its story. */
export function LessonCompletionMoment(props: LessonEndSlotProps) {
  const { completion, onRetry } = props;

  const {
    buddy,
    lesson,
    linkComponent: LinkComponent,
    routes,
    slots,
    track,
  } = useLessonPlayerConfig();

  const next = useNextLabel();
  const [offerDismissed, setOfferDismissed] = useState(false);
  const keptWorld = useSituationHost().kept.length > 0;
  const { result } = completion;

  if (completion.status === "failed") {
    return <FailedMoment failures={completion.failures} onRetry={onRetry} />;
  }

  if (!result || completion.status !== "saved") {
    return <PendingMoment action={next} />;
  }

  // A lesson that settled one of the day's stops carries what it earned on that stop's result.
  const block = result.studyBlock;
  const planReveal = result.planReveal ?? null;
  const details = slots.completionDetails?.(props);

  const dismissOffer = async () => {
    const saved = await props.onDismissOffer();
    setOfferDismissed(saved);
    return saved;
  };

  // Once the offer is turned down, a page left with nothing on it goes, so the story ends on its result.
  const offer = !offerDismissed && result.placementOffer && routes.checkLevel && (
    <LevelCheckOfferCard
      href={routes.checkLevel(result.placementOffer)}
      link={LinkComponent}
      offer={result.placementOffer}
      onDismiss={dismissOffer}
    />
  );

  const hasEnd = Boolean(planReveal || offer || details || keptWorld || slots.completionActions);

  return (
    <Story
      beats={getLessonStoryBeats({
        answers: { correct: props.correctCount, total: props.correctCount + props.incorrectCount },
        lessonId: lesson.id,
        result,
      })}
      renderEnd={
        hasEnd
          ? (story) => (
              <LessonEnd {...props} planReveal={planReveal} story={story}>
                {planReveal && <LessonCompletionPlan reveal={planReveal} />}
                {offer}
                {details}
                {keptWorld && <KeptWorlds />}
              </LessonEnd>
            )
          : undefined
      }
      exitHref={routes.exit}
      facts={{
        buddy: buddy ?? null,
        goalId: (block?.finishedChapter ?? result.finishedChapter)?.goalId ?? null,
        testedOut: completion.testedOut,
      }}
      hosted
      lastActions={<NextLessonLink />}
      lastSecondAction={<ChapterLink />}
      link={LinkComponent}
      live
      openingSound={false}
      track={track}
    />
  );
}
