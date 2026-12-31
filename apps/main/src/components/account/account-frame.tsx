import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";

/** `reading` has room for something to read before deciding, and `lessons` for lessons' screens side by side. */
const MEASURES = {
  lessons: "[--page-measure:60rem]",
  question: "[--page-measure:24rem]",
  reading: "[--page-measure:33.5rem]",
} as const;

/**
 * A page about one decision a signed-in person makes: Zoonk's mark, whose account it is, the question
 * (`AccountContent`) and its answers (`AccountActions`).
 */
export function AccountFrame({
  children,
  measure = "question",
  person,
}: {
  children: React.ReactNode;
  measure?: keyof typeof MEASURES;
  person: { image?: string | null; name: string } | null;
}) {
  return (
    <div
      className={cn(
        "flex min-h-dvh flex-col px-(--page-gutter) pt-5",
        FRAME_GUTTER_CLASS,
        MEASURES[measure],
      )}
    >
      <header className="flex min-h-8 items-center justify-between">
        <ZoonkLogo className="size-7" />
        {person && <PersonAvatar person={person} size="default" />}
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}

export function AccountContent({ children }: { children: React.ReactNode }) {
  return (
    <div className="m-auto flex w-full max-w-(--page-measure) flex-col gap-7 py-10">{children}</div>
  );
}

/** The quiet action, if there is one, then the main one. `note` is what the last press couldn't do. */
export function AccountActions({
  children,
  note,
}: {
  children: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <BottomBar className="mx-auto" note={note}>
      <BottomBarActions>{children}</BottomBarActions>
    </BottomBar>
  );
}
