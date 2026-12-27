"use client";

import { getRoundPath } from "@/lib/rounds/round-paths";
import { type TownTests as Town } from "@zoonk/core/schools/rounds/town-tests";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { ClipboardListIcon } from "lucide-react";
import { useClassesDone } from "../rounds/use-classes-done";
import { WrongKeys } from "../rounds/wrong-keys";
import { useTestDays } from "../tests/use-test-days";

/** Tests a town's schools are taking, each with its days and how many classes are done. */
export function TestRows({ tests }: Pick<Town, "tests">) {
  const showDays = useTestDays();
  const sayDone = useClassesDone();

  return (
    <ListGroup>
      {tests.map(({ done, firstDay, lastDay, of, roundId, title, today }) => (
        <ListRowLink href={getRoundPath(roundId)} key={roundId}>
          <ListRowIcon>
            <ClipboardListIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
            <ListRowDescription>
              {showDays({ day: lastDay, opensOn: firstDay, today })}
            </ListRowDescription>
          </ListRowContent>
          <Meter as="span" className="hidden w-48 shrink-0 self-center sm:block">
            <MeterFill as="span" className="bg-success" share={of > 0 ? done / of : 0} />
          </Meter>
          <ListRowTrailing className="min-w-20 shrink-0 justify-end font-sans">
            {sayDone({ done, of })}
          </ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

/**
 * What a town's office gave its schools: how far each test is, then the keys to look at. The phone apps show the
 * same, in the same order.
 */
export function TownTests({ keysToCheck, tests }: Town) {
  return (
    tests.length > 0 && (
      <div className="flex flex-col gap-6">
        <TestRows tests={tests} />
        <WrongKeys keys={keysToCheck} />
      </div>
    )
  );
}
