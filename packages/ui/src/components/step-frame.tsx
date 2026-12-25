import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * The room and the title of one step outside the app's frame: one question to a screen, on a company's page or while
 * a school is set up.
 */
export function StepFrame({
  bar,
  children,
  line,
  title,
  top,
  wide = false,
  ...props
}: Omit<React.ComponentProps<"main">, "title"> & {
  /** What's pinned under it. */
  bar?: React.ReactNode;
  /** Under the title, for a step that needs one more fact. */
  line?: React.ReactNode;
  /** Left out where what's inside has its own. */
  title?: React.ReactNode;
  /** The row over the title, whose room is there without it. */
  top?: React.ReactNode;
  /** Room for something beside the step on a computer. */
  wide?: boolean;
}) {
  return (
    <div
      className={cn("bg-background flex min-h-dvh flex-col px-(--page-gutter)", FRAME_GUTTER_CLASS)}
    >
      <header className="flex h-16 shrink-0 items-center">{top}</header>

      <main
        className={cn(
          "mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 pt-4 pb-10 lg:pt-14",
          wide && "lg:max-w-5xl",
        )}
        {...props}
      >
        {title && (
          <div className="flex flex-col gap-3">
            <PageTitle variant="headline">{title}</PageTitle>
            {line && <p className="text-muted-foreground text-base text-pretty">{line}</p>}
          </div>
        )}
        {children}
      </main>

      {bar}
    </div>
  );
}
