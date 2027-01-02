import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PlaceDot } from "./drawing-parts";

/** What a language plan starts with: things to do in it, in the order they're learned. */
export function SituationsCard() {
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
    <ol className="flex flex-col gap-0.5 p-3">
      {first.map((situation, index) => (
        <li
          className={cn("flex items-center gap-3 rounded-lg p-3", index === 0 && "bg-muted")}
          key={situation}
        >
          <PlaceDot next={index === 0} />
          <span
            className={cn(
              "line-clamp-2 leading-snug",
              index === 0 ? "font-semibold" : "font-medium",
            )}
          >
            {situation}
          </span>
        </li>
      ))}
    </ol>
  );
}
