import { cn } from "@zoonk/ui/lib/utils";
import { TITLE_ROW_CLASS, TRUNCATED_TITLE_CLASS } from "../_components/title-row";

/** Alone, the name's line is the face's 32px, so the name sits level with the face. */
export const BUDDY_NAME_CLASS = cn(
  TRUNCATED_TITLE_CLASS,
  "text-sm leading-8 font-semibold in-data-described:leading-5",
);

/** `title` is the host's own heading wearing `BUDDY_NAME_CLASS`. */
export function BuddyIdentityRow({
  description,
  face,
  title,
}: {
  description: React.ReactNode;
  face: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5" data-described="" data-slot="buddy-identity-row">
      {face}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={TITLE_ROW_CLASS}>{title}</div>
        {description}
      </div>
    </div>
  );
}
