import { cn } from "@zoonk/ui/lib/utils";
import { BoldWords } from "./bold-words";

export const ADDED_MARK =
  "bg-success/15 text-foreground decoration-success rounded-xs underline decoration-2 underline-offset-4";

export const REMOVED_MARK = "bg-destructive/15 text-foreground rounded-xs line-through";

/**
 * The spaces around a changed run stay outside its mark: a mark that starts with a space leaves a
 * lone highlighted sliver at a line's end when the line breaks there. A change of spaces alone
 * stays marked, or it wouldn't show.
 */
export function MarkedWords({
  isCode = false,
  kind,
  text,
}: {
  /** Shows every character as it's stored. */
  isCode?: boolean;
  kind: "added" | "removed";
  text: string;
}) {
  const Mark = kind === "added" ? "ins" : "del";
  const className = cn(kind === "added" ? ADDED_MARK : REMOVED_MARK, "box-decoration-clone px-0.5");

  const {
    lead = "",
    trail = "",
    words = "",
  } = /^(?<lead>\s*)(?<words>[\s\S]*?)(?<trail>\s*)$/u.exec(text)?.groups ?? {};

  if (!words) {
    return <Mark className={className}>{text}</Mark>;
  }

  return (
    <>
      {lead}
      <Mark className={className}>{isCode ? words : <BoldWords text={words} />}</Mark>
      {trail}
    </>
  );
}
