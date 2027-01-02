import { SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";

function ByAi({ children }: React.PropsWithChildren) {
  return (
    <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <SparklesIcon aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}

/** Beside words for a student that AI wrote, until their teacher changes them. */
export function SuggestedByAi() {
  const t = useExtracted();

  return (
    <ByAi>
      {t({
        description:
          "Beside words about a student's text that AI wrote and their teacher hasn't changed.",
        message: "Suggested by AI",
      })}
    </ByAi>
  );
}

/** Beside what's judged, while the passage marked in the text for it is one AI found. */
export function HighlightedByAi() {
  const t = useExtracted();

  return (
    <ByAi>
      {t({
        description:
          "Says who marked a passage in a student's text, which is in color over this: AI did, and the teacher can mark another.",
        message: "Highlighted by AI",
      })}
    </ByAi>
  );
}
