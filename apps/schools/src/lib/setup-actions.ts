"use server";

import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { MAX_LIST_BYTES, bringList } from "@zoonk/core/schools/imports/bring-list";
import { answerImport, saveImport } from "@zoonk/core/schools/imports/import-capabilities";
import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { undoImport } from "@zoonk/core/schools/imports/undo-import";
import { askToJoin } from "@zoonk/core/schools/schools/ask-to-join";
import { type OpenSchoolInput, openSchool } from "@zoonk/core/schools/schools/open-school";
import { acceptAgreement } from "@zoonk/core/schools/schools/school-agreement";
import { changeSchoolStart, openFirstYear } from "@zoonk/core/schools/schools/school-start";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";
import { rememberSchool } from "./open-school";

const INVALID = { status: "invalid" } as const;

export async function openSchoolAction(input: Unchecked<OpenSchoolInput>) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `openSchool` checks every field itself.
  const answer = await openSchool(input as OpenSchoolInput);

  if (answer.status === "opened") {
    await rememberSchool(answer.schoolId);
  }

  return answer;
}

export async function askToJoinAction(schoolId: Unchecked<string>) {
  return isUuid(schoolId) ? askToJoin({ schoolId }) : INVALID;
}

export async function changeStartAction(input: Unchecked<z.input<typeof changeSchoolStart.input>>) {
  const parsed = changeSchoolStart.input.safeParse(input);
  return parsed.success ? changeSchool(changeSchoolStart, parsed.data) : INVALID;
}

export async function openYearAction(schoolId: Unchecked<string>) {
  return isUuid(schoolId) ? changeSchool(openFirstYear, { schoolId }) : INVALID;
}

export async function acceptAgreementAction(
  input: Unchecked<z.input<typeof acceptAgreement.input>>,
) {
  const parsed = acceptAgreement.input.safeParse(input);
  return parsed.success ? changeSchool(acceptAgreement, parsed.data) : INVALID;
}

/** `source` is a file they dropped, or what they pasted. */
export async function bringListAction(
  schoolId: Unchecked<string>,
  source: Unchecked<File | string>,
) {
  if (!isUuid(schoolId)) {
    return INVALID;
  }

  if (typeof source === "string") {
    return bringList({ schoolId, source: { text: source } });
  }

  if (!(source instanceof File)) {
    return INVALID;
  }

  if (source.size > MAX_LIST_BYTES) {
    return { status: "big" as const };
  }

  const bytes = new Uint8Array(await source.arrayBuffer());
  return bringList({ schoolId, source: { bytes, name: source.name, type: source.type } });
}

type About = { importId: string; schoolId: string };

export async function answerImportAction(
  about: Unchecked<About>,
  answers: Unchecked<Partial<ListAnswers>>,
) {
  const parsed = answerImport.input.safeParse({ ...about, answers });
  return parsed.success ? changeSchool(answerImport, parsed.data) : INVALID;
}

export async function saveImportAction(about: Unchecked<z.input<typeof saveImport.input>>) {
  const parsed = saveImport.input.safeParse(about);

  if (!parsed.success) {
    return INVALID;
  }

  const answer = await changeSchool(saveImport, parsed.data);

  if (answer.status === "ready") {
    await rememberSchool(parsed.data.schoolId);
  }

  return answer;
}

export async function undoImportAction(about: Unchecked<About>) {
  const parsed = undoImport.input.safeParse(about);
  return parsed.success ? changeSchool(undoImport, parsed.data) : INVALID;
}
