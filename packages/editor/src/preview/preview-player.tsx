"use client";

import {
  type LessonPreview,
  type PreviewAnswer,
  type PreviewCheck,
} from "@zoonk/core/brands/courses/lesson-preview";
import { LearnLink } from "@zoonk/learn/learn-link";
import { UntrackedLearnProvider } from "@zoonk/learn/learn-provider";
import { StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { goBackOnClick } from "@zoonk/learn/shell/app-history";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import {
  type LessonPlayerAdapters,
  type LessonTutorConfig,
} from "@zoonk/player/lesson/lesson-player-types";
import { checkedAdapters } from "@zoonk/player/preview/checked-adapters";
import { PREVIEW_LEARNER_ID } from "@zoonk/player/preview/preview-lesson";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { getPreparedTutorConnection } from "@zoonk/player/questions/example-tutor";
import { type LessonTutorWords } from "@zoonk/player/questions/tutor-suggestion-words";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { EditScreen } from "./edit-screen";
import { createKeptReader, keepVisit, readKeptVisit } from "./kept-visit";

export type CheckPreviewAnswer = (answer: PreviewAnswer) => Promise<PreviewCheck>;

type PreviewProps = {
  check: CheckPreviewAnswer;
  editHref?: string;
  exitHref: string;
  /** Where people learn for work, the helper is a plain button and never the buddy. */
  isHelp?: boolean;
  isVisitor?: boolean;
  preview: LessonPreview;
  words: LessonTutorWords;
};

/** Goes back to the editor as they left it, instead of opening it again from its top. */
function ReturnLink({ onClick, ...props }: React.ComponentProps<typeof LearnLink>) {
  return (
    <LearnLink
      {...props}
      onClick={(event) => {
        onClick?.(event);
        goBackOnClick(event);
      }}
    />
  );
}

function usePreviewAdapters({
  check,
  lesson,
}: {
  check: CheckPreviewAnswer;
  lesson: LessonPreview["lesson"];
}): LessonPlayerAdapters {
  return useMemo(() => {
    const adapters = checkedAdapters({
      askServer: async (input) => {
        const checked = await check(input);

        return checked.status === "checked"
          ? { result: checked.result, status: "checked" }
          : { status: "failed" };
      },
      lesson,
    });

    return {
      ...adapters,
      completeLesson: async (input) => {
        const outcome = await adapters.completeLesson(input);

        // Trying a lesson earns nothing, so its end doesn't say it did.
        return outcome.status === "completed"
          ? { ...outcome, completion: { ...outcome.completion, brainPower: 0 } }
          : outcome;
      },
      explainAnswer: async ({ answer, stepId }) => {
        const checked = await check({ answer: { kind: "typedAnswer", text: answer }, stepId });

        return checked.status === "checked" && checked.explanation
          ? { explanation: checked.explanation, status: "explained" }
          : { status: "failed" };
      },
    };
  }, [check, lesson]);
}

function usePreviewTutor({
  exitHref,
  isHelp = false,
  isVisitor = false,
  preview: { readyAnswers },
  words: { suggestions, walkThrough },
}: PreviewProps): LessonTutorConfig {
  const t = useExtracted();

  const notHere = isVisitor
    ? t({
        description:
          "In the chat beside a lesson somebody tries before they have an account, when they ask something that has no answer written yet.",
        message: "With an account you can ask anything about this screen.",
      })
    : t(
        "People can ask anything about this screen. This preview only has the answers already written for it.",
      );

  return useMemo(
    () => ({
      buddy: null,
      canAsk: true,
      connection: getPreparedTutorConnection(({ context, suggestion }) => {
        const ready =
          suggestion && context.kind === "step" ? readyAnswers[context.stepId] : undefined;

        return (suggestion && ready?.[suggestion]) ?? notHere;
      }),
      isHelp,
      navigation: { linkComponent: ReturnLink, loginHref: exitHref },
      prompts: { walkThrough },
      suggestions,
    }),
    [exitHref, isHelp, notHere, readyAnswers, suggestions, walkThrough],
  );
}

/** Marks nothing as seen: the story of a lesson nobody took. */
function tellStory(story: React.ReactNode, soundsEnabled: boolean) {
  return (
    <StoryHostProvider
      host={{
        certificatePath: () => "",
        markCertificateShown: () => null,
        markMilestoneShown: () => null,
        soundsEnabled,
      }}
    >
      {story}
    </StoryHostProvider>
  );
}

function PreviewVisit(props: PreviewProps & { isKept: boolean }) {
  const t = useExtracted();

  const {
    check,
    editHref,
    exitHref,
    isKept,
    isVisitor = false,
    preview: { lesson },
  } = props;

  const kept = useMemo(() => (isKept ? readKeptVisit(lesson.id) : null), [isKept, lesson.id]);
  const played = usePreviewAdapters({ check, lesson });

  const adapters = useMemo(
    () => (isVisitor ? keepVisit(played, lesson.id) : played),
    [isVisitor, lesson.id, played],
  );

  const tutor = usePreviewTutor(props);

  const uncheckedReason = isVisitor
    ? t({
        description:
          "Under an answer in somebody's own words that nothing checked, beside the lesson's own answer.",
        message: "Compare it with this one",
      })
    : t("People’s answers get checked. This preview can’t check what someone writes or says.");

  const slots = useMemo(
    () => ({
      completionProviders: tellStory,
      headerAction:
        editHref === undefined
          ? undefined
          : ({ stepId }: { stepId: string | null }) => (
              <EditScreen href={editHref} stepId={stepId} />
            ),
      uncheckedReason,
    }),
    [editHref, uncheckedReason],
  );

  const routes = {
    exit: exitHref,
    exitTo: null,
    mistakes: exitHref,
    nextLesson: null,
    seePlan: () => exitHref,
    signUp: exitHref,
  };

  return (
    <UntrackedLearnProvider>
      <VisitChoicesProvider>
        <SpeechPlayerProvider voice={null}>
          <LessonPlayerProvider
            adapters={adapters}
            lesson={lesson}
            linkComponent={ReturnLink}
            place={kept?.place}
            resume={kept?.answers}
            routes={routes}
            slots={slots}
            soundsEnabled
            tutor={tutor}
            viewer={{ learnerId: PREVIEW_LEARNER_ID }}
          >
            <LessonPlayerShell />
          </LessonPlayerProvider>
        </SpeechPlayerProvider>
      </VisitChoicesProvider>
    </UntrackedLearnProvider>
  );
}

/**
 * Each time it's opened, the lesson starts over as it's live now, except for a visitor who began it in this tab. The
 * server can't know that, so it's read once the page is in the browser.
 */
export function PreviewPlayer(props: PreviewProps) {
  const { bfcacheId } = useRouter();
  const { isVisitor = false, preview } = props;

  const lessonId = isVisitor ? preview.lesson.id : null;
  const readOnce = useMemo(() => createKeptReader(lessonId, bfcacheId), [bfcacheId, lessonId]);
  const isKept = useBrowserValue(readOnce, () => false);
  return <PreviewVisit key={`${bfcacheId}:${isKept}`} {...props} isKept={isKept} />;
}
