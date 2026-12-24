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
import { marksHabits } from "./sheet-view";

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

/**
 * What a term is reported on where each skill has its own level: the official ones, and how the students work.
 * Another term starts from what the one before had, since a report sets them side by side.
 */
export function SkillSheet({
  grades,
  onClose,
  skills,
  termKey,
}: {
  grades: SeenGrades;
  onClose: () => void;
  skills: readonly SkillToGrade[];
  termKey: string;
}) {
  const t = useExtracted();
  const { classSubjectId, columns, terms } = grades;
  const { change, pending } = useChange({ termClosed: t("This term is closed.") });

  const titlesIn = (key: string | undefined, kind: "habit" | "skill") =>
    listTitles({ columns, kind, termKey: key });

  const before = findTermBefore({ termKey, terms });
  const isNew = titlesIn(termKey, "skill").length + titlesIn(termKey, "habit").length === 0;
  const there = new Set(titlesIn(termKey, "skill"));
  const offered = skills.filter(({ title }) => !there.has(title));
  const suggested = new Set(isNew ? titlesIn(before, "skill") : []);

  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () => new Set(offered.filter(({ title }) => suggested.has(title)).map((skill) => skill.id)),
  );

  const [habits, setHabits] = useState(() => (isNew ? titlesIn(before, "habit") : []).join("\n"));

  const ways = marksHabits(grades) ? readHabits(habits) : [];

  const pick = (skillId: string, isOn: boolean) => {
    const next = new Set(picked);

    if (isOn) {
      next.add(skillId);
    } else {
      next.delete(skillId);
    }

    setPicked(next);
  };

  return (
    <FormSheet
      action={t({ description: "Saves a new column of marks.", message: "Add" })}
      busy={pending}
      canSave={picked.size + ways.length > 0}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            addSkillColumnsAction({ classSubjectId, habits: ways, itemIds: [...picked], termKey }),
          { onDone: onClose },
        )
      }
      title={t("What do you grade this term?")}
    >
      {offered.length > 0 && (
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
      )}
      {marksHabits(grades) && <HabitsField onChange={setHabits} text={habits} />}
    </FormSheet>
  );
}
