"use client";

import { useExtracted } from "next-intl";
import { PeopleChecks } from "./people-checks";
import { PickButton, type PickedPerson, usePicking } from "./picking";

/** A page's own way of listing people, which gives way to ticks while somebody picks from it. */
export function PickFrom({
  children,
  people,
  title,
}: {
  children: React.ReactNode;
  people: readonly PickedPerson[];
  /** On the button's own line. */
  title?: React.ReactNode;
}) {
  const t = useExtracted();
  const { isPicking, picked, setShown } = usePicking();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center">
        {title}
        <PickButton />
      </div>
      {isPicking ? (
        <PeopleChecks
          label={t({ id: "coworkers", message: "People" })}
          onChange={(ids) => setShown(people, ids)}
          people={people}
          value={picked.map(({ id }) => id)}
        />
      ) : (
        children
      )}
    </div>
  );
}
