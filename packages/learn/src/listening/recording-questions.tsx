import { useExtracted } from "next-intl";
import { ItemLine } from "../questions/item-text";

type RecordingQuestion = {
  itemId: string;
  question: string;
  set?: { id: string; listening?: unknown; position: number } | null;
};

/** What else to listen for: the recording plays only once or twice for all its questions. */
export function RecordingQuestions({
  question,
  questions,
}: {
  question: RecordingQuestion;
  questions: readonly RecordingQuestion[];
}) {
  const t = useExtracted();
  const { set } = question;

  if (!set?.listening) {
    return null;
  }

  const current = questions.findIndex((other) => other.itemId === question.itemId);

  const ahead = questions
    .slice(current + 1)
    .flatMap((next) => (next.set?.id === set.id ? [{ ...next, set: next.set }] : []));

  if (ahead.length === 0) {
    return null;
  }

  return (
    <section aria-label={t("Next questions")} className="flex flex-col gap-2 pt-2 text-sm">
      <h3 className="font-medium">{t("Next questions")}</h3>
      <ol className="text-muted-foreground grid grid-cols-[auto_1fr] gap-x-2 gap-y-1.5">
        {ahead.map((next) => (
          <li className="col-span-2 grid grid-cols-subgrid" key={next.itemId}>
            <span className="tabular-nums">{next.set.position + 1}.</span>
            <div className="min-w-0">
              <ItemLine text={next.question} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
