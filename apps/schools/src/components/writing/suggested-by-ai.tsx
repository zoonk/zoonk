import { SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Beside words for a student that AI wrote, until their teacher changes them. */
export function SuggestedByAi() {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <SparklesIcon aria-hidden="true" className="size-3.5 shrink-0" />
      {t({
        description:
          "Beside words about a student's text that AI wrote and their teacher hasn't changed.",
        message: "Suggested by AI",
      })}
    </span>
  );
}
