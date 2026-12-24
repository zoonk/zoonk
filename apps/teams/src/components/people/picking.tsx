"use client";

import { Button } from "@zoonk/ui/components/button";
import { ListChecksIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useState } from "react";

type Named = { id: string; name: string };

export type PickedPerson = Named & {
  /** The teams they're in. */
  groups: readonly Named[];
};

type Picking = {
  isPicking: boolean;
  picked: readonly PickedPerson[];
  /** Whoever of `shown` is ticked now. Anybody picked on another page stays. */
  setShown: (shown: readonly PickedPerson[], ids: readonly string[]) => void;
  start: () => void;
  stop: () => void;
};

const PickingContext = createContext<Picking | null>(null);

/** Whoever is picked in a list, kept while somebody searches it and turns its pages. */
export function PickingProvider({ children }: { children: React.ReactNode }) {
  const [picked, setPicked] = useState<readonly PickedPerson[] | null>(null);

  const setShown: Picking["setShown"] = (shown, ids) =>
    setPicked((before) => [
      ...(before ?? []).filter(({ id }) => !shown.some((person) => person.id === id)),
      ...shown.filter(({ id }) => ids.includes(id)),
    ]);

  return (
    <PickingContext
      value={{
        isPicking: picked !== null,
        picked: picked ?? [],
        setShown,
        start: () => setPicked([]),
        stop: () => setPicked(null),
      }}
    >
      {children}
    </PickingContext>
  );
}

export function usePicking(): Picking {
  const picking = use(PickingContext);

  if (!picking) {
    throw new Error("Whoever picks people is inside a PickingProvider.");
  }

  return picking;
}

/** Turns a list of people into one to pick from, and back. */
export function PickButton() {
  const t = useExtracted();
  const { isPicking, start, stop } = usePicking();

  return (
    <Button
      className="ms-auto"
      edge="end"
      icon={!isPicking && <ListChecksIcon aria-hidden="true" />}
      onClick={isPicking ? stop : start}
      variant="ghost"
    >
      {isPicking
        ? t({ description: "A button. Ends picking people from a list.", message: "Cancel" })
        : t({
            description: "A button. Lets somebody pick several people from a list.",
            message: "Select",
          })}
    </Button>
  );
}
