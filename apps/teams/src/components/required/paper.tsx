import { PlaceBack } from "@zoonk/learn/shell/place-back";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/bottom-bar";
import { PageTopBar } from "@zoonk/ui/components/page-top";
import { cn } from "@zoonk/ui/lib/utils";

/** A page made to be printed: the same on a screen and on paper, but for the way back and the bar. */
export function Paper({
  back,
  bar,
  children,
}: {
  back?: React.ComponentProps<typeof PlaceBack>;
  bar: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "bg-background text-foreground flex min-h-dvh flex-col px-(--page-gutter) print:min-h-0 print:px-0",
        FRAME_GUTTER_CLASS,
      )}
    >
      {back && (
        <div className="contents print:hidden">
          <PageTopBar back={<PlaceBack {...back} />} />
        </div>
      )}
      <main
        className={cn(
          "mx-auto w-full max-w-5xl flex-1 pb-10 print:max-w-none print:py-0",
          !back && "pt-10",
        )}
      >
        {children}
      </main>
      {bar}
    </div>
  );
}
