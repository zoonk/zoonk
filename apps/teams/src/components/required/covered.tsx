import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

/** How many have it today, drawn and counted. */
export function Covered({ all, done }: { all: number; done: number }) {
  const t = useExtracted();

  return (
    <span className="flex shrink-0 items-center gap-4">
      <Meter as="span" className="hidden w-32 sm:block">
        <MeterFill as="span" className="bg-success" share={all === 0 ? 0 : done / all} />
      </Meter>
      <span className="text-foreground min-w-20 text-end">
        {t({
          description: "How many people have a training, beside its name.",
          message: "{done, number} of {all, number}",
          values: { all, done },
        })}
      </span>
    </span>
  );
}

/** The same over a page, as wide as it is. */
export function CoveredBar({ all, done }: { all: number; done: number }) {
  return (
    <Meter className="h-2">
      <MeterFill className="bg-success" share={all === 0 ? 0 : done / all} />
    </Meter>
  );
}
