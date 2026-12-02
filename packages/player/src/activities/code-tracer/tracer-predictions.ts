import { type ActivityRendererProps } from "../activity-renderer";

type Fields = ActivityRendererProps<"codeTracer">["content"]["fields"];
type Pause = Fields["pauses"][number];
type Pairs = Readonly<Record<string, string>>;

function tracedText(fields: Fields, pause: Pause): string {
  const value = fields.trace[pause.step]?.values.find(
    (item) => item.name === pause.variable,
  )?.value;

  return value === undefined ? "" : String(value);
}

function optionText(pause: Pause, optionId: string | undefined): string {
  return pause.options.find((option) => option.id === optionId)?.text ?? "";
}

function isRightOption({
  expected,
  fields,
  index,
  optionId,
  pause,
}: {
  expected: Pairs | null;
  fields: Fields;
  index: number;
  optionId: string;
  pause: Pause;
}): boolean {
  const rightId = expected?.[String(index)];

  return rightId === undefined
    ? optionText(pause, optionId).trim() === tracedText(fields, pause)
    : optionId === rightId;
}

/** Whether an option of the prediction still open at a check is the value the run gives. */
export function optionResult({
  asked,
  expectedPairs,
  fields,
  optionId,
}: {
  asked: { index: number; pause: Pause };
  expectedPairs: Pairs | null;
  fields: Fields;
  optionId: string;
}): "right" | "wrong" {
  return isRightOption({ expected: expectedPairs, fields, optionId, ...asked }) ? "right" : "wrong";
}

/** Each prediction made, with what the learner said and what the run gave. */
export function predictionResults({
  expected,
  fields,
  predictions,
}: {
  expected: Pairs | null;
  fields: Fields;
  predictions: Pairs;
}) {
  return fields.pauses.flatMap((pause, index) => {
    const guess = predictions[String(index)];

    if (guess === undefined) {
      return [];
    }

    return [
      {
        guess: optionText(pause, guess),
        isRight: isRightOption({ expected, fields, index, optionId: guess, pause }),
        pause,
        question: pause.question,
        traced: tracedText(fields, pause),
      },
    ];
  });
}
