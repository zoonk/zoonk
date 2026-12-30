import { cn } from "@zoonk/ui/lib/utils";
import { VerifiedMark } from "./verified-mark";

/** The mark's size, with its corner, for a mark that has a shape of its own. */
export const PROFILE_MARK_CLASS = "size-13 sm:size-20";

/**
 * What a page is about: its mark, its name, one line, then one quiet row of where to find it. A
 * company, a product and whatever else has a page of its own share it. On a phone the words go under
 * the mark, so they keep the screen's width.
 */
export function ProfileHeader({
  facts,
  headline,
  isVerified = false,
  line,
  mark,
  name,
}: {
  facts?: React.ReactNode;
  /** What somebody does and where, in the text color over their line. */
  headline?: React.ReactNode;
  isVerified?: boolean;
  line?: React.ReactNode;
  /** Left out where the page's own bar already has it. */
  mark?: React.ReactNode;
  /** Its placeholder too, while the page loads. */
  name: React.ReactNode;
}) {
  return (
    <header
      className={cn(
        "grid items-center gap-y-3 pt-2 sm:gap-y-1",
        mark ? "grid-cols-[auto_minmax(0,1fr)] gap-x-4 sm:gap-x-5" : "grid-cols-1",
      )}
    >
      {mark && <div className="sm:row-span-2">{mark}</div>}
      {/* The rows share what a tall mark leaves over, and the words meet in the middle. */}
      <h1 className="text-title flex min-w-0 items-center gap-2 sm:self-end">
        <span className="min-w-0 wrap-anywhere">{name}</span>
        {isVerified && <VerifiedMark />}
      </h1>
      {(headline || line || facts) && (
        <div
          className={cn(
            "flex flex-col gap-1 sm:self-start",
            mark && "col-span-2 sm:col-span-1 sm:col-start-2",
          )}
          data-slot="profile-words"
        >
          {headline && <p className="max-w-2xl text-base text-pretty">{headline}</p>}
          {line && <p className="text-muted-foreground max-w-2xl text-base text-pretty">{line}</p>}
          {facts && (
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-sm">
              {facts}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
