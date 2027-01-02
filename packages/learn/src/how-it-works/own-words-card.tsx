import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Two ways to say one thing, both right. */
export function OwnWordsCard() {
  const t = useExtracted();

  const answers = [
    t({
      description:
        "One of two ways to ask for the same thing in a café, both right. Use two everyday ways in your language.",
      message: "I’d like a coffee, please.",
    }),
    t({
      description:
        "The other of two ways to ask for the same thing in a café, both right. Use two everyday ways in your language.",
      message: "Can I have a coffee?",
    }),
  ];

  return (
    <div className="flex flex-col gap-3 p-5">
      <span className="leading-snug font-medium">
        {t({
          description: "An exercise of a language lesson, answered from memory: what to say.",
          message: "Ask for a coffee",
        })}
      </span>
      {answers.map((answer) => (
        <span
          className="bg-success/15 ring-success flex items-center justify-between gap-3 rounded-lg px-4 py-3.5 leading-snug font-semibold ring-2 ring-inset"
          key={answer}
        >
          {answer}
          <CheckIcon className="text-success size-5 shrink-0" strokeWidth={2.75} />
        </span>
      ))}
    </div>
  );
}
