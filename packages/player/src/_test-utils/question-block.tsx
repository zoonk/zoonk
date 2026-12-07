import { QuestionBlock } from "@zoonk/learn/session/question-block/question-block";
import { type StudySayIt } from "@zoonk/learn/session/session-types";
import { type ComponentProps } from "react";
import { vi } from "vitest";
import { useCanSayIt } from "../lesson/can-say-it";
import { type SayItActions, SayItStep } from "../lesson/say-it-step";
import { renderLearnScreen } from "./learn-screen";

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
  placement: false,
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

const BLOCK: Detail["block"] = {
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
  extra: false,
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
  planItemId: null,
  planItemKey: null,
  position: 0,
  practiceNumber: null,
  preparing: false,
  questions: 1,
  refresh: false,
  reinforcement: false,
  screen: "session",
  skip: "offer",
  skipRevision: null,
  status: "active",
  subject: null,
  title: null,
  topics: [],
  waitReason: null,
  weakest: false,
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
      actions={{
        answer,
        continueSession: vi.fn(),
        finish: vi.fn(),
        refresh: vi.fn(),
        stop: vi.fn(),
      }}
      detail={{
        block: { ...BLOCK, ...block },
        hints: true,
        questions: [question],
        sayIt: null,
        trueFalseLabels: "trueFalse",
      }}
      exitHref="/today"
    />,
  );

  return { answer };
}

/** Offers the say-it only while this device can say it today, as the session page does. */
function DeviceQuestionBlock({
  renderSayIt,
  ...props
}: Omit<Props, "renderSayIt"> & { renderSayIt: NonNullable<Props["renderSayIt"]> }) {
  const canSayIt = useCanSayIt();
  return <QuestionBlock {...props} renderSayIt={canSayIt ? renderSayIt : undefined} />;
}

export function openSayItBlock({
  actions,
  onAnswer,
  questions,
  sayIt,
}: {
  actions: SayItActions;
  onAnswer: Props["actions"]["answer"];
  questions: Question[];
  sayIt: StudySayIt;
}) {
  const finish = vi.fn<Props["actions"]["finish"]>(() => Promise.withResolvers<never>().promise);
  const answer = vi.fn(onAnswer);

  renderLearnScreen(
    <DeviceQuestionBlock
      actions={{ answer, continueSession: vi.fn(), finish, refresh: vi.fn(), stop: vi.fn() }}
      detail={{
        block: { ...BLOCK, questions: questions.length },
        hints: true,
        questions,
        sayIt,
        trueFalseLabels: "trueFalse",
      }}
      exitHref="/today"
      renderSayIt={(props) => <SayItStep {...props} actions={actions} runCode={vi.fn()} />}
    />,
  );

  return { answer, finish };
}
