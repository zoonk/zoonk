import { AccessibilityIcon } from "lucide-react";
import { type ReviewWords } from "./review-words";

/** What a picture says to someone who can't see it. */
export function ReadAloud({ children, words }: { children: React.ReactNode; words: ReviewWords }) {
  return (
    <p className="text-muted-foreground flex gap-2 text-sm">
      <AccessibilityIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="sr-only">{words.parts.alt}</span>
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}
