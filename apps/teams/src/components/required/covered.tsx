import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

export function Covered({ all, done }: { all: number; done: number }) {
  const t = useExtracted();

  return (
    <span className="flex shrink-0 items-center gap-4">
      <Meter as="span" className="hidden w-32 sm:block">
        <MeterFill as="span" className="bg-success" share={all === 0 ? 0 : done / all} />
      </Meter>
      <span className="min-w-20 text-end">
        {t({
          description: "How many people have a training, beside its name.",
          message: "{done, number} of {all, plural, one {# person} other {# people}}",
          values: { all, done },
        })}
      </span>
    </span>
  );
}

export function CoveredBar({ all, done }: { all: number; done: number }) {
  return (
    <Meter>
      <MeterFill className="bg-success" share={all === 0 ? 0 : done / all} />
    </Meter>
  );
}

export function PeopleCovered({ all, done }: { all: number; done: number }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-4">
      <BigQuantity>
        {t({
          description: "A big number: how many of the people who have to take a training took it.",
          message: "{done, number} of {all, plural, one {# person} other {# people}}",
          values: { all, done },
        })}
      </BigQuantity>
      <CoveredBar all={all} done={done} />
    </div>
  );
}
