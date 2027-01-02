"use client";

import { FormSheet } from "@/components/app/form-sheet";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Student = { id: string; name: string; stays: boolean };

/** One class's students of one grade, who go together unless someone says otherwise. */
export type NextGroup = {
  choices: string[];
  classId: string;
  className: string;
  gradeKey: string;
  /** The grade, where the class has more than one. */
  gradeName: string | null;
  /** What a class made for them would be called. */
  newClass: string | null;
  students: Student[];
  /** A class, "new", "leaves", or nothing while the office has to say. */
  to: string;
};

/** Where a group or one student goes, when it isn't one of the classes. */
export const LEAVES = "leaves";
export const STAYS = "stays";
export const UNSAID = "";

/** What the office picked, by group or by student. */
export type Ways = Record<string, string>;

/** Where each student of a class goes, for the few who don't go with it. */
export function StudentsSheet({
  group,
  names,
  onChange,
  onClose,
  ways,
}: {
  group: NextGroup;
  names: ReadonlyMap<string, string>;
  onChange: (ways: Ways) => void;
  onClose: () => void;
  ways: Ways;
}) {
  const t = useExtracted();
  const [draft, setDraft] = useState(ways);

  return (
    <FormSheet
      action={t({
        description: "[button] Ends what a person was doing and closes it.",
        message: "Done",
      })}
      busy={false}
      onClose={onClose}
      onSubmit={() => {
        onChange(draft);
        onClose();
      }}
      title={group.className}
    >
      <ListGroup>
        {group.students.map(({ id, name }) => (
          <ListRow className="items-center" key={id}>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            <NativeSelect
              aria-label={name}
              onChange={(event) => setDraft({ ...draft, [id]: event.target.value })}
              size="sm"
              value={draft[id] ?? UNSAID}
            >
              <NativeSelectOption value={UNSAID}>
                {t({
                  description: "A student who goes where their class goes.",
                  message: "With the class",
                })}
              </NativeSelectOption>
              {group.choices.map((classId) => (
                <NativeSelectOption key={classId} value={classId}>
                  {names.get(classId)}
                </NativeSelectOption>
              ))}
              <NativeSelectOption value={STAYS}>
                {t({
                  description: "A student who repeats the same grade.",
                  message: "Same grade again",
                })}
              </NativeSelectOption>
              <NativeSelectOption value={LEAVES}>
                {t({
                  description: "A student who won't be at this school.",
                  message: "Leaves the school",
                })}
              </NativeSelectOption>
            </NativeSelect>
          </ListRow>
        ))}
      </ListGroup>
    </FormSheet>
  );
}
