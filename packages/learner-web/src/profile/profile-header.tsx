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
  isVerified = false,
  line,
  mark,
  name,
}: {
  facts?: React.ReactNode;
  isVerified?: boolean;
  line?: string | null;
  mark: React.ReactNode;
  name: string;
}) {
  return (
    <header className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 pt-2 sm:items-start sm:gap-x-5 sm:gap-y-1">
      <div className="sm:row-span-2">{mark}</div>
      <h1 className="text-title flex min-w-0 items-center gap-2">
        <span className="min-w-0 wrap-anywhere">{name}</span>
        {isVerified && <VerifiedMark />}
      </h1>
      {(line || facts) && (
        <div className="col-span-2 flex flex-col gap-1 sm:col-span-1 sm:col-start-2">
          {line && (
            <p className="text-muted-foreground max-w-2xl text-base text-pretty">{line}</p>
          )}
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
