import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PlaceDot } from "./drawing-parts";
import { Stage } from "./stage";
import { WordCards } from "./word-cards";

/** A language course's first chapters, each something to do, in place of a word list. */
export function SituationsPicture({ turned }: { turned: boolean }) {
  const t = useExtracted();

  const first = [
    t({
      description: "A language course's chapter, named after what you do in it.",
      message: "Meet someone",
    }),
    t({
      description: "A language course's chapter, named after what you do in it.",
      message: "Order a drink at a café",
    }),
    t({
      description: "A language course's chapter, named after what you do in it.",
      message: "Ask for directions",
    }),
    t({
      description: "A language course's chapter, named after what you do in it.",
      message: "Buy something in a shop",
    }),
  ];

  return (
    <Stage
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
    >
      <WordCards />
    </Stage>
  );
}
