"use client";

import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useTestDays } from "../tests/use-test-days";
import { ClassesDone, ClassesLeft } from "./round-classes";
import { GivenRoundMenu } from "./round-menu";
import { useClassesDone } from "./use-classes-done";
import { WrongKeys } from "./wrong-keys";

type Progress = NonNullable<RoundPage["progress"]>;

/** How many classes gave it, then the ones that still have to and who teaches them. Never how anyone did. */
export function GivenRound({
  back,
  page,
}: {
  back: { href: string; label: string };
  page: RoundPage & { progress: Progress };
}) {
  const showDays = useTestDays();
  const sayDone = useClassesDone();

  const {
    progress: { done, of },
    round: { firstDay, isOver, lastDay, title, today },
  } = page;

  return (
    <PlaceChildPage
      actions={<GivenRoundMenu page={page} />}
      back={back}
      subtitle={!isOver && lastDay && showDays({ day: lastDay, opensOn: firstDay, today })}
      title={title}
    >
      <div className="flex flex-col gap-3">
        <BigQuantity>{sayDone({ done, of })}</BigQuantity>
        <Meter>
          <MeterFill className="bg-success" share={of > 0 ? done / of : 0} />
        </Meter>
      </div>
      <WrongKeys keys={page.keysToCheck} />
      <ClassesLeft page={page} />
      <ClassesDone page={page} />
    </PlaceChildPage>
  );
}
