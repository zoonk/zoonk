"use server";

import { changeCrest } from "@zoonk/core/schools/schools/change-crest";
import { changeSchoolLook } from "@zoonk/core/schools/schools/school-look";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { runChange } from "./run-change";

type Look = { color: string | null; name: string; schoolId: string };

/** The school is the one the form was drawn for, never the one open now. */
export async function saveLookAction(look: Unchecked<Look>) {
  return runChange(changeSchoolLook, look);
}

export async function saveCrestAction(schoolId: Unchecked<string>, file: Unchecked<File | null>) {
  if (!isUuid(schoolId) || (file !== null && !(file instanceof File))) {
    return { status: "unreadable" as const };
  }

  const image = file && new Uint8Array(await file.arrayBuffer());
  const { status } = await changeCrest({ image, schoolId });
  return { status };
}
