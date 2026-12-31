import { cn } from "@zoonk/ui/lib/utils";
import { PROFILE_FACTS_CLASS } from "./profile-facts";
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
        "grid items-center gap-y-3 pt-2 sm:items-start sm:gap-y-1",
        // The second row takes what's left of a tall mark, so few words still sit close to the name.
        mark
          ? "grid-cols-[auto_minmax(0,1fr)] gap-x-4 sm:grid-rows-[auto_1fr] sm:gap-x-5"
          : "grid-cols-1",
      )}
    >
      {mark && <div className="sm:row-span-2">{mark}</div>}
      <h1 className="text-title min-w-0 wrap-anywhere">
        {name}
        {isVerified && (
          <>
            {/* Joined to the last word, so the check never starts a line alone. */}
            {"\u00A0"}
            <VerifiedMark className="inline-block -translate-y-0.75 align-middle" />
          </>
        )}
      </h1>
      {(headline || line || facts) && (
        <div
          className={cn("flex flex-col gap-1", mark && "col-span-2 sm:col-span-1 sm:col-start-2")}
        >
          {headline && <p className="max-w-2xl text-base text-pretty">{headline}</p>}
          {line && <p className="text-muted-foreground max-w-2xl text-base text-pretty">{line}</p>}
          {facts && (
            <div className={cn("text-muted-foreground pt-1 text-sm", PROFILE_FACTS_CLASS)}>
              {facts}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
