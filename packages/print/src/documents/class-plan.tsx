import { type CheckQuestion, type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { BoardText, toBoardBlocks } from "../board-text";
import { ClassFigureView } from "../class-figure";
import { type DocumentProps, PrintDocument } from "../print-document";
import { toChoiceLetter } from "../questions";
import { type School, SchoolHeader } from "../school-header";

type PlanStep = Pick<SchoolClass["steps"][number], "board" | "do" | "minutes" | "say" | "title"> & {
  /** What this room does differently, when it has more than a board. */
  change: string | null;
  /** In words, such as "5 min". */
  length: string;
  /** On the clock, such as "9:05". Null for a class nobody gave a time. */
  time: string | null;
  watch: string;
};

/** Every label on the page, in the school's language. */
export type ClassPlanWords = {
  ahead: string;
  ask: string;
  before: string;
  behind: string;
  board: string;
  bring: string;
  careful: string;
  check: string;
  mistakes: string;
  theySay: string;
  trouble: string;
  watch: string;
};

type ClassPlanProps = DocumentProps & {
  /** Under who each thing is for, such as "For each pair × 13". */
  bring: readonly { name: string; things: readonly string[] }[];
  /** Empty when the class has no quick check. */
  check: readonly CheckQuestion[];
  details: string[];
  /** How the class is split for the activity, such as "13 pairs". */
  groups: string;
  icons: React.ComponentProps<typeof ClassFigureView>["icons"];
  plan: Pick<SchoolClass, "activity" | "ahead" | "behind" | "goal" | "mistakes">;
  school: School;
  steps: readonly PlanStep[];
  title: string;
  words: ClassPlanWords;
};

function Step({ step, words }: { step: PlanStep; words: ClassPlanWords }) {
  return (
    <li style={{ flexGrow: step.minutes }}>
      <p data-slot="plan-time">
        <strong>{step.time ?? step.length}</strong>
        {step.time && <span>{step.length}</span>}
      </p>
      <div>
        <h2>{step.title}</h2>
        <p>{step.do}</p>
        {step.say && (
          <p data-slot="plan-say">
            <q>{step.say}</q>
          </p>
        )}
        {step.change && <p>{step.change}</p>}
        <p data-slot="plan-watch">
          <b>{words.watch}</b> {step.watch}
        </p>
      </div>
      {step.board && (
        <div data-slot="plan-board">
          <b>{words.board}</b>
          <BoardText text={step.board} />
        </div>
      )}
    </li>
  );
}

function Labeled({ label, text }: { label: string; text: string | null }) {
  return (
    text && (
      <p>
        <b>{label}</b> {text}
      </p>
    )
  );
}

function Activity({
  activity,
  groups,
  words,
}: {
  activity: SchoolClass["activity"];
  groups: string;
  words: ClassPlanWords;
}) {
  return (
    <section>
      <h2>{activity.title}</h2>
      <Labeled label={groups} text={activity.groups} />
      <Labeled label={words.before} text={activity.prepare} />
      <ol data-slot="activity-steps">
        {activity.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p data-slot="plan-say">
        <q>{activity.question}</q>
      </p>
      <Labeled label={words.theySay} text={activity.answer} />
      <Labeled label={words.trouble} text={activity.trouble} />
      <Labeled label={words.careful} text={activity.safety} />
    </section>
  );
}

/** The table a question is about, already written out for the board. */
function isOnBoard({ board, figure }: Pick<CheckQuestion, "board" | "figure">): boolean {
  return (
    figure?.kind === "table" &&
    board !== null &&
    toBoardBlocks(board).some((block) => block.kind === "table" && block.cells.length > 1)
  );
}

function Check({
  check,
  icons,
  words,
}: {
  check: ClassPlanProps["check"];
  icons: ClassPlanProps["icons"];
  words: ClassPlanWords;
}) {
  return (
    <section data-slot="plan-check">
      <h2>{words.check}</h2>
      <ol>
        {check.map(({ board, figure, options, question }, index) => (
          <li key={question}>
            <p>
              <b>{index + 1}</b> {question}
            </p>
            {board && <BoardText text={board} />}
            {figure && !isOnBoard({ board, figure }) && (
              <ClassFigureView
                figure={figure}
                icons={icons}
                id={`plan-check-${index}`}
                label={question}
              />
            )}
            <ul>
              {options.map(({ isCorrect, text }, option) => (
                <li data-right={isCorrect || undefined} key={text}>
                  <b>{toChoiceLetter(option)}</b> {text}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

function SetOfThings({ set: { name, things } }: { set: ClassPlanProps["bring"][number] }) {
  return (
    <div>
      <p>{name}</p>
      <ul data-slot="tick-list">
        {things.map((thing) => (
          <li key={thing}>{thing}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A class on one sheet. The front is the class at a glance, with what goes on the board beside
 * each step and more room for the longer ones; the back has what's read once: the activity, the likely mistakes and the quick check.
 */
export function ClassPlan({
  bring,
  check,
  details,
  groups,
  icons,
  plan: { activity, ahead, behind, goal, mistakes },
  school,
  steps,
  title,
  words,
  ...document
}: ClassPlanProps) {
  return (
    <PrintDocument {...document} footer={`${school.name} · ${title}`} kind="class-plan">
      <div data-slot="plan-front">
        <SchoolHeader details={details} school={school} />
        <h1>{title}</h1>
        <section>
          <h2>{words.bring}</h2>
          <div data-slot="plan-sets">
            {bring.map((set) => (
              <SetOfThings key={set.name} set={set} />
            ))}
          </div>
        </section>
        <ol data-slot="plan-steps">
          {steps.map((step) => (
            <Step key={step.title} step={step} words={words} />
          ))}
        </ol>
      </div>
      <div data-slot="plan-back">
        <p data-slot="plan-say">{goal}</p>
        <Activity activity={activity} groups={groups} words={words} />
        <section>
          <h2>{words.mistakes}</h2>
          {mistakes.map(({ ask, noticed, seen }) => (
            <div data-slot="plan-mistake" key={seen}>
              <p>{seen}</p>
              <Labeled label={words.ask} text={ask} />
              <p>{noticed}</p>
            </div>
          ))}
          <Labeled label={words.behind} text={behind} />
          <Labeled label={words.ahead} text={ahead} />
        </section>
        {check.length > 0 && <Check check={check} icons={icons} words={words} />}
      </div>
    </PrintDocument>
  );
}
