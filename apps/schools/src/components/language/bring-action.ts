"use server";
import { MAX_LIST_BYTES, bringList } from "@zoonk/core/schools/imports/bring-list";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

export async function bringLanguagesAction(schoolId: Unchecked<string>, form: FormData) {
  const workbooks = form.getAll("files").filter((entry) => entry instanceof File);
  const weeks = Number(form.get("weeks"));

  if (!isUuid(schoolId) || workbooks.length === 0 || !Number.isSafeInteger(weeks) || weeks < 0) {
    return { status: "invalid" } as const;
  }

  if (workbooks.reduce((size, file) => size + file.size, 0) > MAX_LIST_BYTES) {
    return { status: "big" } as const;
  }

  const files = await Promise.all(
    workbooks.map(async (file) => ({
      bytes: new Uint8Array(await file.arrayBuffer()),
      name: file.name,
      type: file.type,
    })),
  );

  return bringList({ schoolId, source: { files, weeks } });
}
