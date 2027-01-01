import { LearnLink } from "@zoonk/learn/learn-link";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ShownStop, StopPicture, useStopKinds } from "./stop-picture";

/** What a screen reader hears of an activity, which the picture and its mark say to everybody else. */
function useStopWords() {
  const t = useExtracted();
  const kinds = useStopKinds();

  return ({ isDone = false, kind, state = "ready", title }: ShownStop) =>
    [
      `${kinds[kind]}: ${title}`,
      isDone &&
        t({
          description:
            "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
          id: "studyItemDone",
          message: "Done",
        }),
      state === "missing" &&
        t({
          description: "Said by a screen reader after an activity nobody has written.",
          message: "Not made yet",
        }),
      state === "making" &&
        t({ description: "A lesson that isn't ready yet.", message: "Being made" }),
    ]
      .filter(Boolean)
      .join(", ");
}

/** A path's activities in the order they're done. It wraps, so a long one is never cut. */
export function StopChain({
  stops,
}: {
  stops: readonly (ShownStop & {
    /** Where what they did is. Left out, it's only a picture. */
    href?: string;
    key: string;
  })[];
}) {
  const sayStop = useStopWords();

  return (
    <ol className="flex flex-wrap gap-x-2 gap-y-4 ps-0.5 pe-2 pb-2">
      {stops.map(({ href, key, ...stop }, index) => (
        <li className="flex items-center gap-2" key={key}>
          {index > 0 && (
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 rtl:rotate-180"
            />
          )}
          {href ? (
            <LearnLink
              aria-label={sayStop(stop)}
              className="focus-visible:ring-ring/50 press rounded-2xl outline-none focus-visible:ring-[3px]"
              href={href}
            >
              <StopPicture stop={stop} />
            </LearnLink>
          ) : (
            <>
              <StopPicture stop={stop} />
              <span className="sr-only">{sayStop(stop)}</span>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
