"use client";

import { SureDialog, useSure } from "@/components/app/sure-dialog";
import { useSettingChange } from "@/lib/use-setting-change";
import { setCycleAction, splitYearAction } from "@/lib/year-actions";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { Repeat2Icon, SplitIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { useYearProblems } from "./year-sheets";
import { type YearView } from "./year-view";

/** Into how many terms the year goes. */
export function SplitRow({ year: { id, splits } }: { year: Pick<YearView, "id" | "splits"> }) {
  const t = useExtracted();
  const { change } = useSettingChange(useYearProblems());
  const [used, show] = useOptimistic(splits.find(({ isUsed }) => isUsed)?.key ?? "");

  return (
    <SelectRow
      icon={<SplitIcon aria-hidden="true" />}
      label={t("How the year is split")}
      onChange={(into) =>
        change(() => splitYearAction({ into, yearId: id }), { show: () => show(into) })
      }
      shown={splits.find(({ key }) => key === used)?.name}
      value={used}
    >
      {used === "" && <option value="" />}
      {splits.map(({ key, name }) => (
        <option key={key} value={key}>
          {name}
        </option>
      ))}
    </SelectRow>
  );
}

const CYCLES = {
  ab: { by: "classDay", days: 2 },
  everyTwoWeeks: { by: "week", weeks: 2 },
  everyWeek: { by: "week", weeks: 1 },
} as const satisfies Record<string, YearView["cycle"]>;

type CycleKey = keyof typeof CYCLES;

const CYCLE_KEYS = ["everyWeek", "everyTwoWeeks", "ab"] as const satisfies CycleKey[];

function toCycleKey(cycle: YearView["cycle"]): CycleKey {
  if (cycle.by === "classDay") {
    return "ab";
  }

  return cycle.weeks > 1 ? "everyTwoWeeks" : "everyWeek";
}

/** How often the timetable comes round. */
export function CycleRow({ year: { cycle, id } }: { year: Pick<YearView, "id" | "cycle"> }) {
  const t = useExtracted();
  const { change } = useSettingChange();
  const [used, show] = useOptimistic(toCycleKey(cycle));

  const names: Record<CycleKey, string> = {
    ab: t({
      description: "A school timetable whose days take turns, whatever the weekday.",
      message: "A and B days",
    }),
    everyTwoWeeks: t({
      description: "A school timetable that comes round every two weeks.",
      message: "Two weeks that alternate",
    }),
    everyWeek: t({
      description: "A school timetable that's the same every week.",
      message: "The same every week",
    }),
  };

  const save = (next: CycleKey) =>
    change(() => setCycleAction({ cycle: CYCLES[next], yearId: id }), { show: () => show(next) });

  const { ask, asked, dialog } = useSure(save);

  function pick(value: string) {
    const next = CYCLE_KEYS.find((key) => key === value);

    if (!next) {
      return;
    }

    // Weekdays and A and B days don't line up, so hours can't be carried over between them.
    if ((used === "ab") === (next === "ab")) {
      save(next);
    } else {
      ask(next);
    }
  }

  return (
    <>
      <SelectRow
        icon={<Repeat2Icon aria-hidden="true" />}
        label={t("Timetable")}
        onChange={pick}
        shown={names[used]}
        value={used}
      >
        {CYCLE_KEYS.map((key) => (
          <option key={key} value={key}>
            {names[key]}
          </option>
        ))}
      </SelectRow>
      <SureDialog
        action={t("Continue")}
        description={t("The hours your classes already have will be cleared.")}
        {...dialog}
        title={names[asked ?? used]}
      />
    </>
  );
}
