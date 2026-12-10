import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";
import { type ChangedWords } from "../_utils/changed-words";

type ChangedResult = "right" | "wrong";

/** A changed run of words keeps its spacing outside the mark, so the mark hugs the words. */
function ChangedRun({ changed, result }: { changed: string; result: ChangedResult }) {
  const words = changed.trimEnd();

  if (!words) {
    return changed;
  }

  return (
    <>
      <span
        className={cn(
          "rounded-sm px-0.5",
          result === "wrong"
            ? "bg-destructive/12 text-destructive-text decoration-destructive/70 line-through"
            : "bg-success/12 text-success-text",
        )}
      >
        {words}
      </span>
      {changed.slice(words.length)}
    </>
  );
}

/**
 * A wrong sentence or its fix, with the words that differ marked: struck on the wrong line, tinted
 * on the right one. `lead` introduces the line to a screen reader, since the ✕ and ✓ are drawn.
 */
export function ChangedLine({
  className,
  lang,
  lead,
  parts,
  result,
}: {
  className?: string;
  lang?: string;
  lead: string;
  parts: ChangedWords;
  result: ChangedResult;
}) {
  const Mark = result === "wrong" ? XIcon : CheckIcon;

  return (
    <li className={cn("flex items-baseline gap-3", className)}>
      <Mark
        aria-hidden="true"
        className={cn(
          "size-4 shrink-0 translate-y-0.5",
          result === "wrong" ? "text-destructive" : "text-success",
        )}
      />
      <span className="sr-only">{lead}</span>
      <span className="min-w-0">
        <span dir={lang ? "auto" : undefined} lang={lang}>
          {parts.before}
          <ChangedRun changed={parts.changed} result={result} />
          {parts.after}
        </span>
      </span>
    </li>
  );
}
