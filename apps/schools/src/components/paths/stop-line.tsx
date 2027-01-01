import { type ShownStop, StopPicture } from "./stop-picture";

/** With large letters on a phone the words get the whole width, under the picture, and the button stays over its end. */
export const STOP_SHOWN_CLASS =
  "flex min-w-0 flex-1 items-center gap-4 py-2.5 @max-[15rem]:flex-wrap @max-[15rem]:gap-y-3";

/** An activity in a list: its picture, its name and a line about it. It goes in something with `STOP_SHOWN_CLASS`. */
export function StopWords({ line, stop }: { line: string; stop: ShownStop }) {
  return (
    <>
      <StopPicture className="size-13" stop={stop} />
      <span className="flex min-w-0 flex-1 flex-col @max-[15rem]:order-last @max-[15rem]:basis-full">
        <span className="leading-5 font-medium wrap-anywhere">{stop.title}</span>
        <span className="text-muted-foreground text-sm">{line}</span>
      </span>
    </>
  );
}

/** That activity beside what can be done with it here. */
export function StopLine({
  action,
  children,
}: {
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex items-center gap-3">
      {children}
      {action && (
        <span className="shrink-0 @max-[15rem]:absolute @max-[15rem]:inset-e-0 @max-[15rem]:top-4">
          {action}
        </span>
      )}
    </div>
  );
}
