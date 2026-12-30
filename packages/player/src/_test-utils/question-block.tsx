import { QuestionBlock } from "@zoonk/learn/session/question-block/question-block";
import { ScreenBlock } from "@zoonk/learn/session/question-block/screen-block";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { type ComponentProps } from "react";
import { vi } from "vitest";
import { BlockScreen, type BlockScreenActions } from "../lesson/block-screen";
import { renderLearnScreen } from "./learn-screen";
import { speechClips } from "./speech-clips";

type Props = ComponentProps<typeof QuestionBlock>;
type Detail = Props["detail"];
type Question = Detail["questions"][number];

const ASKED = {
  answered: null,
  capsuleKey: null,
  citation: null,
  context: null,
  drill: null,
  entry: null,
  image: null,
  itemId: "question",
  key: null,
  left: null,
  mistakeId: null,
  quoted: false,
  right: null,
  set: null,
  skillId: "skill",
  unit: null,
  visual: null,
} as const;

export function choiceQuestion({
  options,
  question,
  select = 1,
}: {
  options: string[];
  question: string;
  select?: NonNullable<Question["select"]>;
}): Question {
  return { ...ASKED, format: "multipleChoice", options, question, select };
}

export function statementQuestion(question: string): Question {
  return { ...ASKED, format: "trueFalse", options: null, question, select: null };
}

export const BLOCK: Detail["block"] = {
  answered: 0,
  areaId: null,
  areas: [],
  brainPower: 0,
  canDo: null,
  canTestOut: false,
  capsules: [],
  chapterId: null,
  checkpoint: null,
  estimatedBrainPower: 10,
  estimatedMinutes: 4,
  fullReview: false,
  goalConnection: null,
  id: "block",
  kind: "practice",
  lesson: null,
  lessonId: null,
  maps: null,
  mistakesOnly: false,
  netScored: false,
  oftenTested: false,
  opensInPlayer: false,
  patternId: null,
  planItemId: null,
  planItemKey: null,
  position: 0,
  questions: 1,
  refresh: false,
  reinforcement: false,
  returning: null,
  screen: "session",
  status: "active",
  subject: null,
  title: null,
  topics: [],
};

/** A session's practice block that asks one question. Unless `onAnswer` says, its check never comes back, so the screen stays on the question it sent. */
export function openQuestionBlock({
  block,
  onAnswer = () => Promise.withResolvers<never>().promise,
  question,
}: {
  block?: Partial<Detail["block"]>;
  onAnswer?: Props["actions"]["answer"];
  question: Question;
}) {
  const answer = vi.fn(onAnswer);

  renderLearnScreen(
    <QuestionBlock
      actions={{ answer, continueSession: vi.fn(), finish: vi.fn(), refresh: vi.fn() }}
      detail={{
        block: { ...BLOCK, ...block },
        hints: true,
        questions: [question],
        trueFalseLabels: "trueFalse",
      }}
      exitHref="/today"
    />,
  );

  return { answer };
}

/** A block whose questions play on their lesson screens, as the session page draws it. */
export function openScreenBlock({
  actions,
  questions,
}: {
  actions: BlockScreenActions;
  questions: Question[];
}) {
  const finish = vi.fn<Props["actions"]["finish"]>(() => Promise.withResolvers<never>().promise);

  renderLearnScreen(
    <SpeechPlayerProvider voice={speechClips()}>
      <ScreenBlock
        actions={{ answer: vi.fn(), continueSession: vi.fn(), finish, refresh: vi.fn() }}
        detail={{
          block: { ...BLOCK, questions: questions.length },
          hints: true,
          questions,
          trueFalseLabels: "trueFalse",
        }}
        exitHref="/today"
        renderScreen={(props) => <BlockScreen {...props} actions={actions} runCode={vi.fn()} />}
      />
    </SpeechPlayerProvider>,
  );

  return { finish };
}
