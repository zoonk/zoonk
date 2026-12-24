"use server";

import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { changeCrest } from "@zoonk/core/schools/schools/change-crest";
import { changeSchoolLook } from "@zoonk/core/schools/schools/school-look";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

type Look = { color: string | null; name: string; schoolId: string };

/** The school is the one the form was drawn for, never the one open now. */
export async function saveLookAction(look: Unchecked<Look>) {
  const parsed = changeSchoolLook.input.safeParse(look);

  if (!parsed.success) {
    return { status: "invalid" as const };
  }

  const { status } = await changeSchool(changeSchoolLook, parsed.data);
  return { status };
}

export async function saveCrestAction(schoolId: Unchecked<string>, file: Unchecked<File | null>) {
  if (!isUuid(schoolId) || (file !== null && !(file instanceof File))) {
    return { status: "unreadable" as const };
  }

  const image = file && new Uint8Array(await file.arrayBuffer());
  const { status } = await changeCrest({ image, schoolId });
  return { status };
}
