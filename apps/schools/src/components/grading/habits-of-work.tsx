"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GradingGroup } from "./grading-view";
import {
  LevelFields,
  hasEnoughLevels,
  toLevelDraft,
  toLevelScale,
  useStartingLevels,
} from "./level-fields";
import { ScaleBar } from "./scale-bar";
import { useGradingChange } from "./use-grading-change";

type Levels = NonNullable<GradingGroup["habits"]>;

/** The words each habit of work is marked with. */
function HabitLevelsSheet({
  grades,
  levels,
  onClose,
  title,
  yearId,
}: {
  grades: string[];
  levels: Levels;
  onClose: () => void;
  title: string;
  yearId: string;
}) {
  const locale = useAppLocale();
  const { asking, pending, submit } = useGradingChange({ grades, onDone: onClose, yearId });
  const [draft, setDraft] = useState(() => toLevelDraft({ locale, scale: { levels } }));

  return (
    <FormSheet
      busy={pending}
      canSave={hasEnoughLevels(draft)}
      onClose={onClose}
      onSubmit={() => submit({ habits: { levels: toLevelScale({ draft, locale }).levels } })}
      title={title}
    >
      <LevelFields decides={false} draft={draft} onChange={setDraft} />
      {asking}
    </FormSheet>
  );
}

/**
 * Whether some grades get a level for each habit of work, beside any kind of grade, and the levels. They start
 * from the place's own where it has some.
 */
export function HabitsOfWork({
  canChange,
  group: { grades, habitLevels, habits },
  yearId,
}: {
  canChange: boolean;
  group: GradingGroup;
  yearId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const starting = useStartingLevels();
  const { asking, pending, submit } = useGradingChange({ grades, yearId });
  const [isChanging, setIsChanging] = useState(false);

  const label = t({
    description:
      "[switch] How students work, such as listening to others: each habit gets its own level, apart from the grade.",
    message: "Habits of work",
  });

  if (!canChange && !habits) {
    return null;
  }

  const levels = habitLevels ?? toLevelScale({ draft: starting, locale }).levels;

  return (
    <div className="flex flex-col gap-3">
      {canChange ? (
        <SwitchSettingRow
          checked={habits !== null}
          disabled={pending}
          label={label}
          onCheckedChange={(isOn) => submit({ habits: isOn ? { levels } : null })}
        />
      ) : (
        <p className="text-sm font-medium">{label}</p>
      )}
      {habits && <ScaleBar scale={{ key: "habits", kind: "levels", levels: habits }} />}
      {habits && canChange && (
        <Button
          className="self-end"
          onClick={() => setIsChanging(true)}
          size="sm"
          variant="outline"
        >
          {t({ description: "Opens how a school gives marks, to change it.", message: "Change" })}
        </Button>
      )}
      {habits && isChanging && (
        <HabitLevelsSheet
          grades={grades}
          levels={habits}
          onClose={() => setIsChanging(false)}
          title={label}
          yearId={yearId}
        />
      )}
      {asking}
    </div>
  );
}
