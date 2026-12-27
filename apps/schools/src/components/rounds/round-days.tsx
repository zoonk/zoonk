"use client";

import { changeRoundAction, moveRoundAction } from "@/lib/rounds/round-actions";
import { useChange } from "@/lib/use-change";
import { type SeenRound } from "@zoonk/core/schools/rounds/see-round";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { TextField } from "../app/text-field";
import { useRoundReasons } from "./use-round-reasons";

type Props = {
  onClose: () => void;
  round: Pick<SeenRound, "firstDay" | "id" | "lastDay" | "today">;
};

/** The first and last day every class has to take it. */
export function RoundDays({ onClose, round: { firstDay, id: roundId, lastDay, today } }: Props) {
  const t = useExtracted();
  const { change, pending } = useChange(useRoundReasons());
  const [first, setFirst] = useState(firstDay ?? "");
  const [last, setLast] = useState(lastDay ?? "");

  return (
    <FormSheet
      busy={pending}
      canSave={first !== "" && last >= first && last >= today}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            changeRoundAction({
              change: { firstDay: first, kind: "days", lastDay: last },
              roundId,
            }),
          { onDone: onClose },
        )
      }
      title={t("Days")}
    >
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={t("First day")}
          onChange={(day) => {
            setFirst(day);
            setLast((now) => (now && now < day ? day : now));
          }}
          type="date"
          value={first}
        />
        <TextField
          label={t("Last day")}
          min={first > today ? first : today}
          onChange={setLast}
          type="date"
          value={last}
        />
      </div>
    </FormSheet>
  );
}

/** Another last day, once classes have it. */
export function MoveLastDay({ onClose, round: { firstDay, id: roundId, lastDay, today } }: Props) {
  const t = useExtracted();
  const { change, pending } = useChange(useRoundReasons());
  const [last, setLast] = useState(lastDay ?? today);
  const min = firstDay && firstDay > today ? firstDay : today;

  return (
    <FormSheet
      busy={pending}
      canSave={last >= min}
      onClose={onClose}
      onSubmit={() =>
        change(() => moveRoundAction({ lastDay: last, roundId }), { onDone: onClose })
      }
      title={t("Move the last day")}
    >
      <TextField label={t("Last day")} min={min} onChange={setLast} type="date" value={last} />
    </FormSheet>
  );
}
