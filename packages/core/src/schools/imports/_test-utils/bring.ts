import { changeSchool } from "../../access/run-school-capability";
import { findPlace } from "../../places/find-place";
import { fillImport, startImport } from "../import-capabilities";
import { keepNeeded } from "../keep-needed";
import { readList, readListText } from "../read-list";
import { type BRAZIL } from "./ugly-files";

export type UglyFile = typeof BRAZIL;

/** Brings a list as a school does, up to what it's asked of it. */
export async function bring(schoolId: string, file: UglyFile | string): Promise<string> {
  const read = typeof file === "string" ? readListText(file) : await readList(file);
  const started = await changeSchool(startImport, { fileName: "list", schoolId });

  if (started.status !== "ready" || read.status !== "read") {
    throw new Error(`${started.status} ${read.status}`);
  }

  const { importId, keepsEmails, keepsRecords, place: code, settings } = started.data;
  const place = findPlace({ changes: settings, code });

  await changeSchool(fillImport, {
    chosen: {},
    importId,
    schoolId,
    ...keepNeeded({ chosen: {}, keepsEmails, keepsRecords, place, sheets: read.sheets }),
  });

  return importId;
}
