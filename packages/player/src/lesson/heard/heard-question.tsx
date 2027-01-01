"use client";

import { type HeardView } from "@zoonk/core/schools/work/show-question";
import { QuestionOptionProvider } from "@zoonk/learn/_components/question-option";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useListeningOption } from "../../components/use-listening-option";
import { VisitChoicesProvider } from "../../preview/visit-choices";
import { useAudioPreload } from "../../use-audio-preload";
import { type PlayableStepImage } from "../lesson-player-types";
import { HeardScreen } from "./heard-screen";
import { type HeardStep } from "./heard-step";
import { HeardClipsContext, useHeardVoice } from "./use-heard-voice";

/** A question that's heard, as a practice or a test asks it: with no key, and in a test no reason. */
export type AskedByVoice = {
  heard: HeardView;
  image: Omit<PlayableStepImage, "id"> | null;
  options: readonly string[];
  question: string;
  questionId: string;
};

function listClips({ heard: { answers, audioUrl, count } }: AskedByVoice): (string | null)[] {
  return [
    audioUrl,
    ...count.map((place) => place.audioUrl),
    ...answers.flatMap((answer) => [answer.audioUrl, answer.reasonAudioUrl]),
  ];
}

function Clips({
  children,
  questions,
}: React.PropsWithChildren<{ questions: readonly AskedByVoice[] }>) {
  const sourceFor = useAudioPreload(questions.flatMap((question) => listClips(question)));
  return <HeardClipsContext value={sourceFor}>{children}</HeardClipsContext>;
}

/** Around the questions of one piece of work, whose clips all come as it opens. */
export function HeardQuestions(
  props: React.PropsWithChildren<{ questions: readonly AskedByVoice[] }>,
) {
  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <QuestionOptionProvider>
          <Clips {...props} />
        </QuestionOptionProvider>
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}

const withId = (image: Omit<PlayableStepImage, "id">): PlayableStepImage => ({ ...image, id: "" });

/** As its lesson's own screen takes it. Each answer goes by its place. */
function toStep({
  question: { heard, image, options, question, questionId },
  reason,
  rightIndex,
}: {
  question: AskedByVoice;
  reason: string;
  rightIndex: number | null;
}): Extract<HeardStep, { kind: "check" }> {
  return {
    citation: null,
    content: {
      basis: null,
      heard: heard.words ? { words: heard.words } : {},
      options: options.map((text, index) => ({
        id: String(index),
        isCorrect: index === rightIndex,
        reason,
        text,
      })),
      question,
    },
    id: questionId,
    image: image && withId(image),
    imagePending: false,
    kind: "check",
    marks: null,
    optionPictures: Object.fromEntries(
      heard.answers.map(({ picture }, index) => [String(index), withId(picture)]),
    ),
    position: 0,
    skillId: null,
    voice: { audioUrl: heard.audioUrl, ...(heard.count.length > 0 && { count: heard.count }) },
  };
}

/**
 * One question in its lesson's own screen: it says itself as it opens, names what's touched, and says why once there's
 * a verdict. Until then nothing on it tells which answer is right.
 */
export function HeardQuestion({
  onPick,
  picked,
  question,
  verdict = null,
}: {
  onPick: (index: number) => void;
  picked: number | null;
  question: AskedByVoice;
  /** What was right, once it was checked. Null before it, and always in a test. */
  verdict?: { reason: string; rightIndex: number | null } | null;
}) {
  const cantListen = useListeningOption({ asksByEar: true });
  const { answers, audioUrl } = question.heard;
  const opening = cantListen ? null : audioUrl;
  const reasonUrl = verdict && picked !== null ? (answers[picked]?.reasonAudioUrl ?? null) : null;
  const voice = useHeardVoice({ opening, verdict: cantListen ? null : reasonUrl });

  const step = toStep({
    question,
    reason: verdict?.reason ?? "",
    rightIndex: verdict?.rightIndex ?? null,
  });

  return (
    <HeardScreen
      image={step.image}
      isLocked={verdict !== null}
      onPick={({ id }) => {
        const index = Number(id);
        onPick(index);

        if (!cantListen) {
          voice.say(answers[index]?.audioUrl ?? null);
        }
      }}
      onReplay={cantListen ? null : () => voice.say(reasonUrl ?? opening)}
      pickedId={picked === null ? null : String(picked)}
      showsWords={cantListen || voice.hasFailed}
      step={step}
      verdict={verdict && "checked"}
      voice={voice}
    />
  );
}
