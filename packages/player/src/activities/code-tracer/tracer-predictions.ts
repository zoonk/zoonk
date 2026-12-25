import { type ActivityRendererProps } from "../activity-renderer";

type Fields = ActivityRendererProps<"codeTracer">["content"]["fields"];
type Pause = Fields["pauses"][number];

function tracedText(fields: Fields, pause: Pause): string {
  const value = fields.trace[pause.step]?.values.find(
    (item) => item.name === pause.variable,
  )?.value;

  return value === undefined ? "" : String(value);
}

function optionText(pause: Pause, optionId: string | undefined): string {
  return pause.options.find((option) => option.id === optionId)?.text ?? "";
}

/** Whether an option of a prediction is the value the run gives. */
export function isRightOption({
  fields,
  optionId,
  pause,
}: {
  fields: Fields;
  optionId: string;
  pause: Pause;
}): boolean {
  return optionText(pause, optionId).trim() === tracedText(fields, pause);
}

/** Each prediction made, with what the learner said and what the run gave. */
export function predictionResults({
  fields,
  predictions,
}: {
  fields: Fields;
  predictions: Readonly<Record<string, string>>;
}) {
  return fields.pauses.flatMap((pause, index) => {
    const guess = predictions[String(index)];

    if (guess === undefined) {
      return [];
    }

    return [
      {
        guess: optionText(pause, guess),
        isRight: isRightOption({ fields, optionId: guess, pause }),
        pause,
        question: pause.question,
        traced: tracedText(fields, pause),
      },
    ];
  });
}
