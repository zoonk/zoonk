import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PaperDesk, PlaceDot } from "./paper-desk";

/** The first words a language course usually teaches, in the learner's own language. */
function WordsPaper() {
  const t = useExtracted();

  const words = [
    t({ description: "[beginner-word] One of a language course's first words.", message: "apple" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "boy" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "cat" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "milk" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "bread" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "girl" }),
  ];

  return (
    <div className="leading-[1.75em]">
      <p className="text-[1.05em] font-bold">{t("Lesson 1")}</p>
      {words.map((word, index) => (
        <p key={word}>
          {index + 1}. {word}
        </p>
      ))}
    </div>
  );
}

/** A language course's first chapters, each something to do, in place of a word list. */
export function SituationsPicture({
  className,
  turned = true,
}: {
  className?: string;
  turned?: boolean;
}) {
  const t = useExtracted();

  const first = [
    t({
      description: "[situation] A language course's chapter, named after what you do in it.",
      message: "Meet someone",
    }),
    t({
      description: "[situation] A language course's chapter, named after what you do in it.",
      message: "Order a drink at a café",
    }),
    t({
      description: "[situation] A language course's chapter, named after what you do in it.",
      message: "Find a place in a building",
    }),
    t({
      description: "[situation] A language course's chapter, named after what you do in it.",
      message: "Buy something in a shop",
    }),
  ];

  return (
    <PaperDesk
      card={
        turned && (
          <ol className="flex flex-col gap-[0.1em] p-[0.7em]">
            {first.map((situation, index) => (
              <li
                className={cn(
                  "flex items-center gap-[0.8em] rounded-[0.6em] px-[0.8em] py-[0.7em]",
                  index === 0 && "bg-muted",
                )}
                key={situation}
              >
                <PlaceDot next={index === 0} />
                <span
                  className={cn(
                    "line-clamp-2 leading-[1.3em]",
                    index === 0 ? "text-[1.0625em] font-semibold" : "font-medium",
                  )}
                >
                  {situation}
                </span>
              </li>
            ))}
          </ol>
        )
      }
      className={className}
    >
      <WordsPaper />
    </PaperDesk>
  );
}
