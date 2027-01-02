"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { useTeacherWhy } from "@/components/classes/use-teacher-why";
import { setTeachingAction } from "@/lib/class-actions";
import { useChange } from "@/lib/use-change";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type SchoolJob } from "@zoonk/core/schools/roles/jobs";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TeachingField } from "./teaching-field";
import { toGroups, toPlaces } from "./teaching-groups";

/** All that one teacher has, to change it in one go. */
export function TeachingSheet({
  choices,
  jobs,
  onClose,
  personId,
  schoolId,
}: {
  choices: readonly TeachingChoice[];
  jobs: readonly SchoolJob[];
  onClose: () => void;
  personId: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTeacherWhy());
  const [groups, setGroups] = useState(() => toGroups(choices, jobs));
  const places = toPlaces(choices, groups);

  return (
    <FormSheet
      busy={pending}
      canSave={places !== null}
      onClose={onClose}
      onSubmit={() =>
        places &&
        change(() => setTeachingAction({ personId, places, schoolId }), { onDone: onClose })
      }
      title={t("Subjects and classes")}
    >
      <TeachingField choices={choices} groups={groups} onChange={setGroups} />
    </FormSheet>
  );
}
