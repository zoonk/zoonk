import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** More squares than this are counted, not seen. */
const MOST_SQUARES = 8;

function Squares({ done, total, underWay }: { done: number; total: number; underWay: number }) {
  return (
    <span aria-hidden="true" className="flex" style={{ gap: 3 }}>
      {Array.from({ length: total }, (_, index) => (
        <span
          className={cn(
            "bg-surface-3 block size-2 rounded-xs forced-color-adjust-none",
            index < done && "bg-success",
            index >= done &&
              index < done + underWay &&
              "ring-success bg-transparent ring-[1.5px] ring-inset",
          )}
          key={index}
        />
      ))}
    </span>
  );
}

/** How many of them have done it: a square a person while they can be counted at a glance, then a thin bar. */
export function PeopleMeter({
  className,
  done,
  total,
  underWay = 0,
}: {
  className?: string;
  done: number;
  total: number;
  underWay?: number;
}) {
  const t = useExtracted();

  if (total <= 0) {
    return null;
  }

  return (
    <span className={cn("inline-flex items-center", className)} data-slot="people-meter">
      {total <= MOST_SQUARES ? (
        <Squares done={done} total={total} underWay={underWay} />
      ) : (
        <Meter as="span" className="w-24 max-w-full" style={{ minWidth: "3rem" }}>
          <MeterFill as="span" className="bg-success" share={done / total} />
        </Meter>
      )}
      <span className="sr-only">
        {t({
          description:
            "Read aloud for squares or a bar: how many of the people a course was given to have finished it.",
          message: "{done, number} of {total, plural, one {# person} other {# people}} done",
          values: { done, total },
        })}
        {underWay > 0 &&
          t({
            description:
              "Read aloud right after how many people have finished a course: how many more have started it.",
            message: ", {count, number} under way",
            values: { count: underWay },
          })}
      </span>
    </span>
  );
}
