import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { getTextDirection } from "@zoonk/utils/right-to-left";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { CheckIcon, XIcon } from "lucide-react";
import { type ChangedPart } from "../_utils/changed-words";

type ChangedResult = "right" | "wrong";
type ChangedLineSize = "lesson" | "row";

/** A line through a Han or kana character draws another one (了 struck reads as 子), so those are only tinted. */
const STRIKE_CHANGES_CHARACTER = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** `lead` introduces the line to a screen reader, since its ✕ or ✓ is drawn. */
export function ChangedLine({
  lang,
  lead,
  parts,
  result,
  size = "lesson",
}: {
  lang?: string;
  lead: string;
  parts: readonly ChangedPart[];
  result: ChangedResult;
  size?: ChangedLineSize;
}) {
  const Mark = result === "wrong" ? XIcon : CheckIcon;

  return (
    <li className={cn("flex items-start font-medium", size === "row" ? "gap-2" : "gap-3")}>
      <LineMarker aria-hidden="true">
        <Mark
          className={cn(
            size === "row" ? "size-4" : "size-5",
            result === "wrong" ? "text-destructive" : "text-success",
          )}
        />
      </LineMarker>
      <span className="sr-only">{lead}</span>
      <span className="min-w-0">
        <span dir={lang && getTextDirection(lang)} lang={lang}>
          {parts.map((part, index) =>
            part.changed ? (
              <span
                className={cn(
                  "rounded-sm box-decoration-clone px-0.5",
                  result === "wrong"
                    ? "bg-destructive/12 text-destructive-text decoration-destructive/70"
                    : "bg-success/12 text-success-text",
                  result === "wrong" && !STRIKE_CHANGES_CHARACTER.test(part.text) && "line-through",
                )}
                // oxlint-disable-next-line react/no-array-index-key -- A sentence's parts are fixed, so their order is their identity.
                key={index}
              >
                {keepSpacedMarks(part.text)}
              </span>
            ) : (
              keepSpacedMarks(part.text)
            ),
          )}
        </span>
      </span>
    </li>
  );
}
