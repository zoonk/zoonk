"use client";

import { type ChallengeCall, type ChallengeView } from "@zoonk/core/checkpoints/challenge-contract";
import { GenerationTimelineTitle } from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { type GenerationRun } from "../generation/generation-run";
import { GenerationWait, GenerationWaitAction } from "../generation/generation-wait";
import {
  SkipAction,
  TaskStudyBlockSkipMenu,
  useStudyBlockSkip,
} from "../session/study-block-skip-menu";
import { TaskFrame } from "../shell/task-frame";
import { CallIntro, WonCallIntro } from "./challenge-call-intro";
import {
  type ChallengeActions,
  ChallengeContext,
  type ChallengeHrefs,
  type ChallengeWriting,
  useChallengeScreen,
} from "./challenge-context";
import {
  ChallengeFooter,
  useChallengeFooterEmpty,
  useChallengeFooterNote,
} from "./challenge-footer";
import { DuelIntro, DuelIntroMenu, useDuelIntroAside } from "./duel-intro";
import { useChallengeStart } from "./use-challenge-start";

export type { ChallengeActions, ChallengeWriting } from "./challenge-context";

function ChallengeWritingScreen({ run }: { run: GenerationRun }) {
  const t = useExtracted();
  const { hrefs } = useChallengeScreen();
  const offer = useStudyBlockSkip();

  return (
    <TaskFrame
      exitHref={hrefs.exit}
      footer={
        <GenerationWaitAction
          run={run}
          secondary={offer && <SkipAction skip={() => offer.skip()} />}
        />
      }
      headerEnd={<TaskStudyBlockSkipMenu />}
    >
      <GenerationWait retryInBar kind="challengeQuestions" run={run}>
        <GenerationTimelineTitle>{t("Getting the Trickster ready")}</GenerationTimelineTitle>
      </GenerationWait>
    </TaskFrame>
  );
}

function CallIntroScreen({ call }: { call: ChallengeCall }) {
  const { challenge, hrefs } = useChallengeScreen();
  const note = useChallengeFooterNote();
  const empty = useChallengeFooterEmpty() && !note;

  return (
    <TaskFrame
      exitHref={hrefs.exit}
      footer={empty ? null : <ChallengeFooter />}
      footerNote={note}
      headerEnd={<TaskStudyBlockSkipMenu />}
    >
      {challenge.status === "done" ? <WonCallIntro /> : <CallIntro call={call} />}
    </TaskFrame>
  );
}

function DuelIntroScreen({ soundsEnabled }: { soundsEnabled: boolean }) {
  const { hrefs } = useChallengeScreen();
  const aside = useDuelIntroAside();
  const note = useChallengeFooterNote();
  const empty = useChallengeFooterEmpty() && !note;

  return (
    <TaskFrame
      aside={aside}
      exitHref={hrefs.exit}
      fit="always"
      footer={empty ? null : <ChallengeFooter />}
      footerNote={note}
      headerEnd={<DuelIntroMenu />}
    >
      <DuelIntro soundsEnabled={soundsEnabled} />
    </TaskFrame>
  );
}

function ChallengeIntroScreen({ soundsEnabled }: { soundsEnabled: boolean }) {
  const { call } = useChallengeScreen().challenge;
  return call ? <CallIntroScreen call={call} /> : <DuelIntroScreen soundsEnabled={soundsEnabled} />;
}

export function ChallengeScreen({
  actions,
  challenge,
  hrefs,
  rereading = false,
  soundsEnabled,
  writing = null,
}: {
  actions: ChallengeActions;
  challenge: ChallengeView;
  hrefs: ChallengeHrefs;
  rereading?: boolean;
  soundsEnabled: boolean;
  writing?: ChallengeWriting | null;
}) {
  const ownStart = useChallengeStart(actions);
  const start = rereading ? { ...ownStart, busy: true } : ownStart;

  return (
    <ChallengeContext value={{ challenge, hrefs, start, writing }}>
      {writing?.kind === "writing" && <ChallengeWritingScreen run={writing.run} />}
      {writing?.kind !== "writing" && <ChallengeIntroScreen soundsEnabled={soundsEnabled} />}
    </ChallengeContext>
  );
}
