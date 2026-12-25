"use server";

import { exportAttendance, exportStudents } from "@zoonk/core/schools/data/export-class";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";
import { runChange } from "./run-change";

export async function exportAttendanceAction(
  sent: Unchecked<z.input<typeof exportAttendance.input>>,
) {
  return runChange(exportAttendance, sent);
}

export async function exportStudentsAction(sent: Unchecked<z.input<typeof exportStudents.input>>) {
  return runChange(exportStudents, sent);
}
