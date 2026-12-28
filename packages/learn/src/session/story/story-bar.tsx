"use client";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
  QuestionSecondAction,
} from "../../_components/question-actions";
import { ChangeSaveError } from "../../_components/save-error";
import { SignUpMainLink } from "../../_components/subscribe-gate";
import { TaskActionBar } from "../../_components/task-layout";
import { type DuelRematch } from "../../checkpoints/duel-showdown";
import { LearnLink } from "../../learn-link";
import { type ShownReminderAsk } from "../../reminders/reminder-offer";
import { TaskMainLink } from "../../shell/task-frame";
import { NextStepFailed } from "../action-failed";
import { type StoryBeat } from "./story-beats";
import { type StoryLink } from "./story-frame";
import { useStoryHost } from "./story-host";
import { useBeatChoice } from "./use-beat-choice";

const SECOND_LINK_CLASS = cn(
  buttonVariants({ size: "xl", variant: "outline" }),
  "max-w-full shrink-0 max-lg:px-4",
);

function barNote({
  choiceFailed,
  failed,
  lastNote,
}: {
  choiceFailed: boolean | undefined;
  failed: boolean;
  lastNote: React.ReactNode;
}) {
  if (choiceFailed) {
    return <ChangeSaveError />;
  }

  return failed ? <NextStepFailed /> : lastNote;
}

function ignore() {
  // The links are already on screen.
}

/** The bar's main place: what the screen offers, the story's last links, or Continue. */
function MainPlace({
  busy,
  choice,
  lastActions,
  onNext,
  signUpHref,
}: {
  busy: boolean;
  choice: ReturnType<typeof useBeatChoice>;
  lastActions: React.ReactNode;
  onNext: () => void;
  /** A reminder needs an address, so a learner without an account makes one first. */
  signUpHref: string | null | undefined;
}) {
  if (signUpHref) {
    return <SignUpMainLink href={signUpHref} />;
  }

  if (choice) {
    return (
      <QuestionMainAction action="continue" busy={choice.isPending} onPress={choice.run}>
        {choice.label}
      </QuestionMainAction>
    );
  }

  return lastActions ?? <QuestionMainAction action="continue" busy={busy} onPress={onNext} />;
}

/** "Later" goes on with the story, or leaves where the story ends on a link. */
function PutOffRematch({
  hasLinks,
  href,
  onNext,
}: {
  hasLinks: boolean;
  href: string;
  onNext: () => void;
}) {
  const t = useExtracted();

  const later = t({
    description:
      "[button] Beside “Rematch” after a quiz duel the learner didn't win: puts the rematch off and goes on.",
    message: "Later",
  });

  return hasLinks ? (
    <LearnLink className={SECOND_LINK_CLASS} href={href}>
      {later}
    </LearnLink>
  ) : (
    <QuestionSecondAction onClick={onNext}>{later}</QuestionSecondAction>
  );
}

/** The level's test, while it's still to pass; else the certificate itself. */
function CertificateSecond({
  certificate,
  link: Link,
}: {
  certificate: OwnedCertificateFacts;
  link: StoryLink;
}) {
  const t = useExtracted();
  const host = useStoryHost();
  const testPath = host?.skillTestPath?.(certificate);

  if (testPath) {
    return (
      <Link className={SECOND_LINK_CLASS} href={testPath}>
        {t({
          description: "Opens the test of somebody's skill. A button.",
          message: "Take the test",
        })}
      </Link>
    );
  }

  return (
    host && (
      <Link
        aria-label={t("View certificate")}
        className={SECOND_LINK_CLASS}
        href={host.certificatePath(certificate.code)}
      >
        {t({ description: "Opens the certificate the learner just earned.", message: "View" })}
      </Link>
    )
  );
}

/** An earned screen's bar: Back, the screen's own second action, then Continue or the story's last links. */
export function BeatBar({
  answer,
  ask,
  beat,
  busy,
  canGoBack,
  failed,
  lastActions,
  lastNote,
  lastSecondAction,
  link: Link = LearnLink,
  onAnswer,
  onBack,
  onNext,
  rematch,
}: {
  /** What the learner already chose here: going back shows Continue, not the choice again. */
  answer?: boolean;
  /** The daily reminder the week's screen asks about; null when it doesn't. */
  ask: ShownReminderAsk | null;
  beat: StoryBeat;
  busy: boolean;
  canGoBack: boolean;
  failed: boolean;
  lastActions: React.ReactNode;
  lastNote: React.ReactNode;
  lastSecondAction: React.ReactNode;
  link?: StoryLink;
  onAnswer?: (answer: boolean) => void;
  onBack: () => void;
  onNext: () => void;
  /** A lost duel that can be fought again now: the bar offers it, or going on. */
  rematch?: DuelRematch | null;
}) {
  const t = useExtracted();
  // A story that ends on links has no Continue to run after the choice: the links take its place.
  const leave = lastActions ? ignore : onNext;
  const choice = useBeatChoice({ answer, ask, beat, onAnswer, onNext: leave });
  const offered = rematch?.href ? { ...rematch, href: rematch.href } : null;
  const signUpHref = beat.kind === "week" && choice ? ask?.signUpHref : null;

  return (
    <TaskActionBar note={barNote({ choiceFailed: choice?.failed, failed, lastNote })}>
      <QuestionActions
        back={canGoBack && !choice ? <QuestionBack onClick={onBack} /> : undefined}
        secondary={
          <>
            {choice && (
              <QuestionSecondAction disabled={choice.isPending} onClick={choice.decline}>
                {t("Not now")}
              </QuestionSecondAction>
            )}

            {offered && (
              <PutOffRematch hasLinks={Boolean(lastActions)} href={offered.later} onNext={onNext} />
            )}

            {beat.kind === "certificate" && (
              <CertificateSecond certificate={beat.certificate} link={Link} />
            )}

            {!choice && lastSecondAction}
          </>
        }
      >
        <MainPlace
          busy={busy}
          choice={choice}
          lastActions={
            offered ? <TaskMainLink href={offered.href}>{offered.title}</TaskMainLink> : lastActions
          }
          onNext={onNext}
          signUpHref={signUpHref}
        />
      </QuestionActions>
    </TaskActionBar>
  );
}
