"use client";

import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { type PlanContent } from "./plan-parts";
import { PlanSheet } from "./plan-sheet";
import { useClassSets } from "./use-class-sets";

function ThingToBring({
  isTicked,
  onTick,
  thing,
}: {
  isTicked: boolean;
  onTick: (isOn: boolean) => void;
  thing: string;
}) {
  return (
    <li>
      <label className="flex min-h-11 items-start gap-3 py-2 text-base leading-7">
        <Checkbox checked={isTicked} className="mt-1.5" onCheckedChange={onTick} />
        {thing}
      </label>
    </li>
  );
}

/** What to take to class, to tick off on the way out. It's nobody's record, so nothing is saved. */
export function BringRow({
  language,
  plan,
  students,
}: {
  language: string;
  plan: PlanContent["plan"];
  students: number;
}) {
  const t = useExtracted();
  const sets = useClassSets({ plan, students });
  const [isOpen, setIsOpen] = useState(false);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const things = sets.flatMap((set) => set.things);
  const title = t("What to bring");

  if (things.length === 0) {
    return null;
  }

  return (
    <>
      <PictureRow
        done={things.every((thing) => ticked.includes(thing))}
        open={{ onClick: () => setIsOpen(true) }}
        picture={getKindPicture("giveWork")}
        title={title}
      >
        {things.length}
      </PictureRow>
      {isOpen && (
        <PlanSheet kind="giveWork" onClose={() => setIsOpen(false)} title={title}>
          {sets.map(({ count, name, things: inside, who }) => (
            <section aria-label={name} className="flex flex-col" key={who}>
              <h3 className="text-muted-foreground text-sm">
                {count === null
                  ? name
                  : t({
                      description:
                        "Who some things are for and how many to bring: “For each pair × 13”.",
                      message: "{who} × {count, number}",
                      values: { count, who: name },
                    })}
              </h3>
              <ul lang={language}>
                {inside.map((thing) => (
                  <ThingToBring
                    isTicked={ticked.includes(thing)}
                    key={thing}
                    onTick={(isOn) =>
                      setTicked((before) =>
                        isOn ? [...before, thing] : before.filter((one) => one !== thing),
                      )
                    }
                    thing={thing}
                  />
                ))}
              </ul>
            </section>
          ))}
        </PlanSheet>
      )}
    </>
  );
}
