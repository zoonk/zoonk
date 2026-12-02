"use client";

import { type ChallengeView } from "@zoonk/core/checkpoints/challenge-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import {
  GenerationTimelineDescription,
  GenerationTimelineTitle,
} from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { type GenerationRun } from "../generation/generation-run";
import { GenerationWait } from "../generation/generation-wait";
import { TaskStudyBlockSkipMenu } from "../session/study-block-skip-menu";
import { TaskFrame } from "../shell/task-frame";
import {
  type ChallengeActions,
  type ChallengeHrefs,
  ChallengeProvider,
  type ChallengeWriting,
  useChallengeScreen,
} from "./challenge-context";
import {
  ChallengeFooter,
  useChallengeFooterEmpty,
  useChallengeFooterNote,
} from "./challenge-footer";
import { ChallengeIntro, useChallengeIntroAside, useIsDuelIntro } from "./challenge-intro";
import { ChallengeMovedScreen } from "./challenge-moved-screen";
import { DuelIntro, DuelIntroMenu, useDuelIntroAside } from "./duel-intro";
import { useChallengeMove } from "./use-challenge-move";
import { useChallengeStart } from "./use-challenge-start";

export type { ChallengeActions, ChallengeWriting } from "./challenge-context";

function ChallengeWritingScreen({ run }: { run: GenerationRun }) {
  const t = useExtracted();
  const { hrefs } = useChallengeScreen();

  return (
    <TaskFrame exitHref={hrefs.exit} headerEnd={<TaskStudyBlockSkipMenu />}>
      <GenerationWait kind="challengeQuestions" run={run}>
        <GenerationTimelineTitle>{t("Getting your challenge ready")}</GenerationTimelineTitle>
        <GenerationTimelineDescription>
          {t("It starts here when it's ready.")}
        </GenerationTimelineDescription>
      </GenerationWait>
    </TaskFrame>
  );
}

function QuestionsIntroScreen() {
  const { hrefs } = useChallengeScreen();
  const aside = useChallengeIntroAside();
  const note = useChallengeFooterNote();
  const empty = useChallengeFooterEmpty() && !note;

  return (
    <TaskFrame
      aside={aside}
      exitHref={hrefs.exit}
      footer={empty ? null : <ChallengeFooter />}
      footerNote={note}
      headerEnd={<TaskStudyBlockSkipMenu />}
    >
      <ChallengeIntro />
    </TaskFrame>
  );
}

/** A fight against the Trickster opens on his own screen, which fills the window. */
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
  const isDuel = useIsDuelIntro();
  return isDuel ? <DuelIntroScreen soundsEnabled={soundsEnabled} /> : <QuestionsIntroScreen />;
}

export function ChallengeScreen({
  actions,
  challenge,
  hrefs,
  moved,
  rereading = false,
  soundsEnabled,
  writing = null,
}: {
  actions: ChallengeActions;
  challenge: ChallengeView;
  hrefs: ChallengeHrefs;
  moved: { changeId: string; effect: PlanChangeView["effect"] | null } | null;
  rereading?: boolean;
  /** The learner's Sounds setting, for the Trickster's theme. */
  soundsEnabled: boolean;
  writing?: ChallengeWriting | null;
}) {
  const move = useChallengeMove(actions);
  const ownStart = useChallengeStart(actions);
  const start = rereading ? { ...ownStart, busy: true } : ownStart;

  return (
    <ChallengeProvider
      value={{ challenge, hrefs, mockWriting: actions.mockWriting, move, start, writing }}
    >
      {moved && <ChallengeMovedScreen changeId={moved.changeId} effect={moved.effect} />}
      {!moved && writing?.kind === "writing" && <ChallengeWritingScreen run={writing.run} />}
      {!moved && writing?.kind !== "writing" && (
        <ChallengeIntroScreen soundsEnabled={soundsEnabled} />
      )}
    </ChallengeProvider>
  );
}
