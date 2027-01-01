"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { addSkillColumnsAction } from "@/lib/marks-actions";
import { useChange } from "@/lib/use-change";
import { type SkillToGrade } from "@zoonk/core/schools/marks/get-marks";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { HabitsField, findTermBefore, listTitles, readHabits } from "./habits-field";
import { isLine, marksHabits } from "./sheet-view";

function SkillRow({
  isOn,
  onChange,
  skill: { code, title },
}: {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  skill: SkillToGrade;
}) {
  return (
    <li>
      <label className="flex min-h-11 items-start gap-2.5 py-2 text-sm leading-6">
        <Checkbox checked={isOn} className="mt-1" onCheckedChange={onChange} />
        <span className="min-w-0 flex-1">{title}</span>
        {code && code !== title && (
          <span className="text-muted-foreground max-w-24 shrink-0 truncate font-mono text-xs leading-6">
            {code}
          </span>
        )}
      </label>
    </li>
  );
}

/** The official skills to tick, starting from what the term before had. Another one starts with none of its own. */
export function usePickedSkills({
  grades: { columns, terms },
  skills,
  termKey,
}: {
  grades: SeenGrades;
  skills: readonly SkillToGrade[];
  termKey: string;
}) {
  const titlesIn = (key: string | undefined) =>
    listTitles({ columns, kind: "skill", termKey: key });

  const there = new Set(titlesIn(termKey));
  const offered = skills.filter(({ title }) => !there.has(title));
  const isNew = !columns.some(({ kind, termKey: key }) => key === termKey && isLine(kind));
  const suggested = new Set(isNew ? titlesIn(findTermBefore({ termKey, terms })) : []);

  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () => new Set(offered.filter(({ title }) => suggested.has(title)).map(({ id }) => id)),
  );

  const pick = (skillId: string, isOn: boolean) => {
    const next = new Set(picked);

    if (isOn) {
      next.add(skillId);
    } else {
      next.delete(skillId);
    }

    setPicked(next);
  };

  return { itemIds: [...picked], offered, pick, picked };
}

export function SkillRows({
  offered,
  pick,
  picked,
}: Omit<ReturnType<typeof usePickedSkills>, "itemIds">) {
  return (
    offered.length > 0 && (
      <ul className="flex flex-col">
        {offered.map((skill) => (
          <SkillRow
            isOn={picked.has(skill.id)}
            key={skill.id}
            onChange={(isOn) => pick(skill.id, isOn)}
            skill={skill}
          />
        ))}
      </ul>
    )
  );
}

export type AddSheetProps = {
  grades: SeenGrades;
  onAdded: () => void;
  onClose: () => void;
  /** The official ones, where some of the grades have a level for each. */
  skills: readonly SkillToGrade[];
  termKey: string;
};

/**
 * What a term is reported on where each skill has its own level: the official ones, and how the students work.
 * Another term starts from what the one before had, since a report sets them side by side.
 */
export function SkillSheet({ grades, onAdded, onClose, skills, termKey }: AddSheetProps) {
  const t = useExtracted();
  const { classSubjectId, columns, terms } = grades;
  const { change, pending } = useChange({ termClosed: t("These grades are closed.") });

  const { itemIds, ...rows } = usePickedSkills({ grades, skills, termKey });
  const isNew = !columns.some((column) => column.termKey === termKey && isLine(column.kind));
  const before = isNew ? findTermBefore({ termKey, terms }) : undefined;

  const [habits, setHabits] = useState(() =>
    listTitles({ columns, kind: "habit", termKey: before }).join("\n"),
  );

  const ways = marksHabits(grades) ? readHabits(habits) : [];

  return (
    <FormSheet
      action={t({ description: "Saves a new column of marks.", message: "Add" })}
      busy={pending}
      canSave={itemIds.length + ways.length > 0}
      onClose={onClose}
      onSubmit={() =>
        change(() => addSkillColumnsAction({ classSubjectId, habits: ways, itemIds, termKey }), {
          onDone: onAdded,
        })
      }
      title={t("What do you grade?")}
    >
      <SkillRows {...rows} />
      {marksHabits(grades) && <HabitsField onChange={setHabits} text={habits} />}
    </FormSheet>
  );
}
