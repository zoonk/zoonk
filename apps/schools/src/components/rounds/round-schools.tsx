"use client";

import { changeRoundAction } from "@/lib/rounds/round-actions";
import { useChange } from "@/lib/use-change";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { useRoundReasons } from "./use-round-reasons";

function Row({
  children,
  isOn,
  onChange,
}: {
  children: React.ReactNode;
  isOn: boolean;
  onChange: () => void;
}) {
  return (
    <li>
      <label className="flex min-h-12 items-center gap-3 py-2 text-base">
        <Checkbox checked={isOn} onCheckedChange={onChange} />
        <span className="min-w-0 flex-1 wrap-anywhere">{children}</span>
      </label>
    </li>
  );
}

/** Which of a town's schools take it. All of them is also whichever joins later. */
export function RoundSchools({
  onClose,
  page: {
    round: { forSchoolIds, id: roundId },
    schools,
  },
}: {
  onClose: () => void;
  page: Pick<RoundPage, "round" | "schools">;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useRoundReasons());

  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () => new Set(forSchoolIds.length > 0 ? forSchoolIds : schools.map(({ id }) => id)),
  );

  const isAll = schools.every(({ id }) => picked.has(id));

  const toggle = (id: string) =>
    setPicked((now) => {
      const next = new Set(now);

      if (!next.delete(id)) {
        next.add(id);
      }

      return next;
    });

  return (
    <FormSheet
      busy={pending}
      canSave={picked.size > 0}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            changeRoundAction({
              change: { forSchoolIds: isAll ? [] : [...picked], kind: "schools" },
              roundId,
            }),
          { onDone: onClose },
        )
      }
      title={t({ description: "The schools of a town.", message: "Schools" })}
    >
      <ul className="divide-border/60 flex flex-col divide-y">
        <Row
          isOn={isAll}
          onChange={() => setPicked(new Set(isAll ? [] : schools.map(({ id }) => id)))}
        >
          <span className="font-medium">
            {t({ description: "Every school of a town.", message: "All schools" })}
          </span>
        </Row>
        {schools.map(({ id, name }) => (
          <Row isOn={picked.has(id)} key={id} onChange={() => toggle(id)}>
            {name}
          </Row>
        ))}
      </ul>
    </FormSheet>
  );
}
