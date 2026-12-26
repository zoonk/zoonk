"use client";

import { Toggle } from "@zoonk/ui/components/toggle";
import { type ReactNode, createContext, use, useState } from "react";

type Picked = { pick: (id: string) => void; picked: string };

const PickedContext = createContext<Picked | null>(null);

/** One place's lines at a time, each written ahead, so whoever reads about Portugal never scrolls past Germany. */
export function LawPlaces({ children, first }: { children: ReactNode; first: string }) {
  const [picked, setPicked] = useState(first);
  return <PickedContext value={{ pick: setPicked, picked }}>{children}</PickedContext>;
}

export function LawPlacePicks({
  label,
  places,
}: {
  label: string;
  places: readonly { id: string; name: string }[];
}) {
  const context = use(PickedContext);

  return (
    <div aria-label={label} className="mt-5 flex flex-wrap gap-2" role="group">
      {places.map(({ id, name }) => (
        <Toggle
          key={id}
          onPressedChange={() => context?.pick(id)}
          pressed={context?.picked === id}
          size="control"
          variant="outline"
        >
          {name}
        </Toggle>
      ))}
    </div>
  );
}

export function LawPlace({ children, id }: { children: ReactNode; id: string }) {
  const context = use(PickedContext);
  return <div hidden={context?.picked !== id}>{children}</div>;
}
