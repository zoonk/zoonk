"use client";

import { ListRowTrailing } from "@zoonk/learn/_components/list-group";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

export type Came = { here: number; of: number };

/** How many are at school today, of how many were expected, at the end of a school's or a class's row. */
export function CameToday({ came: { here, of } }: { came: Came }) {
  const t = useExtracted();

  return (
    <>
      <Meter as="span" className="hidden w-48 shrink-0 self-center sm:block">
        <MeterFill as="span" className="bg-success" share={of > 0 ? here / of : 0} />
      </Meter>
      <ListRowTrailing className="w-20 shrink-0 justify-end">
        {t({
          description: "How many students are at school today, of how many were expected.",
          message: "{here, number} of {of, number}",
          values: { here, of },
        })}
      </ListRowTrailing>
    </>
  );
}
